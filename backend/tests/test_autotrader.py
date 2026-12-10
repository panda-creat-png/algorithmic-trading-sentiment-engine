from datetime import datetime, timedelta, timezone

import pytest
from httpx import AsyncClient

from app.services.autotrader_service import AutonomousTraderService, autotrader_service
from app.core.config import settings


@pytest.fixture(autouse=True)
def reset_autotrader_state():
    """Keeps the singleton engine deterministic across tests."""
    autotrader_service.enabled = False
    autotrader_service.running = False
    autotrader_service._gates.clear()
    autotrader_service._managed.clear()
    autotrader_service._cooldowns.clear()
    autotrader_service._events.clear()
    autotrader_service.scan_count = 0
    autotrader_service.trades_opened = 0
    autotrader_service.trades_closed = 0
    autotrader_service.blocked_count = 0
    autotrader_service.last_scan_at = None
    autotrader_service.next_scan_at = None
    autotrader_service.last_error = None
    yield
    autotrader_service.enabled = False
    autotrader_service.running = False


def _candles(count: int = 80, last_timestamp: datetime | None = None):
    now = last_timestamp or datetime.now(timezone.utc)
    rows = []
    for i in range(count):
        ts = now - timedelta(hours=count - 1 - i)
        price = 100.0 + (i * 0.1)
        rows.append(
            {
                "timestamp": ts.isoformat(),
                "open": price,
                "high": price + 0.5,
                "low": price - 0.5,
                "close": price,
                "volume": 1000.0,
            }
        )
    return rows


PERFECT_INDICATORS = {
    "close": 110.0,
    "volume": 2000.0,
    "ema20": 108.0,
    "ema50": 105.0,
    "rsi": 60.0,
    "macd_line": 1.0,
    "macd_signal": 0.5,
    "macd_hist": 0.5,
    "macd_hist_prev": 0.4,
    "atr": 2.0,
    "vol_ma": 1000.0,
    "prior_high": 109.0,
}


def _patch_market(monkeypatch, candles, quote_price=110.0, quote_source="provider", source="provider_live"):
    async def fake_history(db, symbol, timeframe="1h", limit=120, force_refresh=False):
        return {
            "symbol": symbol,
            "timeframe": timeframe,
            "source": source,
            "total_candles": len(candles),
            "candles": candles,
        }

    async def fake_quote(symbol):
        return {"symbol": symbol, "price": quote_price, "source": quote_source}

    monkeypatch.setattr("app.services.autotrader_service.market_data_service.get_historical_candles", fake_history)
    monkeypatch.setattr("app.services.autotrader_service.market_data_service.get_quote", fake_quote)


def _patch_sentiment(monkeypatch, score=0.6, confidence=0.8, articles=3):
    async def fake_sentiment(db, symbol, now):
        return {"score": score, "confidence": confidence, "articles": articles}

    monkeypatch.setattr(autotrader_service, "_symbol_sentiment", fake_sentiment)


def _patch_indicators(monkeypatch, values=None):
    payload = dict(PERFECT_INDICATORS)
    if values:
        payload.update(values)

    def fake(cls, df):
        return dict(payload)

    monkeypatch.setattr(
        AutonomousTraderService,
        "_compute_indicators",
        classmethod(fake),
    )


@pytest.mark.asyncio
async def test_status_endpoint_defaults_to_full_confluence(async_client: AsyncClient):
    response = await async_client.get("/api/v1/autotrader")
    assert response.status_code == 200
    data = response.json()

    assert data["paper_trading"] is True
    assert data["mode"] == "PAPER"
    assert data["config"]["min_confluence_pct"] == 100.0
    assert data["config"]["require_sentiment"] is True
    assert len(data["gates"]) == len(data["config"]["watchlist"])
    assert "100%" in data["guard"]
    assert "paper" in data["disclaimer"].lower()


@pytest.mark.asyncio
async def test_perfect_confluence_scores_100_and_signals_buy(monkeypatch, db_session):
    _patch_market(monkeypatch, _candles())
    _patch_indicators(monkeypatch)
    _patch_sentiment(monkeypatch)

    gate = await autotrader_service._evaluate_symbol(db_session, "NVDA", datetime.now(timezone.utc))

    assert gate["decision"] == "BUY"
    assert gate["confidence_pct"] == 100.0
    assert gate["checks_passed"] == gate["checks_required"]
    assert gate["failed_checks"] == []


@pytest.mark.asyncio
async def test_missing_sentiment_vetoes_entry(monkeypatch, db_session):
    _patch_market(monkeypatch, _candles())
    _patch_indicators(monkeypatch)
    _patch_sentiment(monkeypatch, score=0.0, confidence=0.0, articles=0)

    gate = await autotrader_service._evaluate_symbol(db_session, "NVDA", datetime.now(timezone.utc))

    assert gate["decision"] == "WAIT"
    assert gate["confidence_pct"] < 100.0
    assert any("FinBERT sentiment" in failed for failed in gate["failed_checks"])


@pytest.mark.asyncio
async def test_stale_candles_block_trading(monkeypatch, db_session):
    _patch_market(monkeypatch, _candles(last_timestamp=datetime.now(timezone.utc) - timedelta(hours=12)))
    _patch_indicators(monkeypatch)
    _patch_sentiment(monkeypatch)

    gate = await autotrader_service._evaluate_symbol(db_session, "NVDA", datetime.now(timezone.utc))

    assert gate["decision"] == "DATA_BLOCKED"
    fresh_check = next(c for c in gate["checks"] if c["key"] == "fresh_data")
    assert fresh_check["passed"] is False


@pytest.mark.asyncio
async def test_synthetic_fallback_candles_are_rejected(monkeypatch, db_session):
    _patch_market(monkeypatch, _candles(), source="resilient_fallback")
    _patch_indicators(monkeypatch)
    _patch_sentiment(monkeypatch)

    gate = await autotrader_service._evaluate_symbol(db_session, "NVDA", datetime.now(timezone.utc))

    assert gate["decision"] == "DATA_BLOCKED"
    source_check = next(c for c in gate["checks"] if c["key"] == "live_source")
    assert source_check["passed"] is False


@pytest.mark.asyncio
async def test_scan_does_not_enter_without_perfect_gate(monkeypatch, db_session):
    queue = [
        {
            "symbol": "NVDA",
            "decision": "WAIT",
            "confidence_pct": 77.8,
            "checks_passed": 7,
            "checks_required": 9,
            "checks": [],
            "failed_checks": ["Volume confirmation"],
            "price": 110.0,
            "atr": 2.0,
            "atr_pct": 1.8,
            "rsi": 60.0,
            "sentiment_score": 0.6,
            "sentiment_confidence": 0.8,
            "sentiment_articles": 2,
            "reason": "Blocked on: Volume confirmation",
            "evaluated_at": datetime.now(timezone.utc),
        }
    ]

    async def fake_evaluate(db, symbol, now):
        return dict(queue[0], symbol=symbol)

    entered = {"called": False}

    async def fake_entry(*args, **kwargs):
        entered["called"] = True

    async def fake_overview(db=None):
        from app.schemas.portfolio import PortfolioOverview

        return PortfolioOverview(
            total_equity=100000.0,
            cash_balance=100000.0,
            unrealized_pnl=0.0,
            realized_pnl=0.0,
            total_return_pct=0.0,
            positions=[],
            recent_trades=[],
            timestamp=datetime.now(timezone.utc),
        )

    monkeypatch.setattr(autotrader_service, "_evaluate_symbol", fake_evaluate)
    monkeypatch.setattr(autotrader_service, "_execute_entry", fake_entry)
    monkeypatch.setattr(autotrader_service, "_sync_news_if_due", lambda *a, **k: _noop())
    monkeypatch.setattr("app.services.autotrader_service.portfolio_service.get_overview", fake_overview)

    await autotrader_service.scan_once(db=db_session, trigger="manual")

    assert entered["called"] is False
    assert autotrader_service.trades_opened == 0
    assert autotrader_service.scan_count == 1


@pytest.mark.asyncio
async def test_real_indicator_pipeline_returns_numeric_values():
    rows = _candles(count=120)
    df = AutonomousTraderService._candles_to_df(rows)
    indicators = AutonomousTraderService._compute_indicators(df)

    for key in (
        "close",
        "ema20",
        "ema50",
        "rsi",
        "macd_line",
        "macd_signal",
        "macd_hist",
        "atr",
        "vol_ma",
        "prior_high",
    ):
        assert indicators[key] is not None, f"{key} should be computed"
    assert 0.0 <= indicators["rsi"] <= 100.0
    assert indicators["atr"] > 0.0


@pytest.mark.asyncio
async def test_real_indicator_path_produces_valid_gate(monkeypatch, db_session):
    _patch_market(monkeypatch, _candles(count=120))
    _patch_sentiment(monkeypatch, score=0.5, confidence=0.75, articles=2)

    gate = await autotrader_service._evaluate_symbol(db_session, "NVDA", datetime.now(timezone.utc))

    assert gate["decision"] in ("BUY", "WAIT", "DATA_BLOCKED", "ERROR")
    assert gate["checks_required"] >= 7
    assert 0.0 <= gate["confidence_pct"] <= 100.0


async def _noop():
    return None


@pytest.mark.asyncio
async def test_threshold_can_allow_noncritical_gap_but_never_critical(monkeypatch, db_session):
    _patch_market(monkeypatch, _candles())
    _patch_sentiment(monkeypatch)
    _patch_indicators(monkeypatch, {"volume": 500.0})  # volume check fails (non-critical)

    monkeypatch.setattr(settings, "AUTOTRADER_MIN_CONFLUENCE_PCT", 100.0)
    strict_gate = await autotrader_service._evaluate_symbol(db_session, "NVDA", datetime.now(timezone.utc))
    assert strict_gate["decision"] == "WAIT"

    monkeypatch.setattr(settings, "AUTOTRADER_MIN_CONFLUENCE_PCT", 90.0)
    relaxed_gate = await autotrader_service._evaluate_symbol(db_session, "NVDA", datetime.now(timezone.utc))
    assert relaxed_gate["decision"] == "BUY"
    assert 90.0 <= relaxed_gate["confidence_pct"] < 100.0

    # Even in relaxed mode, a failed critical check must hard-veto the trade.
    _patch_indicators(monkeypatch, {"rsi": 85.0})
    critical_gate = await autotrader_service._evaluate_symbol(db_session, "NVDA", datetime.now(timezone.utc))
    assert critical_gate["decision"] == "WAIT"
    assert any("Momentum window" in item for item in critical_gate["failed_checks"])


def _make_overview(cash=100000.0, positions=None):
    from app.schemas.portfolio import PortfolioOverview

    return PortfolioOverview(
        total_equity=cash,
        cash_balance=cash,
        unrealized_pnl=0.0,
        realized_pnl=0.0,
        total_return_pct=0.0,
        positions=positions or [],
        recent_trades=[],
        timestamp=datetime.now(timezone.utc),
    )


@pytest.mark.asyncio
async def test_execute_entry_sizes_position_and_sets_atr_brackets(monkeypatch, db_session):
    executed = {}

    async def fake_overview(db=None):
        return _make_overview(cash=100000.0)

    async def fake_execute(symbol, side, quantity, db=None):
        executed.update({"symbol": symbol, "side": side, "quantity": quantity})
        return _make_overview(cash=100000.0 - quantity * 110.0)

    monkeypatch.setattr("app.services.autotrader_service.portfolio_service.get_overview", fake_overview)
    monkeypatch.setattr("app.services.autotrader_service.portfolio_service.execute_order", fake_execute)

    gate = {
        "symbol": "NVDA",
        "decision": "BUY",
        "confidence_pct": 100.0,
        "checks_required": 11,
        "price": 110.0,
        "atr": 2.0,
    }

    await autotrader_service._execute_entry(db_session, gate, datetime.now(timezone.utc), equity=100000.0)

    assert executed["side"] == "buy"
    assert executed["symbol"] == "NVDA"
    # Risk 1% => $1,000 / $4 per share = 250 shares; 20% position cap => 181.8181 shares.
    assert executed["quantity"] == 181.8181
    managed = autotrader_service._managed["NVDA"]
    assert managed["entry_price"] == 110.0
    assert managed["stop_loss"] == 106.0
    assert managed["take_profit"] == 118.0
    assert autotrader_service.trades_opened == 1
    assert autotrader_service._events[0]["kind"] == "ENTRY"


@pytest.mark.asyncio
async def test_risk_governor_blocks_when_position_cap_reached(monkeypatch):
    monkeypatch.setattr(settings, "AUTOTRADER_MAX_POSITIONS", 4)
    reason = autotrader_service._entry_block_reason(
        "NVDA",
        datetime.now(timezone.utc),
        {"AAPL", "MSFT", "BTC-USD", "TSLA"},
    )
    assert reason is not None
    assert "cap" in reason.lower()


@pytest.mark.asyncio
async def test_start_stop_endpoints(monkeypatch):
    async def fake_loop(self):
        self.running = True

    monkeypatch.setattr(AutonomousTraderService, "_loop", fake_loop)

    start_res = await _post("/api/v1/autotrader/start")
    assert start_res["enabled"] is True

    stop_res = await _post("/api/v1/autotrader/stop")
    assert stop_res["enabled"] is False
    assert stop_res["running"] is False


async def _post(url: str):
    """Helper that creates an isolated ASGI client for lifecycle tests."""
    from httpx import ASGITransport, AsyncClient as HttpxAsyncClient

    from app.main import app

    async with HttpxAsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post(url)
        assert response.status_code == 200
        return response.json()

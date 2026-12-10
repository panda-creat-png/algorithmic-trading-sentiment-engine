import asyncio
import math
import os
from collections import deque
from datetime import datetime, timedelta, timezone
from typing import Any, Deque, Dict, List, Optional

import polars as pl
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import AsyncSessionLocal
from app.core.logging import logger
from app.indicators.technical_engine import technical_engine
from app.models.news import NewsArticle
from app.models.sentiment import SentimentAnalysis
from app.schemas.autotrader import (
    AutotraderConfig,
    AutotraderEvent,
    AutotraderPosition,
    AutotraderStatus,
    GateCheck,
    SymbolGate,
)
from app.sentiment.finbert_engine import finbert_engine
from app.sentiment.news_ingestion import news_ingestion_service
from app.services.market_data_service import market_data_service
from app.services.portfolio_service import portfolio_service

TIMEFRAME_SECONDS = {
    "1m": 60,
    "5m": 300,
    "15m": 900,
    "1h": 3600,
    "4h": 14400,
    "1d": 86400,
    "1wk": 604800,
}

GUARD_TEXT = (
    "A paper trade is only opened when EVERY mandatory confirmation agrees. "
    "At 100% strictness the entire checklist must pass. This is 100% confluence, "
    "not a guarantee of profit - no strategy can promise a certain win."
)

DISCLAIMER_TEXT = (
    "QuantMind Autopilot executes simulated paper trades only. It never places real "
    "brokerage orders and cannot predict the future. 100% confluence reduces false "
    "signals but does not eliminate losses. Past performance is not indicative of "
    "future results."
)


class AutonomousTraderService:
    """
    Self-driving paper-trading engine with an extreme multi-factor confirmation gate.

    Every scan evaluates an independent checklist per symbol (data freshness, trend,
    momentum, MACD, volume, breakout, FinBERT sentiment, volatility and extension).
    A long entry is only executed when all mandatory checks agree and the confluence
    percentage reaches the configured threshold (100% by default). Risk is capped with
    ATR-based stops/targets, per-trade risk limits, position caps and cooldowns.
    """

    def __init__(self) -> None:
        self.enabled: bool = bool(settings.AUTOTRADER_ENABLED)
        self.running: bool = False
        self._task: Optional[asyncio.Task] = None
        self._lock = asyncio.Lock()

        self._gates: Dict[str, Dict[str, Any]] = {}
        self._managed: Dict[str, Dict[str, Any]] = {}
        self._cooldowns: Dict[str, datetime] = {}
        self._events: Deque[Dict[str, Any]] = deque(maxlen=max(20, settings.AUTOTRADER_MAX_EVENTS))
        self._event_seq = 0

        self.last_scan_at: Optional[datetime] = None
        self.next_scan_at: Optional[datetime] = None
        self.news_last_sync_at: Optional[datetime] = None
        self.scan_count = 0
        self.trades_opened = 0
        self.trades_closed = 0
        self.blocked_count = 0
        self.last_error: Optional[str] = None

    # ------------------------------------------------------------------ lifecycle

    async def start(self) -> None:
        """Enables the engine and launches the background scan loop (idempotent)."""
        self.enabled = True
        if self._task is not None and not self._task.done():
            return
        self._task = asyncio.create_task(self._loop(), name="quantmind-autotrader")
        logger.info("Autonomous trader loop started.")

    async def stop(self) -> None:
        """Stops the engine, cancels the loop and leaves open paper positions untouched."""
        self.enabled = False
        task = self._task
        self._task = None
        if task is not None and not task.done():
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
        self.running = False
        self.next_scan_at = None
        logger.info("Autonomous trader loop stopped.")

    async def _loop(self) -> None:
        self.running = True
        try:
            while self.enabled:
                try:
                    await self.scan_once()
                    self.last_error = None
                except asyncio.CancelledError:
                    raise
                except Exception as exc:  # noqa: BLE001 - loop must survive single failures
                    self.last_error = str(exc)
                    logger.error(f"Autotrader scan failed: {exc}")
                    self._add_event("ERROR", None, f"Scan failed: {exc}", level="error")

                interval = max(15, int(settings.AUTOTRADER_INTERVAL_SECONDS))
                self.next_scan_at = datetime.now(timezone.utc) + timedelta(seconds=interval)

                slept = 0
                while self.enabled and slept < interval:
                    step = min(2, interval - slept)
                    await asyncio.sleep(step)
                    slept += step
        finally:
            self.running = False
            self.next_scan_at = None

    # ----------------------------------------------------------------------- scan

    async def scan_once(
        self,
        db: Optional[AsyncSession] = None,
        trigger: str = "scheduled",
    ) -> AutotraderStatus:
        """Runs exactly one full scan cycle (background loop or manual trigger)."""
        async with self._lock:
            if db is not None:
                await self._scan(db, trigger)
            else:
                async with AsyncSessionLocal() as session:
                    await self._scan(session, trigger)
        return self.get_status()

    async def _scan(self, db: AsyncSession, trigger: str) -> None:
        now = datetime.now(timezone.utc)
        self.last_scan_at = now
        self.scan_count += 1

        watchlist = settings.autotrader_watchlist
        await self._sync_news_if_due(db, watchlist, now)

        try:
            overview = await portfolio_service.get_overview(db=db)
            equity = max(float(overview.total_equity), 0.0)
            held_symbols = {p.symbol for p in overview.positions if p.quantity > 1e-9}
        except Exception as exc:  # noqa: BLE001
            logger.error(f"Autotrader could not load portfolio: {exc}")
            self.last_error = f"Portfolio unavailable: {exc}"
            self._add_event("ERROR", None, f"Portfolio unavailable: {exc}", level="error")
            return

        if trigger == "manual":
            logger.info("Autotrader manual scan requested.")

        for symbol in watchlist:
            try:
                gate = await self._evaluate_symbol(db, symbol, now)
                self._gates[symbol] = gate
                await self._act_on_gate(db, gate, now, equity, held_symbols)
            except asyncio.CancelledError:
                raise
            except Exception as exc:  # noqa: BLE001
                logger.warning(f"Autotrader evaluation failed for {symbol}: {exc}")
                self._gates[symbol] = self._error_gate(symbol, str(exc), now)

    async def _act_on_gate(
        self,
        db: AsyncSession,
        gate: Dict[str, Any],
        now: datetime,
        equity: float,
        held_symbols: set,
    ) -> None:
        symbol = gate["symbol"]
        managed = self._managed.get(symbol)

        if managed is not None:
            await self._manage_position(db, gate, managed, now)
            if symbol in self._managed:
                gate["decision"] = "HOLD"
            else:
                gate["decision"] = "WAIT"
                held_symbols.discard(symbol)
            return

        if gate["decision"] != "BUY":
            if gate["decision"] == "BLOCKED":
                self.blocked_count += 1
            return

        # Confluence is perfect - now the risk governor gets the final veto.
        block_reason = self._entry_block_reason(symbol, now, held_symbols)
        if block_reason:
            gate["decision"] = "BLOCKED"
            gate["reason"] = block_reason
            self.blocked_count += 1
            if gate["confidence_pct"] >= 100.0:
                self._add_event(
                    "BLOCKED",
                    symbol,
                    f"Perfect setup rejected by risk limits: {block_reason}",
                    level="warning",
                )
            return

        await self._execute_entry(db, gate, now, equity)
        if gate["decision"] == "BUY":
            held_symbols.add(symbol)

    async def _manage_position(
        self,
        db: AsyncSession,
        gate: Dict[str, Any],
        managed: Dict[str, Any],
        now: datetime,
    ) -> None:
        symbol = managed["symbol"]
        price = gate.get("price")

        if price is None:
            return

        managed["current_price"] = float(price)
        stop = float(managed["stop_loss"])
        target = float(managed["take_profit"])

        if price <= stop:
            await self._execute_exit(db, symbol, "STOP_LOSS", f"Stop-loss hit at {price:.2f} (stop {stop:.2f}).", now)
            gate["decision"] = "HOLD"
            return

        if price >= target:
            await self._execute_exit(db, symbol, "TAKE_PROFIT", f"Take-profit reached at {price:.2f} (target {target:.2f}).", now)
            gate["decision"] = "HOLD"
            return

        trend_check = next((c for c in gate["checks"] if c["key"] == "trend"), None)
        if trend_check is not None and not trend_check["passed"]:
            await self._execute_exit(
                db,
                symbol,
                "TREND_BREAK",
                "Trend structure invalidated below the 20/50 EMA stack; capital preserved.",
                now,
            )

    # ------------------------------------------------------------------ evaluation

    async def _evaluate_symbol(self, db: AsyncSession, symbol: str, now: datetime) -> Dict[str, Any]:
        timeframe = settings.AUTOTRADER_TIMEFRAME
        checks: List[Dict[str, Any]] = []

        try:
            history = await market_data_service.get_historical_candles(
                db,
                symbol,
                timeframe=timeframe,
                limit=settings.AUTOTRADER_CANDLE_LIMIT,
            )
            candles = history.get("candles") or []
            source = str(history.get("source") or "unknown")
        except Exception as exc:  # noqa: BLE001
            return self._error_gate(symbol, f"Market data unavailable: {exc}", now)

        min_candles = 60
        if len(candles) < min_candles:
            return self._error_gate(symbol, f"Insufficient history ({len(candles)} candles).", now)

        last_ts = self._parse_timestamp(candles[-1].get("timestamp"))
        tf_secs = TIMEFRAME_SECONDS.get(timeframe, 3600)
        max_age = tf_secs * max(1.0, settings.AUTOTRADER_MAX_DATA_AGE_BARS)
        age_seconds = (now - last_ts).total_seconds() if last_ts else float("inf")
        fresh = age_seconds <= max_age
        source_ok = source not in ("resilient_fallback", "database_stale_fallback", "unknown")
        checks.append(
            self._check(
                "fresh_data",
                "Fresh candle data",
                fresh,
                f"Latest candle {self._format_age(age_seconds)} old (max {max_age / 3600:.1f}h)",
                critical=True,
            )
        )
        checks.append(
            self._check(
                "live_source",
                "Live data integrity",
                source_ok,
                f"Source: {source}",
                critical=True,
            )
        )

        try:
            df = self._candles_to_df(candles)
            ind = self._compute_indicators(df)
        except Exception as exc:  # noqa: BLE001
            return self._error_gate(symbol, f"Indicator computation failed: {exc}", now)

        close = ind.get("close")
        ema20 = ind.get("ema20")
        ema50 = ind.get("ema50")
        rsi = ind.get("rsi")
        macd_line = ind.get("macd_line")
        macd_signal = ind.get("macd_signal")
        macd_hist = ind.get("macd_hist")
        macd_hist_prev = ind.get("macd_hist_prev")
        atr = ind.get("atr")
        vol_ma = ind.get("vol_ma")
        volume = ind.get("volume")
        prior_high = ind.get("prior_high")

        if None in (close, ema20, ema50, rsi, atr) or atr <= 0:
            return self._error_gate(symbol, "Indicators are still warming up (null values).", now)

        price = float(close)
        atr_pct = (atr / price) * 100.0 if price > 0 else 0.0

        # 1. Trend: price above a rising EMA20 which is above EMA50.
        trend_ok = bool(close > ema20 > ema50)
        checks.append(
            self._check(
                "trend",
                "Trend alignment",
                trend_ok,
                f"Close {close:.2f} | EMA20 {ema20:.2f} | EMA50 {ema50:.2f}",
                critical=True,
            )
        )

        # 2. Momentum: constructive but not overbought.
        rsi_ok = bool(settings.AUTOTRADER_RSI_MIN <= rsi <= settings.AUTOTRADER_RSI_MAX)
        checks.append(
            self._check(
                "momentum",
                "Momentum window",
                rsi_ok,
                f"RSI {rsi:.1f} (need {settings.AUTOTRADER_RSI_MIN:.0f}-{settings.AUTOTRADER_RSI_MAX:.0f})",
                critical=True,
            )
        )

        # 3. MACD confirmation and rising histogram.
        macd_ok = bool(
            macd_line is not None
            and macd_signal is not None
            and macd_hist is not None
            and macd_line > macd_signal
            and macd_hist > 0
            and (macd_hist_prev is None or macd_hist >= macd_hist_prev)
        )
        checks.append(
            self._check(
                "macd",
                "MACD confirmation",
                macd_ok,
                f"MACD {self._fmt(macd_line)} vs signal {self._fmt(macd_signal)} | histogram {self._fmt(macd_hist)}",
            )
        )

        # 4. Volume expansion.
        vol_ratio = (volume / vol_ma) if (volume is not None and vol_ma and vol_ma > 0) else 0.0
        volume_ok = bool(vol_ratio >= settings.AUTOTRADER_MIN_VOLUME_RATIO)
        checks.append(
            self._check(
                "volume",
                "Volume confirmation",
                volume_ok,
                f"{vol_ratio:.2f}x the 20-bar average (need {settings.AUTOTRADER_MIN_VOLUME_RATIO:.1f}x)",
            )
        )

        # 5. Breakout above the prior 20-bar high.
        breakout_ok = bool(prior_high is not None and close >= prior_high)
        checks.append(
            self._check(
                "breakout",
                "20-bar breakout",
                breakout_ok,
                f"Close {close:.2f} vs prior 20-bar high {self._fmt(prior_high)}",
            )
        )

        # 6. Volatility regime is tradable and not dead.
        volatility_ok = bool(settings.AUTOTRADER_MIN_ATR_PCT <= atr_pct <= settings.AUTOTRADER_MAX_ATR_PCT)
        checks.append(
            self._check(
                "volatility",
                "Volatility regime",
                volatility_ok,
                f"ATR {atr_pct:.2f}% of price (need {settings.AUTOTRADER_MIN_ATR_PCT:.2f}-{settings.AUTOTRADER_MAX_ATR_PCT:.1f}%)",
                critical=True,
            )
        )

        # 7. Not chasing a parabolic extension above the mean.
        extension_atr = (close - ema20) / atr if atr > 0 else 0.0
        extension_ok = bool(extension_atr <= settings.AUTOTRADER_MAX_EXTENSION_ATR)
        checks.append(
            self._check(
                "extension",
                "Entry not overextended",
                extension_ok,
                f"{extension_atr:.2f} ATR above EMA20 (max {settings.AUTOTRADER_MAX_EXTENSION_ATR:.1f})",
            )
        )

        # 8. FinBERT sentiment confirmation.
        sentiment = await self._symbol_sentiment(db, symbol, now)
        require_sentiment = bool(settings.AUTOTRADER_REQUIRE_SENTIMENT)
        if require_sentiment:
            sentiment_ok = bool(
                sentiment["articles"] >= 1
                and sentiment["score"] >= settings.AUTOTRADER_MIN_SENTIMENT_SCORE
                and sentiment["confidence"] >= settings.AUTOTRADER_MIN_SENTIMENT_CONFIDENCE
            )
            sentiment_value = (
                f"score {sentiment['score']:+.2f} | confidence {sentiment['confidence']:.2f} | "
                f"{sentiment['articles']} relevant article(s)"
            )
            if sentiment["articles"] == 0:
                sentiment_value = "No fresh FinBERT-confirmed news for this symbol"
            checks.append(
                self._check(
                    "sentiment",
                    "FinBERT sentiment",
                    sentiment_ok,
                    sentiment_value,
                    critical=True,
                )
            )
        else:
            checks.append(
                self._check(
                    "sentiment",
                    "FinBERT sentiment",
                    True,
                    f"Optional (score {sentiment['score']:+.2f}, {sentiment['articles']} articles)",
                    required=False,
                )
            )

        # Live quote for execution price sanity.
        quote_ok = True
        quote_source = "unknown"
        try:
            quote = await market_data_service.get_quote(symbol)
            quote_source = str(quote.get("source") or "unknown")
            quote_price = float(quote.get("price") or price)
            if quote_price > 0:
                price = quote_price
            quote_ok = quote_source != "fallback"
        except Exception:  # noqa: BLE001
            quote_ok = False

        checks.append(
            self._check(
                "quote",
                "Live quote available",
                quote_ok,
                f"Quote source: {quote_source}",
                critical=True,
            )
        )

        required_checks = [c for c in checks if c["required"]]
        passed_required = [c for c in required_checks if c["passed"]]
        confidence_pct = round((len(passed_required) / max(1, len(required_checks))) * 100.0, 1)
        failed = [c["label"] for c in required_checks if not c["passed"]]
        critical_failed = [c["label"] for c in required_checks if c["critical"] and not c["passed"]]
        threshold = float(settings.AUTOTRADER_MIN_CONFLUENCE_PCT)
        meets_threshold = confidence_pct >= threshold

        if not fresh or not source_ok or not quote_ok:
            decision = "DATA_BLOCKED"
            reason = "Data integrity veto: fresh, live, non-synthetic prices are mandatory."
        elif critical_failed:
            decision = "WAIT"
            reason = "Critical veto: " + ", ".join(critical_failed)
        elif not meets_threshold:
            decision = "WAIT"
            reason = (
                f"Confluence {confidence_pct:.0f}% is below the required {threshold:.0f}%. "
                "Failing: " + (", ".join(failed) if failed else "none")
            )
        else:
            decision = "BUY"
            reason = (
                f"All {len(required_checks)} confirmations agree ({confidence_pct:.0f}% confluence). "
                "Risk governor may still veto sizing or limits."
            )

        return {
            "symbol": symbol,
            "decision": decision,
            "confidence_pct": confidence_pct,
            "checks_passed": len(passed_required),
            "checks_required": len(required_checks),
            "checks": checks,
            "failed_checks": failed,
            "price": round(price, 2) if price else None,
            "atr": round(atr, 4),
            "atr_pct": round(atr_pct, 2),
            "rsi": round(rsi, 2),
            "sentiment_score": round(sentiment["score"], 4),
            "sentiment_confidence": round(sentiment["confidence"], 4),
            "sentiment_articles": sentiment["articles"],
            "reason": reason,
            "evaluated_at": now,
        }

    # ------------------------------------------------------------------- execution

    async def _execute_entry(
        self,
        db: AsyncSession,
        gate: Dict[str, Any],
        now: datetime,
        equity: float,
    ) -> None:
        symbol = gate["symbol"]
        price = float(gate.get("price") or 0.0)
        atr = float(gate.get("atr") or 0.0)
        if price <= 0 or atr <= 0:
            gate["decision"] = "BLOCKED"
            gate["reason"] = "Invalid price/ATR; entry skipped."
            return

        stop = price - settings.AUTOTRADER_STOP_ATR_MULT * atr
        target = price + settings.AUTOTRADER_TARGET_ATR_MULT * atr
        if stop <= 0 or stop >= price or target <= price:
            gate["decision"] = "BLOCKED"
            gate["reason"] = "ATR-based stop/target would be invalid; entry skipped."
            return

        try:
            overview = await portfolio_service.get_overview(db=db)
            cash = float(overview.cash_balance)
        except Exception as exc:  # noqa: BLE001
            gate["decision"] = "BLOCKED"
            gate["reason"] = f"Portfolio unavailable: {exc}"
            return

        per_share_risk = price - stop
        risk_amount = equity * (settings.AUTOTRADER_RISK_PER_TRADE_PCT / 100.0)
        qty_by_risk = risk_amount / per_share_risk if per_share_risk > 0 else 0.0
        qty_by_cap = (equity * (settings.AUTOTRADER_MAX_POSITION_PCT / 100.0)) / price
        qty_by_cash = (cash * 0.95) / price
        quantity = math.floor(min(qty_by_risk, qty_by_cap, qty_by_cash) * 10000) / 10000

        if quantity <= 0 or quantity * price < 10.0:
            gate["decision"] = "BLOCKED"
            gate["reason"] = "Calculated position size is below the $10 minimum."
            self.blocked_count += 1
            return

        try:
            await portfolio_service.execute_order(symbol=symbol, side="buy", quantity=quantity, db=db)
        except Exception as exc:  # noqa: BLE001
            gate["decision"] = "BLOCKED"
            gate["reason"] = f"Paper order rejected: {exc}"
            self._add_event("ERROR", symbol, f"Entry rejected: {exc}", level="error")
            return

        # Stop/target are anchored to the autopilot's own fill reference, not to a
        # pre-existing manual position's blended average entry (which could be far away).
        entry_price = price
        stop = entry_price - settings.AUTOTRADER_STOP_ATR_MULT * atr
        target = entry_price + settings.AUTOTRADER_TARGET_ATR_MULT * atr

        self._managed[symbol] = {
            "symbol": symbol,
            "quantity": quantity,
            "entry_price": entry_price,
            "current_price": entry_price,
            "stop_loss": max(0.0, stop),
            "take_profit": target,
            "opened_at": now,
            "confidence_pct": gate["confidence_pct"],
        }
        self.trades_opened += 1
        gate["decision"] = "BUY"
        gate["reason"] = (
            f"All {gate['checks_required']} confirmations passed (+{gate['confidence_pct']:.0f}%). "
            f"Bought {quantity} @ {entry_price:.2f}, stop {stop:.2f}, target {target:.2f}."
        )
        self._add_event(
            "ENTRY",
            symbol,
            f"AUTOPILOT BUY {quantity} @ {entry_price:.2f} | stop {stop:.2f} | target {target:.2f} | "
            f"confluence {gate['confidence_pct']:.0f}%",
            level="success",
        )
        logger.info(f"Autotrader opened paper long {symbol} x{quantity} @ {entry_price:.2f}")

    async def _execute_exit(self, db: AsyncSession, symbol: str, kind: str, message: str, now: datetime) -> None:
        managed = self._managed.get(symbol)
        if managed is None:
            return

        quantity = float(managed["quantity"])
        try:
            overview = await portfolio_service.get_overview(db=db)
            held = next((p.quantity for p in overview.positions if p.symbol == symbol), 0.0)
            if held <= 0:
                self._managed.pop(symbol, None)
                return
            quantity = min(quantity, held)
            await portfolio_service.execute_order(symbol=symbol, side="sell", quantity=quantity, db=db)
            self.trades_closed += 1
            self._add_event(kind, symbol, f"Autopilot exit ({kind}): {message}", level="success")
            logger.info(f"Autotrader closed {symbol} x{quantity} ({kind}).")
        except Exception as exc:  # noqa: BLE001
            logger.warning(f"Autotrader exit failed for {symbol}: {exc}")
            self._add_event("ERROR", symbol, f"Exit failed: {exc}", level="error")
        finally:
            self._managed.pop(symbol, None)
            self._cooldowns[symbol] = now

    def _entry_block_reason(self, symbol: str, now: datetime, held_symbols: set) -> Optional[str]:
        if len(held_symbols) >= settings.AUTOTRADER_MAX_POSITIONS:
            return (
                f"Portfolio already holds {len(held_symbols)} symbols "
                f"(cap {settings.AUTOTRADER_MAX_POSITIONS})."
            )

        cooldown_until = self._cooldowns.get(symbol)
        if cooldown_until is not None:
            if now < cooldown_until:
                remaining = (cooldown_until - now).total_seconds() / 60.0
                return f"Symbol cooldown active for another {remaining:.0f} minutes."
            self._cooldowns.pop(symbol, None)

        return None

    # ---------------------------------------------------------------- sentiment

    async def _symbol_sentiment(self, db: AsyncSession, symbol: str, now: datetime) -> Dict[str, Any]:
        cutoff = now - timedelta(hours=max(1, int(settings.AUTOTRADER_NEWS_LOOKBACK_HOURS)))
        empty = {"score": 0.0, "confidence": 0.0, "articles": 0}
        try:
            stmt = (
                select(NewsArticle, SentimentAnalysis)
                .join(SentimentAnalysis, SentimentAnalysis.news_id == NewsArticle.id)
                .where(NewsArticle.published_at >= cutoff)
                .order_by(NewsArticle.published_at.desc())
                .limit(150)
            )
            rows = (await db.execute(stmt)).all()
        except Exception as exc:  # noqa: BLE001
            logger.debug(f"Autotrader sentiment query failed for {symbol}: {exc}")
            return empty

        weighted_sum = 0.0
        weight_total = 0.0
        confidence_sum = 0.0
        relevant = 0
        half_life = 72.0
        decay = math.log(2.0) / half_life

        for article, sentiment in rows:
            if sentiment is None:
                continue
            try:
                entity = finbert_engine.extract_entities_and_relevance(article.title or "", target_symbol=symbol)
            except Exception:  # noqa: BLE001
                continue
            if entity.get("relevance_score", 0.0) < 0.6:
                continue

            published = article.published_at
            if published is None:
                continue
            if published.tzinfo is None:
                published = published.replace(tzinfo=timezone.utc)
            age_hours = max(0.0, (now - published).total_seconds() / 3600.0)
            if age_hours > settings.AUTOTRADER_NEWS_LOOKBACK_HOURS:
                continue

            net = float(sentiment.positive_score) - float(sentiment.negative_score)
            weight = math.exp(-decay * age_hours) * float(sentiment.confidence)
            weighted_sum += weight * net
            weight_total += weight
            confidence_sum += float(sentiment.confidence)
            relevant += 1

        if relevant == 0 or weight_total <= 1e-9:
            return empty

        return {
            "score": weighted_sum / weight_total,
            "confidence": confidence_sum / relevant,
            "articles": relevant,
        }

    async def _sync_news_if_due(self, db: AsyncSession, watchlist: List[str], now: datetime) -> None:
        if not settings.AUTOTRADER_NEWS_SYNC_ENABLED:
            return
        if os.getenv("TESTING") == "1":
            return
        if self.news_last_sync_at is not None:
            elapsed = (now - self.news_last_sync_at).total_seconds() / 60.0
            if elapsed < max(5, settings.AUTOTRADER_NEWS_SYNC_MINUTES):
                return

        self.news_last_sync_at = now
        try:
            await news_ingestion_service.fetch_and_ingest_news(db, symbols=watchlist, limit_per_symbol=5)
        except Exception as exc:  # noqa: BLE001
            logger.warning(f"Autotrader background news sync failed: {exc}")

    # ------------------------------------------------------------------- helpers

    @staticmethod
    def _candles_to_df(candles: List[Dict[str, Any]]) -> pl.DataFrame:
        return pl.DataFrame(
            {
                "open": [float(c["open"]) for c in candles],
                "high": [float(c["high"]) for c in candles],
                "low": [float(c["low"]) for c in candles],
                "close": [float(c["close"]) for c in candles],
                "volume": [float(c["volume"]) for c in candles],
            }
        )

    @classmethod
    def _compute_indicators(cls, df: pl.DataFrame) -> Dict[str, Any]:
        close = df["close"]
        ema20_series = close.ewm_mean(span=20)
        ema50_series = close.ewm_mean(span=50)
        macd = technical_engine.calc_macd(df)

        indicators = df.select(
            [
                close.alias("close"),
                df["volume"].alias("volume"),
                ema20_series.alias("ema20"),
                ema50_series.alias("ema50"),
                technical_engine.calc_rsi(df, period=14).alias("rsi"),
                macd["macd_line"].alias("macd_line"),
                macd["signal_line"].alias("macd_signal"),
                macd["histogram"].alias("macd_hist"),
                technical_engine.calc_atr(df, period=14).alias("atr"),
                df["volume"].rolling_mean(window_size=20).alias("vol_ma"),
                df["high"].shift(1).rolling_max(window_size=20).alias("prior_high"),
            ]
        )

        def last(column: str) -> Optional[float]:
            values = indicators[column].to_list()
            return cls._as_float(values[-1]) if values else None

        def prev(column: str) -> Optional[float]:
            values = indicators[column].to_list()
            return cls._as_float(values[-2]) if len(values) >= 2 else None

        return {
            "close": last("close"),
            "volume": last("volume"),
            "ema20": last("ema20"),
            "ema50": last("ema50"),
            "rsi": last("rsi"),
            "macd_line": last("macd_line"),
            "macd_signal": last("macd_signal"),
            "macd_hist": last("macd_hist"),
            "macd_hist_prev": prev("macd_hist"),
            "atr": last("atr"),
            "vol_ma": last("vol_ma"),
            "prior_high": last("prior_high"),
        }

    @staticmethod
    def _as_float(value: Any) -> Optional[float]:
        if value is None:
            return None
        try:
            out = float(value)
        except (TypeError, ValueError):
            return None
        if math.isnan(out) or math.isinf(out):
            return None
        return out

    @staticmethod
    def _parse_timestamp(value: Any) -> Optional[datetime]:
        if value is None:
            return None
        if isinstance(value, datetime):
            ts = value
        else:
            try:
                ts = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
            except Exception:  # noqa: BLE001
                return None
        if ts.tzinfo is None:
            ts = ts.replace(tzinfo=timezone.utc)
        return ts

    @staticmethod
    def _format_age(seconds: float) -> str:
        if seconds == float("inf"):
            return "unknown"
        if seconds < 120:
            return f"{seconds:.0f}s"
        if seconds < 7200:
            return f"{seconds / 60:.0f}m"
        return f"{seconds / 3600:.1f}h"

    @staticmethod
    def _fmt(value: Optional[float]) -> str:
        return "n/a" if value is None else f"{value:.2f}"

    @staticmethod
    def _check(key: str, label: str, passed: bool, value: str, critical: bool = False, required: bool = True) -> Dict[str, Any]:
        return {
            "key": key,
            "label": label,
            "passed": bool(passed),
            "critical": bool(critical),
            "required": bool(required),
            "value": value,
        }

    def _error_gate(self, symbol: str, message: str, now: datetime) -> Dict[str, Any]:
        return {
            "symbol": symbol,
            "decision": "ERROR",
            "confidence_pct": 0.0,
            "checks_passed": 0,
            "checks_required": 0,
            "checks": [],
            "failed_checks": ["Data / indicator availability"],
            "price": None,
            "atr": None,
            "atr_pct": None,
            "rsi": None,
            "sentiment_score": None,
            "sentiment_confidence": None,
            "sentiment_articles": 0,
            "reason": message,
            "evaluated_at": now,
        }

    def _add_event(self, kind: str, symbol: Optional[str], message: str, level: str = "info") -> None:
        self._event_seq += 1
        self._events.appendleft(
            {
                "id": self._event_seq,
                "timestamp": datetime.now(timezone.utc),
                "level": level,
                "kind": kind,
                "symbol": symbol,
                "message": message,
            }
        )

    # -------------------------------------------------------------------- status

    def get_status(self) -> AutotraderStatus:
        watchlist = settings.autotrader_watchlist
        gates: List[SymbolGate] = []
        for symbol in watchlist:
            gate = self._gates.get(symbol)
            if gate is None:
                gates.append(
                    SymbolGate(
                        symbol=symbol,
                        decision="WAIT",
                        reason="Awaiting first scan.",
                        evaluated_at=datetime.now(timezone.utc),
                    )
                )
                continue
            gates.append(
                SymbolGate(
                    symbol=gate["symbol"],
                    decision=gate["decision"],
                    confidence_pct=gate["confidence_pct"],
                    checks_passed=gate["checks_passed"],
                    checks_required=gate["checks_required"],
                    checks=[GateCheck(**c) for c in gate["checks"]],
                    failed_checks=gate["failed_checks"],
                    price=gate["price"],
                    atr=gate["atr"],
                    atr_pct=gate["atr_pct"],
                    rsi=gate["rsi"],
                    sentiment_score=gate["sentiment_score"],
                    sentiment_confidence=gate["sentiment_confidence"],
                    sentiment_articles=gate["sentiment_articles"],
                    reason=gate["reason"],
                    evaluated_at=gate["evaluated_at"],
                )
            )

        positions: List[AutotraderPosition] = []
        for managed in self._managed.values():
            entry = float(managed["entry_price"])
            current = float(managed.get("current_price", entry))
            qty = float(managed["quantity"])
            pnl = (current - entry) * qty
            pnl_pct = ((current - entry) / entry) * 100.0 if entry > 0 else 0.0
            positions.append(
                AutotraderPosition(
                    symbol=managed["symbol"],
                    quantity=round(qty, 4),
                    entry_price=round(entry, 2),
                    current_price=round(current, 2),
                    stop_loss=round(float(managed["stop_loss"]), 2),
                    take_profit=round(float(managed["take_profit"]), 2),
                    unrealized_pnl=round(pnl, 2),
                    unrealized_pnl_pct=round(pnl_pct, 2),
                    opened_at=managed["opened_at"],
                    confidence_pct=managed.get("confidence_pct", 0.0),
                )
            )

        events = [AutotraderEvent(**event) for event in list(self._events)[:50]]

        return AutotraderStatus(
            running=self.running,
            enabled=self.enabled,
            guard=GUARD_TEXT,
            disclaimer=DISCLAIMER_TEXT,
            config=AutotraderConfig(
                interval_seconds=settings.AUTOTRADER_INTERVAL_SECONDS,
                timeframe=settings.AUTOTRADER_TIMEFRAME,
                watchlist=watchlist,
                min_confluence_pct=settings.AUTOTRADER_MIN_CONFLUENCE_PCT,
                require_sentiment=settings.AUTOTRADER_REQUIRE_SENTIMENT,
                min_sentiment_score=settings.AUTOTRADER_MIN_SENTIMENT_SCORE,
                max_positions=settings.AUTOTRADER_MAX_POSITIONS,
                risk_per_trade_pct=settings.AUTOTRADER_RISK_PER_TRADE_PCT,
                max_position_pct=settings.AUTOTRADER_MAX_POSITION_PCT,
                stop_atr_mult=settings.AUTOTRADER_STOP_ATR_MULT,
                target_atr_mult=settings.AUTOTRADER_TARGET_ATR_MULT,
                cooldown_minutes=settings.AUTOTRADER_SYMBOL_COOLDOWN_MINUTES,
                rsi_band=f"{settings.AUTOTRADER_RSI_MIN:.0f}-{settings.AUTOTRADER_RSI_MAX:.0f}",
                min_volume_ratio=settings.AUTOTRADER_MIN_VOLUME_RATIO,
            ),
            last_scan_at=self.last_scan_at,
            next_scan_at=self.next_scan_at,
            scan_count=self.scan_count,
            trades_opened=self.trades_opened,
            trades_closed=self.trades_closed,
            blocked_count=self.blocked_count,
            news_last_sync_at=self.news_last_sync_at,
            last_error=self.last_error,
            gates=gates,
            positions=positions,
            events=events,
        )


autotrader_service = AutonomousTraderService()

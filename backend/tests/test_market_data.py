import pytest
from httpx import AsyncClient
from app.data_pipeline.yahoo_provider import yahoo_provider
from app.data_pipeline.crypto_provider import crypto_provider


@pytest.mark.asyncio
async def test_yahoo_provider_fetch_ohlcv():
    # Test fetching 5 days of AAPL daily candles
    df = await yahoo_provider.fetch_ohlcv("AAPL", timeframe="1d", limit=5)
    assert not df.is_empty()
    assert len(df) <= 5
    assert "timestamp" in df.columns
    assert "open" in df.columns
    assert "high" in df.columns
    assert "low" in df.columns
    assert "close" in df.columns
    assert "volume" in df.columns
    assert "vwap" in df.columns
    # Check price validity
    assert df["close"][0] > 0
    assert df["high"][0] >= df["low"][0]


@pytest.mark.asyncio
async def test_crypto_provider_normalization():
    norm = crypto_provider.normalize_symbol("BTC")
    assert norm == "BTC-USD"
    norm_eth = crypto_provider.normalize_symbol("ETH")
    assert norm_eth == "ETH-USD"


@pytest.mark.asyncio
async def test_market_history_api_endpoint(async_client: AsyncClient):
    # Call historical candles endpoint for AAPL
    response = await async_client.get("/api/v1/market/AAPL/history?timeframe=1d&limit=10")
    assert response.status_code == 200
    data = response.json()
    assert data["symbol"] == "AAPL"
    assert data["timeframe"] == "1d"
    assert "candles" in data
    assert len(data["candles"]) > 0
    first_candle = data["candles"][0]
    assert "open" in first_candle
    assert "close" in first_candle
    assert "timestamp" in first_candle


@pytest.mark.asyncio
async def test_market_quote_api_endpoint(async_client: AsyncClient):
    response = await async_client.get("/api/v1/market/AAPL/quote")
    assert response.status_code == 200
    data = response.json()
    assert data["symbol"] == "AAPL"
    assert data["price"] > 0
    assert "change" in data
    assert "change_percent" in data
    assert "day_high" in data
    assert "day_low" in data


@pytest.mark.asyncio
async def test_market_data_service_fallback_on_provider_empty(async_client: AsyncClient, db_session):
    """Verifies ISS-03 fix: Resilient fallback to DB or synthetic candles when Yahoo provider is throttled or empty."""
    from unittest.mock import patch
    import polars as pl
    from app.services.market_data_service import market_data_service

    empty_df = pl.DataFrame(schema={
        "timestamp": pl.Datetime(time_unit="us", time_zone="UTC"),
        "open": pl.Float64,
        "high": pl.Float64,
        "low": pl.Float64,
        "close": pl.Float64,
        "volume": pl.Float64,
        "vwap": pl.Float64,
    })

    with patch.object(yahoo_provider, "fetch_ohlcv", return_value=empty_df):
        res = await market_data_service.get_historical_candles(
            db=db_session,
            symbol="NVDA",
            timeframe="1d",
            limit=20,
            force_refresh=True,
        )
        assert res["symbol"] == "NVDA"
        assert res["total_candles"] >= 20
        assert len(res["candles"]) >= 20
        assert res["candles"][0]["close"] > 0
        assert res["source"] in ("resilient_fallback", "database_stale_fallback")


@pytest.mark.asyncio
async def test_stale_intraday_db_candles_refresh_from_provider(db_session):
    """Verifies stale 1m candles in DB are bypassed so live provider fetches today's candles."""
    from datetime import datetime, timedelta, timezone
    from unittest.mock import AsyncMock, patch
    import polars as pl
    from app.models.asset import Asset
    from app.models.market_data import MarketData
    from app.services.market_data_service import market_data_service
    from app.data_pipeline.data_cache import data_cache_service

    asset = Asset(
        symbol="BTC-USD",
        name="Bitcoin USD",
        asset_class="crypto",
        exchange="CRYPTO",
        currency="USD",
    )
    db_session.add(asset)
    await db_session.commit()
    await db_session.refresh(asset)

    # Seed stale 1m candles from 10 days ago
    stale_base = datetime.now(timezone.utc) - timedelta(days=10)
    stale_rows = [
        MarketData(
            asset_id=asset.id,
            timeframe="1m",
            timestamp=stale_base + timedelta(minutes=i),
            open=74000.0,
            high=74100.0,
            low=73900.0,
            close=74050.0,
            volume=100.0,
            vwap=74020.0,
        )
        for i in range(15)
    ]
    db_session.add_all(stale_rows)
    await db_session.commit()

    # Clear any cached key
    from app.services.cache_service import cache_service
    await cache_service.delete(data_cache_service._make_key("BTC-USD", "1m", 10))

    now_utc = datetime.now(timezone.utc).replace(second=0, microsecond=0)
    fresh_df = pl.DataFrame({
        "timestamp": [now_utc - timedelta(minutes=9 - i) for i in range(10)],
        "open": [51700.0 + i for i in range(10)],
        "high": [51750.0 + i for i in range(10)],
        "low": [51680.0 + i for i in range(10)],
        "close": [51720.0 + i for i in range(10)],
        "volume": [250.0] * 10,
        "vwap": [51715.0 + i for i in range(10)],
    })

    with patch.object(crypto_provider, "fetch_ohlcv", new=AsyncMock(return_value=fresh_df)):
        res = await market_data_service.get_historical_candles(
            db=db_session,
            symbol="BTC-USD",
            timeframe="1m",
            limit=10,
            force_refresh=False,
        )
        assert res["source"] == "provider_live"
        latest_returned = datetime.fromisoformat(res["candles"][-1]["timestamp"])
        assert latest_returned.date() == now_utc.date()
        assert abs(res["candles"][-1]["close"] - 51729.0) < 1e-6


@pytest.mark.asyncio
async def test_crypto_provider_1m_live_fetch():
    """Verifies CryptoDataProvider 1m live ingestion runs without logger NameError and returns today's candles."""
    from datetime import datetime, timezone

    df = await crypto_provider.fetch_ohlcv("BTC-USD", timeframe="1m", limit=30)
    assert not df.is_empty()
    latest_ts = df["timestamp"][-1]
    if hasattr(latest_ts, "to_pydatetime"):
        latest_ts = latest_ts.to_pydatetime()
    assert latest_ts.date() == datetime.now(timezone.utc).date()



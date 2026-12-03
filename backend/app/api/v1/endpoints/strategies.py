from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.core.database import get_db
from app.models.strategy import TradingStrategy
from app.schemas.strategy import StrategyCreate, StrategyUpdate, StrategyResponse

router = APIRouter()

LEGACY_STRATEGY_TYPES = {
    "ma_crossover",
    "rsi_reversal",
    "macd",
    "bollinger",
    "momentum",
    "sentiment",
    "combined",
}

PREBUILT_STRATEGIES = [
    {
        "name": "VWAP Institutional Reclaim",
        "description": "Rolling Anchored VWAP + 1.5σ deviation bands with Relative Volume (RVOL) orderflow confirmation.",
        "strategy_type": "vwap_reclaim",
        "parameters": {"vwap_window": 20, "std_mult": 1.5, "min_rvol": 1.05}
    },
    {
        "name": "SMC Liquidity Sweep & BOS",
        "description": "Smart Money Concepts stop-hunt sweep below Sell-Side Liquidity pools with displacement reclaim & Break of Structure.",
        "strategy_type": "smc_liquidity_sweep",
        "parameters": {"swing_lookback": 10, "sweep_wick_ratio": 0.55, "ema_trend": 50}
    },
    {
        "name": "Adaptive Supertrend + ADX",
        "description": "Volatility-adaptive ATR Supertrend trailing flips gated by ADX trend-strength regime filtering.",
        "strategy_type": "supertrend_adx",
        "parameters": {"atr_period": 10, "multiplier": 2.5, "adx_period": 14, "adx_threshold": 18.0}
    },
    {
        "name": "TTM Volatility Squeeze Breakout",
        "description": "Volatility Compression (Bollinger Bands inside Keltner Channels) release with directional momentum surge.",
        "strategy_type": "ttm_squeeze",
        "parameters": {"bb_period": 20, "bb_std": 2.0, "kc_mult": 1.5, "mom_period": 12}
    },
    {
        "name": "Statistical Z-Score Mean Reversion",
        "description": "Quantitative Z-score deviation from rolling fair value entering confirmed statistical oversold reversals.",
        "strategy_type": "zscore_stat_arb",
        "parameters": {"lookback": 20, "entry_z": 1.75, "exit_z": 0.5}
    },
    {
        "name": "Donchian ATR Trend Channel",
        "description": "Modern CTA / Managed Futures asymmetric breakout channels filtered by 50-EMA macro regime.",
        "strategy_type": "donchian_atr",
        "parameters": {"entry_period": 20, "exit_period": 10, "ema_filter": 50}
    },
    {
        "name": "AI FinBERT Alpha + Regime Decay",
        "description": "Exponentially time-decayed FinBERT news sentiment alpha fused with EMA/RSI regime confluence.",
        "strategy_type": "ai_sentiment_alpha",
        "parameters": {"half_life_hours": 72.0, "sentiment_threshold": 0.20, "min_confidence": 0.60}
    }
]


@router.get("", response_model=List[StrategyResponse], summary="List Trading Strategies")
async def list_strategies(db: AsyncSession = Depends(get_db)):
    """Lists all active modern strategies, migrating legacy prebuilt records and seeding defaults if needed."""
    stmt = select(TradingStrategy)
    result = await db.execute(stmt)
    existing = list(result.scalars().all())

    dirty = False
    existing_by_type = {}
    for s in existing:
        if s.strategy_type in LEGACY_STRATEGY_TYPES and s.is_active:
            s.is_active = False
            dirty = True
        existing_by_type[s.strategy_type] = s

    for item in PREBUILT_STRATEGIES:
        if item["strategy_type"] not in existing_by_type:
            db.add(TradingStrategy(**item, is_active=True))
            dirty = True

    if dirty:
        await db.commit()

    active_stmt = select(TradingStrategy).where(TradingStrategy.is_active == True).order_by(TradingStrategy.id)
    active_result = await db.execute(active_stmt)
    return list(active_result.scalars().all())


@router.post("", response_model=StrategyResponse, status_code=201, summary="Create Custom Strategy")
async def create_strategy(payload: StrategyCreate, db: AsyncSession = Depends(get_db)):
    """Creates a new algorithmic trading strategy."""
    strat = TradingStrategy(
        name=payload.name,
        description=payload.description,
        strategy_type=payload.strategy_type,
        is_active=payload.is_active,
        parameters=payload.parameters
    )
    db.add(strat)
    await db.commit()
    await db.refresh(strat)
    return strat


@router.get("/{strategy_id}", response_model=StrategyResponse, summary="Get Strategy by ID")
async def get_strategy(strategy_id: int, db: AsyncSession = Depends(get_db)):
    """Fetches a specific strategy."""
    stmt = select(TradingStrategy).where(TradingStrategy.id == strategy_id)
    result = await db.execute(stmt)
    strat = result.scalar_one_or_none()
    if not strat:
        raise HTTPException(status_code=404, detail="Strategy not found")
    return strat


@router.put("/{strategy_id}", response_model=StrategyResponse, summary="Update Strategy")
async def update_strategy(strategy_id: int, payload: StrategyUpdate, db: AsyncSession = Depends(get_db)):
    """Updates strategy parameters or configuration."""
    stmt = select(TradingStrategy).where(TradingStrategy.id == strategy_id)
    result = await db.execute(stmt)
    strat = result.scalar_one_or_none()
    if not strat:
        raise HTTPException(status_code=404, detail="Strategy not found")
    
    if payload.name is not None:
        strat.name = payload.name
    if payload.description is not None:
        strat.description = payload.description
    if payload.strategy_type is not None:
        strat.strategy_type = payload.strategy_type
    if payload.is_active is not None:
        strat.is_active = payload.is_active
    if payload.parameters is not None:
        strat.parameters = payload.parameters

    await db.commit()
    await db.refresh(strat)
    return strat


@router.delete("/{strategy_id}", summary="Delete Strategy")
async def delete_strategy(strategy_id: int, db: AsyncSession = Depends(get_db)):
    """Deletes a custom trading strategy."""
    stmt = select(TradingStrategy).where(TradingStrategy.id == strategy_id)
    result = await db.execute(stmt)
    strat = result.scalar_one_or_none()
    if not strat:
        raise HTTPException(status_code=404, detail="Strategy not found")
    await db.delete(strat)
    await db.commit()
    return {"message": "Strategy deleted successfully", "id": strategy_id}


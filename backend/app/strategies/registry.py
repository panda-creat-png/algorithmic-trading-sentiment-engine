from typing import Dict, Any, Type
from app.strategies.base import BaseStrategy
from app.strategies.vwap_reclaim import VWAPReclaimStrategy
from app.strategies.smc_liquidity_sweep import SMCLiquiditySweepStrategy
from app.strategies.supertrend_adx import SupertrendADXStrategy
from app.strategies.ttm_squeeze import TTMSqueezeStrategy
from app.strategies.zscore_stat_arb import ZScoreStatArbStrategy
from app.strategies.donchian_atr import DonchianATRStrategy
from app.strategies.ai_sentiment_alpha import AISentimentAlphaStrategy


STRATEGY_REGISTRY: Dict[str, Type[BaseStrategy]] = {
    "vwap_reclaim": VWAPReclaimStrategy,
    "smc_liquidity_sweep": SMCLiquiditySweepStrategy,
    "supertrend_adx": SupertrendADXStrategy,
    "ttm_squeeze": TTMSqueezeStrategy,
    "zscore_stat_arb": ZScoreStatArbStrategy,
    "donchian_atr": DonchianATRStrategy,
    "ai_sentiment_alpha": AISentimentAlphaStrategy,
}


def get_strategy(strategy_type: str, parameters: Dict[str, Any] = None) -> BaseStrategy:
    """
    Factory function to instantiate a strategy by its type key.

    Raises:
        ValueError if strategy_type is not registered.
    """
    cls = STRATEGY_REGISTRY.get(strategy_type.lower())
    if not cls:
        valid_types = ", ".join(STRATEGY_REGISTRY.keys())
        raise ValueError(f"Unknown strategy_type '{strategy_type}'. Valid types: {valid_types}")
    return cls(parameters=parameters or {})

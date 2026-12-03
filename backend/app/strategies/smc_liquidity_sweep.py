from typing import Dict, Any, Optional, List
import polars as pl
from app.strategies.base import BaseStrategy


class SMCLiquiditySweepStrategy(BaseStrategy):
    """
    Smart Money Concepts (SMC) Liquidity Sweep & Break of Structure (BOS) Strategy.

    Modern ICT / institutional market-structure logic:
    - Identifies prior rolling Sell-Side Liquidity (SSL) pools (`prev_swing_low`) and
      Buy-Side Liquidity (BSL) pools (`prev_swing_high`) strictly using past bars (`shift(1)`).
    - Long (+1): Bullish Stop-Hunt / Liquidity Sweep below `prev_swing_low` followed by
      an immediate high-conviction close back inside structure (strong close location)
      OR a clean Break of Structure (BOS) above `prev_swing_high` aligned with macro EMA.
    - Exit / Short (-1): Bearish liquidity sweep above `prev_swing_high` failing back
      inside structure OR bearish market structure break below `prev_swing_low`.
    """

    def __init__(self, parameters: Optional[Dict[str, Any]] = None):
        super().__init__(
            name="SMC Liquidity Sweep & BOS",
            strategy_type="smc_liquidity_sweep",
            parameters=parameters or {},
        )
        self.swing_lookback = int(self.get_parameter("swing_lookback", 10))
        self.sweep_wick_ratio = float(self.get_parameter("sweep_wick_ratio", 0.55))
        self.ema_trend = int(self.get_parameter("ema_trend", 50))

    def generate_signals(
        self,
        df: pl.DataFrame,
        news_sentiment: Optional[List[Dict[str, Any]]] = None,
    ) -> pl.DataFrame:
        min_bars = max(self.swing_lookback + 2, 12)
        if df.height < min_bars:
            return df.with_columns(pl.lit(0).cast(pl.Int32).alias("signal"))

        result = df.with_columns([
            pl.col("low").rolling_min(window_size=self.swing_lookback).shift(1).alias("prev_swing_low"),
            pl.col("high").rolling_max(window_size=self.swing_lookback).shift(1).alias("prev_swing_high"),
            pl.col("close").ewm_mean(span=self.ema_trend).alias("ema_macro"),
            (pl.col("high") - pl.col("low")).clip(lower_bound=1e-9).alias("_bar_range"),
            pl.col("close").shift(1).alias("_prev_close"),
        ])

        result = result.with_columns([
            ((pl.col("close") - pl.col("low")) / pl.col("_bar_range")).alias("_close_pos"),
        ])

        # Bullish SSL sweep + reclaim (stop hunt below prior low, strong bullish close back above)
        bullish_sweep = (
            (pl.col("low") < pl.col("prev_swing_low"))
            & (pl.col("close") > pl.col("prev_swing_low"))
            & (pl.col("_close_pos") >= self.sweep_wick_ratio)
        )

        # Bullish Break of Structure (BOS) above prior swing high in macro uptrend
        bullish_bos = (
            (pl.col("_prev_close") <= pl.col("prev_swing_high"))
            & (pl.col("close") > pl.col("prev_swing_high"))
            & (pl.col("close") > pl.col("ema_macro"))
        )

        # Bearish BSL sweep + rejection
        bearish_sweep = (
            (pl.col("high") > pl.col("prev_swing_high"))
            & (pl.col("close") < pl.col("prev_swing_high"))
            & (pl.col("_close_pos") <= (1.0 - self.sweep_wick_ratio))
        )

        # Bearish structure breakdown below prior swing low
        bearish_bos = (
            (pl.col("_prev_close") >= pl.col("prev_swing_low"))
            & (pl.col("close") < pl.col("prev_swing_low"))
        )

        result = result.with_columns(
            pl.when(bullish_sweep | bullish_bos)
            .then(pl.lit(1))
            .when(bearish_sweep | bearish_bos)
            .then(pl.lit(-1))
            .otherwise(pl.lit(0))
            .cast(pl.Int32)
            .alias("signal")
        ).drop(["_bar_range", "_prev_close", "_close_pos"])

        return result

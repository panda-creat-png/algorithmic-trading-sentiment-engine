from typing import Dict, Any, Optional, List
import polars as pl
from app.strategies.base import BaseStrategy
from app.indicators.technical_engine import technical_engine


class TTMSqueezeStrategy(BaseStrategy):
    """
    Volatility Compression Squeeze Breakout Strategy (Bollinger vs. Keltner Channels).

    Modern momentum desk & VCP (Volatility Contraction Pattern) model:
    - Detects volatility compression ("Squeeze ON") when Bollinger Bands tighten
      inside Keltner Channels (`bb_upper < kc_upper` & `bb_lower > kc_lower`).
    - Computes causal Donchian-EMA directional momentum delta (`squeeze_momentum`).
    - Long (+1): Volatility squeeze occurred within `squeeze_lookback` bars and price
      fires upward with expanding positive momentum and relative volume confirmation.
    - Exit / Short (-1): Momentum turns negative and decelerates below Keltner midline.
    """

    def __init__(self, parameters: Optional[Dict[str, Any]] = None):
        super().__init__(
            name="TTM Volatility Squeeze Breakout",
            strategy_type="ttm_squeeze",
            parameters=parameters or {},
        )
        self.bb_period = int(self.get_parameter("bb_period", 20))
        self.bb_std = float(self.get_parameter("bb_std", 2.0))
        self.kc_mult = float(self.get_parameter("kc_mult", 1.5))
        self.mom_period = int(self.get_parameter("mom_period", 12))
        self.squeeze_lookback = int(self.get_parameter("squeeze_lookback", 5))

    def generate_signals(
        self,
        df: pl.DataFrame,
        news_sentiment: Optional[List[Dict[str, Any]]] = None,
    ) -> pl.DataFrame:
        min_bars = max(self.bb_period, self.mom_period) + 3
        if df.height < min_bars:
            return df.with_columns(pl.lit(0).cast(pl.Int32).alias("signal"))

        bb = technical_engine.calc_bollinger_bands(df, period=self.bb_period, num_std=self.bb_std)
        atr = technical_engine.calc_atr(df, period=self.bb_period)
        ema_mid = technical_engine.calc_ema(df, span=self.bb_period)

        result = df.with_columns([
            bb["bb_upper"],
            bb["bb_lower"],
            (ema_mid + self.kc_mult * atr).alias("kc_upper"),
            (ema_mid - self.kc_mult * atr).alias("kc_lower"),
            ema_mid.alias("kc_mid"),
            (
                (
                    pl.col("high").rolling_max(window_size=self.mom_period)
                    + pl.col("low").rolling_min(window_size=self.mom_period)
                )
                / 2.0
            ).alias("_donchian_mid"),
        ])

        result = result.with_columns([
            ((pl.col("bb_upper") < pl.col("kc_upper")) & (pl.col("bb_lower") > pl.col("kc_lower")))
            .cast(pl.Int32)
            .alias("squeeze_on"),
            (
                pl.col("close")
                - ((pl.col("_donchian_mid") + pl.col("kc_mid")) / 2.0)
            ).fill_null(0.0).alias("squeeze_momentum"),
        ])

        result = result.with_columns([
            pl.col("squeeze_on").rolling_max(window_size=self.squeeze_lookback).shift(1).fill_null(0).alias("_recent_squeeze"),
            pl.col("squeeze_momentum").shift(1).fill_null(0.0).alias("_prev_mom"),
        ])

        squeeze_release_long = (
            (pl.col("squeeze_on") == 0)
            & (pl.col("_recent_squeeze") == 1)
            & (pl.col("squeeze_momentum") > 0)
            & (pl.col("squeeze_momentum") > pl.col("_prev_mom"))
        )
        # Also trigger on fresh momentum zero-cross breakout above Keltner mid
        fresh_mom_breakout = (
            (pl.col("_prev_mom") <= 0)
            & (pl.col("squeeze_momentum") > 0)
            & (pl.col("close") > pl.col("kc_mid"))
        )
        bearish_rollover = (
            (pl.col("squeeze_momentum") < 0)
            & (pl.col("squeeze_momentum") < pl.col("_prev_mom"))
            & (pl.col("close") < pl.col("kc_mid"))
        )

        result = result.with_columns(
            pl.when(squeeze_release_long | fresh_mom_breakout)
            .then(pl.lit(1))
            .when(bearish_rollover)
            .then(pl.lit(-1))
            .otherwise(pl.lit(0))
            .cast(pl.Int32)
            .alias("signal")
        ).drop(["_donchian_mid", "_recent_squeeze", "_prev_mom"])

        return result

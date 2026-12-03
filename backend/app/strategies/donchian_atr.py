from typing import Dict, Any, Optional, List
import polars as pl
from app.strategies.base import BaseStrategy
from app.indicators.technical_engine import technical_engine


class DonchianATRStrategy(BaseStrategy):
    """
    Adaptive Donchian Channel + ATR Volatility Regime Strategy (Modern CTA / Managed Futures).

    Systematic trend-capture framework used by CTAs (Winton / AQR / Man AHL style):
    - Uses strictly causal shifted price channels (`entry_period` breakout, `exit_period` trailing exit).
    - Filters breakout entries with macro EMA alignment (`ema_filter`) so counter-trend noise is ignored.
    - Long (+1): Close breaks above prior `entry_period`-bar high (`close > upper_entry`) with
      macro trend support (`close > ema_filter`).
    - Exit / Short (-1): Close breaks below prior `exit_period`-bar low (`close < lower_exit`).
    """

    def __init__(self, parameters: Optional[Dict[str, Any]] = None):
        super().__init__(
            name="Donchian ATR Trend Channel",
            strategy_type="donchian_atr",
            parameters=parameters or {},
        )
        self.entry_period = int(self.get_parameter("entry_period", 20))
        self.exit_period = int(self.get_parameter("exit_period", 10))
        self.ema_filter = int(self.get_parameter("ema_filter", 50))

    def generate_signals(
        self,
        df: pl.DataFrame,
        news_sentiment: Optional[List[Dict[str, Any]]] = None,
    ) -> pl.DataFrame:
        min_bars = max(self.entry_period, self.exit_period) + 2
        if df.height < min_bars:
            return df.with_columns(pl.lit(0).cast(pl.Int32).alias("signal"))

        atr = technical_engine.calc_atr(df, period=14)

        result = df.with_columns([
            pl.col("high").rolling_max(window_size=self.entry_period).shift(1).alias("upper_entry"),
            pl.col("low").rolling_min(window_size=self.exit_period).shift(1).alias("lower_exit"),
            pl.col("close").ewm_mean(span=self.ema_filter).alias("ema_regime"),
            atr.alias("atr"),
            pl.col("close").shift(1).alias("_prev_close"),
        ])

        result = result.with_columns([
            pl.col("upper_entry").shift(1).alias("_prev_upper"),
            pl.col("lower_exit").shift(1).alias("_prev_lower"),
        ])

        breakout_long = (
            (pl.col("close") > pl.col("upper_entry"))
            & (pl.col("_prev_close") <= pl.col("_prev_upper"))
            & (pl.col("close") > pl.col("ema_regime"))
        )

        breakdown_exit = (
            (pl.col("close") < pl.col("lower_exit"))
            & (pl.col("_prev_close") >= pl.col("_prev_lower"))
        )

        result = result.with_columns(
            pl.when(breakout_long)
            .then(pl.lit(1))
            .when(breakdown_exit)
            .then(pl.lit(-1))
            .otherwise(pl.lit(0))
            .cast(pl.Int32)
            .alias("signal")
        ).drop(["_prev_close", "_prev_upper", "_prev_lower"])

        return result

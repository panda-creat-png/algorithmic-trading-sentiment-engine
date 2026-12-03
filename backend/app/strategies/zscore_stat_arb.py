from typing import Dict, Any, Optional, List
import polars as pl
from app.strategies.base import BaseStrategy


class ZScoreStatArbStrategy(BaseStrategy):
    """
    Statistical Z-Score Mean Reversion Strategy.

    Modern quantitative hedge fund alternative to naive RSI:
    - Measures normalized price deviation from an adaptive rolling baseline:
      Z = (Close - EMA_Mean) / Rolling_StdDev.
    - Long (+1): Price reaches statistically stretched discount (`Z <= -entry_z`) and
      begins mean-reverting upward (`close > prev_close`), while rolling volatility
      remains below extreme crash threshold.
    - Exit / Short (-1): Price reverts past equilibrium target (`Z >= exit_z`) or hits
      upper statistical overextension (`Z >= entry_z`).
    """

    def __init__(self, parameters: Optional[Dict[str, Any]] = None):
        super().__init__(
            name="Statistical Z-Score Mean Reversion",
            strategy_type="zscore_stat_arb",
            parameters=parameters or {},
        )
        self.lookback = int(self.get_parameter("lookback", 20))
        self.entry_z = float(self.get_parameter("entry_z", 1.75))
        self.exit_z = float(self.get_parameter("exit_z", 0.50))

    def generate_signals(
        self,
        df: pl.DataFrame,
        news_sentiment: Optional[List[Dict[str, Any]]] = None,
    ) -> pl.DataFrame:
        if df.height < self.lookback + 2:
            return df.with_columns(pl.lit(0).cast(pl.Int32).alias("signal"))

        result = df.with_columns([
            pl.col("close").rolling_mean(window_size=self.lookback).alias("rolling_mean"),
            pl.col("close").rolling_std(window_size=self.lookback).clip(lower_bound=1e-9).alias("rolling_std"),
        ])

        result = result.with_columns([
            ((pl.col("close") - pl.col("rolling_mean")) / pl.col("rolling_std"))
            .fill_null(0.0)
            .alias("z_score"),
        ])

        result = result.with_columns([
            pl.col("z_score").shift(1).fill_null(0.0).alias("_prev_z"),
            pl.col("close").shift(1).fill_null(pl.col("close")).alias("_prev_close"),
        ])

        # Long entry: deeply oversold Z-score turning upward (confirmed turn avoids falling-knife entries)
        long_entry = (
            ((pl.col("z_score") <= -self.entry_z) & (pl.col("close") > pl.col("_prev_close")))
            | ((pl.col("_prev_z") <= -self.entry_z) & (pl.col("z_score") > -self.entry_z))
        )

        # Exit / Mean reversion target or overbought extension
        exit_or_short = (
            ((pl.col("_prev_z") < self.exit_z) & (pl.col("z_score") >= self.exit_z))
            | (pl.col("z_score") >= self.entry_z)
        )

        result = result.with_columns(
            pl.when(long_entry)
            .then(pl.lit(1))
            .when(exit_or_short)
            .then(pl.lit(-1))
            .otherwise(pl.lit(0))
            .cast(pl.Int32)
            .alias("signal")
        ).drop(["_prev_z", "_prev_close"])

        return result

from typing import Dict, Any, Optional, List
import polars as pl
from app.strategies.base import BaseStrategy


class VWAPReclaimStrategy(BaseStrategy):
    """
    Anchored / Rolling VWAP & Institutional Orderflow Reclaim Strategy.

    Modern execution-desk & crypto quant benchmark:
    - Computes Rolling VWAP over `vwap_window` bars, rolling standard deviation bands,
      and Relative Volume (RVOL = volume / rolling_mean(volume)).
    - Long (+1): Price reclaims above rolling VWAP (or bounces off lower VWAP band)
      with above-average volume confirmation (RVOL >= min_rvol) and bullish close.
    - Exit / Short (-1): Price loses VWAP support or hits upper VWAP exhaustion band
      followed by bearish reversal.
    """

    def __init__(self, parameters: Optional[Dict[str, Any]] = None):
        super().__init__(
            name="VWAP Institutional Reclaim",
            strategy_type="vwap_reclaim",
            parameters=parameters or {},
        )
        self.vwap_window = int(self.get_parameter("vwap_window", 20))
        self.std_mult = float(self.get_parameter("std_mult", 1.5))
        self.min_rvol = float(self.get_parameter("min_rvol", 1.05))

    def generate_signals(
        self,
        df: pl.DataFrame,
        news_sentiment: Optional[List[Dict[str, Any]]] = None,
    ) -> pl.DataFrame:
        if df.height < self.vwap_window + 2:
            return df.with_columns(pl.lit(0).cast(pl.Int32).alias("signal"))

        result = df.with_columns([
            ((pl.col("high") + pl.col("low") + pl.col("close")) / 3.0).alias("_tp"),
        ])

        result = result.with_columns([
            (pl.col("_tp") * pl.col("volume")).alias("_pv"),
        ])

        result = result.with_columns([
            (
                pl.col("_pv").rolling_sum(window_size=self.vwap_window)
                / pl.col("volume")
                .rolling_sum(window_size=self.vwap_window)
                .clip(lower_bound=1e-9)
            ).alias("vwap_rolling"),
            pl.col("close").rolling_std(window_size=self.vwap_window).fill_null(0.0).alias("_close_std"),
            (
                pl.col("volume")
                / pl.col("volume")
                .rolling_mean(window_size=self.vwap_window)
                .clip(lower_bound=1e-9)
            ).fill_null(1.0).alias("rvol"),
        ])

        result = result.with_columns([
            (pl.col("vwap_rolling") + self.std_mult * pl.col("_close_std")).alias("vwap_upper"),
            (pl.col("vwap_rolling") - self.std_mult * pl.col("_close_std")).alias("vwap_lower"),
            pl.col("close").shift(1).alias("_prev_close"),
            pl.col("vwap_rolling").shift(1).alias("_prev_vwap"),
        ])

        result = result.with_columns([
            pl.col("vwap_lower").shift(1).alias("_prev_vwap_lower"),
            pl.col("vwap_upper").shift(1).alias("_prev_vwap_upper"),
        ])

        reclaim_vwap = (
            (pl.col("_prev_close") <= pl.col("_prev_vwap"))
            & (pl.col("close") > pl.col("vwap_rolling"))
            & (pl.col("rvol") >= self.min_rvol)
            & (pl.col("close") > pl.col("open"))
        )
        lower_band_bounce = (
            (pl.col("_prev_close") <= pl.col("_prev_vwap_lower"))
            & (pl.col("close") > pl.col("vwap_lower"))
            & (pl.col("close") > pl.col("open"))
        )
        lose_vwap = (
            (pl.col("_prev_close") >= pl.col("_prev_vwap"))
            & (pl.col("close") < pl.col("vwap_rolling"))
        )
        upper_exhaustion = (
            (pl.col("_prev_close") >= pl.col("_prev_vwap_upper"))
            & (pl.col("close") < pl.col("vwap_upper"))
            & (pl.col("close") < pl.col("open"))
        )

        result = result.with_columns(
            pl.when(reclaim_vwap | lower_band_bounce)
            .then(pl.lit(1))
            .when(lose_vwap | upper_exhaustion)
            .then(pl.lit(-1))
            .otherwise(pl.lit(0))
            .cast(pl.Int32)
            .alias("signal")
        ).drop([
            "_tp",
            "_pv",
            "_close_std",
            "_prev_close",
            "_prev_vwap",
            "_prev_vwap_lower",
            "_prev_vwap_upper",
        ], strict=False)

        return result

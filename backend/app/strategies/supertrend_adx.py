from typing import Dict, Any, Optional, List
import polars as pl
from app.strategies.base import BaseStrategy
from app.indicators.technical_engine import technical_engine


class SupertrendADXStrategy(BaseStrategy):
    """
    Adaptive Supertrend + ADX Regime Filter Strategy.

    Modern volatility-adaptive trend-following benchmark:
    - Computes ATR trailing Supertrend bands (`atr_period`, `multiplier`) strictly causally.
    - Computes ADX (`adx_period`) to measure directional trend strength and suppress choppy
      sideways whipsaws when `ADX < adx_threshold`.
    - Long (+1): Supertrend flips Bullish (`1`) with active trend regime (`ADX >= adx_threshold`)
      or ADX breaks above threshold while Supertrend is bullish.
    - Exit / Short (-1): Supertrend flips Bearish (`-1`).
    """

    def __init__(self, parameters: Optional[Dict[str, Any]] = None):
        super().__init__(
            name="Adaptive Supertrend + ADX",
            strategy_type="supertrend_adx",
            parameters=parameters or {},
        )
        self.atr_period = int(self.get_parameter("atr_period", 10))
        self.multiplier = float(self.get_parameter("multiplier", 2.5))
        self.adx_period = int(self.get_parameter("adx_period", 14))
        self.adx_threshold = float(self.get_parameter("adx_threshold", 18.0))

    def generate_signals(
        self,
        df: pl.DataFrame,
        news_sentiment: Optional[List[Dict[str, Any]]] = None,
    ) -> pl.DataFrame:
        min_bars = max(self.atr_period, self.adx_period) + 3
        if df.height < min_bars:
            return df.with_columns(pl.lit(0).cast(pl.Int32).alias("signal"))

        atr_expr = technical_engine.calc_atr(df, period=self.atr_period)
        atr_series = df.select(atr_expr.alias("atr"))["atr"]

        # Compute directional movement & ADX causally
        highs = df["high"].to_list()
        lows = df["low"].to_list()
        closes = df["close"].to_list()
        atrs = atr_series.to_list()
        n = len(closes)

        # Directional movement (+DM, -DM, TR)
        plus_dm = [0.0] * n
        minus_dm = [0.0] * n
        tr_list = [0.0] * n
        for i in range(1, n):
            up_move = highs[i] - highs[i - 1]
            down_move = lows[i - 1] - lows[i]
            plus_dm[i] = up_move if (up_move > down_move and up_move > 0) else 0.0
            minus_dm[i] = down_move if (down_move > up_move and down_move > 0) else 0.0
            tr_list[i] = max(
                highs[i] - lows[i],
                abs(highs[i] - closes[i - 1]),
                abs(lows[i] - closes[i - 1]),
            )

        alpha = 1.0 / max(1, self.adx_period)
        sm_tr = 0.0
        sm_plus = 0.0
        sm_minus = 0.0
        dx_val = 0.0
        adx_val = 20.0

        adx_series: List[float] = [20.0] * n
        st_upper = [0.0] * n
        st_lower = [0.0] * n
        st_dir = [1] * n
        signals = [0] * n

        for i in range(n):
            # 1. Causal ADX update
            if i > 0:
                sm_tr = (1.0 - alpha) * sm_tr + alpha * tr_list[i]
                sm_plus = (1.0 - alpha) * sm_plus + alpha * plus_dm[i]
                sm_minus = (1.0 - alpha) * sm_minus + alpha * minus_dm[i]
                if sm_tr > 1e-9:
                    di_plus = 100.0 * (sm_plus / sm_tr)
                    di_minus = 100.0 * (sm_minus / sm_tr)
                    di_sum = di_plus + di_minus
                    dx_val = 100.0 * abs(di_plus - di_minus) / di_sum if di_sum > 1e-9 else 0.0
                    adx_val = (1.0 - alpha) * adx_val + alpha * dx_val
            adx_series[i] = adx_val

            # 2. Causal Supertrend band calculation
            hl2 = (highs[i] + lows[i]) / 2.0
            atr_i = atrs[i] if atrs[i] is not None else 0.0
            basic_upper = hl2 + self.multiplier * atr_i
            basic_lower = hl2 - self.multiplier * atr_i

            if i == 0:
                st_upper[i] = basic_upper
                st_lower[i] = basic_lower
                st_dir[i] = 1
                continue

            # Clamp upper/lower trailing bands
            st_upper[i] = (
                basic_upper
                if (basic_upper < st_upper[i - 1] or closes[i - 1] > st_upper[i - 1])
                else st_upper[i - 1]
            )
            st_lower[i] = (
                basic_lower
                if (basic_lower > st_lower[i - 1] or closes[i - 1] < st_lower[i - 1])
                else st_lower[i - 1]
            )

            if st_dir[i - 1] == 1:
                st_dir[i] = -1 if closes[i] < st_lower[i] else 1
            else:
                st_dir[i] = 1 if closes[i] > st_upper[i] else -1

            # 3. Signal generation (zero look-ahead)
            if i >= min_bars:
                flipped_bull = st_dir[i - 1] == -1 and st_dir[i] == 1
                flipped_bear = st_dir[i - 1] == 1 and st_dir[i] == -1
                adx_breakout = (
                    st_dir[i] == 1
                    and adx_series[i - 1] < self.adx_threshold
                    and adx_series[i] >= self.adx_threshold
                )

                if (flipped_bull and adx_series[i] >= self.adx_threshold) or adx_breakout:
                    signals[i] = 1
                elif flipped_bear:
                    signals[i] = -1

        return df.with_columns([
            pl.Series("supertrend_dir", st_dir, dtype=pl.Int32),
            pl.Series("adx", adx_series, dtype=pl.Float64),
            pl.Series("signal", signals, dtype=pl.Int32),
        ])

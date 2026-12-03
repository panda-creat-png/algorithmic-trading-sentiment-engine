import math
from datetime import datetime, timezone
from typing import Dict, Any, Optional, List
import polars as pl
from app.strategies.base import BaseStrategy
from app.indicators.technical_engine import technical_engine


class AISentimentAlphaStrategy(BaseStrategy):
    """
    AI FinBERT Sentiment Decay + Multi-Factor Regime Alpha Strategy.

    2025-2026 Quant AI Research Standard:
    - Applies exponential time-decay weighting (`exp(-ln(2) * age_hours / half_life_hours)`)
      to FinBERT news sentiment scores ingested strictly at `published_at <= candle_ts`
      (zero look-ahead bias).
    - Fuses time-decayed NLP sentiment alpha with rolling VWAP/EMA momentum & RSI
      confluence so institutional sentiment drift triggers high-conviction entries
      and gracefully adapts even during low-news-volume windows.
    """

    def __init__(self, parameters: Optional[Dict[str, Any]] = None):
        super().__init__(
            name="AI FinBERT Alpha + Regime Decay",
            strategy_type="ai_sentiment_alpha",
            parameters=parameters or {},
        )
        self.half_life_hours = float(self.get_parameter("half_life_hours", 72.0))
        self.sentiment_threshold = float(self.get_parameter("sentiment_threshold", 0.20))
        self.min_confidence = float(self.get_parameter("min_confidence", 0.60))
        self.rsi_period = int(self.get_parameter("rsi_period", 14))

    def generate_signals(
        self,
        df: pl.DataFrame,
        news_sentiment: Optional[List[Dict[str, Any]]] = None,
    ) -> pl.DataFrame:
        if df.is_empty() or df.height < self.rsi_period + 2:
            return df.with_columns(pl.lit(0).cast(pl.Int32).alias("signal"))

        rsi_series = technical_engine.calc_rsi(df, period=self.rsi_period).alias("rsi")
        ema_fast = technical_engine.calc_ema(df, span=12).alias("ema_12")
        ema_slow = technical_engine.calc_ema(df, span=26).alias("ema_26")
        result = df.with_columns([rsi_series, ema_fast, ema_slow])

        # Chronologically index news strictly <= candle_ts
        sorted_news = []
        if news_sentiment:
            for item in news_sentiment:
                pub_time = item.get("published_at")
                if isinstance(pub_time, str):
                    try:
                        pub_time = datetime.fromisoformat(pub_time.replace("Z", "+00:00"))
                    except Exception:
                        continue
                if pub_time:
                    if pub_time.tzinfo is None:
                        pub_time = pub_time.replace(tzinfo=timezone.utc)
                    sorted_news.append((pub_time, item))
            sorted_news.sort(key=lambda x: x[0])

        timestamps = result["timestamp"].to_list()
        rsi_vals = result["rsi"].to_list()
        ema12_vals = result["ema_12"].to_list()
        ema26_vals = result["ema_26"].to_list()

        active_news: List[tuple] = []
        news_idx = 0
        decay_lambda = math.log(2.0) / max(1.0, self.half_life_hours)

        signals: List[int] = []
        decayed_scores: List[float] = []

        for i, candle_ts in enumerate(timestamps):
            if hasattr(candle_ts, "tzinfo") and candle_ts.tzinfo is None:
                candle_ts = candle_ts.replace(tzinfo=timezone.utc)

            while news_idx < len(sorted_news) and sorted_news[news_idx][0] <= candle_ts:
                pub_ts, item = sorted_news[news_idx]
                conf = float(item.get("confidence", 0.0))
                if conf >= self.min_confidence:
                    net_sent = float(item.get("positive_score", 0.0)) - float(item.get("negative_score", 0.0))
                    active_news.append((pub_ts, net_sent, conf))
                news_idx += 1

            # Compute exponential time-decayed sentiment alpha
            weighted_sum = 0.0
            weight_total = 0.0
            for pub_ts, net_sent, conf in active_news:
                age_hours = max(0.0, (candle_ts - pub_ts).total_seconds() / 3600.0)
                if age_hours > self.half_life_hours * 5.0:
                    continue
                w = math.exp(-decay_lambda * age_hours) * conf
                weighted_sum += w * net_sent
                weight_total += w

            decayed_sent = (weighted_sum / weight_total) if weight_total > 1e-9 else 0.0
            decayed_scores.append(round(decayed_sent, 4))

            rsi_v = rsi_vals[i]
            e12 = ema12_vals[i]
            e26 = ema26_vals[i]

            sig = 0
            if rsi_v is not None and e12 is not None and e26 is not None:
                tech_bull = (e12 > e26) and (rsi_v >= 50.0)
                tech_bear = (e12 < e26) or (rsi_v < 45.0)

                if active_news and weight_total > 1e-9:
                    # Confluence of AI FinBERT decayed alpha + trend momentum
                    if decayed_sent >= self.sentiment_threshold and tech_bull:
                        sig = 1
                    elif decayed_sent <= -self.sentiment_threshold and tech_bear:
                        sig = -1
                else:
                    # Fallback to adaptive EMA + RSI regime transition when news feed is empty
                    prev_e12 = ema12_vals[i - 1] if i > 0 else e12
                    prev_e26 = ema26_vals[i - 1] if i > 0 else e26
                    if prev_e12 <= prev_e26 and e12 > e26 and rsi_v >= 50.0:
                        sig = 1
                    elif prev_e12 >= prev_e26 and e12 < e26:
                        sig = -1

            signals.append(sig)

        return result.with_columns([
            pl.Series("ai_sentiment_alpha", decayed_scores, dtype=pl.Float64),
            pl.Series("signal", signals, dtype=pl.Int32),
        ])

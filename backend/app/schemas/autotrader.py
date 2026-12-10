from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, Field


class GateCheck(BaseModel):
    key: str
    label: str
    passed: bool
    critical: bool = False
    required: bool = True
    value: str = ""


class SymbolGate(BaseModel):
    symbol: str
    decision: str  # BUY | WAIT | HOLD | BLOCKED | DATA_BLOCKED | ERROR
    confidence_pct: float = 0.0
    checks_passed: int = 0
    checks_required: int = 0
    checks: List[GateCheck] = Field(default_factory=list)
    failed_checks: List[str] = Field(default_factory=list)
    price: Optional[float] = None
    atr: Optional[float] = None
    atr_pct: Optional[float] = None
    rsi: Optional[float] = None
    sentiment_score: Optional[float] = None
    sentiment_confidence: Optional[float] = None
    sentiment_articles: int = 0
    reason: str = ""
    evaluated_at: datetime


class AutotraderPosition(BaseModel):
    symbol: str
    quantity: float
    entry_price: float
    current_price: float
    stop_loss: float
    take_profit: float
    unrealized_pnl: float
    unrealized_pnl_pct: float
    opened_at: datetime
    confidence_pct: float = 0.0


class AutotraderEvent(BaseModel):
    id: int
    timestamp: datetime
    level: str  # info | success | warning | error
    kind: str  # ENTRY | EXIT | BLOCKED | SCAN | ERROR
    symbol: Optional[str] = None
    message: str


class AutotraderConfig(BaseModel):
    interval_seconds: int
    timeframe: str
    watchlist: List[str]
    min_confluence_pct: float
    require_sentiment: bool
    min_sentiment_score: float
    max_positions: int
    risk_per_trade_pct: float
    max_position_pct: float
    stop_atr_mult: float
    target_atr_mult: float
    cooldown_minutes: int
    rsi_band: str
    min_volume_ratio: float


class AutotraderStatus(BaseModel):
    running: bool
    enabled: bool
    mode: str = "PAPER"
    paper_trading: bool = True
    guard: str
    disclaimer: str
    config: AutotraderConfig
    last_scan_at: Optional[datetime] = None
    next_scan_at: Optional[datetime] = None
    scan_count: int = 0
    trades_opened: int = 0
    trades_closed: int = 0
    blocked_count: int = 0
    news_last_sync_at: Optional[datetime] = None
    last_error: Optional[str] = None
    gates: List[SymbolGate] = Field(default_factory=list)
    positions: List[AutotraderPosition] = Field(default_factory=list)
    events: List[AutotraderEvent] = Field(default_factory=list)

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.autotrader import AutotraderStatus
from app.services.autotrader_service import autotrader_service

router = APIRouter()


@router.get("", response_model=AutotraderStatus, summary="Autopilot Status & Confluence Gates")
async def get_autotrader_status():
    """Returns the live autopilot state, per-symbol confluence checklist, managed positions and event journal."""
    return autotrader_service.get_status()


@router.post("/start", response_model=AutotraderStatus, summary="Start Autonomous Paper Trading")
async def start_autotrader():
    """Enables the self-driving paper-trading loop. Trades only fire when every mandatory confirmation agrees."""
    try:
        await autotrader_service.start()
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=f"Cannot start autotrader: {exc}")
    return autotrader_service.get_status()


@router.post("/stop", response_model=AutotraderStatus, summary="Stop Autonomous Paper Trading")
async def stop_autotrader():
    """Stops the autopilot loop. Existing paper positions are left untouched for manual review."""
    await autotrader_service.stop()
    return autotrader_service.get_status()


@router.post("/scan-now", response_model=AutotraderStatus, summary="Run One On-Demand Scan")
async def scan_autotrader_now(db: AsyncSession = Depends(get_db)):
    """Runs a single immediate confluence evaluation across the watchlist and reports the full gate breakdown."""
    try:
        return await autotrader_service.scan_once(db=db, trigger="manual")
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=500, detail=f"Autotrader scan failed: {exc}")

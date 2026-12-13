"""Fail-closed HTTP contract for live mapped-zone exit routing."""
from datetime import datetime, timezone
from fastapi import APIRouter
from pydantic import BaseModel, Field
from .hazards import load_hazard_zone
from .network import load_network

router = APIRouter(prefix="/api/routing", tags=["routing"])
DISCLAIMER = "SuaraBumi merupakan data rekomendasi saja, bukan kanal peringatan resmi PVMBG. Titik keluar bukan tempat berlindung dan kondisi jalan tidak dipantau."

class ExitRequest(BaseModel):
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
    zone_id: str = Field(min_length=1, max_length=64, pattern=r"^[a-z0-9][a-z0-9_-]*$")

@router.get("/zones")
def list_zones():
    # No official polygon/event association is approved in the current catalog.
    return {"zones": [], "source": "MAGMA Indonesia, PVMBG", "official_information_at": None, "stale": False, "disclaimer": DISCLAIMER}

@router.post("/exit")
def exit_route(request: ExitRequest):
    zone = load_hazard_zone(request.zone_id, datetime.now(timezone.utc))
    network = load_network(request.zone_id)
    # Active MAGMA recommendation to polygon mapping is not verified. Until it
    # is, do not generate or return a live route even if local files exist.
    return {"status": "data_unavailable", "geometry": None, "instructions": [],
            "source": zone.source if zone else "MAGMA Indonesia, PVMBG",
            "official_information_at": zone.official_information_at.isoformat() if zone else None,
            "graph_updated_at": network.updated_at.isoformat() if network else None,
            "stale": False, "disclaimer": DISCLAIMER}

from fastapi import APIRouter

from app.modules.config import service

router = APIRouter(tags=["sistema"])


@router.get("/config")
def configuracion(standId: str | None = None):
    """Monedas activas (códigos y detalle con su tasa) y métodos de pago (los generales + los del stand)."""
    return service.configuracion(standId)

"""La tasa del día: bolívares por 1 USD. Cada venta guarda su propia copia."""

from datetime import datetime

from app.core.config import ZONA
from app.db.almacen import almacen


def tasa_actual() -> dict:
    with almacen.leer() as db:
        return dict(db["tasa"])


def cambiar_tasa(bs_por_usd: float) -> dict:
    with almacen.transaccion() as db:
        db["tasa"] = {"bsPorUsd": round(bs_por_usd, 4), "actualizadaEn": datetime.now(ZONA).isoformat()}
        return dict(db["tasa"])

"""
La tasa del día: bolívares por 1 USD. Cada venta guarda su propia copia.

Dos modos:
  · "automatica" (por defecto): se lee del BCV al arrancar y cada hora.
  · "manual": el organizador la fija y ya no se actualiza sola, hasta que la
    vuelva a poner en automática.
"""

import logging
import threading
from datetime import datetime

from app.core.config import ZONA
from app.db.almacen import almacen
from app.modules.tasa.bcv import leer_tasa_oficial

log = logging.getLogger(__name__)

CADA_CUANTO = 3600  # segundos


def _ahora() -> str:
    return datetime.now(ZONA).isoformat()


def tasa_actual() -> dict:
    with almacen.leer() as db:
        return dict(db["tasa"])


def cambiar_tasa(bs_por_usd: float) -> dict:
    with almacen.transaccion() as db:
        db["tasa"] = {"bsPorUsd": round(bs_por_usd, 4), "actualizadaEn": _ahora(),
                      "modo": "manual", "fuente": "organizador"}
        return dict(db["tasa"])


def actualizar_desde_bcv(forzar_modo_automatico: bool = False) -> dict:
    """Lee el BCV. Si la tasa está en manual, no la toca (salvo que se pida volver a automática)."""
    with almacen.leer() as db:
        if db["tasa"].get("modo") == "manual" and not forzar_modo_automatico:
            return dict(db["tasa"])
    leida = leer_tasa_oficial()  # fuera del candado: es una llamada por internet
    with almacen.transaccion() as db:
        if leida:
            valor, fuente = leida
            db["tasa"] = {"bsPorUsd": valor, "actualizadaEn": _ahora(), "modo": "automatica", "fuente": fuente}
        elif forzar_modo_automatico:
            db["tasa"] = {**db["tasa"], "modo": "automatica"}
        return dict(db["tasa"])


def _vigilar() -> None:
    evento = threading.Event()
    while True:
        try:
            actualizar_desde_bcv()
        except Exception:
            log.exception("No se pudo actualizar la tasa")
        evento.wait(CADA_CUANTO)


def arrancar_vigia() -> None:
    threading.Thread(target=_vigilar, name="tasa-bcv", daemon=True).start()

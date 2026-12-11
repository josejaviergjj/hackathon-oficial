"""
La tasa oficial del BCV, sola.

El BCV no tiene API: publica la tasa en su página. Hay servicios gratis que la
leen y la sirven en JSON; aquí se consultan DOS y se comparan antes de tocar
nada. Una tasa mal leída (un punto decimal corrido) multiplicaría por diez los
precios en Bs de toda la feria mientras se vende. Si las dos fuentes no
coinciden, no se cambia nada: es mejor quedarse con la tasa que había.

Si solo responde una, se usa esa. Si no responde ninguna (se fue el internet),
se queda la última tasa guardada.
"""

from __future__ import annotations

import json
import logging
import urllib.request

log = logging.getLogger(__name__)

TIEMPO_LIMITE = 8
DIFERENCIA_MAXIMA = 0.02  # 2 %


def _pedir_json(url: str) -> dict | None:
    try:
        peticion = urllib.request.Request(url, headers={"User-Agent": "caja-feria/1.0"})
        with urllib.request.urlopen(peticion, timeout=TIEMPO_LIMITE) as r:
            return json.loads(r.read().decode())
    except Exception as exc:  # sin internet, la fuente caída, JSON raro…
        log.warning("Tasa BCV: %s no respondió (%s)", url, exc)
        return None


def _numero(valor) -> float | None:
    try:
        n = float(valor)
    except (TypeError, ValueError):
        return None
    return n if n > 0 else None


def _dolarapi() -> float | None:
    datos = _pedir_json("https://ve.dolarapi.com/v1/dolares/oficial")
    return _numero(datos.get("promedio")) if datos else None


def _bcv_today() -> float | None:
    datos = _pedir_json("https://bcv.today/api/v1/rate.json")
    return _numero(datos.get("USD")) if datos else None


def leer_tasa_oficial() -> tuple[float, str] | None:
    """(bolívares por dólar, fuente) o None si no se pudo leer una tasa confiable."""
    a, b = _dolarapi(), _bcv_today()
    if a and b:
        if abs(a - b) / max(a, b) > DIFERENCIA_MAXIMA:
            log.warning("Tasa BCV: las fuentes no coinciden (%s vs %s); no se cambia", a, b)
            return None
        return round((a + b) / 2, 4), "BCV"
    if a or b:
        return round(a or b, 4), "BCV"
    return None

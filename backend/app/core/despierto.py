"""
Que el servidor no se duerma.

En el plan gratis de Render el servicio se apaga tras ~15 min sin visitas, y
al apagarse se BORRA el disco (y con él datos.json): al despertar arranca con
la semilla. Para que eso no pase en plena feria, el propio servidor se visita
cada 10 min por su URL pública (Render la da en RENDER_EXTERNAL_URL). En local
esa variable no existe y esto no hace nada.
"""

import logging
import os
import threading
import time
import urllib.request

CADA = 10 * 60  # segundos: menos que los 15 min que tarda Render en dormirlo
log = logging.getLogger("despierto")


def _visitar(url: str) -> None:
    while True:
        time.sleep(CADA)
        try:
            urllib.request.urlopen(f"{url}/api/health", timeout=30).read()
        except Exception as error:  # sin internet un rato: se reintenta en la próxima vuelta
            log.warning("No pude visitarme: %s", error)


def mantener_despierto() -> bool:
    url = (os.getenv("RENDER_EXTERNAL_URL") or "").rstrip("/")
    if not url:
        return False
    threading.Thread(target=_visitar, args=(url,), name="despierto", daemon=True).start()
    return True

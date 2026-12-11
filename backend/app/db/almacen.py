"""
Almacén de datos: tablas en memoria que se guardan en un archivo JSON.

Para una feria de un día no hace falta un servidor de base de datos. Cada
escritura se hace dentro de `almacen.transaccion()`: con el candado puesto, y si
todo sale bien se guarda el archivo completo (escritura atómica: primero a un
temporal y luego se renombra, así un corte nunca deja el archivo a medias).
Si algo falla dentro, se descartan los cambios.
"""

from __future__ import annotations

import copy
import json
import os
import threading
from contextlib import contextmanager
from typing import Any, Iterator

from app.core.config import ARCHIVO_DATOS

TABLAS = ("usuarios", "stands", "listas", "productos", "ventas", "rechazadas", "catalogos_web", "cajas", "pedidos", "contadores",
          "programas", "tarjetas", "llaves", "premios",
          "dispositivos", "sincronizaciones", "monedas", "metodos", "cuentas", "movimientos", "borrados")


def _vacio() -> dict[str, Any]:
    datos: dict[str, Any] = {t: {} for t in TABLAS}
    datos["tasa"] = None
    datos["feria"] = None  # nombre, lugar y horario de la feria (página principal)
    datos["referencias_pago_movil"] = {}  # referencia -> id de la primera venta que la usó
    return datos


class Almacen:
    def __init__(self, archivo: str) -> None:
        self.archivo = archivo
        self._candado = threading.RLock()
        self.datos = _vacio()

    def cargar(self) -> bool:
        """Lee el archivo si existe. Devuelve False si no había datos."""
        if not os.path.exists(self.archivo):
            return False
        with open(self.archivo, encoding="utf-8") as f:
            leidos = json.load(f)
        self.datos = {**_vacio(), **leidos}
        return bool(self.datos["usuarios"])

    def guardar(self) -> None:
        temporal = self.archivo + ".tmp"
        with open(temporal, "w", encoding="utf-8") as f:
            json.dump(self.datos, f, ensure_ascii=False, indent=1)
        os.replace(temporal, self.archivo)

    @contextmanager
    def leer(self) -> Iterator[dict[str, Any]]:
        with self._candado:
            yield self.datos

    @contextmanager
    def transaccion(self) -> Iterator[dict[str, Any]]:
        with self._candado:
            respaldo = copy.deepcopy(self.datos)
            try:
                yield self.datos
                self.guardar()  # si no se pudo guardar en disco, tampoco queda en memoria
            except BaseException:
                self.datos = respaldo
                raise


almacen = Almacen(ARCHIVO_DATOS)

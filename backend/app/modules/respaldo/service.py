"""
Respaldo y restauración de TODOS los datos.

═══════════════════════════════════════════════════════════════════════════════
 POR QUÉ
═══════════════════════════════════════════════════════════════════════════════
En Render gratis el disco se borra en cada despliegue (y si el servicio se
duerme). El panel del organizador baja un respaldo cada poco y lo guarda en el
navegador. Si el servidor vuelve con la semilla (cambia `datos.creadosEn` en
/health), el panel lo devuelve con POST /respaldo.

═══════════════════════════════════════════════════════════════════════════════
 SIN PERDER LO QUE LLEGÓ DESPUÉS
═══════════════════════════════════════════════════════════════════════════════
Entre el reinicio y la restauración, alguna caja pudo sincronizar ventas.
Restaurar no las pisa: se parte del respaldo y se le añade todo lo que el
servidor tiene y el respaldo no (ventas, pedidos, cajas, pasaportes…). Las
ventas añadidas así descuentan su stock del inventario del respaldo (nunca
por debajo de 0), porque ese inventario no las conocía.
"""

from __future__ import annotations

import copy
from datetime import datetime

from app.core.config import ZONA
from app.core.errores import ErrorDeNegocio
from app.db.almacen import TABLAS, almacen

VERSION = 1
#: Lo del respaldo manda (es lo que el organizador configuró); lo nuevo del servidor solo se añade.
SE_SUMAN = [t for t in TABLAS]


def info_datos(db: dict) -> dict:
    meta = db.get("meta") or {}
    return {"creadosEn": meta.get("creadosEn"), "origen": meta.get("origen", "desconocido"),
            "restauradosEn": meta.get("restauradosEn"), "ventas": len(db["ventas"])}


def respaldo() -> dict:
    with almacen.leer() as db:
        return {"version": VERSION, "creadoEn": datetime.now(ZONA).isoformat(),
                "datosCreadosEn": (db.get("meta") or {}).get("creadosEn"),
                "datos": copy.deepcopy(db)}


def restaurar(paquete: dict) -> dict:
    if not isinstance(paquete, dict) or paquete.get("version") != VERSION or not isinstance(paquete.get("datos"), dict):
        raise ErrorDeNegocio("Ese archivo no es un respaldo de esta caja.", "RESPALDO_INVALIDO")
    datos = paquete["datos"]
    if not isinstance(datos.get("usuarios"), dict) or not datos["usuarios"] or not isinstance(datos.get("ventas"), dict):
        raise ErrorDeNegocio("El respaldo está incompleto.", "RESPALDO_INVALIDO")

    with almacen.transaccion() as db:
        actual = copy.deepcopy(db)
        nuevo = copy.deepcopy(datos)
        for tabla in TABLAS:
            nuevo.setdefault(tabla, {})
            if not isinstance(nuevo[tabla], dict):
                raise ErrorDeNegocio(f"El respaldo está dañado ({tabla}).", "RESPALDO_INVALIDO")

        anadidas = 0
        for tabla in SE_SUMAN:
            for clave, valor in actual[tabla].items():
                if clave in nuevo[tabla]:
                    continue
                nuevo[tabla][clave] = valor
                if tabla == "ventas":
                    anadidas += 1
                    if not valor.get("anulada"):
                        for linea in valor["lineas"]:
                            producto = nuevo["productos"].get(linea["productoId"])
                            if producto:
                                producto["stock"] = max(0, producto["stock"] - linea["cantidad"])
        refs = dict(nuevo.get("referencias_pago_movil") or {})
        for ref, venta_id in (actual.get("referencias_pago_movil") or {}).items():
            refs.setdefault(ref, venta_id)
        nuevo["referencias_pago_movil"] = refs
        nuevo["tasa"] = actual.get("tasa") or nuevo.get("tasa")  # la del servidor es la más fresca
        nuevo["meta"] = {**(nuevo.get("meta") or {}), "restauradosEn": datetime.now(ZONA).isoformat()}

        db.clear()
        db.update(nuevo)
        return {"ok": True, "ventas": len(db["ventas"]), "ventasQueLlegaronDespues": anadidas,
                "datos": info_datos(db)}

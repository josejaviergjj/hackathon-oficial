"""
Subir lo que se vendió sin internet.

═══════════════════════════════════════════════════════════════════════════════
 LAS TRES PROMESAS DEL GIRO
═══════════════════════════════════════════════════════════════════════════════
1. SIN DUPLICAR. Cada venta trae el `id` que le puso el dispositivo. Si ya está
   guardada (se mandó dos veces, se cortó a mitad de la subida), se contesta
   `ya_existia` y no se toca nada. Para el dispositivo eso es un éxito.

2. SIN PERDER. Cada venta recibe su respuesta, una por una: un error en una no
   tumba las demás. Las que no se pueden aceptar se guardan igual en
   `rechazadas` con su motivo, para que el organizador las vea en el reporte.

3. SIN VENDER DOS VECES EL ÚLTIMO. Se aplican en el orden en que se vendieron
   (`hechaEn`). Si dos dispositivos vendieron sin internet la última unidad, la
   primera venta se la lleva y la segunda vuelve como `rechazada` / `SIN_STOCK`.
   El stock nunca queda negativo.

Un pago móvil repetido que llega por aquí NO se rechaza (el cliente ya se fue
con su producto): se guarda con la alerta PAGO_MOVIL_REPETIDO.
"""

from datetime import datetime

from app.core.config import ZONA
from app.core.deps import Usuario
from app.core.errores import ErrorDeNegocio
from app.db.almacen import almacen
from app.modules.ventas import service as ventas


def sincronizar(usuario: Usuario, lote: list[dict]) -> dict:
    resultados = []
    stands = set()
    for datos in sorted(lote, key=lambda v: v.get("hechaEn") or ""):
        datos["sinConexion"] = True
        stands.add(datos["standId"])
        try:
            _, creada = ventas.registrar(usuario, datos, desde_sincronizacion=True)
            resultados.append({"id": datos["id"], "estado": "creada" if creada else "ya_existia"})
        except ErrorDeNegocio as error:
            resultados.append({"id": datos["id"], "estado": "rechazada", "codigo": error.codigo, "error": error.mensaje})
            _anotar_rechazada(usuario, datos, error)

    with almacen.leer() as db:
        if usuario["rol"] != "organizador":
            stands = {usuario.get("standId")}
        productos = [dict(p) for p in db["productos"].values() if p["standId"] in stands]
    return {"resultados": resultados, "productos": sorted(productos, key=lambda p: p["nombre"])}


def _anotar_rechazada(usuario: Usuario, datos: dict, error: ErrorDeNegocio) -> None:
    if error.codigo in ("SIN_PERMISO", "NO_ENCONTRADO"):
        return  # no es de este stand: no se guarda nada a su nombre
    with almacen.transaccion() as db:
        db["rechazadas"].setdefault(datos["id"], {
            "id": datos["id"], "standId": datos["standId"], "vendedorId": usuario["id"],
            "hechaEn": datos.get("hechaEn") or datetime.now(ZONA).isoformat(),
            "recibidaEn": datetime.now(ZONA).isoformat(),
            "codigo": error.codigo, "error": error.mensaje, "venta": datos,
        })

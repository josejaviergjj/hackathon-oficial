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
from app.core.errores import mensaje_de_validacion, ErrorDeNegocio
from app.db.almacen import almacen
from pydantic import ValidationError

from app.modules.ventas import service as ventas
from app.modules.ventas.schemas import VentaNueva


def sincronizar(usuario: Usuario, lote: list[dict], dispositivo_id: str | None = None) -> dict:
    resultados = []
    stands = set()
    validas = []
    for crudo in lote:
        try:
            validas.append(VentaNueva.model_validate(crudo).model_dump())
        except ValidationError as error:
            # Una venta con un dato malo (p. ej. una referencia larguísima) no
            # debe atascar la cola: sale rechazada y las demás siguen.
            campo = ".".join(str(p) for p in error.errors()[0]["loc"])
            venta_id = str(crudo.get("id") or "") if isinstance(crudo, dict) else ""
            resultados.append({"id": venta_id, "estado": "rechazada", "codigo": "DATOS_INVALIDOS",
                               "error": mensaje_de_validacion(error.errors()[0])})
            stand = crudo.get("standId") if isinstance(crudo, dict) else None
            if venta_id and isinstance(stand, str) and (usuario["rol"] == "organizador" or stand == usuario.get("standId")):
                _anotar_rechazada(usuario, {**crudo, "id": venta_id, "standId": stand},
                                  ErrorDeNegocio(resultados[-1]["error"], "DATOS_INVALIDOS"))
    for datos in sorted(validas, key=lambda v: str(v.get("hechaEn") or "")):
        datos["sinConexion"] = True
        stands.add(datos["standId"])
        try:
            _, creada = ventas.registrar(usuario, datos, desde_sincronizacion=True)
            resultados.append({"id": datos["id"], "estado": "creada" if creada else "ya_existia"})
        except ErrorDeNegocio as error:
            resultados.append({"id": datos["id"], "estado": "rechazada", "codigo": error.codigo, "error": error.mensaje})
            _anotar_rechazada(usuario, datos, error)

    if lote:
        _anotar_sincronizacion(usuario, dispositivo_id, lote, validas, resultados)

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


MAX_SINCRONIZACIONES = 100  # el panel solo muestra las últimas


def _anotar_sincronizacion(usuario: Usuario, dispositivo_id: str | None, lote: list, validas: list[dict],
                           resultados: list[dict]) -> None:
    """
    Deja constancia de cada subida para el panel del organizador: qué caja
    volvió, cuántas ventas traía y qué pasó con ellas. También pone esa caja al
    día (0 pendientes) sin esperar a su próximo latido.
    """
    ahora = datetime.now(ZONA).isoformat()
    cuenta = {"creadas": 0, "yaExistian": 0, "rechazadas": 0}
    clave = {"creada": "creadas", "ya_existia": "yaExistian", "rechazada": "rechazadas"}
    for r in resultados:
        cuenta[clave[r["estado"]]] += 1
    with almacen.transaccion() as db:
        dispositivo = db["dispositivos"].get(dispositivo_id or "")
        if dispositivo:
            dispositivo.update({"pendientes": 0, "ultimaSincronizacion": ahora, "ultimoLatido": ahora})
        fechas = sorted(str(v.get("hechaEn") or ahora) for v in validas) or [ahora]
        stand_id = (validas[0]["standId"] if validas else
                    next((v["standId"] for v in lote if isinstance(v, dict) and isinstance(v.get("standId"), str)),
                         usuario.get("standId")))
        if not stand_id:
            return
        db["sincronizaciones"][f"{ahora}-{dispositivo_id or usuario['id']}"] = {
            "en": ahora, "dispositivoId": dispositivo_id,
            "dispositivo": dispositivo["nombre"] if dispositivo else None,
            "usuario": usuario["nombre"], "standId": stand_id,
            "ventas": len(lote), **cuenta,
            "rechazos": [{"id": r["id"], "codigo": r["codigo"], "error": r["error"]}
                         for r in resultados if r["estado"] == "rechazada"],
            "vendidasDesde": fechas[0], "vendidasHasta": fechas[-1],
        }
        if len(db["sincronizaciones"]) > MAX_SINCRONIZACIONES:
            for vieja in sorted(db["sincronizaciones"])[:-MAX_SINCRONIZACIONES]:
                del db["sincronizaciones"][vieja]

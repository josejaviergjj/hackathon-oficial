"""
Apertura y cierre de caja.

Se abre con un FONDO (el efectivo para dar vuelto) y al cerrar se cuenta lo que
hay en el cajón. Lo esperado es:

    esperado = fondo + efectivo cobrado − vuelto entregado     (por moneda)

y la diferencia (contado − esperado) dice si falta o sobra dinero. Es el número
que el organizador quiere ver al final del día.

Vender NO exige tener la caja abierta: si se va el internet a media apertura, el
stand tiene que poder seguir vendiendo. Una venta cuenta en la sesión si se hizo
(`hechaEn`) entre la apertura y el cierre, aunque llegue después por sincronización.
"""

from datetime import datetime

from app.core.config import ZONA
from app.core.deps import Usuario, exigir_acceso_al_stand
from app.core.dinero import r2
from app.core.errores import ErrorDeNegocio
from app.core.ids import nuevo_id
from app.db.almacen import almacen
from app.modules.config.service import metodo as buscar_metodo
from app.modules.stands.service import obtener as obtener_stand

MONEDAS = ("USD", "BS")


def efectivo_neto(ventas: list[dict]) -> dict:
    """Efectivo que entró menos vuelto que salió, por moneda (sin contar anuladas)."""
    neto = {m: 0.0 for m in MONEDAS}
    for venta in ventas:
        if venta.get("anulada"):
            continue
        for pago in venta["pagos"]:
            metodo = buscar_metodo(pago["metodo"])
            if metodo and metodo["daVuelto"]:
                neto[pago["moneda"]] += pago["monto"]
        for parte in venta["vuelto"]:
            neto[parte["moneda"]] -= parte["monto"]
    return neto


def _ventas_de_la_sesion(db: dict, sesion: dict) -> list[dict]:
    # Se comparan como fechas (no como texto): así da igual si la hora vino con
    # "Z" o con "-04:00", o con o sin milisegundos.
    fecha = lambda texto: datetime.fromisoformat(texto.replace("Z", "+00:00"))
    desde = fecha(sesion["abiertaEn"])
    hasta = fecha(sesion["cerradaEn"]) if sesion.get("cerradaEn") else None
    return [v for v in db["ventas"].values()
            if v["standId"] == sesion["standId"] and not v.get("anulada")
            and desde <= fecha(v["hechaEn"]) and (hasta is None or fecha(v["hechaEn"]) < hasta)]


def _con_cuentas(db: dict, sesion: dict) -> dict:
    ventas = _ventas_de_la_sesion(db, sesion)
    neto = efectivo_neto(ventas)
    esperado = {m: r2(sesion["fondo"][m] + neto[m]) for m in MONEDAS}
    resultado = {**sesion, "esperado": esperado, "cantidadVentas": len(ventas)}
    if sesion.get("contado"):
        resultado["diferencia"] = {m: r2(sesion["contado"][m] - esperado[m]) for m in MONEDAS}
    return resultado


def _abierta(db: dict, stand_id: str) -> dict | None:
    return next((s for s in db["cajas"].values() if s["standId"] == stand_id and not s["cerradaEn"]), None)


def estado(usuario: Usuario, stand_id: str) -> dict:
    obtener_stand(stand_id)
    exigir_acceso_al_stand(usuario, stand_id)
    hoy = datetime.now(ZONA).date().isoformat()
    with almacen.leer() as db:
        abierta = _abierta(db, stand_id)
        cerradas = sorted((s for s in db["cajas"].values() if s["standId"] == stand_id
                           and s["cerradaEn"] and s["cerradaEn"][:10] == hoy),
                          key=lambda s: s["cerradaEn"], reverse=True)
        return {"abierta": _con_cuentas(db, abierta) if abierta else None,
                "cerradas": [_con_cuentas(db, s) for s in cerradas]}


def sesion_del_dia(db: dict, stand_id: str, fecha: str) -> dict | None:
    """Para el reporte: la abierta, o la última cerrada de ese día."""
    abierta = _abierta(db, stand_id)
    if abierta and abierta["abiertaEn"][:10] <= fecha:
        return _con_cuentas(db, abierta)
    del_dia = [s for s in db["cajas"].values() if s["standId"] == stand_id and (s["cerradaEn"] or "")[:10] == fecha]
    return _con_cuentas(db, max(del_dia, key=lambda s: s["cerradaEn"])) if del_dia else None


def abrir(usuario: Usuario, stand_id: str, fondo: dict) -> dict:
    obtener_stand(stand_id)
    exigir_acceso_al_stand(usuario, stand_id)
    with almacen.transaccion() as db:
        if _abierta(db, stand_id):
            raise ErrorDeNegocio("La caja ya está abierta. Ciérrala antes de abrir otra.", "CAJA_YA_ABIERTA", 409)
        sesion = {"id": nuevo_id("caja"), "standId": stand_id,
                  "abiertaEn": datetime.now(ZONA).isoformat(), "abiertaPor": usuario["id"],
                  "fondo": {m: r2(fondo.get(m, 0)) for m in MONEDAS},
                  "cerradaEn": None, "contado": None, "diferencia": None, "nota": None}
        db["cajas"][sesion["id"]] = sesion
        return _con_cuentas(db, sesion)


def cerrar(usuario: Usuario, stand_id: str, contado: dict, nota: str | None) -> dict:
    obtener_stand(stand_id)
    exigir_acceso_al_stand(usuario, stand_id)
    with almacen.transaccion() as db:
        sesion = _abierta(db, stand_id)
        if not sesion:
            raise ErrorDeNegocio("No hay una caja abierta.", "CAJA_CERRADA", 409)
        sesion.update({"cerradaEn": datetime.now(ZONA).isoformat(),
                       "contado": {m: r2(contado.get(m, 0)) for m in MONEDAS}, "nota": nota})
        resultado = _con_cuentas(db, sesion)
        sesion["diferencia"] = resultado["diferencia"]
        return resultado

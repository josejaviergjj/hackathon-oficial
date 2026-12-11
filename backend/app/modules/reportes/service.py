"""
Reportes del día: por stand (para el emprendedor) y general (para el organizador).

Cada venta se suma con SU tasa congelada (`totalBs` de la venta), no con la de
ahora: así el reporte de la mañana no cambia si la tasa sube por la tarde.

Efectivo en caja = efectivo recibido − vuelto entregado, por moneda. Es lo que
debería haber en el cajón al cerrar.

`porMoneda` dice, para cada moneda (USD, BS, EUR, COP…), cuánto se cobró, cuánto
vuelto salió y cuánto quedó, y su valor en $ con las tasas congeladas de cada
venta: así el organizador ve en qué monedas está el dinero del día.
"""

from datetime import datetime

from app.core.config import ZONA
from app.core.deps import Usuario, exigir_acceso_al_stand
from app.core.dinero import a_usd, r2
from app.db.almacen import almacen
from app.modules.caja.service import sesion_del_dia
from app.modules.catalogo.service import stock_bajo
from app.modules.monedas.service import todos_los_metodos
from app.modules.stands.service import obtener as obtener_stand
from app.modules.ventas.service import dia_de

BASE = ("USD", "BS")


def _tasas(venta: dict) -> dict:
    """Las tasas congeladas de la venta (las viejas solo tenían la del bolívar)."""
    return venta.get("tasas") or {"USD": 1.0, "BS": venta["tasa"]}


def hoy() -> str:
    return datetime.now(ZONA).date().isoformat()


def _resumen(ventas: list[dict], rechazadas: list[dict], anuladas: int = 0) -> dict:
    with almacen.leer() as db:
        metodos = todos_los_metodos(db)
    por_metodo: dict[tuple[str, str], float] = {}
    vuelto = {m: 0.0 for m in BASE}
    efectivo = {m: 0.0 for m in BASE}
    monedas: dict[str, dict] = {}

    def moneda(codigo: str) -> dict:
        vuelto.setdefault(codigo, 0.0)
        efectivo.setdefault(codigo, 0.0)
        return monedas.setdefault(codigo, {"moneda": codigo, "cobrado": 0.0, "vuelto": 0.0, "netoUsd": 0.0})
    productos: dict[str, dict] = {}
    alertas = []

    for venta in ventas:
        for pago in venta["pagos"]:
            clave = (pago["metodo"], pago["moneda"])
            por_metodo[clave] = por_metodo.get(clave, 0) + pago["monto"]
            m = moneda(pago["moneda"])
            m["cobrado"] += pago["monto"]
            m["netoUsd"] += a_usd(pago["monto"], pago["moneda"], _tasas(venta))
            metodo = metodos.get(pago["metodo"])
            if metodo and metodo["daVuelto"]:
                efectivo[pago["moneda"]] += pago["monto"]
        for parte in venta["vuelto"]:
            m = moneda(parte["moneda"])
            m["vuelto"] += parte["monto"]
            m["netoUsd"] -= a_usd(parte["monto"], parte["moneda"], _tasas(venta))
            vuelto[parte["moneda"]] += parte["monto"]
            efectivo[parte["moneda"]] -= parte["monto"]
        for linea in venta["lineas"]:
            p = productos.setdefault(linea["productoId"], {
                "productoId": linea["productoId"], "nombre": linea["nombre"], "cantidad": 0, "totalUsd": 0.0})
            p["cantidad"] += linea["cantidad"]
            p["totalUsd"] += linea["subtotalUsd"]
        for codigo in venta.get("alertas", []):
            referencias = ", ".join(p["referencia"] for p in venta["pagos"] if p.get("referencia"))
            detalle = {
                "PAGO_MOVIL_REPETIDO": f"Referencia {referencias} usada en otra venta",
                "TARJETA_INVALIDA": "Venta sin internet con un pasaporte que no existe (no sumó sello)",
                "RECOMPENSA_REPETIDA": f"Premio {venta.get('recompensaCodigo')} canjeado dos veces sin internet",
                "COBRO_DISTINTO": f"Venta sin internet cobrada con un precio viejo: se registró lo cobrado ({venta['totalUsd']:.2f} $)",
            }.get(codigo, codigo)
            alertas.append({"ventaId": venta["id"], "standId": venta["standId"], "codigo": codigo, "detalle": detalle})
    for r in rechazadas:
        alertas.append({"ventaId": r["id"], "standId": r["standId"], "codigo": r["codigo"],
                        "detalle": "Venta sin internet rechazada al sincronizar: " + r["error"]})

    return {
        "cantidadVentas": len(ventas),
        "totalUsd": r2(sum(v["totalUsd"] for v in ventas)),
        "totalBs": r2(sum(v["totalBs"] for v in ventas)),
        "porMetodo": [{"metodo": m, "nombre": metodos.get(m, {}).get("nombre", m), "moneda": mon, "monto": r2(monto)}
                      for (m, mon), monto in sorted(por_metodo.items())],
        "porMoneda": sorted(({"moneda": m["moneda"], "cobrado": r2(m["cobrado"]), "vuelto": r2(m["vuelto"]),
                              "neto": r2(m["cobrado"] - m["vuelto"]), "netoUsd": r2(m["netoUsd"])}
                             for m in monedas.values()), key=lambda m: -m["netoUsd"]),
        "vueltoEntregado": {m: r2(x) for m, x in vuelto.items()},
        "efectivoEnCaja": {m: r2(x) for m, x in efectivo.items()},
        "productos": sorted(({**p, "totalUsd": r2(p["totalUsd"])} for p in productos.values()),
                            key=lambda p: -p["cantidad"]),
        "ventasSinConexion": sum(1 for v in ventas if v.get("sinConexion")),
        "ventasAnuladas": anuladas,
        "descuentosUsd": r2(sum(v.get("descuentoUsd", 0) for v in ventas)),
        "alertas": alertas,
    }


def _del_dia(fecha: str, stand_id: str | None = None) -> tuple[list[dict], list[dict], int]:
    """Ventas válidas del día (sin anuladas), rechazadas al sincronizar y cuántas se anularon."""
    with almacen.leer() as db:
        ventas = [v for v in db["ventas"].values() if dia_de(v) == fecha]
        rechazadas = [r for r in db["rechazadas"].values() if r["recibidaEn"][:10] == fecha]
    if stand_id:
        ventas = [v for v in ventas if v["standId"] == stand_id]
        rechazadas = [r for r in rechazadas if r["standId"] == stand_id]
    validas = [v for v in ventas if not v.get("anulada")]
    return validas, rechazadas, len(ventas) - len(validas)


def reporte_stand(usuario: Usuario, stand_id: str, fecha: str | None) -> dict:
    stand = obtener_stand(stand_id)
    exigir_acceso_al_stand(usuario, stand_id)
    fecha = fecha or hoy()
    with almacen.leer() as db:
        caja = sesion_del_dia(db, stand_id, fecha)
        bajos = stock_bajo([p for p in db["productos"].values() if p["standId"] == stand_id])
    return {"standId": stand_id, "nombre": stand["nombre"], "fecha": fecha,
            **_con_intentos(_resumen(*_del_dia(fecha, stand_id)), fecha, stand_id), "caja": caja, "stockBajo": bajos}


def reporte_general(fecha: str | None) -> dict:
    fecha = fecha or hoy()
    ventas, rechazadas, anuladas = _del_dia(fecha)
    with almacen.leer() as db:
        stands = sorted(db["stands"].values(), key=lambda s: s["nombre"])
        tasa = db["tasa"]["bsPorUsd"]
        bajos = stock_bajo(list(db["productos"].values()))
    por_stand = []
    for s in stands:
        propias = [v for v in ventas if v["standId"] == s["id"]]
        por_stand.append({"standId": s["id"], "nombre": s["nombre"], "cantidadVentas": len(propias),
                          "totalUsd": r2(sum(v["totalUsd"] for v in propias)),
                          "totalBs": r2(sum(v["totalBs"] for v in propias))})
    por_stand.sort(key=lambda s: -s["totalUsd"])
    return {"fecha": fecha, "tasa": tasa, **_con_intentos(_resumen(ventas, rechazadas, anuladas), fecha),
            "stands": por_stand, "stockBajo": bajos}


def _detalle_intento(numero: str, intento: dict) -> str:
    motivo = intento.get("motivo", "referencia")
    if motivo == "captura":
        return f"Pedido {numero}: el comprador mandó una captura que ya estaba en otro pago"
    if motivo == "parecido":
        return (f"Pedido {numero}: posible pago repetido (mismo monto y banco que el pedido "
                f"{intento.get('parecidoA')} hace pocos minutos, ref. {intento['referencia']})")
    return f"Pedido {numero}: el comprador reportó la referencia {intento['referencia']}, que ya estaba usada"


def _con_intentos(resumen: dict, fecha: str, stand_id: str | None = None) -> dict:
    """Suma a las alertas los pagos móviles reportados desde el QR con una referencia ya usada."""
    with almacen.leer() as db:
        pedidos = [p for p in db["pedidos"].values() if stand_id in (None, p["standId"])]
    for pedido in pedidos:
        for intento in pedido.get("intentosRepetidos", []):
            if intento["en"][:10] == fecha:
                resumen["alertas"].append({
                    "ventaId": None, "pedidoId": pedido["id"], "standId": pedido["standId"],
                    "codigo": "PAGO_REPORTADO_REPETIDO",
                    "detalle": _detalle_intento(pedido["numero"], intento)})
    return resumen

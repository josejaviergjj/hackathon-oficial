"""
Pedidos desde el catálogo del QR.

El comprador arma el pedido en su teléfono (sin cuenta), le llega a la caja del
stand con un número corto para llamarlo ("A-007"), y el vendedor lo cobra como
una venta normal: la caja manda `pedidoId` en el POST /ventas y la venta lo
marca como cobrado.

El pedido NO aparta stock: el stock solo baja al cobrar. Así un pedido
abandonado no deja el producto bloqueado en plena feria. Si al cobrar ya no
queda, la caja recibe SIN_STOCK como en cualquier venta.

    pendiente → aceptado → listo → cobrado
         └──────────┴─────────┴──→ cancelado

═══════════════════════════════════════════════════════════════════════════════
 PAGO MÓVIL REPORTADO POR EL COMPRADOR
═══════════════════════════════════════════════════════════════════════════════
El catálogo muestra los datos de pago móvil del stand (de su cuenta). El
comprador paga desde su banco y reporta referencia, monto y, si quiere, la
captura. Al instante se revisa contra las referencias ya usadas en ventas y
en otros pedidos: si se repite, se rechaza con PAGO_MOVIL_REPETIDO y el intento
queda anotado (sale como alerta en el reporte). El stand lo ve en Pedidos, lo
verifica o lo rechaza, y al cobrar la caja manda esa referencia en la venta.
"""

import hashlib
from datetime import datetime, timedelta

from app.core.config import ZONA
from app.core.deps import Usuario, exigir_acceso_al_stand
from app.core.dinero import a_bs, r2
from app.core.errores import ErrorDeNegocio, NoEncontrado
from app.core.ids import nuevo_id
from app.db.almacen import almacen
from app.modules.catalogo.service import precio_en_lista
from app.modules.catalogo_web.service import configuracion as config_catalogo
from app.modules.stands.service import obtener as obtener_stand

CERRADOS = ("cobrado", "cancelado")
ORDEN = {"pendiente": 0, "aceptado": 1, "listo": 2}


def _ahora() -> str:
    return datetime.now(ZONA).isoformat()


def crear(stand_id: str, cliente: dict, items: list[dict], nota: str | None) -> dict:
    with almacen.transaccion() as db:
        return crear_en(db, stand_id, cliente, items, nota)


def crear_en(db: dict, stand_id: str, cliente: dict, items: list[dict], nota: str | None,
             origen: str = "qr") -> dict:
    """Crea el pedido dentro de una transacción ya abierta (la página de la feria hace varios a la vez)."""
    stand = obtener_stand(stand_id)
    config = config_catalogo(stand_id)
    if not config["publicado"]:
        raise ErrorDeNegocio(f"El catálogo de {stand['nombre']} no está publicado.", "CATALOGO_NO_PUBLICADO", 404)
    tasa = db["tasa"]["bsPorUsd"]
    lista_id = config["listaId"] if config["listaId"] in db["listas"] else "base"
    cantidades: dict[str, int] = {}
    for item in items:
        cantidades[item["productoId"]] = cantidades.get(item["productoId"], 0) + item["cantidad"]

    lineas = []
    for producto_id, cantidad in cantidades.items():
        p = db["productos"].get(producto_id)
        if not p or p["standId"] != stand_id or producto_id in config["ocultos"]:
            raise ErrorDeNegocio("Un producto del pedido ya no está en el catálogo.", "PRODUCTO_INVALIDO")
        if p["stock"] < cantidad:
            detalle = "Se acabó" if p["stock"] == 0 else f"Solo quedan {p['stock']} de"
            raise ErrorDeNegocio(f"{detalle} {p['nombre']}.", "SIN_STOCK", 409)
        precio = precio_en_lista(p, lista_id)
        lineas.append({"productoId": producto_id, "nombre": p["nombre"], "emoji": p.get("emoji", ""),
                       "precioUsd": precio, "cantidad": cantidad, "subtotalUsd": r2(precio * cantidad)})

    siguiente = db["contadores"].get(stand_id, 0) + 1
    db["contadores"][stand_id] = siguiente
    letra = (stand["nombre"].strip()[:1] or "P").upper()
    total = r2(sum(l["subtotalUsd"] for l in lineas))
    ahora = _ahora()
    pedido = {
        "id": nuevo_id("ped"), "numero": f"{letra}-{siguiente:03d}", "standId": stand_id,
        "estado": "pendiente",
        "cliente": {"nombre": cliente["nombre"].strip(), "telefono": (cliente.get("telefono") or "").strip() or None},
        "nota": (nota or "").strip() or None, "lineas": lineas,
        "totalUsd": total, "totalBs": a_bs(total, tasa),
        "creadoEn": ahora, "actualizadoEn": ahora, "ventaId": None, "origen": origen,
    }
    db["pedidos"][pedido["id"]] = pedido
    return dict(pedido)


def ver_publico(pedido_id: str) -> dict:
    with almacen.leer() as db:
        pedido = db["pedidos"].get(pedido_id)
    if not pedido:
        raise NoEncontrado("El pedido")
    return dict(pedido)


def listar(usuario: Usuario, stand_id: str, estado: str | None) -> list[dict]:
    obtener_stand(stand_id)
    exigir_acceso_al_stand(usuario, stand_id)
    with almacen.leer() as db:
        pedidos = [dict(p) for p in db["pedidos"].values() if p["standId"] == stand_id]
    if estado:
        estados = set(estado.split(","))
        pedidos = [p for p in pedidos if p["estado"] in estados]
    return sorted(pedidos, key=lambda p: (ORDEN.get(p["estado"], 9), p["creadoEn"]))


def cambiar_estado(usuario: Usuario, pedido_id: str, estado: str) -> dict:
    with almacen.transaccion() as db:
        pedido = db["pedidos"].get(pedido_id)
        if not pedido:
            raise NoEncontrado("El pedido")
        exigir_acceso_al_stand(usuario, pedido["standId"])
        if pedido["estado"] in CERRADOS:
            raise ErrorDeNegocio(f"El pedido ya está {pedido['estado']}.", "PEDIDO_CERRADO", 409)
        pedido.update({"estado": estado, "actualizadoEn": _ahora()})
        return dict(pedido)


def marcar_cobrado(db: dict, pedido_id: str | None, venta: dict) -> None:
    """Lo llama la venta, dentro de su transacción. Un pedido raro no impide vender."""
    pedido = db["pedidos"].get(pedido_id) if pedido_id else None
    if pedido and pedido["standId"] == venta["standId"] and pedido["estado"] not in CERRADOS:
        pedido.update({"estado": "cobrado", "ventaId": venta["id"], "actualizadoEn": _ahora()})


def normalizar_referencia(referencia: str) -> str:
    """«00-4512 33» y «451233» son la misma referencia: sin espacios, guiones ni ceros a la izquierda."""
    return "".join(ch for ch in referencia if ch.isalnum()).upper().lstrip("0")


def huella_de_captura(captura: str | None) -> str | None:
    """SHA-256 de la imagen del comprobante: la misma captura da la misma huella."""
    if not captura:
        return None
    return hashlib.sha256(captura.split(",", 1)[-1].encode()).hexdigest()


def _pagos_vigentes(db: dict, sin_contar: str | None):
    for pedido in db["pedidos"].values():
        pago = pedido.get("pagoReportado")
        if pago and pedido["id"] != sin_contar and pago["estado"] != "rechazado":
            yield pedido, pago


def pedido_con_referencia(db: dict, referencia: str, sin_contar: str | None = None) -> dict | None:
    """Otro pedido cuyo comprador ya reportó esa referencia (y no fue rechazada)."""
    buscada = normalizar_referencia(referencia)
    return next((p for p, pago in _pagos_vigentes(db, sin_contar)
                 if normalizar_referencia(pago["referencia"]) == buscada), None)


def referencia_usada_en_venta(db: dict, referencia: str) -> bool:
    buscada = normalizar_referencia(referencia)
    return any(normalizar_referencia(r) == buscada for r in db["referencias_pago_movil"])


def reportar_pago(pedido_id: str, datos: dict) -> dict:
    from app.core.dinero import a_usd
    from app.modules.monedas.service import metodos_del_stand, tasas_actuales

    referencia = "".join(ch for ch in datos["referencia"] if ch.isalnum())
    if len(referencia) < 4:
        raise ErrorDeNegocio("Escribe el número de referencia completo.", "FALTA_REFERENCIA")
    repetida = None
    with almacen.transaccion() as db:
        pedido = db["pedidos"].get(pedido_id)
        if not pedido:
            raise NoEncontrado("El pedido")
        if pedido["estado"] in CERRADOS:
            raise ErrorDeNegocio(f"El pedido ya está {pedido['estado']}.", "PEDIDO_CERRADO", 409)
        metodo = next((m for m in metodos_del_stand(db, pedido["standId"])
                       if m["id"] == datos["metodo"] and m["pideReferencia"] and m["aDistancia"]), None)
        if not metodo:
            raise ErrorDeNegocio("Ese método de pago no se puede reportar en este stand.", "METODO_INVALIDO")
        previo = pedido.get("pagoReportado")
        if previo and previo["estado"] != "rechazado":
            raise ErrorDeNegocio("Ya reportaste el pago de este pedido: el stand lo está verificando.",
                                 "PAGO_YA_REPORTADO", 409)
        huella = huella_de_captura(datos.get("captura"))
        otro = pedido_con_referencia(db, referencia, sin_contar=pedido_id)
        misma_captura = huella and next((p for p, pago in _pagos_vigentes(db, pedido_id)
                                         if pago.get("huella") == huella), None)
        if referencia_usada_en_venta(db, referencia) or otro or misma_captura:
            # Se anota el intento (para la alerta del reporte) y se rechaza al salir de la transacción.
            pedido.setdefault("intentosRepetidos", []).append(
                {"referencia": referencia, "en": _ahora(), "motivo": "captura" if misma_captura and not otro else "referencia"})
            repetida = "captura" if misma_captura and not otro and not referencia_usada_en_venta(db, referencia) else referencia
        else:
            # Otra referencia, pero mismo monto y banco hace menos de 10 min en otro pedido: se acepta con aviso.
            hace_poco = (datetime.now(ZONA) - timedelta(minutes=10)).isoformat()
            banco = (datos.get("banco") or "").strip().lower()
            for p, pago in _pagos_vigentes(db, pedido_id):
                if (pago["metodo"] == datos["metodo"] and abs(pago["monto"] - datos["monto"]) < 0.01
                        and (pago.get("banco") or "").strip().lower() == banco and pago["en"] >= hace_poco):
                    pedido.setdefault("intentosRepetidos", []).append(
                        {"referencia": referencia, "en": _ahora(), "motivo": "parecido", "parecidoA": p["numero"]})
                    break
            tasas = tasas_actuales(db)
            monto_usd = r2(a_usd(datos["monto"], metodo["moneda"], tasas)) if metodo["moneda"] in tasas else None
            pedido["pagoReportado"] = {
                "metodo": metodo["id"], "nombre": metodo["nombre"], "moneda": metodo["moneda"],
                "monto": r2(datos["monto"]), "montoUsd": monto_usd, "referencia": referencia,
                "banco": (datos.get("banco") or "").strip() or None,
                "telefono": (datos.get("telefono") or "").strip() or None,
                "captura": datos.get("captura"), "huella": huella, "en": _ahora(), "estado": "por_verificar",
                "revisadoPor": None, "motivo": None,
                "faltaUsd": r2(pedido["totalUsd"] - monto_usd) if monto_usd is not None else None,
            }
            pedido["actualizadoEn"] = _ahora()
            resultado = dict(pedido)
    if repetida == "captura":
        raise ErrorDeNegocio("Ese comprobante (la misma captura) ya fue usado en otro pago.", "PAGO_MOVIL_REPETIDO", 409)
    if repetida:
        raise ErrorDeNegocio(f"La referencia {repetida} ya fue usada en otro pago. Revisa el comprobante.",
                             "PAGO_MOVIL_REPETIDO", 409)
    return resultado


def revisar_pago(usuario: Usuario, pedido_id: str, estado: str, motivo: str | None, cobrar: bool = True) -> dict:
    """
    El stand revisa el pago que reportó el comprador. Al VERIFICARLO, el pedido se
    cobra solo (pagado por internet): se registra la venta con ese pago, baja el
    stock y el pedido queda "cobrado", sin pasar por la caja.

    Si el pago no alcanza (más de 1 % por debajo, p. ej. por la tasa), queda
    verificado pero sin cobrar y `faltaUsd` dice cuánto falta: se termina en la caja.
    Si se pagó de más, la venta registra el total y `sobranteUsd` lo anota.
    """
    with almacen.transaccion() as db:
        pedido = db["pedidos"].get(pedido_id)
        if not pedido:
            raise NoEncontrado("El pedido")
        exigir_acceso_al_stand(usuario, pedido["standId"])
        pago = pedido.get("pagoReportado")
        if not pago:
            raise ErrorDeNegocio("Este pedido no tiene un pago reportado.", "SIN_PAGO_REPORTADO", 409)
        if pedido["estado"] in CERRADOS:
            raise ErrorDeNegocio(f"El pedido ya está {pedido['estado']}.", "PEDIDO_CERRADO", 409)
        pago.update({"estado": estado, "revisadoPor": usuario["id"], "motivo": (motivo or "").strip() or None,
                     "revisadoEn": _ahora(), "errorAlCobrar": None})
        pedido["actualizadoEn"] = _ahora()
    if estado == "verificado" and cobrar:
        _cobrar_por_internet(usuario, pedido_id)
    with almacen.leer() as db:
        return dict(db["pedidos"][pedido_id])


def _cobrar_por_internet(usuario: Usuario, pedido_id: str) -> None:
    import uuid

    from app.core.dinero import a_usd
    from app.modules.monedas.service import tasas_actuales
    from app.modules.ventas.service import registrar  # aquí para no importar en círculo

    with almacen.leer() as db:
        pedido = dict(db["pedidos"][pedido_id])
        pago = dict(pedido["pagoReportado"])
        tasas = tasas_actuales(db)
        tasa_bs = db["tasa"]["bsPorUsd"]
    tasas["BS"] = tasa_bs
    total = pedido["totalUsd"]
    pagado = a_usd(pago["monto"], pago["moneda"], tasas)
    if pagado < total * 0.99 - 0.01:
        with almacen.transaccion() as db:
            db["pedidos"][pedido_id]["pagoReportado"]["faltaUsd"] = r2(total - pagado)
        return
    # Lo que entra a la venta es el total exacto en la moneda del pago: así cuadra al céntimo.
    monto = r2(total * tasas[pago["moneda"]])
    venta = {
        "id": str(uuid.uuid4()), "standId": pedido["standId"], "hechaEn": None, "tasa": tasa_bs, "tasas": tasas,
        "listaId": config_catalogo(pedido["standId"])["listaId"], "items": [{"productoId": l["productoId"], "cantidad": l["cantidad"]} for l in pedido["lineas"]],
        "pagos": [{"metodo": pago["metodo"], "moneda": pago["moneda"], "monto": monto,
                   "referencia": pago["referencia"]}],
        "vuelto": [], "sinConexion": False, "pedidoId": pedido_id, "tarjetaCodigo": None, "recompensaCodigo": None,
    }
    try:
        # Si el precio cambió desde el pedido, no cuadra: queda en errorAlCobrar y se cobra en la caja.
        registrada, _ = registrar(usuario, venta)
    except ErrorDeNegocio as error:
        with almacen.transaccion() as db:
            db["pedidos"][pedido_id]["pagoReportado"]["errorAlCobrar"] = error.mensaje
        return
    with almacen.transaccion() as db:
        p = db["pedidos"][pedido_id]
        p["pagoReportado"].update({"faltaUsd": 0.0, "sobranteUsd": r2(max(0.0, pagado - total)),
                                   "ventaId": registrada["id"]})
        p["pagadoPorInternet"] = True

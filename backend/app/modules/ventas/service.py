"""
Registrar una venta: aquí se decide cuánto se cobra y cuánto vuelto se da.

═══════════════════════════════════════════════════════════════════════════════
 TODO SE CONGELA
═══════════════════════════════════════════════════════════════════════════════
Una venta es un documento histórico. Cada línea guarda su copia del nombre y
del precio, y la venta guarda la tasa con la que se cobró. Si mañana cambian el
precio o la tasa, el reporte de hoy no cambia.

═══════════════════════════════════════════════════════════════════════════════
 PAGO DIVIDIDO Y VUELTO CRUZADO
═══════════════════════════════════════════════════════════════════════════════
Compra de 7,50 $ con tasa 50. El cliente da un billete de 10 $ y se le dan 2 $
más 25 Bs de vuelto:

    pagos:  divisas      USD  10,00   →  10,00 $
    vuelto:              USD   2,00   →   2,00 $
                         BS   25,00   →   0,50 $
    10,00 − 2,00 − 0,50 = 7,50 ✔

Solo el efectivo da vuelto: el vuelto no puede pasar de lo pagado en efectivo.

═══════════════════════════════════════════════════════════════════════════════
 VARIAS MONEDAS
═══════════════════════════════════════════════════════════════════════════════
Se puede cobrar y dar vuelto en cualquier moneda configurada (EUR, COP…). La
venta congela en `tasas` cuántas unidades por 1 $ valía cada moneda activa (y
las que se usaron), así el reporte de hoy no cambia si mañana cambia el euro.
Ejemplo: 7,50 $ pagados con 10 € (tasa 0,92 → 10,87 $), vuelto 3 $ y 1.480 COP.

═══════════════════════════════════════════════════════════════════════════════
 UNA SOLA VEZ (para el modo sin internet)
═══════════════════════════════════════════════════════════════════════════════
El `id` lo crea el dispositivo al vender. Si la misma venta llega dos veces
(se reintentó, se sincronizó dos veces), la segunda no hace nada y devuelve la
primera. Todo pasa dentro de una transacción con candado: o se guarda la venta
Y baja el stock, o no pasa ninguna de las dos.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from app.core.config import ZONA
from app.core.deps import Usuario, exigir_acceso_al_stand
from app.core.dinero import TOLERANCIA, a_bs, a_usd, r2
from app.core.errores import ErrorDeNegocio
from app.db.almacen import almacen
from app.modules.catalogo.service import precio_en_lista
from app.modules.config.service import metodo as buscar_metodo
from app.modules.monedas.service import todas_las_monedas, todos_los_metodos
from app.modules.pasaporte import service as pasaporte
from app.modules.stands.service import obtener as obtener_stand

PAGO_MOVIL_REPETIDO = "PAGO_MOVIL_REPETIDO"
#: Más atrás que esto, es más probable que el reloj del dispositivo esté mal.
MAS_VIEJA_QUE_SE_RESPETA = timedelta(days=30)


def _cuando(hecha_en: str | None, ahora: datetime) -> str:
    """La hora del dispositivo si es creíble; si no, la del servidor."""
    if hecha_en:
        try:
            momento = datetime.fromisoformat(hecha_en.replace("Z", "+00:00"))
            if momento.tzinfo is None:
                momento = momento.replace(tzinfo=ZONA)
            if ahora - MAS_VIEJA_QUE_SE_RESPETA <= momento <= ahora + timedelta(minutes=5):
                return momento.astimezone(ZONA).isoformat()
        except ValueError:
            pass
    return ahora.isoformat()


def dia_de(venta: dict) -> str:
    return datetime.fromisoformat(venta["hechaEn"]).astimezone(ZONA).date().isoformat()


def _lineas(db: dict, stand_id: str, items: list[dict], lista_id: str | None) -> list[dict]:
    cantidades: dict[str, int] = {}
    for item in items:
        cantidades[item["productoId"]] = cantidades.get(item["productoId"], 0) + item["cantidad"]

    lineas = []
    for producto_id, cantidad in cantidades.items():
        producto = db["productos"].get(producto_id)
        if not producto or producto["standId"] != stand_id:
            raise ErrorDeNegocio("Un producto del carrito ya no existe en este stand.", "PRODUCTO_INVALIDO")
        if producto["stock"] < cantidad:
            quedan = producto["stock"]
            detalle = "Ya no quedan" if quedan == 0 else f"Solo quedan {quedan} de"
            raise ErrorDeNegocio(f"{detalle} {producto['nombre']}.", "SIN_STOCK", 409)
        precio = precio_en_lista(producto, lista_id)
        lineas.append({
            "productoId": producto_id, "nombre": producto["nombre"], "emoji": producto.get("emoji", ""),
            "precioUsd": precio, "cantidad": cantidad, "subtotalUsd": r2(precio * cantidad),
        })
    return lineas


def _tasas_de_la_venta(db: dict, datos: dict) -> dict[str, float]:
    """Unidades por 1 $ de cada moneda, congeladas en la venta: las que mandó la caja mandan."""
    monedas = todas_las_monedas(db)
    usadas = {p["moneda"] for p in datos["pagos"]} | {v["moneda"] for v in datos["vuelto"]}
    enviadas = {str(k).strip().upper(): float(v) for k, v in (datos.get("tasas") or {}).items()
                if isinstance(v, (int, float)) and v > 0}
    tasas = {}
    for codigo in sorted({c for c, m in monedas.items() if m["activa"]} | usadas):
        if codigo in enviadas:
            tasas[codigo] = enviadas[codigo]
        elif codigo in monedas:
            tasas[codigo] = monedas[codigo]["porUsd"]
        else:
            raise ErrorDeNegocio(f"La moneda {codigo} no está configurada.", "MONEDA_INVALIDA")
    tasas["USD"] = 1.0
    tasas["BS"] = datos["tasa"]
    return tasas


def _validar_pagos(db: dict, datos: dict, desde_sincronizacion: bool) -> None:
    pagos = datos["pagos"]
    metodos = todos_los_metodos(db)
    monedas = todas_las_monedas(db)
    for parte in datos["vuelto"]:
        moneda = monedas.get(parte["moneda"])
        if not moneda or (not moneda["activa"] and not desde_sincronizacion):
            raise ErrorDeNegocio(f"No se puede dar vuelto en {parte['moneda']}: no es una moneda activa.",
                                 "MONEDA_INVALIDA")
    referencias = set()
    for pago in pagos:
        metodo = metodos.get(pago["metodo"])
        if not metodo or metodo["standId"] not in (None, datos["standId"]):
            raise ErrorDeNegocio(f"Método de pago desconocido: {pago['metodo']}.", "METODO_INVALIDO")
        if metodo["moneda"] != pago["moneda"]:
            raise ErrorDeNegocio(f"{metodo['nombre']} se cobra en {metodo['moneda']}.", "METODO_INVALIDO")
        # Sin internet la caja cobró con lo que tenía: un método desactivado después se acepta igual.
        if not desde_sincronizacion and (not metodo["activo"] or not monedas[metodo["moneda"]]["activa"]):
            raise ErrorDeNegocio(f"{metodo['nombre']} está desactivado.", "METODO_INVALIDO")
        if not metodo["pideReferencia"]:
            pago["referencia"] = None
        else:
            referencia = "".join(ch for ch in (pago.get("referencia") or "") if ch.isalnum())
            if len(referencia) < 4:
                raise ErrorDeNegocio(f"{metodo['nombre']}: escribe el número de referencia.", "FALTA_REFERENCIA")
            if referencia in referencias:
                raise ErrorDeNegocio("La misma referencia está dos veces en esta venta.", PAGO_MOVIL_REPETIDO, 409)
            referencias.add(referencia)
            pago["referencia"] = referencia


def _cobrado(tasa: dict[str, float], pagos: list[dict], vuelto: list[dict]) -> float:
    """Lo que de verdad entró: pagos − vuelto, en $."""
    return (sum(a_usd(p["monto"], p["moneda"], tasa) for p in pagos)
            - sum(a_usd(v["monto"], v["moneda"], tasa) for v in vuelto))


def _cuadrar(total_usd: float, tasa: dict[str, float], pagos: list[dict], vuelto: list[dict]) -> None:
    en_efectivo = sum(a_usd(p["monto"], p["moneda"], tasa) for p in pagos if buscar_metodo(p["metodo"])["daVuelto"])
    devuelto = sum(a_usd(v["monto"], v["moneda"], tasa) for v in vuelto)

    if devuelto > en_efectivo + TOLERANCIA:
        raise ErrorDeNegocio("Solo el efectivo da vuelto: el vuelto pasa de lo pagado en efectivo.", "VUELTO_INVALIDO")
    diferencia = r2(_cobrado(tasa, pagos, vuelto) - total_usd)  # r2: que 0,01 exacto entre en la tolerancia
    if diferencia < -TOLERANCIA:
        falta = -diferencia
        raise ErrorDeNegocio(f"Falta por cobrar {falta:.2f} $ ({a_bs(falta, tasa['BS']):.2f} Bs).", "PAGO_NO_CUADRA")
    if diferencia > TOLERANCIA:
        raise ErrorDeNegocio(
            f"Sobran {diferencia:.2f} $ ({a_bs(diferencia, tasa['BS']):.2f} Bs): regístralos como vuelto.", "PAGO_NO_CUADRA"
        )


def registrar(usuario: Usuario, datos: dict, *, desde_sincronizacion: bool = False) -> tuple[dict, bool]:
    """Guarda la venta. Devuelve (venta, creada). creada=False si ese id ya existía."""
    obtener_stand(datos["standId"])
    exigir_acceso_al_stand(usuario, datos["standId"])
    ahora = datetime.now(ZONA)

    with almacen.transaccion() as db:
        existente = db["ventas"].get(datos["id"])
        if existente:
            return dict(existente), False
        _validar_pagos(db, datos, desde_sincronizacion)

        lista_id = datos.get("listaId") or "base"
        if lista_id != "base":
            lista = db["listas"].get(lista_id)
            if not lista or lista["standId"] != datos["standId"]:
                lista_id = "base"  # la lista se borró mientras no había internet: precio base

        lineas = _lineas(db, datos["standId"], datos["items"], lista_id)
        tarjeta, premio, alertas = pasaporte.preparar_venta(
            db, datos["standId"], datos.get("tarjetaCodigo"), datos.get("recompensaCodigo"), desde_sincronizacion)
        tasa = datos["tasa"]
        tasas = _tasas_de_la_venta(db, datos)
        subtotal_usd = r2(sum(l["subtotalUsd"] for l in lineas))
        descuento_usd = r2(pasaporte.descuento_de(premio, lineas, subtotal_usd))
        total_usd = r2(subtotal_usd - descuento_usd)
        try:
            _cuadrar(total_usd, tasas, datos["pagos"], datos["vuelto"])
        except ErrorDeNegocio as error:
            # Sin internet la caja cobró con los precios que tenía guardados. Si el
            # precio cambió (o se borró la lista) mientras tanto, el cliente ya pagó
            # y se fue: se guarda lo que de verdad se cobró y se avisa al organizador.
            if not desde_sincronizacion or error.codigo != "PAGO_NO_CUADRA":
                raise
            total_usd = r2(_cobrado(tasas, datos["pagos"], datos["vuelto"]))
            alertas.append("COBRO_DISTINTO")

        for pago in datos["pagos"]:
            ref = pago.get("referencia")
            if not ref:  # solo los métodos que piden referencia la conservan
                continue
            from app.modules.pedidos.service import pedido_con_referencia  # aquí para no importar en círculo
            otro = pedido_con_referencia(db, ref, sin_contar=datos.get("pedidoId"))
            if ref in db["referencias_pago_movil"] or otro:
                if not desde_sincronizacion:
                    if otro:
                        raise ErrorDeNegocio(f"La referencia {ref} ya la reportó el pedido {otro['numero']}. "
                                             "Pide otro comprobante.", PAGO_MOVIL_REPETIDO, 409)
                    raise ErrorDeNegocio(
                        f"La referencia {ref} ya se usó en otra venta. Pide otro comprobante.", PAGO_MOVIL_REPETIDO, 409
                    )
                alertas.append(PAGO_MOVIL_REPETIDO)  # la venta ya se hizo en la calle: se guarda y se avisa

        for linea in lineas:
            db["productos"][linea["productoId"]]["stock"] -= linea["cantidad"]
        for pago in datos["pagos"]:
            if pago.get("referencia"):
                db["referencias_pago_movil"].setdefault(pago["referencia"], datos["id"])

        venta = {
            "id": datos["id"], "standId": datos["standId"], "vendedorId": usuario["id"],
            "hechaEn": _cuando(datos.get("hechaEn"), ahora), "recibidaEn": ahora.isoformat(),
            "tasa": tasa, "tasas": tasas, "listaId": lista_id, "lineas": lineas,
            "subtotalUsd": subtotal_usd, "descuentoUsd": descuento_usd,
            "tarjetaCodigo": tarjeta["codigo"] if tarjeta else None,
            "recompensaCodigo": premio["codigo"] if premio else None,
            "totalUsd": total_usd, "totalBs": a_bs(total_usd, tasa),
            "pagos": datos["pagos"], "vuelto": datos["vuelto"],
            "sinConexion": bool(datos.get("sinConexion")), "alertas": alertas,
            "anulada": None, "pedidoId": datos.get("pedidoId"),
        }
        db["ventas"][venta["id"]] = venta
        db["rechazadas"].pop(venta["id"], None)  # un reintento la aceptó: ya no está rechazada
        from app.modules.pedidos.service import marcar_cobrado  # aquí para no importar en círculo
        marcar_cobrado(db, datos.get("pedidoId"), venta)
        pasaporte.cerrar_venta(db, venta, tarjeta, premio)
        return dict(venta), True


def anular(usuario: Usuario, venta_id: str, motivo: str) -> dict:
    """
    Anula una venta y DEVUELVE el stock. Necesita internet (no va a la cola).

    Si ya estaba anulada no hace nada: anular dos veces no repone dos veces.
    La referencia del pago móvil NO se libera: un comprobante usado sigue usado.
    """
    with almacen.transaccion() as db:
        venta = db["ventas"].get(venta_id)
        if not venta:
            raise ErrorDeNegocio("Esa venta no existe.", "NO_ENCONTRADO", 404)
        exigir_acceso_al_stand(usuario, venta["standId"])
        if venta.get("anulada"):
            return dict(venta)
        for linea in venta["lineas"]:
            producto = db["productos"].get(linea["productoId"])
            if producto:  # si el producto se borró, no hay a dónde devolverlo
                producto["stock"] += linea["cantidad"]
        pasaporte.revertir_venta(db, venta)
        pedido = db["pedidos"].get(venta.get("pedidoId") or "")
        if pedido and pedido.get("ventaId") == venta["id"]:
            # el pedido del QR vuelve a "listo" para poder cobrarlo bien
            pedido.update({"estado": "listo", "ventaId": None, "actualizadoEn": datetime.now(ZONA).isoformat()})
        venta["anulada"] = {"en": datetime.now(ZONA).isoformat(), "por": usuario["id"], "motivo": motivo.strip()}
        return dict(venta)


def listar(usuario: Usuario, stand_id: str | None, fecha: str | None) -> list[dict]:
    if usuario["rol"] != "organizador":
        stand_id = usuario.get("standId")
    with almacen.leer() as db:
        ventas = [dict(v) for v in db["ventas"].values()]
    if stand_id:
        ventas = [v for v in ventas if v["standId"] == stand_id]
    if fecha:
        ventas = [v for v in ventas if dia_de(v) == fecha]
    return sorted(ventas, key=lambda v: v["hechaEn"], reverse=True)

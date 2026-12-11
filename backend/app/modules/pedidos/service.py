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
"""

from datetime import datetime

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

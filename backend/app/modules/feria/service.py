"""
La página principal de la feria: todas las tiendas en un solo lugar.

Para quien no quiere ir stand por stand buscando el QR: entra a la página de la
feria, ve todos los stands publicados con sus productos, busca ("arepa",
"café") y arma UN solo pedido con cosas de varias tiendas.

Al confirmar, el pedido se parte en uno por stand (cada caja ve solo lo suyo,
con su número: "A-007", "C-003") y se crean todos o ninguno: si a un stand se le
acabó algo, no queda medio pedido hecho en los otros. El comprador recibe la
lista de sus pedidos para seguirlos con GET /publico/pedidos/:id, igual que los
del QR. Como los del QR, no apartan stock: el stock baja al cobrar.
"""

from __future__ import annotations

from datetime import datetime

from app.core.config import ZONA
from app.core.dinero import a_bs, r2
from app.core.errores import ErrorDeNegocio
from app.db.almacen import almacen
from app.modules.catalogo_web.service import configuracion as config_catalogo
from app.modules.catalogo_web.service import pagina_publica
from app.modules.pedidos.service import crear_en

FERIA_POR_DEFECTO = {
    "nombre": "Feria de Emprendedores", "eslogan": "Todos los stands en un solo lugar",
    "descripcion": None, "lugar": None, "horario": None, "logo": None, "color": "#C2410C",
}


def info(db: dict) -> dict:
    return {**FERIA_POR_DEFECTO, **(db.get("feria") or {})}


def cambiar(cambios: dict) -> dict:
    with almacen.transaccion() as db:
        actual = dict(db.get("feria") or {})
        for campo, valor in cambios.items():
            if campo in FERIA_POR_DEFECTO:
                actual[campo] = valor.strip() if isinstance(valor, str) else valor
        db["feria"] = actual
        return info(db)


def _logo(valor):
    if isinstance(valor, str) and valor.startswith(("https://", "http://", "data:image/")):
        return valor
    return None


def _iniciales(nombre: str) -> str:
    return "".join(p[0] for p in nombre.split() if p[:1].isalnum())[:2].upper() or "S"


def pagina() -> dict:
    with almacen.leer() as db:
        feria = info(db)
        tasa = db["tasa"]["bsPorUsd"]
        stands = sorted(db["stands"].values(), key=lambda s: s["nombre"])
        abiertas = {c["standId"] for c in db["cajas"].values() if not c.get("cerradaEn")}

    tiendas, productos = [], []
    for stand in stands:
        if not config_catalogo(stand["id"])["publicado"]:
            continue
        pagina_stand = pagina_publica(stand["id"])
        p = pagina_stand["personalizacion"]
        propios = pagina_stand["productos"]
        disponibles = [x for x in propios if x["disponible"]]
        tiendas.append({
            "id": stand["id"], "nombre": stand["nombre"], "emprendedor": stand.get("emprendedor"),
            "eslogan": p.get("eslogan"), "descripcion": p.get("descripcion"),
            "logo": _logo(p.get("logo")), "portada": _logo(p.get("portada")), "iniciales": _iniciales(stand["nombre"]),
            "color": p["disenoFinal"].get("color"), "tema": p["disenoFinal"].get("tema"),
            "whatsapp": p.get("whatsapp"), "redes": p.get("redes") or {},
            "cajaAbierta": stand["id"] in abiertas,
            "cantidadProductos": len(disponibles),
            "desdeUsd": min((x["precioUsd"] for x in disponibles), default=None),
            "destacados": [x for x in propios if x["destacado"]][:3] or disponibles[:3],
            "catalogo": f"/c/{stand['id']}",
        })
        for x in propios:
            productos.append({**x, "standId": stand["id"], "stand": stand["nombre"]})

    # Primero las que están atendiendo (caja abierta) y con más productos.
    tiendas.sort(key=lambda t: (not t["cajaAbierta"], -t["cantidadProductos"], t["nombre"]))
    return {"feria": feria, "tasa": tasa, "stands": tiendas, "productos": productos}


def pedir(cliente: dict, items: list[dict], nota: str | None) -> dict:
    """Un pedido con productos de varios stands: uno por stand, todos o ninguno."""
    with almacen.transaccion() as db:
        por_stand: dict[str, list[dict]] = {}
        for item in items:
            producto = db["productos"].get(item["productoId"])
            if not producto:
                raise ErrorDeNegocio("Un producto del pedido ya no está en la feria.", "PRODUCTO_INVALIDO")
            por_stand.setdefault(producto["standId"], []).append(item)
        if len(por_stand) > 10:
            raise ErrorDeNegocio("Máximo 10 stands por pedido.", "PEDIDO_INVALIDO")
        grupo = "fer-" + datetime.now(ZONA).strftime("%H%M%S%f")
        pedidos = []
        for stand_id, propios in por_stand.items():
            pedido = crear_en(db, stand_id, cliente, propios, nota, origen="feria")
            db["pedidos"][pedido["id"]]["grupo"] = grupo
            pedido["grupo"] = grupo
            pedido["stand"] = db["stands"][stand_id]["nombre"]
            pedidos.append(pedido)
        total = r2(sum(p["totalUsd"] for p in pedidos))
        return {"grupo": grupo, "pedidos": pedidos, "totalUsd": total, "totalBs": a_bs(total, db["tasa"]["bsPorUsd"])}

"""Productos e inventario de cada stand. El stock solo baja al vender (ver ventas)."""

from app.core.deps import Usuario, exigir_acceso_al_stand
from app.core.errores import ErrorDeNegocio, NoEncontrado
from app.core.ids import nuevo_id
from app.db.almacen import almacen
from app.modules.stands.service import obtener as obtener_stand


STOCK_MINIMO_POR_DEFECTO = 3


def con_minimo(producto: dict) -> dict:
    """Los productos creados antes de existir `stockMinimo` lo reciben por defecto."""
    return {"stockMinimo": STOCK_MINIMO_POR_DEFECTO, **producto}


def stock_bajo(productos: list[dict]) -> list[dict]:
    bajos = [con_minimo(p) for p in productos]
    return sorted(({"productoId": p["id"], "standId": p["standId"], "nombre": p["nombre"],
                    "stock": p["stock"], "stockMinimo": p["stockMinimo"]}
                   for p in bajos if p["stock"] <= p["stockMinimo"]), key=lambda p: p["stock"])


def precio_en_lista(producto: dict, lista_id: str | None) -> float:
    """Lo que cuesta en esa lista; si no tiene precio ahí, el precio base."""
    if lista_id and lista_id != "base":
        precio = producto.get("precios", {}).get(lista_id)
        if precio:
            return precio
    return producto["precioUsd"]


def _validar_listas(db: dict, stand_id: str, precios: dict) -> None:
    for lista_id, precio in precios.items():
        lista = db["listas"].get(lista_id)
        if not lista or lista["standId"] != stand_id:
            raise ErrorDeNegocio(f"La lista '{lista_id}' no es de este stand.", "LISTA_INVALIDA")
        if precio is not None and precio <= 0:
            raise ErrorDeNegocio("Los precios deben ser mayores que 0.", "DATOS_INVALIDOS")


def listar(usuario: Usuario, stand_id: str) -> list[dict]:
    obtener_stand(stand_id)
    exigir_acceso_al_stand(usuario, stand_id)
    with almacen.leer() as db:
        productos = [con_minimo(p) for p in db["productos"].values() if p["standId"] == stand_id]
    return sorted(productos, key=lambda p: p["nombre"])


def crear(usuario: Usuario, stand_id: str, datos: dict) -> dict:
    obtener_stand(stand_id)
    exigir_acceso_al_stand(usuario, stand_id)
    with almacen.transaccion() as db:
        _validar_listas(db, stand_id, datos.get("precios", {}))
        producto = {"id": nuevo_id("p"), "standId": stand_id, **datos}
        db["productos"][producto["id"]] = producto
        return con_minimo(producto)


def cambiar(usuario: Usuario, producto_id: str, cambios: dict) -> dict:
    with almacen.transaccion() as db:
        producto = db["productos"].get(producto_id)
        if not producto:
            raise NoEncontrado("El producto")
        exigir_acceso_al_stand(usuario, producto["standId"])
        precios = cambios.pop("precios", None)
        producto.update({k: v for k, v in cambios.items() if v is not None})
        if precios:
            _validar_listas(db, producto["standId"], precios)
            actuales = producto.setdefault("precios", {})
            for lista_id, precio in precios.items():
                if precio is None:
                    actuales.pop(lista_id, None)
                else:
                    actuales[lista_id] = precio
        return con_minimo(producto)


def borrar(usuario: Usuario, producto_id: str) -> None:
    with almacen.transaccion() as db:
        producto = db["productos"].get(producto_id)
        if not producto:
            raise NoEncontrado("El producto")
        exigir_acceso_al_stand(usuario, producto["standId"])
        del db["productos"][producto_id]

"""
Stands y sus listas de precios.

Una lista de precios es otra forma de cobrar lo mismo: "Detal" (el precio base
del producto), "Mayor", "Estudiante", "Combo feria"... En la caja se elige la
lista antes de cobrar. Un producto sin precio en esa lista se cobra al precio base.
"""

from app.core.deps import Usuario, exigir_acceso_al_stand
from app.core.errores import ErrorDeNegocio, NoEncontrado
from app.core.ids import nuevo_id, slug
from app.core.seguridad import cifrar_clave
from app.db.almacen import almacen
from app.db.semilla import CLAVE_DE_PRUEBA

LISTA_BASE = {"id": "base", "nombre": "Detal", "base": True}
MAXIMO_DE_LISTAS = 8


def listar(usuario: Usuario) -> list[dict]:
    with almacen.leer() as db:
        stands = list(db["stands"].values())
    if usuario["rol"] != "organizador":
        stands = [s for s in stands if s["id"] == usuario.get("standId")]
    return sorted(stands, key=lambda s: s["nombre"])


def obtener(stand_id: str) -> dict:
    with almacen.leer() as db:
        stand = db["stands"].get(stand_id)
    if not stand:
        raise NoEncontrado("El stand")
    return stand


def crear(nombre: str, usuario: str, emprendedor: str | None) -> dict:
    usuario = usuario.strip().lower()
    with almacen.transaccion() as db:
        if any(u["usuario"] == usuario for u in db["usuarios"].values()):
            raise ErrorDeNegocio(f"El usuario '{usuario}' ya existe.", "USUARIO_REPETIDO", 409)
        stand_id = "st-" + slug(nombre)
        if stand_id in db["stands"]:
            stand_id = nuevo_id("st")
        persona = (emprendedor or nombre).strip()
        db["stands"][stand_id] = {"id": stand_id, "nombre": nombre.strip(), "emprendedor": persona}
        uid = nuevo_id("u")
        db["usuarios"][uid] = {"id": uid, "nombre": persona, "usuario": usuario, "rol": "emprendedor",
                               "standId": stand_id, "clave": cifrar_clave(CLAVE_DE_PRUEBA)}
        return dict(db["stands"][stand_id])


def borrar(stand_id: str) -> dict:
    """
    Quita un stand de la feria.

    Si ya vendió, se ARCHIVA: sale de la feria, del login y de las listas, pero sus
    ventas siguen en el reporte general (el dinero se movió de verdad) y se puede
    recuperar con `restaurar`. Si no vendió nada, se borra del todo con lo suyo.
    """
    from datetime import datetime

    from app.core.config import ZONA
    with almacen.transaccion() as db:
        stand = db["stands"].get(stand_id)
        if not stand:
            raise NoEncontrado("El stand")
        ventas = sum(1 for v in db["ventas"].values() if v["standId"] == stand_id)
        usuarios = {uid: u for uid, u in db["usuarios"].items() if u.get("standId") == stand_id}
        for uid in usuarios:
            del db["usuarios"][uid]
        del db["stands"][stand_id]
        catalogo = db["catalogos_web"].pop(stand_id, None)
        if ventas:
            db["borrados"][stand_id] = {"stand": stand, "usuarios": usuarios, "catalogo": catalogo,
                                        "ventas": ventas, "en": datetime.now(ZONA).isoformat()}
            return {"ok": True, "standId": stand_id, "modo": "archivado", "ventas": ventas}
        # Sin ventas: no queda nada que guardar.
        for tabla in ("productos", "listas", "cuentas", "movimientos", "pedidos", "cajas", "metodos"):
            for clave in [k for k, v in db[tabla].items() if isinstance(v, dict) and v.get("standId") == stand_id]:
                del db[tabla][clave]
        db["contadores"].pop(stand_id, None)
        return {"ok": True, "standId": stand_id, "modo": "borrado", "ventas": 0}


def borrados() -> list[dict]:
    with almacen.leer() as db:
        return sorted(({"standId": sid, "nombre": b["stand"]["nombre"], "ventas": b["ventas"], "en": b["en"]}
                       for sid, b in db["borrados"].items()), key=lambda b: b["en"], reverse=True)


def restaurar(stand_id: str) -> dict:
    with almacen.transaccion() as db:
        guardado = db["borrados"].get(stand_id)
        if not guardado:
            raise NoEncontrado("El stand archivado")
        ocupados = {u["usuario"] for u in db["usuarios"].values()}
        for u in guardado["usuarios"].values():
            if u["usuario"] in ocupados:
                raise ErrorDeNegocio(f"El usuario '{u['usuario']}' ya lo usa otro stand.", "USUARIO_REPETIDO", 409)
        db["stands"][stand_id] = guardado["stand"]
        db["usuarios"].update(guardado["usuarios"])
        if guardado.get("catalogo") is not None:
            db["catalogos_web"][stand_id] = guardado["catalogo"]
        del db["borrados"][stand_id]
        return dict(guardado["stand"])


# ── Listas de precios ────────────────────────────────────────────────────────

def listas(usuario: Usuario, stand_id: str) -> list[dict]:
    obtener(stand_id)
    exigir_acceso_al_stand(usuario, stand_id)
    with almacen.leer() as db:
        propias = [dict(l) for l in db["listas"].values() if l["standId"] == stand_id]
    return [LISTA_BASE] + sorted(propias, key=lambda l: l["nombre"])


def crear_lista(usuario: Usuario, stand_id: str, nombre: str) -> dict:
    obtener(stand_id)
    exigir_acceso_al_stand(usuario, stand_id)
    with almacen.transaccion() as db:
        propias = [l for l in db["listas"].values() if l["standId"] == stand_id]
        if len(propias) >= MAXIMO_DE_LISTAS:
            raise ErrorDeNegocio(f"Máximo {MAXIMO_DE_LISTAS} listas por stand.", "DEMASIADAS_LISTAS")
        if any(l["nombre"].lower() == nombre.strip().lower() for l in propias) or nombre.strip().lower() == "detal":
            raise ErrorDeNegocio("Ya hay una lista con ese nombre.", "LISTA_REPETIDA", 409)
        lista = {"id": nuevo_id("l"), "standId": stand_id, "nombre": nombre.strip(), "base": False}
        db["listas"][lista["id"]] = lista
        return dict(lista)


def borrar_lista(usuario: Usuario, lista_id: str) -> None:
    with almacen.transaccion() as db:
        lista = db["listas"].get(lista_id)
        if not lista:
            raise NoEncontrado("La lista de precios")
        exigir_acceso_al_stand(usuario, lista["standId"])
        del db["listas"][lista_id]
        for producto in db["productos"].values():
            producto.get("precios", {}).pop(lista_id, None)

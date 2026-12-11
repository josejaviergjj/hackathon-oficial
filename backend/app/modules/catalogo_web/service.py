"""
La personalización del catálogo web de cada stand (lo que ve el comprador al
escanear el QR).

Lo que NO se guarda aquí es el precio ni el stock: se leen del producto cada vez
que alguien abre la página. Cambias un precio en la caja y el catálogo ya lo
tiene; se acaba algo y sale "Agotado". Un catálogo con precios propios se
quedaría viejo solo.

El diseño es un tema de partida + lo que el emprendedor cambió encima. Se
guardan los cambios, no el resultado: si el tema mejora, los stands que lo usan
mejoran también, salvo en lo que cada uno personalizó.
"""

import re

from app.core.deps import Usuario, exigir_acceso_al_stand
from app.core.dinero import a_bs
from app.core.errores import ErrorDeNegocio
from app.db.almacen import almacen
from app.modules.catalogo.service import precio_en_lista
from app.modules.catalogo_web.temas import tema as buscar_tema
from app.modules.stands.service import obtener as obtener_stand

TEMA_POR_DEFECTO = "feria"


#: Campos que se pueden borrar mandando null; en los demás, null se ignora.
ACEPTAN_NULL = {"eslogan", "descripcion", "logo", "portada", "whatsapp"}

def _por_defecto(stand: dict) -> dict:
    return {
        "publicado": True, "titulo": stand["nombre"], "eslogan": None, "descripcion": None,
        "logo": None, "portada": None, "whatsapp": None, "redes": {},
        "diseno": {"tema": TEMA_POR_DEFECTO}, "listaId": "base", "monedas": ["USD", "BS"],
        "mostrarAgotados": True, "pedidosPorWhatsapp": False,
        "destacados": [], "destacadosTitulo": "Lo más pedido", "ocultos": [], "descripciones": {},
    }


def diseno_final(diseno: dict) -> dict:
    """El tema elegido con los cambios del emprendedor encima."""
    base = buscar_tema(diseno.get("tema") or TEMA_POR_DEFECTO) or buscar_tema(TEMA_POR_DEFECTO)
    return {"tema": base["id"], **base["diseno"], **{k: v for k, v in diseno.items() if v is not None and k != "tema"}}


def configuracion(stand_id: str) -> dict:
    stand = obtener_stand(stand_id)
    with almacen.leer() as db:
        guardada = db["catalogos_web"].get(stand_id, {})
    config = {**_por_defecto(stand), **guardada}
    return {**config, "standId": stand_id, "disenoFinal": diseno_final(config["diseno"])}


def ver(usuario: Usuario, stand_id: str) -> dict:
    exigir_acceso_al_stand(usuario, stand_id)
    return configuracion(stand_id)


def cambiar(usuario: Usuario, stand_id: str, cambios: dict) -> dict:
    obtener_stand(stand_id)
    exigir_acceso_al_stand(usuario, stand_id)
    with almacen.transaccion() as db:
        productos = {p["id"] for p in db["productos"].values() if p["standId"] == stand_id}
        for campo in ("destacados", "ocultos"):
            if cambios.get(campo) and not set(cambios[campo]) <= productos:
                raise ErrorDeNegocio(f"Hay productos en '{campo}' que no son de este stand.", "PRODUCTO_INVALIDO")
        if cambios.get("descripciones") and not set(cambios["descripciones"]) <= productos:
            raise ErrorDeNegocio("Hay descripciones de productos que no son de este stand.", "PRODUCTO_INVALIDO")
        lista_id = cambios.get("listaId")
        if lista_id and lista_id != "base":
            lista = db["listas"].get(lista_id)
            if not lista or lista["standId"] != stand_id:
                raise ErrorDeNegocio("Esa lista de precios no es de este stand.", "LISTA_INVALIDA")
        diseno = cambios.get("diseno")
        if diseno and diseno.get("tema") and not buscar_tema(diseno["tema"]):
            raise ErrorDeNegocio(f"El tema '{diseno['tema']}' no existe.", "TEMA_INVALIDO")
        if cambios.get("whatsapp"):
            cambios["whatsapp"] = re.sub(r"\D", "", cambios["whatsapp"])

        guardada = db["catalogos_web"].setdefault(stand_id, {})
        for campo, valor in cambios.items():
            if valor is None and campo not in ACEPTAN_NULL:
                continue  # null en un campo obligatorio: se deja como estaba (si no, el catálogo del QR se rompe)
            if campo in ("diseno", "redes") and valor is not None:
                # null en un campo = quitarlo (vuelve al valor del tema, o se borra la red social)
                mezcla = {**guardada.get(campo, {}), **valor}
                guardada[campo] = {k: v for k, v in mezcla.items() if v is not None and v != ""}
            else:
                guardada[campo] = valor
    return configuracion(stand_id)


def pagina_publica(stand_id: str) -> dict:
    """Lo que dibuja la página del QR: personalización + productos con precio y stock al día."""
    config = configuracion(stand_id)
    if not config["publicado"]:
        raise ErrorDeNegocio("Este catálogo no está publicado.", "CATALOGO_NO_PUBLICADO", 404)
    with almacen.leer() as db:
        tasa = db["tasa"]["bsPorUsd"]
        lista_id = config["listaId"] if config["listaId"] in db["listas"] else "base"
        productos = [p for p in db["productos"].values()
                     if p["standId"] == stand_id and p["id"] not in config["ocultos"]]
    if not config["mostrarAgotados"]:
        productos = [p for p in productos if p["stock"] > 0]
    productos.sort(key=lambda p: (p["stock"] == 0, p["id"] not in config["destacados"], p["nombre"]))

    stand = obtener_stand(stand_id)
    publicos = []
    for p in productos:
        precio = precio_en_lista(p, lista_id)
        publicos.append({
            "id": p["id"], "nombre": p["nombre"], "emoji": p.get("emoji", ""),
            "descripcion": config["descripciones"].get(p["id"]),
            "precioUsd": precio, "precioBs": a_bs(precio, tasa),
            "disponible": p["stock"] > 0, "destacado": p["id"] in config["destacados"],
        })
    from app.modules.cuentas.service import datos_de_pago  # aquí para no importar en círculo
    with almacen.leer() as db:
        para_pagar = datos_de_pago(db, stand_id)
    privados = ("ocultos", "descripciones", "destacados", "publicado")
    return {
        "datosDePago": para_pagar,
        "stand": {"id": stand["id"], "nombre": stand["nombre"]},
        "tasa": tasa,
        "personalizacion": {k: v for k, v in config.items() if k not in privados},
        "productos": publicos,
    }

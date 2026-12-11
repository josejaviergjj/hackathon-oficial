"""
El Pasaporte de la feria: una tarjeta de sellos para TODA la feria.

═══════════════════════════════════════════════════════════════════════════════
 LA IDEA
═══════════════════════════════════════════════════════════════════════════════
El visitante escanea el QR de la entrada y le queda su pasaporte en el
teléfono. Cada stand DISTINTO donde compra le pone un sello (con el logo de ese
stand). Al llenar el pasaporte gana un premio y pasa al siguiente nivel:
"Explorador" (2 stands) → "Viajero" (3 stands) → …

Al organizador le sirve porque mueve a la gente entre los stands: el visitante
de los muñecos tejidos va a probar las galletas para completar su pasaporte.

═══════════════════════════════════════════════════════════════════════════════
 LAS PIEZAS
═══════════════════════════════════════════════════════════════════════════════
  · PROGRAMA — uno solo, del organizador: diseño, reglas y NIVELES.
  · PASAPORTE — el de un visitante. Un `codigo` corto que escanea la caja de
    cualquier stand y una `llave` secreta que va en la URL de su app.
  · PREMIO — copia de la recompensa al ganarla (si el organizador cambia el
    premio mañana, quien ya lo ganó conserva el suyo). Código de un solo uso,
    canjeable en cualquier stand (un producto de regalo, en el stand que lo vende).
"""

from __future__ import annotations

import re
import secrets
from datetime import datetime

from app.core.deps import Usuario
from app.core.config import ZONA
from app.core.dinero import r2
from app.core.errores import ErrorDeNegocio, NoEncontrado
from app.core.ids import nuevo_id
from app.db.almacen import almacen
from app.modules.pasaporte.opciones import estilo as buscar_estilo

CLAVE = "feria"  # hay un solo programa: el de la feria
ALFABETO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"  # sin 0/O, 1/I/L: se dictan sin confusión


def _ahora() -> str:
    return datetime.now(ZONA).isoformat()


def _codigo(largo: int) -> str:
    return "".join(secrets.choice(ALFABETO) for _ in range(largo))


def normalizar_codigo(codigo: str) -> str:
    return re.sub(r"[^0-9A-Z-]", "", (codigo or "").upper())


def _logo(db: dict, stand_id: str) -> str | None:
    return db["catalogos_web"].get(stand_id, {}).get("logo")


# ── El programa (lo configura el organizador) ───────────────────────────────

def _programa_por_defecto() -> dict:
    return {
        "activo": False, "nombre": "Pasaporte de la feria",
        "diseno": {**buscar_estilo("clasica")["diseno"], "icono": "logo", "titulo": "Pasaporte de la feria",
                   "mensaje": "Compra en stands distintos y llena tu pasaporte.",
                   "condiciones": "Un sello por stand. Premios no canjeables por dinero."},
        "reglas": {"sellosPor": "stand", "compraMinima": 0},
        "niveles": [
            {"id": "n-explorador", "nombre": "Explorador", "sellos": 2, "color": None, "enElCamino": [],
             "recompensa": {"tipo": "descuento_porcentaje", "valor": 10, "productoId": None,
                            "titulo": "10 % en tu próxima compra", "descripcion": "En cualquier stand."}},
        ],
        "alTerminar": "terminar",
    }


def programa_de(db: dict) -> dict:
    return db["programas"].get(CLAVE) or _programa_por_defecto()


def _titulo_automatico(db: dict, recompensa: dict) -> str:
    if recompensa["titulo"].strip():
        return recompensa["titulo"].strip()
    valor = recompensa["valor"]
    if recompensa["tipo"] == "descuento_porcentaje":
        return f"{valor:g} % de descuento"
    if recompensa["tipo"] == "descuento_monto":
        return f"{valor:g} $ de descuento"
    if recompensa["tipo"] == "producto":
        producto = db["productos"].get(recompensa["productoId"] or "")
        return f"{producto['nombre']} de cortesía" if producto else "Producto de cortesía"
    return recompensa["descripcion"].strip()[:60]


def _preparar_recompensa(db: dict, recompensa: dict) -> dict:
    if recompensa["tipo"] == "producto":
        if recompensa["productoId"] not in db["productos"]:
            raise ErrorDeNegocio("El producto de regalo no existe.", "PRODUCTO_INVALIDO")
    else:
        recompensa["productoId"] = None
    recompensa["titulo"] = _titulo_automatico(db, recompensa)
    return recompensa


def guardar_programa(cambios: dict) -> dict:
    with almacen.transaccion() as db:
        programa = programa_de(db)
        for campo in ("activo", "nombre", "alTerminar"):
            if cambios.get(campo) is not None:
                programa[campo] = cambios[campo]
        if cambios.get("reglas") is not None:
            programa["reglas"] = cambios["reglas"]
        if cambios.get("diseno"):
            nuevo = {k: v for k, v in cambios["diseno"].items() if v is not None}
            base = dict(programa["diseno"])
            if nuevo.get("estilo") and nuevo["estilo"] != base.get("estilo"):
                base.update(buscar_estilo(nuevo["estilo"])["diseno"])  # el estilo trae sus colores
            programa["diseno"] = {**base, **nuevo}
        if cambios.get("niveles") is not None:
            niveles = []
            for i, nivel in enumerate(cambios["niveles"]):
                nivel["id"] = nivel.get("id") or nuevo_id("n")
                nivel["nombre"] = nivel["nombre"].strip() or f"Nivel {i + 1}"
                nivel["recompensa"] = _preparar_recompensa(db, nivel["recompensa"])
                for paso in nivel["enElCamino"]:
                    paso["recompensa"] = _preparar_recompensa(db, paso["recompensa"])
                niveles.append(nivel)
            programa["niveles"] = niveles
        if programa["reglas"]["sellosPor"] == "stand":
            cuantos = len(db["stands"])
            mayor = max(n["sellos"] for n in programa["niveles"])
            if mayor > cuantos:
                raise ErrorDeNegocio(
                    f"Con un sello por stand, un nivel no puede pedir {mayor} sellos: la feria tiene {cuantos} stands.",
                    "NIVEL_IMPOSIBLE")
        db["programas"][CLAVE] = programa
        return dict(programa)


def ver_programa() -> dict:
    hoy = datetime.now(ZONA).date().isoformat()
    with almacen.leer() as db:
        programa = programa_de(db)
        pasaportes = list(db["tarjetas"].values())
        premios = [p for t in pasaportes for p in t["premios"]]
        resumen = {
            "miembros": len(pasaportes),
            "sellosHoy": sum(h["sellos"] for t in pasaportes for h in t["historial"] if h["en"][:10] == hoy),
            "premiosGanados": len(premios),
            "premiosCanjeados": sum(1 for p in premios if p["canjeadoEn"]),
            "standsParticipantes": len(db["stands"]),
        }
        return {"programa": dict(programa), "resumen": resumen}


# ── Los pasaportes de los visitantes ─────────────────────────────────────────

def _nivel_actual(programa: dict, tarjeta: dict) -> dict:
    """El nivel en que va. Si el organizador quitó niveles, el último que exista."""
    niveles = programa["niveles"]
    return niveles[min(tarjeta["nivelIndice"], len(niveles) - 1)]


def vista_tarjeta(db: dict, tarjeta: dict, *, con_llave: bool = False) -> dict:
    programa = programa_de(db)
    disponibles = sorted((p for p in tarjeta["premios"] if not p["canjeadoEn"]), key=lambda p: p["ganadoEn"])
    usados = sorted((p for p in tarjeta["premios"] if p["canjeadoEn"]), key=lambda p: p["canjeadoEn"], reverse=True)
    vista = {
        "codigo": tarjeta["codigo"], "cliente": dict(tarjeta["cliente"]),
        "nivelIndice": min(tarjeta["nivelIndice"], len(programa["niveles"]) - 1),
        "nivel": _nivel_actual(programa, tarjeta), "totalNiveles": len(programa["niveles"]),
        "sellos": tarjeta["sellos"],
        # Qué stands sellaron este nivel, en orden: el sello lleva el logo del stand.
        "standsSellados": [{"standId": s, "nombre": db["stands"][s]["nombre"] if s in db["stands"] else "Stand",
                            "logo": _logo(db, s)} for s in tarjeta["standsNivel"]],
        "tarjetasCompletadas": tarjeta["tarjetasCompletadas"], "terminado": tarjeta["terminado"],
        "premios": disponibles + usados,
        "historial": list(reversed(tarjeta["historial"][-30:])),
        "creadaEn": tarjeta["creadaEn"],
    }
    if con_llave:
        vista["llave"] = tarjeta["llave"]
    return vista


def _tarjeta(db: dict, codigo: str) -> dict:
    tarjeta = db["tarjetas"].get(normalizar_codigo(codigo))
    if not tarjeta:
        raise ErrorDeNegocio("No hay un pasaporte con ese código.", "TARJETA_INVALIDA", 404)
    return tarjeta


def _stands_publicos(db: dict) -> list[dict]:
    return [{"id": s["id"], "nombre": s["nombre"], "logo": _logo(db, s["id"])}
            for s in sorted(db["stands"].values(), key=lambda s: s["nombre"])]


def programa_publico() -> dict:
    """La página del QR de la entrada: cómo funciona y qué stands participan."""
    with almacen.leer() as db:
        programa = programa_de(db)
        if not programa["activo"]:
            raise ErrorDeNegocio("El pasaporte de la feria no está activo.", "FIDELIDAD_INACTIVA", 404)
        return {"programa": {k: programa[k] for k in ("nombre", "diseno", "niveles", "reglas", "alTerminar")},
                "stands": _stands_publicos(db)}


def unirse(nombre: str, telefono: str) -> tuple[dict, bool]:
    """Crea el pasaporte. Si ese teléfono ya tenía uno, devuelve ese (creado=False)."""
    telefono = re.sub(r"\D", "", telefono)
    if len(telefono) < 7:
        raise ErrorDeNegocio("Escribe un teléfono válido.", "DATOS_INVALIDOS")
    with almacen.transaccion() as db:
        if not programa_de(db)["activo"]:
            raise ErrorDeNegocio("El pasaporte de la feria no está activo.", "FIDELIDAD_INACTIVA", 404)
        existente = next((t for t in db["tarjetas"].values() if t["cliente"]["telefono"] == telefono), None)
        if existente:
            return vista_tarjeta(db, existente, con_llave=True), False
        codigo = f"PF-{_codigo(4)}"
        while codigo in db["tarjetas"]:
            codigo = f"PF-{_codigo(4)}"
        tarjeta = {
            "codigo": codigo, "llave": secrets.token_urlsafe(18),
            "cliente": {"nombre": nombre.strip(), "telefono": telefono},
            "nivelIndice": 0, "sellos": 0, "standsNivel": [], "tarjetasCompletadas": 0, "terminado": False,
            "premios": [], "historial": [], "creadaEn": _ahora(),
        }
        db["tarjetas"][codigo] = tarjeta
        db["llaves"][tarjeta["llave"]] = codigo
        return vista_tarjeta(db, tarjeta, con_llave=True), True


def tarjeta_por_llave(llave: str) -> dict:
    """La app del visitante: su pasaporte + el programa y los stands para dibujarlo."""
    with almacen.leer() as db:
        codigo = db["llaves"].get(llave)
        tarjeta = db["tarjetas"].get(codigo) if codigo else None
        if not tarjeta:
            raise NoEncontrado("El pasaporte")
        programa = programa_de(db)
        return {**vista_tarjeta(db, tarjeta, con_llave=True), "stands": _stands_publicos(db),
                "programa": {k: programa[k] for k in ("nombre", "activo", "diseno", "niveles", "reglas", "alTerminar")}}


def miembros() -> list[dict]:
    with almacen.leer() as db:
        ultima = lambda t: t["historial"][-1]["en"] if t["historial"] else t["creadaEn"]
        return [vista_tarjeta(db, t) for t in sorted(db["tarjetas"].values(), key=ultima, reverse=True)]


def buscar_tarjeta(codigo: str) -> dict:
    with almacen.leer() as db:
        return vista_tarjeta(db, _tarjeta(db, codigo))


# ── Sellos, niveles y premios ────────────────────────────────────────────────
#
#  Cada sello se aplica uno por uno: sube el contador del nivel actual; si esa
#  casilla tiene un premio "en el camino", se gana; si se llenó, se gana el
#  premio final y se pasa al SIGUIENTE NIVEL (o, al acabar, se repite el
#  último, se vuelve al primero o se termina, según `alTerminar`).

def _ganar(db: dict, tarjeta: dict, recompensa: dict, nivel: dict, sello: int) -> dict:
    codigo = _codigo(6)
    while codigo in db["premios"]:
        codigo = _codigo(6)
    premio = {
        "codigo": codigo, "titulo": recompensa["titulo"], "descripcion": recompensa.get("descripcion", ""),
        "tipo": recompensa["tipo"], "valor": recompensa.get("valor", 0), "productoId": recompensa.get("productoId"),
        "nivel": nivel["nombre"], "sello": sello, "ganadoEn": _ahora(), "canjeadoEn": None, "ventaId": None,
    }
    tarjeta["premios"].append(premio)
    db["premios"][codigo] = tarjeta["codigo"]
    return premio


def aplicar_sellos(db: dict, tarjeta: dict, cantidad: int, motivo: str, venta_id: str | None,
                   stand_id: str | None = None) -> list[dict]:
    """Suma sellos y devuelve los premios que se ganaron con ellos."""
    programa = programa_de(db)
    ganados, aplicados = [], 0
    for _ in range(cantidad):
        if tarjeta["terminado"]:
            break
        nivel = _nivel_actual(programa, tarjeta)
        tarjeta["sellos"] += 1
        if stand_id:
            tarjeta["standsNivel"].append(stand_id)
        aplicados += 1
        for paso in nivel.get("enElCamino", []):
            if paso["sello"] == tarjeta["sellos"]:
                ganados.append(_ganar(db, tarjeta, paso["recompensa"], nivel, paso["sello"]))
        if tarjeta["sellos"] >= nivel["sellos"]:
            ganados.append(_ganar(db, tarjeta, nivel["recompensa"], nivel, nivel["sellos"]))
            tarjeta["tarjetasCompletadas"] += 1
            indice = min(tarjeta["nivelIndice"], len(programa["niveles"]) - 1)
            if indice + 1 < len(programa["niveles"]):
                tarjeta["nivelIndice"] = indice + 1
            elif programa["alTerminar"] == "reiniciar":
                tarjeta["nivelIndice"] = 0
            elif programa["alTerminar"] == "terminar":
                tarjeta["terminado"] = True
                continue  # se queda lleno: es el recuerdo de la feria
            else:  # repetir_ultimo
                tarjeta["nivelIndice"] = indice
            tarjeta["sellos"] = 0
            tarjeta["standsNivel"] = []
    if aplicados:
        tarjeta["historial"].append({"en": _ahora(), "sellos": aplicados, "motivo": motivo,
                                     "ventaId": venta_id, "standId": stand_id})
    return ganados


def sellos_por_compra(db: dict, tarjeta: dict, total_usd: float, stand_id: str) -> int:
    programa = programa_de(db)
    if not programa["activo"] or tarjeta["terminado"]:
        return 0
    if total_usd + 1e-9 < programa["reglas"].get("compraMinima", 0):
        return 0
    if programa["reglas"]["sellosPor"] == "stand" and stand_id in tarjeta["standsNivel"]:
        return 0  # este stand ya selló este nivel: hay que ir a otro
    return 1


# ── El pasaporte dentro de una venta ─────────────────────────────────────────

def preparar_venta(db: dict, stand_id: str, tarjeta_codigo: str | None, premio_codigo: str | None,
                   desde_sincronizacion: bool) -> tuple[dict | None, dict | None, list[str]]:
    """
    Antes de tocar nada: busca el pasaporte y el premio de la venta.

    Con internet, un código malo detiene la venta (el cajero lo corrige). Por
    sincronización la venta ya se hizo en la calle: un pasaporte malo se ignora
    con alerta, y un premio ya usado se acepta con alerta (el descuento ya se
    dio), igual que el pago móvil repetido.
    """
    alertas: list[str] = []
    tarjeta = None
    if tarjeta_codigo:
        try:
            tarjeta = _tarjeta(db, tarjeta_codigo)
        except ErrorDeNegocio:
            if not desde_sincronizacion:
                raise
            alertas.append("TARJETA_INVALIDA")
    premio = None
    if premio_codigo:
        duena, premio = _premio(db, premio_codigo)
        if premio["canjeadoEn"]:
            if not desde_sincronizacion:
                raise ErrorDeNegocio("Ese premio ya se canjeó.", "RECOMPENSA_USADA", 409)
            alertas.append("RECOMPENSA_REPETIDA")
    return tarjeta, premio, alertas


def descuento_de(premio: dict | None, lineas: list[dict], subtotal: float) -> float:
    """Lo calcula el servidor: el cajero nunca escribe el monto del descuento."""
    if not premio:
        return 0.0
    if premio["tipo"] == "descuento_porcentaje":
        return r2(subtotal * premio["valor"] / 100)
    if premio["tipo"] == "descuento_monto":
        return min(premio["valor"], subtotal)
    if premio["tipo"] == "producto":
        linea = next((l for l in lineas if l["productoId"] == premio["productoId"]), None)
        if not linea:
            raise ErrorDeNegocio(f"Añade al carrito el producto del premio ({premio['titulo']}) para canjearlo.",
                                 "RECOMPENSA_NO_APLICA")
        return linea["precioUsd"]
    return 0.0  # personalizada: se entrega, no rebaja


def cerrar_venta(db: dict, venta: dict, tarjeta: dict | None, premio: dict | None) -> None:
    """Después de guardar la venta: marca el premio como canjeado y pone el sello del stand."""
    if premio and not premio["canjeadoEn"]:
        premio.update({"canjeadoEn": venta["recibidaEn"], "ventaId": venta["id"]})
    venta["sellosGanados"], venta["premiosGanados"] = 0, []
    if tarjeta:
        cantidad = sellos_por_compra(db, tarjeta, venta["totalUsd"], venta["standId"])
        venta["selloVuelta"] = tarjeta["tarjetasCompletadas"]  # para saber al anular si el sello sigue en este nivel
        if cantidad:
            ganados = aplicar_sellos(db, tarjeta, cantidad, "Compra", venta["id"], venta["standId"])
            venta["sellosGanados"] = cantidad
            venta["premiosGanados"] = [p["codigo"] for p in ganados]


def revertir_venta(db: dict, venta: dict) -> None:
    """
    Al anular una venta:
      · El premio que canjeó vuelve a estar disponible (salvo que otra venta sin
        internet también lo haya usado: entonces el canje pasa a esa).
      · Se quita el sello que dio, SOLO si sigue siendo el último de ese stand en
        el nivel actual. Con él se van los premios que ganó y no se han usado
        (si no, anular y volver a comprar repetiría el premio). Si ya usó alguno,
        o el sello completó un nivel, se respeta: el visitante ya lo disfrutó.
    """
    codigo_premio = venta.get("recompensaCodigo")
    if codigo_premio and codigo_premio in db["premios"]:
        _, premio = _premio(db, codigo_premio)
        if premio["ventaId"] == venta["id"]:
            otra = next((v for v in db["ventas"].values() if v["id"] != venta["id"] and not v.get("anulada")
                         and v.get("recompensaCodigo") == codigo_premio), None)
            if otra:
                premio.update({"canjeadoEn": otra["recibidaEn"], "ventaId": otra["id"]})
            else:
                premio.update({"canjeadoEn": None, "ventaId": None})

    tarjeta = db["tarjetas"].get(venta.get("tarjetaCodigo") or "")
    if not tarjeta or tarjeta["terminado"] or not venta.get("sellosGanados"):
        return
    if venta.get("selloVuelta") != tarjeta["tarjetasCompletadas"] or venta["standId"] not in tarjeta["standsNivel"]:
        return  # ese sello fue de un nivel que ya se completó
    ultimo = next((h for h in reversed(tarjeta["historial"])
                   if h.get("standId") == venta["standId"] and h["sellos"] > 0), None)
    if not ultimo or ultimo["ventaId"] != venta["id"]:
        return  # el sello que hay ahora de ese stand lo puso otra venta
    ganados = [p for p in tarjeta["premios"] if p["codigo"] in venta.get("premiosGanados", [])]
    if any(p["canjeadoEn"] for p in ganados):
        return
    for p in ganados:
        tarjeta["premios"].remove(p)
        db["premios"].pop(p["codigo"], None)
    tarjeta["standsNivel"].remove(venta["standId"])
    tarjeta["sellos"] = max(0, tarjeta["sellos"] - 1)
    tarjeta["historial"].append({"en": _ahora(), "sellos": -1, "motivo": "Venta anulada",
                                 "ventaId": venta["id"], "standId": venta["standId"]})


# ── Panel: validar premios, entregarlos y sellar a mano ─────────────────────

def _premio(db: dict, codigo: str) -> tuple[dict, dict]:
    codigo = normalizar_codigo(codigo)
    duena = db["tarjetas"].get(db["premios"].get(codigo, ""))
    if not duena:
        raise ErrorDeNegocio("Ese código de premio no existe.", "RECOMPENSA_INVALIDA", 404)
    return duena, next(p for p in duena["premios"] if p["codigo"] == codigo)


def ver_premio(codigo: str) -> dict:
    with almacen.leer() as db:
        duena, premio = _premio(db, codigo)
        if premio["canjeadoEn"]:
            raise ErrorDeNegocio("Ese premio ya se canjeó.", "RECOMPENSA_USADA", 409)
        return {**premio, "cliente": dict(duena["cliente"]), "tarjetaCodigo": duena["codigo"]}


def entregar_premio(codigo: str) -> dict:
    with almacen.transaccion() as db:
        duena, premio = _premio(db, codigo)
        if premio["tipo"] != "personalizada":
            raise ErrorDeNegocio("Este premio se canjea dentro de una venta, desde la caja.", "RECOMPENSA_NO_APLICA")
        if premio["canjeadoEn"]:
            raise ErrorDeNegocio("Ese premio ya se canjeó.", "RECOMPENSA_USADA", 409)
        premio["canjeadoEn"] = _ahora()
        return {**premio, "cliente": dict(duena["cliente"]), "tarjetaCodigo": duena["codigo"]}


def sellar_a_mano(codigo: str, cantidad: int, motivo: str) -> dict:
    with almacen.transaccion() as db:
        if not programa_de(db)["activo"]:
            raise ErrorDeNegocio("El pasaporte de la feria no está activo.", "FIDELIDAD_INACTIVA", 409)
        tarjeta = _tarjeta(db, codigo)
        ganados = aplicar_sellos(db, tarjeta, cantidad, motivo.strip(), None)
        return {**vista_tarjeta(db, tarjeta), "premiosGanados": [p["codigo"] for p in ganados]}

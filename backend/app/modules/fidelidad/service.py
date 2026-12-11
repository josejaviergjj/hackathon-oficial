"""
Fidelización: una tarjeta de sellos por stand que SUBE DE NIVEL.

═══════════════════════════════════════════════════════════════════════════════
 LAS PIEZAS
═══════════════════════════════════════════════════════════════════════════════
  · PROGRAMA — uno por stand: su diseño, cómo se ganan sellos y sus NIVELES.
    Cada nivel es una tarjeta: "Bronce" pide 5 sellos y da una malta; al
    llenarla el cliente pasa a "Plata", que pide 8 y da una arepa… Puede haber
    premios a mitad de camino ("en el sello 3, 10 % de descuento").
  · TARJETA — la de un cliente en el stand. Un `codigo` corto que escanea la
    caja y una `llave` secreta que va en la URL de su app.
  · PREMIO — lo que el cliente ganó. Guarda una COPIA de la recompensa tal como
    estaba al ganarla: si mañana el stand cambia el premio de Plata, quien ya
    lo ganó conserva el suyo. Se canjea con un código de un solo uso.

Sin puntos y sin varios tipos de tarjeta: solo sellos y niveles.
"""

from __future__ import annotations

import re
import secrets
from datetime import datetime

from app.core.config import ZONA
from app.core.deps import Usuario, exigir_acceso_al_stand
from app.core.errores import ErrorDeNegocio, NoEncontrado
from app.core.ids import nuevo_id
from app.db.almacen import almacen
from app.modules.fidelidad.opciones import estilo as buscar_estilo
from app.modules.stands.service import obtener as obtener_stand

ALFABETO = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"  # sin 0/O, 1/I/L: se dictan sin confusión


def _ahora() -> str:
    return datetime.now(ZONA).isoformat()


def _codigo(largo: int) -> str:
    return "".join(secrets.choice(ALFABETO) for _ in range(largo))


def normalizar_codigo(codigo: str) -> str:
    return re.sub(r"[^0-9A-Z-]", "", (codigo or "").upper())


# ── El programa ──────────────────────────────────────────────────────────────

def _programa_por_defecto(stand: dict) -> dict:
    return {
        "standId": stand["id"], "activo": False, "nombre": f"Club {stand['nombre']}",
        "diseno": {**buscar_estilo("clasica")["diseno"], "titulo": "Tarjeta de cliente frecuente",
                   "mensaje": "Cada compra suma un sello. ¡Llena la tarjeta y sube de nivel!",
                   "condiciones": "Un sello por compra. Premios no canjeables por dinero."},
        "reglas": {"sellosPor": "compra", "montoPorSello": 5, "compraMinima": 0, "maximoPorDia": None},
        "niveles": [
            {"id": "n-bronce", "nombre": "Bronce", "sellos": 5, "color": "#B45309", "enElCamino": [],
             "recompensa": {"tipo": "descuento_porcentaje", "valor": 10, "productoId": None,
                            "titulo": "10 % de descuento", "descripcion": ""}},
            {"id": "n-plata", "nombre": "Plata", "sellos": 8, "color": "#9CA3AF", "enElCamino": [],
             "recompensa": {"tipo": "descuento_porcentaje", "valor": 15, "productoId": None,
                            "titulo": "15 % de descuento", "descripcion": ""}},
            {"id": "n-oro", "nombre": "Oro", "sellos": 10, "color": "#EAB308", "enElCamino": [],
             "recompensa": {"tipo": "descuento_porcentaje", "valor": 25, "productoId": None,
                            "titulo": "25 % de descuento", "descripcion": ""}},
        ],
        "alTerminar": "repetir_ultimo",
    }


def programa_de(db: dict, stand: dict) -> dict:
    return db["programas"].get(stand["id"]) or _programa_por_defecto(stand)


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


def _preparar_recompensa(db: dict, stand_id: str, recompensa: dict) -> dict:
    if recompensa["tipo"] == "producto":
        producto = db["productos"].get(recompensa["productoId"] or "")
        if not producto or producto["standId"] != stand_id:
            raise ErrorDeNegocio("El producto de regalo no es de este stand.", "PRODUCTO_INVALIDO")
    else:
        recompensa["productoId"] = None
    recompensa["titulo"] = _titulo_automatico(db, recompensa)
    return recompensa


def guardar_programa(usuario: Usuario, stand_id: str, cambios: dict) -> dict:
    stand = obtener_stand(stand_id)
    exigir_acceso_al_stand(usuario, stand_id)
    with almacen.transaccion() as db:
        programa = programa_de(db, stand)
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
                nivel["nombre"] = nivel["nombre"].strip() or f"Tarjeta {i + 1}"
                nivel["recompensa"] = _preparar_recompensa(db, stand_id, nivel["recompensa"])
                for paso in nivel["enElCamino"]:
                    paso["recompensa"] = _preparar_recompensa(db, stand_id, paso["recompensa"])
                niveles.append(nivel)
            programa["niveles"] = niveles
        db["programas"][stand_id] = programa
        return dict(programa)


def ver_programa(usuario: Usuario, stand_id: str) -> dict:
    stand = obtener_stand(stand_id)
    exigir_acceso_al_stand(usuario, stand_id)
    hoy = datetime.now(ZONA).date().isoformat()
    with almacen.leer() as db:
        programa = programa_de(db, stand)
        tarjetas = [t for t in db["tarjetas"].values() if t["standId"] == stand_id]
        premios = [p for t in tarjetas for p in t["premios"]]
        resumen = {
            "miembros": len(tarjetas),
            "sellosHoy": sum(h["sellos"] for t in tarjetas for h in t["historial"] if h["en"][:10] == hoy),
            "premiosGanados": len(premios),
            "premiosCanjeados": sum(1 for p in premios if p["canjeadoEn"]),
        }
        return {"programa": dict(programa), "resumen": resumen}

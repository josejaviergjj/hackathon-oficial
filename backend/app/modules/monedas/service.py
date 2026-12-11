"""
Monedas y métodos de pago que el organizador configura.

═══════════════════════════════════════════════════════════════════════════════
 MONEDAS
═══════════════════════════════════════════════════════════════════════════════
Todo se lleva en USD. Cada moneda dice cuántas unidades suyas vale 1 $ (`porUsd`):

    USD   1            (la base, fija)
    BS    tasa BCV     (la del módulo tasa: automática o la que fije el organizador)
    EUR   0,92         (las demás las fija el organizador)
    COP   4000

Un monto pasa a $ dividiendo entre su `porUsd`. Para quien piensa en bolívares
también se devuelve `enBs` (cuántos Bs vale 1 unidad), y al crear o editar una
moneda se puede mandar `enBs` en vez de `porUsd`.

Cada venta congela las tasas de TODAS sus monedas (`venta.tasas`): si mañana
cambia el euro, el reporte de hoy no cambia.

═══════════════════════════════════════════════════════════════════════════════
 MÉTODOS DE PAGO
═══════════════════════════════════════════════════════════════════════════════
Cada método cobra en UNA moneda. `daVuelto` = es efectivo (entra al cajón y
puede dar vuelto); `pideReferencia` = trae número de comprobante (pago móvil,
Zelle…) y se vigila que no se repita. Los hay generales (del organizador, para
todos los stands) y propios de un stand (`standId`).

Vienen de fábrica los de una feria venezolana (efectivo Bs, divisas, pago
móvil, punto de venta, transferencia, Biopago, Zelle, Binance, PayPal, Cashea),
así los datos viejos siguen funcionando sin migrar nada. No se borran: se
desactivan (`activo: false`), porque hay ventas que los nombran.

`aDistancia` = el comprador puede pagarlo desde su teléfono (pago móvil,
transferencia, Zelle, Binance…): esos son los que el catálogo del QR muestra con
los datos de la cuenta, y los que el comprador puede reportar. Un punto de venta
o Biopago necesitan estar frente a la caja.
"""

from __future__ import annotations

import re
import unicodedata

from app.core.deps import Usuario, exigir_acceso_al_stand
from app.core.errores import ErrorDeNegocio, SinPermiso
from app.db.almacen import almacen

BASE = ("USD", "BS")

MONEDAS_DE_FABRICA = {
    "USD": {"codigo": "USD", "nombre": "Dólar", "simbolo": "$", "decimales": 2, "activa": True},
    "BS": {"codigo": "BS", "nombre": "Bolívar", "simbolo": "Bs", "decimales": 2, "activa": True},
    # Para Binance Pay. Su tasa la ajusta el organizador (por defecto 1 USDT = 1 $).
    "USDT": {"codigo": "USDT", "nombre": "Tether (USDT)", "simbolo": "USDT", "decimales": 2, "activa": True,
             "porUsd": 1.0},
}

def _de_fabrica(id_metodo: str, nombre: str, moneda: str, efectivo: bool, referencia: bool, distancia: bool,
                activo: bool = True, ayuda: str | None = None) -> dict:
    return {"id": id_metodo, "nombre": nombre, "moneda": moneda, "daVuelto": efectivo, "pideReferencia": referencia,
            "aDistancia": distancia, "activo": activo, "standId": None, "ayuda": ayuda, "deFabrica": True}


METODOS_DE_FABRICA = {m["id"]: m for m in (
    _de_fabrica("efectivo_bs", "Efectivo Bs", "BS", True, False, False),
    _de_fabrica("divisas", "Divisas ($)", "USD", True, False, False),
    _de_fabrica("pago_movil", "Pago móvil", "BS", False, True, True,
                ayuda="Banco, teléfono y cédula del stand. Referencia: los últimos dígitos del comprobante."),
    _de_fabrica("punto_venta", "Punto de venta", "BS", False, True, False,
                ayuda="Tarjeta de débito en el punto. Referencia: el número de aprobación del ticket."),
    _de_fabrica("transferencia_bs", "Transferencia Bs", "BS", False, True, True,
                ayuda="Transferencia del mismo banco u otro. Referencia del comprobante."),
    _de_fabrica("biopago", "Biopago BDV", "BS", False, True, False, activo=False,
                ayuda="Pago con huella en el lector del Banco de Venezuela."),
    _de_fabrica("zelle", "Zelle", "USD", False, True, True,
                ayuda="Correo y titular de la cuenta Zelle. Referencia: el código de confirmación."),
    _de_fabrica("binance", "Binance Pay", "USDT", False, True, True,
                ayuda="Pay ID o correo de Binance. Referencia: el ID de la orden."),
    _de_fabrica("paypal", "PayPal", "USD", False, True, True, activo=False,
                ayuda="Correo de PayPal. Referencia: el ID de la transacción."),
    _de_fabrica("cashea", "Cashea", "USD", False, True, False, activo=False,
                ayuda="Compra financiada en cuotas desde la app Cashea. Referencia: el número de orden."),
)}


# ─── Lectura (sirven con el candado ya puesto: el candado es reentrante) ─────

def _bs_por_usd(db: dict) -> float:
    return float((db.get("tasa") or {}).get("bsPorUsd") or 0) or 1.0


def todas_las_monedas(db: dict) -> dict[str, dict]:
    """Todas (activas o no) con su tasa de ahora."""
    bs = _bs_por_usd(db)
    monedas = {c: dict(m) for c, m in MONEDAS_DE_FABRICA.items()}
    for codigo, guardada in (db.get("monedas") or {}).items():
        monedas[codigo] = {**monedas.get(codigo, {}), **guardada}
    monedas["USD"]["porUsd"] = 1.0
    for m in monedas.values():
        m.setdefault("porUsd", 1.0)
    monedas["BS"]["porUsd"] = bs
    for m in monedas.values():
        m["enBs"] = round(bs / m["porUsd"], 6)
        m["base"] = m["codigo"] in BASE
    return monedas


def tasas_actuales(db: dict) -> dict[str, float]:
    return {c: m["porUsd"] for c, m in todas_las_monedas(db).items() if m["activa"]}


def todos_los_metodos(db: dict) -> dict[str, dict]:
    metodos = {i: dict(m) for i, m in METODOS_DE_FABRICA.items()}
    for id_metodo, guardado in (db.get("metodos") or {}).items():
        metodos[id_metodo] = {**metodos.get(id_metodo, {}), **guardado}
    for m in metodos.values():  # los creados antes de que existiera el campo
        m.setdefault("aDistancia", m["pideReferencia"])
        m.setdefault("ayuda", None)
        m.setdefault("deFabrica", False)
    return metodos


def metodo(id_metodo: str) -> dict | None:
    with almacen.leer() as db:
        return todos_los_metodos(db).get(id_metodo)


def es_efectivo(id_metodo: str) -> bool:
    m = metodo(id_metodo)
    return bool(m and m["daVuelto"])


def metodos_del_stand(db: dict, stand_id: str | None, *, incluir_inactivos: bool = False) -> list[dict]:
    """Los generales + los de ese stand. Sin stand: solo los generales (o todos, para el organizador)."""
    activas = {c for c, m in todas_las_monedas(db).items() if m["activa"]}
    salida = []
    for m in todos_los_metodos(db).values():
        if m["standId"] not in (None, stand_id):
            continue
        if not incluir_inactivos and (not m["activo"] or m["moneda"] not in activas):
            continue
        salida.append(m)
    return sorted(salida, key=lambda m: (m["standId"] is not None, m["nombre"]))


def configuracion(stand_id: str | None = None) -> dict:
    """Lo que la caja necesita para cobrar. `monedas` sigue siendo la lista de códigos."""
    with almacen.leer() as db:
        monedas = [m for m in todas_las_monedas(db).values() if m["activa"]]
        return {"monedas": [m["codigo"] for m in monedas], "monedasDetalle": monedas,
                "tasas": {m["codigo"]: m["porUsd"] for m in monedas},
                "metodosPago": metodos_del_stand(db, stand_id)}


def listar_monedas(incluir_inactivas: bool = True) -> list[dict]:
    with almacen.leer() as db:
        monedas = list(todas_las_monedas(db).values())
    return [m for m in monedas if incluir_inactivas or m["activa"]]


# ─── Monedas (solo el organizador) ──────────────────────────────────────────

def _tasa_de(datos: dict, db: dict) -> float | None:
    if datos.get("porUsd"):
        return float(datos["porUsd"])
    if datos.get("enBs"):
        return _bs_por_usd(db) / float(datos["enBs"])
    return None


def crear_moneda(datos: dict) -> dict:
    codigo = datos["codigo"].strip().upper()
    if not re.fullmatch(r"[A-Z0-9]{2,6}", codigo):
        raise ErrorDeNegocio("El código de la moneda va en 2 a 6 letras o números (EUR, COP, USDT).", "MONEDA_INVALIDA")
    with almacen.transaccion() as db:
        if codigo in todas_las_monedas(db):
            raise ErrorDeNegocio(f"Ya existe la moneda {codigo}.", "MONEDA_REPETIDA", 409)
        tasa = _tasa_de(datos, db)
        if not tasa:
            raise ErrorDeNegocio("Indica cuánto vale: porUsd (unidades por 1 $) o enBs.", "MONEDA_INVALIDA")
        db.setdefault("monedas", {})[codigo] = {
            "codigo": codigo, "nombre": datos["nombre"].strip(), "simbolo": datos["simbolo"].strip(),
            "decimales": datos.get("decimales", 2), "activa": datos.get("activa", True), "porUsd": round(tasa, 6)}
        return todas_las_monedas(db)[codigo]


def editar_moneda(codigo: str, datos: dict) -> dict:
    codigo = codigo.upper()
    with almacen.transaccion() as db:
        monedas = todas_las_monedas(db)
        if codigo not in monedas:
            raise ErrorDeNegocio("Esa moneda no existe.", "NO_ENCONTRADO", 404)
        cambios = {k: v.strip() if isinstance(v, str) else v
                   for k, v in datos.items() if k in ("nombre", "simbolo", "decimales", "activa") and v is not None}
        tasa = _tasa_de(datos, db)
        if codigo in BASE:
            if tasa or cambios.get("activa") is False:
                raise ErrorDeNegocio("El dólar y el bolívar son la base: no se desactivan y la tasa del "
                                     "bolívar se cambia en /tasa.", "MONEDA_BASE", 409)
        elif tasa:
            cambios["porUsd"] = round(tasa, 6)
        guardada = db.setdefault("monedas", {}).setdefault(codigo, {"codigo": codigo})
        guardada.update(cambios)
        return todas_las_monedas(db)[codigo]


# ─── Métodos de pago ────────────────────────────────────────────────────────

def _puede_tocar(usuario: Usuario, stand_id: str | None) -> None:
    if stand_id is None:
        if usuario["rol"] != "organizador":
            raise SinPermiso("Los métodos generales los crea el organizador. Crea uno para tu stand.")
    else:
        exigir_acceso_al_stand(usuario, stand_id)


def crear_metodo(usuario: Usuario, datos: dict) -> dict:
    stand_id = datos.get("standId")
    if usuario["rol"] != "organizador" and stand_id is None:
        stand_id = usuario.get("standId")  # el emprendedor crea para su stand
    _puede_tocar(usuario, stand_id)
    sin_tildes = unicodedata.normalize("NFKD", datos["nombre"]).encode("ascii", "ignore").decode()
    base = re.sub(r"[^a-z0-9]+", "_", sin_tildes.lower()).strip("_")[:24] or "metodo"
    with almacen.transaccion() as db:
        if stand_id and stand_id not in db["stands"]:
            raise ErrorDeNegocio("Ese stand no existe.", "NO_ENCONTRADO", 404)
        moneda = datos["moneda"].strip().upper()
        if moneda not in todas_las_monedas(db):
            raise ErrorDeNegocio(f"La moneda {moneda} no existe: créala primero.", "MONEDA_INVALIDA")
        existentes = todos_los_metodos(db)
        id_metodo, n = base, 2
        while id_metodo in existentes:
            id_metodo, n = f"{base}_{n}", n + 1
        referencia = bool(datos.get("pideReferencia"))
        nuevo = {"id": id_metodo, "nombre": datos["nombre"].strip(), "moneda": moneda,
                 "daVuelto": bool(datos.get("daVuelto")), "pideReferencia": referencia,
                 "aDistancia": referencia if datos.get("aDistancia") is None else bool(datos["aDistancia"]),
                 "activo": datos.get("activo", True), "standId": stand_id,
                 "ayuda": (datos.get("ayuda") or "").strip() or None, "deFabrica": False}
        db.setdefault("metodos", {})[id_metodo] = nuevo
        cobro = {k: v for k, v in (datos.get("datosCobro") or {}).items() if v}
        if cobro or datos.get("cuentaId"):
            _a_su_cuenta(db, usuario, nuevo, stand_id or datos.get("cuentaStandId"), datos.get("cuentaId"), cobro)
        return {**nuevo, "cuentaId": _cuenta_del_metodo(db, id_metodo, stand_id or datos.get("cuentaStandId"))}


def _cuenta_del_metodo(db: dict, id_metodo: str, stand_id: str | None) -> str | None:
    return next((c["id"] for c in db["cuentas"].values()
                 if c["standId"] == stand_id and id_metodo in c["metodos"]), None) if stand_id else None


def _a_su_cuenta(db: dict, usuario: Usuario, metodo: dict, stand_id: str | None, cuenta_id: str | None,
                 cobro: dict) -> None:
    """Crear el método y dejarlo listo para cobrar: en una cuenta del stand con sus datos de cobro."""
    from app.modules.cuentas import service as cuentas  # aquí para no importar en círculo
    if not stand_id:
        raise ErrorDeNegocio("Para guardar datos de cobro, indica el stand (cuentaStandId).", "METODO_INVALIDO")
    exigir_acceso_al_stand(usuario, stand_id)
    cuentas.asegurar_iniciales(db, stand_id)
    cuenta = db["cuentas"].get(cuenta_id or "")
    if cuenta_id and (not cuenta or cuenta["standId"] != stand_id):
        raise ErrorDeNegocio("Esa cuenta no es de este stand.", "NO_ENCONTRADO", 404)
    if not cuenta:
        nombre = metodo["nombre"]
        if any(c["nombre"].lower() == nombre.lower() for c in db["cuentas"].values() if c["standId"] == stand_id):
            nombre = f"{nombre} ({metodo['moneda']})"
        cuenta = cuentas._nueva(stand_id, nombre, metodo["moneda"], 0.0, metodo["daVuelto"], [], {})
        db["cuentas"][cuenta["id"]] = cuenta
    if cobro:
        cuenta["datosCobro"] = {k: (cobro.get(k) or "").strip() or None for k in cuentas.DATOS_DE_COBRO}
    cuentas._asignar_metodos(db, cuenta, [*cuenta["metodos"], metodo["id"]])


def editar_metodo(usuario: Usuario, id_metodo: str, datos: dict) -> dict:
    with almacen.transaccion() as db:
        actual = todos_los_metodos(db).get(id_metodo)
        if not actual:
            raise ErrorDeNegocio("Ese método de pago no existe.", "NO_ENCONTRADO", 404)
        _puede_tocar(usuario, actual["standId"])
        cambios = {k: v for k, v in datos.items()
                   if k in ("nombre", "daVuelto", "pideReferencia", "aDistancia", "activo", "ayuda") and v is not None}
        if datos.get("moneda"):
            # Cambiar la moneda de un método ya usado desordenaría los reportes: mejor crear otro.
            raise ErrorDeNegocio("La moneda de un método no se cambia: crea otro método y desactiva este.",
                                 "METODO_INVALIDO", 409)
        if isinstance(cambios.get("nombre"), str):
            cambios["nombre"] = cambios["nombre"].strip()
        guardado = db.setdefault("metodos", {}).setdefault(id_metodo, {})
        guardado.update(cambios)
        return todos_los_metodos(db)[id_metodo]

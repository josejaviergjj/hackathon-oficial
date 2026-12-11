"""
Cuentas: DÓNDE está el dinero del stand, no solo cómo llegó.

═══════════════════════════════════════════════════════════════════════════════
 MÉTODO ≠ CUENTA
═══════════════════════════════════════════════════════════════════════════════
  · Método de pago = CÓMO paga el cliente (pago móvil, divisas, Zelle).
  · Cuenta         = DÓNDE cae (Banesco, "Caja $", Zelle de Carmen).

Una cuenta agrupa varios métodos; un método cae en UNA cuenta de cada stand.
Así se contesta "¿cuánto tengo en Banesco?" aunque por Banesco entren pago
móvil y punto de venta.

Una moneda por cuenta: si mezclara Bs y $, "Banesco: 2.700" no diría nada.

═══════════════════════════════════════════════════════════════════════════════
 EL SALDO SE CALCULA, NO SE GUARDA
═══════════════════════════════════════════════════════════════════════════════
    saldo = saldo inicial
          + cobros de las ventas por sus métodos
          − vuelto entregado            (solo la cuenta de efectivo de esa moneda)
          ± movimientos                 (ingresos, retiros, transferencias)

Nada se guarda dos veces: anular una venta la saca sola del saldo, y una venta
que llega por sincronización entra sola. El libro de una cuenta (`libro`) es
la misma suma, línea por línea, con el saldo corrido.

Una transferencia entre cuentas de distinta moneda guarda la tasa usada (por
defecto la del día): sale 100 $ de "Caja $" y entran 93.932 Bs en "Banesco".
Los movimientos no se borran: se anulan (con su pareja, si es transferencia).

Lo cobrado por un método que no está en ninguna cuenta sale en `sinCuenta`,
para que el total general siempre cuadre con lo vendido.
"""

from __future__ import annotations

from datetime import datetime

from app.core.config import ZONA
from app.core.deps import Usuario, exigir_acceso_al_stand
from app.core.dinero import r2
from app.core.errores import ErrorDeNegocio
from app.core.ids import nuevo_id
from app.db.almacen import almacen
from app.modules.monedas.service import metodos_del_stand, todas_las_monedas, todos_los_metodos
from app.modules.recibos.service import numero_corto

DATOS_DE_COBRO = ("banco", "telefono", "documento", "titular", "correo", "numeroCuenta")

INICIALES = (  # las que nacen con cada stand: lo de siempre funciona sin configurar nada
    ("Caja $", "USD", True, ["divisas"]),
    ("Caja Bs", "BS", True, ["efectivo_bs"]),
    ("Banco Bs", "BS", False, ["pago_movil", "transferencia_bs", "punto_venta", "biopago"]),
    ("Cuenta en $", "USD", False, ["zelle", "paypal", "cashea"]),
    ("Binance", "USDT", False, ["binance"]),
)


def _ahora() -> str:
    return datetime.now(ZONA).isoformat()


def _fecha(texto: str) -> datetime:
    return datetime.fromisoformat(texto.replace("Z", "+00:00"))


# ─── Lectura ────────────────────────────────────────────────────────────────

def _del_stand(db: dict, stand_id: str) -> list[dict]:
    return sorted((c for c in db["cuentas"].values() if c["standId"] == stand_id), key=lambda c: (c["creadaEn"], c.get("orden", 99)))


def asegurar_iniciales(db: dict, stand_id: str) -> None:
    """Un stand sin cuentas recibe las tres de siempre (dentro de una transacción)."""
    if any(c["standId"] == stand_id for c in db["cuentas"].values()):
        return
    ahora = _ahora()
    for i, (nombre, moneda, efectivo, metodos) in enumerate(INICIALES):
        # id fijo por stand: así la semilla y el respaldo reconocen las mismas cuentas
        cuenta = {**_nueva(stand_id, nombre, moneda, 0.0, efectivo, metodos, {}), "creadaEn": ahora, "orden": i,
                  "id": f"cta-{stand_id}-{i}"}
        db["cuentas"][cuenta["id"]] = cuenta


def _nueva(stand_id: str, nombre: str, moneda: str, saldo_inicial: float, efectivo: bool,
           metodos: list[str], datos_cobro: dict) -> dict:
    return {"id": nuevo_id("cta"), "standId": stand_id, "nombre": nombre.strip(), "moneda": moneda,
            "saldoInicial": r2(saldo_inicial), "esEfectivo": efectivo, "metodos": list(metodos),
            "datosCobro": {k: (datos_cobro.get(k) or "").strip() or None for k in DATOS_DE_COBRO},
            "activa": True, "creadaEn": _ahora()}


def _cuenta_del_vuelto(cuentas: list[dict], moneda: str) -> dict | None:
    return next((c for c in cuentas if c["esEfectivo"] and c["moneda"] == moneda and c["activa"]), None) or \
        next((c for c in cuentas if c["esEfectivo"] and c["moneda"] == moneda), None)


def _lineas(db: dict, stand_id: str) -> tuple[dict[str, list[dict]], dict[tuple[str, str], float]]:
    """Todas las líneas del libro de cada cuenta del stand, y lo que no cae en ninguna."""
    cuentas = _del_stand(db, stand_id)
    metodos = todos_los_metodos(db)
    por_metodo = {m: c for c in cuentas for m in c["metodos"]}
    libro: dict[str, list[dict]] = {c["id"]: [] for c in cuentas}
    sin_cuenta: dict[tuple[str, str], float] = {}

    for c in cuentas:
        if c["saldoInicial"]:
            libro[c["id"]].append({"tipo": "inicial", "fecha": c["creadaEn"], "concepto": "Saldo inicial",
                                   "monto": c["saldoInicial"]})
    for venta in db["ventas"].values():
        if venta["standId"] != stand_id or venta.get("anulada"):
            continue
        numero = numero_corto(venta["id"])
        for pago in venta["pagos"]:
            cuenta = por_metodo.get(pago["metodo"])
            if not cuenta or cuenta["moneda"] != pago["moneda"]:
                clave = (pago["metodo"], pago["moneda"])
                sin_cuenta[clave] = sin_cuenta.get(clave, 0.0) + pago["monto"]
                continue
            nombre = (metodos.get(pago["metodo"]) or {}).get("nombre", pago["metodo"])
            libro[cuenta["id"]].append({
                "tipo": "cobro", "fecha": venta["hechaEn"], "concepto": f"Venta #{numero} · {nombre}",
                "monto": pago["monto"], "ventaId": venta["id"], "referencia": pago.get("referencia")})
        for parte in venta["vuelto"]:
            cuenta = _cuenta_del_vuelto(cuentas, parte["moneda"])
            if not cuenta:
                clave = ("vuelto", parte["moneda"])
                sin_cuenta[clave] = sin_cuenta.get(clave, 0.0) - parte["monto"]
                continue
            libro[cuenta["id"]].append({"tipo": "vuelto", "fecha": venta["hechaEn"],
                                        "concepto": f"Vuelto de la venta #{numero}", "monto": -parte["monto"],
                                        "ventaId": venta["id"]})
    for mov in db["movimientos"].values():
        if mov["standId"] == stand_id and mov["cuentaId"] in libro:
            libro[mov["cuentaId"]].append({
                "tipo": mov["tipo"], "fecha": mov["en"], "concepto": mov["concepto"],
                "monto": 0.0 if mov.get("anulado") else mov["monto"], "movimientoId": mov["id"],
                "anulado": mov.get("anulado"), "montoOriginal": mov["monto"]})
    for lineas in libro.values():
        lineas.sort(key=lambda l: _fecha(l["fecha"]))
    return libro, sin_cuenta


def _saldos(db: dict, stand_id: str) -> dict[str, float]:
    libro, _ = _lineas(db, stand_id)
    return {cid: r2(sum(l["monto"] for l in lineas)) for cid, lineas in libro.items()}


def _vista(db: dict, stand_id: str) -> dict:
    tasas = {c: m["porUsd"] for c, m in todas_las_monedas(db).items()}
    metodos = todos_los_metodos(db)
    libro, sin_cuenta = _lineas(db, stand_id)
    cuentas = []
    for c in _del_stand(db, stand_id):
        lineas = libro[c["id"]]
        saldo = r2(sum(l["monto"] for l in lineas))
        cuentas.append({
            **c, "saldo": saldo, "saldoUsd": r2(saldo / tasas.get(c["moneda"], 1)),
            "entradas": r2(sum(l["monto"] for l in lineas if l["monto"] > 0 and l["tipo"] != "inicial")),
            "salidas": r2(-sum(l["monto"] for l in lineas if l["monto"] < 0)),
            "nombresMetodos": [(metodos.get(m) or {}).get("nombre", m) for m in c["metodos"]],
        })
    sueltos = [{"metodo": m, "nombre": "Vuelto" if m == "vuelto" else (metodos.get(m) or {}).get("nombre", m),
                "moneda": mon, "monto": r2(x), "montoUsd": r2(x / tasas.get(mon, 1))}
               for (m, mon), x in sorted(sin_cuenta.items()) if abs(x) >= 0.005]
    total = sum(c["saldoUsd"] for c in cuentas if c["activa"] or c["saldo"]) + sum(s["montoUsd"] for s in sueltos)
    return {"standId": stand_id, "cuentas": cuentas, "sinCuenta": sueltos, "totalUsd": r2(total),
            "tasas": tasas}


def listar(usuario: Usuario, stand_id: str) -> dict:
    exigir_acceso_al_stand(usuario, stand_id)
    with almacen.transaccion() as db:
        if stand_id not in db["stands"]:
            raise ErrorDeNegocio("Ese stand no existe.", "NO_ENCONTRADO", 404)
        asegurar_iniciales(db, stand_id)
        return _vista(db, stand_id)


def resumen_general() -> dict:
    """Para el organizador: cuánto hay en cuentas en cada stand, en $."""
    with almacen.transaccion() as db:
        stands = sorted(db["stands"].values(), key=lambda s: s["nombre"])
        filas = []
        for s in stands:
            asegurar_iniciales(db, s["id"])
            v = _vista(db, s["id"])
            filas.append({"standId": s["id"], "nombre": s["nombre"], "totalUsd": v["totalUsd"],
                          "cuentas": [{"id": c["id"], "nombre": c["nombre"], "moneda": c["moneda"],
                                       "saldo": c["saldo"], "saldoUsd": c["saldoUsd"]} for c in v["cuentas"]]})
        return {"stands": filas, "totalUsd": r2(sum(f["totalUsd"] for f in filas))}


def libro(usuario: Usuario, cuenta_id: str) -> dict:
    with almacen.leer() as db:
        cuenta = _buscar(db, usuario, cuenta_id)
        lineas, _ = _lineas(db, cuenta["standId"])
    saldo, salida = 0.0, []
    for l in lineas[cuenta_id]:
        saldo = r2(saldo + l["monto"])
        salida.append({**l, "saldo": saldo})
    return {"cuenta": cuenta, "lineas": list(reversed(salida)), "saldo": saldo}


# ─── Cambios ────────────────────────────────────────────────────────────────

def _buscar(db: dict, usuario: Usuario, cuenta_id: str) -> dict:
    cuenta = db["cuentas"].get(cuenta_id)
    if not cuenta:
        raise ErrorDeNegocio("Esa cuenta no existe.", "NO_ENCONTRADO", 404)
    exigir_acceso_al_stand(usuario, cuenta["standId"])
    return cuenta


def _asignar_metodos(db: dict, cuenta: dict, ids: list[str]) -> None:
    """Pone los métodos en esta cuenta y los saca de las demás del stand (un método, una cuenta)."""
    usables = {m["id"]: m for m in metodos_del_stand(db, cuenta["standId"], incluir_inactivos=True)}
    for id_metodo in ids:
        metodo = usables.get(id_metodo)
        if not metodo:
            raise ErrorDeNegocio(f"El método {id_metodo} no existe en este stand.", "METODO_INVALIDO")
        if metodo["moneda"] != cuenta["moneda"]:
            raise ErrorDeNegocio(f"{metodo['nombre']} cobra en {metodo['moneda']} y la cuenta es en "
                                 f"{cuenta['moneda']}: una moneda por cuenta.", "MONEDA_DISTINTA")
    for otra in _del_stand(db, cuenta["standId"]):
        if otra["id"] != cuenta["id"]:
            otra["metodos"] = [m for m in otra["metodos"] if m not in ids]
    cuenta["metodos"] = list(dict.fromkeys(ids))


def crear(usuario: Usuario, stand_id: str, datos: dict) -> dict:
    exigir_acceso_al_stand(usuario, stand_id)
    with almacen.transaccion() as db:
        if stand_id not in db["stands"]:
            raise ErrorDeNegocio("Ese stand no existe.", "NO_ENCONTRADO", 404)
        asegurar_iniciales(db, stand_id)
        moneda = datos["moneda"].strip().upper()
        if moneda not in todas_las_monedas(db):
            raise ErrorDeNegocio(f"La moneda {moneda} no existe.", "MONEDA_INVALIDA")
        if any(c["nombre"].lower() == datos["nombre"].strip().lower() for c in _del_stand(db, stand_id)):
            raise ErrorDeNegocio("Ya hay una cuenta con ese nombre.", "CUENTA_REPETIDA", 409)
        cuenta = _nueva(stand_id, datos["nombre"], moneda, datos.get("saldoInicial") or 0,
                        bool(datos.get("esEfectivo")), [], datos.get("datosCobro") or {})
        db["cuentas"][cuenta["id"]] = cuenta
        _asignar_metodos(db, cuenta, datos.get("metodos") or [])
        return next(c for c in _vista(db, stand_id)["cuentas"] if c["id"] == cuenta["id"])


def editar(usuario: Usuario, cuenta_id: str, datos: dict) -> dict:
    with almacen.transaccion() as db:
        cuenta = _buscar(db, usuario, cuenta_id)
        if datos.get("moneda") and datos["moneda"].upper() != cuenta["moneda"]:
            raise ErrorDeNegocio("La moneda de una cuenta no se cambia: crea otra cuenta.", "MONEDA_DISTINTA", 409)
        if datos.get("nombre"):
            cuenta["nombre"] = datos["nombre"].strip()
        for campo in ("saldoInicial",):
            if datos.get(campo) is not None:
                cuenta[campo] = r2(datos[campo])
        for campo in ("esEfectivo", "activa"):
            if datos.get(campo) is not None:
                cuenta[campo] = bool(datos[campo])
        if datos.get("datosCobro") is not None:
            cuenta["datosCobro"] = {k: (datos["datosCobro"].get(k) or "").strip() or None
                                    for k in DATOS_DE_COBRO}
        if datos.get("metodos") is not None:
            _asignar_metodos(db, cuenta, datos["metodos"])
        return next(c for c in _vista(db, cuenta["standId"])["cuentas"] if c["id"] == cuenta_id)


def _movimiento(usuario: Usuario, cuenta: dict, tipo: str, monto: float, concepto: str, **extra) -> dict:
    return {"id": nuevo_id("mov"), "standId": cuenta["standId"], "cuentaId": cuenta["id"], "tipo": tipo,
            "monto": r2(monto), "moneda": cuenta["moneda"], "concepto": concepto.strip(), "en": _ahora(),
            "por": usuario["id"], "anulado": None, **extra}


def _exigir_saldo(db: dict, cuenta: dict, sale: float) -> None:
    saldo = _saldos(db, cuenta["standId"])[cuenta["id"]]
    if sale > saldo + 0.005:
        raise ErrorDeNegocio(f"En {cuenta['nombre']} hay {saldo:.2f} {cuenta['moneda']}: no alcanza para "
                             f"sacar {sale:.2f}.", "SALDO_INSUFICIENTE", 409)


def mover(usuario: Usuario, cuenta_id: str, tipo: str, monto: float, concepto: str) -> dict:
    """Ingreso (entra dinero que no es venta) o retiro (gasto, el dueño se lleva algo)."""
    with almacen.transaccion() as db:
        cuenta = _buscar(db, usuario, cuenta_id)
        if tipo == "retiro":
            _exigir_saldo(db, cuenta, monto)
        mov = _movimiento(usuario, cuenta, tipo, monto if tipo == "ingreso" else -monto, concepto)
        db["movimientos"][mov["id"]] = mov
        return dict(mov)


def transferir(usuario: Usuario, datos: dict) -> dict:
    with almacen.transaccion() as db:
        desde = _buscar(db, usuario, datos["desde"])
        hacia = _buscar(db, usuario, datos["hacia"])
        if desde["id"] == hacia["id"]:
            raise ErrorDeNegocio("Elige dos cuentas distintas.", "TRANSFERENCIA_INVALIDA")
        if desde["standId"] != hacia["standId"]:
            raise ErrorDeNegocio("Las dos cuentas tienen que ser del mismo stand.", "TRANSFERENCIA_INVALIDA")
        monto = datos["monto"]
        _exigir_saldo(db, desde, monto)
        tasas = {c: m["porUsd"] for c, m in todas_las_monedas(db).items()}
        if desde["moneda"] == hacia["moneda"]:
            llega, tasa = monto, 1.0
        elif datos.get("montoDestino"):
            llega = datos["montoDestino"]
            tasa = llega / monto
        else:
            tasa = tasas[hacia["moneda"]] / tasas[desde["moneda"]]  # unidades de destino por 1 de origen
            llega = monto * tasa
        grupo = nuevo_id("trf")
        concepto = (datos.get("concepto") or "").strip()
        sale = _movimiento(usuario, desde, "transferencia", -monto,
                           concepto or f"A {hacia['nombre']}", grupo=grupo, tasa=round(tasa, 6))
        entra = _movimiento(usuario, hacia, "transferencia", llega,
                            concepto or f"Desde {desde['nombre']}", grupo=grupo, tasa=round(tasa, 6))
        db["movimientos"][sale["id"]] = sale
        db["movimientos"][entra["id"]] = entra
        return {"grupo": grupo, "sale": dict(sale), "entra": dict(entra)}


def anular(usuario: Usuario, movimiento_id: str, motivo: str) -> list[dict]:
    """Anula el movimiento (y su pareja si es una transferencia). Anular dos veces no hace nada."""
    with almacen.transaccion() as db:
        mov = db["movimientos"].get(movimiento_id)
        if not mov:
            raise ErrorDeNegocio("Ese movimiento no existe.", "NO_ENCONTRADO", 404)
        exigir_acceso_al_stand(usuario, mov["standId"])
        grupo = [m for m in db["movimientos"].values() if mov.get("grupo") and m.get("grupo") == mov["grupo"]] or [mov]
        if not mov.get("anulado"):
            # Anular un ingreso o lo que entró por transferencia saca dinero: que no deje la cuenta en negativo.
            for m in grupo:
                if m["monto"] > 0:
                    _exigir_saldo(db, db["cuentas"][m["cuentaId"]], m["monto"])
            marca = {"en": _ahora(), "por": usuario["id"], "motivo": motivo.strip()}
            for m in grupo:
                m["anulado"] = dict(marca)
        return [dict(m) for m in grupo]


# ─── Para el catálogo público (pago móvil reportado por el comprador) ────────

def datos_de_pago(db: dict, stand_id: str) -> list[dict]:
    """Cómo pagarle al stand desde el teléfono: métodos a distancia de cuentas con datos para cobrar."""
    metodos = todos_los_metodos(db)
    salida = []
    for c in _del_stand(db, stand_id):
        datos = {k: v for k, v in c["datosCobro"].items() if v}
        if not c["activa"] or c["esEfectivo"] or not datos:
            continue
        for id_metodo in c["metodos"]:
            m = metodos.get(id_metodo)
            if m and m["activo"] and m["pideReferencia"] and m["aDistancia"]:
                salida.append({"metodo": m["id"], "nombre": m["nombre"], "moneda": m["moneda"],
                               "ayuda": m.get("ayuda"), "cuenta": c["nombre"], **datos})
    return salida

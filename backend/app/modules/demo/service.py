"""
Datos de demo: "una mañana de feria" con un botón.

Para que en la presentación los reportes, la caja, el pasaporte y el panel de
sincronización no salgan vacíos (y para recuperarse en un minuto si Render
reinició los datos). Pasa TODO por los servicios de verdad (ventas, caja,
sincronización, pasaporte), así que los números cuadran igual que en una
venta real. No vende la "Última torta de chocolate": se guarda para la
prueba del último producto en vivo.
"""

from __future__ import annotations

import uuid
from datetime import datetime

from app.core.config import ZONA
from app.db.almacen import almacen, _vacio
from app.db.semilla import sembrar
from app.modules.caja import service as caja
from app.modules.monedas import service as monedas
from app.modules.pasaporte import service as pasaporte
from app.modules.sincronizacion import service as sincronizacion
from app.modules.ventas import service as ventas


def _hoy(hora: str) -> str:
    return f"{datetime.now(ZONA).date().isoformat()}T{hora}:00-04:00"


def _mas(hora: str, minutos: int) -> str:
    h, m = map(int, hora.split(":"))
    total = h * 60 + m + minutos
    return "%02d:%02d" % (total // 60, total % 60)


def _usuario(uid: str) -> dict:
    with almacen.leer() as db:
        return dict(db["usuarios"][uid])


def _venta(stand: str, items: list[tuple[str, int]], pagos: list[dict], hora: str, *,
           vuelto: list[dict] | None = None, tarjeta: str | None = None, tasa: float) -> dict:
    return {"id": str(uuid.uuid4()), "standId": stand, "tasa": tasa, "hechaEn": _hoy(hora),
            "items": [{"productoId": p, "cantidad": c} for p, c in items],
            "pagos": pagos, "vuelto": vuelto or [], "tarjetaCodigo": tarjeta, "listaId": None,
            "recompensaCodigo": None, "pedidoId": None}


def cargar(reiniciar: bool = True) -> dict:
    ahora = datetime.now(ZONA)
    if ahora.hour < 10:
        horas = ["%02d:%02d" % (max(0, ahora.hour - 1), m) for m in (5, 12, 20, 28, 35, 41, 47, 53)]
    else:
        horas = ["09:05", "09:20", "09:40", "10:05", "10:30", "10:55", "11:20", "11:45"]

    if reiniciar:
        with almacen.transaccion() as db:
            db.clear()
            db.update(_vacio())
        sembrar(almacen)

    with almacen.leer() as db:
        tasa = db["tasa"]["bsPorUsd"]
    admin, carmen, luis = _usuario("u-admin"), _usuario("u-arepas"), _usuario("u-cafe")

    # Monedas de la feria de frontera: euros y pesos colombianos, en efectivo.
    for codigo, nombre, simbolo, por_usd in (("EUR", "Euro", "€", 0.92), ("COP", "Peso colombiano", "COL$", 4000)):
        if codigo not in {m["codigo"] for m in monedas.listar_monedas()}:
            try:
                monedas.crear_moneda({"codigo": codigo, "nombre": nombre, "simbolo": simbolo, "porUsd": por_usd})
            except Exception:  # ya existía (demo sin reiniciar)
                pass
    with almacen.leer() as db:
        hay = monedas.todos_los_metodos(db)
    for id_metodo, nombre, moneda in (("euros", "Euros", "EUR"), ("pesos", "Pesos", "COP")):
        if id_metodo not in hay:
            monedas.crear_metodo(admin, {"nombre": nombre, "moneda": moneda, "daVuelto": True})
    with almacen.leer() as db:
        tasas = monedas.tasas_actuales(db)

    # Las dos cajas abrieron temprano con su fondo.
    abiertas = []
    for usuario, stand, fondo in ((carmen, "st-arepas", {"USD": 10, "BS": 2000, "COP": 20000}), (luis, "st-cafe", {"USD": 5, "BS": 1000})):
        try:
            abiertas.append(caja.abrir(usuario, stand, fondo)["id"])
        except Exception:  # ya tenía una caja abierta (demo sin reiniciar): se usa esa
            pass
    apertura = _hoy(_mas(horas[0], -15) if horas[0] >= "00:15" else "00:00")
    with almacen.transaccion() as db:
        for caja_id in abiertas:
            db["cajas"][caja_id]["abiertaEn"] = apertura

    # Visitantes con pasaporte.
    ana, _ = pasaporte.unirse("Ana Pérez", "04141234567")
    pedro, _ = pasaporte.unirse("Pedro Gómez", "04245550101")
    pasaporte.unirse("María López", "04165557788")

    usd = lambda m: {"metodo": "divisas", "moneda": "USD", "monto": m}
    bs = lambda m: {"metodo": "efectivo_bs", "moneda": "BS", "monto": round(m, 2)}
    pm = lambda m, ref: {"metodo": "pago_movil", "moneda": "BS", "monto": round(m, 2), "referencia": ref}

    con_internet = [
        (carmen, _venta("st-arepas", [("p-reina", 1), ("p-pabellon", 1)], [usd(10)], horas[0], tasa=tasa,
                        vuelto=[{"moneda": "USD", "monto": 2}, {"moneda": "BS", "monto": round(0.5 * tasa, 2)}],
                        tarjeta=ana["codigo"])),
        (luis, _venta("st-cafe", [("p-guayoyo", 2), ("p-golfeado", 1)], [bs(4 * tasa)], horas[1], tasa=tasa,
                      tarjeta=ana["codigo"])),
        (carmen, _venta("st-arepas", [("p-tequenos", 2)], [pm(5 * tasa, "48213377")], horas[2], tasa=tasa)),
        # Una turista paga 1 tequeño con un billete de 5 €: vuelto 2 $ y el resto en pesos.
        (carmen, {**_venta("st-arepas", [("p-tequenos", 1)], [{"metodo": "euros", "moneda": "EUR", "monto": 5}],
                           _mas(horas[2], 6), tasa=tasa,
                           vuelto=[{"moneda": "USD", "monto": 2},
                                   {"moneda": "COP", "monto": round((5 / tasas["EUR"] - 2.5 - 2) * tasas["COP"], 2)}]),
                  "tasas": tasas}),
        (luis, _venta("st-cafe", [("p-marron", 2)], [usd(1), bs(2 * tasa)], horas[3], tasa=tasa,
                      tarjeta=pedro["codigo"])),
        (carmen, _venta("st-arepas", [("p-malta", 3), ("p-reina", 2)], [usd(5), pm(5 * tasa, "48219901")], horas[4],
                        tasa=tasa, tarjeta=pedro["codigo"])),
    ]
    creadas = []
    for usuario, datos in con_internet:
        venta, _ = ventas.registrar(usuario, datos)
        creadas.append(venta)

    # Una venta que se anuló por error del cajero (el stock vuelve).
    anulada = ventas.registrar(carmen, _venta("st-arepas", [("p-pabellon", 1)], [usd(4)], horas[5], tasa=tasa))[0]
    ventas.anular(carmen, anulada["id"], "Se marcó dos veces")

    # Un rato sin internet en el café: la tablet vendió y subió al volver.
    # Una de esas ventas reusó el comprobante de pago móvil 48213377 (alerta)
    # y otra pidió 2 tortas cuando solo quedaba 1 (rechazada por SIN_STOCK).
    dispositivo = str(uuid.uuid4())
    from app.modules.dispositivos import service as dispositivos
    dispositivos.latido(luis, {"dispositivoId": dispositivo, "standId": "st-cafe", "nombre": "Tablet del café",
                               "pendientes": 3, "ultimaSincronizacion": None, "simulandoSinInternet": False})
    lote = [
        _venta("st-cafe", [("p-guayoyo", 1)], [usd(1)], horas[6], tasa=tasa),
        _venta("st-cafe", [("p-golfeado", 2)], [usd(4)], _mas(horas[6], 4), tasa=tasa),
        _venta("st-cafe", [("p-marron", 1)], [pm(1.5 * tasa, "48213377")], horas[7], tasa=tasa),
        # Vendió 2 tortas sin saber que solo quedaba 1: rechazada, el stock no queda negativo.
        _venta("st-cafe", [("p-torta", 2)], [usd(6)], _mas(horas[7], 2), tasa=tasa),
    ]
    resultado = sincronizacion.sincronizar(luis, lote, dispositivo)

    # Cuentas: el efectivo arranca con el fondo de la caja; el pago móvil cae en Banesco con sus datos.
    from app.modules.cuentas import service as cuentas
    from app.modules.pedidos import service as pedidos
    fondos = {"st-arepas": {"USD": 10, "BS": 2000, "COP": 20000}, "st-cafe": {"USD": 5, "BS": 1000}}
    pago_movil = {"st-arepas": ("Banesco", "Banesco (0134)", "04141234567", "V-12345678", "Carmen Rivas"),
                  "st-cafe": ("Mercantil", "Mercantil (0105)", "04245550199", "V-9876543", "Luis Méndez")}
    for usuario, stand in ((carmen, "st-arepas"), (luis, "st-cafe")):
        for cuenta in cuentas.listar(usuario, stand)["cuentas"]:
            if cuenta["esEfectivo"] and cuenta["moneda"] in fondos[stand]:
                cuentas.editar(usuario, cuenta["id"], {"saldoInicial": fondos[stand][cuenta["moneda"]]})
            if cuenta["metodos"] == ["pago_movil"]:
                nombre, banco, telefono, cedula, titular = pago_movil[stand]
                cuentas.editar(usuario, cuenta["id"], {"nombre": nombre, "datosCobro": {
                    "banco": banco, "telefono": telefono, "documento": cedula, "titular": titular}})
    for nombre, moneda, metodo, inicial in (("Caja €", "EUR", "euros", 0), ("Caja pesos", "COP", "pesos", 20000)):
        try:
            cuentas.crear(carmen, "st-arepas", {"nombre": nombre, "moneda": moneda, "esEfectivo": True,
                                                "metodos": [metodo], "saldoInicial": inicial})
        except Exception:  # ya estaba (demo sin reiniciar)
            pass
    caja_usd = next(c for c in cuentas.listar(carmen, "st-arepas")["cuentas"] if c["nombre"] == "Caja $")
    cuentas.mover(carmen, caja_usd["id"], "retiro", 3, "Hielo y servilletas")

    # Un pedido desde el QR con el pago móvil reportado por el comprador, esperando verificación.
    pedido = pedidos.crear("st-arepas", {"nombre": "José", "telefono": "04121112233"},
                           [{"productoId": "p-reina", "cantidad": 2}], "Sin cebolla")
    pedidos.reportar_pago(pedido["id"], {"metodo": "pago_movil", "referencia": "55120034",
                                         "monto": round(7 * tasa, 2), "banco": "Venezuela"})

    with almacen.transaccion() as db:
        db["meta"] = {**(db.get("meta") or {}), "origen": "demo"}
        resumen = {
            "ventas": sum(1 for v in db["ventas"].values() if not v.get("anulada")),
            "anuladas": sum(1 for v in db["ventas"].values() if v.get("anulada")),
            "totalUsd": round(sum(v["totalUsd"] for v in db["ventas"].values() if not v.get("anulada")), 2),
            "pasaportes": len(db["tarjetas"]),
            "premios": sum(len(t["premios"]) for t in db["tarjetas"].values()),
        }
    return {"ok": True, "reiniciado": reiniciar, **resumen,
            "sincronizacion": [r["estado"] for r in resultado["resultados"]],
            "pasaporteDemo": {"codigo": ana["codigo"], "llave": ana["llave"], "nombre": "Ana Pérez"}}

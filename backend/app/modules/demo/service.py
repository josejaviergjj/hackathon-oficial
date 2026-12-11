"""
Datos de demo: "una mañana de feria" con un botón.

Para que en la presentación los reportes, la caja, el pasaporte y el panel de
sincronización no salgan vacíos (y para recuperarse en un minuto si Render
reinició los datos). Pasa TODO por los servicios de verdad (ventas, caja,
sincronización, pasaporte), así que los números cuadran igual que en una
venta real. No vende la "Última marquesa entera" de Sugar Bloom: se guarda
para la prueba del último producto en vivo.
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
    admin = _usuario("u-admin")
    gurumis, sugar = _usuario("u-gurumis"), _usuario("u-sugarbloom")
    amazonas, pescalo = _usuario("u-amazonas"), _usuario("u-pescalo")
    klia, roros = _usuario("u-klia"), _usuario("u-dulceroros")
    asian, gamers = _usuario("u-asianmakeup"), _usuario("u-videogamers")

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

    # Las cuatro cajas abrieron temprano con su fondo.
    fondos = {"st-gurumis": {"USD": 10, "BS": 2000, "COP": 20000}, "st-sugar-bloom": {"USD": 5, "BS": 1000},
              "st-amazonas": {"USD": 5, "BS": 500}, "st-pescalo": {"USD": 10},
              "st-klia": {"USD": 5}, "st-mi-dulce-roros": {"USD": 5, "BS": 1000},
              "st-asian-makeup": {"USD": 10}, "st-videogamers": {"USD": 10}}
    duenos = {"st-gurumis": gurumis, "st-sugar-bloom": sugar, "st-amazonas": amazonas, "st-pescalo": pescalo,
              "st-klia": klia, "st-mi-dulce-roros": roros, "st-asian-makeup": asian, "st-videogamers": gamers}
    abiertas = []
    for stand, fondo in fondos.items():
        try:
            abiertas.append(caja.abrir(duenos[stand], stand, fondo)["id"])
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
        # Osito + llavero (15 $) con un billete de 20 $: vuelto 4 $ y 1 $ en bolívares.
        (gurumis, _venta("st-gurumis", [("p-osito", 1), ("p-llavero-tejido", 1)], [usd(20)], horas[0], tasa=tasa,
                         vuelto=[{"moneda": "USD", "monto": 4}, {"moneda": "BS", "monto": round(1 * tasa, 2)}],
                         tarjeta=ana["codigo"])),
        (sugar, _venta("st-sugar-bloom", [("p-galletas-6", 1), ("p-galleta-gigante", 2)], [bs(11 * tasa)], horas[1],
                       tasa=tasa, tarjeta=ana["codigo"])),
        (gurumis, _venta("st-gurumis", [("p-pulpo", 1)], [pm(8 * tasa, "48213377")], horas[2], tasa=tasa)),
        # Una turista paga un llavero (3 $) con un billete de 5 €: vuelto 2 $ y el resto en pesos.
        (gurumis, {**_venta("st-gurumis", [("p-llavero-tejido", 1)], [{"metodo": "euros", "moneda": "EUR", "monto": 5}],
                            _mas(horas[2], 6), tasa=tasa,
                            vuelto=[{"moneda": "USD", "monto": 2},
                                    {"moneda": "COP", "monto": round((5 / tasas["EUR"] - 3 - 2) * tasas["COP"], 2)}]),
                   "tasas": tasas}),
        (sugar, _venta("st-sugar-bloom", [("p-marquesa-porcion", 2)], [usd(3), bs(5 * tasa)], horas[3], tasa=tasa,
                       tarjeta=pedro["codigo"])),
        (amazonas, _venta("st-amazonas", [("p-pulsera-cuarzo", 2)],
                          [{"metodo": "zelle", "moneda": "USD", "monto": 10, "referencia": "ZL55443322"}],
                          _mas(horas[3], 10), tasa=tasa, tarjeta=ana["codigo"])),
        (gurumis, _venta("st-gurumis", [("p-monedero", 1), ("p-pulpo", 1)], [usd(5), pm(8 * tasa, "48219901")],
                         horas[4], tasa=tasa, tarjeta=pedro["codigo"])),
        (pescalo, _venta("st-pescalo", [("p-ballena", 1)], [usd(20)], _mas(horas[4], 8), tasa=tasa,
                         vuelto=[{"moneda": "USD", "monto": 6}])),
        (amazonas, _venta("st-amazonas", [("p-pulsera-hilo", 3), ("p-collar-semillas", 1)], [bs(13 * tasa)],
                          _mas(horas[4], 15), tasa=tasa)),
        (pescalo, _venta("st-pescalo", [("p-pez", 1), ("p-estrella", 1)], [pm(11 * tasa, "48230011")],
                         _mas(horas[4], 20), tasa=tasa, tarjeta=pedro["codigo"])),
        (roros, _venta("st-mi-dulce-roros", [("p-quesillo", 2), ("p-brownie", 1)], [usd(10)], _mas(horas[4], 25),
                       tasa=tasa, vuelto=[{"moneda": "USD", "monto": 2}])),
        (asian, _venta("st-asian-makeup", [("p-serum", 1), ("p-mascarilla", 2)],
                       [{"metodo": "zelle", "moneda": "USD", "monto": 17, "referencia": "ZL99001122"}],
                       _mas(horas[4], 30), tasa=tasa)),
        (klia, _venta("st-klia", [("p-zarcillos-resina", 1), ("p-scrunchie", 2)], [pm(10 * tasa, "48241234")],
                      _mas(horas[4], 35), tasa=tasa)),
        (gamers, _venta("st-videogamers", [("p-poster-a2", 1), ("p-stickers", 1)],
                        [{"metodo": "binance", "moneda": "USDT", "monto": 10, "referencia": "BN44556677"}],
                        _mas(horas[4], 40), tasa=tasa)),
    ]
    creadas = []
    for usuario, datos in con_internet:
        venta, _ = ventas.registrar(usuario, datos)
        creadas.append(venta)

    # Una venta que se anuló por error del cajero (el stock vuelve).
    anulada = ventas.registrar(gurumis, _venta("st-gurumis", [("p-conejita", 1)], [usd(15)], horas[5], tasa=tasa))[0]
    ventas.anular(gurumis, anulada["id"], "Se marcó dos veces")

    # Un rato sin internet en Sugar Bloom: la tablet vendió y subió al volver.
    # Una de esas ventas reusó el comprobante de pago móvil 48213377 (alerta) y otra
    # vendió 2 marquesas enteras cuando solo quedaba 1 (rechazada por SIN_STOCK).
    dispositivo = str(uuid.uuid4())
    from app.modules.dispositivos import service as dispositivos
    dispositivos.latido(sugar, {"dispositivoId": dispositivo, "standId": "st-sugar-bloom",
                                "nombre": "Tablet de Sugar Bloom", "pendientes": 4, "ultimaSincronizacion": None,
                                "simulandoSinInternet": False})
    lote = [
        _venta("st-sugar-bloom", [("p-galleta-gigante", 1)], [usd(2.5)], horas[6], tasa=tasa),
        _venta("st-sugar-bloom", [("p-caja-surtida", 1)], [usd(10)], _mas(horas[6], 4), tasa=tasa),
        _venta("st-sugar-bloom", [("p-marquesa-porcion", 1)], [pm(4 * tasa, "48213377")], horas[7], tasa=tasa),
        # Vendió 2 marquesas enteras sin saber que solo quedaba 1: rechazada, el stock no queda negativo.
        _venta("st-sugar-bloom", [("p-marquesa-entera", 2)], [usd(36)], _mas(horas[7], 2), tasa=tasa),
    ]
    resultado = sincronizacion.sincronizar(sugar, lote, dispositivo)

    # Cuentas: el efectivo arranca con el fondo de la caja (los datos de cobro ya vienen de la semilla).
    from app.modules.cuentas import service as cuentas
    from app.modules.pedidos import service as pedidos
    for stand, fondo in fondos.items():
        for cuenta in cuentas.listar(duenos[stand], stand)["cuentas"]:
            if cuenta["esEfectivo"] and cuenta["moneda"] in fondo:
                cuentas.editar(duenos[stand], cuenta["id"], {"saldoInicial": fondo[cuenta["moneda"]]})
    for nombre, moneda, metodo, inicial in (("Caja €", "EUR", "euros", 0), ("Caja pesos", "COP", "pesos", 20000)):
        try:
            cuentas.crear(gurumis, "st-gurumis", {"nombre": nombre, "moneda": moneda, "esEfectivo": True,
                                                  "metodos": [metodo], "saldoInicial": inicial})
        except Exception:  # ya estaba (demo sin reiniciar)
            pass
    caja_usd = next(c for c in cuentas.listar(gurumis, "st-gurumis")["cuentas"] if c["nombre"] == "Caja $")
    cuentas.mover(gurumis, caja_usd["id"], "retiro", 3, "Hilo y relleno")

    # Un pedido desde el QR con el pago móvil reportado por el comprador, esperando verificación
    # (al verificarlo en Pedidos se cobra solo: pagado por internet).
    pedido = pedidos.crear("st-gurumis", {"nombre": "José", "telefono": "04121112233"},
                           [{"productoId": "p-osito", "cantidad": 1}], "Para regalo, con lazo")
    pedidos.reportar_pago(pedido["id"], {"metodo": "pago_movil", "referencia": "55120034",
                                         "monto": round(12 * tasa, 2), "banco": "Venezuela"})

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

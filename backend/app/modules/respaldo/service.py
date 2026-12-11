"""
Respaldo y restauración de TODOS los datos.

═══════════════════════════════════════════════════════════════════════════════
 POR QUÉ
═══════════════════════════════════════════════════════════════════════════════
En Render gratis el disco se borra en cada despliegue (y si el servicio se
duerme). El panel del organizador baja un respaldo cada poco y lo guarda en el
navegador. Si el servidor vuelve con la semilla (cambia `datos.creadosEn` en
/health), el panel lo devuelve con POST /respaldo.

═══════════════════════════════════════════════════════════════════════════════
 SIN PERDER LO QUE LLEGÓ DESPUÉS
═══════════════════════════════════════════════════════════════════════════════
Entre el reinicio y la restauración, alguna caja pudo sincronizar ventas.
Restaurar no las pisa: se parte del respaldo y se le añade todo lo que el
servidor tiene y el respaldo no (ventas, pedidos, cajas, pasaportes…). Las
ventas añadidas así descuentan su stock del inventario del respaldo (nunca
por debajo de 0), porque ese inventario no las conocía.
"""

from __future__ import annotations

import copy
from datetime import datetime

from app.core.config import ZONA
from app.core.errores import ErrorDeNegocio
from app.db.almacen import TABLAS, almacen

VERSION = 1
#: Configuración: manda el respaldo. Del servidor solo entra lo creado DESPUÉS del
#: reinicio (lo que no es de la semilla); si no, volvería lo que el organizador borró.
CONFIGURACION = ("usuarios", "stands", "listas", "productos", "catalogos_web", "programas", "monedas", "metodos", "cuentas")
#: Movimientos: se suma todo lo que el servidor tiene y el respaldo no.
MOVIMIENTOS = tuple(t for t in TABLAS if t not in CONFIGURACION and t != "contadores")


def _ids_de_la_semilla() -> dict[str, set]:
    """Siembra en un almacén de usar y tirar para saber qué ids trae la semilla."""
    import os
    import tempfile

    from app.db.almacen import Almacen
    from app.db.semilla import sembrar

    carpeta = tempfile.mkdtemp()
    temporal = Almacen(os.path.join(carpeta, "semilla.json"))
    sembrar(temporal)
    return {t: set(temporal.datos[t]) for t in CONFIGURACION}


def _completar_cuentas(cuentas: dict, clave: str, del_servidor: dict) -> None:
    """
    Una cuenta que nació en el servidor después del reinicio, para un stand que el
    respaldo ya tiene con cuentas: no se duplica, pero se aprovecha lo que el
    respaldo no tenía (un respaldo viejo no traía datos de cobro ni los métodos
    nuevos). Así el comprador del QR sigue viendo cómo pagar.
    """
    propias = [c for c in cuentas.values() if c.get("standId") == del_servidor.get("standId")]
    datos = del_servidor.get("datosCobro") or {}
    cubiertos = {m for c in propias for m in c.get("metodos", [])}
    if any(datos.values()):
        for cuenta in propias:
            if not any((cuenta.get("datosCobro") or {}).values()) and \
                    set(cuenta.get("metodos", [])) & set(del_servidor.get("metodos", [])):
                cuenta["datosCobro"] = dict(datos)
    libres = [m for m in del_servidor.get("metodos", []) if m not in cubiertos]
    if libres and clave not in cuentas:
        cuentas[clave] = {**del_servidor, "metodos": libres}


def info_datos(db: dict) -> dict:
    meta = db.get("meta") or {}
    return {"creadosEn": meta.get("creadosEn"), "origen": meta.get("origen", "desconocido"),
            "restauradosEn": meta.get("restauradosEn"), "ventas": len(db["ventas"])}


def respaldo() -> dict:
    with almacen.leer() as db:
        return {"version": VERSION, "creadoEn": datetime.now(ZONA).isoformat(),
                "datosCreadosEn": (db.get("meta") or {}).get("creadosEn"),
                "datos": copy.deepcopy(db)}


def restaurar(paquete: dict) -> dict:
    if not isinstance(paquete, dict) or paquete.get("version") != VERSION or not isinstance(paquete.get("datos"), dict):
        raise ErrorDeNegocio("Ese archivo no es un respaldo de esta caja.", "RESPALDO_INVALIDO")
    datos = paquete["datos"]
    if not isinstance(datos.get("usuarios"), dict) or not datos["usuarios"] or not isinstance(datos.get("ventas"), dict):
        raise ErrorDeNegocio("El respaldo está incompleto.", "RESPALDO_INVALIDO")

    if not isinstance(datos.get("meta") or {}, dict):
        raise ErrorDeNegocio("El respaldo está dañado (meta).", "RESPALDO_INVALIDO")
    from app.db.semilla import VERSION_SEMILLA
    if (datos.get("meta") or {}).get("semilla", 1) != VERSION_SEMILLA:
        raise ErrorDeNegocio("Ese respaldo es de unos datos de prueba anteriores (otros stands). "
                             "Usa «Cargar demo» para empezar con los stands de la feria.", "RESPALDO_DE_OTROS_DATOS", 409)
    semilla = _ids_de_la_semilla()

    with almacen.transaccion() as db:
        actual = copy.deepcopy(db)
        nuevo = copy.deepcopy(datos)
        for tabla in TABLAS:
            nuevo.setdefault(tabla, {})
            if not isinstance(nuevo[tabla], dict):
                raise ErrorDeNegocio(f"El respaldo está dañado ({tabla}).", "RESPALDO_INVALIDO")
        productos_del_respaldo = set(nuevo["productos"])

        stands_con_cuentas = {c.get("standId") for c in nuevo["cuentas"].values()}
        for tabla in CONFIGURACION:
            for clave, valor in actual[tabla].items():
                if tabla == "cuentas" and valor.get("standId") in stands_con_cuentas:
                    _completar_cuentas(nuevo["cuentas"], clave, valor)
                    continue  # no se duplica lo que el respaldo ya tenía
                if clave not in nuevo[tabla] and clave not in semilla[tabla]:
                    nuevo[tabla][clave] = valor  # creado después del reinicio

        refs_respaldo = dict(nuevo.get("referencias_pago_movil") or {})
        anadidas = 0
        for tabla in MOVIMIENTOS:
            for clave, valor in actual[tabla].items():
                if clave in nuevo[tabla]:
                    continue
                nuevo[tabla][clave] = valor
                if tabla != "ventas":
                    continue
                anadidas += 1
                if not valor.get("anulada"):
                    for linea in valor["lineas"]:
                        # Un producto creado después del reinicio ya tiene descontada su venta.
                        if linea["productoId"] in productos_del_respaldo:
                            producto = nuevo["productos"][linea["productoId"]]
                            producto["stock"] = max(0, producto["stock"] - linea["cantidad"])
                for pago in valor["pagos"]:
                    ref = pago.get("referencia")
                    # El servidor reiniciado no conocía las referencias del respaldo: se detecta ahora.
                    if ref and refs_respaldo.get(ref, valor["id"]) != valor["id"]:
                        if "PAGO_MOVIL_REPETIDO" not in valor["alertas"]:
                            valor["alertas"].append("PAGO_MOVIL_REPETIDO")

        # Una venta que se aceptó en un reintento ya no está rechazada.
        for venta_id in list(nuevo["rechazadas"]):
            if venta_id in nuevo["ventas"]:
                del nuevo["rechazadas"][venta_id]
        # Números de pedido: el contador más alto, para no repetir "A-004".
        for stand_id, valor in actual["contadores"].items():
            nuevo["contadores"][stand_id] = max(valor, nuevo["contadores"].get(stand_id, 0))
        # Una sola caja abierta por stand: la más nueva sigue, las demás se cierran.
        abiertas: dict[str, list[dict]] = {}
        for sesion in nuevo["cajas"].values():
            if not sesion.get("cerradaEn"):
                abiertas.setdefault(sesion["standId"], []).append(sesion)
        for sesiones in abiertas.values():
            sesiones.sort(key=lambda x: x["abiertaEn"])
            for vieja in sesiones[:-1]:
                vieja.update({"cerradaEn": sesiones[-1]["abiertaEn"],
                              "nota": "Cerrada al restaurar el respaldo (había otra caja abierta)."})

        refs = refs_respaldo
        for ref, venta_id in (actual.get("referencias_pago_movil") or {}).items():
            refs.setdefault(ref, venta_id)
        nuevo["referencias_pago_movil"] = refs
        nuevo["tasa"] = actual.get("tasa") or nuevo.get("tasa")  # la del servidor es la más fresca
        nuevo["meta"] = {**(nuevo.get("meta") or {}), "restauradosEn": datetime.now(ZONA).isoformat()}

        db.clear()
        db.update(nuevo)
        return {"ok": True, "ventas": len(db["ventas"]), "ventasQueLlegaronDespues": anadidas,
                "datos": info_datos(db)}

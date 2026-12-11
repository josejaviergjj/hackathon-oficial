"""
Panel de sincronización: qué caja está en línea y cuántas ventas tiene sin subir.

Cada caja manda un LATIDO cada 15 s con su cola pendiente. El servidor no
puede saber que una caja perdió el internet (justamente ya no le llega nada),
así que lo deduce: si una caja lleva más de `SIN_CONEXION_TRAS` segundos sin
latir, se muestra "sin conexión" con las ventas que tenía pendientes en su
último latido. Cuando vuelve, su latido y su sincronización la ponen al día.

Es la otra mitad del giro: la caja sigue vendiendo sola, y el organizador ve
en vivo quién está desconectado y cuánto le falta subir.
"""

from datetime import datetime

from app.core.config import ZONA
from app.core.deps import Usuario, exigir_acceso_al_stand
from app.db.almacen import almacen
from app.modules.stands.service import obtener as obtener_stand

SIN_CONEXION_TRAS = 45  # segundos sin latido (3 latidos perdidos)


def _ahora() -> datetime:
    return datetime.now(ZONA)


def latido(usuario: Usuario, datos: dict) -> dict:
    obtener_stand(datos["standId"])
    exigir_acceso_al_stand(usuario, datos["standId"])
    ahora = _ahora()
    with almacen.transaccion() as db:
        previo = db["dispositivos"].get(datos["dispositivoId"], {})
        db["dispositivos"][datos["dispositivoId"]] = {
            **previo, **datos, "usuarioId": usuario["id"], "usuario": usuario["nombre"],
            "ultimoLatido": ahora.isoformat(), "primerLatido": previo.get("primerLatido", ahora.isoformat()),
        }
    return {"ok": True, "servidorEn": ahora.isoformat(), "sinConexionTras": SIN_CONEXION_TRAS}


def _estado_dispositivo(d: dict, ahora: datetime) -> dict:
    segundos = int((ahora - datetime.fromisoformat(d["ultimoLatido"])).total_seconds())
    if d.get("simulandoSinInternet"):
        estado = "sin_conexion"  # la demo: el interruptor está activo pero el latido sí llega
    else:
        estado = "en_linea" if segundos <= SIN_CONEXION_TRAS else "sin_conexion"
    return {
        "dispositivoId": d["dispositivoId"], "nombre": d.get("nombre", "Caja"), "usuario": d.get("usuario"),
        "estado": estado, "segundosSinLatido": segundos, "pendientes": d.get("pendientes", 0),
        "ultimoLatido": d["ultimoLatido"], "ultimaSincronizacion": d.get("ultimaSincronizacion"),
        "simulandoSinInternet": bool(d.get("simulandoSinInternet")),
    }


def estado(usuario: Usuario) -> dict:
    ahora = _ahora()
    hoy = ahora.date().isoformat()
    with almacen.leer() as db:
        stands = sorted(db["stands"].values(), key=lambda s: s["nombre"])
        if usuario["rol"] != "organizador":
            stands = [s for s in stands if s["id"] == usuario.get("standId")]
        resultado = []
        for s in stands:
            dispositivos = [_estado_dispositivo(d, ahora) for d in db["dispositivos"].values() if d["standId"] == s["id"]]
            dispositivos.sort(key=lambda d: (d["estado"] != "sin_conexion", d["nombre"]))
            ventas_hoy = [v for v in db["ventas"].values()
                          if v["standId"] == s["id"] and v["recibidaEn"][:10] == hoy]
            rechazadas_hoy = [r for r in db["rechazadas"].values()
                              if r["standId"] == s["id"] and r["recibidaEn"][:10] == hoy]
            pendientes = sum(d["pendientes"] for d in dispositivos)
            sin_conexion = sum(1 for d in dispositivos if d["estado"] == "sin_conexion")
            if not dispositivos:
                resumen = "sin_cajas"
            elif sin_conexion:
                resumen = "sin_conexion"
            elif pendientes:
                resumen = "subiendo"
            else:
                resumen = "al_dia"
            resultado.append({
                "standId": s["id"], "nombre": s["nombre"], "estado": resumen,
                "pendientes": pendientes, "dispositivos": dispositivos,
                "ventasHoy": len(ventas_hoy),
                "ventasSinConexionHoy": sum(1 for v in ventas_hoy if v.get("sinConexion")),
                "rechazadasHoy": len(rechazadas_hoy),
                "ultimaVentaRecibida": max((v["recibidaEn"] for v in ventas_hoy), default=None),
            })
        total = {
            "stands": len(resultado),
            "cajasEnLinea": sum(1 for r in resultado for d in r["dispositivos"] if d["estado"] == "en_linea"),
            "cajasSinConexion": sum(1 for r in resultado for d in r["dispositivos"] if d["estado"] == "sin_conexion"),
            "pendientes": sum(r["pendientes"] for r in resultado),
            "rechazadasHoy": sum(r["rechazadasHoy"] for r in resultado),
        }
        visibles = {r["standId"] for r in resultado}
        nombres = {s["id"]: s["nombre"] for s in stands}
        recientes = sorted((dict(x) for x in db["sincronizaciones"].values() if x["standId"] in visibles),
                           key=lambda x: x["en"], reverse=True)[:20]
        for x in recientes:
            x["stand"] = nombres.get(x["standId"], "Stand")
    return {"generadoEn": ahora.isoformat(), "sinConexionTras": SIN_CONEXION_TRAS, "total": total,
            "stands": resultado, "sincronizaciones": recientes}

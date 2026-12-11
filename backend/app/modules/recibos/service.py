"""
El recibo de una venta, con diseño: no un texto plano.

═══════════════════════════════════════════════════════════════════════════════
 CÓMO SE VE (hoja carta)
═══════════════════════════════════════════════════════════════════════════════

    ┌──────────────────────────────────────────────────────┐
    │ [logo]                       AREPAS DOÑA CARMEN      │  ← encabezado del stand
    │                      Las arepas de la abuela…        │
    │                      WhatsApp · Instagram            │
    │ ┌ RECIBO DE VENTA N.° 3F9A2C ───── FECHA ──────────┐ │  ← recuadro
    │ │ ATENDIÓ: Carmen      TASA: 939,32 Bs/$           │ │
    │ └──────────────────────────────────────────────────┘ │
    │ ┌ CANT. │ DESCRIPCIÓN       │ PRECIO │ TOTAL ──────┐ │  ← tabla, cabecera sombreada
    │ │ 2     │ Tequeños (6)      │ 2,50 $ │ 5,00 $      │ │
    │ ┌ TOTAL DE PRODUCTOS: 2              TOTAL: 5,00 $ ┐ │  ← totales (y en Bs, €…)
    │ ┌ FORMAS DE PAGO ───────────────────────────────── ┐ │  ← cada pago y el vuelto
    │                                                      │
    │ Mira el catálogo: …/c/st-arepas    DOCUMENTO NO FISCAL│  ← pie
    └──────────────────────────────────────────────────────┘

El rollo de 80 mm lleva lo mismo, apilado. La tinta es fija (negro sobre
blanco: es un papel); solo una franja usa el color del tema del stand.

Los datos salen en JSON (`datos`) para que el front dibuje la vista previa, y
en HTML listo para imprimir (`html`). El enlace público usa el id de la venta
(un UUID que no se puede adivinar), así el cliente lo abre desde WhatsApp.
"""

from __future__ import annotations

import os
from datetime import datetime
from html import escape

from app.core.config import ZONA
from app.core.deps import Usuario, exigir_acceso_al_stand
from app.core.dinero import a_usd, r2
from app.core.errores import ErrorDeNegocio
from app.db.almacen import almacen
from app.modules.catalogo_web.service import configuracion as catalogo_de
from app.modules.monedas.service import todas_las_monedas, todos_los_metodos

FRONTEND_URL = os.getenv("FRONTEND_URL", "https://hackathon-oficial.vercel.app").rstrip("/")


def numero_corto(venta_id: str) -> str:
    """El mismo número que ya muestra la caja: los 6 primeros caracteres del id."""
    return venta_id.replace("-", "")[:6].upper()


def _logo(valor: str | None) -> str | None:
    """Solo una imagen de verdad: un emoji o texto no es logo (sale el monograma)."""
    if isinstance(valor, str) and (valor.startswith("https://") or valor.startswith("http://")
                                   or valor.startswith("data:image/")):
        return valor
    return None


def _iniciales(nombre: str) -> str:
    palabras = [p for p in nombre.split() if p[:1].isalnum()]
    return "".join(p[0] for p in palabras[:2]).upper() or "R"


def datos(venta_id: str, usuario: Usuario | None = None) -> dict:
    with almacen.leer() as db:
        venta = db["ventas"].get(venta_id)
        if not venta:
            raise ErrorDeNegocio("Ese recibo no existe.", "NO_ENCONTRADO", 404)
        if usuario is not None:
            exigir_acceso_al_stand(usuario, venta["standId"])
        venta = dict(venta)
        archivado = (db.get("borrados") or {}).get(venta["standId"]) or {}
        stand = dict(db["stands"].get(venta["standId"]) or archivado.get("stand")
                     or {"nombre": "Stand", "emprendedor": ""})
        vendedor = (db["usuarios"].get(venta.get("vendedorId") or "") or {}).get("nombre")
        monedas = todas_las_monedas(db)
        metodos = todos_los_metodos(db)
        lista = (db["listas"].get(venta.get("listaId") or "") or {}).get("nombre") or "Detal"
    if venta["standId"] in db["stands"]:
        catalogo = catalogo_de(venta["standId"])
    else:  # stand archivado: su recibo se sigue viendo, con lo que se guardó de él
        catalogo = {**(archivado.get("catalogo") or {}), "disenoFinal": {}}
    tasas = venta.get("tasas") or {"USD": 1.0, "BS": venta["tasa"]}
    simbolo = lambda c: (monedas.get(c) or {}).get("simbolo") or c

    usadas = [p["moneda"] for p in venta["pagos"]] + [v["moneda"] for v in venta["vuelto"]]
    equivalentes = []
    for codigo in dict.fromkeys(["BS", *usadas]):  # Bs siempre; luego las que se usaron, sin repetir
        if codigo != "USD" and codigo in tasas:
            equivalentes.append({"moneda": codigo, "simbolo": simbolo(codigo),
                                 "monto": r2(venta["totalUsd"] * tasas[codigo])})

    redes = catalogo.get("redes") or {}
    return {
        "ventaId": venta["id"], "numero": numero_corto(venta["id"]), "documento": "RECIBO DE VENTA",
        "fecha": venta["hechaEn"], "estado": "anulada" if venta.get("anulada") else "pagada",
        "anulada": venta.get("anulada"),
        "emisor": {
            "standId": venta["standId"], "nombre": stand["nombre"], "emprendedor": stand.get("emprendedor"),
            "eslogan": catalogo.get("eslogan"), "logo": _logo(catalogo.get("logo")),
            "iniciales": _iniciales(stand["nombre"]), "color": catalogo["disenoFinal"].get("color") or "#C2410C",
            "whatsapp": catalogo.get("whatsapp"), "instagram": redes.get("instagram"),
        },
        "atendio": vendedor, "lista": lista, "tasaBs": venta["tasa"], "tasas": tasas,
        "lineas": [{"cantidad": l["cantidad"], "nombre": l["nombre"], "precioUsd": l["precioUsd"],
                    "subtotalUsd": l["subtotalUsd"]} for l in venta["lineas"]],
        "cantidadProductos": sum(l["cantidad"] for l in venta["lineas"]),
        "subtotalUsd": venta.get("subtotalUsd", venta["totalUsd"]), "descuentoUsd": venta.get("descuentoUsd", 0),
        "totalUsd": venta["totalUsd"], "totalBs": venta["totalBs"], "totalEnOtrasMonedas": equivalentes,
        "pagos": [{"metodo": p["metodo"], "nombre": (metodos.get(p["metodo"]) or {}).get("nombre", p["metodo"]),
                   "moneda": p["moneda"], "simbolo": simbolo(p["moneda"]), "monto": p["monto"],
                   "referencia": p.get("referencia"), "enUsd": r2(a_usd(p["monto"], p["moneda"], tasas))}
                  for p in venta["pagos"]],
        "vuelto": [{"moneda": v["moneda"], "simbolo": simbolo(v["moneda"]), "monto": v["monto"],
                    "enUsd": r2(a_usd(v["monto"], v["moneda"], tasas))} for v in venta["vuelto"]],
        "pasaporte": ({"codigo": venta["tarjetaCodigo"], "sellosGanados": venta.get("sellosGanados", 0),
                       "premiosGanados": venta.get("premiosGanados", [])} if venta.get("tarjetaCodigo") else None),
        "sinConexion": bool(venta.get("sinConexion")),
        "catalogoUrl": f"{FRONTEND_URL}/c/{venta['standId']}",
        "enlacePublico": f"/api/publico/recibos/{venta['id']}",
        "pie": "Documento no fiscal · ¡Gracias por su compra!",
    }


# ─── HTML para imprimir ─────────────────────────────────────────────────────

def _num(valor: float, decimales: int = 2) -> str:
    """1234.5 → 1.234,50 (como se escribe en Venezuela)."""
    texto = f"{valor:,.{decimales}f}"
    return texto.replace(",", "§").replace(".", ",").replace("§", ".")


def _monto(valor: float, simbolo: str) -> str:
    return f"{_num(valor)} {escape(simbolo)}" if simbolo in ("$", "Bs") else f"{escape(simbolo)} {_num(valor)}"


def _fecha(iso: str) -> str:
    momento = datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone(ZONA)
    return momento.strftime("%d/%m/%Y %I:%M %p").replace("AM", "a. m.").replace("PM", "p. m.")


ESTILO = """
*{box-sizing:border-box;margin:0;padding:0}
body{background:#E7E5E4;font:13px/1.35 "Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#111;
  -webkit-print-color-adjust:exact;print-color-adjust:exact}
.barra{position:sticky;top:0;display:flex;gap:8px;justify-content:center;padding:10px;background:#292524}
.barra a,.barra button{font:600 13px system-ui;padding:8px 14px;border-radius:999px;border:1px solid #57534E;
  background:#fff;color:#111;text-decoration:none;cursor:pointer}
.barra .activo{background:var(--tema);color:#fff;border-color:var(--tema)}
.hoja{position:relative;background:#fff;margin:18px auto;box-shadow:0 2px 14px rgba(0,0,0,.18);overflow:hidden}
.carta{width:816px;min-height:1056px;padding:40px 48px 90px}
.franja{position:absolute;left:0;right:0;top:0;height:8px;background:var(--tema)}
.enc{display:flex;justify-content:space-between;align-items:center;gap:20px;margin-bottom:18px}
.logo{width:84px;height:84px;border-radius:14px;object-fit:contain}
.mono{display:grid;place-items:center;background:var(--tema);color:#fff;font:800 32px system-ui;letter-spacing:1px}
.emisor{text-align:right}
.emisor h1{font:800 22px system-ui;text-transform:uppercase;letter-spacing:.5px}
.emisor p{color:#44403C;font-size:12px}
.recuadro{border:1.5px solid #111;border-radius:8px;margin-bottom:14px}
.recuadro .tit{display:flex;justify-content:space-between;padding:8px 12px;border-bottom:1.5px solid #111;
  font-weight:800;letter-spacing:.3px}
.recuadro .campos{display:grid;grid-template-columns:1fr 1fr;gap:4px 18px;padding:8px 12px;font-size:12px}
.et{font-weight:700;text-transform:uppercase;font-size:11px;color:#44403C;margin-right:4px}
table{width:100%;border-collapse:collapse}
.items th{background:#E7E5E4;text-transform:uppercase;font-size:11px;text-align:left;padding:7px 10px;
  border-top:1.5px solid #111;border-bottom:1.5px solid #111}
.items td{padding:7px 10px;border-bottom:1px solid #D6D3D1}
.items th:first-child,.items td:first-child{width:62px}
.der{text-align:right!important;white-space:nowrap}
.totales{display:flex;justify-content:space-between;align-items:flex-start;border:1.5px solid #111;
  border-radius:8px;margin-top:14px;padding:10px 12px}
.totales .grande{font:800 24px system-ui}
.totales .equiv{color:#44403C;font-size:12px;text-align:right}
.caja{border:1.5px solid #111;border-radius:8px;margin-top:12px}
.caja h2{font:800 11px system-ui;text-transform:uppercase;letter-spacing:.4px;background:#E7E5E4;
  padding:6px 12px;border-bottom:1.5px solid #111;border-radius:7px 7px 0 0}
.caja td{padding:6px 12px;border-bottom:1px solid #E7E5E4;font-size:12px}
.caja tr:last-child td{border-bottom:0}
.sello{display:inline-block;border:1.5px solid var(--tema);color:var(--tema);border-radius:999px;
  padding:2px 10px;font:700 11px system-ui;margin:10px 6px 0 0}
.pie{position:absolute;left:48px;right:48px;bottom:28px;display:flex;justify-content:space-between;
  border-top:1px solid #A8A29E;padding-top:8px;font-size:11px;color:#57534E}
.pie b{color:#111}
.anulada::after{content:"ANULADA";position:absolute;top:40%;left:50%;transform:translate(-50%,-50%) rotate(-24deg);
  font:900 110px system-ui;color:rgba(185,28,28,.16);border:10px solid rgba(185,28,28,.16);padding:0 30px;
  border-radius:18px;pointer-events:none}
/* Rollo de 80 mm: lo mismo, apilado */
.ticket{width:302px;padding:18px 14px 16px;font-size:12px}
.ticket .enc{flex-direction:column;text-align:center;gap:6px;margin-bottom:10px}
.ticket .emisor{text-align:center}
.ticket .emisor h1{font-size:16px}
.ticket .logo{width:56px;height:56px}
.ticket .mono{font-size:22px}
.ticket .recuadro .campos{grid-template-columns:1fr}
.ticket .recuadro .tit{flex-direction:column;align-items:center;gap:2px}
.ticket .items th,.ticket .items td{padding:5px 4px}
.ticket .totales{flex-direction:column;align-items:stretch;gap:4px}
.ticket .totales .equiv{text-align:left}
.ticket .totales .grande{font-size:20px}
.ticket .pie{position:static;flex-direction:column;align-items:center;gap:2px;margin-top:12px;text-align:center}
.ticket.anulada::after{font-size:44px;border-width:5px}
@media print{body{background:#fff}.barra{display:none}.hoja{margin:0;box-shadow:none}}
"""


def html(venta_id: str, formato: str = "carta", imprimir: bool = False) -> str:
    d = datos(venta_id)
    e = d["emisor"]
    ticket = formato == "ticket"
    logo = (f'<img class="logo" src="{escape(e["logo"], quote=True)}" alt="">' if e["logo"]
            else f'<div class="logo mono">{escape(e["iniciales"])}</div>')
    contacto = " · ".join(x for x in (
        ("WhatsApp " + escape(e["whatsapp"])) if e.get("whatsapp") else "",
        ("@" + escape(e["instagram"])) if e.get("instagram") else "") if x)

    filas = "".join(
        f"<tr><td>{l['cantidad']}</td><td>{escape(l['nombre'])}</td>"
        + ("" if ticket else f"<td class='der'>{_monto(l['precioUsd'], '$')}</td>")
        + f"<td class='der'>{_monto(l['subtotalUsd'], '$')}</td></tr>" for l in d["lineas"])
    cabecera = ("<tr><th>Cant.</th><th>Descripción</th>" + ("" if ticket else "<th class='der'>Precio</th>")
                + "<th class='der'>Total</th></tr>")

    ref = lambda p: (" · ref. " + escape(p["referencia"])) if p["referencia"] else ""
    pagos = "".join(
        f"<tr><td>{escape(p['nombre'])}{ref(p)}</td>"
        f"<td class='der'>{_monto(p['monto'], p['simbolo'])}</td>"
        + ("" if p["moneda"] == "USD" else f"<td class='der' style='color:#57534E'>{_monto(p['enUsd'], '$')}</td>")
        + "</tr>" for p in d["pagos"]) or "<tr><td>Sin pago: lo cubrió el premio del pasaporte</td></tr>"
    vuelto = "".join(
        f"<tr><td>Vuelto</td><td class='der'>− {_monto(v['monto'], v['simbolo'])}</td>"
        + ("" if v["moneda"] == "USD" else f"<td class='der' style='color:#57534E'>− {_monto(v['enUsd'], '$')}</td>")
        + "</tr>" for v in d["vuelto"])

    equivalentes = " · ".join(_monto(x["monto"], x["simbolo"]) for x in d["totalEnOtrasMonedas"])
    descuento = (f"<div>Subtotal {_monto(d['subtotalUsd'], '$')} · Premio −{_monto(d['descuentoUsd'], '$')}</div>"
                 if d["descuentoUsd"] else "")
    sellos = ""
    if d["pasaporte"]:
        p = d["pasaporte"]
        puesto = " · sello puesto" if p["sellosGanados"] else ""
        sellos = f"<span class='sello'>Pasaporte {escape(p['codigo'])}{puesto}</span>"
        sellos += "".join(f"<span class='sello'>Premio ganado: {escape(c)}</span>" for c in p["premiosGanados"])
    if d["sinConexion"]:
        sellos += "<span class='sello'>Vendida sin internet</span>"
    campos = [("Atendió", d["atendio"] or "—"), ("Tasa BCV", f"{_num(d['tasaBs'])} Bs/$"), ("Lista", d["lista"])]
    campos += [(f"Tasa {x['moneda']}", f"{_num(d['tasas'][x['moneda']], 4 if d['tasas'][x['moneda']] < 10 else 2)} por $")
               for x in d["totalEnOtrasMonedas"] if x["moneda"] != "BS"]
    if d["anulada"]:
        campos.append(("Anulada", d["anulada"].get("motivo") or ""))
    campos_html = "".join(f"<div><span class='et'>{escape(k)}:</span>{escape(str(v))}</div>" for k, v in campos)
    otro = "carta" if ticket else "ticket"
    parrafo = lambda texto: f"<p>{texto}</p>" if texto else ""
    detalle_emisor = (parrafo(escape(e.get("eslogan") or "")) + parrafo(escape(e.get("emprendedor") or ""))
                      + parrafo(contacto))
    pagina = "80mm auto" if ticket else "letter"
    clase = ("ticket" if ticket else "carta") + (" anulada" if d["anulada"] else "")
    cambiar_a = "Hoja carta" if ticket else "Rollo 80 mm"
    catalogo = escape(d["catalogoUrl"].split("://")[-1])
    auto = '<script>addEventListener("load",()=>setTimeout(()=>print(),300))</script>' if imprimir else ""
    base = f"/api/publico/recibos/{escape(venta_id)}/imprimir"

    return f"""<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Recibo {d['numero']} · {escape(e['nombre'])}</title>
<style>:root{{--tema:{escape(e['color'])}}}{ESTILO}
@page{{size:{pagina};margin:0}}</style></head>
<body>
<div class="barra">
  <button class="activo" onclick="window.print()">Imprimir / guardar PDF</button>
  <a href="{base}?formato={otro}">{cambiar_a}</a>
</div>
<div class="hoja {clase}">
  <div class="franja"></div>
  <div class="enc">{logo}
    <div class="emisor"><h1>{escape(e['nombre'])}</h1>{detalle_emisor}</div>
  </div>
  <div class="recuadro">
    <div class="tit"><span>{d['documento']} N.° {d['numero']}</span><span><span class="et">Fecha:</span>{_fecha(d['fecha'])}</span></div>
    <div class="campos">{campos_html}</div>
  </div>
  <table class="items"><thead>{cabecera}</thead><tbody>{filas}</tbody></table>
  <div class="totales">
    <div><span class="et">Total de productos:</span>{d['cantidadProductos']}{descuento}</div>
    <div class="equiv"><div class="grande">TOTAL {_monto(d['totalUsd'], '$')}</div>{equivalentes}</div>
  </div>
  <div class="caja"><h2>Formas de pago</h2><table>{pagos}{vuelto}</table></div>
  <div>{sellos}</div>
  <div class="pie"><span>Mira el catálogo: <b>{catalogo}</b></span>
    <span><b>DOCUMENTO NO FISCAL</b> · ¡Gracias por su compra!</span></div>
</div>
{auto}
</body></html>"""

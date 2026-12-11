"""
Lo que puede cambiar sin tocar el código del frontend.

Si las reglas piden otro método de pago (Zelle, punto de venta...), se añade aquí
y la caja lo muestra sola: el frontend no tiene los métodos escritos a mano.
"""

MONEDAS = ["USD", "BS"]

METODOS_PAGO = [
    {"id": "efectivo_bs", "nombre": "Efectivo Bs", "moneda": "BS", "daVuelto": True, "pideReferencia": False},
    {"id": "divisas", "nombre": "Divisas ($)", "moneda": "USD", "daVuelto": True, "pideReferencia": False},
    {"id": "pago_movil", "nombre": "Pago móvil", "moneda": "BS", "daVuelto": False, "pideReferencia": True},
]


def metodo(id_metodo: str) -> dict | None:
    return next((m for m in METODOS_PAGO if m["id"] == id_metodo), None)


def configuracion() -> dict:
    return {"monedas": MONEDAS, "metodosPago": METODOS_PAGO}

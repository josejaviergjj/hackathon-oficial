"""
Opciones del pasaporte de la feria: estilos de fábrica y lo que se puede elegir.

Cada estilo trae sus colores; después el emprendedor cambia lo que quiera.
El frontend lee todo de `GET /pasaporte/opciones`: si mañana hace falta otro
estilo u otro ícono, se añade aquí y aparece solo en el panel.
"""

ICONOS = ("logo", "check", "x", "estrella", "corazon", "taza", "circulo", "diamante", "rayo", "regalo", "numero")
SELLOS_VACIOS = ("circulo", "punteado", "tenue", "numero")
FORMAS = ("circulo", "cuadrado", "redondeado")
TAMANOS = ("pequena", "mediana", "grande")
TIPOS_RECOMPENSA = ("descuento_porcentaje", "descuento_monto", "producto", "personalizada")
AL_TERMINAR = ("repetir_ultimo", "reiniciar", "terminar")
SELLOS_POR = ("stand", "compra")

MAX_NIVELES = 10
MAX_SELLOS = 30
MAX_EN_EL_CAMINO = 5

_COMUN = {"icono": "estrella", "selloVacio": "circulo", "forma": "circulo", "tamanoFigura": "mediana",
          "inclinar": False, "marcarPremios": True, "mostrarLogo": True}

ESTILOS = [
    {"id": "clasica", "nombre": "Clásica", "diseno": {**_COMUN, "estilo": "clasica",
        "colorFondo": "#1F3A5F", "colorFondo2": "#3E7CB1", "colorTexto": "#FFFFFF", "colorSello": "#F2C14E"}},
    {"id": "degradado", "nombre": "Degradado", "diseno": {**_COMUN, "estilo": "degradado",
        "colorFondo": "#7C3AED", "colorFondo2": "#EC4899", "colorTexto": "#FFFFFF", "colorSello": "#FDE68A",
        "icono": "corazon"}},
    {"id": "minimal", "nombre": "Minimal", "diseno": {**_COMUN, "estilo": "minimal",
        "colorFondo": "#FFFFFF", "colorFondo2": "#F3F4F6", "colorTexto": "#111827", "colorSello": "#111827",
        "icono": "check", "selloVacio": "tenue", "forma": "redondeado"}},
    {"id": "noche", "nombre": "Noche", "diseno": {**_COMUN, "estilo": "noche",
        "colorFondo": "#0F172A", "colorFondo2": "#1E293B", "colorTexto": "#E2E8F0", "colorSello": "#A78BFA",
        "icono": "diamante"}},
    {"id": "kraft", "nombre": "Kraft", "diseno": {**_COMUN, "estilo": "kraft",
        "colorFondo": "#C8A27A", "colorFondo2": "#B08560", "colorTexto": "#3B2A1A", "colorSello": "#7C2D12",
        "icono": "taza", "inclinar": True, "selloVacio": "punteado"}},
]


def estilo(id_estilo: str) -> dict | None:
    return next((e for e in ESTILOS if e["id"] == id_estilo), None)


def opciones() -> dict:
    return {"estilos": ESTILOS, "iconos": ICONOS, "sellosVacios": SELLOS_VACIOS, "formas": FORMAS,
            "tamanos": TAMANOS, "tiposRecompensa": TIPOS_RECOMPENSA, "alTerminar": AL_TERMINAR, "sellosPor": SELLOS_POR,
            "maxNiveles": MAX_NIVELES, "maxSellos": MAX_SELLOS}

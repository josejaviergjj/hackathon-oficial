"""
Temas del catálogo web: el punto de partida del diseño.

El emprendedor elige un tema y encima cambia lo que quiera (color, letra,
esquinas…). Los temas viven aquí y el frontend los lee de `GET /catalogo-web/temas`:
si mañana hace falta uno nuevo, se añade aquí y aparece solo en el panel.
"""

FONDOS = ("claro", "oscuro")
ESQUINAS = ("rectas", "suaves", "redondas")
TARJETAS = ("borde", "sombra", "plana")
TAMANOS = ("grande", "mediano", "chico")
LETRAS = ("moderna", "elegante", "amigable", "clasica", "urbana", "dulce", "geometrica", "letrero")
DISTRIBUCIONES = ("cuadricula", "lista")

TEMAS = [
    {"id": "feria", "nombre": "Feria", "descripcion": "Alegre y colorido, para cualquier stand",
     "diseno": {"color": "#F97316", "fondo": "claro", "esquinas": "redondas", "tarjeta": "sombra",
                "tamano": "mediano", "letra": "amigable", "distribucion": "cuadricula"}},
    {"id": "sabor", "nombre": "Sabor", "descripcion": "Para comida: fotos grandes y cálidas",
     "diseno": {"color": "#DC2626", "fondo": "claro", "esquinas": "suaves", "tarjeta": "sombra",
                "tamano": "grande", "letra": "letrero", "distribucion": "cuadricula"}},
    {"id": "cafe", "nombre": "Café", "descripcion": "Tonos tierra, como una carta de cafetería",
     "diseno": {"color": "#92400E", "fondo": "claro", "esquinas": "suaves", "tarjeta": "borde",
                "tamano": "mediano", "letra": "clasica", "distribucion": "lista"}},
    {"id": "noche", "nombre": "Noche", "descripcion": "Fondo oscuro y elegante",
     "diseno": {"color": "#A78BFA", "fondo": "oscuro", "esquinas": "suaves", "tarjeta": "plana",
                "tamano": "mediano", "letra": "elegante", "distribucion": "cuadricula"}},
    {"id": "boutique", "nombre": "Boutique", "descripcion": "Ropa y accesorios: limpio y fino",
     "diseno": {"color": "#111827", "fondo": "claro", "esquinas": "rectas", "tarjeta": "plana",
                "tamano": "grande", "letra": "elegante", "distribucion": "cuadricula"}},
    {"id": "artesanal", "nombre": "Artesanal", "descripcion": "Hecho a mano: natural y cercano",
     "diseno": {"color": "#15803D", "fondo": "claro", "esquinas": "redondas", "tarjeta": "borde",
                "tamano": "mediano", "letra": "dulce", "distribucion": "cuadricula"}},
    {"id": "urbano", "nombre": "Urbano", "descripcion": "Llamativo, para marcas jóvenes",
     "diseno": {"color": "#EAB308", "fondo": "oscuro", "esquinas": "rectas", "tarjeta": "borde",
                "tamano": "chico", "letra": "urbana", "distribucion": "cuadricula"}},
]


def tema(id_tema: str) -> dict | None:
    return next((t for t in TEMAS if t["id"] == id_tema), None)


def opciones() -> dict:
    return {"temas": TEMAS, "fondos": FONDOS, "esquinas": ESQUINAS, "tarjetas": TARJETAS,
            "tamanos": TAMANOS, "letras": LETRAS, "distribuciones": DISTRIBUCIONES}

"""Datos de prueba: se crean al arrancar si el almacén está vacío (ver CONTRATO.md)."""

from datetime import datetime

from app.core.config import ZONA
from app.core.seguridad import cifrar_clave
from app.db.almacen import Almacen

CLAVE_DE_PRUEBA = "1234"


def sembrar(almacen: Almacen) -> None:
    with almacen.transaccion() as db:
        # Valor de respaldo hasta que responda el BCV (se actualiza sola al arrancar).
        db["tasa"] = {"bsPorUsd": 939.3233, "actualizadaEn": datetime.now(ZONA).isoformat(),
                      "modo": "automatica", "fuente": "respaldo"}

        for uid, nombre, usuario, rol, stand in [
            ("u-admin", "Organización de la feria", "admin", "organizador", None),
            ("u-arepas", "Carmen Rivas", "arepas", "emprendedor", "st-arepas"),
            ("u-cafe", "Luis Méndez", "cafe", "emprendedor", "st-cafe"),
        ]:
            db["usuarios"][uid] = {
                "id": uid, "nombre": nombre, "usuario": usuario, "rol": rol,
                "standId": stand, "clave": cifrar_clave(CLAVE_DE_PRUEBA),
            }

        db["stands"]["st-arepas"] = {"id": "st-arepas", "nombre": "Arepas Doña Carmen", "emprendedor": "Carmen Rivas"}
        db["stands"]["st-cafe"] = {"id": "st-cafe", "nombre": "Café de la Montaña", "emprendedor": "Luis Méndez"}

        for pid, stand, nombre, precio, stock, emoji in [
            ("p-reina", "st-arepas", "Arepa reina pepiada", 3.5, 20, "🫓"),
            ("p-pabellon", "st-arepas", "Arepa pabellón", 4.0, 15, "🫓"),
            ("p-tequenos", "st-arepas", "Tequeños (6)", 2.5, 30, "🧀"),
            ("p-malta", "st-arepas", "Malta", 1.0, 24, "🥤"),
            ("p-guayoyo", "st-cafe", "Guayoyo", 1.0, 50, "☕"),
            ("p-marron", "st-cafe", "Marrón grande", 1.5, 40, "☕"),
            ("p-golfeado", "st-cafe", "Golfeado", 2.0, 12, "🥐"),
            ("p-torta", "st-cafe", "Última torta de chocolate", 3.0, 1, "🍰"),
        ]:
            db["productos"][pid] = {
                "id": pid, "standId": stand, "nombre": nombre,
                "precioUsd": precio, "stock": stock, "emoji": emoji, "precios": {}, "stockMinimo": 3,
            }

        # Una lista de precios de ejemplo: al mayor, más barato.
        db["listas"]["l-mayor"] = {"id": "l-mayor", "standId": "st-arepas", "nombre": "Mayor", "base": False}
        db["productos"]["p-tequenos"]["precios"]["l-mayor"] = 2.0
        db["productos"]["p-malta"]["precios"]["l-mayor"] = 0.8

        # Catálogos web personalizados de ejemplo (lo que se ve al escanear el QR).
        db["catalogos_web"]["st-arepas"] = {
            "eslogan": "Las arepas de la abuela, en plena feria",
            "logo": "🫓", "whatsapp": "584141234567", "pedidosPorWhatsapp": True,
            "redes": {"instagram": "arepasdonacarmen"},
            "diseno": {"tema": "sabor"},
            "destacados": ["p-reina"], "destacadosTitulo": "La favorita",
            "descripciones": {"p-reina": "Pollo, aguacate y mayonesa casera."},
        }
        db["catalogos_web"]["st-cafe"] = {
            "eslogan": "Café de altura, colado al momento",
            "logo": "☕", "diseno": {"tema": "cafe", "color": "#7C2D12"},
            "destacados": ["p-torta"], "destacadosTitulo": "Quedan pocas",
        }

        # Programas de fidelidad de ejemplo: una tarjeta de sellos que sube de nivel.
        from app.modules.fidelidad.opciones import estilo
        db["programas"]["st-arepas"] = {
            "standId": "st-arepas", "activo": True, "nombre": "Club de la Arepa",
            "diseno": {**estilo("kraft")["diseno"], "icono": "logo", "titulo": "Club de la Arepa",
                       "mensaje": "Cada arepa suma. Llena la tarjeta y sube de nivel.",
                       "condiciones": "Un sello por compra desde 3 $. Máximo 2 sellos al día."},
            "reglas": {"sellosPor": "compra", "montoPorSello": 5, "compraMinima": 3, "maximoPorDia": 2},
            "niveles": [
                {"id": "n-bronce", "nombre": "Bronce", "sellos": 5, "color": "#B45309",
                 "recompensa": {"tipo": "producto", "valor": 0, "productoId": "p-malta",
                                "titulo": "Malta de cortesía", "descripcion": "Para acompañar tu arepa."},
                 "enElCamino": [{"sello": 3, "recompensa": {"tipo": "descuento_porcentaje", "valor": 10,
                                 "productoId": None, "titulo": "10 % de descuento", "descripcion": ""}}]},
                {"id": "n-plata", "nombre": "Plata", "sellos": 8, "color": "#6B7280",
                 "recompensa": {"tipo": "producto", "valor": 0, "productoId": "p-reina",
                                "titulo": "Arepa reina pepiada de cortesía", "descripcion": ""},
                 "enElCamino": []},
                {"id": "n-oro", "nombre": "Oro", "sellos": 10, "color": "#CA8A04",
                 "recompensa": {"tipo": "descuento_porcentaje", "valor": 25, "productoId": None,
                                "titulo": "25 % en tu compra", "descripcion": "Cliente de oro."},
                 "enElCamino": [{"sello": 5, "recompensa": {"tipo": "personalizada", "valor": 0,
                                 "productoId": None, "titulo": "Tequeños extra",
                                 "descripcion": "Una ración de tequeños de la casa."}}]},
            ],
            "alTerminar": "repetir_ultimo",
        }
        db["programas"]["st-cafe"] = {
            "standId": "st-cafe", "activo": True, "nombre": "Café frecuente",
            "diseno": {**estilo("noche")["diseno"], "icono": "taza", "colorSello": "#F59E0B",
                       "titulo": "Café frecuente", "mensaje": "Un sello por cada 2 $ de compra.",
                       "condiciones": "Premios para el titular de la tarjeta."},
            "reglas": {"sellosPor": "monto", "montoPorSello": 2, "compraMinima": 0, "maximoPorDia": None},
            "niveles": [
                {"id": "n-1", "nombre": "Tarjeta 1", "sellos": 6, "color": None, "enElCamino": [],
                 "recompensa": {"tipo": "producto", "valor": 0, "productoId": "p-guayoyo",
                                "titulo": "Guayoyo de cortesía", "descripcion": ""}},
                {"id": "n-2", "nombre": "Tarjeta 2", "sellos": 8, "color": None, "enElCamino": [],
                 "recompensa": {"tipo": "descuento_monto", "valor": 2, "productoId": None,
                                "titulo": "2 $ de descuento", "descripcion": ""}},
            ],
            "alTerminar": "reiniciar",
        }

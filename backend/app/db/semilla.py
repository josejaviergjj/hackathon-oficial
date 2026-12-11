"""Datos de prueba: se crean al arrancar si el almacén está vacío (ver CONTRATO.md)."""

from datetime import datetime

from app.core.config import ZONA
from app.core.seguridad import cifrar_clave
from app.db.almacen import Almacen

CLAVE_DE_PRUEBA = "1234"


def sembrar(almacen: Almacen) -> None:
    with almacen.transaccion() as db:
        # Para saber si el servidor volvió a arrancar con la semilla (ver módulo respaldo).
        db["meta"] = {"creadosEn": datetime.now(ZONA).isoformat(), "origen": "semilla"}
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

        # Cuentas con sus datos de cobro: el comprador del QR ve cómo pagar por pago móvil, Zelle o Binance.
        from app.modules.cuentas.service import asegurar_iniciales
        cobro = {
            "st-arepas": {2: ("Banesco", {"banco": "Banesco (0134)", "telefono": "04141234567", "documento": "V-12345678", "titular": "Carmen Rivas"}),
                          3: ("Zelle Carmen", {"correo": "carmen.rivas@ejemplo.com", "titular": "Carmen Rivas"}),
                          4: ("Binance", {"correo": "arepasdonacarmen@ejemplo.com", "titular": "Pay ID 123456789"})},
            "st-cafe": {2: ("Mercantil", {"banco": "Mercantil (0105)", "telefono": "04245550199", "documento": "V-9876543", "titular": "Luis Méndez"}),
                        3: ("Zelle Luis", {"correo": "luis.mendez@ejemplo.com", "titular": "Luis Méndez"})},
        }
        for stand_id, cuentas in cobro.items():
            asegurar_iniciales(db, stand_id)
            for orden, (nombre, datos) in cuentas.items():
                cuenta = db["cuentas"][f"cta-{stand_id}-{orden}"]
                cuenta["nombre"] = nombre
                cuenta["datosCobro"].update(datos)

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

        # El pasaporte de la feria: un sello por cada stand distinto donde se compra.
        from app.modules.pasaporte.opciones import estilo
        db["programas"]["feria"] = {
            "activo": True, "nombre": "Pasaporte de la feria",
            "diseno": {**estilo("kraft")["diseno"], "icono": "logo", "titulo": "Pasaporte de la feria",
                       "mensaje": "Compra en stands distintos: cada uno te pone su sello.",
                       "condiciones": "Un sello por stand en cada nivel, desde 1 $. Premios no canjeables por dinero."},
            "reglas": {"sellosPor": "stand", "compraMinima": 1},
            "niveles": [
                {"id": "n-explorador", "nombre": "Explorador", "sellos": 2, "color": "#B45309", "enElCamino": [],
                 "recompensa": {"tipo": "descuento_porcentaje", "valor": 10, "productoId": None,
                                "titulo": "10 % en tu próxima compra", "descripcion": "En cualquier stand de la feria."}},
                {"id": "n-viajero", "nombre": "Viajero", "sellos": 2, "color": "#047857",
                 "enElCamino": [{"sello": 1, "recompensa": {"tipo": "producto", "valor": 0, "productoId": "p-guayoyo",
                                 "titulo": "Guayoyo de cortesía", "descripcion": "En Café de la Montaña."}}],
                 "recompensa": {"tipo": "personalizada", "valor": 0, "productoId": None,
                                "titulo": "Entrada al sorteo de la feria",
                                "descripcion": "Participas en el sorteo de cierre. ¡Suerte!"}},
            ],
            "alTerminar": "terminar",
        }

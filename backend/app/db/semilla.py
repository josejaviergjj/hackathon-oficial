"""Datos de prueba: se crean al arrancar si el almacén está vacío (ver CONTRATO.md)."""

from datetime import datetime

from app.core.config import ZONA
from app.core.seguridad import cifrar_clave
from app.db.almacen import Almacen

CLAVE_DE_PRUEBA = "1234"
#: Sube cuando cambian los datos de prueba: un respaldo de otros datos no se restaura encima.
VERSION_SEMILLA = 3  # 3 = los 10 stands de la feria · 2 = solo los 4 primeros · 1 = Arepas y Café


def sembrar(almacen: Almacen) -> None:
    with almacen.transaccion() as db:
        # Para saber si el servidor volvió a arrancar con la semilla (ver módulo respaldo).
        db["meta"] = {"creadosEn": datetime.now(ZONA).isoformat(), "origen": "semilla", "semilla": VERSION_SEMILLA}
        # Valor de respaldo hasta que responda el BCV (se actualiza sola al arrancar).
        db["tasa"] = {"bsPorUsd": 939.3233, "actualizadaEn": datetime.now(ZONA).isoformat(),
                      "modo": "automatica", "fuente": "respaldo"}

        # Los cuatro stands de la feria. Usuario = el nombre corto del stand, clave 1234.
        STANDS = [
            ("st-gurumis", "Gurumis", "gurumis", "Muñecos y cosas tejidas a mano"),
            ("st-sugar-bloom", "Sugar Bloom", "sugarbloom", "Galletas decoradas y marquesas"),
            ("st-amazonas", "Amazonas Shop", "amazonas", "Collares y pulseras"),
            ("st-pescalo", "Pescalo", "pescalo", "Muñecos tejidos del mar"),
            ("st-klia", "Klia Accesorios", "klia", "Accesorios para todos los días"),
            ("st-dosis", "Dosis.sc", "dosis", "Accesorios con estilo"),
            ("st-mi-dulce-roros", "Mi Dulce Roros", "dulceroros", "Dulces caseros"),
            ("st-asian-makeup", "Asian Makeup", "asianmakeup", "Maquillaje y cuidado de la piel asiático"),
            ("st-ishtaradas", "Ishtaradas", "ishtaradas", "Accesorios hechos a mano"),
            ("st-videogamers", "Videogamerstachira", "videogamers", "Pósters de videojuegos"),
        ]
        db["usuarios"]["u-admin"] = {"id": "u-admin", "nombre": "Organización de la feria", "usuario": "admin",
                                     "rol": "organizador", "standId": None, "clave": cifrar_clave(CLAVE_DE_PRUEBA)}
        for stand_id, nombre, usuario, _ in STANDS:
            uid = "u-" + usuario
            db["usuarios"][uid] = {"id": uid, "nombre": nombre, "usuario": usuario, "rol": "emprendedor",
                                   "standId": stand_id, "clave": cifrar_clave(CLAVE_DE_PRUEBA)}
            db["stands"][stand_id] = {"id": stand_id, "nombre": nombre, "emprendedor": nombre}

        for pid, stand, nombre, precio, stock in [
            # Gurumis: amigurumis y tejidos
            ("p-osito", "st-gurumis", "Osito amigurumi", 12.0, 8),
            ("p-pulpo", "st-gurumis", "Pulpo reversible tejido", 8.0, 12),
            ("p-conejita", "st-gurumis", "Conejita tejida con vestido", 15.0, 5),
            ("p-llavero-tejido", "st-gurumis", "Llavero tejido", 3.0, 30),
            ("p-monedero", "st-gurumis", "Monedero tejido", 5.0, 10),
            # Sugar Bloom: galletas y marquesas
            ("p-galletas-6", "st-sugar-bloom", "Galletas decoradas (6)", 6.0, 20),
            ("p-galleta-gigante", "st-sugar-bloom", "Galleta gigante con chispas", 2.5, 25),
            ("p-caja-surtida", "st-sugar-bloom", "Caja de galletas surtidas (12)", 10.0, 10),
            ("p-marquesa-porcion", "st-sugar-bloom", "Marquesa de chocolate (porción)", 4.0, 16),
            ("p-marquesa-entera", "st-sugar-bloom", "Última marquesa entera", 18.0, 1),
            # Amazonas Shop: collares y pulseras
            ("p-collar-semillas", "st-amazonas", "Collar de semillas", 7.0, 15),
            ("p-collar-piedras", "st-amazonas", "Collar de piedras naturales", 12.0, 8),
            ("p-pulsera-cuarzo", "st-amazonas", "Pulsera de cuarzo", 5.0, 20),
            ("p-pulsera-hilo", "st-amazonas", "Pulsera tejida de hilo", 2.0, 40),
            ("p-set-amazonas", "st-amazonas", "Set collar y pulsera", 15.0, 6),
            # Pescalo: muñecos tejidos del mar
            ("p-pez", "st-pescalo", "Pez payaso tejido", 6.0, 14),
            ("p-ballena", "st-pescalo", "Ballena amigurumi", 14.0, 6),
            ("p-tiburon", "st-pescalo", "Tiburón tejido", 12.0, 7),
            ("p-estrella", "st-pescalo", "Estrella de mar tejida", 5.0, 18),
            ("p-pulpito", "st-pescalo", "Pulpito mini", 4.0, 25),
            # Klia Accesorios
            ("p-zarcillos-resina", "st-klia", "Zarcillos de resina", 5.0, 20),
            ("p-ganchos", "st-klia", "Ganchos de cabello (par)", 3.0, 30),
            ("p-pulsera-dije", "st-klia", "Pulsera con dije", 6.0, 15),
            ("p-anillo", "st-klia", "Anillo ajustable", 4.0, 25),
            ("p-scrunchie", "st-klia", "Scrunchie de satén", 2.5, 40),
            # Dosis.sc
            ("p-lentes", "st-dosis", "Lentes de sol", 10.0, 12),
            ("p-correa-celular", "st-dosis", "Correa para celular", 6.0, 20),
            ("p-gorra", "st-dosis", "Gorra bordada", 12.0, 8),
            ("p-llavero-acrilico", "st-dosis", "Llavero acrílico", 3.0, 30),
            ("p-cartera-mini", "st-dosis", "Cartera mini", 15.0, 6),
            # Mi Dulce Roros
            ("p-brownie", "st-mi-dulce-roros", "Brownie", 2.0, 30),
            ("p-cupcake", "st-mi-dulce-roros", "Cupcake", 2.5, 24),
            ("p-quesillo", "st-mi-dulce-roros", "Quesillo (porción)", 3.0, 16),
            ("p-tortica", "st-mi-dulce-roros", "Tortica de chocolate", 3.0, 20),
            ("p-dulces-criollos", "st-mi-dulce-roros", "Caja de dulces criollos", 8.0, 10),
            # Asian Makeup
            ("p-mascarilla", "st-asian-makeup", "Mascarilla facial coreana", 2.5, 40),
            ("p-tint", "st-asian-makeup", "Tint de labios", 6.0, 20),
            ("p-serum", "st-asian-makeup", "Sérum facial", 12.0, 10),
            ("p-rubor", "st-asian-makeup", "Rubor en crema", 7.0, 15),
            ("p-parches", "st-asian-makeup", "Parches para ojeras", 4.0, 25),
            # Ishtaradas
            ("p-collar-luna", "st-ishtaradas", "Collar con piedra luna", 9.0, 10),
            ("p-zarcillos-largos", "st-ishtaradas", "Zarcillos largos", 6.0, 18),
            ("p-tobillera", "st-ishtaradas", "Tobillera", 4.0, 20),
            ("p-set-anillos", "st-ishtaradas", "Set de anillos (3)", 7.0, 12),
            ("p-diadema", "st-ishtaradas", "Diadema tejida", 5.0, 14),
            # Videogamerstachira
            ("p-poster-a3", "st-videogamers", "Póster A3 de videojuego", 5.0, 30),
            ("p-poster-a2", "st-videogamers", "Póster A2 de videojuego", 8.0, 15),
            ("p-set-posters", "st-videogamers", "Set de 3 pósters A4", 6.0, 20),
            ("p-poster-personalizado", "st-videogamers", "Póster personalizado", 10.0, 10),
            ("p-stickers", "st-videogamers", "Pack de stickers gamer", 2.0, 50),
        ]:
            db["productos"][pid] = {
                "id": pid, "standId": stand, "nombre": nombre,
                "precioUsd": precio, "stock": stock, "emoji": "", "precios": {}, "stockMinimo": 3,
            }

        # Cuentas con sus datos de cobro (de ejemplo): el comprador del QR ve cómo pagar.
        from app.modules.cuentas.service import asegurar_iniciales
        cobro = {
            "st-gurumis": {2: ("Banesco", {"banco": "Banesco (0134)", "telefono": "04140000001", "documento": "V-00000001", "titular": "Gurumis"}),
                           3: ("Zelle Gurumis", {"correo": "gurumis@ejemplo.com", "titular": "Gurumis"})},
            "st-sugar-bloom": {2: ("Mercantil", {"banco": "Mercantil (0105)", "telefono": "04140000002", "documento": "V-00000002", "titular": "Sugar Bloom"}),
                               4: ("Binance", {"correo": "sugarbloom@ejemplo.com", "titular": "Pay ID 000000002"})},
            "st-amazonas": {2: ("Banco de Venezuela", {"banco": "Venezuela (0102)", "telefono": "04140000003", "documento": "V-00000003", "titular": "Amazonas Shop"}),
                            3: ("Zelle Amazonas", {"correo": "amazonasshop@ejemplo.com", "titular": "Amazonas Shop"})},
            "st-pescalo": {2: ("Provincial", {"banco": "Provincial (0108)", "telefono": "04140000004", "documento": "V-00000004", "titular": "Pescalo"})},
        }
        for n, (stand_id, nombre, banco) in enumerate((
                ("st-klia", "Klia Accesorios", "Banesco (0134)"), ("st-dosis", "Dosis.sc", "Mercantil (0105)"),
                ("st-mi-dulce-roros", "Mi Dulce Roros", "Venezuela (0102)"), ("st-asian-makeup", "Asian Makeup", "BNC (0191)"),
                ("st-ishtaradas", "Ishtaradas", "Bancamiga (0172)"), ("st-videogamers", "Videogamerstachira", "Banesco (0134)")), 5):
            cobro[stand_id] = {2: (banco.split(" (")[0], {"banco": banco, "telefono": f"04140000{n:03d}",
                                                         "documento": f"V-{n:08d}", "titular": nombre})}
        cobro["st-asian-makeup"][3] = ("Zelle Asian Makeup", {"correo": "asianmakeup@ejemplo.com", "titular": "Asian Makeup"})
        cobro["st-videogamers"][4] = ("Binance", {"correo": "videogamerstachira@ejemplo.com", "titular": "Pay ID 000000010"})
        for stand_id, cuentas in cobro.items():
            asegurar_iniciales(db, stand_id)
            for orden, (nombre, datos) in cuentas.items():
                cuenta = db["cuentas"][f"cta-{stand_id}-{orden}"]
                cuenta["nombre"] = nombre
                cuenta["datosCobro"].update(datos)

        # Una lista de precios de ejemplo: galletas al mayor.
        db["listas"]["l-mayor"] = {"id": "l-mayor", "standId": "st-sugar-bloom", "nombre": "Mayor", "base": False}
        db["productos"]["p-galletas-6"]["precios"]["l-mayor"] = 5.0
        db["productos"]["p-galleta-gigante"]["precios"]["l-mayor"] = 2.0

        # Catálogos web (lo que se ve al escanear el QR).
        for stand_id, _, _, eslogan in STANDS:
            db["catalogos_web"][stand_id] = {"eslogan": eslogan}
        db["catalogos_web"]["st-gurumis"].update({
            "redes": {"instagram": "gurumis"}, "diseno": {"tema": "artesanal", "color": "#BE185D"},
            "destacados": ["p-osito", "p-conejita"], "destacadosTitulo": "Los más queridos",
            "descripciones": {"p-osito": "Tejido a mano en algodón, relleno hipoalergénico.",
                              "p-pulpo": "Feliz de un lado, bravo del otro."}})
        db["catalogos_web"]["st-sugar-bloom"].update({
            "redes": {"instagram": "sugarbloom"}, "diseno": {"tema": "sabor", "color": "#DB2777"},
            "destacados": ["p-marquesa-entera", "p-galletas-6"], "destacadosTitulo": "Quedan pocas",
            "descripciones": {"p-marquesa-porcion": "Galleta María, crema de chocolate y mucho cariño."}})
        db["catalogos_web"]["st-amazonas"].update({
            "redes": {"instagram": "amazonasshop"}, "diseno": {"tema": "boutique", "color": "#047857"},
            "destacados": ["p-set-amazonas"], "destacadosTitulo": "Para regalar"})
        for stand_id, tema, color, destacados, titulo in (
                ("st-klia", "boutique", "#9333EA", ["p-zarcillos-resina", "p-pulsera-dije"], "Lo más pedido"),
                ("st-dosis", "urbano", "#111827", ["p-lentes", "p-gorra"], "Nuevos"),
                ("st-mi-dulce-roros", "sabor", "#EA580C", ["p-quesillo", "p-dulces-criollos"], "Recién hechos"),
                ("st-asian-makeup", "boutique", "#E11D48", ["p-serum", "p-tint"], "Favoritos de la piel"),
                ("st-ishtaradas", "artesanal", "#7C3AED", ["p-collar-luna"], "Hecho a mano"),
                ("st-videogamers", "noche", "#2563EB", ["p-poster-a2", "p-poster-personalizado"], "Para tu cuarto gamer")):
            db["catalogos_web"][stand_id].update({"diseno": {"tema": tema, "color": color},
                                                  "destacados": destacados, "destacadosTitulo": titulo})
        db["catalogos_web"]["st-pescalo"].update({
            "redes": {"instagram": "pescalo"}, "diseno": {"tema": "feria", "color": "#0369A1"},
            "destacados": ["p-ballena"], "destacadosTitulo": "Del fondo del mar"})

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
                 "enElCamino": [{"sello": 1, "recompensa": {"tipo": "producto", "valor": 0, "productoId": "p-galleta-gigante",
                                 "titulo": "Galleta gigante de cortesía", "descripcion": "En Sugar Bloom."}}],
                 "recompensa": {"tipo": "personalizada", "valor": 0, "productoId": None,
                                "titulo": "Entrada al sorteo de la feria",
                                "descripcion": "Participas en el sorteo de cierre. ¡Suerte!"}},
            ],
            "alTerminar": "terminar",
        }

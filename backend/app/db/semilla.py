"""Datos de prueba: se crean al arrancar si el almacén está vacío (ver CONTRATO.md)."""

from datetime import datetime

from app.core.config import ZONA
from app.core.seguridad import cifrar_clave
from app.db.almacen import Almacen

CLAVE_DE_PRUEBA = "1234"
#: Sube cuando cambian los datos de prueba: un respaldo de otros datos no se restaura encima.
VERSION_SEMILLA = 2  # 2 = Gurumis, Sugar Bloom, Amazonas Shop y Pescalo (1 = Arepas y Café)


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

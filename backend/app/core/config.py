"""Configuración leída de variables de entorno, con valores por defecto para local."""

import os
from datetime import timedelta, timezone

CORS_ORIGIN = [o.strip() for o in os.getenv("CORS_ORIGIN", "*").split(",") if o.strip()]
SECRETO = os.getenv("SECRETO", "secreto-de-desarrollo")
ARCHIVO_DATOS = os.getenv("ARCHIVO_DATOS", "datos.json")

# Venezuela no cambia de horario: UTC-4 fijo (evita depender de tzdata en Windows).
ZONA = timezone(timedelta(hours=-4), "VET")

# Leer la tasa del BCV sola (se apaga en las pruebas con TASA_AUTOMATICA=0).
TASA_AUTOMATICA = os.getenv("TASA_AUTOMATICA", "1") != "0"

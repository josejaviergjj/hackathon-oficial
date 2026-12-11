"""Claves con PBKDF2 (librería estándar, sin dependencias extra)."""

import hashlib
import hmac
import secrets

_VUELTAS = 120_000


def cifrar_clave(clave: str) -> str:
    sal = secrets.token_hex(16)
    huella = hashlib.pbkdf2_hmac("sha256", clave.encode(), bytes.fromhex(sal), _VUELTAS).hex()
    return f"{sal}${huella}"


def clave_correcta(clave: str, guardada: str) -> bool:
    sal, huella = guardada.split("$", 1)
    calculada = hashlib.pbkdf2_hmac("sha256", clave.encode(), bytes.fromhex(sal), _VUELTAS).hex()
    return hmac.compare_digest(calculada, huella)


# ── Tokens de sesión ─────────────────────────────────────────────────────────
# Formato: base64(json) + "." + firma HMAC. Duran varios días a propósito: si se
# va el internet, el vendedor no puede volver a iniciar sesión, así que la que
# tiene guardada en el navegador debe seguir valiendo.

import base64
import json
import time

from app.core.config import SECRETO

DURACION_TOKEN = 3 * 24 * 3600


def _b64(datos: bytes) -> str:
    return base64.urlsafe_b64encode(datos).decode().rstrip("=")


def _firmar(cuerpo: str) -> str:
    return _b64(hmac.new(SECRETO.encode(), cuerpo.encode(), hashlib.sha256).digest())


def crear_token(usuario_id: str) -> str:
    cuerpo = _b64(json.dumps({"uid": usuario_id, "exp": int(time.time()) + DURACION_TOKEN}).encode())
    return f"{cuerpo}.{_firmar(cuerpo)}"


def leer_token(token: str) -> str | None:
    """Devuelve el id del usuario, o None si el token no es válido o venció."""
    try:
        cuerpo, firma = token.split(".", 1)
        if not hmac.compare_digest(firma, _firmar(cuerpo)):
            return None
        datos = json.loads(base64.urlsafe_b64decode(cuerpo + "=" * (-len(cuerpo) % 4)))
        return datos["uid"] if datos["exp"] > time.time() else None
    except (ValueError, KeyError, json.JSONDecodeError):
        return None

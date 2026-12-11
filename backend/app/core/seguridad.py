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

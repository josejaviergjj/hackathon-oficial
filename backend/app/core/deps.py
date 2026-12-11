"""
Quién hace la petición y qué puede hacer.

    def endpoint(usuario: Usuario = Depends(usuario_actual)): ...
    def endpoint(usuario: Usuario = Depends(solo_organizador)): ...

Reglas de acceso a un stand: el organizador ve todos; el emprendedor solo el suyo.
"""

from typing import Any

from fastapi import Depends, Header

from app.core.errores import ErrorDeNegocio, SinPermiso
from app.core.seguridad import leer_token
from app.db.almacen import almacen

Usuario = dict[str, Any]


def usuario_actual(authorization: str | None = Header(default=None)) -> Usuario:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise ErrorDeNegocio("Inicia sesión para continuar.", "SIN_SESION", 401)
    uid = leer_token(authorization[7:].strip())
    with almacen.leer() as db:
        usuario = db["usuarios"].get(uid) if uid else None
    if not usuario:
        raise ErrorDeNegocio("La sesión venció o no es válida.", "SIN_SESION", 401)
    return usuario


def solo_organizador(usuario: Usuario = Depends(usuario_actual)) -> Usuario:
    if usuario["rol"] != "organizador":
        raise SinPermiso("Solo el organizador puede hacer esto.")
    return usuario


def exigir_acceso_al_stand(usuario: Usuario, stand_id: str) -> None:
    if usuario["rol"] == "organizador":
        return
    if usuario.get("standId") != stand_id:
        raise SinPermiso("Ese stand no es tuyo.")


def publico(usuario: Usuario) -> Usuario:
    """El usuario sin la clave, para devolverlo en la API."""
    return {k: v for k, v in usuario.items() if k != "clave"}

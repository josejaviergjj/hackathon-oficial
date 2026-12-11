"""
Errores de negocio.

La lógica (`service.py`) nunca devuelve códigos HTTP: lanza `ErrorDeNegocio` y
aquí se traduce a la respuesta que pide el contrato:

    { "error": "mensaje para el usuario", "codigo": "CODIGO_ESTABLE" }
"""

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException


class ErrorDeNegocio(Exception):
    def __init__(self, mensaje: str, codigo: str = "SOLICITUD_INVALIDA", estado: int = 400):
        super().__init__(mensaje)
        self.mensaje = mensaje
        self.codigo = codigo
        self.estado = estado


class NoEncontrado(ErrorDeNegocio):
    def __init__(self, que: str):
        super().__init__(f"{que} no existe.", "NO_ENCONTRADO", 404)


class SinPermiso(ErrorDeNegocio):
    def __init__(self, mensaje: str = "No tienes permiso para esto."):
        super().__init__(mensaje, "SIN_PERMISO", 403)


def _respuesta(estado: int, mensaje: str, codigo: str) -> JSONResponse:
    return JSONResponse(status_code=estado, content={"error": mensaje, "codigo": codigo})


#: Nombres legibles de los campos que más ve el comprador o el cajero.
_CAMPOS = {"referencia": "La referencia", "monto": "El monto", "nombre": "El nombre", "telefono": "El teléfono",
           "cantidad": "La cantidad", "clave": "La clave", "usuario": "El usuario", "banco": "El banco",
           "captura": "La captura", "nota": "La nota", "precioUsd": "El precio", "stock": "El stock"}


def mensaje_de_validacion(error: dict) -> str:
    """Un error de validación en español y con el campo en palabras: «La referencia debe tener al menos 4 caracteres.»"""
    loc = [str(p) for p in error.get("loc", []) if p != "body"]
    clave = next((p for p in reversed(loc) if not p.isdigit()), "")
    campo = _CAMPOS.get(clave, f"El campo «{clave}»" if clave else "Un dato")
    tipo, ctx = error.get("type", ""), error.get("ctx") or {}
    if tipo == "string_too_short":
        n = ctx.get("min_length")
        return f"{campo} debe tener al menos {n} caracteres." if n != 1 else f"{campo} no puede estar vacío."
    if tipo == "string_too_long":
        return f"{campo} puede tener como máximo {ctx.get('max_length')} caracteres."
    if tipo == "missing":
        return f"Falta {campo[0].lower() + campo[1:]}."
    if tipo in ("greater_than", "greater_than_equal"):
        limite = ctx.get("gt", ctx.get("ge"))
        return f"{campo} debe ser mayor que {limite}." if tipo == "greater_than" else f"{campo} debe ser al menos {limite}."
    if tipo in ("less_than", "less_than_equal"):
        return f"{campo} es demasiado grande."
    if tipo.startswith(("float", "int", "decimal")):
        return f"{campo} debe ser un número."
    if tipo == "string_pattern_mismatch":
        return f"{campo} tiene un formato que no se reconoce."
    if tipo in ("literal_error", "enum"):
        return f"{campo} no es una opción válida."
    return f"{campo} no es válido."


def registrar_manejadores(app: FastAPI) -> None:
    @app.exception_handler(ErrorDeNegocio)
    async def _negocio(_: Request, exc: ErrorDeNegocio):
        return _respuesta(exc.estado, exc.mensaje, exc.codigo)

    @app.exception_handler(RequestValidationError)
    async def _validacion(_: Request, exc: RequestValidationError):
        primero = exc.errors()[0] if exc.errors() else {}
        return _respuesta(400, mensaje_de_validacion(primero), "DATOS_INVALIDOS")

    @app.exception_handler(HTTPException)
    async def _http(_: Request, exc: HTTPException):
        return _respuesta(exc.status_code, str(exc.detail), "HTTP_" + str(exc.status_code))

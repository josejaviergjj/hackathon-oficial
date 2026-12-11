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


def registrar_manejadores(app: FastAPI) -> None:
    @app.exception_handler(ErrorDeNegocio)
    async def _negocio(_: Request, exc: ErrorDeNegocio):
        return _respuesta(exc.estado, exc.mensaje, exc.codigo)

    @app.exception_handler(RequestValidationError)
    async def _validacion(_: Request, exc: RequestValidationError):
        primero = exc.errors()[0] if exc.errors() else {}
        campo = ".".join(str(p) for p in primero.get("loc", []) if p != "body")
        detalle = primero.get("msg", "dato inválido")
        return _respuesta(400, f"Dato inválido en '{campo}': {detalle}", "DATOS_INVALIDOS")

    @app.exception_handler(HTTPException)
    async def _http(_: Request, exc: HTTPException):
        return _respuesta(exc.status_code, str(exc.detail), "HTTP_" + str(exc.status_code))

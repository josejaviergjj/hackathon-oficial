from typing import Literal

from pydantic import BaseModel, Field


class Cliente(BaseModel):
    nombre: str = Field(min_length=1, max_length=40)
    telefono: str | None = Field(default=None, max_length=20)


class ItemPedido(BaseModel):
    productoId: str
    cantidad: int = Field(gt=0, le=50)


class PedidoIn(BaseModel):
    cliente: Cliente
    items: list[ItemPedido] = Field(min_length=1, max_length=20)
    nota: str | None = Field(default=None, max_length=200)


class CambioDeEstado(BaseModel):
    estado: Literal["aceptado", "listo", "cancelado"]

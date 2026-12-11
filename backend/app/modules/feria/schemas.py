from pydantic import BaseModel, Field

from app.modules.pedidos.schemas import Cliente, ItemPedido


class PedidoFeriaIn(BaseModel):
    cliente: Cliente
    items: list[ItemPedido] = Field(min_length=1, max_length=40, description="Productos de cualquier stand")
    nota: str | None = Field(default=None, max_length=200)


class FeriaIn(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=60)
    eslogan: str | None = Field(default=None, max_length=120)
    descripcion: str | None = Field(default=None, max_length=500)
    lugar: str | None = Field(default=None, max_length=120)
    horario: str | None = Field(default=None, max_length=60)
    logo: str | None = Field(default=None, max_length=300_000, description="URL o data:image/…")
    color: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")

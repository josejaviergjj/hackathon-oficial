from pydantic import BaseModel, Field


class ProductoIn(BaseModel):
    nombre: str = Field(min_length=1, max_length=60)
    precioUsd: float = Field(gt=0, description="Precio base (lista Detal) en USD")
    stock: int = Field(ge=0)
    emoji: str = Field(default="🛍️", max_length=8)
    precios: dict[str, float] = Field(default_factory=dict, description="{listaId: precio en USD}")


class ProductoCambios(BaseModel):
    nombre: str | None = Field(default=None, min_length=1, max_length=60)
    precioUsd: float | None = Field(default=None, gt=0)
    stock: int | None = Field(default=None, ge=0)
    emoji: str | None = Field(default=None, max_length=8)
    # {listaId: precio}. Un valor null quita el precio de esa lista (vuelve al base).
    precios: dict[str, float | None] | None = None

from pydantic import BaseModel, Field


class Montos(BaseModel):
    USD: float = Field(default=0, ge=0)
    BS: float = Field(default=0, ge=0)


class AbrirIn(BaseModel):
    fondo: Montos = Field(default_factory=Montos)


class CerrarIn(BaseModel):
    contado: Montos
    nota: str | None = Field(default=None, max_length=200)

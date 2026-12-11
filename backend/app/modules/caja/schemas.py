from typing import Annotated

from pydantic import BaseModel, Field, StringConstraints, field_validator

Codigo = Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, min_length=2, max_length=6)]


def _sin_negativos(montos: dict[str, float]) -> dict[str, float]:
    if any(x < 0 for x in montos.values()):
        raise ValueError("Los montos no pueden ser negativos")
    return montos


class AbrirIn(BaseModel):
    fondo: dict[Codigo, float] = Field(default_factory=dict, description='Por moneda: {"USD": 10, "BS": 2000, "EUR": 5}')

    _fondo = field_validator("fondo")(_sin_negativos)


class CerrarIn(BaseModel):
    contado: dict[Codigo, float] = Field(description="Lo que hay en el cajón, por moneda (lo que no venga cuenta 0)")
    nota: str | None = Field(default=None, max_length=200)

    _contado = field_validator("contado")(_sin_negativos)

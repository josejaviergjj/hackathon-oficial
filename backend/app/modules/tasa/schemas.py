from pydantic import BaseModel, Field


class TasaIn(BaseModel):
    bsPorUsd: float = Field(gt=0, description="Bolívares por 1 USD (fija la tasa a mano)")

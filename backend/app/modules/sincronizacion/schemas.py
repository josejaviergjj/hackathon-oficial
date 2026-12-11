from pydantic import BaseModel, Field

from app.modules.ventas.schemas import VentaNueva


class LoteIn(BaseModel):
    ventas: list[VentaNueva] = Field(max_length=500)

from typing import Any

from pydantic import BaseModel, Field

from app.modules.ventas.schemas import VentaNueva


class LoteIn(BaseModel):
    # Se validan una por una en el servicio: una venta mala sale "rechazada" y no tumba el lote.
    ventas: list[Any] = Field(max_length=500)
    dispositivoId: str | None = Field(default=None, max_length=64, description="El mismo del latido: así el panel sabe qué caja subió")

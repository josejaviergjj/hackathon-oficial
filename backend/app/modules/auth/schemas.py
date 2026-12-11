from pydantic import BaseModel, Field


class LoginIn(BaseModel):
    usuario: str = Field(min_length=1)
    clave: str = Field(min_length=1)

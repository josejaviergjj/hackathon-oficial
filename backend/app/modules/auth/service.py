from app.core.deps import publico
from app.core.errores import ErrorDeNegocio
from app.core.seguridad import clave_correcta, crear_token
from app.db.almacen import almacen


def iniciar_sesion(usuario: str, clave: str) -> dict:
    nombre = usuario.strip().lower()
    with almacen.leer() as db:
        encontrado = next((u for u in db["usuarios"].values() if u["usuario"] == nombre), None)
    if not encontrado or not clave_correcta(clave, encontrado["clave"]):
        raise ErrorDeNegocio("Usuario o clave incorrectos.", "CREDENCIALES", 401)
    return {"token": crear_token(encontrado["id"]), "usuario": publico(encontrado)}

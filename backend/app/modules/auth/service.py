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


def entrar_como_stand(stand_id: str) -> dict:
    """El organizador entra a la caja de un stand como si fuera su dueño (para ayudarlo o revisar)."""
    with almacen.leer() as db:
        if stand_id not in db["stands"]:
            raise ErrorDeNegocio("Ese stand no existe.", "NO_ENCONTRADO", 404)
        dueno = next((u for u in db["usuarios"].values()
                      if u["rol"] == "emprendedor" and u.get("standId") == stand_id), None)
    if not dueno:
        raise ErrorDeNegocio("Ese stand no tiene usuario.", "SIN_USUARIO", 404)
    return {"token": crear_token(dueno["id"]), "usuario": publico(dueno)}

# Contrato frontend ↔ backend

Fuente de verdad de la API. El frontend programa contra esto (con datos falsos
mientras el backend no esté listo) y el backend lo implementa tal cual.
Cualquier cambio: commit con prefijo `contrato:` + línea en ESTADO.md.

- URL base en local: `http://localhost:3001/api`
- Formato: JSON. Errores siempre como `{ "error": "mensaje" }` con su código HTTP.

## Endpoints

<!-- Plantilla. Copiar un bloque por endpoint. -->

### GET /api/health
Comprueba que el backend está vivo.

Respuesta 200:
```json
{ "ok": true }
```

### (ejemplo) POST /api/items
Body:
```json
{ "nombre": "string" }
```
Respuesta 201:
```json
{ "id": "string", "nombre": "string", "creadoEn": "ISO-8601" }
```

## Tipos compartidos
<!-- Si usan TypeScript, también pueden vivir en /shared/types.ts -->

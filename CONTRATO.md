# Contrato frontend ↔ backend — Caja de feria (ventas por stand)

Fuente de verdad de la API. El frontend programa contra esto (con datos falsos
mientras el backend no esté listo) y el backend lo implementa tal cual.
Cualquier cambio: commit con prefijo `contrato:` + línea en ESTADO.md.

- URL base en local: `http://localhost:3001/api` · publicada: `https://hackathon-backend-ln8b.onrender.com/api`
- Formato: JSON. Errores siempre `{ "error": "mensaje legible", "codigo": "CODIGO" }` con su código HTTP.
- Rutas con 🔒 piden cabecera `Authorization: Bearer <token>`.
- Fechas en ISO-8601. Días como `YYYY-MM-DD` (hora de Venezuela).

## Reglas de dinero (las mismas en front y back)

- **Los precios se guardan en USD.** El precio en Bs = `precioUsd × tasa`.
- **Tasa del día** = bolívares por 1 USD. **Se lee sola del BCV** (al arrancar y cada hora,
  comparando dos fuentes). El organizador puede fijarla a mano y luego volver a automática.
- **Listas de precios:** cada stand puede tener listas como "Mayor" o "Estudiante" (máx. 8).
  La lista `base` ("Detal") es el `precioUsd` del producto. Precio de un producto en una
  lista = `producto.precios[listaId]` si existe, si no `precioUsd`. En la caja se elige la
  lista antes de cobrar y la venta manda `listaId`.
- **Cada venta congela la tasa** con la que se cobró: si mañana cambia, la venta de hoy no cambia.
- Redondeo: USD y Bs a 2 decimales. Tolerancia al comparar: 0,01 USD.
- **Cuenta que siempre debe cerrar:**
  `Σ pagos (en USD) − Σ vuelto (en USD) = totalUsd` (± 0,01)
  donde un monto en Bs pasa a USD dividiendo entre la tasa de la venta.
- **Vuelto mixto:** el vuelto puede darse en USD, en Bs o en las dos. En la pantalla
  el cajero escribe todas las partes menos la última, y la última se calcula sola
  como lo que falta. Ejemplo con tasa 50: total 7,50 $, paga con un billete de 10 $
  → sobran 2,50 $ → da 2 $ + 25,00 Bs.
- **Solo da vuelto el efectivo** (USD o Bs). El pago móvil no da vuelto.
- **Métodos de pago:** vienen de `GET /config` (no los fijes en el código: así se
  pueden añadir más si cambian las reglas).

| metodo | moneda | da vuelto | pide referencia |
|---|---|---|---|
| `efectivo_bs` | BS | sí | no |
| `divisas` (efectivo USD) | USD | sí | no |
| `pago_movil` | BS | no | **sí** (número de referencia) |

## Sin internet (el giro de las 12:30)

1. **Cada venta lleva un `id` que crea el dispositivo** (`crypto.randomUUID()`) en el
   momento de vender. Ese id es la clave para no duplicar: si llega dos veces, se
   guarda una sola.
2. El front guarda en el navegador (localStorage/IndexedDB) la sesión, la tasa, el
   catálogo de su stand y la **cola de ventas pendientes**.
3. Sin conexión se sigue vendiendo: la venta va a la cola, se descuenta el stock
   **local** y un producto con stock local 0 no se puede vender (no se vende dos
   veces el último).
4. Al volver la conexión: `POST /ventas/sincronizar` con toda la cola. El backend
   contesta venta por venta: `creada`, `ya_existia` (no se duplica, para el front es
   éxito) o `rechazada` (p. ej. otro dispositivo vendió el último: `SIN_STOCK`).
   Las rechazadas se le muestran al vendedor; nunca se pierden en silencio.
5. Se usa la tasa guardada en el dispositivo; cada venta manda la tasa con la que se cobró.
6. Para la demo: un interruptor "Simular sin internet" en el front que fuerza el modo
   sin conexión (más seguro que apagar el wifi en vivo).

## Usuarios de prueba (los crea el backend al arrancar)

| usuario | clave | rol | stand |
|---|---|---|---|
| `admin` | `1234` | organizador | — |
| `arepas` | `1234` | emprendedor | `st-arepas` |
| `cafe` | `1234` | emprendedor | `st-cafe` |

## Tipos

```ts
type Rol = "organizador" | "emprendedor";
type Moneda = "USD" | "BS";

interface Usuario { id: string; nombre: string; usuario: string; rol: Rol; standId: string | null }
interface Stand { id: string; nombre: string; emprendedor: string }
interface Producto { id: string; standId: string; nombre: string; precioUsd: number; stock: number; emoji: string;
  precios: Record<string, number>;                         // {listaId: precio USD}
  stockMinimo: number }                                    // aviso de stock bajo si stock <= stockMinimo (por defecto 3)                       // {listaId: precio USD}
interface ListaPrecios { id: string; nombre: string; base: boolean; standId?: string } // la base tiene id "base"
interface Tasa { bsPorUsd: number; actualizadaEn: string; modo: "automatica" | "manual"; fuente: string }

interface ItemVenta { productoId: string; cantidad: number }              // lo que manda el front
interface LineaVenta { productoId: string; nombre: string; precioUsd: number; cantidad: number; subtotalUsd: number } // lo que guarda el back (congelado)
interface Pago { metodo: string; moneda: Moneda; monto: number; referencia?: string }
interface ParteVuelto { moneda: Moneda; monto: number }

interface VentaNueva {
  id: string;            // UUID creado en el dispositivo
  standId: string;
  hechaEn: string;       // hora del dispositivo al vender
  tasa: number;          // tasa con la que se cobró
  listaId?: string;      // lista de precios usada (por defecto "base")
  items: ItemVenta[];
  pagos: Pago[];
  vuelto: ParteVuelto[]; // [] si no hay vuelto
  sinConexion: boolean;  // true si se hizo sin internet
  pedidoId?: string;     // si se cobra un pedido hecho desde el QR
}

interface Venta extends Omit<VentaNueva, "items"> {
  lineas: LineaVenta[];
  totalUsd: number;
  totalBs: number;
  vendedorId: string;
  recibidaEn: string;    // hora del servidor
  alertas: string[];     // p. ej. ["PAGO_MOVIL_REPETIDO"]
  anulada: null | { en: string; por: string; motivo: string };
}
```

## Endpoints

### GET /api/health
Respuesta 200: `{ "ok": true }`

### GET /api/config
Lo que puede cambiar sin tocar el código.
```json
{
  "monedas": ["USD", "BS"],
  "metodosPago": [
    { "id": "efectivo_bs", "nombre": "Efectivo Bs", "moneda": "BS", "daVuelto": true, "pideReferencia": false },
    { "id": "divisas", "nombre": "Divisas ($)", "moneda": "USD", "daVuelto": true, "pideReferencia": false },
    { "id": "pago_movil", "nombre": "Pago móvil", "moneda": "BS", "daVuelto": false, "pideReferencia": true }
  ]
}
```

### POST /api/auth/login
Body: `{ "usuario": "arepas", "clave": "1234" }`
200: `{ "token": "string", "usuario": Usuario }` · 401 `CREDENCIALES`

### GET /api/auth/yo 🔒
200: `Usuario`

### GET /api/tasa
200: `Tasa`

### PUT /api/tasa 🔒 (organizador)
Fija la tasa a mano (pasa a `modo: "manual"` y deja de actualizarse sola).
Body: `{ "bsPorUsd": 950 }` → 200: `Tasa`

### POST /api/tasa/automatica 🔒 (organizador)
Vuelve a leer la tasa del BCV y la deja en automática. → 200: `Tasa`

### GET /api/stands 🔒
Organizador: todos. Emprendedor: solo el suyo. 200: `Stand[]`

### POST /api/stands 🔒 (organizador)
Crea el stand y su usuario emprendedor (clave por defecto `1234`).
Body: `{ "nombre": "Tequeños Ana", "usuario": "ana" }` → 201: `Stand`

### GET /api/stands/:standId 🔒
200: `Stand`

### GET /api/stands/:standId/listas 🔒
200: `ListaPrecios[]` (la primera siempre es `{ "id": "base", "nombre": "Detal", "base": true }`)

### POST /api/stands/:standId/listas 🔒 (dueño del stand u organizador)
Body: `{ "nombre": "Mayor" }` → 201: `ListaPrecios` · 409 `LISTA_REPETIDA` · 400 `DEMASIADAS_LISTAS`

### DELETE /api/listas/:id 🔒
204 (los precios de esa lista se borran de los productos)

### GET /api/stands/:standId/productos 🔒
200: `Producto[]`

### POST /api/stands/:standId/productos 🔒 (dueño del stand u organizador)
Body: `{ "nombre": "Arepa reina", "precioUsd": 3.5, "stock": 20, "emoji": "🫓", "precios": { "l-mayor": 3 } }` → 201: `Producto`

### PATCH /api/productos/:id 🔒
Body con cualquiera de: `nombre`, `precioUsd`, `stock`, `emoji`, `precios`
(`{ "l-mayor": 3 }` pone ese precio; `{ "l-mayor": null }` lo quita) → 200: `Producto`

### DELETE /api/productos/:id 🔒
204

### POST /api/ventas 🔒
Body: `VentaNueva`. **Idempotente por `id`.**
- 201: `Venta` (creada) · 200: `Venta` (ese id ya existía, no se duplica)
- 409 `SIN_STOCK` · 409 `PAGO_MOVIL_REPETIDO` (esa referencia ya se usó) ·
  400 `PAGO_NO_CUADRA` (la cuenta de pagos − vuelto no da el total) · 400 `VUELTO_INVALIDO`
- El stock baja en la misma operación.

### POST /api/ventas/sincronizar 🔒
Sube la cola de ventas hechas sin internet. Se procesan por `hechaEn`.
Body: `{ "ventas": VentaNueva[] }`
200:
```json
{
  "resultados": [
    { "id": "uuid-1", "estado": "creada" },
    { "id": "uuid-2", "estado": "ya_existia" },
    { "id": "uuid-3", "estado": "rechazada", "codigo": "SIN_STOCK", "error": "Ya no quedan Arepa reina" }
  ],
  "productos": [ /* Producto[] del stand ya actualizados, para refrescar el stock local */ ]
}
```
Un pago móvil repetido que llega por sincronización NO se rechaza (la venta ya se
hizo en la calle): se guarda con `alertas: ["PAGO_MOVIL_REPETIDO"]` y lo ve el organizador.

### GET /api/ventas?standId=&fecha= 🔒
200: `Venta[]` (más reciente primero)

### GET /api/reportes/stand/:standId?fecha=YYYY-MM-DD 🔒
Reporte del día de un stand (si no hay fecha, hoy).
```json
{
  "standId": "st-arepas", "nombre": "Arepas Doña Carmen", "fecha": "2026-12-11",
  "cantidadVentas": 12, "totalUsd": 48.5, "totalBs": 2546.25,
  "porMetodo": [ { "metodo": "divisas", "moneda": "USD", "monto": 30 }, { "metodo": "pago_movil", "moneda": "BS", "monto": 900 } ],
  "vueltoEntregado": { "USD": 4, "BS": 150 },
  "efectivoEnCaja": { "USD": 26, "BS": 400 },
  "productos": [ { "productoId": "p1", "nombre": "Arepa reina", "cantidad": 8, "totalUsd": 28 } ],
  "ventasSinConexion": 3,
  "alertas": [ { "ventaId": "uuid", "codigo": "PAGO_MOVIL_REPETIDO", "detalle": "Referencia 123456" } ]
}
```

### GET /api/reportes/general?fecha=YYYY-MM-DD 🔒 (organizador)
```json
{
  "fecha": "2026-12-11", "tasa": 52.5,
  "cantidadVentas": 40, "totalUsd": 180, "totalBs": 9450,
  "porMetodo": [ ... ], "efectivoEnCaja": { "USD": 0, "BS": 0 },
  "stands": [ { "standId": "st-arepas", "nombre": "...", "cantidadVentas": 12, "totalUsd": 48.5 } ],
  "alertas": [ ... ]
}
```

### GET /api/catalogo-web/temas  (sin login)
Temas y opciones para el editor del catálogo:
```json
{
  "temas": [ { "id": "sabor", "nombre": "Sabor", "descripcion": "Para comida…",
               "diseno": { "color": "#DC2626", "fondo": "claro", "esquinas": "suaves", "tarjeta": "sombra",
                           "tamano": "grande", "letra": "letrero", "distribucion": "cuadricula" } } ],
  "fondos": ["claro","oscuro"], "esquinas": ["rectas","suaves","redondas"], "tarjetas": ["borde","sombra","plana"],
  "tamanos": ["grande","mediano","chico"], "distribuciones": ["cuadricula","lista"],
  "letras": ["moderna","elegante","amigable","clasica","urbana","dulce","geometrica","letrero"]
}
```
Temas: feria, sabor, cafe, noche, boutique, artesanal, urbano.

### GET /api/stands/:standId/catalogo-web 🔒
La personalización del catálogo del stand (`CatalogoWeb`):
```ts
interface CatalogoWeb {
  standId: string; publicado: boolean;
  titulo: string; eslogan: string | null; descripcion: string | null;
  logo: string | null;        // emoji o URL de imagen
  portada: string | null;     // URL de imagen
  whatsapp: string | null;    // solo dígitos, p. ej. "584141234567"
  redes: { instagram?: string; tiktok?: string; facebook?: string };
  diseno: { tema: string; color?: string; fondo?: string; esquinas?: string; tarjeta?: string;
            tamano?: string; letra?: string; distribucion?: string };   // lo que el stand cambió
  disenoFinal: { tema, color, fondo, esquinas, tarjeta, tamano, letra, distribucion }; // tema + cambios: USAR ESTE para pintar
  listaId: string;            // lista de precios que muestra el catálogo ("base" = Detal)
  monedas: ("USD" | "BS")[];  // qué precios mostrar
  mostrarAgotados: boolean; pedidosPorWhatsapp: boolean;
  destacados: string[]; destacadosTitulo: string;   // ids de producto destacados
  ocultos: string[];                                // ids que no salen
  descripciones: Record<string, string>;            // {productoId: texto del catálogo}
}
```

### PATCH /api/stands/:standId/catalogo-web 🔒 (dueño del stand u organizador)
Body: cualquier campo de `CatalogoWeb` (menos `standId` y `disenoFinal`). Se guarda solo lo que llega;
`diseno` y `redes` se mezclan con lo que había. Ejemplo:
`{ "diseno": { "tema": "noche", "color": "#22C55E" }, "eslogan": "…", "destacados": ["p-reina"] }`
→ 200: `CatalogoWeb` · 400 `TEMA_INVALIDO` / `LISTA_INVALIDA` / `PRODUCTO_INVALIDO` / `DATOS_INVALIDOS`

### GET /api/publico/stands/:standId/catalogo  (sin login — para el QR)
Ya trae la personalización. Precio y stock siempre al día (se leen del producto).
Destacados primero, agotados al final (o fuera si `mostrarAgotados` es false), ocultos no salen.
```json
{
  "stand": { "id": "st-arepas", "nombre": "Arepas Doña Carmen" },
  "tasa": 939.32,
  "personalizacion": { "titulo": "…", "eslogan": "…", "logo": "🫓", "portada": null, "whatsapp": "584141234567",
                       "redes": { "instagram": "arepasdonacarmen" }, "disenoFinal": { … }, "listaId": "base",
                       "monedas": ["USD","BS"], "mostrarAgotados": true, "pedidosPorWhatsapp": true,
                       "destacadosTitulo": "La favorita" },
  "productos": [ { "id": "p-reina", "nombre": "Arepa reina pepiada", "emoji": "🫓",
                   "descripcion": "Pollo, aguacate y mayonesa casera.", "precioUsd": 3.5, "precioBs": 3287.63,
                   "disponible": true, "destacado": true } ]
}
```
404 `CATALOGO_NO_PUBLICADO` si el stand lo apagó. Si `pedidosPorWhatsapp`, el carrito del comprador
abre `https://wa.me/<whatsapp>?text=<pedido>`.
El QR del stand apunta a `https://hackathon-oficial.vercel.app/c/<standId>`.

## Funciones nuevas (tarde)

Las cuatro necesitan internet (no van a la cola sin conexión): si no hay red, el
botón se muestra deshabilitado con "Necesita internet".

### Caja: apertura y cierre

```ts
interface SesionCaja {
  id: string; standId: string;
  abiertaEn: string; abiertaPor: string;
  fondo: { USD: number; BS: number };          // efectivo con el que se abrió (para dar vuelto)
  esperado: { USD: number; BS: number };       // fondo + efectivo cobrado − vuelto dado (al momento)
  cantidadVentas: number;
  cerradaEn: string | null;
  contado: { USD: number; BS: number } | null; // lo que contó al cerrar
  diferencia: { USD: number; BS: number } | null; // contado − esperado (negativo = falta dinero)
  nota: string | null;
}
```
Vender NO exige caja abierta (para no trabar el modo sin internet). Las ventas
cuentan en la sesión si su `hechaEn` está entre `abiertaEn` y `cerradaEn`.

- `GET /api/stands/:standId/caja` 🔒 → `{ "abierta": SesionCaja | null, "cerradas": SesionCaja[] }` (cerradas de hoy)
- `POST /api/stands/:standId/caja/abrir` 🔒 Body `{ "fondo": { "USD": 5, "BS": 2000 } }` → 201 `SesionCaja` · 409 `CAJA_YA_ABIERTA`
- `POST /api/stands/:standId/caja/cerrar` 🔒 Body `{ "contado": { "USD": 12, "BS": 3500 }, "nota": "…" }` → 200 `SesionCaja` (con `diferencia`) · 409 `CAJA_CERRADA`
- El reporte del stand añade `"caja": SesionCaja | null` (la abierta, o la última cerrada de ese día).

### Stock bajo

- `Producto.stockMinimo` (se puede mandar en POST/PATCH de productos; por defecto 3).
- Los reportes (por stand y general) añaden `"stockBajo": [ { "productoId", "standId", "nombre", "stock", "stockMinimo" } ]`.
- En la caja y el inventario: etiqueta "Quedan 2" en naranja si `stock <= stockMinimo`, "Agotado" si 0.

### Anular una venta

- `POST /api/ventas/:id/anular` 🔒 (dueño del stand u organizador) Body `{ "motivo": "Se equivocó de producto" }`
  → 200 `Venta` con `anulada` lleno. **Devuelve el stock.** Si ya estaba anulada, 200 igual (no repone dos veces).
- Las anuladas siguen en `GET /ventas` (con `anulada`) pero NO suman en los reportes.
  Los reportes añaden `"ventasAnuladas": n`.

### Pedidos desde el catálogo del QR

El comprador arma su pedido en `/c/<standId>`, le llega a la caja del stand y el
vendedor lo cobra como una venta normal.

```ts
type EstadoPedido = "pendiente" | "aceptado" | "listo" | "cobrado" | "cancelado";
interface Pedido {
  id: string; numero: string;            // número corto para llamar al cliente, p. ej. "A-007"
  standId: string; estado: EstadoPedido;
  cliente: { nombre: string; telefono: string | null };
  nota: string | null;
  lineas: LineaVenta[];                  // precios del momento del pedido (informativos)
  totalUsd: number; totalBs: number;
  creadoEn: string; actualizadoEn: string;
  ventaId: string | null;                // al cobrarlo
}
```
- `POST /api/publico/stands/:standId/pedidos` (sin login)
  Body `{ "cliente": { "nombre": "Ana", "telefono": "04141234567" }, "items": [ { "productoId": "p-reina", "cantidad": 2 } ], "nota": "sin cebolla" }`
  → 201 `Pedido` · 409 `SIN_STOCK` · 404 `CATALOGO_NO_PUBLICADO`
- `GET /api/publico/pedidos/:id` (sin login) → `Pedido` (el comprador ve su número y estado; refrescar cada 5-10 s)
- `GET /api/stands/:standId/pedidos?estado=pendiente` 🔒 → `Pedido[]` (más antiguos primero; la caja refresca cada 10 s y muestra "Pedidos (n)")
- `PATCH /api/pedidos/:id` 🔒 Body `{ "estado": "aceptado" | "listo" | "cancelado" }` → 200 `Pedido` · 409 `PEDIDO_CERRADO` si ya está cobrado o cancelado
- **Cobrar:** la caja carga las líneas del pedido en el carrito y hace el `POST /ventas` normal con
  `pedidoId`. El backend lo pasa a `cobrado` y guarda `ventaId`. El precio que vale es el de la caja al cobrar.

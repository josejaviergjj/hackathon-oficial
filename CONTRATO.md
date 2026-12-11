# Contrato frontend ↔ backend — Caja de feria (ventas por stand)

Fuente de verdad de la API. El frontend programa contra esto (con datos falsos
mientras el backend no esté listo) y el backend lo implementa tal cual.
Cualquier cambio: commit con prefijo `contrato:` + línea en ESTADO.md.

- URL base en local: `http://localhost:3001/api` · publicada: **`https://184.174.38.224.sslip.io/api`** (VPS: no se duerme y no pierde datos al publicar) · respaldo: `https://hackathon-backend-ln8b.onrender.com/api`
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
- **Varias monedas:** además de USD y BS, el organizador puede crear otras (EUR, COP, USDT…),
  cada una con `porUsd` = cuántas unidades vale 1 $. Un monto pasa a USD dividiendo entre su
  `porUsd`. La venta congela `tasas` de todas sus monedas. Ver "Monedas y métodos de pago".
- Redondeo: USD y Bs a 2 decimales. Tolerancia al comparar: 0,01 USD.
- **Cuenta que siempre debe cerrar:**
  `Σ pagos (en USD) − Σ vuelto (en USD) = totalUsd` (± 0,01)
  donde un monto en Bs pasa a USD dividiendo entre la tasa de la venta (y uno en otra
  moneda, dividiendo entre `venta.tasas[moneda]`).
- **Vuelto mixto:** el vuelto puede darse en USD, en Bs o en las dos. En la pantalla
  el cajero escribe todas las partes menos la última, y la última se calcula sola
  como lo que falta. Ejemplo con tasa 50: total 7,50 $, paga con un billete de 10 $
  → sobran 2,50 $ → da 2 $ + 25,00 Bs.
- **Solo da vuelto el efectivo** (USD o Bs). El pago móvil no da vuelto.
- **Métodos de pago:** vienen de `GET /config?standId=` (no los fijes en el código). El
  organizador crea más (Euros, Zelle, Punto de venta…) y cada stand puede tener los suyos.
  Los tres de fábrica:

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
| `gurumis` | `1234` | emprendedor | `st-gurumis` — Gurumis: muñecos y cosas tejidas (amigurumis) |
| `sugarbloom` | `1234` | emprendedor | `st-sugar-bloom` — Sugar Bloom: galletas y marquesas |
| `amazonas` | `1234` | emprendedor | `st-amazonas` — Amazonas Shop: collares y pulseras |
| `pescalo` | `1234` | emprendedor | `st-pescalo` — Pescalo: muñecos tejidos del mar |
| `klia` | `1234` | emprendedor | `st-klia` — Klia Accesorios |
| `dosis` | `1234` | emprendedor | `st-dosis` — Dosis.sc: accesorios |
| `dulceroros` | `1234` | emprendedor | `st-mi-dulce-roros` — Mi Dulce Roros: dulces |
| `asianmakeup` | `1234` | emprendedor | `st-asian-makeup` — Asian Makeup: maquillaje |
| `ishtaradas` | `1234` | emprendedor | `st-ishtaradas` — Ishtaradas: accesorios |
| `videogamers` | `1234` | emprendedor | `st-videogamers` — Videogamerstachira: pósters |

Para la prueba del último producto: **"Última marquesa entera"** de Sugar Bloom (stock 1; la demo no
la vende). Cada stand trae datos de cobro de ejemplo (pago móvil, transferencia, Zelle/Binance).
Un respaldo de los datos anteriores (Arepas y Café) ya no se restaura: 409 `RESPALDO_DE_OTROS_DATOS`
→ usar "Cargar demo".

## Tipos

```ts
type Rol = "organizador" | "emprendedor";
type Moneda = string;  // "USD", "BS" o cualquier código creado por el organizador ("EUR", "COP"…)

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
  tasa: number;          // Bs por 1 $ con la que se cobró
  tasas?: Record<string, number>; // unidades por 1 $ de cada moneda con que se cobró (de GET /config); si falta, las del servidor
  listaId?: string;      // lista de precios usada (por defecto "base")
  items: ItemVenta[];
  pagos: Pago[];
  vuelto: ParteVuelto[]; // [] si no hay vuelto
  sinConexion: boolean;  // true si se hizo sin internet
  pedidoId?: string;     // si se cobra un pedido hecho desde el QR
  tarjetaCodigo?: string;     // pasaporte de la feria del visitante (pone el sello del stand; también sin internet)
  recompensaCodigo?: string;  // premio que el cliente canjea en esta compra
}

interface Venta extends Omit<VentaNueva, "items"> {
  lineas: LineaVenta[];
  subtotalUsd: number;   // suma de líneas
  descuentoUsd: number;  // por un premio canjeado (0 si no hay)
  totalUsd: number;      // subtotal − descuento: es lo que se cobra
  sellosGanados: number;  // sellos del pasaporte que dio esta venta (0 o 1)
  premiosGanados: string[]; // códigos de premios que ganó con esta venta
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

### GET /api/config?standId=
Lo que puede cambiar sin tocar el código. `monedas` sigue siendo la lista de códigos
activos; el detalle (símbolo y tasa) está en `monedasDetalle` y `tasas`. Con `standId`
también salen los métodos propios de ese stand.
```json
{
  "monedas": ["USD", "BS", "EUR"],
  "monedasDetalle": [ { "codigo": "EUR", "nombre": "Euro", "simbolo": "€", "porUsd": 0.92, "enBs": 1021.0, "decimales": 2, "activa": true, "base": false } ],
  "tasas": { "USD": 1, "BS": 939.32, "EUR": 0.92 },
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
- 409 `SIN_STOCK` · 409 `PAGO_MOVIL_REPETIDO` (esa referencia ya se usó, en cualquier
  método que pida referencia) · 400 `METODO_INVALIDO` / `MONEDA_INVALIDA` ·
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
  "porMetodo": [ { "metodo": "divisas", "nombre": "Divisas ($)", "moneda": "USD", "monto": 30 }, { "metodo": "pago_movil", "nombre": "Pago móvil", "moneda": "BS", "monto": 900 } ],
  "porMoneda": [ { "moneda": "USD", "cobrado": 30, "vuelto": 4, "neto": 26, "netoUsd": 26 }, { "moneda": "EUR", "cobrado": 5, "vuelto": 0, "neto": 5, "netoUsd": 5.43 } ],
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
  monedas: string[];                            // monedas del cajón: USD, BS y las de métodos en efectivo (EUR, COP…)
  fondo: Record<string, number>;                // por moneda (antes solo { USD, BS }; sigue valiendo)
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

## Pasaporte de la feria (fidelización)

**Uno solo para toda la feria, lo configura el organizador.** El visitante escanea el QR de la
entrada, se inscribe con nombre y teléfono y le queda **su pasaporte en el teléfono** (instalable
como app). Cada **stand distinto** donde compra le pone un sello, con el logo de ese stand. Al
llenar el nivel gana el premio y pasa al **siguiente nivel** ("Explorador" → "Viajero"…). Puede
haber premios a mitad de camino. Al organizador le sirve porque mueve gente entre los stands.
Sin puntos y sin varios tipos de tarjeta.

Datos de prueba: activo, 2 niveles de 2 sellos (la feria tiene 2 stands). Explorador → 10 % en
cualquier stand; Viajero → guayoyo gratis en el sello 1 y entrada al sorteo al llenarlo.

```ts
interface Recompensa {
  tipo: "descuento_porcentaje" | "descuento_monto" | "producto" | "personalizada";
  valor: number;              // 10 = 10 % o 2 = 2 $ (según tipo); 0 en producto/personalizada
  productoId: string | null;  // si tipo = producto (1 unidad gratis; se canjea en el stand que lo vende)
  titulo: string;             // "10 % en tu próxima compra" (si va vacío lo escribe el backend)
  descripcion: string;
}
interface Nivel {
  id: string; nombre: string;  // "Explorador", "Viajero"…
  sellos: number;              // casillas de este nivel (2–30; con sellosPor "stand", ≤ número de stands)
  color: string | null;        // color de los sellos en este nivel (null = el del diseño)
  recompensa: Recompensa;      // la de la última casilla
  enElCamino: { sello: number; recompensa: Recompensa }[];  // premios intermedios
}
interface DisenoPasaporte {
  estilo: "clasica" | "degradado" | "minimal" | "noche" | "kraft";
  colorFondo: string; colorFondo2: string;   // colorFondo2 = segundo color del degradado
  colorTexto: string; colorSello: string;
  icono: "logo" | "check" | "x" | "estrella" | "corazon" | "taza" | "circulo" | "diamante" | "rayo" | "regalo" | "numero";
                            // "logo" = cada sello lleva el logo del stand que lo puso (standsSellados[i].logo)
  selloVacio: "circulo" | "punteado" | "tenue" | "numero";
  forma: "circulo" | "cuadrado" | "redondeado";
  tamanoFigura: "pequena" | "mediana" | "grande";
  inclinar: boolean;        // sellos un poco girados, como de tinta (ángulo fijo por casilla)
  marcarPremios: boolean;   // las casillas con premio llevan 🎁
  mostrarLogo: boolean;
  titulo: string; mensaje: string; condiciones: string;
}
interface Programa {
  activo: boolean; nombre: string;
  diseno: DisenoPasaporte;
  reglas: { sellosPor: "stand" | "compra"; compraMinima: number };  // "stand" = 1 sello por stand distinto por nivel
  niveles: Nivel[];                       // 1 a 10
  alTerminar: "repetir_ultimo" | "reiniciar" | "terminar";
}
interface PremioGanado {
  codigo: string;            // código de canje de un solo uso, p. ej. "R7K2Q9"
  titulo: string; descripcion: string; tipo: string; valor: number; productoId: string | null;
  nivel: string; sello: number; ganadoEn: string;
  canjeadoEn: string | null; ventaId: string | null;
}
interface Pasaporte {
  codigo: string;            // lo que escanea/escribe la caja de cualquier stand, p. ej. "PF-4F7K"
  llave?: string;            // secreta: solo en las respuestas públicas; va en la URL de la app del visitante
  cliente: { nombre: string; telefono: string };
  nivelIndice: number; nivel: Nivel; totalNiveles: number;
  sellos: number;                          // sellos en el nivel actual
  standsSellados: { standId: string; nombre: string; logo: string | null }[];  // en orden, un sello cada uno
  tarjetasCompletadas: number; terminado: boolean;
  premios: PremioGanado[];                 // disponibles primero
  historial: { en: string; sellos: number; motivo: string; ventaId: string | null; standId: string | null }[];
  creadaEn: string;
}
```

**Cómo se ganan sellos:** al cobrar, la caja escanea el QR del pasaporte (o escribe su código) y
manda `tarjetaCodigo` en `POST /ventas`. Funciona igual sin internet (la venta va a la cola con el
código y el sello se pone al sincronizar). La venta devuelve `sellosGanados` y `premiosGanados`:
mostrar "¡Sello puesto!" o "¡Ganó un premio!" en el recibo.

**Cómo se canjea un premio:** el visitante muestra el código del premio, la caja lo valida
(`GET /pasaporte/premios/:codigo`) y manda `recompensaCodigo` en `POST /ventas`. El backend calcula
el descuento (el cajero no escribe montos): % del subtotal, monto fijo, o el precio de 1 unidad del
producto (debe estar en el carrito). **El cobro se cuadra contra el total ya rebajado**
(`subtotal − descuento`). Premio usado dos veces: con internet 409 `RECOMPENSA_USADA`; por
sincronización se acepta con alerta `RECOMPENSA_REPETIDA`. Anular la venta devuelve el premio.
Otros errores: 404 `TARJETA_INVALIDA`, 404 `RECOMPENSA_INVALIDA`, 400 `RECOMPENSA_NO_APLICA`.

### Endpoints del panel 🔒
- `GET /api/pasaporte/opciones` (sin login) → `{ estilos: [{id, nombre, diseno}], iconos, sellosVacios, formas, tamanos, tiposRecompensa, alTerminar, sellosPor, maxNiveles, maxSellos }`
- `GET /api/pasaporte` (cualquier usuario) → `{ programa: Programa, resumen: { miembros, sellosHoy, premiosGanados, premiosCanjeados, standsParticipantes } }`
- `PUT /api/pasaporte` (organizador) Body: cualquier campo de `Programa` (`diseno` puede ir parcial;
  `niveles` reemplaza la lista) → 200 `Programa` · 400 `DATOS_INVALIDOS` / `NIVEL_IMPOSIBLE` / `PRODUCTO_INVALIDO`
- `GET /api/pasaporte/miembros` (organizador) → `Pasaporte[]`
- `GET /api/pasaporte/tarjetas/:codigo` (cualquier usuario: la caja lo muestra antes de cobrar) → `Pasaporte` · 404 `TARJETA_INVALIDA`
- `POST /api/pasaporte/tarjetas/:codigo/sellos` (organizador) Body `{ "cantidad": 1, "motivo": "Visitó la tarima" }` → `Pasaporte` + `premiosGanados`
- `GET /api/pasaporte/premios/:codigo` (cualquier usuario) → `PremioGanado` + `cliente` + `tarjetaCodigo` · 404 · 409 `RECOMPENSA_USADA`
- `POST /api/pasaporte/premios/:codigo/entregar` (cualquier usuario) → igual (para premios `personalizada`, p. ej. el sorteo)

### Endpoints del visitante (sin login)
- `GET /api/publico/pasaporte` → `{ programa: { nombre, diseno, niveles, reglas, alTerminar }, stands: [{ id, nombre, logo }] }` · 404 `FIDELIDAD_INACTIVA`
- `POST /api/publico/pasaporte/unirse` Body `{ "nombre": "Ana", "telefono": "04141234567" }`
  → 201 `Pasaporte` (con `llave`). Si ese teléfono ya tiene pasaporte, 200 con el mismo.
- `GET /api/publico/pasaportes/:llave` → `Pasaporte` + `programa` + `stands` (la app del visitante; refrescar al abrir)

**QR de la entrada:** `https://hackathon-oficial.vercel.app/pasaporte`.
**App del visitante:** `https://hackathon-oficial.vercel.app/pasaporte/<llave>` (guardar la llave en
localStorage; "Agregar a pantalla de inicio" la deja como app). Muestra un QR con su `codigo` para la caja.

## Panel de sincronización (el giro, visto por el organizador)

Cada caja manda un **latido** cada 15 s con cuántas ventas tiene en la cola. El servidor no puede
saber que una caja perdió el internet (ya no le llega nada), así que lo deduce: **más de 45 s sin
latido = "sin conexión"**, con las ventas que tenía pendientes en su último latido. Al volver, su
sincronización la pone al día sola. El interruptor "Simular sin internet" también la marca así
(el latido manda `simulandoSinInternet: true` aunque haya red), para que la demo se vea al instante.

- `POST /api/ventas/sincronizar` ahora acepta además `dispositivoId` (opcional, el mismo del latido):
  `{ "dispositivoId": "…", "ventas": [ … ] }`. Respuesta igual que antes.
- `POST /api/dispositivos/latido` 🔒
  Body `{ dispositivoId: string (UUID guardado en localStorage), standId, nombre: "Caja de Carmen", pendientes: number, ultimaSincronizacion?: string, simulandoSinInternet?: boolean }`
  → `{ ok: true, servidorEn, sinConexionTras: 45 }`. Si no hay internet, el latido falla y no pasa nada: se reintenta.
- `GET /api/dispositivos/estado` 🔒 (el organizador ve todos los stands; el emprendedor, el suyo) →
```ts
{
  generadoEn: string; sinConexionTras: number;
  total: { stands: number; cajasEnLinea: number; cajasSinConexion: number; pendientes: number; rechazadasHoy: number };
  stands: {
    standId: string; nombre: string;
    estado: "al_dia" | "subiendo" | "sin_conexion" | "sin_cajas";
    pendientes: number;                // suma de sus cajas
    ventasHoy: number; ventasSinConexionHoy: number; rechazadasHoy: number;
    ultimaVentaRecibida: string | null;
    dispositivos: { dispositivoId: string; nombre: string; usuario: string; estado: "en_linea" | "sin_conexion";
                    segundosSinLatido: number; pendientes: number; ultimoLatido: string;
                    ultimaSincronizacion: string | null; simulandoSinInternet: boolean }[];
  }[];
  sincronizaciones: {                  // las 20 últimas subidas, la más nueva primero
    en: string; stand: string; standId: string; dispositivo: string | null; usuario: string;
    ventas: number; creadas: number; yaExistian: number; rechazadas: number;
    rechazos: { id: string; codigo: string; error: string }[];
    vendidasDesde: string; vendidasHasta: string;   // hora en que se hicieron esas ventas sin internet
  }[];
}
```

**Alertas nuevas en los reportes:** `COBRO_DISTINTO` (una venta sin internet se cobró con un precio
viejo: se acepta y se guarda lo que de verdad se cobró, porque el cliente ya pagó y se fue).

**Otros cambios del backend (sin romper nada):**
- `pagos` puede ir vacío **solo si el total es 0** (p. ej. un premio de producto que cubre todo).
- Anular una venta de un pedido del QR devuelve el pedido a `listo` para cobrarlo de nuevo.
- `POST /pasaporte/premios/:codigo/entregar` solo acepta premios `personalizada` (los demás se canjean en la venta).
- Una venta rechazada que luego entra con un reintento deja de salir como rechazada.

## Que no se pierdan los datos (Render gratis) y datos de demo

En Render gratis el disco se borra **en cada despliegue y cuando el servicio se duerme**: el backend
vuelve a arrancar con la semilla. Tres defensas:

1. **No se duerme:** el servidor se visita solo cada 10 min (usa `RENDER_EXTERNAL_URL`, que da Render).
2. **Respaldo en el navegador del organizador** y restauración:
   - `GET /api/health` → `{ ok: true, datos: { creadosEn, origen: "semilla" | "demo", restauradosEn, ventas } }`.
     Si `datos.creadosEn` cambió respecto al respaldo guardado, **el servidor se reinició**.
   - `GET /api/respaldo` 🔒 organizador → `{ version: 1, creadoEn, datosCreadosEn, datos: {...todo...} }`.
     El panel lo baja cada 60 s y lo guarda en localStorage (`caja.respaldo`).
   - `POST /api/respaldo` 🔒 organizador. Body: ese mismo objeto → `{ ok, ventas, ventasQueLlegaronDespues, datos }`.
     No pisa lo que las cajas subieron entre el reinicio y la restauración: lo suma y descuenta su stock.
     Error: 400 `RESPALDO_INVALIDO`.
3. **Datos de demo con un botón:** `POST /api/demo/cargar` 🔒 organizador. Body opcional `{ "reiniciar": true }`
   → vuelve a la semilla y carga una mañana de feria: 8 ventas con todos los métodos de pago y vuelto mixto,
   1 anulada, cajas abiertas desde las 08:30, 3 pasaportes (Ana ya ganó el premio de Explorador), una tablet
   del café que vendió sin internet y sincronizó (con un pago móvil repetido y 2 tortas rechazadas por
   SIN_STOCK). La "Última torta" queda en 1 para la prueba en vivo. Responde
   `{ ok, ventas, anuladas, totalUsd, pasaportes, premios, sincronizacion: [...], pasaporteDemo: { codigo, llave, nombre } }`.

**Sincronización:** ahora cada venta del lote se valida por separado. Una venta con un dato malo
(p. ej. una referencia de más de 30 caracteres) vuelve `rechazada` con `DATOS_INVALIDOS` y **las demás
suben igual**; antes tumbaba el lote entero con 400.

**Regla para la demo:** ningún push a `backend/` en los 20 min antes de presentar (cada push redespliega).

## Monedas y métodos de pago (configurables)

Lo pide la feria de frontera: cobrar en euros, pesos o USDT y dar vuelto combinando
monedas. Todo sigue llevándose en USD; cada moneda tiene `porUsd` (unidades por 1 $).
USD (1) y BS (la tasa del BCV de `/api/tasa`) son la base: no se desactivan.

```ts
interface Moneda { codigo: string; nombre: string; simbolo: string; porUsd: number; enBs: number;
  decimales: number; activa: boolean; base: boolean }
interface MetodoPago { id: string; nombre: string; moneda: string; daVuelto: boolean;  // daVuelto = es efectivo
  pideReferencia: boolean; activo: boolean; standId: string | null }                   // null = para todos los stands
```

- `GET /api/monedas?activas=true` (sin login) → `Moneda[]`
- `POST /api/monedas` 🔒 (organizador) `{ "codigo": "EUR", "nombre": "Euro", "simbolo": "€", "porUsd": 0.92 }`
  (o `"enBs": 1020` en vez de `porUsd`) → 201 · 409 `MONEDA_REPETIDA` · 400 `MONEDA_INVALIDA`
- `PUT /api/monedas/:codigo` 🔒 (organizador) cambia nombre, símbolo, `porUsd`/`enBs`, `activa`
  → 409 `MONEDA_BASE` si se intenta desactivar USD/BS o cambiar la tasa del bolívar (eso va en `/api/tasa`).
- `GET /api/metodos-pago?standId=&inactivos=true` 🔒 → `MetodoPago[]` (generales + los del stand)
- `POST /api/metodos-pago` 🔒 `{ "nombre": "Zelle", "moneda": "USD", "daVuelto": false, "pideReferencia": true, "standId": null }`
  → 201. El organizador crea generales (`standId: null`) o de un stand; el emprendedor solo para el suyo.
- `PUT /api/metodos-pago/:id` 🔒 cambia nombre, `daVuelto`, `pideReferencia`, `activo`. No se borran
  (hay ventas que los nombran): se desactivan. La moneda no se cambia (409): se crea otro método.

**En la venta:** `pagos[].moneda` y `vuelto[].moneda` pueden ser cualquier moneda activa; el método
debe cobrar en esa moneda. Manda `tasas` (las de `GET /config`) para que la venta congele las que
usó la caja; sin internet se aceptan también métodos o monedas que se desactivaron mientras tanto.
Ejemplo: total 2,50 $, paga 5 € (`porUsd` 0,92 → 5,43 $), vuelto 2 $ + 3.739,13 COP (`porUsd` 4000).

**Caja:** `fondo` y `contado` aceptan cualquier moneda (`{ "USD": 10, "BS": 2000, "COP": 20000 }`).
La sesión trae `monedas` y `esperado`/`diferencia` en cada una.
**Reportes:** `porMoneda` (cobrado, vuelto, neto y su valor en $ con las tasas congeladas) y
`vueltoEntregado`/`efectivoEnCaja` con todas las monedas que tuvieron movimiento.

## Recibo con diseño (hoja carta y rollo de 80 mm)

Ya no solo texto: el recibo sale como un documento (logo o iniciales del stand en su color,
recuadro "RECIBO DE VENTA N.° XXXXXX" con fecha, atendió y tasas, tabla con cabecera sombreada,
total grande con su equivalente en Bs y en las monedas usadas, formas de pago y vuelto, sellos del
pasaporte y pie "DOCUMENTO NO FISCAL" con el enlace al catálogo). Una venta anulada lleva un
sello de agua "ANULADA".

- `GET /api/ventas/:id/recibo` 🔒 → `DatosRecibo` (para dibujar la vista previa)
- `GET /api/publico/recibos/:id` (sin login) → el mismo `DatosRecibo` (el id es un UUID: no se adivina)
- `GET /api/publico/recibos/:id/imprimir?formato=carta|ticket&imprimir=1` (sin login) → página HTML
  lista para imprimir o guardar en PDF (`imprimir=1` abre el diálogo de impresión solo).
  Es el enlace que se le manda al cliente por WhatsApp.

```ts
interface DatosRecibo {
  ventaId: string; numero: string; documento: "RECIBO DE VENTA"; fecha: string;
  estado: "pagada" | "anulada"; anulada: null | { en: string; por: string; motivo: string };
  emisor: { standId: string; nombre: string; emprendedor: string | null; eslogan: string | null;
    logo: string | null;          // URL de imagen; si es null, se dibujan `iniciales` sobre `color`
    iniciales: string; color: string; whatsapp: string | null; instagram: string | null };
  atendio: string | null; lista: string; tasaBs: number; tasas: Record<string, number>;
  lineas: { cantidad: number; nombre: string; precioUsd: number; subtotalUsd: number }[];
  cantidadProductos: number; subtotalUsd: number; descuentoUsd: number; totalUsd: number; totalBs: number;
  totalEnOtrasMonedas: { moneda: string; simbolo: string; monto: number }[];   // Bs y las usadas
  pagos: { metodo: string; nombre: string; moneda: string; simbolo: string; monto: number; referencia: string | null; enUsd: number }[];
  vuelto: { moneda: string; simbolo: string; monto: number; enUsd: number }[];
  pasaporte: null | { codigo: string; sellosGanados: number; premiosGanados: string[] };
  sinConexion: boolean; catalogoUrl: string;   // para dibujar el QR del stand en el recibo
  enlacePublico: string; pie: string;
}
```
Una venta que aún está en la cola (sin internet) no tiene recibo en el servidor: el front lo arma
con los mismos bloques desde `recibo.ts` y marca "Pendiente de subir".

## Página principal de la feria (todas las tiendas)

Para quien no quiere ir stand por stand buscando el QR: una página pública (ruta del front
sugerida: `/` para visitantes o `/feria`) con todos los stands publicados, buscador de productos de
toda la feria y UN carrito con cosas de varias tiendas. Al confirmar, el backend crea un pedido por
stand (todos o ninguno) y cada caja lo ve en Pedidos como los del QR (`origen: "feria"`).

- `GET /api/publico/feria` (sin login) →
```json
{
  "feria": { "nombre": "Feria de Emprendedores", "eslogan": "…", "descripcion": null, "lugar": null, "horario": null, "logo": null, "color": "#C2410C" },
  "tasa": 939.32,
  "stands": [ { "id": "st-arepas", "nombre": "Arepas Doña Carmen", "emprendedor": "Carmen Rivas", "eslogan": "…",
      "descripcion": null, "logo": null, "portada": null, "iniciales": "AD", "color": "#DC2626", "tema": "sabor",
      "whatsapp": "584141234567", "redes": {}, "cajaAbierta": true, "cantidadProductos": 4, "desdeUsd": 1.0,
      "destacados": [ /* hasta 3 productos como en el catálogo */ ], "catalogo": "/c/st-arepas" } ],
  "productos": [ { "id": "p-reina", "standId": "st-arepas", "stand": "Arepas Doña Carmen", "nombre": "…",
      "precioUsd": 3.5, "precioBs": 3287.63, "disponible": true, "destacado": true, "descripcion": "…" } ]
}
```
  Los stands vienen ordenados: primero los que tienen la caja abierta y más productos.
- `POST /api/publico/feria/pedidos` (sin login) Body `{ "cliente": { "nombre": "Ana", "telefono": "0414…" }, "items": [ { "productoId": "p-reina", "cantidad": 2 }, { "productoId": "p-guayoyo", "cantidad": 1 } ], "nota": "…" }`
  → 201 `{ "grupo": "fer-…", "pedidos": (Pedido & { "stand": string })[], "totalUsd": 11.5, "totalBs": … }`
  · 409 `SIN_STOCK` · 400 `PRODUCTO_INVALIDO` · 404 `CATALOGO_NO_PUBLICADO` (si falla uno, no se crea ninguno).
  Cada pedido se sigue con `GET /api/publico/pedidos/:id` (guardar los ids en el teléfono).
- `GET /api/feria` y `PATCH /api/feria` 🔒 (organizador): nombre, eslogan, descripcion, lugar, horario, logo, color.

## Cuentas: dónde está el dinero

**Método ≠ cuenta.** El método es CÓMO paga el cliente (pago móvil, divisas, Zelle); la cuenta es
DÓNDE cae (Banesco, "Caja $"). Una cuenta agrupa varios métodos; un método cae en una sola cuenta de
cada stand. Una moneda por cuenta. Cada stand nace con tres: "Caja $" (divisas), "Caja Bs"
(efectivo_bs) y "Pago móvil" (pago_movil).

**El saldo se calcula:** saldo inicial + cobros de sus métodos − vuelto (la cuenta de efectivo de esa
moneda) ± movimientos. Una venta anulada sale sola; una sincronizada entra sola.

```ts
interface Cuenta { id: string; standId: string; nombre: string; moneda: string; saldoInicial: number;
  esEfectivo: boolean; activa: boolean; metodos: string[]; nombresMetodos: string[];
  datosCobro: { banco, telefono, documento, titular, correo, numeroCuenta: string | null };
  saldo: number; saldoUsd: number; entradas: number; salidas: number }
interface Movimiento { id: string; cuentaId: string; tipo: "ingreso" | "retiro" | "transferencia";
  monto: number /* con signo */; moneda: string; concepto: string; en: string; tasa?: number; grupo?: string;
  anulado: null | { en: string; por: string; motivo: string } }
```
- `GET /api/stands/:standId/cuentas` 🔒 → `{ cuentas: Cuenta[], sinCuenta: { metodo, nombre, moneda, monto, montoUsd }[], totalUsd, tasas }`
  (`sinCuenta` = lo cobrado por métodos que no están en ninguna cuenta: avisar "asígnalo a una cuenta").
- `POST /api/stands/:standId/cuentas` 🔒 `{ nombre, moneda, saldoInicial, esEfectivo, metodos: ["pago_movil"], datosCobro: {…} }` → 201 `Cuenta`
  · 409 `CUENTA_REPETIDA` · 400 `MONEDA_DISTINTA` (método de otra moneda). Asignar un método lo saca de la otra cuenta.
- `PATCH /api/cuentas/:id` 🔒 nombre, saldoInicial, esEfectivo, activa, metodos, datosCobro (la moneda no cambia).
- `GET /api/cuentas/:id/movimientos` 🔒 → `{ cuenta, saldo, lineas: { tipo: "inicial"|"cobro"|"vuelto"|"ingreso"|"retiro"|"transferencia", fecha, concepto, monto, saldo, ventaId?, movimientoId?, anulado? }[] }` (lo más nuevo primero, con saldo corrido).
- `POST /api/cuentas/:id/movimientos` 🔒 `{ tipo: "ingreso"|"retiro", monto, concepto }` → 201 · 409 `SALDO_INSUFICIENTE`
- `POST /api/cuentas/transferencias` 🔒 `{ desde, hacia, monto, montoDestino?, concepto? }` → 201 `{ grupo, sale, entra }`.
  Entre monedas usa la tasa del día salvo que mandes `montoDestino`. 409 `SALDO_INSUFICIENTE`.
- `POST /api/movimientos/:id/anular` 🔒 `{ motivo }` → anula también su pareja de la transferencia.
- `GET /api/cuentas/resumen` 🔒 (organizador) → `{ stands: { standId, nombre, totalUsd, cuentas[] }[], totalUsd }`

## Pago móvil reportado por el comprador (QR y feria)

- `GET /api/publico/stands/:id/catalogo` trae `datosDePago`: las cuentas con datos de cobro y sus métodos con referencia:
  `[{ "metodo": "pago_movil", "nombre": "Pago móvil", "moneda": "BS", "cuenta": "Banesco", "banco": "Banesco (0134)", "telefono": "0414…", "documento": "V-…", "titular": "Carmen Rivas" }]`
- `POST /api/publico/pedidos/:id/pago` (sin login) `{ metodo: "pago_movil", referencia, monto /* en Bs */, banco?, telefono?, captura?: "data:image/jpeg;base64,…" (reducida, máx ~500 KB) }`
  → 200 `Pedido` con `pagoReportado: { metodo, nombre, moneda, monto, montoUsd, faltaUsd, referencia, banco, captura, en, estado: "por_verificar"|"verificado"|"rechazado", motivo }`
  · 409 `PAGO_MOVIL_REPETIDO` (la referencia ya se usó en una venta u otro pedido: el intento queda en
  `intentosRepetidos` y sale en el reporte como alerta `PAGO_REPORTADO_REPETIDO`) · 400 `METODO_INVALIDO` / `FALTA_REFERENCIA`.
- `PATCH /api/pedidos/:id/pago` 🔒 `{ estado: "verificado"|"rechazado", motivo? }` (el stand lo revisa en Pedidos).
- Al cobrar el pedido la caja precarga la referencia en el pago móvil y manda `pedidoId`: así no sale como
  repetida. Si OTRA venta trae una referencia reportada en un pedido → 409 `PAGO_MOVIL_REPETIDO`.

## Pagar por internet, métodos venezolanos y borrar stands (14:15)

**Pagar el pedido por internet (sin pasar por la caja):** el comprador ve `datosDePago` en el catálogo
(o en la feria), paga desde su teléfono y reporta (`POST /api/publico/pedidos/:id/pago`). El stand lo
revisa con `PATCH /api/pedidos/:id/pago { "estado": "verificado" }` y **el pedido se cobra solo**:
se registra la venta con ese pago, baja el stock, el pedido queda `estado: "cobrado"` con
`pagadoPorInternet: true` y `pagoReportado.ventaId` (su recibo). Mandar `"cobrar": false` solo verifica.
- Si el pago no alcanza (más de 1 % por debajo): queda verificado, el pedido sigue abierto y
  `pagoReportado.faltaUsd` dice cuánto falta (se termina en la caja).
- Si sobra: la venta registra el total y `pagoReportado.sobranteUsd` lo anota.
- Si no se pudo cobrar (se acabó el stock, cambió el precio): `pagoReportado.errorAlCobrar` con el motivo.

**Métodos de pago de fábrica** (además de efectivo Bs, divisas y pago móvil): `punto_venta` (BS),
`transferencia_bs` (BS), `biopago` (BS, inactivo), `zelle` (USD), `binance` (USDT, moneda nueva de fábrica
con `porUsd` 1), `paypal` (USD, inactivo), `cashea` (USD, inactivo). Campos nuevos de `MetodoPago`:
`aDistancia` (el comprador lo paga desde su teléfono: sale en `datosDePago` y se puede reportar),
`ayuda` (texto de cómo se paga) y `deFabrica`. El organizador activa o desactiva con `PUT /api/metodos-pago/:id`.
- Cada stand nace con 5 cuentas: "Caja $", "Caja Bs", "Banco Bs" (pago móvil, transferencia, punto,
  Biopago), "Cuenta en $" (Zelle, PayPal, Cashea) y "Binance" (USDT). Los stands de prueba ya traen
  sus datos de cobro (Banesco/Mercantil, Zelle y Binance).
- **Crear un método con sus datos en un paso:** `POST /api/metodos-pago` acepta `datosCobro`
  (`{ banco, telefono, documento, titular, correo, numeroCuenta }`) y/o `cuentaId`: crea su cuenta en el
  stand (o lo mete en esa cuenta) y queda listo para salir en el QR. Responde con `cuentaId`.

**Borrar stands** (organizador):
- `DELETE /api/stands/:id` → `{ ok, modo: "borrado" | "archivado", ventas }`. Sin ventas se borra del
  todo; con ventas se ARCHIVA: sale de la feria, del login y de las listas, sus ventas siguen sumando
  en el reporte general y sus recibos se siguen viendo.
- `GET /api/stands/archivados` → `{ standId, nombre, ventas, en }[]` · `POST /api/stands/:id/restaurar` → `Stand`.

### Pagos repetidos desde el QR (#40)
`POST /publico/pedidos/{id}/pago` ahora rechaza con **409**:
- `PAGO_MOVIL_REPETIDO` "La referencia X ya fue usada en otro pago." (la comparación ignora espacios, guiones y ceros a la izquierda)
- `PAGO_MOVIL_REPETIDO` "Ese comprobante (la misma captura) ya fue usado en otro pago." (huella SHA-256 de la captura)
- `PAGO_YA_REPORTADO` "Ya reportaste el pago de este pedido…" (si ya hay uno sin rechazar)
Mismo monto + mismo banco + mismo método en otro pedido hace < 10 min (con otra referencia): se ACEPTA, pero queda en
`intentosRepetidos` con `motivo: "parecido"` y `parecidoA` (número del otro pedido) → alerta en el reporte.
Errores de datos (400 `DATOS_INVALIDOS`) ahora vienen en español: "La referencia debe tener al menos 4 caracteres."

### Entrar como un stand (organizador)
`POST /auth/como/{standId}` (solo organizador) → `{ token, usuario }` del dueño del stand, igual que `/auth/login`. 403 si no es organizador, 404 si el stand no existe.

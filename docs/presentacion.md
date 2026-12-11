# Presentación al jurado — Caja de feria

Ponente: Charlin (`charlincharlin`).
Duración: **3 min** + preguntas. Regla de oro: **la demo es el centro**.

**URL de la demo: https://184.174.38.224.sslip.io** (app completa en nuestro VPS, no se duerme).
Respaldo: https://hackathon-oficial.vercel.app (ver `docs/deploy.md`).

| Bloque | Tiempo | Qué se ve |
|---|---|---|
| 1. Problema | 15 s | 1 diapositiva |
| 2. Solución | 15 s | 1 diapositiva |
| 3. Demo | 2 min | producto en vivo |
| 4. Cómo usamos la IA | 15 s | 1 diapositiva |
| 5. Equipo y cierre | 15 s | 1 diapositiva |

---

## 1. Problema (15 s)

> "En una feria de emprendedores cada stand cobra en bolívares, en dólares y por
> pago móvil, con una tasa que cambia cada día, da vuelto mezclado… y cuando se
> cae el internet, se deja de vender o se anota en un cuaderno."

## 2. Solución (15 s)

> "**Caja de feria** es una caja en el navegador para cada stand: cobra en $ y Bs con
> la tasa del BCV, da vuelto mixto, descuenta el inventario y **sigue vendiendo sin
> internet**. El organizador ve toda la feria en vivo."

Tecnología (una línea): React + Vite · Python + FastAPI · servidor propio con HTTPS
(Vercel + Render de respaldo).

## 3. Demo (2 min) — guion

Todo lo de "Preparar antes" (abajo) ya está hecho: **en vivo no se escribe ninguna URL ni
se inicia sesión**.

- **Ventana A (navegador normal):** `sugarbloom` en la **Caja** (Sugar Bloom, galletas y marquesas).
- **Ventana B (incógnito):** `admin` en **Sincronización** (panel del organizador).
- **Teléfono:** el pasaporte de la feria abierto (con 1 sello de Gurumis) y un pedido
  hecho desde el QR de Sugar Bloom con el **pago móvil ya reportado**.

| # | Tiempo | Acción en pantalla | Lo que digo |
|---|---|---|---|
| 1 | 0:00 | **A:** agrego 1 *Galletas decoradas (6)* (6 $) + 1 *Marquesa de chocolate (porción)* (4 $) | "Soy Sugar Bloom. Cada producto sale en $ y en Bs con la tasa del BCV del día." |
| 2 | 0:10 | En el carrito pulso **Pasaporte de la feria** y escribo el código **PF-…** del teléfono (antes de Cobrar) | "Esta visitante tiene el pasaporte de la feria." |
| 3 | 0:15 | **Cobrar:** 5 $ en divisas + el resto en pago móvil con referencia → sello **¡Venta!** | "Paga una parte en dólares y otra por pago móvil. El stock bajó y el pasaporte ganó su sello: completó *Explorador* y se lleva un 10 % de descuento." (el teléfono muestra el premio) |
| 4 | 0:35 | Otra venta: *Caja de galletas surtidas (12)* (10 $), paga con **billete de 20 $** → vuelto **5 $ + el resto en Bs** (se calcula solo) | "El vuelto puede ser mixto: escribo 5 $ y la app calcula lo que falta en bolívares." |
| 5 | 0:50 | **A:** activo **"Simular sin internet"** y vendo 1 *Galleta gigante con chispas* → sello ámbar *Guardada sin internet* | "Se fue el internet, como pasa en cualquier feria. Sigo vendiendo: la venta queda en el teléfono y el stock baja aquí mismo." |
| 6 | 1:05 | **B:** el panel **Sincronización** marca a Sugar Bloom en **rojo con "1 por subir"** | "La organizadora ve en vivo qué caja está sin internet y cuánto le falta subir." |
| 7 | 1:15 | **A:** desactivo el interruptor → **B:** la caja vuelve a verde y la venta aparece en *últimas subidas* | **Momento wow:** "Volvió la conexión y se subió sola. Si llega dos veces, se guarda una sola: cada venta lleva su propio id. Y si dos teléfonos venden sin internet la última marquesa, gana el que sincroniza primero y al otro le sale *rechazada, sin stock*: nunca queda negativo y nada se pierde." |
| 8 | 1:35 | **A:** toco el pedido de la tira de arriba → **Verificar y cobrar** → celebración y recibo | "Este pedido lo hizo una compradora escaneando el QR del stand, y pagó desde su teléfono por pago móvil. Verifico y queda cobrado, con su recibo. Si alguien repite una referencia, la app lo avisa." |
| 9 | 1:50 | **B:** **Reporte general** | "Y la organizadora ve el total del día por stand, por método de pago y por moneda, el efectivo en caja y las ventas hechas sin internet." |

**Si sobra tiempo (o en las preguntas):**
- **Página de la feria** (`/feria`): un solo carrito con un *Caja de dulces criollos* de Mi Dulce
  Roros + un *Póster A2 de videojuego* de Videogamerstachira + un *Sérum facial* de Asian Makeup →
  un número de pedido por stand.
- **Otras monedas:** en `gurumis`, cobrar en **euros** y dar vuelto en **pesos colombianos**.
- **Cuentas:** dónde está el dinero de cada stand (Caja $, Caja Bs, Pago móvil…).

## 4. Cómo usamos la IA (15 s)

> "Cada uno trabajó con su asistente de IA en el mismo repositorio. Primero escribimos el
> contrato de la API, y el repo fue la memoria compartida de los tres asistentes: reglas,
> contrato y estado. Las tareas eran Issues por rol, el asistente revisaba los cambios y
> hicimos commits pequeños los tres. Las decisiones las tomamos nosotros."

(Al hablar: "asistente de IA". No se nombran herramientas.)

## 5. Equipo y cierre (15 s)

| Persona | Rol | Qué construyó |
|---|---|---|
| Diego | Frontend | Caja, cobro y vuelto mixto, modo sin internet, panel de sincronización, pedidos, cuentas, página de la feria, reportes |
| José Javier | Backend + capitán | API en FastAPI, tasa BCV, ventas sin duplicar, sincronización, monedas, cuentas, pago por internet, servidor propio |
| Charlin | Integración, deploy y presentación | Catálogo del QR personalizable, pasaporte de la feria, prueba del giro, deploy y demo |

> "Caja de feria hace que cada emprendedor cobre en cualquier moneda, con o sin
> internet, sin perder una venta. Gracias."

---

## Preparar antes (en este orden)

**Cargar demo borra los datos**: se pulsa **primero** y después se prepara lo demás.

- [ ] **Antes de las 2:15:** enviar nombre del equipo + link del repo
      (https://github.com/josejaviergjj/hackathon-oficial) al WhatsApp de la organización.
1. [ ] **Desde 20 min antes nadie hace push** a `backend/` (ni a `frontend/`: el servidor se
       republica solo con cada push a `main`).
2. [ ] **5 min antes:** abrir https://184.174.38.224.sslip.io/api/health → `{"ok":true,...}`.
3. [ ] Entrar como `admin` → **Stands** → **Cargar datos de demo**. Si el panel ofrece
       restaurar un respaldo viejo: **NO** (sale el error de "datos de prueba anteriores").
4. [ ] **Teléfono:** inscribirse en https://184.174.38.224.sslip.io/pasaporte y anotar el
       código **PF-…**. En la ventana A, entrar como `gurumis`, vender 1 *Llavero tejido* con
       ese PF (queda 1 sello; el de Sugar Bloom en vivo completa *Explorador*).
5. [ ] **Teléfono:** abrir https://184.174.38.224.sslip.io/c/st-sugar-bloom, pedir algo
       pequeño y en *Paga desde tu teléfono* → Pago móvil → *Ya pagué* con una **referencia
       nueva** (no repetir una usada en las pruebas).
6. [ ] **Ventana A** (normal): cerrar sesión de `gurumis` y entrar como `sugarbloom` → Caja
       (abrir caja si lo pide). Comprobar que se ve el pedido en la tira de arriba.
       **Ventana B** (incógnito): `admin` → Sincronización.
7. [ ] Una sola pestaña de caja por navegador. Si la laptop se usó con otro usuario,
       borrar `caja.dispositivo` del localStorage.
8. [ ] En la laptop: `git pull` y `cd frontend && npm install && npm run build` (que
       compile). Abrir la app una vez con internet para que quede instalada.
9. [ ] Zoom del navegador al 125–150 %, notificaciones del PC en "No molestar", el QR de
       `st-sugar-bloom` se abre bien en otro teléfono.
10. [ ] Ensayo completo cronometrado al menos 2 veces (3 min justos).

**Plan B:**
- Video de 1–2 min del guion completo y capturas en `/docs`, grabados con tiempo.
- Si el VPS cae: https://hackathon-oficial.vercel.app (abrir antes
  https://hackathon-backend-ln8b.onrender.com/api/health y pulsar **Cargar demo**).
- Si cae el Wi-Fi: hotspot del teléfono. Respaldo local probado: backend
  `uvicorn app.main:app --port 3001` + frontend con `VITE_API_URL=http://localhost:3001/api`.

---

## Preguntas probables del jurado

| Pregunta | Respuesta corta |
|---|---|
| ¿Quién lo usaría? | Organizadores de ferias y bazares, y cada emprendedor desde su teléfono, sin comprar un punto de venta. |
| ¿Qué es lo más difícil técnicamente? | No duplicar ventas al sincronizar y no vender dos veces el último producto entre dos teléfonos sin internet. |
| ¿Cómo evitan duplicados? | Cada venta lleva un UUID creado en el dispositivo; el servidor la guarda una sola vez por ese id (`ya_existia`). |
| ¿Y si dos teléfonos venden el último sin internet? | Dentro de una misma subida gana la venta hecha primero (`hechaEn`). Entre dos dispositivos gana el que sincroniza primero; al otro le sale **rechazada / SIN_STOCK** y se le muestra al vendedor. El stock nunca queda negativo y nada se pierde. |
| ¿Qué pasa si cambia la tasa? | Cada venta guarda la tasa con la que se cobró; el reporte de hoy no cambia mañana. |
| ¿Y si cambian los métodos de pago o las monedas? | El organizador los crea desde la app (euros, pesos, Zelle, Binance…); vienen de `GET /config`, no están fijos en el código. |
| ¿Cómo detectan pagos móviles repetidos? | Cada referencia queda registrada: si se repite en otra venta o en otro pedido, se rechaza o queda como alerta en el reporte del día. |
| ¿Qué no funciona todavía? | (decir con honestidad lo que falte el día de la demo) |

---

## Prueba del giro: el último producto en dos pestañas

Hacerla **antes** de la demo (y después pulsar **Cargar demo** para dejar los datos limpios).
El producto preparado para esto es **"Última marquesa entera"** de Sugar Bloom
(`st-sugar-bloom`, stock 1; la demo no la vende).

1. Abrir dos pestañas (o un navegador normal y uno en incógnito) y entrar como `sugarbloom` en las dos.
2. Esperar a que las dos carguen el catálogo (stock local de la marquesa = 1).
3. Activar **"Simular sin internet"** en las dos.
4. Vender la marquesa en la pestaña A y luego en la pestaña B.
   - Esperado: en cada pestaña la venta queda en la cola y la marquesa pasa a stock 0
     (en esa misma pestaña ya no deja venderla otra vez).
5. Desactivar el interruptor en A → sincroniza → `creada`.
6. Desactivar el interruptor en B → sincroniza → **`rechazada` con `SIN_STOCK`**, y la
   app se lo muestra al vendedor (no desaparece en silencio).
7. Repetir la sincronización en A (o recargar con la cola) → `ya_existia`, no se duplica.
8. Entrar como `admin` → reporte: **1 sola venta** de la marquesa.

| Resultado | Fecha / hora | Quién probó | Notas |
|---|---|---|---|
| ☑ OK ☐ Falla | 2026-12-11 13:07 | Charlin | Con los datos anteriores (la "Última torta de chocolate" del stand de café, mismo caso). Dos dispositivos, cada uno con su cola. Los dos vendieron sin internet y la vieron Agotado. A sincronizó: creada. B sincronizó: rechazada con aviso «otro dispositivo vendió el último». Reenviar la de A: ya_existia. |
| ☐ OK ☐ Falla | | | Repetir con la "Última marquesa entera" en https://184.174.38.224.sslip.io |

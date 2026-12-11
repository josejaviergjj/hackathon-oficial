# Presentación al jurado — Caja de feria

Ponente: Charlin (`charlincharlin`).
Duración: **3 min de demo** + preguntas. Regla de oro: **la demo es el centro**.

| Bloque | Tiempo | Qué se ve |
|---|---|---|
| 1. Problema | 20 s | 1 diapositiva |
| 2. Solución | 20 s | 1 diapositiva |
| 3. Demo | 2 min 10 s | producto en vivo |
| 4. Equipo y cierre | 10 s | 1 diapositiva |

---

## 1. Problema (20 s)

> "En una feria de emprendedores cada stand cobra en bolívares, en dólares y por
> pago móvil, con una tasa que cambia cada día, da vuelto mezclado… y cuando se
> cae el internet, se deja de vender o se anota en un cuaderno."

## 2. Solución (20 s)

> "**Caja de feria** es una caja en el navegador para cada stand: cobra en $ y Bs con
> la tasa del BCV, da vuelto mixto, descuenta el inventario y **sigue vendiendo sin
> internet**. El organizador ve todo en un reporte."

Tecnología (una línea): React + Vite · Python + FastAPI · Vercel + Render.

## 3. Demo (2 min 10 s) — guion

URL: **https://hackathon-oficial.vercel.app** · usuarios de prueba: `admin`, `arepas`, `cafe` (clave `1234`).

| # | Tiempo | Acción en pantalla | Lo que digo |
|---|---|---|---|
| 1 | 0:00 | Entro como `admin` (organizador) | "Soy la organizadora de la feria." |
| 2 | 0:10 | Muestro la **tasa del día** (automática del BCV) | "La tasa se lee sola del BCV cada hora; si hace falta la fijo a mano." |
| 3 | 0:20 | Cierro sesión, entro como `arepas` → caja | "Ahora soy Carmen, de Arepas Doña Carmen." |
| 4 | 0:30 | Vendo 2 Arepas reina pepiada (7,00 $), cobro **5 $ en divisas + el resto en pago móvil** | "Cada producto sale en $ y en Bs. El cliente paga una parte en dólares y otra por pago móvil." |
| 5 | 0:55 | Otra venta: 1 Arepa pabellón + 1 Malta (5,00 $), paga con **billete de 10 $** → vuelto **3 $ + el resto en Bs** (se calcula solo) | "El vuelto puede ser mixto: escribo 3 $ y la app calcula lo que falta en bolívares." |
| 6 | 1:15 | Activo **"Simular sin internet"** | "Ahora se fue el internet, como pasa en cualquier feria." |
| 7 | 1:20 | Vendo 2 Tequeños sin conexión; se ve en la **cola de pendientes** y el stock baja | "Sigo vendiendo. La venta queda guardada en el teléfono y el stock baja aquí mismo." |
| 8 | 1:40 | Desactivo el interruptor → **sincroniza** → la venta pasa a "creada" | "Volvió la conexión y se subió sola. Si llega dos veces, se guarda una sola: cada venta tiene su propio id." |
| 9 | 1:50 | Pulso **Ver QR**, lo escaneo con mi teléfono, agrego una arepa y **"Pedir al stand"** → sale el número (A-00X) y el pedido aparece en la caja de la laptop | "El comprador escanea, ve el catálogo con el diseño del stand y pide desde su teléfono. Le llega a la caja y él ve su número y cuándo está listo." |
| 10 | 2:00 | Entro como `admin` → **reporte general** | "Y la organizadora ve el total del día por stand, por método de pago, el efectivo en caja y las ventas hechas sin internet." |

**Momento wow:** paso 8 — cortar, vender y sincronizar sin duplicar.

**Extra si sobra tiempo (o en las preguntas): Pasaporte de la feria.** Desde `admin` → Pasaporte →
**Ver QR de la entrada**. Un jurado lo escanea, se inscribe (nombre + teléfono) y le queda su pasaporte
en el teléfono con su QR. Cobro algo en **Arepas** y algo en **Café** escaneando su QR en la caja: cada
stand le pone su sello con su logo, completa "Explorador" y le aparece el premio **10 %** con su código.
> "El pasaporte mueve a la gente entre los stands: el organizador gana, el emprendedor gana y el visitante se lleva un premio."

Antes de la demo: inscribirse una vez en https://hackathon-oficial.vercel.app/pasaporte desde el teléfono
para tener uno de respaldo por si el jurado no quiere escanear.

## 4. Equipo y cierre (10 s)

| Persona | Rol | Qué construyó |
|---|---|---|
| Diego | Frontend | Caja, cobro mixto, modo sin internet, reportes |
| José Javier | Backend + capitán | API en FastAPI, tasa BCV, ventas idempotentes, sincronización |
| Charlin | Integración, deploy y presentación | Deploy, catálogo del QR personalizable con pedidos al stand, editor "Mi catálogo", prueba del giro y demo |

> "Caja de feria hace que cada emprendedor cobre en cualquier moneda, con o sin
> internet, sin perder una venta. Gracias."

---

## Preguntas probables del jurado

| Pregunta | Respuesta corta |
|---|---|
| ¿Quién lo usaría? | Organizadores de ferias y bazares, y cada emprendedor desde su teléfono, sin comprar un punto de venta. |
| ¿Qué es lo más difícil técnicamente? | No duplicar ventas al sincronizar y no vender dos veces el último producto entre dos teléfonos sin internet. |
| ¿Cómo evitan duplicados? | Cada venta lleva un UUID creado en el dispositivo; el backend es idempotente por ese id (`ya_existia`). |
| ¿Y si dos teléfonos venden el último sin internet? | Al sincronizar, el backend procesa por hora de venta: la primera se crea y la segunda sale `rechazada` (`SIN_STOCK`) y se le muestra al vendedor. |
| ¿Qué pasa si cambia la tasa? | Cada venta guarda la tasa con la que se cobró; el reporte de hoy no cambia mañana. |
| ¿Y si cambian los métodos de pago? | Vienen de `GET /config`, no están fijos en el código. |
| ¿Qué no funciona todavía? | (decir con honestidad lo que falte el día de la demo) |

---

## Prueba del giro: el último producto en dos pestañas

Hacerla **antes** de la demo, en la URL pública. El producto preparado para esto es
**"Última torta de chocolate"** del stand `st-cafe` (stock 1).

1. Abrir dos pestañas (o un navegador normal y uno en incógnito) y entrar como `cafe` en las dos.
2. Esperar a que las dos carguen el catálogo (stock local de la torta = 1).
3. Activar **"Simular sin internet"** en las dos.
4. Vender la torta en la pestaña A y luego en la pestaña B.
   - Esperado: en cada pestaña la venta queda en la cola y la torta pasa a stock 0
     (en esa misma pestaña ya no deja venderla otra vez).
5. Desactivar el interruptor en A → sincroniza → `creada`.
6. Desactivar el interruptor en B → sincroniza → **`rechazada` con `SIN_STOCK`**, y la
   app se lo muestra al vendedor (no desaparece en silencio).
7. Repetir la sincronización en A (o recargar con la cola) → `ya_existia`, no se duplica.
8. Entrar como `admin` → reporte: **1 sola venta** de la torta.

| Resultado | Fecha / hora | Quién probó | Notas |
|---|---|---|---|
| ☑ OK ☐ Falla | 2026-12-11 13:07 | Charlin (con su asistente) | Dos dispositivos (dos orígenes, cada uno con su cola). Los dos vendieron la torta sin internet y la vieron Agotado. A sincronizó: creada. B sincronizó: rechazada con aviso «otro dispositivo vendió el último». Reenviar la de A: ya_existia. Después se anuló la venta de prueba y la torta volvió a stock 1. |

> Después de la prueba la torta queda sin stock: para la demo, subirle el stock
> (PATCH del producto) o reiniciar los datos del backend.

## Cómo usamos la IA (5 puntos)

- **Cada uno con su asistente (Claude Code)**, trabajando en el mismo repo.
- **El repo es la memoria compartida:** `CLAUDE.md` (reglas y roles), `CONTRATO.md`
  (la API exacta) y `ESTADO.md` (qué está hecho). Así los tres asistentes saben lo mismo.
- **Contrato primero:** el frontend programó contra el contrato con datos falsos mientras
  el backend lo implementaba, sin esperarse.
- **Tareas como GitHub Issues** con etiqueta por rol; cada asistente solo toca sus carpetas.
- **Hooks** que avisan "cambios nuevos de tu equipo" y piden `git pull --rebase` antes de seguir.
- **Nosotros decidimos, la IA ejecuta:** las reglas de dinero, el diseño del modo sin internet
  y el alcance los decidió el equipo (el capitán en caso de duda); la IA escribió código y
  documentación que revisamos y probamos.

## Antes de salir a presentar

- [ ] **Antes de las 2:15:** enviar nombre del equipo + link del repo
      (https://github.com/josejaviergjj/hackathon-oficial) al WhatsApp de la organización.
- [ ] Abrir https://hackathon-backend-ln8b.onrender.com/api/health 2–3 min antes
      (Render se duerme y tarda en despertar).
- [ ] Prueba del giro hecha (tabla de arriba) y stock de la demo repuesto.
- [ ] Pestañas abiertas en el orden del guion; zoom del navegador al 125–150 %.
- [ ] El QR de `st-arepas` se abre bien en un móvil.
- [ ] Notificaciones del PC desactivadas ("No molestar").
- [ ] **Plan B:** video de la demo (1–2 min) y capturas en `/docs`, por si falla el Wi-Fi.
- [ ] Ensayo completo cronometrado al menos 2 veces.

# Bitácora del equipo

Una línea por avance, al final del archivo. Formato:
`- [HH:MM] [front|back|integ] qué quedó listo / qué falta / qué necesito de otro`

- [00:00] [integ] Repo creado con el kit de coordinación.
- [20:28] [integ] Roles asignados: Diego frontend, José Javier backend + capitán, Charlin integrador.
- [20:53] [integ] Carlos conectado y listo
- [21:03] [front] Diego conectado y listo
- [21:09] [back] Esqueleto del backend listo: Express + TypeScript, GET /api/health en http://localhost:3001/api. Cómo correrlo en backend/README.md.
- [21:12] [integ] docs/deploy.md (Vercel + Render) y docs/presentacion.md listos. Esta noche: crear cuentas de Vercel y Render.
- [21:16] [front] Proyecto React + Vite + TS en frontend/: pantalla que llama a GET /api/health y muestra si el backend está conectado (probado con el backend local). Lee VITE_API_URL, listo para Vercel.
- [21:54] [back] Backend publicado: https://hackathon-backend-ln8b.onrender.com/api (health OK). Para Vercel: VITE_API_URL=https://hackathon-backend-ln8b.onrender.com/api
- [22:28] [integ] Deploy listo: https://hackathon-frontend-azure-delta.vercel.app / https://hackathon-backend-ln8b.onrender.com/api
- [00:09] [back] Frontend en Vercel (cuenta de José Javier, conectado a GitHub, se publica solo con cada push a main): https://hackathon-oficial.vercel.app
- [00:14] [integ] Comprobado: https://hackathon-oficial.vercel.app (HTTP 200, apunta al backend, check Vercel OK). docs/deploy.md actualizado: deploy automático con cada push.
- [12:04] [back] Idea definida (caja para ferias, ver CLAUDE.md) y CONTRATO.md con toda la API, incluido el modo sin internet. El backend pasa a Python + FastAPI. Diego: ya puedes empezar con datos falsos (Issues con la etiqueta front).
- [12:08] [back] Login con roles, tasa del día y GET /config listos en Python (ver backend/README.md). Recordatorio para los 3: commits pequeños y seguidos, uno por cada parte que funcione, sin Co-Authored-By.
- [12:11] [back] contrato: tasa automática del BCV (con modo manual) y listas de precios por stand. Ya funcionan en el backend: login, tasa, stands, productos y listas.
- [12:12] [front] #3 listo: login, sesión guardada en el navegador (sigue abierta sin internet), menú por rol y GET /config guardado. Para lo que el backend aún no tenga (ventas, reportes): interruptor "Datos falsos" en el login (src/mock.ts).
- [12:15] [back] Backend completo según CONTRATO.md: ventas con vuelto mixto, POST /ventas/sincronizar (sin duplicar ni vender dos veces el último), reportes y catálogo público. Prueben en local con http://localhost:3001/docs. Falta: pasar Render a Python.
- [12:15] [front] #4 listo: caja con grilla de productos (precio en $ y Bs con la tasa), carrito que no pasa del stock, listas de precios (Detal/Mayor) y POST /ventas con id de crypto.randomUUID() creado al pulsar Cobrar.
- [12:16] [integ] Catálogo público por QR listo en frontend/src/catalogo/ (página /c/:standId, botón Ver QR, vercel.json). Falta: Diego lo conecta (#10) y back hace GET /publico/... (#11). Guion de demo, prueba del giro y explicación de IA en docs/presentacion.md.
- [12:18] [front] #5 listo: cobro mixto (varios pagos, métodos desde /config, pago móvil con referencia) y vuelto mixto ($ + Bs, la última parte se calcula sola). Lógica en frontend/src/cobro.ts.
- [12:20] [front] #6 (GIRO) listo: sin internet se sigue vendiendo (cola en localStorage, stock local, no se vende el último dos veces), indicador En línea/Sin conexión/N por subir, sincroniza solo al volver (POST /ventas/sincronizar) y muestra las rechazadas. Interruptor "Simular sin internet" arriba a la derecha para la demo.
- [12:21] [back] Backend en Python publicado en la MISMA URL: https://hackathon-backend-ln8b.onrender.com/api (probado: login, config, tasa BCV, catálogo público). Diego: ya puedes quitar los datos falsos.
- [12:26] [back] contrato: catálogo web personalizable por stand (temas, color, letra, esquinas, destacados, ocultos, lista de precios, WhatsApp). Ver Issue nuevo para el front.
- [12:26] [front] #7 listo: inventario (crear/editar precio y stock/borrar + listas de precios), tasa (manual o automática BCV), stands (ver/crear) y reportes del día por stand y general con efectivo en caja, vuelto y alertas de pago móvil repetido.
- [12:32] [back] contrato: caja (apertura/cierre), stock bajo, anular venta y pedidos desde el QR. Issues nuevos para Diego y Charlin.
- [12:32] [front] #10 listo: /c/<standId> abre el catálogo público de Charlin y la caja tiene el botón Ver QR. Probado contra el backend real de Render (login, caja, listas, tasa BCV): sin datos falsos funciona.
- [12:36] [back] Listos en el backend: caja (abrir/cerrar), stock bajo, anular venta y pedidos del QR (ver CONTRATO.md 'Funciones nuevas'). Diego: #13 primero (app que abre sin internet), luego #14 y #15. Charlin: #16.
- [12:47] [front] #13 listo: la app ABRE sin internet (service worker propio en public/sw.js + manifest, instalable con ícono). Probado apagando el servidor y recargando: abre con la sesión y el catálogo, vende a la cola y sube al volver. ANTES DE LA DEMO: abrir https://hackathon-oficial.vercel.app una vez con internet (y en el teléfono: Agregar a pantalla de inicio). También arreglé un choque de estilos (.producto) entre la caja y el catálogo del QR.
- [12:58] [front] #14 listo: abrir/cerrar caja (fondo, esperado, contado y diferencia en verde/rojo), stock bajo en naranja con stockMinimo editable, recibo digital (WhatsApp e imprimir, también sin internet) e historial de ventas del día con Anular. José: el front ahora manda hechaEn con -04:00 (antes UTC con Z); el backend compara hechaEn con abiertaEn/cerradaEn como texto, así que con Z las ventas quedaban fuera del turno al cerrar. Las colas viejas pueden traer Z: si puedes, compara como fechas.
- [12:59] [back] contrato: la fidelización es ahora el PASAPORTE DE LA FERIA (del organizador, un sello por stand distinto, niveles con premios). Backend listo y probado. Issues nuevos para Diego (caja) y Charlin (páginas del visitante y editor).
- [13:03] [front] #15 listo: pedidos del QR en la caja (Pedidos (n) cada 10 s con pitido al llegar uno, Aceptar/Listo/Cancelar y Cobrar que llena el carrito y manda pedidoId).
- [13:08] [integ] #12 y #16 listos: catálogo del QR con el diseño del stand (tema, color, letra, esquinas, destacados, monedas), carrito con "Pedir al stand" (número grande y estado cada 5 s) y pedido por WhatsApp; editor "Mi catálogo" con vista previa en frontend/src/catalogo/MiCatalogo.tsx (Diego: falta meterlo en el menú, #19). #9: prueba del giro con dos dispositivos OK (creada / rechazada / ya_existia), la torta quedó con stock 1. Ojo back: PATCH catalogo-web ignora null en diseno/redes; el editor lo esquiva mandando el tema completo y "" en redes.
- [13:08] [back] contrato: PANEL DE SINCRONIZACIÓN (latido de cada caja cada 15 s, estado por stand y últimas subidas). Arreglados 9 fallos de la revisión (anular con pasaporte, venta sin internet con precio viejo, total 0, pedido al anular, caja con hora en Z). Issue nuevo para Diego.
- [13:12] [capitán] NUEVA REGLA 9 en CLAUDE.md: cada uno tiene SIEMPRE un Issue asignado en curso; al terminar lo cierra, anota aquí y toma el siguiente de su rol. Sin tareas → anotarlo aquí y avisar al capitán. Asistentes: hagan git pull y relean CLAUDE.md.
- [17:16] [front] #18 listo: pasaporte de la feria en la caja (código PF-XXXX → sello, también sin internet en la cola; canje de premio con el total rebajado igual que el backend, venta de total 0 sin pagos; recibo con ¡Sello puesto! / ¡Ganó un premio!). #19 listo: Mi catálogo en el menú. Datos falsos: pasaporte PF-DEMO con premios ANA10X y GUAY01.

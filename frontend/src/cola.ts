// Ventas sin internet: cola de pendientes, stock local y sincronización.
// Reglas en CONTRATO.md ("Sin internet"):
//  - cada venta lleva un id creado en el dispositivo (no se duplica al reenviar);
//  - sin conexión la venta va a la cola y baja el stock LOCAL;
//  - al volver: POST /ventas/sincronizar; creada/ya_existia salen de la cola,
//    las rechazadas se le muestran al vendedor (nunca se pierden en silencio).

import { useSyncExternalStore } from 'react'
import { ApiError, crearVenta, getHealth, SinConexionError, sincronizarVentas } from './api'
import { CLAVES, guardar, leer } from './almacenLocal'
import { totalUsd } from './precios'
import { hayConexion, sePuedeIntentar, suscribirRed } from './red'
import { dispositivo } from './dispositivo'
import type { Producto, Venta, VentaNueva } from './tipos'

export interface Rechazada {
  venta: VentaNueva
  totalUsd: number
  codigo: string
  error: string
}

interface EstadoCola {
  cola: VentaNueva[]
  rechazadas: Rechazada[]
  sincronizando: boolean
  /** Sube cada vez que cambia el catálogo guardado (para que la caja lo relea). */
  versionCatalogo: number
  ultimoError: string | null
}

let estado: EstadoCola = {
  cola: leer(CLAVES.cola, []),
  rechazadas: leer(CLAVES.rechazadas, []),
  sincronizando: false,
  versionCatalogo: 0,
  ultimoError: null,
}
const oyentes = new Set<() => void>()

function cambiar(cambios: Partial<EstadoCola>) {
  estado = { ...estado, ...cambios }
  if (cambios.cola) guardar(CLAVES.cola, estado.cola)
  if (cambios.rechazadas) guardar(CLAVES.rechazadas, estado.rechazadas)
  oyentes.forEach((o) => o())
}

export function useCola() {
  return useSyncExternalStore(
    (o) => {
      oyentes.add(o)
      return () => oyentes.delete(o)
    },
    () => estado,
  )
}

// ---------- Stock local ----------

/** Resta del stock lo que está en ventas aún no subidas. */
function restarPendientes(productos: Producto[], cola: VentaNueva[]): Producto[] {
  return productos.map((p) => {
    const pendiente = cola
      .flatMap((v) => v.items)
      .filter((it) => it.productoId === p.id)
      .reduce((s, it) => s + it.cantidad, 0)
    return pendiente ? { ...p, stock: Math.max(0, p.stock - pendiente) } : p
  })
}

/** Guarda el catálogo que llegó del servidor, descontando las ventas pendientes. */
export function guardarCatalogo(standId: string, delServidor: Producto[]) {
  guardar(CLAVES.productos(standId), restarPendientes(delServidor, estado.cola))
  cambiar({ versionCatalogo: estado.versionCatalogo + 1 })
}

function descontarLocal(v: VentaNueva) {
  const productos = leer<Producto[]>(CLAVES.productos(v.standId), [])
  guardar(CLAVES.productos(v.standId), restarPendientes(productos, [v]))
  cambiar({ versionCatalogo: estado.versionCatalogo + 1 })
}

// ---------- Vender ----------

export type ResultadoVenta = { tipo: 'en_linea'; venta: Venta } | { tipo: 'en_cola' }

/**
 * Registra la venta. Con conexión la manda al backend; si no hay conexión
 * (o se cae en el intento) la deja en la cola. Los errores de negocio
 * (SIN_STOCK, PAGO_NO_CUADRA…) se lanzan como ApiError.
 */
export async function vender(v: VentaNueva): Promise<ResultadoVenta> {
  const productos = leer<Producto[]>(CLAVES.productos(v.standId), [])
  for (const it of v.items) {
    const p = productos.find((x) => x.id === it.productoId)
    if (!p || p.stock < it.cantidad)
      throw new ApiError(`Ya no quedan ${p?.nombre ?? 'de ese producto'}`, 'SIN_STOCK', 409)
  }

  if (hayConexion()) {
    try {
      const venta = await crearVenta({ ...v, sinConexion: false })
      descontarLocal(v)
      return { tipo: 'en_linea', venta }
    } catch (e) {
      if (!(e instanceof SinConexionError)) throw e
      // Se cayó la conexión en el intento: a la cola (el id evita duplicados).
    }
  }
  const enCola = { ...v, sinConexion: true }
  // Relee la cola guardada por si otra pestaña la cambió (no pisar sus ventas).
  const guardada = leer<VentaNueva[]>(CLAVES.cola, estado.cola)
  cambiar({ cola: [...guardada.filter((x) => x.id !== enCola.id), enCola] })
  descontarLocal(enCola)
  return { tipo: 'en_cola' }
}

// ---------- Sincronizar ----------

export async function sincronizar(): Promise<void> {
  if (estado.sincronizando || estado.cola.length === 0 || !sePuedeIntentar()) return
  const enviadas = estado.cola
  cambiar({ sincronizando: true, ultimoError: null })
  try {
    const { resultados, productos } = await sincronizarVentas(enviadas, dispositivo().id)
    guardar(CLAVES.ultimaSincronizacion, new Date().toISOString())
    const listas = new Set(resultados.filter((r) => r.estado !== 'rechazada').map((r) => r.id))
    const nuevasRechazadas: Rechazada[] = resultados
      .filter((r) => r.estado === 'rechazada')
      .flatMap((r) => {
        const venta = enviadas.find((v) => v.id === r.id)
        if (!venta) return []
        const prods = leer<Producto[]>(CLAVES.productos(venta.standId), [])
        return [{
          venta,
          totalUsd: totalUsd(venta.items, prods, venta.listaId),
          codigo: r.codigo ?? 'RECHAZADA',
          error: r.error ?? 'El servidor rechazó la venta',
        }]
      })
    const resueltas = new Set([...listas, ...nuevasRechazadas.map((r) => r.venta.id)])
    // Las que entraron a la cola mientras sincronizábamos se quedan.
    cambiar({
      cola: estado.cola.filter((v) => !resueltas.has(v.id)),
      rechazadas: [...estado.rechazadas, ...nuevasRechazadas],
    })
    const standId = productos[0]?.standId ?? enviadas[0]?.standId
    if (standId) guardarCatalogo(standId, productos)
  } catch (e) {
    cambiar({ ultimoError: e instanceof SinConexionError ? null : (e as Error).message })
  } finally {
    cambiar({ sincronizando: false })
  }
}

export function descartarRechazadas(standId: string) {
  cambiar({ rechazadas: estado.rechazadas.filter((r) => r.venta.standId !== standId) })
}

// ---------- Varias pestañas ----------
// Si otra pestaña de este navegador cambia la cola, la tomamos (así no se pisan).
window.addEventListener('storage', (e) => {
  if (e.key === CLAVES.cola || e.key === CLAVES.rechazadas)
    cambiar({ cola: leer(CLAVES.cola, []), rechazadas: leer(CLAVES.rechazadas, []) })
})

// ---------- Automático ----------
// Al recuperar la conexión se sincroniza solo. Si la última llamada falló
// (sin que el navegador lo note), cada 5 s probamos /health para volver.

let estabaEnLinea = hayConexion()
suscribirRed(() => {
  const ahora = hayConexion()
  if (ahora && !estabaEnLinea) sincronizar()
  estabaEnLinea = ahora
})

setInterval(() => {
  if (!sePuedeIntentar()) return
  if (!hayConexion()) getHealth().catch(() => {})
  else if (estado.cola.length > 0) sincronizar()
}, 5000)

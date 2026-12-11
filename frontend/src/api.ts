// Cliente de la API. Los endpoints y formatos salen de CONTRATO.md.
// En local apunta a http://localhost:3001/api; en producción se define
// VITE_API_URL (por ejemplo en el panel de Vercel).

import { CLAVES, guardar, leer } from './almacenLocal'
import { responderFalso } from './mock'
import { marcarExito, marcarFallo, sePuedeIntentar } from './red'
import type {
  Config,
  EstadoCaja,
  ListaPrecios,
  EstadoDispositivos,
  Latido,
  Pasaporte,
  Pedido,
  PorMoneda,
  PremioConsultado,
  Producto,
  ReporteGeneral,
  ReporteStand,
  RespuestaSync,
  Sesion,
  SesionCaja,
  Stand,
  Tasa,
  Usuario,
  Venta,
  VentaNueva, Cuenta, DatosCobro, MetodoPago, CuentaNueva, CuentasStand, LibroCuenta, MonedaConfig, ResumenCuentas } from './tipos'

export const API_URL: string =
  import.meta.env.VITE_API_URL ?? 'http://localhost:3001/api'

/** El backend respondió con un error del contrato: { error, codigo }. */
export class ApiError extends Error {
  codigo: string
  estado: number
  constructor(mensaje: string, codigo: string, estado: number) {
    super(mensaje)
    this.codigo = codigo
    this.estado = estado
  }
}

/** No se pudo hablar con el backend (sin internet, servidor caído, etc.). */
export class SinConexionError extends Error {
  constructor() {
    super('Sin conexión con el servidor')
  }
}

// ---- Datos falsos (mientras el backend no tenga los endpoints) ----
export function usandoDatosFalsos(): boolean {
  const elegido = leer<boolean | null>(CLAVES.datosFalsos, null)
  return elegido ?? import.meta.env.VITE_DATOS_FALSOS === '1'
}
export function setDatosFalsos(valor: boolean): void {
  guardar(CLAVES.datosFalsos, valor)
}

// ---- Token de la sesión ----
let token: string | null = leer<Sesion | null>(CLAVES.sesion, null)?.token ?? null
export function setToken(t: string | null): void {
  token = t
}

const TIEMPO_MAXIMO_MS = 15000

async function request<T>(metodo: string, ruta: string, cuerpo?: unknown, aunqueSimulado = false): Promise<T> {
  // "Simular sin internet" o navegador sin red: ni lo intentamos.
  // (El latido sí sale con la simulación activa, para que el panel la marque.)
  if (aunqueSimulado ? !navigator.onLine : !sePuedeIntentar()) throw new SinConexionError()
  try {
    const r = await llamar<T>(metodo, ruta, cuerpo)
    marcarExito()
    return r
  } catch (e) {
    if (e instanceof SinConexionError) marcarFallo()
    else if (e instanceof ApiError) marcarExito() // el servidor respondió
    throw e
  }
}

async function llamar<T>(metodo: string, ruta: string, cuerpo?: unknown): Promise<T> {
  let estado: number
  let datos: unknown

  if (usandoDatosFalsos()) {
    ;({ estado, cuerpo: datos } = await responderFalso(metodo, ruta, cuerpo, token))
  } else {
    let res: Response
    try {
      res = await fetch(`${API_URL}${ruta}`, {
        method: metodo,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
        signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS),
      })
    } catch {
      throw new SinConexionError()
    }
    // 502/503/504: el servidor no está (Render dormido o caído) => como sin internet.
    if (res.status >= 502 && res.status <= 504) throw new SinConexionError()
    estado = res.status
    datos = estado === 204 ? null : await res.json().catch(() => null)
  }

  if (estado >= 400) {
    const d = datos as { error?: unknown; codigo?: unknown } | null
    throw new ApiError(
      typeof d?.error === 'string' ? d.error : `HTTP ${estado}`,
      typeof d?.codigo === 'string' ? d.codigo : `HTTP_${estado}`,
      estado,
    )
  }
  return datos as T
}

// ---- Endpoints (uno por línea de CONTRATO.md) ----
export interface EstadoDatos {
  creadosEn: string
  origen: 'semilla' | 'demo' | string
  restauradosEn?: string | null
  ventas?: number
}
export const getHealth = () => request<{ ok: boolean; datos?: EstadoDatos }>('GET', '/health')

// ---- Respaldo y datos de demo (CONTRATO.md "Que no se pierdan los datos") ----
export interface Respaldo {
  version: number
  creadoEn: string
  datosCreadosEn: string
  datos: Record<string, unknown>
}
export const getRespaldo = () => request<Respaldo>('GET', '/respaldo')
export const restaurarRespaldo = (r: Respaldo) =>
  request<{ ok: boolean; ventas: number; ventasQueLlegaronDespues: number }>('POST', '/respaldo', r)
export interface ResultadoDemo {
  ok: boolean
  ventas: number
  anuladas: number
  totalUsd: number
  pasaportes: number
  premios: number
  pasaporteDemo?: { codigo: string; llave: string; nombre: string }
}
export const cargarDemo = () => request<ResultadoDemo>('POST', '/demo/cargar', { reiniciar: true })
export const getConfig = (standId?: string | null) =>
  request<Config>('GET', standId ? `/config?standId=${encodeURIComponent(standId)}` : '/config')

export const login = (usuario: string, clave: string) =>
  request<Sesion>('POST', '/auth/login', { usuario, clave })
/** Organizador: entra a la caja de un stand como si fuera su dueño. */
export const entrarComoStand = (standId: string) => request<Sesion>('POST', `/auth/como/${encodeURIComponent(standId)}`)
export const getYo = () => request<Usuario>('GET', '/auth/yo')

export const getTasa = () => request<Tasa>('GET', '/tasa')
export const putTasa = (bsPorUsd: number) => request<Tasa>('PUT', '/tasa', { bsPorUsd })
export const tasaAutomatica = () => request<Tasa>('POST', '/tasa/automatica')

export const getStands = () => request<Stand[]>('GET', '/stands')
export const crearStand = (nombre: string, usuario: string) =>
  request<Stand>('POST', '/stands', { nombre, usuario })

export const getStand = (standId: string) => request<Stand>('GET', `/stands/${standId}`)

export const getListas = (standId: string) =>
  request<ListaPrecios[]>('GET', `/stands/${standId}/listas`)
export const crearLista = (standId: string, nombre: string) =>
  request<ListaPrecios>('POST', `/stands/${standId}/listas`, { nombre })
export const borrarLista = (id: string) => request<null>('DELETE', `/listas/${id}`)

export const getProductos = (standId: string) =>
  request<Producto[]>('GET', `/stands/${standId}/productos`)
export const crearProducto = (standId: string, p: Omit<Producto, 'id' | 'standId'>) =>
  request<Producto>('POST', `/stands/${standId}/productos`, p)
/** En `precios`, un valor null quita el precio de esa lista. */
export type CambiosProducto = Partial<Omit<Producto, 'id' | 'standId' | 'precios'>> & {
  precios?: Record<string, number | null>
}
export const editarProducto = (id: string, cambios: CambiosProducto) =>
  request<Producto>('PATCH', `/productos/${id}`, cambios)
export const borrarProducto = (id: string) => request<null>('DELETE', `/productos/${id}`)

export const crearVenta = (venta: VentaNueva) => request<Venta>('POST', '/ventas', venta)
export const sincronizarVentas = (ventas: VentaNueva[], dispositivoId?: string) =>
  request<RespuestaSync>('POST', '/ventas/sincronizar', { ventas, ...(dispositivoId ? { dispositivoId } : {}) })

// ---- Panel de sincronización ----
export const mandarLatido = (l: Latido) =>
  request<{ ok: true; servidorEn: string; sinConexionTras: number }>('POST', '/dispositivos/latido', l, true)
export const getEstadoDispositivos = () => request<EstadoDispositivos>('GET', '/dispositivos/estado')
export const anularVenta = (id: string, motivo: string) =>
  request<Venta>('POST', `/ventas/${id}/anular`, { motivo })

export const getCaja = (standId: string) => request<EstadoCaja>('GET', `/stands/${standId}/caja`)
export const abrirCaja = (standId: string, fondo: PorMoneda) =>
  request<SesionCaja>('POST', `/stands/${standId}/caja/abrir`, { fondo })
export const cerrarCaja = (standId: string, contado: PorMoneda, nota: string | null) =>
  request<SesionCaja>('POST', `/stands/${standId}/caja/cerrar`, { contado, nota })

export const getPedidos = (standId: string, estados: Pedido['estado'][]) =>
  request<Pedido[]>('GET', `/stands/${standId}/pedidos?estado=${estados.join(',')}`)
export const cambiarEstadoPedido = (id: string, estado: 'aceptado' | 'listo' | 'cancelado') =>
  request<Pedido>('PATCH', `/pedidos/${id}`, { estado })

export const getPasaporte = (codigo: string) =>
  request<Pasaporte>('GET', `/pasaporte/tarjetas/${encodeURIComponent(codigo)}`)
export const getPremio = (codigo: string) =>
  request<PremioConsultado>('GET', `/pasaporte/premios/${encodeURIComponent(codigo)}`)

export const getVentas = (filtro: { standId?: string; fecha?: string } = {}) =>
  request<Venta[]>('GET', `/ventas?${new URLSearchParams(filtro)}`)

export const getReporteStand = (standId: string, fecha?: string) =>
  request<ReporteStand>('GET', `/reportes/stand/${standId}${fecha ? `?fecha=${fecha}` : ''}`)
export const getReporteGeneral = (fecha?: string) =>
  request<ReporteGeneral>('GET', `/reportes/general${fecha ? `?fecha=${fecha}` : ''}`)

/** Texto para mostrar cualquier error al usuario. */
export function mensajeDeError(e: unknown): string {
  if (e instanceof SinConexionError) return 'Sin conexión con el servidor.'
  if (e instanceof Error) return e.message
  return 'Error desconocido'
}

// ---- Cuentas (dónde está el dinero) ----
export const getCuentas = (standId: string) => request<CuentasStand>('GET', `/stands/${encodeURIComponent(standId)}/cuentas`)
export const crearCuenta = (standId: string, c: CuentaNueva) =>
  request<Cuenta>('POST', `/stands/${encodeURIComponent(standId)}/cuentas`, c)
export const editarCuenta = (id: string, c: Partial<CuentaNueva> & { activa?: boolean }) =>
  request<Cuenta>('PATCH', `/cuentas/${encodeURIComponent(id)}`, c)
export const getLibro = (id: string) => request<LibroCuenta>('GET', `/cuentas/${encodeURIComponent(id)}/movimientos`)
export const moverCuenta = (id: string, m: { tipo: 'ingreso' | 'retiro'; monto: number; concepto: string }) =>
  request<unknown>('POST', `/cuentas/${encodeURIComponent(id)}/movimientos`, m)
export const transferir = (t: { desde: string; hacia: string; monto: number; montoDestino?: number; concepto?: string }) =>
  request<unknown>('POST', '/cuentas/transferencias', t)
export const anularMovimiento = (id: string, motivo: string) =>
  request<unknown>('POST', `/movimientos/${encodeURIComponent(id)}/anular`, { motivo })
export const getResumenCuentas = () => request<ResumenCuentas>('GET', '/cuentas/resumen')

// ---- Monedas y métodos de pago (configurables) ----
export const getMonedas = () => request<MonedaConfig[]>('GET', '/monedas')
export const crearMoneda = (m: { codigo: string; nombre: string; simbolo: string; porUsd: number }) =>
  request<MonedaConfig>('POST', '/monedas', m)
export const editarMoneda = (codigo: string, m: Partial<Pick<MonedaConfig, 'nombre' | 'simbolo' | 'porUsd' | 'activa'>>) =>
  request<MonedaConfig>('PUT', `/monedas/${encodeURIComponent(codigo)}`, m)
export const getMetodosPago = (standId?: string | null) =>
  request<MetodoPago[]>('GET', `/metodos-pago?inactivos=true${standId ? `&standId=${encodeURIComponent(standId)}` : ''}`)
export const crearMetodoPago = (m: Omit<MetodoPago, 'id' | 'activo' | 'deFabrica'> & { datosCobro?: DatosCobro }) =>
  request<MetodoPago & { cuentaId?: string }>('POST', '/metodos-pago', m)
export const editarMetodoPago = (id: string, m: Partial<Pick<MetodoPago, 'nombre' | 'daVuelto' | 'pideReferencia' | 'activo' | 'aDistancia' | 'ayuda'>>) =>
  request<MetodoPago>('PUT', `/metodos-pago/${encodeURIComponent(id)}`, m)

// ---- Borrar y recuperar stands (organizador) ----
export const borrarStand = (id: string) =>
  request<{ ok: boolean; modo: 'borrado' | 'archivado'; ventas: number }>('DELETE', `/stands/${encodeURIComponent(id)}`)
export const getStandsArchivados = () =>
  request<{ standId: string; nombre: string; ventas: number; en: string }[]>('GET', '/stands/archivados')
export const restaurarStand = (id: string) => request<Stand>('POST', `/stands/${encodeURIComponent(id)}/restaurar`)

// ---- Pago reportado por el comprador ----
export const revisarPagoPedido = (id: string, estado: 'verificado' | 'rechazado', motivo?: string) =>
  request<Pedido>('PATCH', `/pedidos/${encodeURIComponent(id)}/pago`, { estado, ...(motivo ? { motivo } : {}) })

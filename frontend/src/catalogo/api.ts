// Catálogo público del stand (QR) y su personalización.
// Formatos: CONTRATO.md → secciones "catálogo web" y "Pedidos desde el catálogo del QR".
import { API_URL } from '../api'
import { CLAVES, leer } from '../almacenLocal'

// ---------- Tipos ----------

export type Moneda = 'USD' | 'BS'

export interface DisenoFinal {
  tema: string
  color: string
  fondo: 'claro' | 'oscuro'
  esquinas: 'rectas' | 'suaves' | 'redondas'
  tarjeta: 'borde' | 'sombra' | 'plana'
  tamano: 'grande' | 'mediano' | 'chico'
  letra: string
  distribucion: 'cuadricula' | 'lista'
}

export interface Redes {
  instagram?: string | null
  tiktok?: string | null
  facebook?: string | null
}

export interface Personalizacion {
  titulo: string
  eslogan: string | null
  descripcion?: string | null
  logo: string | null
  portada: string | null
  whatsapp: string | null
  redes: Redes
  disenoFinal: DisenoFinal
  listaId: string
  monedas: Moneda[]
  mostrarAgotados: boolean
  pedidosPorWhatsapp: boolean
  destacadosTitulo: string
}

export interface ProductoPublico {
  id: string
  nombre: string
  emoji: string
  descripcion?: string | null
  precioUsd: number
  precioBs: number
  disponible: boolean
  destacado?: boolean
}

export interface CatalogoPublico {
  stand: { id: string; nombre: string }
  tasa: number
  /** Cuentas del stand con datos para que el comprador pague (pago móvil, Zelle…). */
  datosDePago?: DatoDePago[]
  personalizacion?: Personalizacion
  productos: ProductoPublico[]
}

export interface Tema {
  id: string
  nombre: string
  descripcion: string
  diseno: Omit<DisenoFinal, 'tema'>
}

export interface OpcionesCatalogo {
  temas: Tema[]
  fondos: string[]
  esquinas: string[]
  tarjetas: string[]
  tamanos: string[]
  distribuciones: string[]
  letras: string[]
}

export interface CatalogoWeb {
  standId: string
  publicado: boolean
  titulo: string
  eslogan: string | null
  descripcion: string | null
  logo: string | null
  portada: string | null
  whatsapp: string | null
  redes: Redes
  diseno: Partial<DisenoFinal> & { tema: string }
  disenoFinal: DisenoFinal
  listaId: string
  monedas: Moneda[]
  mostrarAgotados: boolean
  pedidosPorWhatsapp: boolean
  destacados: string[]
  destacadosTitulo: string
  ocultos: string[]
  descripciones: Record<string, string>
}

export type CambiosCatalogoWeb = Partial<Omit<CatalogoWeb, 'standId' | 'disenoFinal'>>

export type EstadoPedido = 'pendiente' | 'aceptado' | 'listo' | 'cobrado' | 'cancelado'

export interface Pedido {
  id: string
  numero: string
  standId: string
  estado: EstadoPedido
  cliente: { nombre: string; telefono: string | null }
  nota: string | null
  lineas: { productoId: string; nombre: string; precioUsd: number; cantidad: number; subtotalUsd: number }[]
  totalUsd: number
  totalBs: number
  creadoEn: string
  actualizadoEn: string
  ventaId: string | null
  pagoReportado?: PagoReportadoPublico | null
}

export interface DatoDePago {
  metodo: string
  nombre: string
  moneda: string
  ayuda?: string
  cuenta?: string
  banco?: string | null
  telefono?: string | null
  documento?: string | null
  titular?: string | null
  correo?: string | null
  numeroCuenta?: string | null
}

export interface PagoReportadoPublico {
  metodo: string
  nombre: string
  moneda: string
  monto: number
  montoUsd: number
  faltaUsd: number
  referencia: string
  banco: string | null
  estado: 'por_verificar' | 'verificado' | 'rechazado'
  motivo: string | null
}

export interface PagoNuevo {
  metodo: string
  referencia: string
  monto: number
  banco?: string
  telefono?: string
  captura?: string
}

export interface PedidoNuevo {
  cliente: { nombre: string; telefono: string | null }
  items: { productoId: string; cantidad: number }[]
  nota: string | null
}

// ---------- URLs ----------

// Dirección pública del catálogo; a esta URL apunta el QR del stand. Es donde está
// abierta la app (VPS, Vercel o la red local), así el comprador usa el mismo servidor.
// VITE_URL_PUBLICA la fija si hiciera falta (p. ej. probar en localhost con QR para el teléfono).
export const URL_PUBLICA: string = (import.meta.env.VITE_URL_PUBLICA as string | undefined)?.replace(/\/$/, '') || window.location.origin

export function urlCatalogo(standId: string): string {
  return `${URL_PUBLICA}/c/${encodeURIComponent(standId)}`
}

// Devuelve el standId si la ruta actual es /c/<standId>, si no null.
export function standIdDesdeRuta(pathname = window.location.pathname): string | null {
  const m = pathname.match(/^\/c\/([^/]+)\/?$/)
  return m ? decodeURIComponent(m[1]) : null
}

// ---------- Llamadas ----------

/** Error del contrato: { error, codigo }. */
export class ErrorCatalogo extends Error {
  codigo: string
  constructor(mensaje: string, codigo: string) {
    super(mensaje)
    this.codigo = codigo
  }
}

async function pedir<T>(
  metodo: string,
  ruta: string,
  opciones: { cuerpo?: unknown; conSesion?: boolean; signal?: AbortSignal } = {},
): Promise<T> {
  const token = opciones.conSesion
    ? leer<{ token?: string } | null>(CLAVES.sesion, null)?.token
    : undefined
  let res: Response
  try {
    res = await fetch(`${API_URL}${ruta}`, {
      method: metodo,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: opciones.cuerpo === undefined ? undefined : JSON.stringify(opciones.cuerpo),
      signal: opciones.signal,
    })
  } catch (e) {
    if (opciones.signal?.aborted) throw e
    throw new ErrorCatalogo('No hay conexión con el servidor. Intenta de nuevo en un momento.', 'SIN_CONEXION')
  }
  const body = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) {
    throw new ErrorCatalogo(
      body && typeof body.error === 'string' ? body.error : `HTTP ${res.status}`,
      body && typeof body.codigo === 'string' ? body.codigo : `HTTP_${res.status}`,
    )
  }
  return body as T
}

const id = encodeURIComponent

// Públicas (sin login)
export const getCatalogo = (standId: string, signal?: AbortSignal) =>
  pedir<CatalogoPublico>('GET', `/publico/stands/${id(standId)}/catalogo`, { signal })
export const crearPedido = (standId: string, pedido: PedidoNuevo) =>
  pedir<Pedido>('POST', `/publico/stands/${id(standId)}/pedidos`, { cuerpo: pedido })
export const getPedidoPublico = (pedidoId: string) =>
  pedir<Pedido>('GET', `/publico/pedidos/${id(pedidoId)}`)
export const reportarPago = (pedidoId: string, pago: PagoNuevo) =>
  pedir<Pedido>('POST', `/publico/pedidos/${id(pedidoId)}/pago`, { cuerpo: pago })
export const getOpcionesCatalogo = () => pedir<OpcionesCatalogo>('GET', '/catalogo-web/temas')

// Del panel (con la sesión guardada por la caja)
export const getCatalogoWeb = (standId: string) =>
  pedir<CatalogoWeb>('GET', `/stands/${id(standId)}/catalogo-web`, { conSesion: true })
export const guardarCatalogoWeb = (standId: string, cambios: CambiosCatalogoWeb) =>
  pedir<CatalogoWeb>('PATCH', `/stands/${id(standId)}/catalogo-web`, { cuerpo: cambios, conSesion: true })

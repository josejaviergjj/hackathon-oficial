// Pasaporte de la feria: tipos y llamadas. Formatos: CONTRATO.md → "Pasaporte de la feria".
import { API_URL } from '../api'
import { CLAVES, leer } from '../almacenLocal'
import { URL_PUBLICA } from '../catalogo/api'

export interface Recompensa {
  tipo: 'descuento_porcentaje' | 'descuento_monto' | 'producto' | 'personalizada'
  valor: number
  productoId: string | null
  titulo: string
  descripcion: string
}

export interface Nivel {
  id: string
  nombre: string
  sellos: number
  color: string | null
  recompensa: Recompensa
  enElCamino: { sello: number; recompensa: Recompensa }[]
}

export interface DisenoPasaporte {
  estilo: string
  colorFondo: string
  colorFondo2: string
  colorTexto: string
  colorSello: string
  icono: string
  selloVacio: 'circulo' | 'punteado' | 'tenue' | 'numero'
  forma: 'circulo' | 'cuadrado' | 'redondeado'
  tamanoFigura: 'pequena' | 'mediana' | 'grande'
  inclinar: boolean
  marcarPremios: boolean
  mostrarLogo: boolean
  titulo: string
  mensaje: string
  condiciones: string
}

export interface Programa {
  activo: boolean
  nombre: string
  diseno: DisenoPasaporte
  reglas: { sellosPor: 'stand' | 'compra'; compraMinima: number }
  niveles: Nivel[]
  alTerminar: 'repetir_ultimo' | 'reiniciar' | 'terminar'
}

export interface StandPasaporte {
  id: string
  nombre: string
  logo: string | null
}

export interface PremioGanado {
  codigo: string
  titulo: string
  descripcion: string
  tipo: string
  valor: number
  productoId: string | null
  nivel: string
  sello: number
  ganadoEn: string
  canjeadoEn: string | null
  ventaId: string | null
}

export interface Pasaporte {
  codigo: string
  llave?: string
  cliente: { nombre: string; telefono: string }
  nivelIndice: number
  nivel: Nivel
  totalNiveles: number
  sellos: number
  standsSellados: { standId: string; nombre: string; logo: string | null }[]
  tarjetasCompletadas: number
  terminado: boolean
  premios: PremioGanado[]
  historial: { en: string; sellos: number; motivo: string; ventaId: string | null; standId: string | null }[]
  creadaEn: string
}

export type ProgramaPublico = Pick<Programa, 'nombre' | 'diseno' | 'niveles' | 'reglas' | 'alTerminar'>

export interface PasaporteDelVisitante extends Pasaporte {
  programa: ProgramaPublico
  stands: StandPasaporte[]
}

export interface Resumen {
  miembros: number
  sellosHoy: number
  premiosGanados: number
  premiosCanjeados: number
  standsParticipantes: number
}

export interface OpcionesPasaporte {
  estilos: { id: string; nombre: string; diseno: Partial<DisenoPasaporte> }[]
  iconos: string[]
  sellosVacios: string[]
  formas: string[]
  tamanos: string[]
  tiposRecompensa: string[]
  alTerminar: string[]
  sellosPor: string[]
  maxNiveles: number
  maxSellos: number
}

// ---------- URLs y rutas ----------

export const URL_ENTRADA = `${URL_PUBLICA}/pasaporte`
export const CLAVE_LLAVE = 'pasaporte.llave'

/** Qué página del pasaporte toca según la ruta: inscripción, app del visitante o ninguna. */
export function rutaPasaporte(
  pathname = window.location.pathname,
): { tipo: 'inscripcion' } | { tipo: 'tarjeta'; llave: string } | null {
  if (/^\/pasaporte\/?$/.test(pathname)) return { tipo: 'inscripcion' }
  const m = pathname.match(/^\/pasaporte\/([^/]+)\/?$/)
  return m ? { tipo: 'tarjeta', llave: decodeURIComponent(m[1]) } : null
}

// ---------- Llamadas ----------

export class ErrorPasaporte extends Error {
  codigo: string
  constructor(mensaje: string, codigo: string) {
    super(mensaje)
    this.codigo = codigo
  }
}

async function pedir<T>(metodo: string, ruta: string, cuerpo?: unknown, conSesion = false): Promise<T> {
  const token = conSesion ? leer<{ token?: string } | null>(CLAVES.sesion, null)?.token : undefined
  let res: Response
  try {
    res = await fetch(`${API_URL}${ruta}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
    })
  } catch {
    throw new ErrorPasaporte('No hay conexión con el servidor. Intenta de nuevo en un momento.', 'SIN_CONEXION')
  }
  const body = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) {
    throw new ErrorPasaporte(
      body && typeof body.error === 'string' ? body.error : `HTTP ${res.status}`,
      body && typeof body.codigo === 'string' ? body.codigo : `HTTP_${res.status}`,
    )
  }
  return body as T
}

const id = encodeURIComponent

// Visitante (sin login)
export const getPasaportePublico = () =>
  pedir<{ programa: ProgramaPublico; stands: StandPasaporte[] }>('GET', '/publico/pasaporte')
export const unirse = (nombre: string, telefono: string) =>
  pedir<Pasaporte>('POST', '/publico/pasaporte/unirse', { nombre, telefono })
export const getMiPasaporte = (llave: string) =>
  pedir<PasaporteDelVisitante>('GET', `/publico/pasaportes/${id(llave)}`)

// Panel del organizador
export const getOpcionesPasaporte = () => pedir<OpcionesPasaporte>('GET', '/pasaporte/opciones')
export const getPrograma = () =>
  pedir<{ programa: Programa; resumen: Resumen }>('GET', '/pasaporte', undefined, true)
export const guardarPrograma = (cambios: Partial<Programa>) =>
  pedir<Programa>('PUT', '/pasaporte', cambios, true)
export const getMiembros = () => pedir<Pasaporte[]>('GET', '/pasaporte/miembros', undefined, true)

// Generar desde el panel: sellos a mano (dan premios al llenar el nivel) y premios.
export type PremioConDueno = PremioGanado & { cliente: { nombre: string; telefono: string }; tarjetaCodigo: string }

export const buscarPasaporte = (codigo: string) =>
  pedir<Pasaporte>('GET', `/pasaporte/tarjetas/${id(codigo.trim().toUpperCase())}`, undefined, true)
export const darSellos = (codigo: string, cantidad: number, motivo: string) =>
  pedir<Pasaporte & { premiosGanados: string[] }>(
    'POST', `/pasaporte/tarjetas/${id(codigo.trim().toUpperCase())}/sellos`, { cantidad, motivo }, true)
export const verPremio = (codigo: string) =>
  pedir<PremioConDueno>('GET', `/pasaporte/premios/${id(codigo.trim().toUpperCase())}`, undefined, true)
export const entregarPremio = (codigo: string) =>
  pedir<PremioConDueno>('POST', `/pasaporte/premios/${id(codigo.trim().toUpperCase())}/entregar`, undefined, true)

/** Dirección de la app del visitante para un pasaporte (lo que abre su QR). */
export const urlMiPasaporte = (llave: string) =>
  `${URL_PUBLICA}/pasaporte/${encodeURIComponent(llave)}`

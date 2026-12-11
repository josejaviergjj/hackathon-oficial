// Tipos de la API, copiados de CONTRATO.md. Si el contrato cambia, cambia esto.

export type Rol = 'organizador' | 'emprendedor'
/** "USD", "BS" o cualquier código que cree el organizador ("EUR", "COP"…). */
export type Moneda = string

export interface Usuario {
  id: string
  nombre: string
  usuario: string
  rol: Rol
  standId: string | null
}
export interface Stand {
  id: string
  nombre: string
  emprendedor: string
}
export interface Producto {
  id: string
  standId: string
  nombre: string
  precioUsd: number
  stock: number
  emoji: string
  /** {listaId: precio USD}. Si la lista no está, se usa precioUsd. */
  precios: Record<string, number>
  /** Avisa de stock bajo si stock <= stockMinimo (por defecto 3). */
  stockMinimo?: number
}
/** La lista base tiene id "base" ("Detal") y es el precioUsd del producto. */
export interface ListaPrecios {
  id: string
  nombre: string
  base: boolean
  standId?: string
}
export interface Tasa {
  bsPorUsd: number
  actualizadaEn: string
  modo: 'automatica' | 'manual'
  fuente: string
}

export interface ItemVenta {
  productoId: string
  cantidad: number
}
export interface LineaVenta {
  productoId: string
  nombre: string
  precioUsd: number
  cantidad: number
  subtotalUsd: number
}
export interface Pago {
  metodo: string
  moneda: Moneda
  monto: number
  referencia?: string
}
export interface ParteVuelto {
  moneda: Moneda
  monto: number
}

export interface VentaNueva {
  id: string
  standId: string
  hechaEn: string
  tasa: number
  listaId?: string
  items: ItemVenta[]
  pagos: Pago[]
  vuelto: ParteVuelto[]
  sinConexion: boolean
  pedidoId?: string
  /** Unidades por 1 $ de cada moneda con que se cobró (se congelan en la venta). */
  tasas?: Record<string, number>
  /** Código del pasaporte de la feria (PF-XXXX): pone el sello del stand. */
  tarjetaCodigo?: string
  /** Código del premio que se canjea: el backend calcula el descuento. */
  recompensaCodigo?: string
}

export interface Venta extends Omit<VentaNueva, 'items'> {
  lineas: LineaVenta[]
  totalUsd: number
  totalBs: number
  vendedorId: string
  recibidaEn: string
  alertas: string[]
  anulada?: { en: string; por: string; motivo: string } | null
  subtotalUsd?: number
  descuentoUsd?: number
  sellosGanados?: number
  /** Códigos de los premios que ganó con esta compra. */
  premiosGanados?: string[]
}

// ---- Pasaporte de la feria (lo que usa la caja) ----
export interface Recompensa {
  tipo: 'descuento_porcentaje' | 'descuento_monto' | 'producto' | 'personalizada'
  valor: number
  productoId: string | null
  titulo: string
  descripcion: string
}
export interface PremioGanado extends Recompensa {
  codigo: string
  nivel: string
  sello: number
  ganadoEn: string
  canjeadoEn: string | null
  ventaId: string | null
}
export interface Pasaporte {
  codigo: string
  cliente: { nombre: string; telefono: string }
  nivelIndice: number
  nivel: { id: string; nombre: string; sellos: number; recompensa: Recompensa }
  totalNiveles: number
  sellos: number
  standsSellados: { standId: string; nombre: string; logo: string | null }[]
  tarjetasCompletadas: number
  terminado: boolean
  premios: PremioGanado[]
}
/** GET /pasaporte/premios/:codigo */
export type PremioConsultado = PremioGanado & { cliente: { nombre: string; telefono: string }; tarjetaCodigo: string }

export interface SesionCaja {
  id: string
  standId: string
  abiertaEn: string
  abiertaPor: string
  /** Efectivo con el que se abrió (para dar vuelto). */
  fondo: PorMoneda
  /** fondo + efectivo cobrado − vuelto dado (al momento). */
  esperado: PorMoneda
  cantidadVentas: number
  cerradaEn: string | null
  contado: PorMoneda | null
  /** contado − esperado (negativo = falta dinero). */
  diferencia: PorMoneda | null
  nota: string | null
}
export interface EstadoCaja {
  abierta: SesionCaja | null
  cerradas: SesionCaja[]
}
export type EstadoPedido = 'pendiente' | 'aceptado' | 'listo' | 'cobrado' | 'cancelado'
/** Pedido hecho por el comprador desde el catálogo del QR. */
export interface Pedido {
  id: string
  /** Número corto para llamar al cliente, p. ej. "A-007". */
  numero: string
  standId: string
  estado: EstadoPedido
  cliente: { nombre: string; telefono: string | null }
  nota: string | null
  /** Precios del momento del pedido (informativos: vale el de la caja al cobrar). */
  lineas: LineaVenta[]
  totalUsd: number
  totalBs: number
  creadoEn: string
  actualizadoEn: string
  ventaId: string | null
  /** Pago móvil que el comprador reportó desde el QR o la feria (lo revisa el stand). */
  pagoReportado?: PagoReportado | null
  /** Referencias que el comprador intentó reportar y ya estaban usadas (PAGO_MOVIL_REPETIDO). */
  intentosRepetidos?: { referencia: string; en: string }[]
  /** Se cobró solo al verificar el pago reportado. */
  pagadoPorInternet?: boolean
}

export interface PagoReportado {
  metodo: string
  nombre: string
  moneda: Moneda
  monto: number
  montoUsd: number
  faltaUsd: number
  referencia: string
  banco: string | null
  captura: string | null
  en: string
  estado: 'por_verificar' | 'verificado' | 'rechazado'
  motivo: string | null
  /** Venta (recibo) que se registró al verificarlo. */
  ventaId?: string | null
  /** Por qué no se pudo cobrar solo (stock, precio): se termina en la caja. */
  errorAlCobrar?: string | null
  sobranteUsd?: number
}

export interface StockBajo {
  productoId: string
  standId: string
  nombre: string
  stock: number
  stockMinimo: number
}

export interface MetodoPago {
  id: string
  nombre: string
  moneda: Moneda
  daVuelto: boolean
  pideReferencia: boolean
  activo?: boolean
  /** null = para todos los stands. */
  standId?: string | null
  /** El comprador lo paga desde su teléfono: sale en el QR y se puede reportar. */
  aDistancia?: boolean
  /** Cómo se paga (texto para el comprador). */
  ayuda?: string | null
  deFabrica?: boolean
}
export interface Config {
  monedas: Moneda[]
  metodosPago: MetodoPago[]
  /** Unidades de cada moneda por 1 $ (USD 1, BS la tasa, EUR 0,92…). */
  tasas?: Record<string, number>
  monedasDetalle?: { codigo: string; nombre: string; simbolo: string; porUsd: number; decimales?: number }[]
}

export interface Sesion {
  token: string
  usuario: Usuario
}

export interface ResultadoSync {
  id: string
  estado: 'creada' | 'ya_existia' | 'rechazada'
  codigo?: string
  error?: string
}
export interface RespuestaSync {
  resultados: ResultadoSync[]
  productos: Producto[]
}

export interface MontoPorMetodo {
  metodo: string
  moneda: Moneda
  monto: number
}
export interface Alerta {
  ventaId: string | null
  pedidoId?: string
  standId?: string
  codigo: string
  detalle: string
}
export type PorMoneda = Record<Moneda, number>

export interface ReporteStand {
  standId: string
  nombre: string
  fecha: string
  cantidadVentas: number
  totalUsd: number
  totalBs: number
  porMetodo: MontoPorMetodo[]
  vueltoEntregado: PorMoneda
  efectivoEnCaja: PorMoneda
  productos: { productoId: string; nombre: string; cantidad: number; totalUsd: number }[]
  ventasSinConexion: number
  ventasAnuladas?: number
  caja?: SesionCaja | null
  stockBajo?: StockBajo[]
  alertas: Alerta[]
}

export interface ReporteGeneral {
  fecha: string
  tasa: number
  cantidadVentas: number
  totalUsd: number
  totalBs: number
  porMetodo: MontoPorMetodo[]
  efectivoEnCaja: PorMoneda
  stands: { standId: string; nombre: string; cantidadVentas: number; totalUsd: number }[]
  ventasAnuladas?: number
  stockBajo?: StockBajo[]
  alertas: Alerta[]
}

// ---- Panel de sincronización (CONTRATO.md) ----
export interface Latido {
  dispositivoId: string
  standId: string
  nombre: string
  pendientes: number
  ultimaSincronizacion?: string
  simulandoSinInternet?: boolean
}
export type EstadoStandSync = 'al_dia' | 'subiendo' | 'sin_conexion' | 'sin_cajas'
export interface DispositivoEstado {
  dispositivoId: string
  nombre: string
  usuario: string
  estado: 'en_linea' | 'sin_conexion'
  segundosSinLatido: number
  pendientes: number
  ultimoLatido: string
  ultimaSincronizacion: string | null
  simulandoSinInternet: boolean
}
export interface StandSync {
  standId: string
  nombre: string
  estado: EstadoStandSync
  pendientes: number
  ventasHoy: number
  ventasSinConexionHoy: number
  rechazadasHoy: number
  ultimaVentaRecibida: string | null
  dispositivos: DispositivoEstado[]
}
export interface Sincronizacion {
  en: string
  stand: string
  standId: string
  dispositivo: string | null
  usuario: string
  ventas: number
  creadas: number
  yaExistian: number
  rechazadas: number
  rechazos: { id: string; codigo: string; error: string }[]
  vendidasDesde: string
  vendidasHasta: string
}
export interface EstadoDispositivos {
  generadoEn: string
  sinConexionTras: number
  total: { stands: number; cajasEnLinea: number; cajasSinConexion: number; pendientes: number; rechazadasHoy: number }
  stands: StandSync[]
  sincronizaciones: Sincronizacion[]
}

// ---- Cuentas: dónde está el dinero (CONTRATO.md "Cuentas") ----
export interface DatosCobro {
  banco: string | null
  telefono: string | null
  documento: string | null
  titular: string | null
  correo: string | null
  numeroCuenta: string | null
}
export interface Cuenta {
  id: string
  standId: string
  nombre: string
  moneda: Moneda
  saldoInicial: number
  esEfectivo: boolean
  activa: boolean
  metodos: string[]
  nombresMetodos: string[]
  datosCobro: DatosCobro
  saldo: number
  saldoUsd: number
  entradas: number
  salidas: number
}
export interface CuentasStand {
  cuentas: Cuenta[]
  sinCuenta: { metodo: string; nombre: string; moneda: Moneda; monto: number; montoUsd: number }[]
  totalUsd: number
  tasas: Record<string, number>
}
export interface LineaLibro {
  tipo: 'inicial' | 'cobro' | 'vuelto' | 'ingreso' | 'retiro' | 'transferencia'
  fecha: string
  concepto: string
  monto: number
  saldo: number
  ventaId?: string
  movimientoId?: string
  anulado?: { en: string; por: string; motivo: string } | null
}
export interface LibroCuenta {
  cuenta: Cuenta
  saldo: number
  lineas: LineaLibro[]
}
export interface ResumenCuentas {
  stands: { standId: string; nombre: string; totalUsd: number; cuentas: Cuenta[] }[]
  totalUsd: number
}
export type CuentaNueva = Pick<Cuenta, 'nombre' | 'moneda' | 'saldoInicial' | 'esEfectivo' | 'metodos' | 'datosCobro'>

export interface MonedaConfig {
  codigo: string
  nombre: string
  simbolo: string
  porUsd: number
  enBs: number
  decimales: number
  activa: boolean
  base: boolean
}

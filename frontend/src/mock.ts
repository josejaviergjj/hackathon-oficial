// Backend FALSO que corre en el navegador y responde igual que CONTRATO.md.
// Sirve para avanzar mientras el backend real no tiene los endpoints.
// Se activa con VITE_DATOS_FALSOS=1 o con el interruptor "Datos falsos" del login.
// Guarda sus datos en localStorage (clave caja.mock.db.v3).

import { CLAVES, guardar, leer } from './almacenLocal'
import { ahoraVenezuela, diaVenezuela, r2, STOCK_MINIMO } from './formato'
import { LISTA_BASE, precioDe } from './precios'
import type {
  Alerta,
  DispositivoEstado,
  EstadoStandSync,
  Latido,
  Sincronizacion,
  StandSync,
  Config,
  LineaVenta,
  ListaPrecios,
  Pago,
  Pedido,
  MontoPorMetodo,
  Pasaporte,
  PremioGanado,
  Recompensa,
  Producto,
  ReporteGeneral,
  ReporteStand,
  ResultadoSync,
  SesionCaja,
  Stand,
  Tasa,
  Usuario,
  Venta,
  VentaNueva, Cuenta, MetodoPago, MonedaConfig } from './tipos'

type UsuarioDb = Usuario & { clave: string }
interface Db {
  tasa: Tasa
  usuarios: UsuarioDb[]
  stands: Stand[]
  listas: ListaPrecios[]
  productos: Producto[]
  ventas: Venta[]
  cajas: Omit<SesionCaja, 'esperado' | 'cantidadVentas'>[]
  pedidos: Pedido[]
  pasaportes: Pasaporte[]
  dispositivos: (Latido & { usuario: string; ultimoLatido: string })[]
  sincronizaciones: Omit<Sincronizacion, 'stand'>[]
  /** Cuándo "arrancó" este servidor falso (cambia al cargar la demo o al reiniciarlo a mano). */
  creadosEn?: string
  origen?: string
  cuentas?: CuentaDb[]
  movimientos?: MovDb[]
  monedasExtra?: MonedaConfig[]
  metodosExtra?: MetodoPago[]
  archivados?: { stand: Stand; ventas: number; en: string }[]
}
type CuentaDb = Omit<Cuenta, 'nombresMetodos' | 'saldo' | 'saldoUsd' | 'entradas' | 'salidas'>
type MovDb = { id: string; cuentaId: string; tipo: 'ingreso' | 'retiro' | 'transferencia'; monto: number; concepto: string; en: string; grupo?: string; anulado: null | { en: string; por: string; motivo: string } }

const CONFIG: Config = {
  monedas: ['USD', 'BS', 'EUR'],
  metodosPago: [
    { id: 'efectivo_bs', nombre: 'Efectivo Bs', moneda: 'BS', daVuelto: true, pideReferencia: false },
    { id: 'divisas', nombre: 'Divisas ($)', moneda: 'USD', daVuelto: true, pideReferencia: false },
    { id: 'pago_movil', nombre: 'Pago móvil', moneda: 'BS', daVuelto: false, pideReferencia: true, aDistancia: true, deFabrica: true, ayuda: 'Banco, teléfono y cédula del stand. Referencia: los últimos dígitos del comprobante.' },
    { id: 'euros', nombre: 'Euros (efectivo)', moneda: 'EUR', daVuelto: true, pideReferencia: false },
  ],
  monedasDetalle: [{ codigo: 'EUR', nombre: 'Euro', simbolo: '€', porUsd: 0.92, decimales: 2 }],
}

function semilla(): Db {
  const p = (id: string, standId: string, nombre: string, precioUsd: number, stock: number, emoji: string, precios: Record<string, number> = {}): Producto => ({
    id, standId, nombre, precioUsd, stock, emoji, precios, stockMinimo: STOCK_MINIMO,
  })
  return {
    tasa: { bsPorUsd: 52.5, actualizadaEn: new Date().toISOString(), modo: 'automatica', fuente: 'BCV (falso)' },
    listas: [{ id: 'l-mayor', nombre: 'Mayor', base: false, standId: 'st-amazonas' }],
    usuarios: [
      { id: 'u-admin', nombre: 'Organización de la feria', usuario: 'admin', rol: 'organizador', standId: null, clave: '1234' },
      { id: 'u-gurumis', nombre: 'Gurumis', usuario: 'gurumis', rol: 'emprendedor', standId: 'st-gurumis', clave: '1234' },
      { id: 'u-sugarbloom', nombre: 'Sugar Bloom', usuario: 'sugarbloom', rol: 'emprendedor', standId: 'st-sugar-bloom', clave: '1234' },
      { id: 'u-amazonas', nombre: 'Amazonas Shop', usuario: 'amazonas', rol: 'emprendedor', standId: 'st-amazonas', clave: '1234' },
      { id: 'u-pescalo', nombre: 'Pescalo', usuario: 'pescalo', rol: 'emprendedor', standId: 'st-pescalo', clave: '1234' },
    ],
    stands: [
      { id: 'st-gurumis', nombre: 'Gurumis', emprendedor: 'Gurumis' },
      { id: 'st-sugar-bloom', nombre: 'Sugar Bloom', emprendedor: 'Sugar Bloom' },
      { id: 'st-amazonas', nombre: 'Amazonas Shop', emprendedor: 'Amazonas Shop' },
      { id: 'st-pescalo', nombre: 'Pescalo', emprendedor: 'Pescalo' },
    ],
    productos: [
      p('p-conejita', 'st-gurumis', 'Conejita tejida con vestido', 15, 6, ''),
      p('p-osito', 'st-gurumis', 'Osito amigurumi', 12, 8, ''),
      p('p-pulpo', 'st-gurumis', 'Pulpo reversible tejido', 8, 10, ''),
      p('p-monedero', 'st-gurumis', 'Monedero tejido', 5, 12, ''),
      p('p-llavero-tejido', 'st-gurumis', 'Llavero tejido', 3, 25, ''),
      p('p-galletas-6', 'st-sugar-bloom', 'Galletas decoradas (6)', 6, 20, ''),
      p('p-caja-surtida', 'st-sugar-bloom', 'Caja de galletas surtidas (12)', 10, 10, ''),
      p('p-galleta-gigante', 'st-sugar-bloom', 'Galleta gigante con chispas', 2.5, 30, ''),
      p('p-marquesa-porcion', 'st-sugar-bloom', 'Marquesa de chocolate (porción)', 4, 16, ''),
      p('p-marquesa-entera', 'st-sugar-bloom', 'Última marquesa entera', 18, 1, ''),
      p('p-set-amazonas', 'st-amazonas', 'Set collar y pulsera', 15, 8, '', { 'l-mayor': 12 }),
      p('p-collar-piedras', 'st-amazonas', 'Collar de piedras naturales', 12, 10, '', { 'l-mayor': 10 }),
      p('p-collar-semillas', 'st-amazonas', 'Collar de semillas', 7, 15, ''),
      p('p-pulsera-cuarzo', 'st-amazonas', 'Pulsera de cuarzo', 5, 20, ''),
      p('p-pulsera-hilo', 'st-amazonas', 'Pulsera tejida de hilo', 2, 40, ''),
      p('p-ballena', 'st-pescalo', 'Ballena amigurumi', 14, 6, ''),
      p('p-tiburon', 'st-pescalo', 'Tiburón tejido', 12, 7, ''),
      p('p-pez', 'st-pescalo', 'Pez payaso tejido', 6, 12, ''),
      p('p-estrella', 'st-pescalo', 'Estrella de mar tejida', 5, 15, ''),
      p('p-pulpito', 'st-pescalo', 'Pulpito mini', 4, 20, ''),
    ],
    ventas: [],
    cajas: [],
    pedidos: [],
    pasaportes: semillaPasaportes(),
    dispositivos: [],
    sincronizaciones: [],
  }
}

const SIN_CONEXION_TRAS = 45 // segundos sin latido (3 latidos perdidos)

// ---- Pasaporte de la feria (versión corta del backend: 1 sello por stand distinto) ----
const NIVELES: { id: string; nombre: string; sellos: number; recompensa: Recompensa; enElCamino: { sello: number; recompensa: Recompensa }[] }[] = [
  {
    id: 'n-explorador', nombre: 'Explorador', sellos: 2, enElCamino: [],
    recompensa: { tipo: 'descuento_porcentaje', valor: 10, productoId: null, titulo: '10 % en tu próxima compra', descripcion: 'En cualquier stand.' },
  },
  {
    id: 'n-viajero', nombre: 'Viajero', sellos: 2,
    enElCamino: [{ sello: 1, recompensa: { tipo: 'producto', valor: 0, productoId: 'p-galleta-gigante', titulo: 'Galleta gigante gratis', descripcion: 'En Sugar Bloom.' } }],
    recompensa: { tipo: 'personalizada', valor: 0, productoId: null, titulo: 'Entrada al sorteo', descripcion: 'Del cierre de la feria.' },
  },
]

function premio(codigo: string, r: Recompensa, nivel: string, sello: number): PremioGanado {
  return { ...r, codigo, nivel, sello, ganadoEn: ahoraVenezuela(), canjeadoEn: null, ventaId: null }
}

function semillaPasaportes(): Pasaporte[] {
  return [{
    codigo: 'PF-DEMO', cliente: { nombre: 'Ana Pérez', telefono: '04141234567' },
    nivelIndice: 1, nivel: NIVELES[1], totalNiveles: NIVELES.length, sellos: 0, standsSellados: [],
    tarjetasCompletadas: 1, terminado: false,
    premios: [premio('ANA10X', NIVELES[0].recompensa, 'Explorador', 2), premio('GALL01', NIVELES[1].enElCamino[0].recompensa, 'Viajero', 1)],
  }]
}

const limpio = (c: unknown) => String(c ?? '').toUpperCase().replace(/[^0-9A-Z-]/g, '')

function pasaporteDe(db: Db, codigo: unknown): Pasaporte {
  const t = db.pasaportes.find((x) => x.codigo === limpio(codigo))
  if (!t) throw new Fallo(404, 'TARJETA_INVALIDA', 'Ese pasaporte no existe.')
  return t
}

function premioDe(db: Db, codigo: unknown): { tarjeta: Pasaporte; premio: PremioGanado } {
  for (const tarjeta of db.pasaportes) {
    const p = tarjeta.premios.find((x) => x.codigo === limpio(codigo))
    if (p) return { tarjeta, premio: p }
  }
  throw new Fallo(404, 'RECOMPENSA_INVALIDA', 'Ese código de premio no existe.')
}

/** Pone el sello del stand (si aún no lo tiene en este nivel) y devuelve los premios ganados. */
function sellar(t: Pasaporte, stand: Stand): { sellos: number; ganados: PremioGanado[] } {
  if (t.terminado || t.standsSellados.some((s) => s.standId === stand.id)) return { sellos: 0, ganados: [] }
  const nivel = NIVELES[t.nivelIndice]
  t.sellos += 1
  t.standsSellados.push({ standId: stand.id, nombre: stand.nombre, logo: null })
  const nuevo = () => Math.random().toString(36).slice(2, 8).toUpperCase()
  const ganados = nivel.enElCamino.filter((e) => e.sello === t.sellos).map((e) => premio(nuevo(), e.recompensa, nivel.nombre, t.sellos))
  if (t.sellos >= nivel.sellos) {
    ganados.push(premio(nuevo(), nivel.recompensa, nivel.nombre, t.sellos))
    t.tarjetasCompletadas += 1
    if (t.nivelIndice + 1 < NIVELES.length) {
      t.nivelIndice += 1
      t.nivel = NIVELES[t.nivelIndice]
      t.sellos = 0
      t.standsSellados = []
    } else t.terminado = true
  }
  t.premios = [...ganados, ...t.premios]
  return { sellos: 1, ganados }
}

/** Borra los datos falsos y vuelve a los de prueba. */
export function reiniciarMock(): void {
  guardar(CLAVES.mock, semilla())
}

class Fallo extends Error {
  estado: number
  codigo: string
  constructor(estado: number, codigo: string, mensaje: string) {
    super(mensaje)
    this.estado = estado
    this.codigo = codigo
  }
}

const sinClave = ({ clave: _c, ...u }: UsuarioDb): Usuario => u

function usuarioDelToken(db: Db, token: string | null): Usuario {
  const u = db.usuarios.find((x) => token === `falso-${x.id}`)
  if (!u) throw new Fallo(401, 'NO_AUTENTICADO', 'Inicia sesión de nuevo.')
  return sinClave(u)
}

function soloOrganizador(u: Usuario) {
  if (u.rol !== 'organizador') throw new Fallo(403, 'SIN_PERMISO', 'Solo el organizador puede hacer esto.')
}

function puedeVerStand(u: Usuario, standId: string) {
  if (u.rol !== 'organizador' && u.standId !== standId)
    throw new Fallo(403, 'SIN_PERMISO', 'Ese stand no es tuyo.')
}

const OTRAS: Record<string, number> = { EUR: 0.92 }
const enUsd = (monto: number, moneda: string, tasa: number) =>
  moneda === 'USD' ? monto : moneda === 'BS' ? monto / tasa : monto / (OTRAS[moneda] ?? 1)

/** Registra una venta. `porSync` = viene de la cola sin internet. */
function registrarVenta(db: Db, u: Usuario, v: VentaNueva, porSync: boolean): { venta: Venta; nueva: boolean } {
  const existente = db.ventas.find((x) => x.id === v.id)
  if (existente) return { venta: existente, nueva: false }
  puedeVerStand(u, v.standId)
  if (!v.items?.length) throw new Fallo(400, 'DATOS_INVALIDOS', 'La venta no tiene productos.')

  const lineas: LineaVenta[] = []
  for (const item of v.items) {
    const prod = db.productos.find((p) => p.id === item.productoId && p.standId === v.standId)
    if (!prod) throw new Fallo(404, 'NO_ENCONTRADO', 'Producto no existe.')
    if (prod.stock < item.cantidad) throw new Fallo(409, 'SIN_STOCK', `Ya no quedan ${prod.nombre}`)
    const precio = precioDe(prod, v.listaId)
    lineas.push({
      productoId: prod.id,
      nombre: prod.nombre,
      precioUsd: precio,
      cantidad: item.cantidad,
      subtotalUsd: r2(precio * item.cantidad),
    })
  }
  const subtotalUsd = r2(lineas.reduce((s, l) => s + l.subtotalUsd, 0))
  const alertas: string[] = []

  // Pasaporte: con internet un código malo detiene la venta; por la cola se acepta con alerta.
  let tarjeta: Pasaporte | null = null
  if (v.tarjetaCodigo) {
    try {
      tarjeta = pasaporteDe(db, v.tarjetaCodigo)
    } catch (e) {
      if (!porSync) throw e
      alertas.push('TARJETA_INVALIDA')
    }
  }
  let canje: PremioGanado | null = null
  let descuentoUsd = 0
  if (v.recompensaCodigo) {
    canje = premioDe(db, v.recompensaCodigo).premio
    if (canje.canjeadoEn) {
      if (!porSync) throw new Fallo(409, 'RECOMPENSA_USADA', 'Ese premio ya se canjeó.')
      alertas.push('RECOMPENSA_REPETIDA')
    }
    if (canje.tipo === 'descuento_porcentaje') descuentoUsd = r2((subtotalUsd * canje.valor) / 100)
    else if (canje.tipo === 'descuento_monto') descuentoUsd = Math.min(canje.valor, subtotalUsd)
    else if (canje.tipo === 'producto') {
      const l = lineas.find((x) => x.productoId === canje!.productoId)
      if (!l) throw new Fallo(400, 'RECOMPENSA_NO_APLICA', `Añade al carrito el producto del premio (${canje.titulo}) para canjearlo.`)
      descuentoUsd = l.precioUsd
    }
  }
  const totalUsd = r2(subtotalUsd - descuentoUsd)

  // Solo el efectivo da vuelto.
  const efectivoUsd = v.pagos
    .filter((p) => CONFIG.metodosPago.find((m) => m.id === p.metodo)?.daVuelto)
    .reduce((s, p) => s + enUsd(p.monto, p.moneda, v.tasa), 0)
  const vueltoUsd = v.vuelto.reduce((s, p) => s + enUsd(p.monto, p.moneda, v.tasa), 0)
  if (v.vuelto.some((p) => p.monto < 0) || vueltoUsd > efectivoUsd + 0.01)
    throw new Fallo(400, 'VUELTO_INVALIDO', 'El vuelto solo puede salir del efectivo.')
  const pagadoUsd = v.pagos.reduce((s, p) => s + enUsd(p.monto, p.moneda, v.tasa), 0)
  if (Math.abs(pagadoUsd - vueltoUsd - totalUsd) > 0.01)
    throw new Fallo(400, 'PAGO_NO_CUADRA', 'Los pagos menos el vuelto no dan el total.')

  for (const p of v.pagos) {
    if (!p.referencia) continue
    const repetida = db.ventas.some((x) => x.pagos.some((q) => q.metodo === p.metodo && q.referencia === p.referencia))
    if (repetida) {
      if (!porSync) throw new Fallo(409, 'PAGO_MOVIL_REPETIDO', `La referencia ${p.referencia} ya se usó.`)
      alertas.push('PAGO_MOVIL_REPETIDO')
    }
  }

  for (const l of lineas) {
    const prod = db.productos.find((p) => p.id === l.productoId)!
    prod.stock -= l.cantidad
  }
  const { items: _i, ...resto } = v
  const venta: Venta = {
    ...resto,
    lineas,
    subtotalUsd,
    descuentoUsd,
    totalUsd,
    totalBs: r2(totalUsd * v.tasa),
    vendedorId: u.id,
    recibidaEn: ahoraVenezuela(),
    alertas,
    anulada: null,
  }
  db.ventas.push(venta)
  if (canje && !canje.canjeadoEn) Object.assign(canje, { canjeadoEn: venta.recibidaEn, ventaId: venta.id })
  const stand = db.stands.find((s) => s.id === v.standId)
  const sello = tarjeta && stand ? sellar(tarjeta, stand) : { sellos: 0, ganados: [] }
  venta.sellosGanados = sello.sellos
  venta.premiosGanados = sello.ganados.map((p) => p.codigo)
  const pedido = v.pedidoId ? db.pedidos.find((p) => p.id === v.pedidoId) : undefined
  if (pedido && pedido.standId === v.standId && !['cobrado', 'cancelado'].includes(pedido.estado))
    Object.assign(pedido, { estado: 'cobrado', ventaId: venta.id, actualizadoEn: ahoraVenezuela() })
  return { venta, nueva: true }
}

function ventasDelDia(db: Db, fecha: string, standId?: string, conAnuladas = false) {
  return db.ventas.filter(
    (v) => diaVenezuela(v.hechaEn) === fecha && (!standId || v.standId === standId) && (conAnuladas || !v.anulada),
  )
}

const esEfectivo = (metodo: string) => !!CONFIG.metodosPago.find((m) => m.id === metodo)?.daVuelto

/** Turno de caja con sus cuentas: esperado = fondo + efectivo cobrado − vuelto. */
function conCuentas(db: Db, s: Db['cajas'][number]): SesionCaja {
  const desde = new Date(s.abiertaEn).getTime()
  const hasta = s.cerradaEn ? new Date(s.cerradaEn).getTime() : Infinity
  const ventas = db.ventas.filter((v) => {
    const t = new Date(v.hechaEn).getTime()
    return v.standId === s.standId && !v.anulada && t >= desde && t < hasta
  })
  const esperado = { ...s.fondo }
  for (const v of ventas) {
    for (const p of v.pagos) if (esEfectivo(p.metodo)) esperado[p.moneda] += p.monto
    for (const q of v.vuelto) esperado[q.moneda] -= q.monto
  }
  esperado.USD = r2(esperado.USD)
  esperado.BS = r2(esperado.BS)
  const diferencia = s.contado ? { USD: r2(s.contado.USD - esperado.USD), BS: r2(s.contado.BS - esperado.BS) } : null
  return { ...s, esperado, cantidadVentas: ventas.length, diferencia }
}

const cajaAbierta = (db: Db, standId: string) => db.cajas.find((c) => c.standId === standId && !c.cerradaEn)

function stockBajoDe(db: Db, standId?: string) {
  return db.productos
    .filter((p) => (!standId || p.standId === standId) && p.stock <= (p.stockMinimo ?? STOCK_MINIMO))
    .sort((a, b) => a.stock - b.stock)
    .map((p) => ({ productoId: p.id, standId: p.standId, nombre: p.nombre, stock: p.stock, stockMinimo: p.stockMinimo ?? STOCK_MINIMO }))
}

function resumir(ventas: Venta[]) {
  const porMetodo: MontoPorMetodo[] = []
  const efectivoEnCaja: Record<string, number> = { USD: 0, BS: 0 }
  const vueltoEntregado: Record<string, number> = { USD: 0, BS: 0 }
  const alertas: Alerta[] = []
  for (const v of ventas) {
    for (const p of v.pagos) {
      const fila = porMetodo.find((x) => x.metodo === p.metodo && x.moneda === p.moneda)
      if (fila) fila.monto = r2(fila.monto + p.monto)
      else porMetodo.push({ metodo: p.metodo, moneda: p.moneda, monto: p.monto })
      if (CONFIG.metodosPago.find((m) => m.id === p.metodo)?.daVuelto)
        efectivoEnCaja[p.moneda] = r2((efectivoEnCaja[p.moneda] ?? 0) + p.monto)
    }
    for (const q of v.vuelto) {
      vueltoEntregado[q.moneda] = r2((vueltoEntregado[q.moneda] ?? 0) + q.monto)
      efectivoEnCaja[q.moneda] = r2((efectivoEnCaja[q.moneda] ?? 0) - q.monto)
    }
    for (const a of v.alertas) {
      const ref = v.pagos.find((p) => p.referencia)?.referencia ?? ''
      alertas.push({ ventaId: v.id, codigo: a, detalle: `Referencia ${ref}` })
    }
  }
  return {
    cantidadVentas: ventas.length,
    totalUsd: r2(ventas.reduce((s, v) => s + v.totalUsd, 0)),
    totalBs: r2(ventas.reduce((s, v) => s + v.totalBs, 0)),
    porMetodo,
    efectivoEnCaja,
    vueltoEntregado,
    alertas,
  }
}

type Respuesta = { estado: number; cuerpo: unknown }

function atender(db: Db, metodo: string, url: string, cuerpo: any, token: string | null): Respuesta {
  const [ruta, query = ''] = url.split('?')
  const params = new URLSearchParams(query)
  const partes = ruta.split('/').filter(Boolean)
  const ok = (c: unknown, estado = 200): Respuesta => ({ estado, cuerpo: c })
  const es = (m: string, patron: string) => {
    const pp = patron.split('/').filter(Boolean)
    return metodo === m && pp.length === partes.length && pp.every((x, i) => x.startsWith(':') || x === partes[i])
  }

  if (es('GET', '/health'))
    return ok({ ok: true, datos: { creadosEn: db.creadosEn, origen: db.origen ?? 'semilla', ventas: db.ventas.length } })
  if (es('GET', '/config')) return ok({ ...CONFIG, tasas: { USD: 1, BS: db.tasa.bsPorUsd, ...OTRAS } })
  if (es('POST', '/auth/login')) {
    const u = db.usuarios.find((x) => x.usuario === cuerpo?.usuario && x.clave === cuerpo?.clave)
    if (!u) throw new Fallo(401, 'CREDENCIALES', 'Usuario o clave incorrectos.')
    return ok({ token: `falso-${u.id}`, usuario: sinClave(u) })
  }
  if (es('GET', '/tasa')) return ok(db.tasa)
  if (es('GET', '/publico/stands/:id/catalogo')) {
    const stand = db.stands.find((s) => s.id === partes[2])
    if (!stand) throw new Fallo(404, 'NO_ENCONTRADO', 'Stand no existe.')
    return ok({
      stand: { id: stand.id, nombre: stand.nombre },
      tasa: db.tasa.bsPorUsd,
      productos: db.productos
        .filter((p) => p.standId === stand.id)
        .map((p) => ({ id: p.id, nombre: p.nombre, emoji: p.emoji, precioUsd: p.precioUsd, precioBs: r2(p.precioUsd * db.tasa.bsPorUsd), disponible: p.stock > 0 })),
    })
  }

  if (es('POST', '/publico/stands/:id/pedidos')) {
    const stand = db.stands.find((s) => s.id === partes[2])
    if (!stand) throw new Fallo(404, 'NO_ENCONTRADO', 'Stand no existe.')
    const lineas: LineaVenta[] = (cuerpo?.items ?? []).map((it: { productoId: string; cantidad: number }) => {
      const p = db.productos.find((x) => x.id === it.productoId && x.standId === stand.id)
      if (!p) throw new Fallo(404, 'NO_ENCONTRADO', 'Producto no existe.')
      if (p.stock < it.cantidad) throw new Fallo(409, 'SIN_STOCK', `Ya no quedan ${p.nombre}`)
      return { productoId: p.id, nombre: p.nombre, precioUsd: p.precioUsd, cantidad: it.cantidad, subtotalUsd: r2(p.precioUsd * it.cantidad) }
    })
    const totalUsd = r2(lineas.reduce((s, l) => s + l.subtotalUsd, 0))
    const n = db.pedidos.filter((p) => p.standId === stand.id).length + 1
    const pedido: Pedido = {
      id: `ped-${crypto.randomUUID().slice(0, 8)}`,
      numero: `${stand.nombre[0].toUpperCase()}-${String(n).padStart(3, '0')}`,
      standId: stand.id,
      estado: 'pendiente',
      cliente: { nombre: String(cuerpo?.cliente?.nombre ?? 'Cliente'), telefono: cuerpo?.cliente?.telefono ?? null },
      nota: cuerpo?.nota || null,
      lineas,
      totalUsd,
      totalBs: r2(totalUsd * db.tasa.bsPorUsd),
      creadoEn: ahoraVenezuela(),
      actualizadoEn: ahoraVenezuela(),
      ventaId: null,
    }
    db.pedidos.push(pedido)
    return ok(pedido, 201)
  }
  if (es('GET', '/publico/pedidos/:id')) {
    const pedido = db.pedidos.find((p) => p.id === partes[2])
    if (!pedido) throw new Fallo(404, 'NO_ENCONTRADO', 'Pedido no existe.')
    return ok(pedido)
  }

  // De aquí en adelante, con sesión.
  const u = usuarioDelToken(db, token)

  if (es('GET', '/auth/yo')) return ok(u)
  if (es('PUT', '/tasa')) {
    soloOrganizador(u)
    if (!(cuerpo?.bsPorUsd > 0)) throw new Fallo(400, 'DATOS_INVALIDOS', 'La tasa debe ser mayor que 0.')
    db.tasa = { bsPorUsd: Number(cuerpo.bsPorUsd), actualizadaEn: new Date().toISOString(), modo: 'manual', fuente: 'manual' }
    return ok(db.tasa)
  }
  if (es('POST', '/tasa/automatica')) {
    soloOrganizador(u)
    db.tasa = { bsPorUsd: r2(52 + Math.random()), actualizadaEn: new Date().toISOString(), modo: 'automatica', fuente: 'BCV (falso)' }
    return ok(db.tasa)
  }
  if (es('GET', '/stands'))
    return ok(u.rol === 'organizador' ? db.stands : db.stands.filter((s) => s.id === u.standId))
  if (es('POST', '/stands')) {
    soloOrganizador(u)
    const nombre = String(cuerpo?.nombre ?? '').trim()
    const usuario = String(cuerpo?.usuario ?? '').trim().toLowerCase()
    if (!nombre || !usuario) throw new Fallo(400, 'DATOS_INVALIDOS', 'Faltan nombre o usuario.')
    if (db.usuarios.some((x) => x.usuario === usuario)) throw new Fallo(409, 'USUARIO_EXISTE', 'Ese usuario ya existe.')
    const stand: Stand = { id: `st-${usuario}`, nombre, emprendedor: nombre }
    db.stands.push(stand)
    db.usuarios.push({ id: `u-${usuario}`, nombre, usuario, rol: 'emprendedor', standId: stand.id, clave: '1234' })
    return ok(stand, 201)
  }
  if (es('GET', '/stands/archivados')) {
    soloOrganizador(u)
    return ok((db.archivados ?? []).map((a) => ({ standId: a.stand.id, nombre: a.stand.nombre, ventas: a.ventas, en: a.en })))
  }
  if (es('GET', '/stands/:id')) {
    puedeVerStand(u, partes[1])
    const stand = db.stands.find((s) => s.id === partes[1])
    if (!stand) throw new Fallo(404, 'NO_ENCONTRADO', 'Stand no existe.')
    return ok(stand)
  }
  if (es('GET', '/stands/:id/listas')) {
    puedeVerStand(u, partes[1])
    return ok([LISTA_BASE, ...db.listas.filter((l) => l.standId === partes[1])])
  }
  if (es('POST', '/stands/:id/listas')) {
    puedeVerStand(u, partes[1])
    const nombre = String(cuerpo?.nombre ?? '').trim()
    if (!nombre) throw new Fallo(400, 'DATOS_INVALIDOS', 'Falta el nombre.')
    const delStand = db.listas.filter((l) => l.standId === partes[1])
    if (nombre.toLowerCase() === 'detal' || delStand.some((l) => l.nombre.toLowerCase() === nombre.toLowerCase()))
      throw new Fallo(409, 'LISTA_REPETIDA', 'Ya hay una lista con ese nombre.')
    if (delStand.length >= 7) throw new Fallo(400, 'DEMASIADAS_LISTAS', 'Máximo 8 listas por stand.')
    const lista: ListaPrecios = { id: `l-${crypto.randomUUID().slice(0, 8)}`, nombre, base: false, standId: partes[1] }
    db.listas.push(lista)
    return ok(lista, 201)
  }
  if (es('DELETE', '/listas/:id')) {
    const lista = db.listas.find((l) => l.id === partes[1])
    if (!lista) throw new Fallo(404, 'NO_ENCONTRADO', 'Lista no existe.')
    puedeVerStand(u, lista.standId!)
    db.listas = db.listas.filter((l) => l.id !== lista.id)
    for (const p of db.productos) delete p.precios[lista.id]
    return ok(null, 204)
  }
  if (es('GET', '/stands/:id/productos')) {
    puedeVerStand(u, partes[1])
    return ok(db.productos.filter((p) => p.standId === partes[1]))
  }
  if (es('POST', '/stands/:id/productos')) {
    puedeVerStand(u, partes[1])
    const prod: Producto = {
      id: `p-${crypto.randomUUID().slice(0, 8)}`,
      standId: partes[1],
      nombre: String(cuerpo?.nombre ?? '').trim() || 'Producto',
      precioUsd: Number(cuerpo?.precioUsd) || 0,
      stock: Math.max(0, Math.floor(Number(cuerpo?.stock) || 0)),
      emoji: cuerpo?.emoji || '🛍️',
      precios: { ...(cuerpo?.precios ?? {}) },
      stockMinimo: cuerpo?.stockMinimo ?? STOCK_MINIMO,
    }
    db.productos.push(prod)
    return ok(prod, 201)
  }
  if (es('PATCH', '/productos/:id') || es('DELETE', '/productos/:id')) {
    const prod = db.productos.find((p) => p.id === partes[1])
    if (!prod) throw new Fallo(404, 'NO_ENCONTRADO', 'Producto no existe.')
    puedeVerStand(u, prod.standId)
    if (metodo === 'DELETE') {
      db.productos = db.productos.filter((p) => p.id !== prod.id)
      return ok(null, 204)
    }
    for (const k of ['nombre', 'precioUsd', 'stock', 'emoji', 'stockMinimo'] as const)
      if (cuerpo?.[k] !== undefined) (prod as any)[k] = cuerpo[k]
    for (const [lista, precio] of Object.entries(cuerpo?.precios ?? {})) {
      if (precio === null) delete prod.precios[lista]
      else prod.precios[lista] = Number(precio)
    }
    return ok(prod)
  }
  if (es('GET', '/pasaporte/tarjetas/:id')) return ok(pasaporteDe(db, partes[2]))
  if (es('GET', '/pasaporte/premios/:id')) {
    const { tarjeta, premio } = premioDe(db, partes[2])
    if (premio.canjeadoEn) throw new Fallo(409, 'RECOMPENSA_USADA', 'Ese premio ya se canjeó.')
    return ok({ ...premio, cliente: tarjeta.cliente, tarjetaCodigo: tarjeta.codigo })
  }
  if (es('POST', '/ventas')) {
    const { venta, nueva } = registrarVenta(db, u, cuerpo, false)
    return ok(venta, nueva ? 201 : 200)
  }
  if (es('POST', '/ventas/sincronizar')) {
    const ventas = [...(cuerpo?.ventas ?? [])] as VentaNueva[]
    ventas.sort((a, b) => a.hechaEn.localeCompare(b.hechaEn))
    const resultados: ResultadoSync[] = ventas.map((v) => {
      try {
        return { id: v.id, estado: registrarVenta(db, u, v, true).nueva ? 'creada' : 'ya_existia' }
      } catch (e) {
        const f = e as Fallo
        return { id: v.id, estado: 'rechazada', codigo: f.codigo, error: f.message }
      }
    })
    const standId = u.standId ?? ventas[0]?.standId
    if (standId && ventas.length) {
      const rechazos = resultados.filter((r) => r.estado === 'rechazada')
      db.sincronizaciones.push({
        en: ahoraVenezuela(), standId, usuario: u.nombre,
        dispositivo: db.dispositivos.find((d) => d.dispositivoId === cuerpo?.dispositivoId)?.nombre ?? null,
        ventas: ventas.length,
        creadas: resultados.filter((r) => r.estado === 'creada').length,
        yaExistian: resultados.filter((r) => r.estado === 'ya_existia').length,
        rechazadas: rechazos.length,
        rechazos: rechazos.map((r) => ({ id: r.id, codigo: r.codigo ?? '', error: r.error ?? '' })),
        vendidasDesde: ventas[0].hechaEn, vendidasHasta: ventas.at(-1)!.hechaEn,
      })
    }
    return ok({ resultados, productos: db.productos.filter((p) => p.standId === standId) })
  }
  if (es('GET', '/respaldo')) {
    soloOrganizador(u)
    const { creadosEn: _c, origen: _o, ...datos } = db
    return ok({ version: 1, creadoEn: new Date().toISOString(), datosCreadosEn: db.creadosEn, datos })
  }
  if (es('POST', '/respaldo')) {
    soloOrganizador(u)
    const datos = cuerpo?.datos as Db | undefined
    if (!datos?.ventas) throw new Fallo(400, 'RESPALDO_INVALIDO', 'Ese respaldo no sirve.')
    if (!datos.stands?.some((s) => db.stands.some((x) => x.id === s.id)))
      throw new Fallo(409, 'RESPALDO_DE_OTROS_DATOS', 'Ese respaldo es de otros stands (los datos de prueba cambiaron).')
    const nuevas = db.ventas.filter((v) => !datos.ventas.some((x) => x.id === v.id))
    Object.assign(db, datos, { ventas: [...datos.ventas, ...nuevas], origen: 'restaurado' })
    return ok({ ok: true, ventas: db.ventas.length, ventasQueLlegaronDespues: nuevas.length, datos: {} })
  }
  if (es('POST', '/demo/cargar')) {
    soloOrganizador(u)
    Object.assign(db, semilla(), { creadosEn: new Date().toISOString(), origen: 'demo' })
    // Una mañana de feria: ventas repartidas entre los stands (la "Última marquesa entera" queda sin vender).
    const tasa = db.tasa.bsPorUsd
    const pesos: Record<string, number> = { 'st-gurumis': 7, 'st-sugar-bloom': 11, 'st-amazonas': 5, 'st-pescalo': 3 }
    let n = 0
    for (const [k, [standId, cuantas]] of Object.entries(pesos).entries()) {
      const prods = db.productos.filter((p) => p.standId === standId && p.stock > 1)
      for (let i = 0; i < cuantas; i++, n++) {
        const items = [{ productoId: prods[(i * 3 + k) % prods.length].id, cantidad: 1 + (i % 2) }]
        if (i % 3 === 0) items.push({ productoId: prods[(i + 1) % prods.length].id, cantidad: 1 })
        const totalUsd = items.reduce((s, it) => s + db.productos.find((p) => p.id === it.productoId)!.precioUsd * it.cantidad, 0)
        const pagos: Pago[] =
          n % 3 === 0 ? [{ metodo: 'divisas', moneda: 'USD', monto: totalUsd }]
          : n % 3 === 1 ? [{ metodo: 'pago_movil', moneda: 'BS', monto: r2(totalUsd * tasa), referencia: String(40120000 + n * 37) }]
          : [{ metodo: 'divisas', moneda: 'USD', monto: Math.floor(totalUsd / 2) }, { metodo: 'efectivo_bs', moneda: 'BS', monto: r2((totalUsd - Math.floor(totalUsd / 2)) * tasa) }]
        const hora = new Date(Date.now() - 4 * 3600e3 - (cuantas - i) * 11 * 60e3 - n * 60e3).toISOString().replace('Z', '-04:00')
        registrarVenta(db, u, { id: `demo-${n}`, standId, hechaEn: hora, tasa, items, pagos, vuelto: [], sinConexion: n % 5 === 0 }, true)
      }
    }
    const totalDemo = r2(db.ventas.reduce((s, v) => s + v.totalUsd, 0))
    return ok({ ok: true, ventas: db.ventas.length, anuladas: 0, totalUsd: totalDemo, pasaportes: db.pasaportes.length, premios: 2, sincronizacion: [],
      pasaporteDemo: { codigo: 'PF-DEMO', llave: 'demo', nombre: 'Ana Pérez' } })
  }
  // ---- Cuentas, monedas y métodos (versión simple para probar el front) ----
  const tasasMock = (): Record<string, number> => ({ USD: 1, BS: db.tasa.bsPorUsd, ...Object.fromEntries(db.monedasExtra!.map((m) => [m.codigo, m.porUsd])) })
  const calcular = (c: CuentaDb): Cuenta => {
    let entradas = c.saldoInicial
    let salidas = 0
    for (const v of db.ventas.filter((x) => x.standId === c.standId && !x.anulada)) {
      for (const p of v.pagos) if (c.metodos.includes(p.metodo)) entradas += p.monto
      if (c.esEfectivo) for (const q of v.vuelto) if (q.moneda === c.moneda) salidas += q.monto
    }
    for (const m of db.movimientos!.filter((x) => x.cuentaId === c.id && !x.anulado)) {
      if (m.monto >= 0) entradas += m.monto
      else salidas -= m.monto
    }
    const saldo = r2(entradas - salidas)
    const nombres = [...CONFIG.metodosPago, ...db.metodosExtra!].filter((m) => c.metodos.includes(m.id)).map((m) => m.nombre)
    return { ...c, nombresMetodos: nombres, saldo, saldoUsd: r2(saldo / (tasasMock()[c.moneda] ?? 1)), entradas: r2(entradas), salidas: r2(salidas) }
  }
  const cuentaDe = (id: string) => {
    const c = db.cuentas!.find((x) => x.id === id)
    if (!c) throw new Fallo(404, 'NO_ENCONTRADO', 'Cuenta no existe.')
    puedeVerStand(u, c.standId)
    return c
  }
  if (es('GET', '/stands/:id/cuentas')) {
    puedeVerStand(u, partes[1])
    const cuentas = db.cuentas!.filter((c) => c.standId === partes[1]).map(calcular)
    return ok({ cuentas, sinCuenta: [], totalUsd: r2(cuentas.reduce((s, c) => s + c.saldoUsd, 0)), tasas: tasasMock() })
  }
  if (es('POST', '/stands/:id/cuentas')) {
    puedeVerStand(u, partes[1])
    const nueva: CuentaDb = { id: `cu-${crypto.randomUUID().slice(0, 6)}`, standId: partes[1], activa: true, ...cuerpo }
    for (const c of db.cuentas!.filter((x) => x.standId === partes[1])) c.metodos = c.metodos.filter((m) => !nueva.metodos.includes(m))
    db.cuentas!.push(nueva)
    return ok(calcular(nueva), 201)
  }
  if (es('PATCH', '/cuentas/:id')) {
    const c = cuentaDe(partes[1])
    if (cuerpo?.metodos)
      for (const o of db.cuentas!.filter((x) => x.standId === c.standId && x.id !== c.id)) o.metodos = o.metodos.filter((m) => !cuerpo.metodos.includes(m))
    Object.assign(c, cuerpo, { moneda: c.moneda })
    return ok(calcular(c))
  }
  if (es('GET', '/cuentas/resumen')) {
    soloOrganizador(u)
    const stands = db.stands.map((s) => {
      const cuentas = db.cuentas!.filter((c) => c.standId === s.id).map(calcular)
      return { standId: s.id, nombre: s.nombre, cuentas, totalUsd: r2(cuentas.reduce((a, c) => a + c.saldoUsd, 0)) }
    })
    return ok({ stands, totalUsd: r2(stands.reduce((a, s) => a + s.totalUsd, 0)) })
  }
  if (es('GET', '/cuentas/:id/movimientos')) {
    const c = cuentaDe(partes[1])
    const lineas: { tipo: string; fecha: string; concepto: string; monto: number; movimientoId?: string; anulado?: unknown }[] = []
    for (const v of db.ventas.filter((x) => x.standId === c.standId && !x.anulada)) {
      for (const p of v.pagos) if (c.metodos.includes(p.metodo)) lineas.push({ tipo: 'cobro', fecha: v.hechaEn, concepto: `Venta #${v.id.slice(0, 6).toUpperCase()}`, monto: p.monto })
      if (c.esEfectivo) for (const q of v.vuelto) if (q.moneda === c.moneda) lineas.push({ tipo: 'vuelto', fecha: v.hechaEn, concepto: 'Vuelto', monto: -q.monto })
    }
    for (const m of db.movimientos!.filter((x) => x.cuentaId === c.id))
      lineas.push({ tipo: m.tipo, fecha: m.en, concepto: m.concepto, monto: m.monto, movimientoId: m.id, anulado: m.anulado })
    lineas.sort((a, b) => a.fecha.localeCompare(b.fecha))
    let saldo = c.saldoInicial
    const conSaldo = [
      { tipo: 'inicial', fecha: db.creadosEn!, concepto: 'Saldo inicial', monto: c.saldoInicial, saldo },
      ...lineas.map((l) => ({ ...l, saldo: (saldo = r2(saldo + (l.anulado ? 0 : l.monto))) })),
    ]
    return ok({ cuenta: calcular(c), saldo, lineas: conSaldo.reverse() })
  }
  if (es('POST', '/cuentas/:id/movimientos')) {
    const c = cuentaDe(partes[1])
    const monto = Number(cuerpo?.monto)
    if (cuerpo?.tipo === 'retiro' && monto > calcular(c).saldo)
      throw new Fallo(409, 'SALDO_INSUFICIENTE', `No alcanza: ${c.nombre} tiene ${calcular(c).saldo}.`)
    const m: MovDb = { id: crypto.randomUUID(), cuentaId: c.id, tipo: cuerpo.tipo, monto: cuerpo.tipo === 'retiro' ? -monto : monto, concepto: cuerpo.concepto, en: ahoraVenezuela(), anulado: null }
    db.movimientos!.push(m)
    return ok(m, 201)
  }
  if (es('POST', '/cuentas/transferencias')) {
    const a = cuentaDe(cuerpo.desde)
    const b = cuentaDe(cuerpo.hacia)
    const monto = Number(cuerpo.monto)
    if (monto > calcular(a).saldo) throw new Fallo(409, 'SALDO_INSUFICIENTE', `No alcanza: ${a.nombre} tiene ${calcular(a).saldo}.`)
    const tm = tasasMock()
    const llega = cuerpo.montoDestino ?? r2((monto / tm[a.moneda]) * tm[b.moneda])
    const grupo = crypto.randomUUID()
    const concepto = cuerpo.concepto ?? `Transferencia ${a.nombre} → ${b.nombre}`
    const sale: MovDb = { id: crypto.randomUUID(), cuentaId: a.id, tipo: 'transferencia', monto: -monto, concepto, en: ahoraVenezuela(), grupo, anulado: null }
    const entra: MovDb = { id: crypto.randomUUID(), cuentaId: b.id, tipo: 'transferencia', monto: llega, concepto, en: ahoraVenezuela(), grupo, anulado: null }
    db.movimientos!.push(sale, entra)
    return ok({ grupo, sale, entra }, 201)
  }
  if (es('POST', '/movimientos/:id/anular')) {
    const m = db.movimientos!.find((x) => x.id === partes[1])
    if (!m) throw new Fallo(404, 'NO_ENCONTRADO', 'Movimiento no existe.')
    const anulado = { en: ahoraVenezuela(), por: u.nombre, motivo: cuerpo?.motivo ?? '' }
    for (const x of db.movimientos!.filter((y) => y.id === m.id || (m.grupo && y.grupo === m.grupo))) x.anulado = anulado
    return ok(m)
  }
  if (es('GET', '/monedas')) {
    const base: MonedaConfig[] = [
      { codigo: 'USD', nombre: 'Dólar', simbolo: 'US$', porUsd: 1, enBs: db.tasa.bsPorUsd, decimales: 2, activa: true, base: true },
      { codigo: 'BS', nombre: 'Bolívar', simbolo: 'Bs', porUsd: db.tasa.bsPorUsd, enBs: 1, decimales: 2, activa: true, base: true },
    ]
    return ok([...base, ...db.monedasExtra!.map((m) => ({ ...m, enBs: r2(db.tasa.bsPorUsd / m.porUsd) }))])
  }
  if (es('POST', '/monedas')) {
    soloOrganizador(u)
    if (['USD', 'BS', ...db.monedasExtra!.map((m) => m.codigo)].includes(cuerpo.codigo)) throw new Fallo(409, 'MONEDA_REPETIDA', 'Esa moneda ya existe.')
    const m: MonedaConfig = { ...cuerpo, enBs: 0, decimales: 2, activa: true, base: false }
    db.monedasExtra!.push(m)
    return ok(m, 201)
  }
  if (es('PUT', '/monedas/:id')) {
    soloOrganizador(u)
    const m = db.monedasExtra!.find((x) => x.codigo === partes[1])
    if (!m) throw new Fallo(409, 'MONEDA_BASE', 'USD y BS no se cambian aquí.')
    Object.assign(m, cuerpo)
    return ok(m)
  }
  if (es('GET', '/metodos-pago')) {
    const sid = params.get('standId')
    return ok([
      ...CONFIG.metodosPago.map((m) => ({ ...m, activo: true, standId: null })),
      ...db.metodosExtra!.filter((m) => !m.standId || !sid || m.standId === sid),
    ])
  }
  if (es('POST', '/metodos-pago')) {
    const m: MetodoPago = { id: `mp-${crypto.randomUUID().slice(0, 6)}`, activo: true, ...cuerpo, standId: u.rol === 'organizador' ? (cuerpo.standId ?? null) : u.standId }
    db.metodosExtra!.push(m)
    return ok(m, 201)
  }
  if (es('PUT', '/metodos-pago/:id')) {
    const m = db.metodosExtra!.find((x) => x.id === partes[1])
    if (!m) throw new Fallo(409, 'METODO_BASE', 'Los métodos de fábrica no se cambian en los datos falsos.')
    Object.assign(m, cuerpo)
    return ok(m)
  }
  if (es('DELETE', '/stands/:id')) {
    soloOrganizador(u)
    const s = db.stands.find((x) => x.id === partes[1])
    if (!s) throw new Fallo(404, 'NO_ENCONTRADO', 'Stand no existe.')
    const ventas = db.ventas.filter((v) => v.standId === s.id).length
    db.stands = db.stands.filter((x) => x.id !== s.id)
    if (ventas) (db.archivados ??= []).push({ stand: s, ventas, en: new Date().toISOString() })
    return ok({ ok: true, modo: ventas ? 'archivado' : 'borrado', ventas })
  }
  if (es('POST', '/stands/:id/restaurar')) {
    soloOrganizador(u)
    const a = (db.archivados ?? []).find((x) => x.stand.id === partes[1])
    if (!a) throw new Fallo(404, 'NO_ENCONTRADO', 'No está archivado.')
    db.archivados = db.archivados!.filter((x) => x !== a)
    db.stands.push(a.stand)
    return ok(a.stand)
  }
  if (es('PATCH', '/pedidos/:id/pago')) {
    const pedido = db.pedidos.find((p) => p.id === partes[1])
    if (!pedido?.pagoReportado) throw new Fallo(404, 'NO_ENCONTRADO', 'Ese pedido no tiene pago reportado.')
    puedeVerStand(u, pedido.standId)
    const pr = pedido.pagoReportado
    Object.assign(pr, { estado: cuerpo.estado, motivo: cuerpo.motivo ?? null, errorAlCobrar: null })
    // Como el backend: si el pago cubre el pedido, se cobra solo (venta, stock y recibo).
    if (cuerpo.estado === 'verificado' && cuerpo.cobrar !== false && pr.faltaUsd <= 0.009 && pedido.estado !== 'cobrado') {
      try {
        const { venta } = registrarVenta(db, u, {
          id: crypto.randomUUID(), standId: pedido.standId, hechaEn: ahoraVenezuela(), tasa: db.tasa.bsPorUsd,
          items: pedido.lineas.map((l) => ({ productoId: l.productoId, cantidad: l.cantidad })),
          pagos: [{ metodo: pr.metodo, moneda: pr.moneda, monto: pr.monto, referencia: pr.referencia }],
          vuelto: [], sinConexion: false, pedidoId: pedido.id,
        }, false)
        Object.assign(pedido, { estado: 'cobrado', ventaId: venta.id, pagadoPorInternet: true })
        pr.ventaId = venta.id
      } catch (e) {
        pr.errorAlCobrar = (e as Fallo).message
      }
    }
    return ok(pedido)
  }
  if (es('POST', '/dispositivos/latido')) {
    const l = cuerpo as Latido
    puedeVerStand(u, l.standId)
    db.dispositivos = db.dispositivos.filter((d) => d.dispositivoId !== l.dispositivoId)
    db.dispositivos.push({ ...l, usuario: u.nombre, ultimoLatido: new Date().toISOString() })
    return ok({ ok: true, servidorEn: ahoraVenezuela(), sinConexionTras: SIN_CONEXION_TRAS })
  }
  if (es('GET', '/dispositivos/estado')) {
    const hoy = diaVenezuela(ahoraVenezuela())
    const stands = db.stands.filter((s) => u.rol === 'organizador' || s.id === u.standId)
    const filas: StandSync[] = stands.map((s) => {
      const dispositivos: DispositivoEstado[] = db.dispositivos
        .filter((d) => d.standId === s.id)
        .map((d) => {
          const segundos = Math.round((Date.now() - Date.parse(d.ultimoLatido)) / 1000)
          return {
            dispositivoId: d.dispositivoId, nombre: d.nombre, usuario: d.usuario,
            estado: d.simulandoSinInternet || segundos > SIN_CONEXION_TRAS ? 'sin_conexion' : 'en_linea',
            segundosSinLatido: segundos, pendientes: d.pendientes, ultimoLatido: d.ultimoLatido,
            ultimaSincronizacion: d.ultimaSincronizacion ?? null, simulandoSinInternet: !!d.simulandoSinInternet,
          }
        })
      const ventasHoy = ventasDelDia(db, hoy, s.id, true)
      const pendientes = dispositivos.reduce((t, d) => t + d.pendientes, 0)
      const estado: EstadoStandSync = !dispositivos.length ? 'sin_cajas'
        : dispositivos.some((d) => d.estado === 'sin_conexion') ? 'sin_conexion'
        : pendientes ? 'subiendo' : 'al_dia'
      return {
        standId: s.id, nombre: s.nombre, estado, pendientes, dispositivos,
        ventasHoy: ventasHoy.length,
        ventasSinConexionHoy: ventasHoy.filter((v) => v.sinConexion).length,
        rechazadasHoy: db.sincronizaciones.filter((x) => x.standId === s.id && diaVenezuela(x.en) === hoy).reduce((t, x) => t + x.rechazadas, 0),
        ultimaVentaRecibida: ventasHoy.map((v) => v.recibidaEn).sort().at(-1) ?? null,
      }
    })
    const todas = filas.flatMap((f) => f.dispositivos)
    return ok({
      generadoEn: ahoraVenezuela(), sinConexionTras: SIN_CONEXION_TRAS,
      total: {
        stands: filas.length,
        cajasEnLinea: todas.filter((d) => d.estado === 'en_linea').length,
        cajasSinConexion: todas.filter((d) => d.estado === 'sin_conexion').length,
        pendientes: filas.reduce((t, f) => t + f.pendientes, 0),
        rechazadasHoy: filas.reduce((t, f) => t + f.rechazadasHoy, 0),
      },
      stands: filas,
      sincronizaciones: db.sincronizaciones
        .filter((x) => stands.some((s) => s.id === x.standId))
        .slice(-20).reverse()
        .map((x) => ({ ...x, stand: stands.find((s) => s.id === x.standId)?.nombre ?? 'Stand' })),
    })
  }
  if (es('POST', '/ventas/:id/anular')) {
    const venta = db.ventas.find((v) => v.id === partes[1])
    if (!venta) throw new Fallo(404, 'NO_ENCONTRADO', 'Venta no existe.')
    puedeVerStand(u, venta.standId)
    if (!venta.anulada) {
      for (const l of venta.lineas) {
        const prod = db.productos.find((p) => p.id === l.productoId)
        if (prod) prod.stock += l.cantidad
      }
      venta.anulada = { en: ahoraVenezuela(), por: u.id, motivo: String(cuerpo?.motivo ?? '').trim() }
    }
    return ok(venta)
  }
  if (es('GET', '/stands/:id/caja')) {
    puedeVerStand(u, partes[1])
    const abierta = cajaAbierta(db, partes[1])
    const hoy = diaVenezuela()
    const cerradas = db.cajas
      .filter((c) => c.standId === partes[1] && c.cerradaEn && diaVenezuela(c.cerradaEn) === hoy)
      .sort((a, b) => b.cerradaEn!.localeCompare(a.cerradaEn!))
    return ok({ abierta: abierta ? conCuentas(db, abierta) : null, cerradas: cerradas.map((c) => conCuentas(db, c)) })
  }
  if (es('POST', '/stands/:id/caja/abrir')) {
    puedeVerStand(u, partes[1])
    if (cajaAbierta(db, partes[1])) throw new Fallo(409, 'CAJA_YA_ABIERTA', 'La caja ya está abierta. Ciérrala antes de abrir otra.')
    const s = {
      id: `caja-${crypto.randomUUID().slice(0, 8)}`,
      standId: partes[1],
      abiertaEn: ahoraVenezuela(),
      abiertaPor: u.id,
      fondo: { USD: r2(Number(cuerpo?.fondo?.USD) || 0), BS: r2(Number(cuerpo?.fondo?.BS) || 0) },
      cerradaEn: null,
      contado: null,
      diferencia: null,
      nota: null,
    }
    db.cajas.push(s)
    return ok(conCuentas(db, s), 201)
  }
  if (es('POST', '/stands/:id/caja/cerrar')) {
    puedeVerStand(u, partes[1])
    const s = cajaAbierta(db, partes[1])
    if (!s) throw new Fallo(409, 'CAJA_CERRADA', 'No hay una caja abierta.')
    s.cerradaEn = ahoraVenezuela()
    s.contado = { USD: r2(Number(cuerpo?.contado?.USD) || 0), BS: r2(Number(cuerpo?.contado?.BS) || 0) }
    s.nota = cuerpo?.nota ?? null
    const r = conCuentas(db, s)
    s.diferencia = r.diferencia
    return ok(r)
  }
  if (es('GET', '/stands/:id/pedidos')) {
    puedeVerStand(u, partes[1])
    const estados = params.get('estado')?.split(',')
    const orden = ['pendiente', 'aceptado', 'listo', 'cobrado', 'cancelado']
    return ok(
      db.pedidos
        .filter((p) => p.standId === partes[1] && (!estados || estados.includes(p.estado)))
        .sort((a, b) => orden.indexOf(a.estado) - orden.indexOf(b.estado) || a.creadoEn.localeCompare(b.creadoEn)),
    )
  }
  if (es('PATCH', '/pedidos/:id')) {
    const pedido = db.pedidos.find((p) => p.id === partes[1])
    if (!pedido) throw new Fallo(404, 'NO_ENCONTRADO', 'Pedido no existe.')
    puedeVerStand(u, pedido.standId)
    if (pedido.estado === 'cobrado' || pedido.estado === 'cancelado')
      throw new Fallo(409, 'PEDIDO_CERRADO', `El pedido ya está ${pedido.estado}.`)
    Object.assign(pedido, { estado: cuerpo?.estado, actualizadoEn: ahoraVenezuela() })
    return ok(pedido)
  }
  if (es('GET', '/ventas')) {
    let ventas = db.ventas.filter((v) => u.rol === 'organizador' || v.standId === u.standId)
    const standId = params.get('standId')
    const fecha = params.get('fecha')
    if (standId) ventas = ventas.filter((v) => v.standId === standId)
    if (fecha) ventas = ventas.filter((v) => diaVenezuela(v.hechaEn) === fecha)
    return ok([...ventas].sort((a, b) => b.hechaEn.localeCompare(a.hechaEn)))
  }
  if (es('GET', '/reportes/stand/:id')) {
    puedeVerStand(u, partes[2])
    const stand = db.stands.find((s) => s.id === partes[2])
    if (!stand) throw new Fallo(404, 'NO_ENCONTRADO', 'Stand no existe.')
    const fecha = params.get('fecha') || diaVenezuela()
    const ventas = ventasDelDia(db, fecha, stand.id)
    const productos: ReporteStand['productos'] = []
    for (const l of ventas.flatMap((v) => v.lineas)) {
      const fila = productos.find((x) => x.productoId === l.productoId)
      if (fila) {
        fila.cantidad += l.cantidad
        fila.totalUsd = r2(fila.totalUsd + l.subtotalUsd)
      } else productos.push({ productoId: l.productoId, nombre: l.nombre, cantidad: l.cantidad, totalUsd: l.subtotalUsd })
    }
    const reporte: ReporteStand = {
      standId: stand.id,
      nombre: stand.nombre,
      fecha,
      ...resumir(ventas),
      productos,
      ventasSinConexion: ventas.filter((v) => v.sinConexion).length,
      ventasAnuladas: ventasDelDia(db, fecha, stand.id, true).filter((v) => v.anulada).length,
      caja: (() => {
        const abierta = cajaAbierta(db, stand.id)
        if (abierta) return conCuentas(db, abierta)
        const delDia = db.cajas.filter((c) => c.standId === stand.id && c.cerradaEn && diaVenezuela(c.cerradaEn) === fecha)
        return delDia.length ? conCuentas(db, delDia.sort((a, b) => b.cerradaEn!.localeCompare(a.cerradaEn!))[0]) : null
      })(),
      stockBajo: stockBajoDe(db, stand.id),
    }
    return ok(reporte)
  }
  if (es('GET', '/reportes/general')) {
    soloOrganizador(u)
    const fecha = params.get('fecha') || diaVenezuela()
    const ventas = ventasDelDia(db, fecha)
    const { vueltoEntregado: _v, ...resumen } = resumir(ventas)
    const reporte: ReporteGeneral = {
      fecha,
      tasa: db.tasa.bsPorUsd,
      ...resumen,
      stands: db.stands.map((s) => {
        const vs = ventas.filter((v) => v.standId === s.id)
        return { standId: s.id, nombre: s.nombre, cantidadVentas: vs.length, totalUsd: r2(vs.reduce((t, v) => t + v.totalUsd, 0)) }
      }),
      ventasAnuladas: ventasDelDia(db, fecha, undefined, true).filter((v) => v.anulada).length,
      stockBajo: stockBajoDe(db),
    }
    return ok(reporte)
  }
  throw new Fallo(404, 'NO_ENCONTRADO', `Ruta falsa no implementada: ${metodo} ${ruta}`)
}

/** Responde como lo haría el backend: { estado, cuerpo }. */
export async function responderFalso(
  metodo: string,
  url: string,
  cuerpo: unknown,
  token: string | null,
): Promise<Respuesta> {
  await new Promise((r) => setTimeout(r, 150)) // un poco de latencia, como en la vida real
  const db = leer<Db | null>(CLAVES.mock, null) ?? semilla()
  db.cajas ??= [] // datos guardados antes de existir los turnos de caja
  db.pedidos ??= []
  db.pasaportes ??= semillaPasaportes()
  db.dispositivos ??= []
  db.sincronizaciones ??= []
  db.creadosEn ??= new Date().toISOString()
  db.movimientos ??= []
  db.monedasExtra ??= [{ codigo: 'EUR', nombre: 'Euro', simbolo: '€', porUsd: 0.92, enBs: 0, decimales: 2, activa: true, base: false }]
  db.metodosExtra ??= []
  const sinDatos = { banco: null, telefono: null, documento: null, titular: null, correo: null, numeroCuenta: null }
  db.cuentas ??= db.stands.flatMap((s) => [
    { id: `cu-${s.id}-usd`, standId: s.id, nombre: 'Caja $', moneda: 'USD', saldoInicial: 0, esEfectivo: true, activa: true, metodos: ['divisas'], datosCobro: sinDatos },
    { id: `cu-${s.id}-bs`, standId: s.id, nombre: 'Caja Bs', moneda: 'BS', saldoInicial: 0, esEfectivo: true, activa: true, metodos: ['efectivo_bs'], datosCobro: sinDatos },
    { id: `cu-${s.id}-pm`, standId: s.id, nombre: 'Pago móvil', moneda: 'BS', saldoInicial: 0, esEfectivo: false, activa: true, metodos: ['pago_movil'],
      datosCobro: { ...sinDatos, banco: 'Banesco (0134)', telefono: '04141234567', documento: 'V-12345678', titular: s.nombre } },
  ])
  if (!db.pedidos.some((p) => p.pagoReportado)) {
    const prod = db.productos.find((p) => p.standId === 'st-sugar-bloom' && p.precioUsd < 5) ?? db.productos[0]
    const total = prod.precioUsd * 2
    db.pedidos.push({
      id: 'ped-reportado', numero: 'C-009', standId: prod.standId, estado: 'pendiente',
      cliente: { nombre: 'Rosa Díaz', telefono: '04241112233' }, nota: null,
      lineas: [{ productoId: prod.id, nombre: prod.nombre, cantidad: 2, precioUsd: prod.precioUsd, subtotalUsd: total }] as never,
      totalUsd: total, totalBs: r2(total * db.tasa.bsPorUsd), creadoEn: ahoraVenezuela(), actualizadoEn: ahoraVenezuela(), ventaId: null,
      pagoReportado: { metodo: 'pago_movil', nombre: 'Pago móvil', moneda: 'BS', monto: r2(total * db.tasa.bsPorUsd), montoUsd: total, faltaUsd: 0,
        referencia: '004512', banco: 'Mercantil', captura: null, en: ahoraVenezuela(), estado: 'por_verificar', motivo: null },
      intentosRepetidos: [{ referencia: '55120034', en: ahoraVenezuela() }],
    })
    const galletas = db.productos.find((p) => p.id === 'p-galletas-6')
    if (galletas)
      db.pedidos.push({
        id: 'ped-simple', numero: 'S-010', standId: galletas.standId, estado: 'pendiente',
        cliente: { nombre: 'Prueba', telefono: '04145550000' }, nota: 'Sin chispas, por favor',
        lineas: [{ productoId: galletas.id, nombre: galletas.nombre, cantidad: 1, precioUsd: galletas.precioUsd, subtotalUsd: galletas.precioUsd }] as never,
        totalUsd: galletas.precioUsd, totalBs: r2(galletas.precioUsd * db.tasa.bsPorUsd), creadoEn: ahoraVenezuela(), actualizadoEn: ahoraVenezuela(),
        ventaId: null, pagoReportado: null,
      })
  }
  try {
    const r = atender(db, metodo, url, structuredClone(cuerpo), token)
    guardar(CLAVES.mock, db)
    return structuredClone(r)
  } catch (e) {
    if (e instanceof Fallo) return { estado: e.estado, cuerpo: { error: e.message, codigo: e.codigo } }
    throw e
  }
}

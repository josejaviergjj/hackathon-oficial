import { useEffect, useRef, useState } from 'react'
import { ApiError, cambiarEstadoPedido, getPedidos, mensajeDeError, revisarPagoPedido } from '../api'
import { CLAVES, guardar, leer } from '../almacenLocal'
import { bs, r2, usd } from '../formato'
import { enMoneda } from '../monedas'
import { useRed } from '../red'
import type { Pedido } from '../tipos'

const ABIERTOS: Pedido['estado'][] = ['pendiente', 'aceptado', 'listo']
const TEXTO: Record<Pedido['estado'], string> = {
  pendiente: 'Por cobrar',
  aceptado: 'Por cobrar',
  listo: 'Por cobrar',
  cobrado: 'Cobrado',
  cancelado: 'Cancelado',
}
const hora = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

/** Pitido corto con Web Audio (sin archivos). Si el navegador no deja, no pasa nada. */
function pitar() {
  try {
    const ctx = new AudioContext()
    for (const [inicio, freq] of [[0, 880], [0.18, 1320]] as const) {
      const osc = ctx.createOscillator()
      const vol = ctx.createGain()
      osc.frequency.value = freq
      vol.gain.setValueAtTime(0.15, ctx.currentTime + inicio)
      vol.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + inicio + 0.16)
      osc.connect(vol).connect(ctx.destination)
      osc.start(ctx.currentTime + inicio)
      osc.stop(ctx.currentTime + inicio + 0.17)
    }
    setTimeout(() => ctx.close(), 600)
  } catch {
    // sin sonido
  }
}

/** Pedidos abiertos del stand: se refrescan cada 10 s y pitan cuando llega uno nuevo. */
export function usePedidos(standId: string) {
  const { enLinea } = useRed()
  const [pedidos, setPedidos] = useState<Pedido[]>(() => leer(CLAVES.pedidos(standId), []))
  const [nuevos, setNuevos] = useState(0)
  const vistos = useRef<Set<string> | null>(null)

  const cargar = async () => {
    try {
      const ps = await getPedidos(standId, ABIERTOS)
      guardar(CLAVES.pedidos(standId), ps)
      setPedidos(ps)
      const ids = new Set(ps.map((p) => p.id))
      // La primera carga no pita: solo los que llegan después.
      if (vistos.current) {
        const llegaron = ps.filter((p) => p.estado === 'pendiente' && !vistos.current!.has(p.id)).length
        if (llegaron > 0) {
          pitar()
          setNuevos((n) => n + llegaron)
        }
      }
      vistos.current = ids
    } catch {
      // sin conexión: seguimos mostrando los guardados
    }
  }

  useEffect(() => {
    if (!enLinea) return
    cargar()
    const id = setInterval(cargar, 10_000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [standId, enLinea])

  return { pedidos, nuevos, limpiarNuevos: () => setNuevos(0), recargar: cargar }
}

/** Lo que dice la pastilla de un pedido en la tira. */
function estadoCorto(p: Pedido, cobrando: boolean): { texto: string; tono: 'ok' | 'aviso' | 'malo' | 'neutro' } {
  if (cobrando) return { texto: 'En el carrito', tono: 'neutro' }
  const r = p.pagoReportado
  if (r?.estado === 'por_verificar') return { texto: 'Pago por verificar', tono: 'aviso' }
  if (r?.estado === 'verificado') return { texto: r.faltaUsd > 0.009 ? `Faltan ${usd(r.faltaUsd)}` : 'Pago verificado', tono: 'ok' }
  if (r?.estado === 'rechazado') return { texto: 'Pago rechazado', tono: 'malo' }
  return { texto: 'Por cobrar', tono: 'neutro' }
}

/**
 * Tira de una línea arriba de los productos: una pastilla por pedido abierto.
 * Los productos no se mueven; el detalle se abre en la columna derecha.
 */
export function TiraPedidos({
  pedidos,
  abiertoId,
  cobrandoId,
  onAbrir,
}: {
  pedidos: Pedido[]
  abiertoId: string | null
  cobrandoId: string | null
  onAbrir: (p: Pedido) => void
}) {
  // Los que ya estaban al abrir la caja o que ya se abrieron no llevan el punto de "nuevo".
  const [conocidos, setConocidos] = useState(() => new Set(pedidos.map((p) => p.id)))
  if (pedidos.length === 0) return <span className="tira-pedidos__vacia muted pequeno">Sin pedidos del QR por ahora</span>
  return (
    <div className="tira-pedidos" role="list" aria-label="Pedidos del QR">
      {pedidos.map((p) => {
        const e = estadoCorto(p, cobrandoId === p.id)
        const nuevo = !conocidos.has(p.id)
        return (
          <button
            key={p.id}
            role="listitem"
            className={`pastilla ${abiertoId === p.id ? 'pastilla--abierta' : ''} ${nuevo ? 'pastilla--nueva' : ''}`}
            aria-pressed={abiertoId === p.id}
            onClick={() => {
              setConocidos((c) => new Set(c).add(p.id))
              onAbrir(p)
            }}
          >
            {nuevo && <span className="pastilla__punto" aria-label="Nuevo" />}
            <strong>{p.numero}</strong>
            <span className="pastilla__cliente">{p.cliente.nombre}</span>
            <span className="pastilla__total">{usd(p.totalUsd)}</span>
            <span className={`pastilla__estado pastilla__estado--${e.tono}`}>{e.texto}</span>
          </button>
        )
      })}
    </div>
  )
}

/** Teléfono venezolano a formato de WhatsApp (0414… → 58414…). */
function enWhatsapp(tel: string) {
  const d = tel.replace(/\D/g, '')
  return d.startsWith('0') ? `58${d.slice(1)}` : d
}

const ESTADO_PAGO = { por_verificar: 'Por verificar', verificado: 'Verificado', rechazado: 'Rechazado' } as const

/**
 * Detalle de un pedido en la columna derecha (en vez del carrito): quién lo pidió, qué pidió,
 * el pago que reportó y los botones para cobrarlo.
 */
export function DetallePedido({
  pedido: p,
  standNombre,
  bsPorUsd,
  cobrando,
  onVolver,
  onCobrarEnCaja,
  onCobradoSolo,
  onCambio,
  onYaNoExiste,
}: {
  pedido: Pedido
  standNombre: string
  bsPorUsd: number
  cobrando: boolean
  onVolver: () => void
  onCobrarEnCaja: (p: Pedido) => void
  /** El pago verificado cobró el pedido solo: la caja muestra la celebración y el recibo. */
  onCobradoSolo: (p: Pedido) => Promise<void> | void
  onCambio: () => void
  /** El servidor ya no tiene el pedido (404, p. ej. se reinició): la caja lo quita de la tira. */
  onYaNoExiste: (p: Pedido) => void
}) {
  const { enLinea } = useRed()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  const [verCaptura, setVerCaptura] = useState(false)
  const r = p.pagoReportado
  const repetidos = p.intentosRepetidos ?? []

  async function hacer(f: () => Promise<void>) {
    setOcupado(true)
    setError(null)
    setAviso(null)
    try {
      await f()
    } catch (e) {
      if (e instanceof ApiError && e.codigo === 'NO_ENCONTRADO') return onYaNoExiste(p)
      setError(mensajeDeError(e))
    } finally {
      setOcupado(false)
    }
  }

  const verificar = () =>
    hacer(async () => {
      const nuevo = await revisarPagoPedido(p.id, 'verificado')
      onCambio()
      if (nuevo.estado === 'cobrado') await onCobradoSolo(nuevo)
      else if (nuevo.pagoReportado?.errorAlCobrar)
        setAviso(`Pago verificado, pero no se pudo cobrar solo: ${nuevo.pagoReportado.errorAlCobrar} Termínalo con "Cobrar en caja".`)
      else if ((nuevo.pagoReportado?.faltaUsd ?? 0) > 0.009)
        setAviso(`Pago verificado. Faltan ${usd(nuevo.pagoReportado!.faltaUsd)}: cóbralos con "Cobrar en caja".`)
      else setAviso('Pago verificado.')
    })

  const rechazar = () => {
    const motivo = prompt('¿Por qué lo rechazas? (p. ej. no aparece en el banco)')
    if (motivo === null) return
    hacer(async () => {
      await revisarPagoPedido(p.id, 'rechazado', motivo.trim() || undefined)
      onCambio()
      setAviso('Pago rechazado: el comprador lo ve en su teléfono y puede reportarlo otra vez.')
    })
  }

  const cancelar = () => {
    if (!confirm(`¿Cancelar el pedido ${p.numero} de ${p.cliente.nombre}?`)) return
    hacer(async () => {
      await cambiarEstadoPedido(p.id, 'cancelado')
      onCambio()
      onVolver()
    })
  }

  const mensajeWa = `Hola ${p.cliente.nombre}, te escribimos de ${standNombre} por tu pedido ${p.numero}.`

  return (
    <div className="detalle-pedido">
      <button className="volver" onClick={onVolver}>
        ← Volver al carrito
      </button>
      <header className="detalle-pedido__cabeza">
        <div>
          <span className="muted pequeno">Pedido del QR · {hora(p.creadoEn)}</span>
          <h2>Pedido {p.numero}</h2>
        </div>
        <span className="etiqueta">{TEXTO[p.estado]}</span>
      </header>

      <div className="detalle-pedido__cliente">
        <strong>{p.cliente.nombre}</strong>
        {p.cliente.telefono && (
          <div className="detalle-pedido__tel">
            <a href={`tel:${p.cliente.telefono}`}>{p.cliente.telefono}</a>
            <a
              className="boton boton--whatsapp"
              href={`https://wa.me/${enWhatsapp(p.cliente.telefono)}?text=${encodeURIComponent(mensajeWa)}`}
              target="_blank"
              rel="noreferrer"
            >
              WhatsApp
            </a>
          </div>
        )}
        {p.nota && <p className="pedido__nota">Nota: {p.nota}</p>}
      </div>

      <div className="detalle-pedido__lineas">
        {p.lineas.map((l) => (
          <div key={l.productoId} className="linea">
            <span>
              {l.nombre}
              <br />
              <span className="muted pequeno">{l.cantidad} × {usd(l.precioUsd)}</span>
            </span>
            <span />
            <strong>{usd(l.subtotalUsd ?? r2(l.precioUsd * l.cantidad))}</strong>
          </div>
        ))}
        <div className="total">
          <span>Total</span>
          <span>
            <strong>{usd(p.totalUsd)}</strong>
            <br />
            <span className="muted">{bs(p.totalBs || r2(p.totalUsd * bsPorUsd))}</span>
          </span>
        </div>
      </div>

      {repetidos.length > 0 && (
        <p className="error">
          Ojo: el comprador intentó reportar {repetidos.length === 1 ? 'una referencia que ya estaba usada' : `${repetidos.length} referencias ya usadas`} (
          {repetidos.map((x) => x.referencia).join(', ')}). Revisa bien el banco.
        </p>
      )}

      {r && (
        <div className={`pago-reportado pago-reportado--${r.estado}`}>
          <div className="pago-reportado__cabeza">
            <strong>{r.nombre} reportado</strong>
            <span className="etiqueta">{ESTADO_PAGO[r.estado]}</span>
          </div>
          <div className="pago-reportado__cuerpo">
            <dl className="pago-reportado__datos">
              <dt>Monto</dt>
              <dd>{enMoneda(r.monto, r.moneda)} <span className="muted pequeno">({usd(r.montoUsd)})</span></dd>
              <dt>Referencia</dt>
              <dd><strong>{r.referencia}</strong></dd>
              {r.banco && (<><dt>Banco</dt><dd>{r.banco}</dd></>)}
              <dt>Reportado</dt>
              <dd>{hora(r.en)}</dd>
            </dl>
            {r.captura && (
              <button className="pago-reportado__captura" onClick={() => setVerCaptura(true)} aria-label="Ampliar la captura del pago">
                <img src={r.captura} alt="Captura del pago" />
              </button>
            )}
          </div>
          {r.faltaUsd > 0.009 && <p className="aviso pequeno">Faltan {usd(r.faltaUsd)} para cubrir el pedido.</p>}
          {r.errorAlCobrar && <p className="aviso pequeno">No se cobró solo: {r.errorAlCobrar}</p>}
          {r.motivo && <p className="muted pequeno">Motivo: {r.motivo}</p>}
        </div>
      )}

      {!enLinea && <p className="aviso">Sin conexión: Cobrar en caja funciona igual; verificar, rechazar y cancelar necesitan internet.</p>}
      {error && <p className="error">{error}</p>}
      {aviso && <p className="exito">{aviso}</p>}

      <div className="detalle-pedido__botones">
        {r?.estado === 'por_verificar' && (
          <>
            <button className="primario grande" disabled={!enLinea || ocupado} onClick={verificar}>
              {ocupado ? 'Verificando…' : `Verificar y cobrar ${usd(p.totalUsd)}`}
            </button>
            <button className="peligro" disabled={!enLinea || ocupado} onClick={rechazar}>Rechazar pago</button>
            <p className="pequeno muted detalle-pedido__nota-pasaporte">¿Trae pasaporte de la feria? Usa «Cobrar en caja» para ponerle el sello.</p>
          </>
        )}
        <button className={r?.estado === 'por_verificar' ? '' : 'primario grande'} disabled={ocupado} onClick={() => onCobrarEnCaja(p)}>
          {cobrando ? 'Ya está en el carrito' : 'Cobrar en caja'}
        </button>
        <button className="peligro peligro--suave" disabled={!enLinea || ocupado} onClick={cancelar}>Cancelar pedido</button>
      </div>

      {verCaptura && r?.captura && (
        <div className="ventana-fondo" onClick={() => setVerCaptura(false)}>
          <img className="pago-reportado__grande" src={r.captura} alt="Captura del pago" />
        </div>
      )}
    </div>
  )
}

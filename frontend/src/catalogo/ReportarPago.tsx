// Pago del comprador desde el QR o la feria (CONTRATO.md "Pago móvil reportado por el comprador"):
// muestra los datos de cobro del stand con botón Copiar y el formulario "Ya pagué".
import { useEffect, useState, type FormEvent } from 'react'
import { ErrorCatalogo, getCatalogo, reportarPago, type DatoDePago, type Pedido } from './api'
import { bs, usd } from './formato'
import { esPedidoPerdido, type PagoBorrador } from './PedidoPerdido'
import './reportarPago.css'

const ESTADO = {
  por_verificar: 'Pago reportado: el stand lo está verificando.',
  verificado: 'Pago verificado por el stand.',
  rechazado: 'El stand no encontró tu pago.',
} as const

/** Reduce la foto a ~1000 px y JPEG 0,7 para que pese poco (máx ~500 KB). */
async function reducirImagen(archivo: File): Promise<string> {
  const url = URL.createObjectURL(archivo)
  try {
    const img = await new Promise<HTMLImageElement>((ok, mal) => {
      const i = new Image()
      i.onload = () => ok(i)
      i.onerror = mal
      i.src = url
    })
    let lado = 1000
    for (;;) {
      const escala = Math.min(1, lado / Math.max(img.width, img.height))
      const lienzo = document.createElement('canvas')
      lienzo.width = Math.round(img.width * escala)
      lienzo.height = Math.round(img.height * escala)
      lienzo.getContext('2d')!.drawImage(img, 0, 0, lienzo.width, lienzo.height)
      const datos = lienzo.toDataURL('image/jpeg', 0.7)
      if (datos.length < 680_000 || lado < 400) return datos
      lado = Math.round(lado * 0.75)
    }
  } finally {
    URL.revokeObjectURL(url)
  }
}

function Copiar({ texto }: { texto: string }) {
  const [hecho, setHecho] = useState(false)
  return (
    <button
      type="button"
      className="rp-copiar"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(texto)
        } catch {
          // Sin permiso de portapapeles: el texto está a la vista.
        }
        setHecho(true)
        setTimeout(() => setHecho(false), 1500)
      }}
    >
      {hecho ? 'Copiado' : 'Copiar'}
    </button>
  )
}

/** Opción "pagar en el stand" (efectivo, punto u otro en persona): no se reporta nada, se paga en la caja. */
const EN_CAJA = 'en_caja'

function PagarEnCaja({ pedido }: { pedido: Pedido }) {
  const listo = pedido.estado === 'listo'
  return (
    <div className="rp-caja">
      <div className="rp-caja__numero">
        <span>Tu número</span>
        <strong>{pedido.numero}</strong>
      </div>
      <ol>
        <li>{listo ? <b>Tu pedido ya está listo: pasa por el stand.</b> : 'Pasa por el stand cuando quieras; aquí te avisamos cuando esté listo.'}</li>
        <li>Di tu número <b>{pedido.numero}</b> y tu nombre en la caja.</li>
        <li>
          Paga <b>{usd(pedido.totalUsd)}</b> o <b>{bs(pedido.totalBs)}</b> en efectivo ($ o Bs), punto de venta u otro método del
          stand. Si pagas con billete, la caja te da el vuelto.
        </li>
      </ol>
      <p className="rp-suave">No tienes que reportar nada: el stand lo cobra en su caja y tu pedido pasa a «Pagado».</p>
    </div>
  )
}

export function ReportarPago({
  pedido,
  standId,
  datos: datosIniciales,
  onActualizado,
  borrador,
  onPerdido,
  onBorrador,
}: {
  pedido: Pedido
  standId: string
  /** Si ya se tienen (catálogo del QR); si no, se piden al catálogo del stand. */
  datos?: DatoDePago[]
  onActualizado: (p: Pedido) => void
  /** Lo que ya había escrito antes de que el pedido se perdiera: se precarga. */
  borrador?: PagoBorrador | null
  /** El servidor ya no tiene el pedido (404): el padre ofrece enviarlo de nuevo. */
  onPerdido?: (b: PagoBorrador) => void
  /** Avisa lo que va escribiendo, para no perderlo si el pedido desaparece mientras tanto. */
  onBorrador?: (b: PagoBorrador) => void
}) {
  const [datos, setDatos] = useState<DatoDePago[] | null>(datosIniciales ?? null)
  const [metodo, setMetodo] = useState(borrador?.metodo ?? '')
  const [referencia, setReferencia] = useState(borrador?.referencia ?? '')
  const [monto, setMonto] = useState(borrador?.monto ?? '')
  const [banco, setBanco] = useState(borrador?.banco ?? '')
  const [captura, setCaptura] = useState<string | null>(borrador?.captura ?? null)
  /** Con borrador, el monto que había escrito manda la primera vez. */
  const [respetarMonto, setRespetarMonto] = useState(!!borrador?.monto)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [repetir, setRepetir] = useState(false)

  useEffect(() => {
    if (datosIniciales) return
    getCatalogo(standId)
      .then((c) => setDatos(c.datosDePago ?? []))
      .catch(() => setDatos([]))
  }, [standId, datosIniciales])

  const elegido = datos?.find((d) => d.metodo === metodo) ?? datos?.[0]
  const enBs = elegido?.moneda !== 'USD'
  const montoExacto = enBs ? pedido.totalBs : pedido.totalUsd
  useEffect(() => {
    if (respetarMonto) return setRespetarMonto(false)
    setMonto(montoExacto.toFixed(2).replace('.', ','))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [montoExacto])

  const metodoElegido = elegido?.metodo ?? ''
  useEffect(() => {
    onBorrador?.({ metodo: metodoElegido, referencia, monto, banco, captura })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metodoElegido, referencia, monto, banco, captura])

  const r = pedido.pagoReportado
  if (r && !(r.estado === 'rechazado' && repetir)) {
    return (
      <div className={`rp rp--${r.estado}`} role="status">
        <strong>{ESTADO[r.estado]}</strong>
        <span>
          {r.nombre} · ref. {r.referencia} · {r.moneda === 'USD' ? usd(r.monto) : bs(r.monto)}
        </span>
        {r.faltaUsd > 0.009 && <span>Faltan {usd(r.faltaUsd)}: complétalo en el stand.</span>}
        {r.motivo && <span>Motivo: {r.motivo}</span>}
        {r.estado === 'rechazado' && (
          <button type="button" className="rp-boton" onClick={() => setRepetir(true)}>Reportar otra vez</button>
        )}
      </div>
    )
  }
  if (pedido.estado === 'cobrado' || pedido.estado === 'cancelado') return null
  if (!datos) return <p className="rp-suave">Cargando datos de pago…</p>
  if (!datos.length || !elegido)
    return (
      <div className="rp">
        <div className="rp-cabeza"><strong>Paga en el stand</strong></div>
        <PagarEnCaja pedido={pedido} />
      </div>
    )
  const enCaja = metodo === EN_CAJA
  const opciones = [...datos.map((d) => ({ metodo: d.metodo, nombre: d.nombre })), { metodo: EN_CAJA, nombre: 'Efectivo / en el stand' }]

  async function enviar(e: FormEvent) {
    e.preventDefault()
    if (!elegido) return
    setEnviando(true)
    setError(null)
    try {
      const nuevo = await reportarPago(pedido.id, {
        metodo: elegido.metodo,
        referencia: referencia.trim(),
        monto: Number(monto.replace(/\./g, '').replace(',', '.')),
        ...(banco.trim() ? { banco: banco.trim() } : {}),
        ...(captura ? { captura } : {}),
      })
      setRepetir(false)
      onActualizado(nuevo)
    } catch (err) {
      if (esPedidoPerdido(err) && onPerdido) {
        onPerdido({ metodo: elegido.metodo, referencia, monto, banco, captura })
        return
      }
      setError(
        err instanceof ErrorCatalogo && err.codigo === 'PAGO_MOVIL_REPETIDO'
          ? 'Esa referencia ya fue usada. Revisa tu comprobante.'
          : err instanceof Error
            ? err.message
            : String(err),
      )
    } finally {
      setEnviando(false)
    }
  }

  const filas: [string, string | null | undefined][] = [
    ['Banco', elegido.banco],
    ['Teléfono', elegido.telefono],
    ['Cédula o RIF', elegido.documento],
    ['Titular', elegido.titular],
    ['Correo', elegido.correo],
    ['N.º de cuenta', elegido.numeroCuenta],
  ]

  return (
    <div className="rp">
      <div className="rp-cabeza">
        <strong>¿Cómo vas a pagar?</strong>
        <div className="rp-metodos" role="tablist">
          {opciones.map((d) => {
            const activo = enCaja ? d.metodo === EN_CAJA : elegido.metodo === d.metodo
            return (
              <button
                key={d.metodo}
                type="button"
                role="tab"
                aria-selected={activo}
                className={activo ? 'rp-metodo rp-metodo--activo' : 'rp-metodo'}
                onClick={() => setMetodo(d.metodo)}
              >
                {d.nombre}
              </button>
            )
          })}
        </div>
      </div>
      {enCaja ? (
        <PagarEnCaja pedido={pedido} />
      ) : (
      <>
      <div className="rp-monto">
        <span>Monto exacto</span>
        <strong>{enBs ? bs(pedido.totalBs) : usd(pedido.totalUsd)}</strong>
        <Copiar texto={montoExacto.toFixed(2).replace('.', ',')} />
      </div>
      <dl className="rp-datos">
        {filas
          .filter(([, v]) => v)
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
              <Copiar texto={v!} />
            </div>
          ))}
      </dl>
      {elegido.ayuda && <p className="rp-suave">{elegido.ayuda}</p>}

      <form className="rp-form" onSubmit={enviar}>
        <strong>Ya pagué</strong>
        <label>
          Referencia
          <input value={referencia} onChange={(e) => setReferencia(e.target.value)} inputMode="numeric" minLength={4} maxLength={30} required autoComplete="off" placeholder="Últimos dígitos del comprobante (mín. 4)" />
        </label>
        <div className="rp-dos">
          <label>
            Monto ({enBs ? 'Bs' : '$'})
            <input value={monto} onChange={(e) => setMonto(e.target.value)} inputMode="decimal" required />
          </label>
          <label>
            Tu banco
            <input value={banco} onChange={(e) => setBanco(e.target.value)} maxLength={40} placeholder="Mercantil" />
          </label>
        </div>
        <label className="rp-captura">
          {captura ? <img src={captura} alt="Captura del pago" /> : <span>Adjuntar captura (opcional)</span>}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              if (!f) return
              try {
                setCaptura(await reducirImagen(f))
              } catch {
                setError('No se pudo leer esa imagen.')
              }
            }}
          />
        </label>
        {error && <p className="rp-error" role="alert">{error}</p>}
        <button className="rp-boton rp-boton--principal" disabled={enviando || !referencia.trim()}>
          {enviando ? 'Enviando…' : 'Reportar pago'}
        </button>
      </form>
      </>
      )}
    </div>
  )
}

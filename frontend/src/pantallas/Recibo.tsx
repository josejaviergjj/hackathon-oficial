import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { API_URL } from '../api'
import { bs, usd } from '../formato'
import { enMoneda, porUsd, simbolo } from '../monedas'
import { useRed } from '../red'
import { mensajesPasaporte, nombreMetodo, textoRecibo, type DatosRecibo } from '../recibo'
import { iniciales } from '../monograma'
import type { Config } from '../tipos'

type Formato = 'carta' | 'ticket'
const ANCHO: Record<Formato, number> = { carta: 816, ticket: 302 }
const num = (n: number) => n.toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const NOMBRE_MONEDA: Record<string, string> = { USD: 'Dólares', BS: 'Bolívares' }

/** Recibo como un papel de verdad (hoja carta o rollo de 80 mm): ver, imprimir o mandar por WhatsApp. */
export function Recibo({
  datos: d,
  config,
  standId,
  onCerrar,
}: {
  datos: DatosRecibo
  config: Config | null
  standId?: string
  onCerrar: () => void
}) {
  const { enLinea } = useRed()
  const [formato, setFormato] = useState<Formato>(() => (window.innerWidth < 700 ? 'ticket' : 'carta'))
  const marco = useRef<HTMLDivElement>(null)
  const [escala, setEscala] = useState(1)

  // En el teléfono la hoja carta se escala para caber (no se reacomoda).
  useEffect(() => {
    const medir = () => {
      const ancho = marco.current?.clientWidth ?? ANCHO[formato]
      setEscala(Math.min(1, (ancho - 24) / ANCHO[formato]))
    }
    medir()
    window.addEventListener('resize', medir)
    return () => window.removeEventListener('resize', medir)
  }, [formato])

  const fecha = new Date(d.hechaEn)
  const fechaTexto = `${fecha.toLocaleDateString('es-VE', { day: '2-digit', month: '2-digit', year: 'numeric' })} ${fecha.toLocaleTimeString('es-VE', { hour: '2-digit', minute: '2-digit', hour12: false })}`
  const enServidor = !d.pendiente
  const enlace = `${API_URL}/publico/recibos/${d.id}/imprimir`
  const catalogo = standId ? `${location.origin}/c/${standId}` : null
  const monedasUsadas = [...new Set([...d.pagos.map((p) => p.moneda), ...d.vuelto.map((q) => q.moneda)])].filter(
    (m) => m !== 'USD' && m !== 'BS',
  )
  const cantidad = d.lineas.reduce((s, l) => s + l.cantidad, 0)
  const sellos = [
    ...mensajesPasaporte(d),
    ...(d.pendiente ? ['Pendiente de subir'] : d.sinConexion ? ['Vendida sin internet'] : []),
  ]
  const textoWhatsapp = textoRecibo(d, config) + (enServidor ? `\n\nTu recibo: ${enlace}` : '')

  function imprimir() {
    if (enServidor && enLinea) window.open(`${enlace}?formato=${formato}&imprimir=1`, '_blank', 'noopener')
    else window.print()
  }

  return (
    <div className="recibo-fondo" role="dialog" aria-modal="true" aria-label={`Recibo ${d.numero}`} onClick={onCerrar}>
      <div className="recibo-ventana recibo-ventana--papel" onClick={(e) => e.stopPropagation()}>
        <div className="papel-formato" role="tablist" aria-label="Tamaño del recibo">
          {(['carta', 'ticket'] as const).map((f) => (
            <button key={f} role="tab" aria-selected={formato === f} className={formato === f ? 'activo' : ''} onClick={() => setFormato(f)}>
              {f === 'carta' ? 'Hoja carta' : 'Rollo 80 mm'}
            </button>
          ))}
        </div>

        <div className="papel-mesa" ref={marco}>
          <div style={{ width: ANCHO[formato] * escala, height: 'auto' }}>
            <article
              className={`papel papel--${formato}`}
              style={{ width: ANCHO[formato], transform: `scale(${escala})`, transformOrigin: 'top left', marginBottom: `calc(${escala - 1} * var(--alto-papel, 0px))` }}
            >
              <div className="papel__franja" />
              {d.anulada && <div className="papel__anulada">ANULADA</div>}

              <header className="papel__cabecera">
                <span className="papel__logo">{iniciales(d.stand)}</span>
                <div className="papel__emisor">
                  <strong>{d.stand.toUpperCase()}</strong>
                  <span>Emprendedor de la feria</span>
                </div>
              </header>

              <section className="papel__caja">
                <div className="papel__doc">
                  <strong>RECIBO DE VENTA N.° {d.numero}</strong>
                  <span><small>FECHA:</small> {fechaTexto}</span>
                </div>
                <div className="papel__datos">
                  <span><small>TASA BCV</small> Bs {num(d.tasa)}</span>
                  {monedasUsadas.map((m) => (
                    <span key={m}><small>TASA {m}</small> {simbolo(m)} {num(porUsd(m, d.tasa))} por $</span>
                  ))}
                  {d.anulada && <span><small>MOTIVO</small> {d.anulada.motivo}</span>}
                </div>
              </section>

              <table className="papel__tabla">
                <thead>
                  <tr>
                    <th>CANT.</th>
                    <th>DESCRIPCIÓN</th>
                    {formato === 'carta' && <th className="num">PRECIO</th>}
                    <th className="num">TOTAL</th>
                  </tr>
                </thead>
                <tbody>
                  {d.lineas.map((l, i) => (
                    <tr key={i}>
                      <td>{l.cantidad}</td>
                      <td>{l.nombre}</td>
                      {formato === 'carta' && <td className="num">{num(l.precioUsd)} $</td>}
                      <td className="num">{num(l.subtotalUsd)} $</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <section className="papel__caja papel__totales">
                <div className="papel__datos">
                  <span><small>TOTAL DE PRODUCTOS</small> {cantidad}</span>
                  {d.descuentoUsd > 0 && (
                    <>
                      <span><small>SUBTOTAL</small> {num(d.totalUsd + d.descuentoUsd)} $</span>
                      <span><small>PREMIO</small> −{num(d.descuentoUsd)} $</span>
                    </>
                  )}
                </div>
                <div className="papel__total">
                  <small>TOTAL</small>
                  <strong>{num(d.totalUsd)} $</strong>
                  <span>{bs(d.totalBs)}</span>
                </div>
              </section>

              <section className="papel__caja papel__pagos">
                <div className="papel__titulo">FORMAS DE PAGO</div>
                {d.pagos.length === 0 && <div className="papel__fila"><span>Sin pago: lo cubrió el premio</span></div>}
                {d.pagos.map((p, i) => (
                  <div key={i} className="papel__fila">
                    <span>{nombreMetodo(config, p.metodo)}{p.referencia && <small> · ref. {p.referencia}</small>}</span>
                    <span>{enMoneda(p.monto, p.moneda)}{p.moneda !== 'USD' && <small> ({usd(p.monto / (porUsd(p.moneda, d.tasa) || 1))})</small>}</span>
                  </div>
                ))}
                {d.vuelto.map((q, i) => (
                  <div key={`v${i}`} className="papel__fila">
                    <span>Vuelto en {NOMBRE_MONEDA[q.moneda] ?? q.moneda}</span>
                    <span>−{enMoneda(q.monto, q.moneda)}</span>
                  </div>
                ))}
              </section>

              {sellos.length > 0 && (
                <div className="papel__sellos">
                  {sellos.map((s) => <span key={s} className="papel__sello">{s}</span>)}
                </div>
              )}

              <footer className="papel__pie">
                {catalogo && (
                  <div className="papel__qr">
                    <QRCodeSVG value={catalogo} size={formato === 'carta' ? 84 : 64} marginSize={0} />
                    <span><small>Mira el catálogo:</small><br />{catalogo.replace(/^https?:\/\//, '')}</span>
                  </div>
                )}
                <div className="papel__gracias">
                  <small>DOCUMENTO NO FISCAL</small>
                  <strong>¡Gracias por su compra!</strong>
                </div>
              </footer>
            </article>
          </div>
        </div>

        <div className="recibo-acciones">
          <a className="boton whatsapp" href={`https://wa.me/?text=${encodeURIComponent(textoWhatsapp)}`} target="_blank" rel="noreferrer">
            Enviar por WhatsApp
          </a>
          <button onClick={imprimir}>Imprimir / PDF</button>
          <button className="primario" onClick={onCerrar}>Listo</button>
        </div>
      </div>
    </div>
  )
}

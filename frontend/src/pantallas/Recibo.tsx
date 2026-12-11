import { bs, usd } from '../formato'
import { mensajesPasaporte, nombreMetodo, textoRecibo, type DatosRecibo } from '../recibo'
import type { Config } from '../tipos'
import { enMoneda } from '../monedas'

const monto = enMoneda

/** Recibo digital en una ventana: compartir por WhatsApp o imprimir como ticket. */
export function Recibo({ datos: d, config, onCerrar }: { datos: DatosRecibo; config: Config | null; onCerrar: () => void }) {
  const fecha = new Date(d.hechaEn).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })

  return (
    <div className="recibo-fondo" role="dialog" aria-modal="true" aria-label={`Recibo ${d.numero}`} onClick={onCerrar}>
      <div className="recibo-ventana" onClick={(e) => e.stopPropagation()}>
        <article className={`recibo ${d.anulada ? 'recibo--anulada' : ''}`}>
          <header>
            <strong>{d.stand}</strong>
            <div>Recibo #{d.numero}</div>
            <div className="pequeno">{fecha}</div>
            {d.pendiente && <div className="pequeno">Hecha sin internet · por subir</div>}
            {d.anulada && <div className="recibo__anulada">ANULADA: {d.anulada.motivo}</div>}
          </header>
          <table>
            <tbody>
              {d.lineas.map((l, i) => (
                <tr key={i}>
                  <td>{l.cantidad} × {l.nombre}<div className="pequeno">{usd(l.precioUsd)} c/u</div></td>
                  <td className="num">{usd(l.subtotalUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {d.descuentoUsd > 0 && (
            <div className="recibo__fila"><span>Premio del pasaporte</span><span>−{usd(d.descuentoUsd)}</span></div>
          )}
          <div className="recibo__total">
            <span>Total</span>
            <span>{usd(d.totalUsd)}<div className="pequeno">{bs(d.totalBs)}</div></span>
          </div>
          <div className="pequeno">Tasa: {bs(d.tasa)} por $</div>
          <div className="recibo__bloque">
            <div>{d.pagos.length ? 'Pagó' : 'Sin pago: lo cubrió el premio'}</div>
            {d.pagos.map((p, i) => (
              <div key={i} className="recibo__fila">
                <span>{nombreMetodo(config, p.metodo)}{p.referencia && <span className="pequeno"> · ref. {p.referencia}</span>}</span>
                <span>{monto(p.monto, p.moneda)}</span>
              </div>
            ))}
            {d.vuelto.length > 0 && (
              <>
                <div>Vuelto</div>
                {d.vuelto.map((q, i) => (
                  <div key={i} className="recibo__fila"><span>{q.moneda === 'USD' ? 'Dólares' : q.moneda === 'BS' ? 'Bolívares' : q.moneda}</span><span>{monto(q.monto, q.moneda)}</span></div>
                ))}
              </>
            )}
          </div>
          {mensajesPasaporte(d).map((m) => (
            <div key={m} className="recibo__pasaporte">{m}</div>
          ))}
          <footer className="pequeno">¡Gracias por tu compra!</footer>
        </article>

        <div className="recibo-acciones">
          <a
            className="boton whatsapp"
            href={`https://wa.me/?text=${encodeURIComponent(textoRecibo(d, config))}`}
            target="_blank"
            rel="noreferrer"
          >
            Compartir por WhatsApp
          </a>
          <button onClick={() => window.print()}>Imprimir</button>
          <button className="primario" onClick={onCerrar}>Listo</button>
        </div>
      </div>
    </div>
  )
}

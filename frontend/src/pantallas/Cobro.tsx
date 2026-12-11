import { useState } from 'react'
import { aUsd, calcularVuelto, deUsd, resumirPagos, TOLERANCIA_USD, validarCobro } from '../cobro'
import { aNumero, bs, r2, usd } from '../formato'
import type { Config, Moneda, Pago, ParteVuelto } from '../tipos'
import { Icono } from '../iconos'
import { enMoneda, simbolo } from '../monedas'

interface Props {
  totalUsd: number
  tasa: number
  config: Config
  onConfirmar: (pagos: Pago[], vuelto: ParteVuelto[]) => Promise<void>
  onCancelar: () => void
  /** Pago que el comprador ya reportó (pedido del QR): se precarga. */
  pagoInicial?: { metodo: string; monto: number; referencia: string } | null
}

interface LineaPago {
  clave: number
  metodo: string
  monto: string
  referencia: string
}
interface ParteEscrita {
  clave: number
  moneda: Moneda
  monto: string
}

let contador = 0

/** Cobro mixto (varios pagos) y vuelto mixto ($ y Bs). */
export function Cobro({ totalUsd, tasa, config, onConfirmar, onCancelar, pagoInicial }: Props) {
  const metodos = config.metodosPago
  const [lineas, setLineas] = useState<LineaPago[]>([
    pagoInicial && metodos.some((m) => m.id === pagoInicial.metodo)
      ? { clave: ++contador, metodo: pagoInicial.metodo, monto: String(pagoInicial.monto).replace('.', ','), referencia: pagoInicial.referencia }
      : { clave: ++contador, metodo: metodos[0]?.id ?? '', monto: '', referencia: '' },
  ])
  const [partes, setPartes] = useState<ParteEscrita[]>([])
  const [monedaUltima, setMonedaUltima] = useState<Moneda>('USD')
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const monedaDe = (metodoId: string): Moneda => metodos.find((m) => m.id === metodoId)?.moneda ?? 'USD'
  const aPago = (l: LineaPago): Pago => {
    const m = metodos.find((x) => x.id === l.metodo)
    return {
      metodo: l.metodo,
      moneda: monedaDe(l.metodo),
      monto: r2(aNumero(l.monto)),
      ...(m?.pideReferencia ? { referencia: l.referencia.trim() } : {}),
    }
  }
  // Si un premio deja el total en 0, las líneas vacías no cuentan: se registra sin pagos.
  const totalCero = totalUsd <= TOLERANCIA_USD
  const pagos = lineas.map(aPago).filter((p) => !totalCero || p.monto > 0)
  const resumen = resumirPagos(pagos, totalUsd, tasa, metodos)
  const escritas: ParteVuelto[] = partes.map((p) => ({ moneda: p.moneda, monto: r2(aNumero(p.monto)) }))
  const vuelto = calcularVuelto(resumen.sobraUsd, escritas, monedaUltima, tasa)
  const problema = vuelto.error ?? validarCobro(pagos, vuelto.vuelto, totalUsd, tasa, metodos)

  // Vuelto sugerido: los dólares enteros en $ y el resto en otra moneda (Bs si está), en un toque.
  const otraMoneda = config.monedas.includes('BS') ? 'BS' : config.monedas.find((m) => m !== 'USD')
  const enteros = Math.floor(resumen.sobraUsd + 1e-9)
  const restoUsd = r2(resumen.sobraUsd - enteros)
  const sugerido =
    partes.length === 0 && otraMoneda && config.monedas.includes('USD') && enteros >= 1 && restoUsd >= 0.01
      ? { usd: enteros, moneda: otraMoneda, monto: deUsd(resumen.sobraUsd - enteros, otraMoneda, tasa) }
      : null
  const equivalente = (monto: number, moneda: Moneda) => (moneda === 'USD' ? null : `≈ ${usd(r2(aUsd(monto, moneda, tasa)))}`)

  const cambiarLinea = (clave: number, cambios: Partial<LineaPago>) =>
    setLineas((ls) => ls.map((l) => (l.clave === clave ? { ...l, ...cambios } : l)))

  /** Pone en esta línea justo lo que falta (sin contar lo que ya tiene). */
  function completar(l: LineaPago) {
    const otros = resumirPagos(
      lineas.filter((x) => x.clave !== l.clave).map(aPago),
      totalUsd,
      tasa,
      metodos,
    )
    const faltaUsd = Math.max(0, totalUsd - otros.pagadoUsd)
    cambiarLinea(l.clave, { monto: String(deUsd(faltaUsd, monedaDe(l.metodo), tasa)) })
  }

  async function confirmar() {
    if (problema) return
    setEnviando(true)
    setError(null)
    try {
      await onConfirmar(pagos, vuelto.vuelto)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <div className="cobro">
      {totalCero && <p className="exito">El premio cubre todo: no hay que cobrar nada.</p>}
      <h3>Pagos</h3>
      {lineas.map((l) => {
        const m = metodos.find((x) => x.id === l.metodo)
        return (
          <div key={l.clave} className="pago">
            <select value={l.metodo} onChange={(e) => cambiarLinea(l.clave, { metodo: e.target.value })}>
              {metodos.map((x) => (
                <option key={x.id} value={x.id}>{x.nombre}</option>
              ))}
            </select>
            <div className="pago__monto">
              <span className="muted">{simbolo(m?.moneda ?? 'USD')}</span>
              <input
                inputMode="decimal"
                placeholder="0,00"
                value={l.monto}
                onChange={(e) => cambiarLinea(l.clave, { monto: e.target.value })}
              />
              <button type="button" onClick={() => completar(l)} title="Poner lo que falta">Resto</button>
              {lineas.length > 1 && (
                <button
                  type="button"
                  className="peligro"
                  aria-label="Quitar pago"
                  onClick={() => setLineas((ls) => ls.filter((x) => x.clave !== l.clave))}
                >
                  <Icono nombre="cerrar" tam={16} />
                </button>
              )}
            </div>
            {m?.pideReferencia && (
              <input
                placeholder="Nº de referencia"
                maxLength={30}
                inputMode="numeric"
                value={l.referencia}
                onChange={(e) => cambiarLinea(l.clave, { referencia: e.target.value })}
              />
            )}
          </div>
        )
      })}
      <button
        type="button"
        onClick={() =>
          setLineas((ls) => [...ls, { clave: ++contador, metodo: metodos[0]?.id ?? '', monto: '', referencia: '' }])
        }
      >
        + Agregar otro pago
      </button>

      <div className="resumen">
        <span>Pagado</span>
        <span>{usd(r2(resumen.pagadoUsd))} · {bs(r2(resumen.pagadoUsd * tasa))}</span>
        {resumen.faltaUsd > 0 && (
          <>
            <strong className="error">Falta</strong>
            <strong className="error">{usd(r2(resumen.faltaUsd))} · {bs(r2(resumen.faltaUsd * tasa))}</strong>
          </>
        )}
        {resumen.sobraUsd > 0 && (
          <>
            <strong>Vuelto</strong>
            <strong>{usd(r2(resumen.sobraUsd))} · {bs(r2(resumen.sobraUsd * tasa))}</strong>
          </>
        )}
      </div>

      {resumen.sobraUsd > 0 && (
        <div className="vuelto">
          <h3>Vuelto</h3>
          {partes.map((p) => (
            <div key={p.clave} className="pago__monto">
              <select
                value={p.moneda}
                onChange={(e) =>
                  setPartes((ps) => ps.map((x) => (x.clave === p.clave ? { ...x, moneda: e.target.value as Moneda } : x)))
                }
              >
                {config.monedas.map((m) => <option key={m}>{m}</option>)}
              </select>
              <input
                inputMode="decimal"
                placeholder="0,00"
                value={p.monto}
                onChange={(e) =>
                  setPartes((ps) => ps.map((x) => (x.clave === p.clave ? { ...x, monto: e.target.value } : x)))
                }
              />
              {equivalente(aNumero(p.monto), p.moneda) && <span className="vuelto__equivale">{equivalente(aNumero(p.monto), p.moneda)}</span>}
              <button
                type="button"
                className="peligro"
                aria-label="Quitar parte"
                onClick={() => setPartes((ps) => ps.filter((x) => x.clave !== p.clave))}
              >
                ✕
              </button>
            </div>
          ))}
          <div className="pago__monto">
            <select value={monedaUltima} onChange={(e) => setMonedaUltima(e.target.value as Moneda)}>
              {config.monedas.map((m) => <option key={m}>{m}</option>)}
            </select>
            <output className="vuelto__auto" title="Se calcula solo">
              {enMoneda(vuelto.ultima, monedaUltima)}
            </output>
            {equivalente(vuelto.ultima, monedaUltima) && <span className="vuelto__equivale">{equivalente(vuelto.ultima, monedaUltima)}</span>}
          </div>
          {sugerido && (
            <button
              type="button"
              className="vuelto__sugerido"
              onClick={() => {
                setPartes([{ clave: ++contador, moneda: 'USD', monto: String(sugerido.usd) }])
                setMonedaUltima(sugerido.moneda)
              }}
            >
              Vuelto sugerido: <strong>{enMoneda(sugerido.usd, 'USD')} + {enMoneda(sugerido.monto, sugerido.moneda)}</strong>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              // La parte nueva se escribe en la moneda actual; la última pasa a la otra.
              setPartes((ps) => [...ps, { clave: ++contador, moneda: monedaUltima, monto: '' }])
              setMonedaUltima(config.monedas.find((m) => m !== monedaUltima) ?? monedaUltima)
            }}
          >
            + Dar vuelto en otra moneda
          </button>
          {vuelto.vuelto.length > 0 && !vuelto.error && (
            <p className="muted pequeno">
              Entregar: {vuelto.vuelto.map((p) => enMoneda(p.monto, p.moneda)).join(' + ')}
              {' '}(= {usd(r2(vuelto.vuelto.reduce((s, p) => s + aUsd(p.monto, p.moneda, tasa), 0)))})
            </p>
          )}
        </div>
      )}

      {problema && pagos.some((p) => p.monto > 0) && <p className="error">{problema}</p>}
      {error && <p className="error">{error}</p>}
      <div className="fila">
        <button onClick={onCancelar} disabled={enviando}>Cancelar</button>
        <button className="primario" onClick={confirmar} disabled={enviando || !!problema}>
          {enviando ? 'Registrando…' : 'Confirmar venta'}
        </button>
      </div>
    </div>
  )
}

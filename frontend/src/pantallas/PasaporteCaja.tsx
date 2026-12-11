import { useState } from 'react'
import { ApiError, getPasaporte, getPremio, mensajeDeError } from '../api'
import { mensajeErrorVenta } from '../cobro'
import { usd } from '../formato'
import { codigoLimpio } from '../descuentoPremio'
import type { Pasaporte, PremioConsultado } from '../tipos'
import { Icono } from '../iconos'

/** Pasaporte elegido para la venta. Sin internet va solo el código: el sello se pone al subir. */
export interface TarjetaVenta {
  codigo: string
  pasaporte: Pasaporte | null
}

interface Props {
  enLinea: boolean
  tarjeta: TarjetaVenta | null
  premio: PremioConsultado | null
  descuentoUsd: number
  errorDescuento: string | null
  onTarjeta: (t: TarjetaVenta | null) => void
  onPremio: (p: PremioConsultado | null) => void
  /** En la pantalla de cobro: siempre desplegado, para que no se olvide el sello. */
  fijo?: boolean
}

const textoError = (e: unknown) => (e instanceof ApiError ? mensajeErrorVenta(e.codigo, e.message) : mensajeDeError(e))

/** En el carrito: poner el sello del pasaporte de la feria y canjear un premio. */
export function PasaporteCaja({ enLinea, tarjeta, premio, descuentoUsd, errorDescuento, onTarjeta, onPremio, fijo }: Props) {
  const [abierto, setAbierto] = useState(false)
  const [codigo, setCodigo] = useState('')
  const [codigoPremio, setCodigoPremio] = useState('')
  const [buscando, setBuscando] = useState<'tarjeta' | 'premio' | null>(null)
  const [error, setError] = useState<string | null>(null)

  async function buscarTarjeta() {
    const c = codigoLimpio(codigo)
    if (!c) return
    setError(null)
    if (!enLinea) {
      // Sin internet no se puede comprobar: la venta va a la cola con el código.
      onTarjeta({ codigo: c, pasaporte: null })
      setCodigo('')
      return
    }
    setBuscando('tarjeta')
    try {
      onTarjeta({ codigo: c, pasaporte: await getPasaporte(c) })
      setCodigo('')
    } catch (e) {
      setError(textoError(e))
    } finally {
      setBuscando(null)
    }
  }

  async function buscarPremio() {
    const c = codigoLimpio(codigoPremio)
    if (!c) return
    setError(null)
    setBuscando('premio')
    try {
      onPremio(await getPremio(c))
      setCodigoPremio('')
    } catch (e) {
      setError(textoError(e))
    } finally {
      setBuscando(null)
    }
  }

  if (!fijo && !abierto && !tarjeta && !premio)
    return (
      <button className="pasaporte-abrir" onClick={() => setAbierto(true)}>
        <Icono nombre="pasaporte" tam={16} /> Pasaporte de la feria
      </button>
    )

  const p = tarjeta?.pasaporte
  return (
    <div className={`pasaporte-caja ${fijo ? 'pasaporte-caja--fijo' : ''}`}>
      <div className="pasaporte-caja__titulo">
        <strong>
          <Icono nombre="pasaporte" tam={16} /> Pasaporte de la feria{fijo && !tarjeta && <span className="muted pequeno"> · opcional</span>}
        </strong>
        {!fijo && !tarjeta && !premio && (
          <button aria-label="Cerrar pasaporte" onClick={() => setAbierto(false)}><Icono nombre="cerrar" tam={16} /></button>
        )}
      </div>

      {fijo && !tarjeta && <p className="pequeno muted">Pídele al cliente su código PF-… para ponerle el sello de este stand.</p>}
      {tarjeta ? (
        <div className="pasaporte-caja__elegido">
          <span>
            <strong>{tarjeta.codigo}</strong>
            {p ? (
              <>
                {' · '}{p.cliente.nombre}
                <br />
                <span className="pequeno muted">
                  {p.terminado ? 'Pasaporte completo' : `${p.nivel.nombre} ${p.sellos}/${p.nivel.sellos}`}
                  {p.standsSellados.length > 0 && ` · sellos: ${p.standsSellados.map((s) => s.nombre).join(', ')}`}
                </span>
              </>
            ) : (
              <>
                <br />
                <span className="pequeno aviso">Sin internet: el sello se pone al subir la venta.</span>
              </>
            )}
          </span>
          <button aria-label="Quitar pasaporte" onClick={() => onTarjeta(null)}><Icono nombre="cerrar" tam={16} /></button>
        </div>
      ) : (
        <form
          className="pasaporte-caja__fila"
          onSubmit={(e) => {
            e.preventDefault()
            buscarTarjeta()
          }}
        >
          <input
            placeholder="Código PF-XXXX"
            maxLength={20}
            autoCapitalize="characters"
            value={codigo}
            onChange={(e) => setCodigo(e.target.value)}
          />
          <button type="submit" disabled={!codigo.trim() || buscando !== null}>
            {buscando === 'tarjeta' ? '…' : 'Sellar'}
          </button>
        </form>
      )}

      {premio ? (
        <div className="pasaporte-caja__elegido pasaporte-caja__premio">
          <span>
            Premio: <strong>{premio.titulo}</strong> · {premio.cliente.nombre}
            <br />
            <span className={`pequeno ${errorDescuento ? 'error' : 'muted'}`}>
              {errorDescuento ??
                (premio.tipo === 'personalizada' ? 'Se entrega aparte: no rebaja el total.' : `Descuento: −${usd(descuentoUsd)}`)}
            </span>
          </span>
          <button aria-label="Quitar premio" onClick={() => onPremio(null)}><Icono nombre="cerrar" tam={16} /></button>
        </div>
      ) : enLinea ? (
        <form
          className="pasaporte-caja__fila"
          onSubmit={(e) => {
            e.preventDefault()
            buscarPremio()
          }}
        >
          <input
            placeholder="Código del premio"
            maxLength={20}
            autoCapitalize="characters"
            value={codigoPremio}
            onChange={(e) => setCodigoPremio(e.target.value)}
          />
          <button type="submit" disabled={!codigoPremio.trim() || buscando !== null}>
            {buscando === 'premio' ? '…' : 'Canjear'}
          </button>
        </form>
      ) : (
        <p className="pequeno muted">Canjear un premio necesita internet.</p>
      )}

      {error && <p className="error pequeno">{error}</p>}
    </div>
  )
}

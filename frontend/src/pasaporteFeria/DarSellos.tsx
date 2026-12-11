// Panel del organizador: pone sellos a mano a un pasaporte (p. ej. "Visitó la
// tarima"). Si con eso llena el nivel o llega a un premio del camino, el backend
// genera el código del premio y aquí se muestra en grande.
import { useEffect, useState, type FormEvent } from 'react'
import { buscarPasaporte, darSellos, type Pasaporte, type PremioGanado } from './api'

export function DarSellos({ codigoInicial, alCambiar }: { codigoInicial: string; alCambiar: () => void }) {
  const [codigo, setCodigo] = useState(codigoInicial)
  const [cantidad, setCantidad] = useState(1)
  const [motivo, setMotivo] = useState('Sello del organizador')
  const [pasaporte, setPasaporte] = useState<Pasaporte | null>(null)
  const [nuevos, setNuevos] = useState<PremioGanado[]>([])
  const [error, setError] = useState<string | null>(null)
  const [ocupado, setOcupado] = useState(false)

  // El panel cambia la `key` al elegir otro miembro: aquí solo se carga su pasaporte.
  useEffect(() => {
    if (codigoInicial) buscarPasaporte(codigoInicial).then(setPasaporte).catch(() => setPasaporte(null))
  }, [codigoInicial])

  async function buscar() {
    if (!codigo.trim()) return
    setError(null)
    setNuevos([])
    try {
      setPasaporte(await buscarPasaporte(codigo))
    } catch (e) {
      setPasaporte(null)
      setError(e instanceof Error ? e.message : 'No se encontró ese pasaporte.')
    }
  }

  async function sellar(e: FormEvent) {
    e.preventDefault()
    if (!codigo.trim()) {
      setError('Escribe el código del pasaporte (PF-…).')
      return
    }
    setOcupado(true)
    setError(null)
    try {
      const r = await darSellos(codigo, cantidad, motivo.trim() || 'Sello del organizador')
      setPasaporte(r)
      setNuevos(r.premios.filter((p) => r.premiosGanados.includes(p.codigo)))
      alCambiar()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo poner el sello.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <fieldset>
      <legend>Dar sellos y generar premios</legend>
      <p className="mc__ayuda">Al llenar un nivel (o llegar a un premio del camino) se genera el código del premio.</p>
      <form className="mc__rejilla" onSubmit={sellar}>
        <label>Código del pasaporte
          <input value={codigo} placeholder="PF-XXXX" onChange={(e) => setCodigo(e.target.value)} onBlur={buscar} />
        </label>
        <label>Sellos<input type="number" min={1} max={10} value={cantidad}
          onChange={(e) => setCantidad(Math.min(10, Math.max(1, Number(e.target.value) || 1)))} /></label>
        <label>Motivo<input value={motivo} maxLength={80} onChange={(e) => setMotivo(e.target.value)} /></label>
        <button type="submit" className="qr__boton" style={{ alignSelf: 'end' }} disabled={ocupado}>
          {ocupado ? 'Poniendo…' : `Dar ${cantidad} sello${cantidad > 1 ? 's' : ''}`}
        </button>
      </form>
      {error && <p className="mc__error">{error}</p>}

      {pasaporte && (
        <p className="mc__ayuda">
          <strong>{pasaporte.cliente.nombre}</strong> · {pasaporte.codigo} ·{' '}
          {pasaporte.terminado
            ? 'pasaporte completo'
            : `${pasaporte.nivel.nombre}: ${pasaporte.sellos} de ${pasaporte.nivel.sellos} sellos`}
          {' · '}{pasaporte.premios.filter((p) => !p.canjeadoEn).length} premio(s) sin usar
        </p>
      )}

      {nuevos.map((p) => (
        <div key={p.codigo} className="pp-generado">
          <div>
            <div className="mc__ayuda">Premio generado · {p.nivel}</div>
            <div className="pp-generado__codigo">{p.codigo}</div>
            <strong>{p.titulo}</strong>
            <div className="mc__ayuda">{p.descripcion}</div>
          </div>
        </div>
      ))}
      {pasaporte && nuevos.length === 0 && pasaporte.premios.some((p) => !p.canjeadoEn) && (
        <p className="mc__ayuda">
          Premios sin usar: {pasaporte.premios.filter((p) => !p.canjeadoEn).map((p) => `${p.codigo} (${p.titulo})`).join(' · ')}
        </p>
      )}
    </fieldset>
  )
}

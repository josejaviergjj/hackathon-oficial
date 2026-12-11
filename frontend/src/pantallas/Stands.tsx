import { useEffect, useState, type FormEvent } from 'react'
import { crearStand, getStands, mensajeDeError } from '../api'
import { useRed } from '../red'
import type { Stand } from '../tipos'
import { TarjetaDemo } from './Respaldo'

/** Organizador: ver y crear stands (cada stand trae su usuario emprendedor). */
export function Stands({ onVerReporte }: { onVerReporte: (standId: string) => void }) {
  const { enLinea } = useRed()
  const [stands, setStands] = useState<Stand[]>([])
  const [nombre, setNombre] = useState('')
  const [usuario, setUsuario] = useState('')
  const [mensaje, setMensaje] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null)

  const cargar = () =>
    getStands()
      .then(setStands)
      .catch((e) => setMensaje({ tipo: 'error', texto: mensajeDeError(e) }))

  useEffect(() => {
    if (enLinea) cargar()
  }, [enLinea])

  async function crear(e: FormEvent) {
    e.preventDefault()
    setMensaje(null)
    try {
      const s = await crearStand(nombre.trim(), usuario.trim().toLowerCase())
      setMensaje({ tipo: 'exito', texto: `Stand «${s.nombre}» creado. Entra con usuario «${usuario.trim().toLowerCase()}» y clave 1234.` })
      setNombre('')
      setUsuario('')
      cargar()
    } catch (err) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(err) })
    }
  }

  return (
    <div className="pantalla">
      {!enLinea && <p className="aviso">Sin conexión.</p>}

      <TarjetaDemo />

      <form className="tarjeta" onSubmit={crear}>
        <h3>Nuevo stand</h3>
        <div className="form-producto">
          <label>Nombre del stand<input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Tequeños Ana" required /></label>
          <label>Usuario del emprendedor<input value={usuario} onChange={(e) => setUsuario(e.target.value)} placeholder="ana" pattern="[A-Za-z0-9_.\-]+" required /></label>
        </div>
        <button className="primario" disabled={!enLinea}>Crear stand</button>
        <p className="muted pequeno">La clave inicial del emprendedor es 1234.</p>
      </form>
      {mensaje && <p className={mensaje.tipo}>{mensaje.texto}</p>}

      <div className="lista-stands">
        {stands.map((s) => (
          <div key={s.id} className="tarjeta stand">
            <div>
              <strong>{s.nombre}</strong>
              <div className="muted pequeno">{s.emprendedor} · {s.id}</div>
            </div>
            <button onClick={() => onVerReporte(s.id)}>Reporte del día</button>
          </div>
        ))}
      </div>
    </div>
  )
}

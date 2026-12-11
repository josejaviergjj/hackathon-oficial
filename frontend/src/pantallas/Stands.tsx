import { useEffect, useState, type FormEvent } from 'react'
import { borrarStand, crearStand, getStands, getStandsArchivados, mensajeDeError, restaurarStand } from '../api'
import { useRed } from '../red'
import type { Stand } from '../tipos'
import { TarjetaDemo } from './Respaldo'
import { urlCatalogo } from '../catalogo/api'

/** Organizador: ver y crear stands (cada stand trae su usuario emprendedor). */
export function Stands({ onVerReporte, onEntrarComo }: { onVerReporte: (standId: string) => void; onEntrarComo?: (standId: string) => void }) {
  const { enLinea } = useRed()
  const [stands, setStands] = useState<Stand[]>([])
  const [nombre, setNombre] = useState('')
  const [usuario, setUsuario] = useState('')
  const [mensaje, setMensaje] = useState<{ tipo: 'exito' | 'error'; texto: string } | null>(null)
  const [archivados, setArchivados] = useState<{ standId: string; nombre: string; ventas: number; en: string }[]>([])

  const cargar = () => {
    getStandsArchivados()
      .then(setArchivados)
      .catch(() => setArchivados([]))
    return getStands()
      .then(setStands)
      .catch((e) => setMensaje({ tipo: 'error', texto: mensajeDeError(e) }))
  }

  async function borrar(s: Stand) {
    if (!confirm(`¿Borrar el stand «${s.nombre}»? Si ya vendió, se archiva: sale de la feria y del login, pero sus ventas siguen en el reporte y se puede recuperar.`)) return
    setMensaje(null)
    try {
      const r = await borrarStand(s.id)
      setMensaje({
        tipo: 'exito',
        texto: r.modo === 'archivado'
          ? `«${s.nombre}» se archivó: sus ${r.ventas} ventas siguen en el reporte. Puedes recuperarlo abajo.`
          : `«${s.nombre}» se borró (no tenía ventas).`,
      })
      cargar()
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) })
    }
  }

  async function recuperar(id: string, nombre: string) {
    setMensaje(null)
    try {
      await restaurarStand(id)
      setMensaje({ tipo: 'exito', texto: `«${nombre}» volvió a la feria.` })
      cargar()
    } catch (e) {
      setMensaje({ tipo: 'error', texto: mensajeDeError(e) })
    }
  }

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
            <div className="acciones">
              <button onClick={() => onVerReporte(s.id)}>Reporte del día</button>
              {onEntrarComo && (
                <button className="boton-entrar-como" disabled={!enLinea} title={`Entrar a la caja de ${s.nombre} como si fueras su dueño`} onClick={() => onEntrarComo(s.id)}>
                  Entrar como {s.nombre} <span aria-hidden="true">→</span>
                </button>
              )}
              <a className="boton boton-catalogo" href={urlCatalogo(s.id)} target="_blank" rel="noreferrer">Catálogo ↗</a>
              <button className="peligro" disabled={!enLinea} onClick={() => borrar(s)}>Borrar</button>
            </div>
          </div>
        ))}
      </div>

      {archivados.length > 0 && (
        <section className="tarjeta archivados">
          <h3>Archivados</h3>
          <p className="muted pequeno">Stands borrados que ya habían vendido: sus ventas siguen contando en el reporte general.</p>
          {archivados.map((a) => (
            <div key={a.standId} className="archivados__fila">
              <div>
                <strong>{a.nombre}</strong>
                <div className="muted pequeno">
                  {a.ventas} venta{a.ventas === 1 ? '' : 's'} · archivado {new Date(a.en).toLocaleString('es-VE', { dateStyle: 'short', timeStyle: 'short' })}
                </div>
              </div>
              <button disabled={!enLinea} onClick={() => recuperar(a.standId, a.nombre)}>Recuperar</button>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}

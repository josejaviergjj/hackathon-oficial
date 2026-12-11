import { useState, type FormEvent } from 'react'
import { login, mensajeDeError, setDatosFalsos, SinConexionError, usandoDatosFalsos } from '../api'
import type { Sesion } from '../tipos'

export function Login({ onEntrar }: { onEntrar: (s: Sesion) => void }) {
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [cargando, setCargando] = useState(false)
  const [falsos, setFalsos] = useState(usandoDatosFalsos())

  async function entrar(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setCargando(true)
    try {
      onEntrar(await login(usuario.trim().toLowerCase(), clave))
    } catch (err) {
      setError(
        err instanceof SinConexionError
          ? 'Sin conexión. Para entrar la primera vez hace falta internet; después la sesión queda guardada.'
          : mensajeDeError(err),
      )
    } finally {
      setCargando(false)
    }
  }

  return (
    <main className="login">
      <div className="login__marca">🧾</div>
      <h1>Caja de feria</h1>
      <p className="muted">Vende en $ y Bs, con o sin internet.</p>

      <form onSubmit={entrar} className="tarjeta login__form">
        <label>
          Usuario
          <input value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="username" autoFocus required />
        </label>
        <label>
          Clave
          <input type="password" value={clave} onChange={(e) => setClave(e.target.value)} autoComplete="current-password" required />
        </label>
        {error && <p className="error">{error}</p>}
        <button className="primario" disabled={cargando}>
          {cargando ? 'Entrando…' : 'Entrar'}
        </button>
      </form>

      <p className="muted pequeno">Prueba: admin, arepas o cafe · clave 1234</p>
      <label className="interruptor pequeno">
        <input
          type="checkbox"
          checked={falsos}
          onChange={(e) => {
            setDatosFalsos(e.target.checked)
            setFalsos(e.target.checked)
          }}
        />
        Datos falsos (sin backend)
      </label>
    </main>
  )
}

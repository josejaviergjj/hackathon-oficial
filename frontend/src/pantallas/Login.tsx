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
      <section className="login__portada">
        <div className="marca">
          <img src="/icono.svg" alt="" />
          <div>
            <strong>Caja de feria</strong>
            <span>Para ferias de emprendedores</span>
          </div>
        </div>
        <div>
          <h1>
            Vende en <span>$ y Bs</span>,<br />
            con o sin internet.
          </h1>
          <p>Cada stand cobra desde el navegador y el organizador ve toda la feria en vivo.</p>
        </div>
        {/* Muestra animada de lo que hace la caja (decorativa) */}
        <div className="login__muestra" aria-hidden="true">
          <div className="muestra-venta">
            <div className="muestra-venta__cabeza">
              <span className="muestra-venta__logo">SB</span>
              <div>
                <strong>Sugar Bloom</strong>
                <span>Venta #0142 · 10:24</span>
              </div>
              <span className="muestra-venta__sello">Cobrada</span>
            </div>
            <div className="muestra-venta__linea"><span>2 × Galletas decoradas (6)</span><span>$ 12,00</span></div>
            <div className="muestra-venta__linea"><span>1 × Marquesa (porción)</span><span>$ 4,00</span></div>
            <div className="muestra-venta__total"><span>Total</span><strong>$ 16,00</strong></div>
            <div className="muestra-venta__pagos">
              <span>$ 10 divisas</span>
              <span>Bs 315 pago móvil</span>
            </div>
          </div>
          <div className="muestra-chip muestra-chip--offline">
            <span className="muestra-chip__punto" />
            Sin internet · 3 ventas en cola
          </div>
          <div className="muestra-chip muestra-chip--ok">
            <span className="muestra-chip__punto" />
            Sincronizado sin duplicar
          </div>
        </div>
        <ul className="login__puntos">
          <li>Pago mixto y vuelto en $ y Bs con la tasa del día</li>
          <li>Sigue vendiendo sin conexión y sincroniza sin duplicar</li>
          <li>Catálogo por QR, pedidos y pasaporte de la feria</li>
        </ul>
      </section>

      <section className="login__lado">
        <div className="login__caja">
          <div>
            <h2>Inicia sesión</h2>
            <p className="muted">Entra con el usuario de tu stand o de la organización.</p>
          </div>
          <form onSubmit={entrar} className="login__form">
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
          <div className="login__ayuda">
            <span className="muted pequeno">Prueba: admin, gurumis, sugarbloom, amazonas o pescalo · clave 1234</span>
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
          </div>
        </div>
      </section>
    </main>
  )
}

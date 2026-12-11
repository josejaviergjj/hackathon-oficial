import { useCallback, useEffect, useState } from 'react'
import { API_URL, getHealth } from './api'
import './App.css'

type Status =
  | { kind: 'checking' }
  | { kind: 'ok' }
  | { kind: 'error'; message: string }

const POLL_MS = 5000

function App() {
  const [status, setStatus] = useState<Status>({ kind: 'checking' })
  const [checkedAt, setCheckedAt] = useState<Date | null>(null)

  const check = useCallback(async (signal?: AbortSignal) => {
    try {
      const health = await getHealth(signal)
      setStatus(
        health.ok
          ? { kind: 'ok' }
          : { kind: 'error', message: 'El backend respondió ok: false' },
      )
    } catch (err) {
      if (signal?.aborted) return
      const message =
        err instanceof TypeError
          ? 'No se pudo conectar (¿está corriendo el backend?)'
          : err instanceof Error
            ? err.message
            : 'Error desconocido'
      setStatus({ kind: 'error', message })
    }
    setCheckedAt(new Date())
  }, [])

  // Comprueba al cargar y luego cada POLL_MS.
  useEffect(() => {
    const controller = new AbortController()
    check(controller.signal)
    const id = setInterval(() => check(controller.signal), POLL_MS)
    return () => {
      controller.abort()
      clearInterval(id)
    }
  }, [check])

  const label =
    status.kind === 'ok'
      ? 'Backend conectado'
      : status.kind === 'error'
        ? 'Backend desconectado'
        : 'Comprobando…'

  return (
    <main className="health">
      <h1>Estado del backend</h1>

      <div className={`status status--${status.kind}`} role="status">
        <span className="dot" aria-hidden="true" />
        <span>{label}</span>
      </div>

      {status.kind === 'error' && <p className="detail">{status.message}</p>}

      <p className="meta">
        <code>GET {API_URL}/health</code>
        {checkedAt && <> · última comprobación {checkedAt.toLocaleTimeString()}</>}
      </p>

      <button type="button" onClick={() => check()}>
        Comprobar ahora
      </button>
    </main>
  )
}

export default App

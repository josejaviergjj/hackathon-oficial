import { useCallback, useEffect, useState } from 'react'
import { ApiError, getConfig, getTasa, getYo, setToken } from './api'
import { borrar, CLAVES, guardar, leer } from './almacenLocal'
import { bs } from './formato'
import { Caja } from './pantallas/Caja'
import { Login } from './pantallas/Login'
import type { Config, Rol, Sesion, Tasa } from './tipos'
import './App.css'

type Vista = 'caja' | 'inventario' | 'reporte' | 'tasa' | 'stands' | 'general'

const MENU: Record<Rol, { id: Vista; texto: string }[]> = {
  emprendedor: [
    { id: 'caja', texto: '🧾 Caja' },
    { id: 'inventario', texto: '📦 Inventario' },
    { id: 'reporte', texto: '📊 Reporte del día' },
  ],
  organizador: [
    { id: 'tasa', texto: '💱 Tasa' },
    { id: 'stands', texto: '🏪 Stands' },
    { id: 'general', texto: '📊 Reporte general' },
  ],
}

function App() {
  const [sesion, setSesion] = useState<Sesion | null>(() => leer(CLAVES.sesion, null))
  const [config, setConfig] = useState<Config | null>(() => leer(CLAVES.config, null))
  const [tasa, setTasa] = useState<Tasa | null>(() => leer(CLAVES.tasa, null))
  const [vista, setVista] = useState<Vista | null>(null)

  const salir = useCallback(() => {
    borrar(CLAVES.sesion)
    setToken(null)
    setSesion(null)
    setVista(null)
  }, [])

  // Al entrar (o al abrir con sesión guardada): refrescar config y tasa.
  // Si no hay internet seguimos con lo guardado: la sesión NO se cierra.
  const refrescar = useCallback(async () => {
    try {
      const [c, t] = await Promise.all([getConfig(), getTasa()])
      guardar(CLAVES.config, c)
      guardar(CLAVES.tasa, t)
      setConfig(c)
      setTasa(t)
      await getYo()
    } catch (e) {
      if (e instanceof ApiError && e.estado === 401) salir()
    }
  }, [salir])

  useEffect(() => {
    if (sesion) refrescar()
  }, [sesion, refrescar])

  function entrar(s: Sesion) {
    guardar(CLAVES.sesion, s)
    setToken(s.token)
    setSesion(s)
  }

  if (!sesion) return <Login onEntrar={entrar} />

  const { usuario } = sesion
  const menu = MENU[usuario.rol]
  const actual = vista ?? menu[0].id

  return (
    <div className="app">
      <header className="barra">
        <div className="barra__quien">
          <strong>{usuario.nombre}</strong>
          <span className="muted pequeno">
            {usuario.rol === 'organizador' ? 'Organizador' : `Stand ${usuario.standId}`}
          </span>
        </div>
        <div className="barra__tasa" title="Tasa del día">
          {tasa ? <>1 $ = {bs(tasa.bsPorUsd)}</> : 'Sin tasa'}
        </div>
        <button onClick={salir}>Salir</button>
      </header>

      <nav className="menu">
        {menu.map((m) => (
          <button key={m.id} className={m.id === actual ? 'activo' : ''} onClick={() => setVista(m.id)}>
            {m.texto}
          </button>
        ))}
      </nav>

      <main className="contenido">
        {!config && <p className="muted">Cargando configuración…</p>}
        {actual === 'caja' && usuario.standId ? (
          <Caja standId={usuario.standId} tasa={tasa} config={config} />
        ) : (
          <p className="muted">Pantalla «{menu.find((m) => m.id === actual)?.texto}» en construcción.</p>
        )}
      </main>
    </div>
  )
}

export default App

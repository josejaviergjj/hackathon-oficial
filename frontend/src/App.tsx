import { useCallback, useEffect, useState } from 'react'
import { ApiError, getConfig, getStand, getTasa, getYo, setToken } from './api'
import { borrar, CLAVES, guardar, leer } from './almacenLocal'
import { bs } from './formato'
import { MiCatalogo } from './catalogo'
import { useLatido } from './latido'
import { PanelPasaporte } from './pasaporteFeria'
import { PanelSincronizacion } from './pantallas/Sincronizacion'
import { Caja } from './pantallas/Caja'
import { AvisoRechazadas, IndicadorConexion } from './pantallas/Conexion'
import { useCola } from './cola'
import { useRed } from './red'
import { Inventario } from './pantallas/Inventario'
import { Login } from './pantallas/Login'
import { ReporteDelStand, ReporteGeneralVista } from './pantallas/Reportes'
import { Stands } from './pantallas/Stands'
import { TasaVista } from './pantallas/TasaVista'
import { Ventas } from './pantallas/Ventas'
import { Turno } from './pantallas/Turno'
import type { Config, Rol, Sesion, Tasa } from './tipos'
import './App.css'

type Vista = 'caja' | 'ventas' | 'turno' | 'inventario' | 'catalogo' | 'reporte' | 'tasa' | 'sync' | 'pasaporte' | 'stands' | 'general'

const MENU: Record<Rol, { id: Vista; texto: string }[]> = {
  emprendedor: [
    { id: 'caja', texto: '🧾 Caja' },
    { id: 'ventas', texto: '📋 Ventas de hoy' },
    { id: 'turno', texto: '💵 Abrir/cerrar caja' },
    { id: 'inventario', texto: '📦 Inventario' },
    { id: 'catalogo', texto: '🎨 Mi catálogo' },
    { id: 'reporte', texto: '📊 Reporte del día' },
  ],
  organizador: [
    { id: 'tasa', texto: '💱 Tasa' },
    { id: 'sync', texto: '📡 Sincronización' },
    { id: 'pasaporte', texto: '🎟️ Pasaporte' },
    { id: 'stands', texto: '🏪 Stands' },
    { id: 'general', texto: '📊 Reporte general' },
  ],
}

function App() {
  const [sesion, setSesion] = useState<Sesion | null>(() => leer(CLAVES.sesion, null))
  const [config, setConfig] = useState<Config | null>(() => leer(CLAVES.config, null))
  const [tasa, setTasa] = useState<Tasa | null>(() => leer(CLAVES.tasa, null))
  const [vista, setVista] = useState<Vista | null>(null)
  const [standNombre, setStandNombre] = useState<string>(() => {
    const id = leer<Sesion | null>(CLAVES.sesion, null)?.usuario.standId
    return (id && leer<{ nombre: string } | null>(CLAVES.stand(id), null)?.nombre) || 'Caja de feria'
  })
  /** Organizador: stand cuyo reporte está mirando. */
  const [standVisto, setStandVisto] = useState<string | null>(null)
  const { enLinea } = useRed()
  const { cola } = useCola()

  const salir = useCallback(() => {
    borrar(CLAVES.sesion)
    setToken(null)
    setSesion(null)
    setVista(null)
    setStandVisto(null)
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
      const standId = leer<Sesion | null>(CLAVES.sesion, null)?.usuario.standId
      if (standId) {
        const s = await getStand(standId)
        guardar(CLAVES.stand(standId), s)
        setStandNombre(s.nombre)
      }
    } catch (e) {
      if (e instanceof ApiError && e.estado === 401) salir()
    }
  }, [salir])

  // Al entrar, al volver la conexión y cada minuto (la tasa automática puede cambiar).
  useEffect(() => {
    if (!sesion || !enLinea) return
    refrescar()
    const id = setInterval(refrescar, 60_000)
    return () => clearInterval(id)
  }, [sesion, enLinea, refrescar])

  // Latido de esta caja para el panel de sincronización del organizador.
  useLatido(sesion?.usuario.rol === 'emprendedor' ? sesion.usuario.standId : null, `Caja de ${sesion?.usuario.nombre ?? ''}`)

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
            {usuario.rol === 'organizador' ? 'Organizador' : standNombre}
          </span>
        </div>
        <div className="barra__tasa" title="Tasa del día">
          {tasa ? <>1 $ = {bs(tasa.bsPorUsd)}</> : 'Sin tasa'}
        </div>
        <IndicadorConexion />
        <button
          onClick={() => {
            if (cola.length === 0 || confirm(`Hay ${cola.length} ventas sin subir. Se subirán cuando vuelvas a entrar. ¿Salir igual?`)) salir()
          }}
        >
          Salir
        </button>
      </header>

      <nav className="menu">
        {menu.map((m) => (
          <button
            key={m.id}
            className={m.id === actual && !standVisto ? 'activo' : ''}
            onClick={() => {
              setVista(m.id)
              setStandVisto(null)
            }}
          >
            {m.texto}
          </button>
        ))}
      </nav>

      <main className="contenido">
        {usuario.standId && <AvisoRechazadas standId={usuario.standId} />}
        {!config && <p className="muted">Cargando configuración…</p>}
        {standVisto ? (
          <>
            <button onClick={() => setStandVisto(null)}>← Volver</button>
            <ReporteDelStand standId={standVisto} config={config} />
          </>
        ) : (
          <>
            {actual === 'caja' && usuario.standId && <Caja standId={usuario.standId} standNombre={standNombre} tasa={tasa} config={config} />}
            {actual === 'ventas' && usuario.standId && <Ventas standId={usuario.standId} standNombre={standNombre} config={config} />}
            {actual === 'turno' && usuario.standId && <Turno standId={usuario.standId} />}
            {actual === 'inventario' && usuario.standId && <Inventario standId={usuario.standId} tasa={tasa} />}
            {actual === 'catalogo' && usuario.standId && <MiCatalogo standId={usuario.standId} />}
            {actual === 'reporte' && usuario.standId && <ReporteDelStand standId={usuario.standId} config={config} />}
            {actual === 'tasa' && (
              <TasaVista
                tasa={tasa}
                onCambio={(t) => {
                  guardar(CLAVES.tasa, t)
                  setTasa(t)
                }}
              />
            )}
            {actual === 'sync' && <PanelSincronizacion />}
            {actual === 'pasaporte' && <PanelPasaporte />}
            {actual === 'stands' && <Stands onVerReporte={setStandVisto} />}
            {actual === 'general' && <ReporteGeneralVista config={config} onVerStand={setStandVisto} />}
          </>
        )}
      </main>
    </div>
  )
}

export default App

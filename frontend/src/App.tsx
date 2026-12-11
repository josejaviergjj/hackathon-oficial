import { useCallback, useEffect, useState } from 'react'
import { ApiError, getConfig, getStand, getTasa, getYo, setToken, entrarComoStand } from './api'
import { borrar, CLAVES, guardar, leer } from './almacenLocal'
import { bs } from './formato'
import { MiCatalogo } from './catalogo'
import { Icono, type NombreIcono } from './iconos'
import { useLatido } from './latido'
import { PanelPasaporte } from './pasaporteFeria'
import { PanelSincronizacion } from './pantallas/Sincronizacion'
import { AvisoReinicio } from './pantallas/Respaldo'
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
import { setMonedas } from './monedas'
import { Cuentas, CuentasFeria } from './pantallas/Cuentas'
import { Monedas } from './pantallas/Monedas'
import { useCadaRato } from './vivo'
import FeriaPublica from './feria/FeriaPublica'

type Vista = 'feria' | 'caja' | 'ventas' | 'turno' | 'inventario' | 'catalogo' | 'reporte' | 'tasa' | 'sync' | 'pasaporte' | 'stands' | 'general' | 'cuentas' | 'monedas'

interface ItemMenu {
  id: Vista
  texto: string
  icono: NombreIcono
  /** Lo que se ve bajo el título de la pantalla. */
  ayuda: string
}

const MENU: Record<Rol, { grupo: string; items: ItemMenu[] }[]> = {
  emprendedor: [
    {
      grupo: 'Vender',
      items: [
        { id: 'caja', texto: 'Caja', icono: 'caja', ayuda: 'Cobra en $ y Bs, con o sin internet.' },
        { id: 'ventas', texto: 'Ventas de hoy', icono: 'ventas', ayuda: 'Recibos del día y anulaciones.' },
        { id: 'turno', texto: 'Abrir / cerrar caja', icono: 'turno', ayuda: 'Fondo inicial, esperado y cuadre al cerrar.' },
      ],
    },
    {
      grupo: 'Mi stand',
      items: [
        { id: 'inventario', texto: 'Inventario', icono: 'inventario', ayuda: 'Productos, stock y listas de precios.' },
        { id: 'catalogo', texto: 'Mi catálogo', icono: 'catalogo', ayuda: 'Cómo ven tu stand los compradores por QR.' },
        { id: 'reporte', texto: 'Reporte del día', icono: 'reporte', ayuda: 'Lo vendido hoy, por método y moneda.' },
        { id: 'cuentas', texto: 'Cuentas', icono: 'cuentas', ayuda: 'Dónde está el dinero: saldo de cada cuenta, ingresos, retiros y transferencias.' },
        { id: 'monedas', texto: 'Métodos de pago', icono: 'monedas', ayuda: 'Los métodos propios de tu stand (Zelle, punto de venta…).' },
        { id: 'feria', texto: 'Página de la feria', icono: 'feria', ayuda: 'Así ven los compradores tu tienda junto a las demás.' },
      ],
    },
  ],
  organizador: [
    {
      grupo: 'La feria',
      items: [
        { id: 'general', texto: 'Reporte general', icono: 'general', ayuda: 'Ventas de todos los stands, en vivo.' },
        { id: 'sync', texto: 'Sincronización', icono: 'sync', ayuda: 'Qué caja está sin internet y cuánto le falta subir.' },
        { id: 'stands', texto: 'Stands', icono: 'stands', ayuda: 'Emprendedores de la feria y sus reportes.' },
        { id: 'cuentas', texto: 'Cuentas', icono: 'cuentas', ayuda: 'Cuánto dinero tiene cada stand y en qué cuenta.' },
        { id: 'feria', texto: 'Página de la feria', icono: 'feria', ayuda: 'Todos los stands como los ven los compradores.' },
      ],
    },
    {
      grupo: 'Configuración',
      items: [
        { id: 'pasaporte', texto: 'Pasaporte', icono: 'pasaporte', ayuda: 'Sellos, niveles y premios para los visitantes.' },
        { id: 'tasa', texto: 'Tasa del día', icono: 'tasa', ayuda: 'Bolívares por dólar: automática (BCV) o manual.' },
        { id: 'monedas', texto: 'Monedas y métodos', icono: 'monedas', ayuda: 'Euros, pesos, USDT… y cómo se puede pagar en la feria.' },
      ],
    },
  ],
}

const iniciales = (nombre: string) =>
  nombre
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('')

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
  /** Móvil: la barra lateral se abre como cajón. */
  const [menuAbierto, setMenuAbierto] = useState(false)
  /** Escritorio: barra plegada a solo íconos (se recuerda en este dispositivo). */
  const [plegada, setPlegada] = useState<boolean>(() => leer(CLAVES.menuPlegado, false))
  const alternarMenu = () => {
    if (window.matchMedia('(max-width: 900px)').matches) setMenuAbierto(true)
    else
      setPlegada((p) => {
        guardar(CLAVES.menuPlegado, !p)
        return !p
      })
  }
  const { enLinea } = useRed()
  const { cola } = useCola()

  const salir = useCallback(() => {
    borrar(CLAVES.sesion)
    borrar(CLAVES.sesionOrganizador)
    setToken(null)
    setSesion(null)
    setVista(null)
    setStandVisto(null)
  }, [])

  // Al entrar (o al abrir con sesión guardada): refrescar config y tasa.
  // Si no hay internet seguimos con lo guardado: la sesión NO se cierra.
  const refrescar = useCallback(async () => {
    try {
      const standDeSesion = leer<Sesion | null>(CLAVES.sesion, null)?.usuario.standId
      const [c, t] = await Promise.all([getConfig(standDeSesion), getTasa()])
      guardar(CLAVES.config, c)
      setMonedas(c)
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

  // Al entrar, al volver la conexión, al volver a la pestaña y cada 15 s: la tasa y los
  // métodos de pago o monedas que cambie otro dispositivo llegan aquí sin recargar.
  useEffect(() => {
    if (!sesion || !enLinea) return
    refrescar()
  }, [sesion, enLinea, refrescar])
  useCadaRato(refrescar, 15_000, !!sesion)

  // Latido de esta caja para el panel de sincronización del organizador.
  useLatido(sesion?.usuario.rol === 'emprendedor' ? sesion.usuario.standId : null, `Caja de ${sesion?.usuario.nombre ?? ''}`)

  function entrar(s: Sesion) {
    guardar(CLAVES.sesion, s)
    setToken(s.token)
    setSesion(s)
  }

  /** Organizador → caja de un stand (guarda su propia sesión para volver). */
  async function entrarComo(standId: string) {
    try {
      const s = await entrarComoStand(standId)
      if (sesion) guardar(CLAVES.sesionOrganizador, sesion)
      guardar(CLAVES.sesion, s)
      window.location.reload()
    } catch (e) {
      alert(e instanceof Error ? e.message : 'No se pudo entrar a ese stand.')
    }
  }
  const sesionOrganizador = leer<Sesion | null>(CLAVES.sesionOrganizador, null)
  function volverAlOrganizador() {
    if (!sesionOrganizador) return
    guardar(CLAVES.sesion, sesionOrganizador)
    borrar(CLAVES.sesionOrganizador)
    window.location.reload()
  }

  if (!sesion) return <Login onEntrar={entrar} />

  const { usuario } = sesion
  const grupos = MENU[usuario.rol]
  const items = grupos.flatMap((g) => g.items)
  const actual = vista ?? items[0].id
  const item = items.find((m) => m.id === actual) ?? items[0]
  const pedirSalida = () => {
    if (cola.length === 0 || confirm(`Hay ${cola.length} ventas sin subir. Se subirán cuando vuelvas a entrar. ¿Salir igual?`)) salir()
  }

  return (
    <div className={`app ${plegada ? 'app--plegada' : ''}`}>
      <aside className={`lateral ${menuAbierto ? 'lateral--abierta' : ''}`} aria-label="Menú">
        <div className="marca">
          <img src="/icono.svg" alt="" />
          <div>
            <strong>Caja de feria</strong>
            <span>{usuario.rol === 'organizador' ? 'Panel del organizador' : standNombre}</span>
          </div>
        </div>

        <nav className="lateral__nav">
          {grupos.map((g) => (
            <div key={g.grupo} className="lateral__grupo">
              <div className="lateral__titulo">{g.grupo}</div>
              {g.items.map((m) => (
                <button
                  key={m.id}
                  className={`lateral__item ${m.id === actual && !standVisto ? 'lateral__item--activo' : ''}`}
                  aria-current={m.id === actual && !standVisto ? 'page' : undefined}
                  title={plegada ? m.texto : undefined}
                  onClick={() => {
                    setVista(m.id)
                    setStandVisto(null)
                    setMenuAbierto(false)
                  }}
                >
                  <Icono nombre={m.icono} />
                  <span className="lateral__texto">{m.texto}</span>
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="lateral__pie">
          <div className="tasa-mini" title={tasa ? `Tasa del día: 1 $ = ${bs(tasa.bsPorUsd)}` : 'Sin tasa'}>
            <span>Tasa del día</span>
            <strong>{tasa ? <>1 $ = {bs(tasa.bsPorUsd)}</> : 'Sin tasa'}</strong>
          </div>
          <div className="usuario-mini">
            <span className="avatar" aria-hidden="true">{iniciales(usuario.nombre)}</span>
            <div className="usuario-mini__datos">
              <strong>{usuario.nombre}</strong>
              <span>{usuario.rol === 'organizador' ? 'Organizador' : 'Emprendedor'}</span>
            </div>
            <button onClick={pedirSalida} title="Salir" aria-label="Salir">
              <Icono nombre="salir" />
            </button>
          </div>
        </div>
      </aside>
      {menuAbierto && <div className="velo" onClick={() => setMenuAbierto(false)} />}

      <div className="principal">
        <header className="cabecera">
          <button
            className="cabecera__menu"
            aria-label={plegada ? 'Desplegar menú' : 'Plegar menú'}
            title={plegada ? 'Desplegar menú' : 'Plegar menú'}
            onClick={alternarMenu}
          >
            <Icono nombre="menu" />
          </button>
          <div className="cabecera__titulo">
            <h1>{standVisto ? 'Reporte del stand' : item.texto}</h1>
            <p>{standVisto ? 'Vista del organizador' : item.ayuda}</p>
          </div>
          <IndicadorConexion />
        </header>

      <main className="contenido">
        {sesionOrganizador && usuario.rol === 'emprendedor' && (
          <div className="aviso-como" role="status">
            <span>Estás en la caja de <b>{standNombre}</b> como organizador.</span>
            <button onClick={volverAlOrganizador}>← Volver al panel del organizador</button>
          </div>
        )}
        {usuario.standId && <AvisoRechazadas standId={usuario.standId} />}
        {usuario.rol === 'organizador' && <AvisoReinicio />}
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
            {actual === 'stands' && <Stands onVerReporte={setStandVisto} onEntrarComo={entrarComo} />}
            {actual === 'cuentas' && (usuario.standId ? <Cuentas standId={usuario.standId} config={config} /> : <CuentasFeria config={config} />)}
            {actual === 'monedas' && <Monedas standId={usuario.standId} onCambio={refrescar} />}
            {actual === 'general' && <ReporteGeneralVista config={config} onVerStand={setStandVisto} />}
            {actual === 'feria' && (
              <div className="feria-en-app">
                <div className="feria-en-app__barra">
                  <span className="muted pequeno">La misma página que abren los compradores en <strong>/feria</strong>.</span>
                  <a className="boton boton-catalogo" href="/feria" target="_blank" rel="noreferrer">Abrir en pestaña ↗</a>
                </div>
                <FeriaPublica enApp />
              </div>
            )}
          </>
        )}
      </main>
      </div>
    </div>
  )
}

export default App

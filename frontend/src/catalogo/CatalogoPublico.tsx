// Página pública /c/:standId: lo que ve el comprador al escanear el QR.
// No pide login. Se pinta con el diseño que eligió el stand (disenoFinal).
import { useEffect, useState } from 'react'
import {
  ErrorCatalogo,
  getCatalogo,
  type CatalogoPublico as Catalogo,
  type Moneda,
  type ProductoPublico,
} from './api'
import { Carrito, type Cantidades } from './Carrito'
import { bs, usd } from './formato'
import { cargarLetra, DISENO_POR_DEFECTO, estiloDelDiseno } from './tema'
import './catalogo.css'
import { iniciales } from '../monograma'

type Estado =
  | { tipo: 'cargando' }
  | { tipo: 'ok'; catalogo: Catalogo }
  | { tipo: 'no_publicado' }
  | { tipo: 'error'; mensaje: string }

const esImagen = (s: string) => /^https?:\/\//.test(s)

export default function CatalogoPublico({ standId }: { standId: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' })
  const [cantidades, setCantidades] = useState<Cantidades>({})

  useEffect(() => {
    const control = new AbortController()
    getCatalogo(standId, control.signal)
      .then((catalogo) => setEstado({ tipo: 'ok', catalogo }))
      .catch((err) => {
        if (control.signal.aborted) return
        if (err instanceof ErrorCatalogo && err.codigo === 'CATALOGO_NO_PUBLICADO') {
          setEstado({ tipo: 'no_publicado' })
          return
        }
        setEstado({ tipo: 'error', mensaje: err instanceof Error ? err.message : 'Error desconocido' })
      })
    return () => control.abort()
  }, [standId])

  const p = estado.tipo === 'ok' ? estado.catalogo.personalizacion : undefined
  const diseno = p?.disenoFinal ?? DISENO_POR_DEFECTO

  useEffect(() => {
    cargarLetra(diseno.letra)
    if (estado.tipo === 'ok') {
      document.title = p?.titulo ?? estado.catalogo.stand.nombre
    }
  }, [diseno.letra, estado, p])

  if (estado.tipo !== 'ok') {
    const texto =
      estado.tipo === 'cargando'
        ? 'Cargando catálogo…'
        : estado.tipo === 'no_publicado'
          ? 'Este stand tiene su catálogo en pausa por ahora. ¡Acércate al stand y pregunta!'
          : estado.mensaje
    return (
      <div className="cw" style={estiloDelDiseno(diseno)}>
        <main className="cw__pagina">
          <p className={`cw__aviso${estado.tipo === 'error' ? ' cw__aviso--error' : ''}`}>{texto}</p>
        </main>
      </div>
    )
  }

  const { stand, tasa, productos } = estado.catalogo
  const monedas: Moneda[] = p?.monedas?.length ? p.monedas : ['USD', 'BS']
  const destacados = productos.filter((x) => x.destacado)
  const resto = productos.filter((x) => !x.destacado)
  const redes = p?.redes ?? {}
  const agregar = (id: string) => setCantidades({ ...cantidades, [id]: (cantidades[id] ?? 0) + 1 })
  const props = { monedas, distribucion: diseno.distribucion, tarjeta: diseno.tarjeta, cantidades, agregar }

  return (
    <div className="cw" style={estiloDelDiseno(diseno)}>
      {p?.portada && <img className="cw__portada" src={p.portada} alt="" />}

      <main className="cw__pagina">
        <section className="cw__hero">
        <header className="cw__cabecera">
          {p?.logo && (
            <span className="cw__logo">
              {esImagen(p.logo) ? <img src={p.logo} alt="" /> : iniciales(p?.titulo ?? stand.nombre)}
            </span>
          )}
          <div>
            <h1 className="cw__titulo">{p?.titulo ?? stand.nombre}</h1>
            {p?.eslogan && <p className="cw__eslogan">{p.eslogan}</p>}
          </div>
        </header>

        {p?.descripcion && <p className="cw__descripcion">{p.descripcion}</p>}

        <div className="cw__chips">
          {monedas.includes('BS') && <span className="cw__chip">Tasa del día: {bs(tasa)} por $1</span>}
          {redes.instagram && (
            <a className="cw__chip" href={`https://instagram.com/${redes.instagram.replace(/^@/, '')}`}
              target="_blank" rel="noreferrer">Instagram</a>
          )}
          {redes.tiktok && (
            <a className="cw__chip" href={`https://tiktok.com/@${redes.tiktok.replace(/^@/, '')}`}
              target="_blank" rel="noreferrer">TikTok</a>
          )}
          {redes.facebook && (
            <a className="cw__chip" href={`https://facebook.com/${redes.facebook}`}
              target="_blank" rel="noreferrer">Facebook</a>
          )}
        </div>
        </section>

        {productos.length === 0 && <p className="cw__aviso">Este stand todavía no tiene productos.</p>}

        {destacados.length > 0 && (
          <section>
            <h2 className="cw__seccion">{p?.destacadosTitulo || 'Destacados'}</h2>
            <Lista productos={destacados} {...props} />
          </section>
        )}

        {resto.length > 0 && (
          <section>
            {destacados.length > 0 && <h2 className="cw__seccion">Todo el menú</h2>}
            <Lista productos={resto} {...props} />
          </section>
        )}
      </main>

      <Carrito standId={stand.id} productos={productos} tasa={tasa} monedas={monedas}
        cantidades={cantidades} setCantidades={setCantidades}
        whatsapp={p?.pedidosPorWhatsapp && p.whatsapp ? p.whatsapp : null}
        nombreStand={p?.titulo ?? stand.nombre}
        datosDePago={estado.catalogo.datosDePago} />
    </div>
  )
}

function Lista(props: {
  productos: ProductoPublico[]
  monedas: Moneda[]
  distribucion: string
  tarjeta: string
  cantidades: Cantidades
  agregar: (id: string) => void
}) {
  return (
    <ul className={`cw__lista cw__lista--${props.distribucion}`}>
      {props.productos.map((x) => (
        <li key={x.id}
          className={`cw__producto cw__producto--${props.tarjeta}${x.disponible ? '' : ' cw__producto--agotado'}`}>
          <span className="cw__emoji" aria-hidden="true">{iniciales(x.nombre)}</span>
          <div className="cw__info">
            <span className="cw__nombre">{x.nombre}</span>
            {x.descripcion && <span className="cw__desc">{x.descripcion}</span>}
            <span className="cw__precio">
              {props.monedas.includes('USD') && <strong>{usd(x.precioUsd)}</strong>}
              {props.monedas.includes('BS') &&
                (props.monedas.includes('USD') ? <small>{bs(x.precioBs)}</small> : <strong>{bs(x.precioBs)}</strong>)}
            </span>
            {x.disponible ? (
              <button type="button" className="cw-boton cw-boton--agregar" onClick={() => props.agregar(x.id)}>
                <span aria-hidden="true" className="cw-mas">+</span>
                {props.cantidades[x.id] ? `Agregar otro (${props.cantidades[x.id]})` : 'Agregar'}
              </button>
            ) : (
              <span className="cw__agotado">Agotado</span>
            )}
          </div>
        </li>
      ))}
    </ul>
  )
}

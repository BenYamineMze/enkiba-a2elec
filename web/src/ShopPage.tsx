import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Product, Shop, Storefront } from './api'
import { artFor } from './art'
import {
  categories, categoryOf, changeQuantity, listLines, listMessage, mosaic, search, tintFor, total,
  type Category, type Line, type List, type Sort,
} from './catalog'
import { entries, families, sizes, type Family } from './families'
import { directionsLink, formatPrice, initials, whatsappLink, whatsappNumber } from './format'
import { Drawing } from './Drawing'
import { Picture } from './Picture'
import { Hero } from './Hero'
import { House } from './House'
import { Icon } from './Icon'

const PAGE = 24

const tintOf = (p: Product) => tintFor(artFor(p.name, p.category))
const drawingOf = (p: Product) => <Picture image={p.image} art={artFor(p.name, p.category)} />

/** Liste gardée dans le navigateur, une par boutique. Le site marche aussi sans stockage. */
function useList(slug: string): [List, (id: string, delta: number) => void] {
  const key = `enkiba-liste-${slug}`
  const [list, setList] = useState<List>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(key) ?? '{}')
      if (!saved || typeof saved !== 'object') return {}
      return Object.fromEntries(Object.entries(saved).filter(([, n]) => Number.isInteger(n) && (n as number) > 0)) as List
    } catch { return {} }
  })
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(list)) } catch { /* navigation privée */ }
  }, [key, list])
  return [list, (id, delta) => setList((l) => changeQuantity(l, id, delta))]
}

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView()

export function ShopPage({ shop, products }: Storefront) {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('')
  const [sort, setSort] = useState<Sort>('')
  const [shown, setShown] = useState(PAGE)
  const [opened, setOpened] = useState<Product | null>(null)
  const [family, setFamily] = useState<Family | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const [list, change] = useList(shop.slug)

  const cats = useMemo(() => categories(products), [products])
  const found = useMemo(() => search(products, query, category, sort), [products, query, category, sort])
  const groups = useMemo(() => families(products), [products])
  const cards = useMemo(() => entries(found, groups, sort), [found, groups, sort])
  const lines = useMemo(() => listLines(list, products), [list, products])
  const count = lines.reduce((n, l) => n + l.quantity, 0)

  useEffect(() => { document.title = shop.name }, [shop.name])

  const pick = (name: string) => { setCategory(name); setQuery(''); setShown(PAGE) }
  const badge = count > 0 && <span className="count">{count}</span>
  const heading = query.trim() ? `${found.length} résultat${found.length > 1 ? 's' : ''} pour « ${query.trim()} »` : category || 'Au magasin'

  return (
    <>
      <Hero
        title={shop.title || `Bienvenue chez ${shop.name}`}
        news={shop.announcements ?? []}
        query={query}
        onQuery={(q) => { setQuery(q); setCategory(''); setShown(PAGE) }}
        onSearch={() => scrollTo('articles')}
        header={
          <header className="top">
            <a className="brand" href="#accueil"><span className="mono">{initials(shop.name)}</span>{shop.name}</a>
            <nav aria-label="Menu"><a href="#rayons">Rayons</a><a href="#articles">Articles</a><a href="#magasin">Le magasin</a></nav>
            <button className="bag" type="button" onClick={() => setListOpen(true)}><Icon name="bag" />Ma liste{badge}</button>
          </header>
        }
      />
      <main>
        {cats.length > 1 && <Aisles cats={cats} onPick={(name) => { pick(name); scrollTo('articles') }} />}

        <House products={products} onAdd={(ids) => ids.forEach((id) => change(id, 1))} onList={() => setListOpen(true)} />

        <section id="articles" className="wrap">
          <div className="head"><h2 aria-live="polite">{heading}</h2></div>
          <div className="bar">
            <div className="chips">
              {['', ...cats.map((c) => c.name)].map((name) => (
                <button key={name} type="button" aria-pressed={name === category} onClick={() => pick(name)}>{name || 'Tout'}</button>
              ))}
            </div>
            <select id="tri" aria-label="Trier" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              <option value="">De A à Z</option><option value="up">Prix croissant</option><option value="down">Prix décroissant</option>
            </select>
          </div>
          <div className="grid">
            {cards.slice(0, shown).map(({ family, product: p }) => family ? (
              <FamilyCard key={family.key} family={family} onOpen={() => setFamily(family)} />
            ) : (
              <article key={p.id} className={p.available === false ? 'card out' : 'card'}>
                {p.available === false && <span className="tag">En rupture</span>}
                <div className="shot">
                  <button type="button" className="pic" style={{ background: tintOf(p).bg }} aria-label={`${p.name}, voir la fiche`} onClick={() => setOpened(p)}>{drawingOf(p)}</button>
                  <Pick name={p.name} quantity={list[p.id] ?? 0} onChange={(delta) => change(p.id, delta)} />
                </div>
                <div className="txt">
                  <h3>{p.name}</h3>
                  <strong>{formatPrice(p.price)}<small>KMF</small></strong>
                </div>
              </article>
            ))}
            {found.length === 0 && <p className="none">{products.length ? 'Aucun article ne correspond. Essayez un autre mot.' : 'Les articles arrivent bientôt.'}</p>}
          </div>
          {cards.length > shown && <button className="more" type="button" onClick={() => setShown(shown + PAGE)}>Afficher plus d'articles</button>}
        </section>

        <section className="wrap">
          <div className="job">
            <div className="l">
              <h2>Besoin de plusieurs articles ?</h2>
              <p>Touchez le sac sur chaque article, puis envoyez toute la liste au magasin sur WhatsApp en une fois.</p>
              <button className="btn" type="button" onClick={() => setListOpen(true)}><Icon name="bag" />Voir ma liste</button>
            </div>
            <div className="r">
              <Reel />
              <div className="chat">
                <p>Bonjour, voici ma liste :</p>
                <ul>{products.filter((p) => p.available !== false).slice(0, 3).map((p, i) => <li key={p.id}>{p.name}<span>×&nbsp;{[1, 4, 2][i]}</span></li>)}</ul>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Contact shop={shop} />

      <div className="dock" role="navigation" aria-label="Menu du téléphone">
        <a href="#accueil"><Icon name="home" />Accueil</a>
        <a href={cats.length > 1 ? '#rayons' : '#articles'}><Icon name="tiles" />Rayons</a>
        <button className="main" type="button" aria-label={`Ma liste, ${count} article${count > 1 ? 's' : ''}`} onClick={() => setListOpen(true)}><Icon name="bag" />{badge}</button>
        <a href="#articles"><Icon name="box" />Articles</a>
        <a href="#magasin"><Icon name="pin" />Magasin</a>
      </div>

      {family && (
        <Modal label={family.name} className="models" onClose={() => setFamily(null)}>
          {() => <Models family={family} list={list} change={change} onOpen={setOpened} />}
        </Modal>
      )}
      {/* Après la famille : la fiche d'un modèle s'ouvre par-dessus, et la fermer y ramène */}
      {opened && (
        <Modal label={opened.name} onClose={() => setOpened(null)}>
          {(close) => (
            <div className="sheet">
              <div className="pic" style={{ background: tintOf(opened).bg }}>{drawingOf(opened)}</div>
              <div className="d">
                <span className="kind" style={{ background: tintOf(opened).bg, color: tintOf(opened).ink }}>{categoryOf(opened)}</span>
                <h2>{opened.name}</h2>
                <p className="price">{formatPrice(opened.price)}<small>KMF</small></p>
                {opened.available !== null && <p className={opened.available ? 'stock gap' : 'stock gap no'}>{opened.available ? 'Disponible au magasin' : 'En rupture pour le moment'}</p>}
                {opened.description && <p className="about">{opened.description}</p>}
                <button className="btn" type="button" onClick={() => { change(opened.id, 1); close() }}><Icon name="plus" />Ajouter à ma liste</button>
                <a className="ask" target="_blank" rel="noopener" href={whatsappLink(shop.phone, `Bonjour, une question sur l'article « ${opened.name} » :`)}>Poser une question sur WhatsApp</a>
              </div>
            </div>
          )}
        </Modal>
      )}
      {listOpen && (
        <Modal label="Ma liste" className="liste" onClose={() => setListOpen(false)}>
          {(close) => <ListSheet shop={shop} lines={lines} change={change} onBrowse={() => { close(); scrollTo('articles') }} />}
        </Modal>
      )}
    </>
  )
}

/** Dans le coin découpé de l'image : un sac discret, puis « − 2 + » une fois l'article choisi. */
function Pick({ name, quantity, onChange }: { name: string; quantity: number; onChange: (delta: number) => void }) {
  const chosen = quantity > 0
  return (
    <div className={chosen ? 'pick on' : 'pick'}>
      <div className="pill">
        {chosen && <>
          <button type="button" aria-label={`Retirer un ${name}`} onClick={() => onChange(-1)}><Icon name="minus" /></button>
          <span aria-live="polite">{quantity}</span>
        </>}
        {/* Même bouton dans les deux états : le clavier garde sa place */}
        <button type="button" aria-label={chosen ? `Ajouter un ${name}` : `Ajouter ${name} à ma liste`} onClick={() => onChange(1)}>
          <Icon name={chosen ? 'plus' : 'bag'} />
        </button>
      </div>
    </div>
  )
}

/** Petite pile de cartes : plusieurs modèles d'un même article. */
function FamilyCard({ family, onOpen }: { family: Family; onOpen: () => void }) {
  const out = family.models.every((m) => m.product.available === false)
  return (
    <article className={out ? 'card pile out' : 'card pile'}>
      <span className="tag many">{family.models.length} modèles</span>
      <button type="button" className="pic" style={{ background: tintOf(family.cover).bg }} aria-label={`${family.name}, voir les ${family.models.length} modèles`} onClick={onOpen}>{drawingOf(family.cover)}</button>
      <div className="txt">
        <h3>{family.name}</h3>
        <strong><small className="from">dès</small>{formatPrice(family.from)}<small>KMF</small></strong>
      </div>
    </article>
  )
}

interface ModelsProps { family: Family; list: List; change: (id: string, delta: number) => void; onOpen: (p: Product) => void }

function Models({ family, list, change, onOpen }: ModelsProps) {
  const [size, setSize] = useState('')
  const filters = sizes(family)
  return <>
    <div className="intro">
      <h2>{family.name}</h2>
      <p>{family.models.length} modèles, dès {formatPrice(family.from)}&nbsp;KMF</p>
      {filters.length > 0 && (
        <div className="chips">
          {['', ...filters].map((s) => <button key={s} type="button" aria-pressed={s === size} onClick={() => setSize(s)}>{s || 'Tous'}</button>)}
        </div>
      )}
    </div>
    <ul>
      {family.models.filter((m) => !size || m.size === size).map(({ product: p, label, rest }) => (
        <li key={p.id} className={p.available === false ? 'out' : undefined}>
          <div className="shot">
            <button type="button" className="pic" style={{ background: tintOf(p).bg }} aria-label={`${p.name}, voir la fiche`} onClick={() => onOpen(p)}>{drawingOf(p)}</button>
            <Pick name={p.name} quantity={list[p.id] ?? 0} onChange={(delta) => change(p.id, delta)} />
          </div>
          <b>{size ? rest : label}</b>
          <span>{formatPrice(p.price)}<small>KMF</small></span>
          {p.available === false && <em>En rupture</em>}
        </li>
      ))}
    </ul>
  </>
}

const SPAN = { big: 'tile big', 1: 'tile', 2: 'tile w2', 4: 'tile w4' } as const

function Aisles({ cats, onPick }: { cats: Category[]; onPick: (name: string) => void }) {
  const spans = mosaic(cats.length)
  return (
    <section id="rayons" className="wrap">
      <div className="head"><h2>Choisissez votre rayon</h2></div>
      <div className="bento">
        {cats.map((c, i) => (
          <button key={c.name} type="button" className={SPAN[spans[i]!]} style={{ background: c.tint.bg, color: c.tint.ink }} onClick={() => onPick(c.name)}>
            <h3>{c.name}</h3>
            <small>{c.count} article{c.count > 1 ? 's' : ''}, dès {formatPrice(c.from)}&nbsp;KMF</small>
            <Drawing art={c.art} />
          </button>
        ))}
      </div>
    </section>
  )
}

interface ListSheetProps { shop: Shop; lines: Line[]; change: (id: string, delta: number) => void; onBrowse: () => void }

function ListSheet({ shop, lines, change, onBrowse }: ListSheetProps) {
  return (
    <div className="in">
      <h2>Ma liste</h2>
      {lines.length === 0 ? (
        <>
          <p className="empty">Votre liste est vide. Touchez le sac sur un article pour l'ajouter.</p>
          <button className="btn" type="button" onClick={onBrowse}>Voir les articles</button>
        </>
      ) : (
        <>
          <ul>
            {lines.map(({ product: p, quantity }) => (
              <li key={p.id}>
                <span className="pic" style={{ background: tintOf(p).bg }}>{drawingOf(p)}</span>
                <div><b>{p.name}</b><small>{formatPrice(p.price)}&nbsp;KMF{p.available === false && ' · en rupture'}</small></div>
                <div className="qty">
                  <button type="button" aria-label={`Retirer un ${p.name}`} onClick={() => change(p.id, -1)}>−</button>
                  <span>{quantity}</span>
                  <button type="button" aria-label={`Ajouter un ${p.name}`} onClick={() => change(p.id, 1)}>+</button>
                </div>
              </li>
            ))}
          </ul>
          <p className="sum">Total<strong>{formatPrice(total(lines))}&nbsp;KMF</strong></p>
          <a className="btn" target="_blank" rel="noopener" href={whatsappLink(shop.phone, listMessage(lines))}><Icon name="whatsapp" />Envoyer sur WhatsApp</a>
        </>
      )}
    </div>
  )
}

function Contact({ shop }: { shop: Shop }) {
  const number = whatsappNumber(shop.phone)
  const directions = directionsLink(shop)
  return (
    <footer id="magasin">
      <div className="cols">
        <div className="here">
          <h2>Passez nous voir</h2>
          {directions && <a className="map" href={directions} target="_blank" rel="noopener noreferrer"><Streets /><span>Itinéraire<Icon name="arrow" /></span></a>}
        </div>
        {(shop.address || shop.phone) && (
          <div>
            <h3>{shop.address ? 'Adresse' : 'Téléphone'}</h3>
            {shop.address && <p>{shop.address}</p>}
            {shop.phone && <p><a href={number ? `tel:+${number}` : `tel:${shop.phone.replace(/[^\d+]/g, '')}`}>{shop.phone}</a></p>}
          </div>
        )}
        {shop.hours && <div><h3>Horaires</h3><p>{shop.hours}</p></div>}
      </div>
      <div className="word" aria-hidden="true" style={{ fontSize: `clamp(56px, ${Math.min(31, 178 / Math.max(shop.name.length, 1)).toFixed(1)}vw, 480px)` }}>{shop.name}</div>
      <div className="by"><span><img src="/favicon.svg" width="26" height="26" alt="" />Boutique gérée avec Enkiba</span><Credits /></div>
    </footer>
  )
}

/** Plan décoratif, pas celui du quartier : la vraie carte s'ouvre au toucher. */
const Streets = () => (
  <svg viewBox="0 0 220 88" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path fill="#124d34" d="M0 0h220v88H0z" />
    <path fill="none" stroke="#2a7a57" strokeWidth="6" d="M-6 44C40 32 76 52 118 42S190 28 226 38M66-6C62 28 74 58 62 94M134-6C140 24 130 60 148 94M186-6C194 18 190 36 198 94" />
    <path fill="none" stroke="#34c98b" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 7" d="M-6 44C40 32 76 52 118 42" />
    <path fill="#34c98b" fillRule="evenodd" d="M118 42s11-9.500 11-18a11 11 0 0 0-22 0c0 8.500 11 18 11 18zM118 28.500a4.200 4.200 0 1 1 0-8.400 4.200 4.200 0 0 1 0 8.400z" />
  </svg>
)

const BY_SA = 'https://creativecommons.org/licenses/by-sa/4.0/deed.fr'
const COMMONS = 'https://commons.wikimedia.org/wiki/File:'
/** Photos d'articles prises sur Wikimedia Commons, dont la licence demande de citer l'auteur. */
const CREDITS = [
  { what: 'Disjoncteur', by: 'Ezodil', file: '885555054_w640_h640_avtomaticheskij-vyklyuchatel-ekf.jpg', license: 'CC BY-SA 4.0', terms: BY_SA },
  { what: 'Bornes Wago 3 et 8 entrées', by: 'Widar23', file: 'Wagos.jpg', license: 'CC BY-SA 4.0', terms: BY_SA },
  { what: 'Bornes Wago 2, 4 et 5 entrées', by: 'Dmitry G', file: 'WAGO_2273-200C.JPG', license: 'CC BY-SA 3.0', terms: 'https://creativecommons.org/licenses/by-sa/3.0/deed.fr' },
  { what: 'Chevilles', by: 'Retama', file: 'Tacos_material_macizo.JPG', license: 'CC BY-SA 4.0', terms: BY_SA },
  { what: 'Prise RJ45', by: 'www.heimnetzwerke.net', file: 'Network_socket_with_two_RJ45_sockets_(CAT6).jpg', license: 'CC BY 4.0', terms: 'https://creativecommons.org/licenses/by/4.0/deed.fr' },
]

const Credits = () => (
  <details className="credits">
    <summary>Crédits photo</summary>
    <p>Certaines photos d'articles viennent de Wikimedia Commons. Elles ont été recadrées, réduites et parfois éclaircies.</p>
    <ul>
      {CREDITS.map((c) => (
        <li key={c.file}><a href={COMMONS + c.file} target="_blank" rel="noopener">{c.what}</a>, {c.by}, <a href={c.terms} target="_blank" rel="noopener">{c.license}</a></li>
      ))}
    </ul>
  </details>
)

/** Fenêtre native : Échap, focus et arrière-plan gérés par le navigateur. */
function Modal({ label, className, onClose, children }: { label: string; className?: string; onClose: () => void; children: (close: () => void) => ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    if (!dialog.open) dialog.showModal()
  }, [])
  const close = () => ref.current?.close()
  return (
    <dialog ref={ref} className={className} aria-label={label} onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) close() }}>
      <button className="x" type="button" aria-label="Fermer" onClick={close}><Icon name="close" /></button>
      {children(close)}
    </dialog>
  )
}

/** Touret de câble du bandeau « Ma liste ». */
const Reel = () => (
  <svg viewBox="0 0 520 420" aria-hidden="true">
    <ellipse cx="290" cy="392" rx="210" ry="18" fill="#bfe5d3" />
    <circle cx="330" cy="216" r="176" fill="#b98a55" />
    <circle cx="290" cy="216" r="173" fill="#e9c493" stroke="#cfa06a" strokeWidth="6" />
    {[0, 60, 120].map((a) => <path key={a} d="M126 216h328" stroke="#d9b07b" strokeWidth="4" transform={`rotate(${a} 290 216)`} />)}
    <circle cx="290" cy="216" r="104" fill="#0b3b27" />
    {[96, 84, 72, 60].map((r) => <circle key={r} cx="290" cy="216" r={r} fill="none" stroke="#1f6b4a" strokeWidth="4" />)}
    <circle cx="290" cy="216" r="46" fill="#dcb37f" />
    <circle cx="290" cy="216" r="17" fill="#6d4c28" />
  </svg>
)

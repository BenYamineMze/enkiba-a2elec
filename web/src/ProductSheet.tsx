import { useEffect, useMemo, useRef, useState } from 'react'
import type { Product, Shop } from './api'
import { artFor } from './art'
import { categoryOf, tintFor, type List } from './catalog'
import { formatPrice, whatsappLink } from './format'
import { goesWith } from './goesWith'
import { Icon } from './Icon'
import { Pick } from './Pick'
import { Picture } from './Picture'
import { proposed, type Need } from './needs'
import { readTrade } from './trades'

interface Props {
  product: Product
  products: Product[]
  shop: Shop
  list: List
  change: (id: string, delta: number) => void
  onOpen: (p: Product) => void
  onList: () => void
  onDone: () => void
}

/** Fiche d'un article, avec ceux qui le complètent. */
export function ProductSheet({ product, products, shop, list, change, onOpen, onList, onDone }: Props) {
  const trade = readTrade(shop.trade)
  const [added, setAdded] = useState(false)
  const sheet = useRef<HTMLDivElement>(null)
  // On arrive d'un article proposé en bas : la nouvelle fiche se lit depuis le haut
  useEffect(() => { sheet.current?.closest('dialog')?.scrollTo({ top: 0, behavior: 'instant' }) }, [])
  const needs = useMemo(() => (trade === 'electrical' ? goesWith(product, products) : []), [trade, product, products])
  const art = artFor(product.name, product.category, trade)
  const tint = tintFor(art)
  const add = () => {
    if (added) return onList()
    change(product.id, 1)
    // Rien à proposer en plus : la fiche a fini son travail
    if (needs.length) setAdded(true)
    else onDone()
  }
  return (
    <div className="sheet" ref={sheet}>
      <div className="pic" style={{ background: tint.bg }}><Picture image={product.image} art={art} /></div>
      <div className="d">
        <span className="kind" style={{ background: tint.bg, color: tint.ink }}>{categoryOf(product)}</span>
        <h2>{product.name}</h2>
        <p className="price">{formatPrice(product.price)}<small>KMF</small></p>
        {product.available !== null && <p className={product.available ? 'stock gap' : 'stock gap no'}>{product.available ? 'Disponible au magasin' : 'En rupture pour le moment'}</p>}
        {product.description && <p className="about">{product.description}</p>}
        <button className="btn" type="button" onClick={add}>{added ? 'Ajouté. Voir ma liste' : <><Icon name="plus" />Ajouter à ma liste</>}</button>
        <a className="ask" target="_blank" rel="noopener" href={whatsappLink(shop.phone, `Bonjour, une question sur l'article « ${product.name} » :`)}>Poser une question sur WhatsApp</a>
      </div>
      {needs.length > 0 && (
        <div className="with">
          <h3>À prendre avec</h3>
          <ul>{needs.map((need) => <Companion key={need.name} need={need} list={list} change={change} onOpen={onOpen} />)}</ul>
        </div>
      )}
    </div>
  )
}

function Companion({ need, list, change, onOpen }: { need: Need; list: List; change: Props['change']; onOpen: Props['onOpen'] }) {
  const [product, setProduct] = useState(() => proposed(need))
  const art = artFor(product.name, product.category)
  return (
    <li>
      <button type="button" className="pic" style={{ background: tintFor(art).bg }} aria-label={`${product.name}, voir la fiche`} onClick={() => onOpen(product)}><Picture image={product.image} art={art} /></button>
      <div>
        <b>{need.name}</b>
        {need.options.length > 1 && (
          <select aria-label={`${need.name}, modèle`} value={product.id} onChange={(e) => setProduct(need.options.find((o) => o.product.id === e.target.value)!.product)}>
            {need.options.map((o) => <option key={o.product.id} value={o.product.id}>{o.label}</option>)}
          </select>
        )}
        <span className="cost">{formatPrice(product.price)}<small>KMF</small></span>
      </div>
      <Pick name={product.name} quantity={list[product.id] ?? 0} onChange={(delta) => change(product.id, delta)} />
    </li>
  )
}

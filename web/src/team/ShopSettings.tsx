import { useState } from 'react'
import { readTrade, TRADES } from '../trades'
import { loadStorefront, saveShop, saveStorefront, shopForm, type Storefront as Row } from './admin'
import { cleanNews, isOver, MAX_NEWS, MAX_TEXT, type Announcement } from './announcements'
import { localDay } from './figures'
import { Icon } from './icons'
import { currentPlace, parsePlace, placeText } from './location'
import type { ShopInfo } from './model'
import { cleanPhone, phoneAdvice, type ShopForm } from './rules'
import { getSession, patchSession } from './session'
import { NETWORKS, parseSocial, type Socials } from './socials'
import { Field, Form, Header, Remote, Switch, useTask } from './ui'

export const ShopFields = ({ form, onChange }: { form: ShopForm; onChange: (f: ShopForm) => void }) => <>
  <Field label="Nom de la boutique *" maxLength={60} value={form.name} onChange={(name) => onChange({ ...form, name })} />
  <Field label="Adresse" maxLength={120} value={form.address} onChange={(address) => onChange({ ...form, address })} />
  <Field label="Téléphone de la boutique" type="tel" value={form.phone} onChange={(v) => onChange({ ...form, phone: cleanPhone(v) })} />
  <Field label="E-mail de la boutique" type="email" autoCapitalize="none" value={form.email} onChange={(email) => onChange({ ...form, email })} />
</>

export function ShopSettings({ shop, onSaved }: { shop: ShopInfo; onSaved: (message: string) => void }) {
  const [form, setForm] = useState(() => shopForm(shop))
  const task = useTask()
  const save = () => void task.run(async () => { patchSession({ shop: await saveShop(shop.id, form) }); onSaved('Coordonnées enregistrées') })
  return <>
    <Header title="Ma boutique" subtitle="Imprimé sur les factures et les devis" back="#" />
    <Form task={task} action="Enregistrer" onSubmit={save}>
      <ShopFields form={form} onChange={setForm} />
      <small>Les champs vides ne sont pas imprimés.</small>
    </Form>
    <ul className="group">
      <li>
        <a href="#vitrine">
          <span className="badge mint"><Icon name="globe" size={20} /></span>
          <span className="label">Site vitrine<small>Page publique de la boutique</small></span>
          <Icon name="chevron" size={20} />
        </a>
      </li>
      {/* La maison interactive ne parle que d'électricité */}
      {readTrade(shop.trade) === 'electrical' && <li>
        <a href="#maison">
          <span className="badge peach"><Icon name="home" size={20} /></span>
          <span className="label">Ma maison<small>Ce que vos clients peuvent installer</small></span>
          <Icon name="chevron" size={20} />
        </a>
      </li>}
    </ul>
  </>
}

export const Storefront = ({ shopId, onSaved }: { shopId: string; onSaved: (message: string) => void }) => <>
  <Header title="Site vitrine" subtitle="Page publique de la boutique" back="#boutique" />
  <Remote load={() => loadStorefront(shopId)}>{(row) => <StorefrontForm shopId={shopId} initial={row} onSaved={onSaved} />}</Remote>
</>

/** Exemples de saisie, selon le métier de la boutique ouverte. */
const example = () => TRADES[readTrade(getSession()?.shop?.trade)]

function NewsFields({ news, onChange }: { news: Announcement[]; onChange: (news: Announcement[]) => void }) {
  const today = localDay(new Date())
  const change = (i: number, part: Partial<Announcement>) => onChange(news.map((a, n) => (n === i ? { ...a, ...part } : a)))
  return (
    <fieldset className="news">
      <legend>Annonces</legend>
      <small>Affichées une par une en haut du site, pour tous les visiteurs. Par exemple « {example().news} ».</small>
      {news.map((a, i) => (
        <div key={i} className="group">
          <Field label={`Annonce ${i + 1}`} maxLength={MAX_TEXT} value={a.text} onChange={(text) => change(i, { text })} />
          <Field label="Dernier jour (facultatif)" type="date" value={a.until ?? ''} onChange={(until) => change(i, { until: until || null })} hint={isOver(a, today) ? "Terminée : elle n'est plus affichée." : undefined} />
          <button className="link" type="button" onClick={() => onChange(news.filter((_, n) => n !== i))}>Retirer l'annonce {i + 1}</button>
        </div>
      ))}
      {news.length < MAX_NEWS && <button className="quiet" type="button" onClick={() => onChange([...news, { text: '', until: null }])}>Ajouter une annonce</button>}
    </fieldset>
  )
}

const socialsOf = (row: Row): Socials => ({ tiktok: row.social_tiktok ?? '', facebook: row.social_facebook ?? '', instagram: row.social_instagram ?? '' })

const SocialFields = ({ socials, onChange }: { socials: Socials; onChange: (socials: Socials) => void }) => (
  <fieldset className="news">
    <legend>Réseaux sociaux</legend>
    <small>Affichés en bas du site. Collez le lien de votre page, ou écrivez le nom du compte. Un champ vide n'affiche rien. WhatsApp utilise le téléphone de la boutique.</small>
    <div className="group">
      {NETWORKS.map((n) => <Field key={n.key} label={n.name} maxLength={300} autoCapitalize="none" autoComplete="off" placeholder={n.example} value={socials[n.key]} onChange={(v) => onChange({ ...socials, [n.key]: v })} />)}
    </div>
  </fieldset>
)

/** Position en cours de saisie ; null tant qu'elle n'est pas complète. */
const readable = (text: string) => { try { return parsePlace(text) } catch { return null } }

function StorefrontForm({ shopId, initial, onSaved }: { shopId: string; initial: Row; onSaved: (message: string) => void }) {
  const [row, setRow] = useState(initial)
  const [form, setForm] = useState({
    online: row.storefront_online, title: row.storefront_title ?? '', hours: row.opening_hours ?? '', showStock: row.storefront_show_stock,
    place: placeText(row.geo_lat !== null && row.geo_lng !== null ? { lat: row.geo_lat, lng: row.geo_lng } : null),
    news: row.announcements,
    socials: socialsOf(row),
  })
  const task = useTask()
  const advice = phoneAdvice(row.phone)
  const place = readable(form.place)
  const url = `${location.origin}/${row.slug}`
  const save = () => void task.run(async () => {
    const { tiktok, facebook, instagram } = form.socials
    const saved = await saveStorefront(shopId, {
      ...form, place: parsePlace(form.place), news: cleanNews(form.news),
      socials: { tiktok: parseSocial('tiktok', tiktok), facebook: parseSocial('facebook', facebook), instagram: parseSocial('instagram', instagram) },
    })
    setRow(saved)
    setForm((f) => ({ ...f, socials: socialsOf(saved) }))
    onSaved(form.online ? 'Enregistré : le site est en ligne' : 'Enregistré : le site est hors ligne')
  })
  const locating = useTask()
  const [accuracy, setAccuracy] = useState<number | null>(null)
  const locate = () => void locating.run(async () => {
    const found = await currentPlace()
    setForm((f) => ({ ...f, place: placeText(found.place) }))
    setAccuracy(found.accuracy)
  })
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ url })
      else { await navigator.clipboard.writeText(url); onSaved('Adresse copiée') }
    } catch { /* partage annulé */ }
  }
  return (
    <Form task={task} action="Enregistrer" onSubmit={save}>
      <div className="group">
        <Switch label="Boutique en ligne" hint="Tout le monde peut voir vos articles et vos prix." checked={form.online} onChange={(online) => setForm({ ...form, online })} />
        <Switch label="Afficher la disponibilité" hint="« Disponible » ou « En rupture », jamais la quantité." checked={form.showStock} onChange={(showStock) => setForm({ ...form, showStock })} />
      </div>
      {row.storefront_online && (
        <div className="recap">
          <b className="url">{url.replace(/^https?:\/\//, '')}</b>
          <p className="actions">
            <a className="link" href={url} target="_blank" rel="noreferrer">Voir la page</a>
            <button className="link" type="button" onClick={() => void share()}>Partager l'adresse</button>
          </p>
        </div>
      )}
      {advice && <p className="notice" role="status">{advice}</p>}
      <Field label="Grand titre" maxLength={60} value={form.title} onChange={(title) => setForm({ ...form, title })} hint={`Par exemple « ${example().title} ». Vide : « Bienvenue chez » et le nom de la boutique.`} />
      <NewsFields news={form.news} onChange={(news) => setForm({ ...form, news })} />
      <SocialFields socials={form.socials} onChange={(socials) => setForm({ ...form, socials })} />
      <label>Horaires
        <textarea rows={3} maxLength={300} value={form.hours} placeholder={'Lundi au samedi : 8 h à 17 h'} onChange={(e) => setForm({ ...form, hours: e.target.value })} />
      </label>
      <Field label="Position du magasin" value={form.place} placeholder="-11.70216, 43.25506" autoComplete="off" onChange={(place) => { setForm({ ...form, place }); setAccuracy(null) }} hint="Pour l'itinéraire des clients. Prenez-la sur place, ou copiez-la depuis Google Maps. Vide : l'adresse écrite est utilisée." />
      <p className="actions">
        <button className="link" type="button" disabled={locating.busy} onClick={locate}>{locating.busy ? 'Recherche…' : 'Utiliser ma position'}</button>
        {place && <a className="link" href={`https://www.google.com/maps/search/?api=1&query=${place.lat},${place.lng}`} target="_blank" rel="noreferrer">Vérifier sur la carte</a>}
      </p>
      {accuracy !== null && <p className="notice" role="status">Position prise, à {accuracy} m près.{accuracy > 50 && " C'est peu précis : réessayez dehors."} Touchez « Enregistrer » pour la publier.</p>}
      {locating.error && <p className="error" role="alert">{locating.error}</p>}
      <small>Les quantités en stock, les prix d'achat, les ventes et les clients ne sont jamais publiés. L'adresse et le téléphone viennent de « Ma boutique ».</small>
    </Form>
  )
}

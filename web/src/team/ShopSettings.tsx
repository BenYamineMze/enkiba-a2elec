import { currentPlace, parsePlace, placeText } from './location'
import { useState } from 'react'
import { loadStorefront, saveShop, saveStorefront, shopForm, type Storefront as Row } from './admin'
import { Icon } from './icons'
import type { ShopInfo } from './model'
import { cleanPhone, phoneAdvice, type ShopForm } from './rules'
import { patchSession } from './session'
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
    </ul>
  </>
}

export const Storefront = ({ shopId, onSaved }: { shopId: string; onSaved: (message: string) => void }) => <>
  <Header title="Site vitrine" subtitle="Page publique de la boutique" back="#boutique" />
  <Remote load={() => loadStorefront(shopId)}>{(row) => <StorefrontForm shopId={shopId} initial={row} onSaved={onSaved} />}</Remote>
</>

/** Position en cours de saisie ; null tant qu'elle n'est pas complète. */
const readable = (text: string) => { try { return parsePlace(text) } catch { return null } }

function StorefrontForm({ shopId, initial, onSaved }: { shopId: string; initial: Row; onSaved: (message: string) => void }) {
  const [row, setRow] = useState(initial)
  const [form, setForm] = useState({
    online: row.storefront_online, title: row.storefront_title ?? '', hours: row.opening_hours ?? '', showStock: row.storefront_show_stock,
    place: placeText(row.geo_lat !== null && row.geo_lng !== null ? { lat: row.geo_lat, lng: row.geo_lng } : null),
  })
  const task = useTask()
  const advice = phoneAdvice(row.phone)
  const place = readable(form.place)
  const url = `${location.origin}/${row.slug}`
  const save = () => void task.run(async () => {
    setRow(await saveStorefront(shopId, { ...form, place: parsePlace(form.place) }))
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
      <Field label="Grand titre" maxLength={60} value={form.title} onChange={(title) => setForm({ ...form, title })} hint="Par exemple « Tout pour l'électricité ». Vide : « Bienvenue chez » et le nom de la boutique." />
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

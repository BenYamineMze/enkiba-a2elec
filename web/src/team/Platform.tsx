import { useState } from 'react'
import { formatPrice, initials } from '../format'
import { readTrade, TRADE_LIST, TRADES, type Trade } from '../trades'
import { createShop, joinShop, loadShop, loadShops, saveShop, setRole, shopForm, suspendShop, type Member, type ShopOverview } from './admin'
import { dayLabel } from './days'
import { Icon } from './icons'
import type { ShopInfo } from './model'
import { getSession, patchSession } from './session'
import { ShopFields } from './ShopSettings'
import { EMPTY_MEMBER, MemberFields, MemberLine, roleQuestion } from './Team'
import { Confirm, Form, Header, leaveTo, Remote, useTask, type Question } from './ui'

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`

/** Super-admin : toutes les boutiques et leurs indicateurs, jamais le détail des ventes. */
export const Shops = () => <>
  <Header title="Toutes les boutiques" back="#" />
  <Remote load={loadShops}>
    {(shops) => <>
      <ul className="group members">
        {shops.map((s) => (
          <li key={s.shop_id}>
            <a href={`#boutiques/${s.shop_id}`}>
              <span className={`badge ${s.suspended_at ? 'sand' : 'mint'}`}>{initials(s.name)}</span>
              <span className="label"><b>{s.name}</b><small>{TRADES[readTrade(s.trade)].label} · {plural(s.sales_month, 'vente')} ce mois · {formatPrice(s.revenue_month)} KMF</small></span>
              {s.suspended_at && <span className="chip wait">Suspendue</span>}
              <Icon name="chevron" size={20} />
            </a>
          </li>
        ))}
      </ul>
      <a className="btn" href="#boutiques/nouvelle">Nouvelle boutique</a>
    </>}
  </Remote>
</>

/** Le métier choisit l'apparence du site vitrine et les dessins des articles. */
const TradeField = ({ value, onChange }: { value: Trade; onChange: (trade: Trade) => void }) => (
  <label>Métier de la boutique
    <select value={value} onChange={(e) => onChange(e.target.value as Trade)}>
      {TRADE_LIST.map((t) => <option key={t} value={t}>{TRADES[t].label}</option>)}
    </select>
    <small>Il choisit l'apparence du site vitrine.</small>
  </label>
)

export function NewShop({ onSaved }: { onSaved: (message: string) => void }) {
  const [shop, setShop] = useState(() => shopForm({ name: '', address: '', phone: '', email: '' }))
  const [trade, setTrade] = useState<Trade>('general')
  const [admin, setAdmin] = useState(EMPTY_MEMBER)
  const task = useTask()
  const save = () => void task.run(async () => { await createShop(shop, trade, admin); onSaved('Boutique créée'); leaveTo('boutiques') })
  return <>
    <Header title="Nouvelle boutique" back="#boutiques" />
    <Form task={task} action="Créer la boutique" onSubmit={save}>
      <h2>Boutique</h2>
      <ShopFields form={shop} onChange={setShop} />
      <TradeField value={trade} onChange={setTrade} />
      <h2>Administrateur de la boutique</h2>
      <MemberFields form={admin} isNew onChange={setAdmin} />
    </Form>
  </>
}

export const ShopAdmin = ({ id, me, currentShopId, onSaved }: { id: string; me: string; currentShopId: string; onSaved: (message: string) => void }) => (
  <Remote load={() => loadShop(id)}>
    {({ shop, members }, reload) => <ShopCard shop={shop} members={members} me={me} isCurrent={id === currentShopId} reload={reload} onSaved={onSaved} />}
  </Remote>
)

function ShopCard({ shop, members, me, isCurrent, reload, onSaved }: {
  shop: ShopOverview; members: Member[]; me: string; isCurrent: boolean; reload: () => Promise<void>; onSaved: (message: string) => void
}) {
  const id = shop.shop_id
  const [form, setForm] = useState(() => shopForm(shop))
  const [trade, setTrade] = useState(() => readTrade(shop.trade))
  const [question, ask] = useState<Question | null>(null)
  const task = useTask()
  const save = () => void task.run(async () => {
    const saved: ShopInfo = await saveShop(id, form, trade)
    if (isCurrent) patchSession({ shop: saved })
    onSaved('Coordonnées enregistrées')
    await reload()
  })
  const suspend = async (on: boolean) => { await suspendShop(id, on); onSaved(on ? 'Boutique suspendue' : 'Boutique réactivée'); await reload() }
  const join = async () => {
    await joinShop(id)
    patchSession({ shopCount: (getSession()?.shopCount ?? 1) + 1 })
    onSaved('Vous êtes admin de cette boutique')
    await reload()
  }
  return <>
    <Header title={shop.name} subtitle={shop.suspended_at ? 'Suspendue' : 'Active'} back="#boutiques" />
    <div className="recap">
      <span>Ce mois-ci</span>
      <p className="amount">{formatPrice(shop.revenue_month)} <small>KMF</small></p>
      <dl>
        <div><dt>Ventes du mois</dt><dd>{shop.sales_month}</dd></div>
        <div><dt>Dernière vente</dt><dd>{shop.last_sale_at ? dayLabel(shop.last_sale_at) : 'Aucune'}</dd></div>
        <div><dt>Articles</dt><dd>{shop.products}</dd></div>
        <div><dt>Membres</dt><dd>{shop.members} ({plural(shop.admins, 'admin')})</dd></div>
      </dl>
    </div>
    <section>
      <h2>Membres</h2>
      <ul className="group members">
        {members.map((m) => (
          <li key={m.id}>
            <button type="button" aria-label={`Rôle de ${m.firstName} ${m.lastName}`} onClick={() => ask(roleQuestion(m, me, async (role) => {
              await setRole(id, m.id, role)
              onSaved(role === 'admin' ? 'Nommé admin' : 'Repassé vendeur')
              if (m.id === me && isCurrent) patchSession({ role })
              await reload()
            }))}><MemberLine member={m} me={me} /></button>
          </li>
        ))}
      </ul>
    </section>
    {!members.some((m) => m.id === me) && !shop.suspended_at && (
      <button className="btn" type="button" onClick={() => ask({
        title: `Rejoindre ${shop.name} ?`, action: "M'ajouter comme admin", job: join,
        text: 'Vous pourrez y travailler (caisse, articles) en passant par « Changer de boutique » dans le menu.',
      })}>M'ajouter comme admin</button>
    )}
    <section>
      <h2>Coordonnées</h2>
      <Form task={task} action="Enregistrer" onSubmit={save}>
        <ShopFields form={form} onChange={setForm} />
        <TradeField value={trade} onChange={setTrade} />
      </Form>
    </section>
    {isCurrent
      // La suspendre fermerait aussitôt cette session, sans moyen de la réactiver ici
      ? <small>Pour suspendre cette boutique, ouvrez-en d'abord une autre.</small>
      : (
        <button className="quiet" type="button" onClick={() => ask(shop.suspended_at
          ? { title: `Réactiver ${shop.name} ?`, text: 'Ses membres pourront de nouveau se connecter et synchroniser.', action: 'Réactiver', job: () => suspend(false) }
          : { title: `Suspendre ${shop.name} ?`, text: `Ses membres (${shop.members}) seront déconnectés à leur prochaine synchronisation et ne pourront plus se connecter. Ses données restent intactes.`, action: 'Suspendre', danger: true, job: () => suspend(true) })}>
          {shop.suspended_at ? 'Réactiver la boutique' : 'Suspendre la boutique'}
        </button>
      )}
    {question && <Confirm question={question} onClose={() => ask(null)} />}
  </>
}

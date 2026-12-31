import { useState } from 'react'
import { createMember, loadTeam, memberName, setActive, setRole, updateMember, type Member } from './admin'
import { Icon } from './icons'
import type { Role } from './model'
import { cleanPhone, MAX_NAME, type MemberForm } from './rules'
import { patchSession } from './session'
import { Confirm, Field, Form, Header, leaveTo, PasswordField, Remote, Segmented, useTask, type Question } from './ui'
import { userInitials } from './user'

export const EMPTY_MEMBER: MemberForm = { firstName: '', lastName: '', phone: '', email: '', password: '' }
const formOf = (m: Member): MemberForm => ({ firstName: m.firstName, lastName: m.lastName, phone: m.phone, email: m.email, password: '' })

/** `isNew` : e-mail et mot de passe provisoire à choisir. */
export const MemberFields = ({ form, isNew, onChange }: { form: MemberForm; isNew: boolean; onChange: (f: MemberForm) => void }) => <>
  <Field label="Prénom *" autoComplete="off" maxLength={MAX_NAME} value={form.firstName} onChange={(firstName) => onChange({ ...form, firstName })} />
  <Field label="Nom *" autoComplete="off" maxLength={MAX_NAME} value={form.lastName} onChange={(lastName) => onChange({ ...form, lastName })} />
  <Field label="Téléphone *" type="tel" autoComplete="off" value={form.phone} onChange={(v) => onChange({ ...form, phone: cleanPhone(v) })} />
  {isNew && <Field label="E-mail de connexion *" type="email" autoComplete="off" autoCapitalize="none" spellCheck={false} value={form.email} onChange={(email) => onChange({ ...form, email })} />}
  <PasswordField
    label={isNew ? 'Mot de passe provisoire *' : 'Nouveau mot de passe'} autoComplete="new-password" value={form.password} onChange={(password) => onChange({ ...form, password })}
    hint={isNew ? 'Au moins 8 caractères. Communiquez-le à la personne : elle pourra se connecter tout de suite.' : 'Laissez vide pour garder le mot de passe actuel.'}
  />
</>

export function MemberLine({ member, me }: { member: Member; me: string }) {
  return <>
    <span className={`badge ${member.active ? 'mint' : 'sand'}`}>{userInitials(member)}</span>
    <span className="label"><b>{memberName(member)}{member.id === me && ' (vous)'}</b><small>{member.active ? member.phone || member.email : 'Désactivé'}</small></span>
    <span className={member.active ? 'chip' : 'chip wait'}>{member.role === 'admin' ? 'Admin' : 'Vendeur'}</span>
  </>
}

export const Team = ({ shopId, me }: { shopId: string; me: string }) => <>
  <Header title="Équipe" subtitle="Admins et vendeurs de la boutique" back="#" />
  <Remote load={() => loadTeam(shopId)}>
    {(members) => <>
      <ul className="group members">
        {members.map((m) => <li key={m.id}><a href={`#equipe/${m.id}`}><MemberLine member={m} me={me} /><Icon name="chevron" size={20} /></a></li>)}
      </ul>
      <a className="btn" href="#equipe/nouveau">Ajouter un membre</a>
      <small>Un vendeur désactivé ne peut plus se connecter ; ses ventes restent dans l'historique.</small>
    </>}
  </Remote>
</>

export function NewMember({ shopId, onSaved }: { shopId: string; onSaved: (message: string) => void }) {
  const [form, setForm] = useState(EMPTY_MEMBER)
  const [role, choose] = useState<Role>('seller')
  const task = useTask()
  const save = () => void task.run(async () => {
    await createMember(shopId, form, role)
    onSaved(role === 'admin' ? 'Admin créé' : 'Vendeur créé')
    leaveTo('equipe')
  })
  return <>
    <Header title="Nouveau membre" back="#equipe" />
    <Form task={task} action="Créer le compte" onSubmit={save}>
      <Segmented label="Rôle" options={{ seller: 'Vendeur', admin: 'Admin' }} value={role} onChange={choose} />
      <small>{role === 'admin'
        ? "Un admin gère le catalogue, le stock, l'équipe, les prix d'achat et les statistiques, comme vous."
        : 'Un vendeur encaisse, fait des devis et consulte le catalogue.'}</small>
      <MemberFields form={form} isNew onChange={setForm} />
    </Form>
  </>
}

/** Question à poser avant de changer un rôle ; `job` applique le changement. */
export function roleQuestion(m: Member, me: string, job: (role: Role) => Promise<unknown>): Question {
  const name = memberName(m)
  if (m.role === 'seller') return {
    title: `Nommer ${name} admin ?`, action: 'Nommer admin', job: () => job('admin'),
    text: "Cette personne pourra gérer l'équipe, le stock, les prix d'achat et les statistiques de la boutique.",
  }
  return {
    title: m.id === me ? 'Repasser vendeur ?' : `Repasser ${name} vendeur ?`, action: 'Repasser vendeur', danger: true, job: () => job('seller'),
    text: m.id === me
      ? "Vous perdrez l'accès à l'équipe, aux prix d'achat et aux statistiques de cette boutique. Un autre admin pourra vous redonner ce rôle."
      : "Cette personne gardera son compte mais n'aura plus accès à l'équipe, aux prix d'achat ni aux statistiques.",
  }
}

export const MemberDetail = ({ shopId, id, me, onSaved }: { shopId: string; id: string; me: string; onSaved: (message: string) => void }) => (
  <Remote load={() => loadTeam(shopId)}>
    {(members, reload) => {
      const member = members.find((m) => m.id === id)
      if (!member) return <><Header title="Membre introuvable" back="#equipe" /><p>Ce membre ne fait plus partie de la boutique.</p></>
      return <MemberCard key={`${member.role}${member.active}`} member={member} me={me} shopId={shopId} reload={reload} onSaved={onSaved} />
    }}
  </Remote>
)

function MemberCard({ member, me, shopId, reload, onSaved }: { member: Member; me: string; shopId: string; reload: () => Promise<void>; onSaved: (message: string) => void }) {
  const [form, setForm] = useState(() => formOf(member))
  const [question, ask] = useState<Question | null>(null)
  const task = useTask()
  const name = memberName(member)
  const self = member.id === me

  const save = () => void task.run(async () => {
    await updateMember(shopId, member.id, form)
    onSaved('Modifications enregistrées')
    leaveTo('equipe')
  })
  const changeRole = async (role: Role) => {
    await setRole(shopId, member.id, role)
    onSaved(role === 'admin' ? `${name} est maintenant admin` : self ? 'Vous êtes maintenant vendeur' : `${name} est maintenant vendeur`)
    // Pour soi-même, les écrans d'admin se ferment tout de suite
    if (self) { patchSession({ role }); leaveTo('') } else await reload()
  }
  const changeActive = async (active: boolean) => {
    await setActive(shopId, member.id, active)
    onSaved(active ? `${name} peut de nouveau se connecter` : `${name} est désactivé`)
    await reload()
  }
  return <>
    <Header title={name} subtitle={member.email} back="#equipe" />
    <div className="group members"><div className="plain"><MemberLine member={member} me={me} /></div></div>
    {/* Le serveur ne laisse modifier que les vendeurs ; chaque admin gère son propre profil */}
    {member.role === 'seller' && !self && (
      <Form task={task} action="Enregistrer" onSubmit={save}><MemberFields form={form} isNew={false} onChange={setForm} /></Form>
    )}
    {self && <a className="btn" href="#profil">Modifier mon profil</a>}
    <button className="quiet" type="button" onClick={() => ask(roleQuestion(member, me, changeRole))}>
      {member.role === 'seller' ? 'Nommer admin' : self ? 'Repasser vendeur (moi)' : 'Repasser vendeur'}
    </button>
    {member.role === 'seller' && !self && (
      <button className="quiet" type="button" onClick={() => ask(member.active
        ? { title: `Désactiver ${name} ?`, text: 'Ce vendeur ne pourra plus se connecter. Vous pourrez le réactiver à tout moment.', action: 'Désactiver', danger: true, job: () => changeActive(false) }
        : { title: `Réactiver ${name} ?`, text: 'Cette personne pourra de nouveau se connecter avec son mot de passe.', action: 'Réactiver', job: () => changeActive(true) })}>
        {member.active ? 'Désactiver le compte' : 'Réactiver le compte'}
      </button>
    )}
    {question && <Confirm question={question} onClose={() => ask(null)} />}
  </>
}

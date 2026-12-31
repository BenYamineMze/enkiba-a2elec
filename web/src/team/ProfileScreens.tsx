import { useState } from 'react'
import { changePassword, loadProfile, saveProfile, type Profile as ProfileRow } from './account'
import { cleanPhone, MAX_NAME, passwordProblem, UserError } from './rules'
import type { Session } from './session'
import { Field, Form, Header, leaveTo, PasswordField, Remote, useTask } from './ui'
import { Icon } from './icons'

export function Profile({ session, onSaved }: { session: Session; onSaved: (message: string) => void }) {
  return <>
    <Header title="Mon profil" subtitle={session.email} back="#" />
    <Remote load={() => loadProfile(session.userId)}>
      {(row) => <ProfileForm row={row} userId={session.userId} onSaved={onSaved} />}
    </Remote>
    <ul className="group">
      <li>
        <a href="#mot-de-passe">
          <span className="badge sky"><Icon name="key" size={20} /></span>
          <span className="label">Changer le mot de passe</span>
          <Icon name="chevron" size={20} />
        </a>
      </li>
    </ul>
  </>
}

function ProfileForm({ row, userId, onSaved }: { row: ProfileRow; userId: string; onSaved: (message: string) => void }) {
  const [form, setForm] = useState({ firstName: row.username, lastName: row.lastname, phone: row.telephone ?? '' })
  const task = useTask()
  const save = () => void task.run(async () => { await saveProfile(userId, form); onSaved('Profil enregistré') })
  return (
    <Form task={task} action="Enregistrer" onSubmit={save}>
      <Field label="Prénom *" autoComplete="given-name" maxLength={MAX_NAME} value={form.firstName} onChange={(firstName) => setForm({ ...form, firstName })} />
      <Field label="Nom" autoComplete="family-name" maxLength={MAX_NAME} value={form.lastName} onChange={(lastName) => setForm({ ...form, lastName })} />
      <Field label="Téléphone" type="tel" autoComplete="tel" value={form.phone} onChange={(v) => setForm({ ...form, phone: cleanPhone(v) })} />
    </Form>
  )
}

export function Password({ email, onSaved }: { email: string; onSaved: (message: string) => void }) {
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const task = useTask()
  const save = () => void task.run(async () => {
    if (!current) throw new UserError('Saisissez votre mot de passe actuel')
    const problem = passwordProblem(password, confirm)
    if (problem) throw new UserError(problem)
    await changePassword(current, password)
    onSaved('Mot de passe changé')
    leaveTo('profil')
  })
  return <>
    <Header title="Mot de passe" subtitle="Vous restez connecté sur cet appareil" back="#profil" />
    <Form task={task} action="Changer le mot de passe" onSubmit={save}>
      {/* Pour que le gestionnaire de mots de passe reconnaisse le compte */}
      <input className="hidden" type="email" autoComplete="username" value={email} readOnly tabIndex={-1} aria-hidden="true" />
      <PasswordField label="Mot de passe actuel" name="current" autoComplete="current-password" value={current} onChange={setCurrent} />
      <PasswordField label="Nouveau mot de passe" name="new" autoComplete="new-password" value={password} onChange={setPassword} hint="Au moins 8 caractères." />
      <PasswordField label="Confirmez le mot de passe" name="confirm" autoComplete="new-password" value={confirm} onChange={setConfirm} />
    </Form>
  </>
}

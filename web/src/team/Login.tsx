import { useState, type FormEvent } from 'react'
import { resetPassword, sendCode } from './account'
import { login } from './auth'
import { isEmail, parseCode, passwordProblem, UserError } from './rules'
import { Field, PasswordField, useTask, type Task } from './ui'

/** Porte de l'app : connexion, ou mot de passe oublié. `notice` : pourquoi la session s'est terminée. */
export function Login({ notice, onLogin }: { notice: string; onLogin: () => void }) {
  const [forgot, setForgot] = useState(false)
  const [email, setEmail] = useState('')
  const [done, setDone] = useState(false)
  if (forgot) return <Forgot email={email} onEmail={setEmail} onBack={() => setForgot(false)} onDone={() => { setDone(true); setForgot(false) }} />
  return <SignIn notice={notice} email={email} onEmail={setEmail} changed={done} onForgot={() => { setDone(false); setForgot(true) }} onLogin={onLogin} />
}

function DoorForm({ task, action, onSubmit, children }: { task: Task; action: string; onSubmit: () => void; children: React.ReactNode }) {
  return (
    <form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); onSubmit() }}>
      {children}
      {task.error && <p className="error" role="alert">{task.error}</p>}
      <button className="btn" type="submit" disabled={task.busy}>{task.busy ? 'Un instant…' : action}</button>
    </form>
  )
}

const EmailField = ({ value, onChange }: { value: string; onChange: (v: string) => void }) =>
  <Field label="E-mail" name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} value={value} onChange={onChange} />

function SignIn({ notice, email, onEmail, changed, onForgot, onLogin }: { notice: string; email: string; onEmail: (v: string) => void; changed: boolean; onForgot: () => void; onLogin: () => void }) {
  const [password, setPassword] = useState('')
  const task = useTask(notice)
  const submit = () => void task.run(async () => {
    if (!email.trim() || !password) throw new UserError('Saisissez votre e-mail et votre mot de passe')
    await login(email, password)
    onLogin()
  })
  return (
    <main className="door">
      <img src="/app/icon-192.png" width="84" height="84" alt="" />
      <h1>Enkiba</h1>
      <p role="status">{changed ? 'Mot de passe changé. Connectez-vous avec le nouveau.' : 'Connectez-vous avec le compte de votre boutique.'}</p>
      <DoorForm task={task} action="Se connecter" onSubmit={submit}>
        <EmailField value={email} onChange={onEmail} />
        <PasswordField label="Mot de passe" name="password" autoComplete="current-password" value={password} onChange={setPassword} />
      </DoorForm>
      <button className="quiet" type="button" onClick={onForgot}>Mot de passe oublié ?</button>
    </main>
  )
}

/** E-mail → code reçu → nouveau mot de passe. */
function Forgot({ email, onEmail, onBack, onDone }: { email: string; onEmail: (v: string) => void; onBack: () => void; onDone: () => void }) {
  const [sent, setSent] = useState(false)
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const task = useTask()
  const send = () => void task.run(async () => {
    if (!isEmail(email)) throw new UserError('Adresse e-mail invalide')
    await sendCode(email)
    setSent(true)
  })
  const reset = () => void task.run(async () => {
    const digits = parseCode(code)
    if (!digits) throw new UserError('Saisissez le code reçu par e-mail')
    const problem = passwordProblem(password, confirm)
    if (problem) throw new UserError(problem)
    await resetPassword(email, digits, password)
    onDone()
  })
  return (
    <main className="door">
      <h1>Mot de passe oublié</h1>
      {sent ? <>
        <p role="status">Si un compte existe pour {email.trim()}, un code vient d'y être envoyé. Pensez aux courriers indésirables.</p>
        <DoorForm task={task} action="Changer le mot de passe" onSubmit={reset}>
          <Field label="Code reçu" name="code" inputMode="numeric" autoComplete="one-time-code" value={code} onChange={setCode} />
          <PasswordField label="Nouveau mot de passe" name="new" autoComplete="new-password" value={password} onChange={setPassword} hint="Au moins 8 caractères." />
          <PasswordField label="Confirmez le mot de passe" name="confirm" autoComplete="new-password" value={confirm} onChange={setConfirm} />
        </DoorForm>
        <button className="quiet" type="button" onClick={() => { setSent(false); setCode('') }}>Changer d'adresse ou renvoyer un code</button>
      </> : <>
        <p>Nous envoyons un code à votre adresse e-mail.</p>
        <DoorForm task={task} action="Recevoir un code" onSubmit={send}>
          <EmailField value={email} onChange={onEmail} />
        </DoorForm>
      </>}
      <button className="quiet" type="button" onClick={onBack}>Retour à la connexion</button>
    </main>
  )
}

import { useState, type FormEvent } from 'react'
import { login } from './auth'

export function Login({ notice, onLogin }: { notice: string; onLogin: () => void }) {
  const [error, setError] = useState(notice)
  const [busy, setBusy] = useState(false)
  const [visible, setVisible] = useState(false)

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    setBusy(true)
    setError('')
    try {
      await login(String(form.get('email')), String(form.get('password')))
      onLogin()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <main className="door">
      <img src="/app/icon-192.png" width="84" height="84" alt="" />
      <h1>Enkiba</h1>
      <p>Connectez-vous avec le compte de votre boutique.</p>
      <form onSubmit={submit}>
        <label>E-mail
          <input name="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required />
        </label>
        <label>Mot de passe
          <span className="secret">
            <input name="password" type={visible ? 'text' : 'password'} autoComplete="current-password" required />
            <button type="button" onClick={() => setVisible(!visible)} aria-pressed={visible}>{visible ? 'Masquer' : 'Afficher'}</button>
          </span>
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn" type="submit" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
      </form>
    </main>
  )
}

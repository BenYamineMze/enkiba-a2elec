import { useEffect, useMemo, useRef, useState } from 'react'
import { nameOf, thread, type Bubble } from './days'
import { Icon } from './icons'
import { MESSAGE_MAX } from './outbox'
import type { ShopState } from './useShop'
import { Header, Sheet } from './ui'

const POLL_MS = 5_000
const hour = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

/** Discussion de la boutique : un seul canal, toute l'équipe. */
export function Chat({ shop, userId, isAdmin, shopName, onSend, onRetract }: {
  shop: ShopState; userId: string; isAdmin: boolean; shopName: string; onSend: (text: string) => Promise<void>; onRetract: (id: string) => Promise<void>
}) {
  const { data, pending, people, refreshOnly, markChatRead } = shop
  const [draft, setDraft] = useState('')
  const [chosen, setChosen] = useState<Bubble | null>(null)
  const [failed, setFailed] = useState(false)
  const end = useRef<HTMLDivElement>(null)
  const days = useMemo(() => {
    const waiting = new Set(pending.flatMap((e) => e.rows.chat_messages?.map((m) => m.id) ?? []))
    return thread(data?.chat_messages ?? [], userId, waiting)
  }, [data, pending, userId])
  const lastId = days.at(-1)?.items.at(-1)?.id

  useEffect(() => {
    const poll = () => { if (document.visibilityState === 'visible') void refreshOnly(['chat_messages']) }
    poll()
    const timer = setInterval(poll, POLL_MS)
    return () => clearInterval(timer)
  }, [refreshOnly])
  // Lu seulement si l'écran est vraiment sous les yeux
  useEffect(() => { if (document.visibilityState === 'visible') markChatRead() }, [lastId, markChatRead])
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [lastId])

  const send = () => {
    const text = draft
    if (!text.trim()) return
    setDraft('')
    setFailed(false)
    onSend(text).catch(() => { setDraft(text); setFailed(true) })
  }
  return (
    <div className="chat">
      <Header title="Discussion" subtitle={`Toute l'équipe · ${shopName}`} back="#" />
      <div className="thread" role="log" aria-label="Messages">
        {days.length === 0 && <p className="none">Aucun message. Écrivez le premier : toute l'équipe le verra.</p>}
        {days.map((d) => (
          <section key={d.label}>
            <h2>{d.label}</h2>
            {d.items.map((m) => (
              <div key={m.id} className={m.mine ? 'msg mine' : 'msg'}>
                {m.showSender && <b>{nameOf(people, m.sender_id)}</b>}
                <Body message={m} onOpen={m.mine || isAdmin ? () => setChosen(m) : undefined} />
              </div>
            ))}
          </section>
        ))}
        <div ref={end} />
      </div>
      {failed && <p className="error" role="alert">Le message n'a pas pu être enregistré. Réessayez.</p>}
      <form className="compose" onSubmit={(e) => { e.preventDefault(); send() }}>
        <textarea
          rows={1} value={draft} maxLength={MESSAGE_MAX} placeholder="Message à l'équipe" aria-label="Message à l'équipe"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Entrée envoie au clavier d'un ordinateur ; sur téléphone, elle va à la ligne
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && matchMedia('(pointer:fine)').matches) { e.preventDefault(); send() }
          }}
        />
        <button className="square" aria-label="Envoyer le message" disabled={!draft.trim()}><Icon name="send" /></button>
      </form>
      {chosen && (
        <Sheet label="Retirer ce message ?" onClose={() => setChosen(null)}>
          {(close) => <>
            <h1>Retirer ce message ?</h1>
            <blockquote>{chosen.body}</blockquote>
            <p>Il disparaîtra pour toute l'équipe.</p>
            <button className="btn danger" type="button" onClick={() => { void onRetract(chosen.id).then(close, () => { setFailed(true); close() }) }}>Retirer</button>
            <button className="quiet" type="button" onClick={close}>Annuler</button>
          </>}
        </Sheet>
      )}
    </div>
  )
}

function Body({ message: m, onOpen }: { message: Bubble; onOpen?: () => void }) {
  const inside = <>
    <span>{m.body}</span>
    <small>{m.pending && <Icon name="clock" size={12} />}{m.pending ? 'à envoyer' : hour(m.created_at)}</small>
  </>
  return onOpen ? <button type="button" onClick={onOpen}>{inside}</button> : <div>{inside}</div>
}

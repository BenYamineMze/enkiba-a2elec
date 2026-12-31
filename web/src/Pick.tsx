import { Icon } from './Icon'

/** Dans le coin découpé de l'image : un sac discret, puis « − 2 + » une fois l'article choisi. */
export function Pick({ name, quantity, onChange }: { name: string; quantity: number; onChange: (delta: number) => void }) {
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

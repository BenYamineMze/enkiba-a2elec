import type { Note } from './note'

/** La liste du client sur une feuille de papier, pour les métiers sans personnage. */
export const NoteCard = ({ note }: { note: Note }) => (
  <div className="paper">
    <b>{note.title}</b>
    <ul>{note.rows.map((row, i) => <li key={i}>{row.name}{row.quantity !== null && <span>× {row.quantity}</span>}</li>)}</ul>
    <small>{note.end}</small>
  </div>
)

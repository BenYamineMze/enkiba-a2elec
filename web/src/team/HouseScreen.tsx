import { useMemo, useState } from 'react'
import type { Product as SiteProduct } from '../api'
import { formatPrice, normalize } from '../format'
import { HouseIcon, OWN_ICONS } from '../HouseIcon'
import { HousePlan } from '../HousePlan'
import { proposed } from '../needs'
import { allProjects, autoLines, houseProjects, isUseful, MAX_ITEMS, MAX_LINES, MAX_SHOWN, needOf, originOf, PLACES, toProject, type Line, type SavedProject } from '../projects'
import { cleanProject, loadHouse, saveHouse, siteProducts, type HouseData } from './house'
import { Icon } from './icons'
import type { Product } from './model'
import { UserError } from './rules'
import { Confirm, Field, Form, Header, leaveTo, ProductArt, Remote, Search, Sheet, Switch, useMore, useTask, type Question } from './ui'

const count = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`

interface Props { shopId: string; /** Projet ouvert, « nouveau », ou rien : la liste. */ id: string | undefined; products: Product[]; onSaved: (message: string) => void }

/** « Ma maison » : ce que les clients peuvent installer, dans la maison du site vitrine. */
export const HouseSettings = (props: Props) => <Remote load={() => loadHouse(props.shopId)}>{(data) => <Settings {...props} data={data} />}</Remote>

function Settings({ shopId, id, products, onSaved, data }: Props & { data: HouseData }) {
  const [saved, setSaved] = useState(data.saved)
  const catalog = useMemo(() => siteProducts(products, data), [products, data])
  const save = async (house: SavedProject[] | null, message: string) => { setSaved(await saveHouse(shopId, house)); onSaved(message) }
  const projects = allProjects(saved)
  if (!id) return <ProjectList {...{ projects, catalog, save }} online={data.online} original={saved === null} />
  const project = id === 'nouveau' ? undefined : projects.find((p) => p.id === id)
  if (!project && id !== 'nouveau') return <><Header title="Projet introuvable" back="#maison" /><p className="none">Ce projet n'existe plus.</p></>
  return <ProjectEditor key={id} initial={project} {...{ projects, catalog, save }} />
}

interface ScreenProps { projects: SavedProject[]; catalog: SiteProduct[]; save: (house: SavedProject[] | null, message: string) => Promise<void> }

/** La maison telle que le client la verra. */
function Preview({ projects, catalog, focus }: { projects: SavedProject[]; catalog: SiteProduct[]; focus?: string }) {
  const [picked, setPicked] = useState(focus ?? '')
  const list = houseProjects(projects, catalog)
  const project = list.find((p) => p.id === picked) ?? list[0]
  if (!project) return null
  return <div className="mini"><HousePlan list={list} picked={project} onPick={setPicked} /><p>{project.title}</p></div>
}

function ProjectList({ projects, catalog, save, online, original }: ScreenProps & { online: boolean; original: boolean }) {
  const task = useTask()
  const [order, setOrder] = useState<SavedProject[] | null>(null)
  const [question, setQuestion] = useState<Question | null>(null)
  const list = order ?? projects
  const shown = houseProjects(projects, catalog).length
  const toggle = (p: SavedProject) => void task.run(async () => {
    if (!p.on && shown >= MAX_SHOWN) throw new UserError(`${MAX_SHOWN} projets au plus : éteignez-en un d'abord`)
    await save(projects.map((x) => (x.id === p.id ? { ...x, on: !x.on } : x)), p.on ? 'Projet retiré de la maison' : 'Projet affiché dans la maison')
  })
  const move = (i: number, by: number) => { const l = [...list]; [l[i], l[i + by]] = [l[i + by]!, l[i]!]; setOrder(l) }
  const sorted = () => void task.run(async () => { if (order) await save(order, 'Ordre enregistré') }).then((done) => { if (done) setOrder(null) })
  return <>
    <Header title="Ma maison" subtitle="Ce que vos clients peuvent installer" back="#boutique" />
    {!online && <p className="notice">Votre site est hors ligne : la maison sera visible quand vous le remettrez en ligne.</p>}
    <Preview projects={list} catalog={catalog} />
    <div className="line"><b>{count(shown, 'projet')} dans la maison</b>
      {order ? <button className="link" type="button" disabled={task.busy} onClick={sorted}>Enregistrer l'ordre</button> : <button className="link" type="button" onClick={() => setOrder(projects)}>Changer l'ordre</button>}</div>
    {task.error && <p className="error" role="alert">{task.error}</p>}
    <ul className="group projects">
      {list.map((p, i) => {
        const project = toProject(p, catalog)
        if (!project) return null
        const useful = isUseful(p, project)
        return (
          <li key={p.id}>
            <a href={`#maison/${p.id}`}>
              <span className={p.on && useful ? 'badge mint' : 'badge'}><HouseIcon name={project.icon} size={20} /></span>
              <span className="label">{project.title}<small>{project.place.name} · {useful ? count(project.needs.length, 'équipement') : "pas assez d'articles"}</small></span>
            </a>
            {order
              ? <span className="order">
                <button type="button" aria-label={`Monter ${project.title}`} disabled={i === 0} onClick={() => move(i, -1)}><Icon name="chevron" size={20} /></button>
                <button type="button" aria-label={`Descendre ${project.title}`} disabled={i === list.length - 1} onClick={() => move(i, 1)}><Icon name="chevron" size={20} /></button>
              </span>
              : <label className="switch"><input type="checkbox" role="switch" aria-label={`Afficher ${project.title}`} checked={p.on && useful} disabled={task.busy || !useful} onChange={() => toggle(p)} /></label>}
          </li>
        )
      })}
    </ul>
    <a className="btn" href="#maison/nouveau">Créer un projet</a>
    {!original && <button className="quiet" type="button" onClick={() => setQuestion({
      title: "Remettre la maison d'origine ?", text: 'Vos textes, vos choix d’articles et les projets que vous avez créés seront supprimés.', action: "Remettre la maison d'origine", danger: true, job: () => save(null, "La maison d'origine est revenue"),
    })}>Remettre la maison d'origine</button>}
    {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
  </>
}

function ProjectEditor({ initial, projects, catalog, save }: ScreenProps & { initial: SavedProject | undefined }) {
  const taken = projects.flatMap((p) => (p.id !== initial?.id && p.place ? [p.place] : []))
  const free = Object.keys(PLACES).filter((k) => !taken.includes(k))
  const full = houseProjects(projects.filter((p) => p.id !== initial?.id), catalog).length >= MAX_SHOWN
  const [draft, setDraft] = useState<SavedProject>(() => initial ?? { id: `perso-${Date.now().toString(36)}`, on: !full, title: '', chip: '', text: '', place: free[0]!, icon: 'tool', lines: [] })
  const [opened, setOpened] = useState<number | null>(null)
  const [question, setQuestion] = useState<Question | null>(null)
  const task = useTask()
  if (!initial && !free.length) return <><Header title="Nouveau projet" back="#maison" /><p className="none">Tous les emplacements libres sont pris. Supprimez d'abord un projet que vous avez créé.</p></>

  const origin = originOf(draft.id)
  const lines = draft.lines ?? autoLines(draft.id)
  const change = (part: Partial<SavedProject>) => setDraft({ ...draft, ...part })
  const setLine = (i: number, line: Line | null) => change({ lines: line ? (i < lines.length ? lines.map((l, k) => (k === i ? line : l)) : [...lines, line]) : lines.filter((_, k) => k !== i) })
  const submit = () => void task.run(async () => {
    const clean = cleanProject(draft, catalog)
    await save(initial ? projects.map((p) => (p.id === clean.id ? clean : p)) : [...projects, clean], 'Enregistré : la maison est à jour')
  }).then((done) => { if (done) leaveTo('maison') })
  const drop = () => setQuestion({
    title: 'Supprimer ce projet ?', text: 'Il disparaîtra de la maison. Vos articles ne changent pas.', action: 'Supprimer', danger: true,
    job: async () => { await save(projects.filter((p) => p.id !== draft.id), 'Projet supprimé'); leaveTo('maison') },
  })
  return <>
    <Header title={initial ? 'Modifier le projet' : 'Nouveau projet'} subtitle={(origin?.place ?? PLACES[draft.place!])?.name} back="#maison" />
    <Preview key={draft.id} focus={draft.id} projects={[...projects.filter((p) => p.id !== draft.id), draft]} catalog={catalog} />
    <Form task={task} action="Enregistrer" onSubmit={submit}>
      <Field label="Titre" maxLength={40} value={draft.title ?? origin?.title ?? ''} placeholder={origin?.title ?? 'Installer un ventilateur'} onChange={(title) => change({ title })} />
      <Field label="Nom du bouton" maxLength={22} value={draft.chip ?? origin?.chip ?? ''} placeholder={origin?.chip ?? 'Un ventilateur'} onChange={(chip) => change({ chip })} />
      <Field label="Petit texte" maxLength={80} value={draft.text ?? origin?.text ?? ''} placeholder="Une phrase pour expliquer le projet" onChange={(text) => change({ text })} />
      {!origin && <>
        <fieldset className="choice"><legend>Emplacement</legend>
          <div>{free.map((k) => <button key={k} type="button" aria-pressed={draft.place === k} onClick={() => change({ place: k })}>{PLACES[k]!.name}</button>)}</div>
        </fieldset>
        <fieldset className="choice"><legend>Icône</legend>
          <div>{Object.entries(OWN_ICONS).map(([k, label]) => <button key={k} type="button" aria-label={label} title={label} aria-pressed={draft.icon === k} onClick={() => change({ icon: k })}><HouseIcon name={k} /></button>)}</div>
        </fieldset>
      </>}
      <fieldset className="choice"><legend>Équipements</legend>
        <small>Touchez un équipement pour choisir les articles possibles.</small>
        {lines.length > 0 && <ul className="group">{lines.map((l, i) => <LineRow key={i} projectId={draft.id} line={l} catalog={catalog} onOpen={() => setOpened(i)} />)}</ul>}
        {lines.length < MAX_LINES && <button className="quiet" type="button" onClick={() => setOpened(lines.length)}>Ajouter un équipement</button>}
      </fieldset>
      <div className="group">
        <Switch label="Afficher dans la maison" hint={full && !draft.on ? `${MAX_SHOWN} projets au plus : éteignez-en un d'abord.` : undefined} checked={draft.on} onChange={(on) => { if (!on || !full) change({ on }) }} />
      </div>
    </Form>
    {initial && (origin
      ? (draft.title ?? draft.chip ?? draft.text ?? draft.lines) !== undefined && <button className="quiet" type="button" onClick={() => setDraft({ id: draft.id, on: draft.on })}>Revenir au projet d'origine</button>
      : <button className="quiet" type="button" onClick={drop}>Supprimer le projet</button>)}
    {opened !== null && <LineSheet projectId={draft.id} line={lines[opened]} catalog={catalog} onChange={(l) => setLine(opened, l)} onClose={() => setOpened(null)} />}
    {question && <Confirm question={question} onClose={() => setQuestion(null)} />}
  </>
}

function LineRow({ projectId, line, catalog, onOpen }: { projectId: string; line: Line; catalog: SiteProduct[]; onOpen: () => void }) {
  const need = needOf(projectId, line, catalog)
  const what = need ? need.options.length > 1 ? `${need.options.length} articles possibles` : proposed(need).name : 'Aucun article trouvé'
  return (
    <li><button type="button" onClick={onOpen}>
      {need ? <ProductArt product={proposed(need)} /> : <span className="badge"><Icon name="box" size={20} /></span>}
      <span className="label">{need?.name ?? line.name ?? (line.auto ? `${line.auto[0]!.toUpperCase()}${line.auto.slice(1)}` : 'Équipement')}<small>{line.items ? what : `Automatique · ${what}`}</small></span>
      <Icon name="chevron" size={20} />
    </button></li>
  )
}

/** Un équipement : son nom, les articles possibles et celui proposé en premier. */
function LineSheet({ projectId, line, catalog, onChange, onClose }: { projectId: string; line: Line | undefined; catalog: SiteProduct[]; onChange: (line: Line | null) => void; onClose: () => void }) {
  const auto = line && !line.items ? needOf(projectId, line, catalog) : null
  // On part de ce que la liste automatique a trouvé
  const [name, setName] = useState(line?.name ?? auto?.name ?? '')
  const [items, setItems] = useState(() => (line?.items ?? auto?.options.map((o) => o.product.id) ?? []).filter((id) => catalog.some((p) => p.id === id)))
  const [first, setFirst] = useState(line?.first)
  const [query, setQuery] = useState('')
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState('')
  const words = normalize(query).split(/\s+/).filter(Boolean)
  const found = words.length || !items.length ? catalog.filter((p) => !items.includes(p.id) && words.every((w) => normalize(`${p.name} ${p.category}`).includes(w))) : []
  const [shown, more] = useMore(found, query)
  const chosen = items.map((id) => catalog.find((p) => p.id === id)!)
  const edit = (list: string[]) => { setItems(list); setTouched(true); setError('') }
  const done = (close: () => void) => {
    if (!touched) return close()
    if (!items.length) return setError('Choisissez au moins un article')
    if (items.length > MAX_ITEMS) return setError(`${MAX_ITEMS} articles au plus par équipement`)
    onChange({ ...(line?.auto && { auto: line.auto }), name: name.trim(), items, ...(first && items.includes(first) && { first }) })
    close()
  }
  return (
    <Sheet label="Équipement" onClose={onClose}>
      {(close) => <>
        <h1>{line ? 'Équipement' : 'Nouvel équipement'}</h1>
        <div className="field"><Field label="Nom" maxLength={40} value={name} placeholder="La prise" onChange={(v) => { setName(v); setTouched(true) }} /></div>
        {chosen.length > 0 && <>
          <h2>{count(chosen.length, 'article')} possible{chosen.length > 1 && 's'}</h2>
          <ul className="group items">{chosen.map((p) => (
            <li key={p.id}>
              <ProductArt product={p} />
              <span className="label">{p.name}<small>{formatPrice(p.price)} KMF{p.available === false && ' · en rupture'}</small>
                {chosen.length > 1 && <button type="button" className={first === p.id ? 'chip' : 'link'} aria-pressed={first === p.id} onClick={() => { setFirst(first === p.id ? undefined : p.id); setTouched(true) }}>{first === p.id ? 'Proposé en premier' : 'Proposer en premier'}</button>}</span>
              <button type="button" className="square" aria-label={`Retirer ${p.name}`} onClick={() => edit(items.filter((id) => id !== p.id))}><Icon name="close" size={18} /></button>
            </li>
          ))}</ul>
          {chosen.length > 1 && !items.includes(first ?? '') && <small>Sans choix, le moins cher est proposé en premier.</small>}
        </>}
        <Search value={query} onChange={setQuery} label="Ajouter un article" />
        {words.length > 0 && found.length === 0 && <p className="none">Aucun autre article ne correspond. Un article retiré du site n'apparaît pas ici.</p>}
        {words.length > 0 && found.length > 1 && found.length + items.length <= MAX_ITEMS && <button className="quiet" type="button" onClick={() => { edit([...items, ...found.map((p) => p.id)]); setQuery('') }}>Ajouter les {found.length} articles trouvés</button>}
        {shown.length > 0 && <ul className="group items">{shown.map((p) => (
          <li key={p.id}><button type="button" onClick={() => edit([...items, p.id])}><ProductArt product={p} /><span className="label">{p.name}<small>{formatPrice(p.price)} KMF{p.available === false && ' · en rupture'}</small></span><Icon name="plus" size={20} /></button></li>
        ))}</ul>}
        {more}
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn stay" type="button" onClick={() => done(close)}>Terminé</button>
        {line?.auto && line.items && <button className="quiet" type="button" onClick={() => { onChange({ auto: line.auto! }); close() }}>Revenir à la liste automatique</button>}
        {line && <button className="quiet" type="button" onClick={() => { onChange(null); close() }}>Retirer cet équipement</button>}
      </>}
    </Sheet>
  )
}

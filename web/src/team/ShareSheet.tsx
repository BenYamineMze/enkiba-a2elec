import { useCallback, useEffect, useMemo, useState } from 'react'
import { whatsappLink, whatsappNumber } from '../format'
import { fileName, paperMessage, paperTitle, type Paper, type Ready, type Report } from './documents'
import { Icon } from './icons'
import { clientName } from './quotes'
import { messageOf } from './rules'
import { Sheet } from './ui'

function save(file: File) {
  const url = URL.createObjectURL(file)
  const link = Object.assign(document.createElement('a'), { href: url, download: file.name })
  link.click()
  // Le navigateur lit encore l'adresse juste après le clic
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/**
 * Facture, devis, rapport ou classeur, prêt à partager. Le fichier est créé dès l'ouverture : le téléphone
 * n'autorise le partage que juste après un appui, pas après un calcul.
 */
export function ShareSheet({ paper, onClose }: { paper: Paper | Report | Ready; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState('')
  const report = paper.kind === 'report' || paper.kind === 'file'
  const excel = paper.kind === 'file' && paper.file.endsWith('.xlsx')
  const what = excel ? 'le classeur' : 'le PDF'
  const title = paperTitle(paper)
  const message = paper.kind === 'file' ? paper.message : paper.kind === 'report' ? `${title} · ${paper.shop.name}` : paperMessage(paper)
  const build = useCallback(async () => {
    setError('')
    try {
      if (paper.kind === 'file') {
        const blob = await paper.load()
        setFile(new File([blob], paper.file, { type: blob.type || 'application/octet-stream' }))
        return
      }
      const { renderPaper } = await import('./pdf')
      setFile(new File([renderPaper(paper)], fileName(paper), { type: 'application/pdf' }))
    } catch (e) { setError(paper.kind === 'file' ? messageOf(e) : "Le PDF n'a pas pu être créé.") }
  }, [paper])
  useEffect(() => { void build() }, [build])
  const canShare = useMemo(() => file !== null && !!navigator.canShare?.({ files: [file] }), [file])
  const share = async () => {
    if (!file) return
    setError('')
    try { await navigator.share({ files: [file], text: message, title }) } catch (e) {
      // Partage refermé sans choisir : ce n'est pas une erreur
      if ((e as Error).name !== 'AbortError') setError("Le partage n'a pas abouti. Enregistrez le fichier, puis joignez-le dans WhatsApp.")
    }
  }
  const client = report ? null : paper.client
  const phone = client?.phone ?? ''
  const known = whatsappNumber(phone) !== null
  return (
    <Sheet label={title} onClose={onClose}>
      {() => (
        <div className="pay">
          <h1>{title}</h1>
          <div className="entry">
            <span className="badge mint"><Icon name="receipt" /></span>
            <span className="label"><b>{paper.kind === 'file' ? paper.info : paper.kind === 'report' ? paper.info.at(paper.blocks[0]?.type === 'labels' ? 0 : -1) : clientName(client) || 'Sans client'}</b><small className="url">{file ? `${file.name} · ${Math.ceil(file.size / 1024)} Ko` : error ? 'Fichier indisponible' : 'Préparation du fichier…'}</small></span>
          </div>
          {error && <p className="error" role="alert">{error}</p>}
          {!file && error
            ? <button className="btn" type="button" onClick={() => void build()}>Réessayer</button>
            : canShare
              ? <>
                <button className="btn" type="button" onClick={() => void share()}>Partager {what}</button>
                <button className="quiet" type="button" onClick={() => save(file!)}>Enregistrer {what}</button>
              </>
              : <button className="btn" type="button" disabled={!file} onClick={() => save(file!)}>Télécharger {what}</button>}
          {!report && <>
            <a className="quiet center" href={whatsappLink(phone, message)} target="_blank" rel="noreferrer">
              {known ? `Écrire à ${clientName(client) || 'ce client'} sur WhatsApp` : 'Écrire sur WhatsApp'}
            </a>
            <p>{canShare ? 'Partager : choisissez WhatsApp, puis le contact.' : 'Téléchargez le PDF, puis joignez-le dans WhatsApp.'}{' «\u00a0Écrire\u00a0» envoie le message seul, sans le PDF.'}</p>
          </>}
        </div>
      )}
    </Sheet>
  )
}

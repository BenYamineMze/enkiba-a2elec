import '@fontsource-variable/plus-jakarta-sans'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { startPwa } from './pwa'
import { Gradients } from '../Drawing'
import { TeamApp } from './TeamApp'
import './team.css'
import { watchTheme } from './theme'

watchTheme()
startPwa()
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Gradients />
    <TeamApp />
  </StrictMode>,
)

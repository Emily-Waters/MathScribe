// The modules first: everything else works sheets out with them, and the editor knows their syntax;
// then what they show on the page (their views, what they add to the editor).
import './modules/index.ts'
import './modules/pages.ts'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import 'katex/dist/katex.min.css'
import App from './App.tsx'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

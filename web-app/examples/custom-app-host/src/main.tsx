import { createRoot } from 'react-dom/client'
import { buildCustomHostState, CustomAppHostDemo } from './App'

const root = document.getElementById('root')

if (root) {
  const state = await buildCustomHostState()
  createRoot(root).render(<CustomAppHostDemo state={state} />)
}

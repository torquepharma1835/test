import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import { initTheme, registerWorker } from './pwa'

initTheme()
createRoot(document.getElementById('root')).render(<App />)
registerWorker()

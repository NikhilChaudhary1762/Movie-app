

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { AuthProvider } from './context/AuthContext.jsx'
import { initDownloads } from './services/offlineDownloads'
import { warmUpServer } from './utils/stream'

// Load the saved downloads list and wake the (sleeping) free server early.
initDownloads()
warmUpServer()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
  </StrictMode>,
)

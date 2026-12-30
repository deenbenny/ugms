import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App.jsx'
import './index.css'
import { startIdleLogout, startAutoRefresh } from './auth'
startIdleLogout()
startAutoRefresh()
ReactDOM.createRoot(document.getElementById('root')).render(<HashRouter><App /></HashRouter>)

// Phone splash screen (markup is in index.html): keep it up for a moment, then fade it out.
const splash = document.getElementById('splash')
if (splash) setTimeout(() => { splash.classList.add('hide'); setTimeout(() => splash.remove(), 400) }, 1600)

if ('serviceWorker' in navigator && location.protocol === 'https:') window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}))

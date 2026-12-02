import { useState, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { Ico, useDialogFocus } from './ui'
import { useInstall, useAppStatus } from './pwa'

/* Native install prompt when available; platform instructions remain available in other browsers. */
export default function Install() {
  const { canPrompt, standalone, platform, install } = useInstall(), [help, setHelp] = useState(false)
  const dialog = useRef(null), close = useCallback(() => setHelp(false), [])
  useDialogFocus(dialog, help, close)
  if (standalone) return null
  const title = platform === 'ios' ? 'Install on your iPhone or iPad' : platform === 'android' ? 'Install on your Android phone' : 'Install on your computer'
  return <>
    <button type="button" className="installbtn" aria-label="Install Torque Sales app" onClick={async () => { if (!canPrompt || await install() === 'unavailable') setHelp(true) }}><Ico n="download" size={16} /><span>Install app</span></button>
    {help && createPortal(<div className="modal install-help" onClick={close}><div ref={dialog} className="mbox" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onClick={e => e.stopPropagation()}>
      <button type="button" className="mclose" onClick={close} aria-label="Close install instructions">×</button>
      <h3>{title}</h3>
      {platform === 'ios' ? <ol className="steps"><li>Open this page in <b>Safari</b> and tap <b>Share</b> (the square with an arrow).</li><li>Tap <b>Add to Home Screen</b>. If shown, leave <b>Open as Web App</b> enabled.</li><li>Tap <b>Add</b>, then open Torque Sales from your home screen.</li></ol>
        : platform === 'android' ? <ol className="steps"><li>Open this website in <b>Chrome</b>.</li><li>Tap the browser’s <b>⋮ menu</b>, then <b>Install app</b> or <b>Add to Home screen</b>.</li><li>Confirm, then open Torque Sales from your app list or home screen.</li></ol>
          : <ol className="steps"><li>Open this website in <b>Microsoft Edge</b> or <b>Google Chrome</b>.</li><li>Click the install icon in the address bar, or open the browser menu and choose <b>Apps → Install this site as an app</b> in Edge, or <b>Cast, save and share → Install page as app</b> in Chrome.</li><li>Confirm, then open Torque Sales from your applications or Windows Start menu.</li></ol>}
    </div></div>, document.body)}
  </>
}

export function AppStatus() {
  const { online, updateReady, update } = useAppStatus()
  if (online && !updateReady) return null
  return <div className="app-status" role="status"><span>{!online ? 'You are offline. Previously saved reports may be available. Reconnect to refresh.' : 'A new version of Torque Sales is ready.'}</span>{online && updateReady && <button type="button" className="act" onClick={update}>Update app</button>}</div>
}

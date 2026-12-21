import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import 'katex/dist/katex.min.css';
import App from './App.tsx';
import {AppErrorBoundary} from './components/AppErrorBoundary';
import {syncSystemFontsRegistry} from './engines/systemFontsEngine';
import {installTabletViewportLock} from './utils/tabletViewportLock';
import './index.css';

// Restore previously loaded laptop fonts before first paint
syncSystemFontsRegistry();

// Prevent native browser whole-UI pinch-zoom & double-tap zoom on Android/iPadOS tablets
installTabletViewportLock();

// Guard against unhandled async errors (e.g. cancelled file reads or quota errors) tearing down the UI
window.addEventListener('unhandledrejection', (event) => {
  console.error('[UnhandledRejection]', event.reason);
});

// Register offline Service Worker only in production builds (never in dev, where a dev SW
// can cause continuous reload loops on laptops, phones, and tablets).
if ('serviceWorker' in navigator) {
  if (import.meta.env.PROD) {
    registerSW({immediate: true});
  } else {
    void navigator.serviceWorker
      .getRegistrations()
      .then((regs) => {
        for (const reg of regs) {
          void reg.unregister();
        }
      })
      .catch(() => {
        // ignore
      });
  }
}

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <App />
  </AppErrorBoundary>
);

import {createRoot} from 'react-dom/client';
import {registerSW} from 'virtual:pwa-register';
import 'katex/dist/katex.min.css';
import App from './App.tsx';
import './index.css';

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

createRoot(document.getElementById('root')!).render(<App />);

import {createRoot} from 'react-dom/client';
import 'katex/dist/katex.min.css';
import App from './App.tsx';
import {AppErrorBoundary} from './components/AppErrorBoundary';
import {LicenseProvider} from './context/LicenseContext';
import {initAppUpdateManager} from './engines/appUpdateEngine';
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

// Register automatic Service Worker updates (checks on open, foreground return, and every 30 min)
initAppUpdateManager();

createRoot(document.getElementById('root')!).render(
  <AppErrorBoundary>
    <LicenseProvider>
      <App />
    </LicenseProvider>
  </AppErrorBoundary>
);

import React, { useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'sonner'
import App from './App'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { QueryProvider } from '@/providers/QueryProvider'
import { signInAddress } from '@/lib/afterSignIn'
import { setOnUnauthorized } from '@/lib/api'
import { useAuthStore } from '@/stores/authStore'
/** Apply persisted light/dark (`data-theme`) before any route; Settings is not mounted on /login. */
import '@/stores/themeStore'
import './styles/globals.css'
import { installStaleChunkReload } from '@/lib/reloadOnStaleChunk'

// A tab opened before a deploy asks for page chunks the new deploy removed: load the new version once.
installStaleChunkReload({
  addEventListener: (type, listener) => window.addEventListener(type, listener),
  reload: () => window.location.reload(),
  storage: (() => { try { return window.sessionStorage; } catch { return null; } })(),
  now: () => Date.now(),
});

// Catch unhandled promise rejections globally — prevents silent failures
window.addEventListener('unhandledrejection', (event) => {
  console.error('[Unhandled Promise Rejection]', event.reason);
});

function AppWithAuthHandler() {
  useEffect(() => {
    setOnUnauthorized(() => {
      if (window.location.pathname === '/login') return; // several calls can fail at once: the first one brought us here
      const signIn = signInAddress(window.location); // read first: signing out already moves the page
      useAuthStore.getState().logout();
      window.location.href = signIn;
    });
  }, []);
  return <App />;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <QueryProvider>
        <BrowserRouter>
          <AppWithAuthHandler />
          <Toaster richColors position="top-right" visibleToasts={3} />
        </BrowserRouter>
      </QueryProvider>
    </ErrorBoundary>
  </React.StrictMode>,
)

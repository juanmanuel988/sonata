import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

declare global {
  interface Window {
    __SONATA_APPLY_SW_UPDATE__?: () => Promise<void>;
    __SONATA_CHECK_SW_UPDATE__?: () => Promise<boolean>;
  }
}

let swRegistrationRef: ServiceWorkerRegistration | null = null;
let hadControllerOnLoad = Boolean(navigator.serviceWorker?.controller);
let updateNotified = false;

function dispatchUpdateAvailable() {
  if (updateNotified) return;
  updateNotified = true;
  window.dispatchEvent(new CustomEvent('sonata-pwa-update-available'));
}

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    dispatchUpdateAvailable();
  },
  onRegisteredSW(_swUrl, registration) {
    if (!registration) return;
    swRegistrationRef = registration;

    window.__SONATA_CHECK_SW_UPDATE__ = async () => {
      try {
        await registration.update();
        if (registration.waiting) {
          dispatchUpdateAvailable();
          return true;
        }
      } catch {
        // ignore offline update checks
      }
      return false;
    };

    window.setInterval(() => {
      registration.update().catch(() => {});
    }, 10 * 60 * 1000);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        registration.update().catch(() => {});
      }
    });
  },
});

// With skipWaiting + autoUpdate, Workbox activates a new SW and fires controllerchange.
// Prompt the user cleanly instead of force-reloading mid-song!
if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (hadControllerOnLoad) {
      dispatchUpdateAvailable();
    } else {
      hadControllerOnLoad = true;
    }
  });
}

window.__SONATA_APPLY_SW_UPDATE__ = async () => {
  try {
    await updateSW(true);
    if (swRegistrationRef?.waiting) {
      swRegistrationRef.waiting.postMessage({ type: 'SKIP_WAITING' });
    }
  } catch {
    // fallback reload below
  }
  window.location.reload();
};

createRoot(document.getElementById('root')!).render(<App />);

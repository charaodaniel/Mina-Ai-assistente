import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

const updateSW = registerSW({
  immediate: true,
  onNeedRefresh() {
    updateSW(true);
  },
});

let isReloading = false;
navigator.serviceWorker?.addEventListener('controllerchange', () => {
  if (!isReloading) {
    isReloading = true;
    window.location.reload();
  }
});

createRoot(document.getElementById('root')!).render(<App />);

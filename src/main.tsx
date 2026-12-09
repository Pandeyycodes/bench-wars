import '@fontsource/kalam/400.css';
import '@fontsource/kalam/700.css';
import '@fontsource/baloo-2/600.css';
import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import App from './App';

// Canvas art draws text with these fonts, so wait for them (max 2.5 s).
async function fontsReady() {
  const loads = ['400 20px Kalam', '700 20px Kalam', '700 20px "Baloo 2"', '800 20px "Baloo 2"'].map((f) => document.fonts.load(f));
  await Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 2500))]);
}

const root = createRoot(document.getElementById('root')!);
root.render(<div className="loading">Opening the classroom…</div>);
fontsReady().then(() => root.render(<App />));

// Ask the browser to keep saved progress (stars, unlocked pens, names, settings)
// instead of clearing it when space runs low or the site isn't visited for a while.
navigator.storage?.persist?.().catch(() => {});

// installable + offline once deployed (not in dev, where it would cache stale modules)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {});
  });
}

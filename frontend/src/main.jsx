import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

/* The opening screen in index.html steps aside once the first page is drawn and, on the home
   page, its photographs are in. It never waits longer than two and a half seconds. */
const boot = document.getElementById('boot');
if (boot) {
  const pause = (ms) => new Promise((done) => window.setTimeout(done, ms));
  const pictures = async () => {
    await document.fonts?.ready;
    while (!document.querySelector('main')) await pause(40);
    const plates = [...document.querySelectorAll('.hero-plate')].map((plate) => plate.style.backgroundImage.slice(5, -2)).filter(Boolean);
    await Promise.all([...new Set(plates)].map((src) => Object.assign(new Image(), { src }).decode().catch(() => {})));
  };
  Promise.all([pause(700), Promise.race([pictures(), pause(2500)])]).then(() => {
    boot.dataset.done = 'true';
    window.setTimeout(() => boot.remove(), 600);
  });
}

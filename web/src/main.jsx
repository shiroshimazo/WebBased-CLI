import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';

const darkMode = window.matchMedia('(prefers-color-scheme: dark)');
const root = createRoot(document.getElementById('root'));
let preference;
try {
  preference = localStorage.getItem('theme');
} catch {
  // Storage may be disabled.
}

function syncTheme() {
  const dark = preference === 'dark' || (preference !== 'light' && darkMode.matches);
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('link[rel="icon"]').href = dark ? '/terminal-logo-light.svg' : '/terminal-logo.svg';
  document.querySelector('meta[name="theme-color"]').content =
    getComputedStyle(document.documentElement).getPropertyValue('--background').trim();
  root.render(<App dark={dark} onToggleTheme={() => selectTheme(dark ? 'light' : 'dark')} />);
}

function selectTheme(theme) {
  preference = theme;
  try {
    localStorage.setItem('theme', theme);
  } catch {
    // Keep the selection for this page when storage is disabled.
  }
  syncTheme();
}

syncTheme();
darkMode.addEventListener('change', syncTheme);

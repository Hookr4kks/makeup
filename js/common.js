import { logout } from './firebase.js';

// Tema claro/escuro, lembrado no navegador.
const KEY = 'vs-theme';
const root = document.documentElement;

function currentTheme() {
  const explicit = root.getAttribute('data-theme');
  if (explicit) return explicit;
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

document.querySelectorAll('[data-theme-toggle]').forEach((button) => {
  button.addEventListener('click', () => {
    const next = currentTheme() === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try {
      localStorage.setItem(KEY, next);
    } catch (error) {
      /* armazenamento indisponível: vale só nesta página */
    }
  });
});

document.querySelectorAll('[data-logout]').forEach((button) => {
  button.addEventListener('click', async () => {
    await logout();
    window.location.href = button.dataset.home || 'index.html';
  });
});

import { onUser } from './firebase.js';

// Mostra ou esconde os itens de menu conforme o cliente está logado.
// data-auth-only: aparece só logado. data-guest-only: aparece só deslogado.
onUser((user) => {
  document.querySelectorAll('[data-auth-only]').forEach((el) => (el.hidden = !user));
  document.querySelectorAll('[data-guest-only]').forEach((el) => (el.hidden = Boolean(user)));
});

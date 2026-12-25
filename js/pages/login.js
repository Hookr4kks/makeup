import '../common.js';
import {
  onUser,
  isAdmin,
  loginWithGoogle,
  loginWithEmail,
  signUpWithEmail,
  resetPassword,
} from '../firebase.js';
import { safeNext } from '../utils.js';

document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));

const returnTo = safeNext(new URLSearchParams(location.search).get('returnTo'), 'index.html');
const form = document.querySelector('[data-login-form]');
const submitBtn = document.querySelector('[data-submit]');
const forgotBtn = document.querySelector('[data-forgot]');
const googleBtn = document.querySelector('[data-google-login]');
const switchBtn = document.querySelector('[data-switch-mode]');
const switchText = document.querySelector('[data-switch-text]');
const eyeBtn = document.querySelector('[data-toggle-password]');
const errorEl = document.querySelector('[data-form-error]');
const statusEl = document.querySelector('[data-login-status]');
const signupFields = [...document.querySelectorAll('[data-signup-only]')];

const EMAIL_FORMAT = /^\S+@\S+\.\S+$/;
let mode = 'login';
// Enquanto a conta está sendo criada, o redirecionamento automático fica suspenso.
let busy = false;

function go(user) {
  location.replace(isAdmin(user) ? 'admin/dashboard.html' : returnTo);
}

function setMode(next) {
  mode = next;
  signupFields.forEach((el) => (el.hidden = next !== 'signup'));
  form.elements.password.autocomplete = next === 'signup' ? 'new-password' : 'current-password';
  submitBtn.textContent = next === 'signup' ? 'Criar conta' : 'Entrar';
  forgotBtn.hidden = next !== 'login';
  switchText.textContent = next === 'signup' ? 'Já tem conta?' : 'Não tem conta?';
  switchBtn.textContent = next === 'signup' ? 'Entrar' : 'Criar conta';
  errorEl.textContent = '';
  statusEl.textContent = '';
}

switchBtn.addEventListener('click', () => setMode(mode === 'login' ? 'signup' : 'login'));

eyeBtn.addEventListener('click', () => {
  const input = form.elements.password;
  const show = input.type === 'password';
  input.type = show ? 'text' : 'password';
  eyeBtn.setAttribute('aria-label', show ? 'Ocultar senha' : 'Mostrar senha');
});

// Quem já está logado é levado para o destino (ou para o painel, se for a administradora).
onUser((user) => {
  if (user && !busy) go(user);
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const name = String(data.get('name') || '').trim().replace(/\s+/g, ' ');
  const email = String(data.get('email') || '').trim();
  const password = String(data.get('password') || '');

  let message = '';
  if (mode === 'signup' && name.length < 2) message = 'Informe seu nome completo.';
  else if (!EMAIL_FORMAT.test(email)) message = 'Informe um e-mail válido.';
  else if (!password) message = 'Informe sua senha.';
  else if (mode === 'signup' && password.length < 6) message = 'A senha precisa ter pelo menos 6 caracteres.';

  if (message) {
    errorEl.textContent = message;
    return;
  }

  busy = true;
  submitBtn.disabled = true;
  errorEl.textContent = '';
  statusEl.textContent = mode === 'signup' ? 'Criando sua conta...' : 'Entrando...';

  try {
    const user = mode === 'signup'
      ? await signUpWithEmail(name, email, password)
      : await loginWithEmail(email, password);
    go(user);
  } catch (error) {
    busy = false;
    submitBtn.disabled = false;
    statusEl.textContent = '';
    errorEl.textContent = error.message;
  }
});

forgotBtn.addEventListener('click', async () => {
  const email = String(form.elements.email.value || '').trim();
  if (!EMAIL_FORMAT.test(email)) {
    errorEl.textContent = 'Digite seu e-mail no campo acima para receber o link.';
    return;
  }
  try {
    await resetPassword(email);
    errorEl.textContent = '';
    statusEl.textContent = 'Se existir uma conta com este e-mail, enviamos um link para criar uma nova senha.';
  } catch (error) {
    errorEl.textContent = error.message;
  }
});

googleBtn.addEventListener('click', async () => {
  googleBtn.disabled = true;
  errorEl.textContent = '';
  statusEl.textContent = 'Abrindo a janela do Google...';
  try {
    await loginWithGoogle();
    statusEl.textContent = 'Entrando...';
  } catch (error) {
    statusEl.textContent =
      error.code === 'auth/popup-closed-by-user' ? 'Login cancelado.' : 'Não foi possível entrar com o Google.';
    googleBtn.disabled = false;
  }
});

import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js';

(function () {
  'use strict';

  var button = document.querySelector('[data-google-login]');
  var status = document.querySelector('[data-login-status]');
  var returnToBox = document.querySelector('[data-return-to]');
  if (!button || !window.APP_CONFIG) return;

  var returnTo = returnToBox ? returnToBox.dataset.returnTo : '';
  var app = initializeApp(window.APP_CONFIG.firebase);
  var auth = getAuth(app);
  var provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  function setStatus(message) {
    status.textContent = message || '';
  }

  button.addEventListener('click', async function () {
    button.disabled = true;
    setStatus('Abrindo o login com Google...');

    try {
      var result = await signInWithPopup(auth, provider);
      var idToken = await result.user.getIdToken();

      var response = await fetch('/auth/session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ idToken: idToken, returnTo: returnTo }),
      });
      var body = await response.json();
      if (!response.ok) throw new Error(body.error || 'Não foi possível entrar.');

      // A sessão passa a ser mantida pelo servidor, então o login do navegador não é necessário.
      await signOut(auth);
      window.location.assign(body.redirectTo);
    } catch (error) {
      var cancelled = error && error.code === 'auth/popup-closed-by-user';
      setStatus(cancelled ? 'Login cancelado. Tente novamente quando quiser.' : error.message || 'Não foi possível entrar.');
      button.disabled = false;
    }
  });
})();

/**
 * Comportamentos compartilhados do layout: menu público, sidebar do painel
 * e alternância de tema (claro/escuro), lembrada no navegador.
 */
(function () {
  'use strict';

  var root = document.documentElement;
  var body = document.body;
  var mobileQuery = window.matchMedia('(max-width: 899px)');
  var darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  var THEME_KEY = 'vs-theme';

  var navToggle = document.querySelector('[data-nav-toggle]');
  if (navToggle) {
    var siteHeader = navToggle.closest('.site-header');
    navToggle.addEventListener('click', function () {
      var isOpen = siteHeader.classList.toggle('is-open');
      navToggle.setAttribute('aria-expanded', String(isOpen));
    });
  }

  var sidebarToggle = document.querySelector('[data-sidebar-toggle]');
  if (sidebarToggle) {
    sidebarToggle.addEventListener('click', function () {
      var stateClass = mobileQuery.matches ? 'is-sidebar-open' : 'is-sidebar-collapsed';
      var isOpen = body.classList.toggle(stateClass);
      sidebarToggle.setAttribute('aria-expanded', String(isOpen));
    });
  }

  function currentTheme() {
    var explicit = root.getAttribute('data-theme');
    if (explicit) return explicit;
    return darkQuery.matches ? 'dark' : 'light';
  }

  document.querySelectorAll('[data-theme-toggle]').forEach(function (button) {
    button.addEventListener('click', function () {
      var next = currentTheme() === 'dark' ? 'light' : 'dark';
      root.setAttribute('data-theme', next);
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch (error) {
        /* armazenamento indisponível: o tema vale só nesta página */
      }
    });
  });
})();

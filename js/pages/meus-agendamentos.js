import '../common.js';
import { onUser, listMyAppointments } from '../firebase.js';
import { apptCard, h } from '../utils.js';

document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));

const statusEl = document.querySelector('[data-list-status]');
const listEl = document.querySelector('[data-my-list]');

function myItem(appt) {
  const card = apptCard(appt);
  card.append(
    h('div', { class: 'appt__actions' },
      h('a', {
        class: 'btn btn--ghost btn--small',
        href: `confirmacao.html?codigo=${encodeURIComponent(appt.id)}`,
        text: 'Ver detalhes',
      }),
    ),
  );
  return card;
}

onUser(async (user) => {
  if (!user) {
    location.replace('login.html?returnTo=meus-agendamentos.html');
    return;
  }

  try {
    const appts = await listMyAppointments(user.uid);
    statusEl.textContent = '';
    listEl.replaceChildren(
      ...(appts.length
        ? appts.map(myItem)
        : [h('p', { class: 'empty', text: 'Você ainda não tem agendamentos.' })]),
    );
  } catch (error) {
    statusEl.textContent = 'Não foi possível carregar seus agendamentos. Atualize a página.';
  }
});

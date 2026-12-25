import '../common.js';
import { STATUS } from '../config.js';
import { onUser, isAdmin, listAppointmentsBetween, countAwaiting } from '../firebase.js';
import { apptCard, h, todayInTZ, addDays } from '../utils.js';

document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));

const statusEl = document.querySelector('[data-admin-status]');
const area = document.querySelector('[data-admin-area]');

const isActive = (appt) => appt.status !== STATUS.CANCELLED;

onUser(async (user) => {
  if (!user) {
    location.replace('../login.html?returnTo=admin/dashboard.html');
    return;
  }
  if (!isAdmin(user)) {
    statusEl.textContent = 'Acesso restrito à administradora.';
    return;
  }

  statusEl.textContent = 'Carregando...';
  try {
    const today = todayInTZ();
    const [todayAppts, weekAppts, awaiting] = await Promise.all([
      listAppointmentsBetween(today, today),
      listAppointmentsBetween(today, addDays(today, 6)),
      countAwaiting(),
    ]);

    document.querySelector('[data-stat-today]').textContent = todayAppts.filter(isActive).length;
    document.querySelector('[data-stat-week]').textContent = weekAppts.filter(isActive).length;
    document.querySelector('[data-stat-awaiting]').textContent = awaiting;

    const upcoming = weekAppts.filter(isActive).slice(0, 10);
    document.querySelector('[data-upcoming]').replaceChildren(
      ...(upcoming.length
        ? upcoming.map((appt) => apptCard(appt))
        : [h('p', { class: 'empty', text: 'Nenhum agendamento nos próximos dias.' })]),
    );

    statusEl.textContent = '';
    area.hidden = false;
  } catch (error) {
    statusEl.textContent = 'Não foi possível carregar os dados. Atualize a página.';
  }
});

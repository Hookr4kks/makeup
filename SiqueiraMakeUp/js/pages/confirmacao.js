import '../common.js';
import { STATUS_LABELS } from '../config.js';
import { onUser, isAdmin, getAppointmentById } from '../firebase.js';
import { formatDateBR, formatPriceBRL, buildIcs } from '../utils.js';

document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));

const code = (new URLSearchParams(location.search).get('codigo') || '').trim().toUpperCase();
const statusText = document.querySelector('[data-confirm-status]');
const card = document.querySelector('[data-confirm-card]');

// Alfabeto sem 0, 1, I e O, igual ao gerador de códigos.
const CODE_FORMAT = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/;

function show(appt) {
  document.querySelector('[data-service]').textContent = appt.serviceName;
  document.querySelector('[data-date]').textContent = formatDateBR(appt.date);
  document.querySelector('[data-time]').textContent = `${appt.startTime} às ${appt.endTime}`;
  document.querySelector('[data-price]').textContent = formatPriceBRL(appt.servicePriceCents);

  const badge = document.querySelector('[data-status]');
  badge.className = `status-badge status-badge--${appt.status}`;
  badge.textContent = STATUS_LABELS[appt.status] || appt.status;

  const ics = document.querySelector('[data-ics]');
  ics.href = URL.createObjectURL(new Blob([buildIcs(appt)], { type: 'text/calendar;charset=utf-8' }));
  ics.download = `agendamento-${appt.id}.ics`;

  statusText.textContent = '';
  card.hidden = false;
}

onUser(async (user) => {
  if (!user) {
    const back = encodeURIComponent(`confirmacao.html?codigo=${code}`);
    location.replace(`login.html?returnTo=${back}`);
    return;
  }

  if (!CODE_FORMAT.test(code)) {
    statusText.textContent = 'Código inválido. Verifique o link ou o código recebido.';
    return;
  }

  try {
    const appt = await getAppointmentById(code);
    // Só o próprio cliente (ou a administradora) enxerga o agendamento.
    if (!appt || (appt.userId !== user.uid && !isAdmin(user))) {
      statusText.textContent = 'Agendamento não encontrado.';
      return;
    }
    show(appt);
  } catch (error) {
    statusText.textContent = 'Agendamento não encontrado.';
  }
});

import '../common.js';
import { STATUS } from '../config.js';
import {
  onUser,
  isAdmin,
  listAppointmentsBetween,
  listEventsBetween,
  changeStatus,
  hideAppointmentForAdmin,
  createManualEvent,
  deleteManualEvent,
} from '../firebase.js';
import { apptCard, h, todayInTZ, addDays, formatDateBR, isValidDate, weekdayOf } from '../utils.js';

document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));

const $ = (selector) => document.querySelector(selector);
const statusEl = $('[data-admin-status]');
const area = $('[data-admin-area]');
const monthTitleEl = $('[data-month-title]');
const gridEl = $('[data-cal-grid]');
const dayTitleEl = $('[data-day-title]');
const dayListEl = $('[data-day-list]');
const dialog = $('[data-event-dialog]');
const eventForm = $('[data-event-form]');
const eventError = $('[data-event-error]');
const saveBtn = $('[data-event-save]');

const TODAY = todayInTZ();
const requested = new URLSearchParams(location.search).get('date');
let selected = isValidDate(requested) ? requested : TODAY;
let viewMonth = selected.slice(0, 7);
let data = { appts: [], events: [] };

const cap = (text) => text.charAt(0).toUpperCase() + text.slice(1);
const monthStart = (ym) => `${ym}-01`;
const firstName = (name) => String(name || '').split(' ')[0];

/** Primeiro domingo visível e 42 dias (6 semanas), para a grade nunca mudar de tamanho. */
function gridRange(ym) {
  const first = monthStart(ym);
  const start = addDays(first, -weekdayOf(first));
  return { start, end: addDays(start, 41) };
}

function shiftMonth(ym, delta) {
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + delta, 1)).toISOString().slice(0, 7);
}

function monthLabel(ym) {
  const label = new Date(`${monthStart(ym)}T12:00:00-03:00`).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });
  return cap(label);
}

function setStatus(message) {
  statusEl.textContent = message;
}

function itemsOn(date) {
  return {
    appts: data.appts.filter((a) => a.date === date),
    events: data.events.filter((e) => e.date === date),
  };
}

async function loadMonth() {
  const { start, end } = gridRange(viewMonth);
  const [appts, events] = await Promise.all([
    listAppointmentsBetween(start, end),
    listEventsBetween(start, end),
  ]);
  data = { appts, events };
}

function renderGrid() {
  monthTitleEl.textContent = monthLabel(viewMonth);
  const { start } = gridRange(viewMonth);
  const cells = [];

  for (let i = 0; i < 42; i++) {
    const date = addDays(start, i);
    const { appts, events } = itemsOn(date);

    const items = [
      ...appts.map((a) => ({ kind: a.status, label: `${a.startTime} ${firstName(a.clientName)}` })),
      ...events.map((e) => ({ kind: 'evento', label: `${e.startTime} ${e.title}` })),
    ].sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));

    const classes = ['cal__day'];
    if (date.slice(0, 7) !== viewMonth) classes.push('is-outside');
    if (date === TODAY) classes.push('is-today');
    if (date === selected) classes.push('is-selected');

    const chips = items.slice(0, 2).map((item) => h('span', { class: `cal__chip cal__chip--${item.kind}`, text: item.label }));
    if (items.length > 2) chips.push(h('span', { class: 'cal__more', text: `+${items.length - 2}` }));
    const dots = items.slice(0, 4).map((item) => h('i', { class: `cal__dot cal__dot--${item.kind}` }));

    cells.push(
      h(
        'button',
        {
          type: 'button',
          class: classes.join(' '),
          'aria-pressed': String(date === selected),
          'aria-label': formatDateBR(date),
          onclick: () => goTo(date, { reload: false }),
        },
        h('span', { class: 'cal__num', text: Number(date.slice(8)) }),
        h('span', { class: 'cal__chips' }, chips),
        h('span', { class: 'cal__dots' }, dots),
      ),
    );
  }

  gridEl.replaceChildren(...cells);
}

function eventItem(ev) {
  return h(
    'article',
    { class: 'day-item' },
    h(
      'div',
      { class: 'day-item__head' },
      h('span', { class: 'day-item__time', text: `${ev.startTime} – ${ev.endTime}` }),
      h('button', { type: 'button', class: 'btn btn--ghost btn--small', text: 'Excluir', onclick: () => removeEvent(ev) }),
    ),
    h('h3', { text: ev.title }),
    ev.notes ? h('p', { text: ev.notes }) : null,
  );
}

/** Cartão do agendamento; cancelados ganham a opção de apagar. */
function appointmentNode(appt) {
  const card = apptCard(appt, onAction);
  if (appt.status === STATUS.CANCELLED) {
    card.append(
      h('div', { class: 'appt__actions' },
        h('button', { type: 'button', class: 'btn btn--ghost btn--small', text: 'Apagar', onclick: () => removeAppointment(appt) }),
      ),
    );
  }
  return card;
}

async function removeAppointment(appt) {
  if (!confirm('Apagar este cancelamento da sua agenda? A cliente continua vendo que ele foi cancelado.')) return;
  setStatus('Apagando...');
  try {
    await hideAppointmentForAdmin(appt);
    setStatus('');
    await refresh();
  } catch (error) {
    setStatus(error.message || 'Não foi possível apagar. Tente novamente.');
  }
}

function renderDay() {
  const weekday = new Date(`${selected}T12:00:00-03:00`).toLocaleDateString('pt-BR', { weekday: 'long' });
  dayTitleEl.textContent = `${cap(weekday)}, ${formatDateBR(selected)}`;

  const { appts, events } = itemsOn(selected);
  const nodes = [...appts.map((a) => appointmentNode(a)), ...events.map(eventItem)];

  dayListEl.replaceChildren(
    ...(nodes.length ? nodes : [h('p', { class: 'empty', text: 'Nenhum compromisso neste dia.' })]),
  );
}

/** Vai para um dia. Com reload false, só redesenha (usado ao clicar numa célula do mesmo mês). */
async function goTo(date, { reload = true } = {}) {
  const monthChanged = date.slice(0, 7) !== viewMonth;
  selected = date;
  viewMonth = date.slice(0, 7);
  history.replaceState(null, '', `agenda.html?date=${date}`);

  if (reload || monthChanged) {
    await refresh();
  } else {
    renderGrid();
    renderDay();
  }
}

async function refresh() {
  await loadMonth();
  renderGrid();
  renderDay();
}

async function onAction(appt, next) {
  if (next === STATUS.CANCELLED && !confirm('Cancelar este agendamento? O horário será liberado.')) return;
  setStatus('Atualizando...');
  try {
    await changeStatus(appt, next);
    setStatus('');
    await refresh();
  } catch (error) {
    setStatus(error.message || 'Não foi possível atualizar. Tente novamente.');
  }
}

async function removeEvent(ev) {
  if (!confirm('Excluir este evento? O horário será liberado.')) return;
  setStatus('Excluindo...');
  try {
    await deleteManualEvent(ev);
    setStatus('');
    await refresh();
  } catch (error) {
    setStatus(error.message || 'Não foi possível excluir. Tente novamente.');
  }
}

// ---------- Navegação ----------

$('[data-prev-month]').addEventListener('click', () => changeMonth(-1));
$('[data-next-month]').addEventListener('click', () => changeMonth(1));
$('[data-today]').addEventListener('click', () => goTo(TODAY));

function changeMonth(delta) {
  viewMonth = shiftMonth(viewMonth, delta);
  const target = viewMonth === TODAY.slice(0, 7) ? TODAY : monthStart(viewMonth);
  goTo(target);
}

// ---------- Novo evento ----------

$('[data-new-event]').addEventListener('click', () => {
  eventForm.reset();
  eventForm.elements.date.value = selected;
  eventForm.elements.startTime.value = '09:00';
  eventForm.elements.endTime.value = '10:00';
  eventError.textContent = '';
  dialog.showModal();
});

$('[data-event-cancel]').addEventListener('click', () => dialog.close());

eventForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const fd = new FormData(eventForm);
  const input = {
    title: String(fd.get('title') || '').trim(),
    date: String(fd.get('date') || ''),
    startTime: String(fd.get('startTime') || ''),
    endTime: String(fd.get('endTime') || ''),
    notes: String(fd.get('notes') || '').trim(),
  };

  saveBtn.disabled = true;
  eventError.textContent = '';
  try {
    await createManualEvent(input);
    dialog.close();
    await goTo(input.date);
  } catch (error) {
    eventError.textContent = error.message || 'Não foi possível salvar o evento.';
  } finally {
    saveBtn.disabled = false;
  }
});

// ---------- Acesso ----------

onUser(async (user) => {
  if (!user) {
    location.replace('../login.html?returnTo=admin/agenda.html');
    return;
  }
  if (!isAdmin(user)) {
    setStatus('Acesso restrito à administradora.');
    return;
  }

  setStatus('Carregando...');
  try {
    await refresh();
    setStatus('');
    area.hidden = false;
  } catch (error) {
    setStatus('Não foi possível carregar a agenda. Atualize a página.');
  }
});

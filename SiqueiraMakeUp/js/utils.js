import { ACTION_LABELS, ALLOWED_TRANSITIONS, STATUS_LABELS } from './config.js';

const TZ = 'America/Sao_Paulo';
// O Brasil não usa horário de verão desde 2019, então o offset é fixo.
const OFFSET = '-03:00';

export function todayInTZ() {
  return new Date().toLocaleDateString('en-CA', { timeZone: TZ });
}

export function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00${OFFSET}`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function toSpDate(date, time) {
  return new Date(`${date}T${time}:00${OFFSET}`);
}

export function weekdayOf(date) {
  return new Date(`${date}T12:00:00${OFFSET}`).getUTCDay();
}

export function addDays(date, days) {
  const d = new Date(`${date}T12:00:00${OFFSET}`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function timeToMinutes(time) {
  const [h, m] = time.split(':').map(Number);
  return h * 60 + m;
}

export function minutesToTime(total) {
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

export function formatDateBR(date) {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

export function formatPriceBRL(cents) {
  if (typeof cents !== 'number') return '—';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
}

export function lockIdsFor(date, startMin, endMin, granularity) {
  const ids = [];
  for (let m = Math.floor(startMin / granularity) * granularity; m < endMin; m += granularity) {
    ids.push(`${date}_${minutesToTime(m).replace(':', '')}`);
  }
  return ids;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateCode(length = 8) {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

/** Aceita só páginas internas .html, para evitar redirecionamento externo. */
export function safeNext(value, fallback) {
  return typeof value === 'string' && /^[a-z0-9/_-]+\.html(\?[^\s]*)?$/i.test(value) ? value : fallback;
}

/** Cria elementos sem innerHTML: h('p', { class: 'x', text: 'oi' }, outroElemento). */
export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'text') el.textContent = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    el.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return el;
}

export function statusBadge(status) {
  return h('span', { class: `status-badge status-badge--${status}`, text: STATUS_LABELS[status] || status });
}

/** Cartão de agendamento. onAction(appointment, nextStatus) é opcional (usado só no painel). */
export function apptCard(appt, onAction) {
  const actions = onAction
    ? (ALLOWED_TRANSITIONS[appt.status] || []).map((next) =>
        h('button', {
          type: 'button',
          class: `btn btn--small ${next === 'cancelado' ? 'btn--ghost' : 'btn--solid'}`,
          text: ACTION_LABELS[next],
          onclick: () => onAction(appt, next),
        }),
      )
    : [];

  return h('article', { class: `appt appt--${appt.status}` },
    h('div', { class: 'appt__time' }, h('strong', { text: appt.startTime }), h('span', { text: appt.endTime })),
    h('div', { class: 'appt__body' },
      h('h3', { text: appt.clientName }),
      h('p', { text: `${appt.serviceName} · ${formatPriceBRL(appt.servicePriceCents)}` }),
      h('p', { class: 'muted', text: `Telefone: ${appt.clientPhone}` }),
      appt.notes ? h('p', { class: 'muted', text: appt.notes }) : null,
      h('div', { class: 'appt__meta' }, statusBadge(appt.status), h('span', { text: formatDateBR(appt.date) })),
    ),
    actions.length ? h('div', { class: 'appt__actions' }, actions) : null,
  );
}

/** Conteúdo de um arquivo .ics para adicionar ao calendário. */
export function buildIcs(appt) {
  const fmt = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const esc = (v) => String(v).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Vivian Siqueira//Agendamentos//PT-BR',
    'BEGIN:VEVENT',
    `UID:${appt.id}@vivian-siqueira`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(toSpDate(appt.date, appt.startTime))}`,
    `DTEND:${fmt(toSpDate(appt.date, appt.endTime))}`,
    `SUMMARY:${esc(`Maquiagem · ${appt.serviceName}`)}`,
    `DESCRIPTION:${esc(`Código da reserva: ${appt.id}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}

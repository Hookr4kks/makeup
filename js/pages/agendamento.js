import '../common.js';
import { BUSINESS } from '../config.js';
import { onUser, listActiveServices, getAvailableSlots, createAppointment } from '../firebase.js';
import { h, todayInTZ, addDays, formatDateBR, formatPriceBRL, isValidDate } from '../utils.js';

document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));

const root = document.querySelector('[data-booking]');
const form = document.querySelector('[data-booking-form]');
const servicesEl = document.querySelector('[data-services]');
const dateInput = document.querySelector('[data-date]');
const slotsEl = document.querySelector('[data-slots]');
const summaryEl = document.querySelector('[data-summary]');
const errorEl = document.querySelector('[data-form-error]');
const statusEl = document.querySelector('[data-booking-status]');
const prevBtn = document.querySelector('[data-prev]');
const nextBtn = document.querySelector('[data-next]');
const submitBtn = document.querySelector('[data-submit]');
const stepEls = [...document.querySelectorAll('[data-step]')];
const indicators = [...document.querySelectorAll('[data-step-indicator]')];

let currentUser = null;
let services = [];
let selectedService = null;
let selectedTime = '';
let step = 1;
let slotsRequest = 0;
let loaded = false;

const setError = (message) => (errorEl.textContent = message);

function readClient() {
  const data = new FormData(form);
  return {
    clientName: String(data.get('clientName') || '').trim().replace(/\s+/g, ' ').slice(0, 80),
    clientPhone: String(data.get('clientPhone') || '').replace(/\D/g, ''),
    notes: String(data.get('notes') || '').trim().slice(0, 400),
  };
}

function validateStep(n) {
  if (n === 1 && !selectedService) return 'Escolha um serviço para continuar.';
  if (n === 2) {
    if (!isValidDate(dateInput.value)) return 'Escolha uma data.';
    if (!selectedTime) return 'Escolha um horário.';
  }
  if (n === 3) {
    const client = readClient();
    if (client.clientName.length < 2) return 'Informe seu nome completo.';
    if (!/^\d{10,11}$/.test(client.clientPhone)) return 'Informe um WhatsApp válido, com DDD.';
  }
  return '';
}

function refreshDateLimits() {
  const today = todayInTZ();
  dateInput.min = today;
  dateInput.max = addDays(today, BUSINESS.maxDaysAhead);
}

function selectTime(time) {
  selectedTime = time;
  slotsEl.querySelectorAll('.slot').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.textContent === time));
  });
  setError('');
}

async function loadSlots() {
  const request = ++slotsRequest;
  const date = dateInput.value;

  if (!selectedService || !isValidDate(date)) {
    slotsEl.replaceChildren(h('p', { class: 'slots__hint', text: 'Escolha uma data para ver os horários disponíveis.' }));
    return;
  }

  slotsEl.replaceChildren(h('p', { class: 'slots__hint', text: 'Buscando horários...' }));
  try {
    const slots = await getAvailableSlots(selectedService, date);
    if (request !== slotsRequest) return;

    // Se o horário escolhido sumiu (outra pessoa reservou), limpa a seleção.
    if (!slots.includes(selectedTime)) selectedTime = '';

    slotsEl.replaceChildren(
      ...(slots.length
        ? slots.map((time) =>
            h('button', {
              type: 'button',
              class: 'slot',
              'aria-pressed': String(time === selectedTime),
              text: time,
              onclick: () => selectTime(time),
            }),
          )
        : [h('p', { class: 'slots__hint', text: 'Nenhum horário disponível nesta data.' })]),
    );
  } catch (error) {
    if (request === slotsRequest) {
      slotsEl.replaceChildren(h('p', { class: 'slots__hint', text: 'Não foi possível carregar os horários. Tente novamente.' }));
    }
  }
}

function renderSummary() {
  const client = readClient();
  const rows = [
    ['Serviço', selectedService.name],
    ['Data', formatDateBR(dateInput.value)],
    ['Horário', selectedTime],
    ['Valor', formatPriceBRL(selectedService.priceCents)],
    ['Nome', client.clientName],
    ['WhatsApp', client.clientPhone],
    ['Observações', client.notes || '—'],
  ];
  summaryEl.replaceChildren(
    ...rows.map(([label, value]) => h('div', {}, h('dt', { text: label }), h('dd', { text: value }))),
  );
}

function goToStep(n) {
  step = n;
  stepEls.forEach((el) => (el.hidden = Number(el.dataset.step) !== n));
  indicators.forEach((el) => {
    const i = Number(el.dataset.stepIndicator);
    el.classList.toggle('is-current', i === n);
    el.classList.toggle('is-done', i < n);
  });
  prevBtn.hidden = n === 1;
  nextBtn.hidden = n === 4;
  submitBtn.hidden = n !== 4;
  setError('');

  if (n === 2) {
    refreshDateLimits();
    loadSlots();
  }
  if (n === 4) renderSummary();
}

function renderServices() {
  servicesEl.replaceChildren(
    ...(services.length
      ? services.map((service) =>
          h('label', { class: 'service-option' },
            h('input', {
              type: 'radio',
              name: 'service',
              value: service.id,
              onchange: () => {
                selectedService = service;
                setError('');
              },
            }),
            h('span', { class: 'service-option__body' },
              h('strong', { text: service.name }),
              h('small', { text: `${service.durationMinutes} min · ${formatPriceBRL(service.priceCents)}` }),
            ),
          ),
        )
      : [h('p', { class: 'slots__hint', text: 'Nenhum serviço disponível no momento.' })]),
  );
}

dateInput.addEventListener('change', () => {
  selectedTime = '';
  loadSlots();
});

nextBtn.addEventListener('click', () => {
  const message = validateStep(step);
  if (message) return setError(message);
  goToStep(step + 1);
});

prevBtn.addEventListener('click', () => goToStep(step - 1));

form.addEventListener('submit', async (event) => {
  event.preventDefault();

  for (const n of [1, 2, 3]) {
    const message = validateStep(n);
    if (message) {
      goToStep(n);
      return setError(message);
    }
  }

  const client = readClient();
  submitBtn.disabled = true;
  setError('');
  statusEl.textContent = 'Enviando seu pedido...';

  try {
    const { code } = await createAppointment(
      currentUser,
      {
        date: dateInput.value,
        time: selectedTime,
        clientName: client.clientName,
        clientPhone: client.clientPhone,
        clientEmail: currentUser.email || '',
        notes: client.notes,
      },
      selectedService,
    );
    location.assign(`confirmacao.html?codigo=${encodeURIComponent(code)}`);
  } catch (error) {
    statusEl.textContent = '';
    setError(error.message || 'Erro inesperado. Tente novamente.');
    submitBtn.disabled = false;
    if (error.code === 'slot-taken') {
      selectedTime = '';
      goToStep(2);
    }
  }
});

// Página exige login. Quem não está logado vai para a tela de entrada e volta depois.
onUser(async (user) => {
  if (!user) {
    location.replace('login.html?returnTo=agendamento.html');
    return;
  }
  currentUser = user;
  root.hidden = false;

  if (loaded) return;
  loaded = true;
  statusEl.textContent = 'Carregando serviços...';
  try {
    services = await listActiveServices();
    renderServices();
    statusEl.textContent = '';
    goToStep(1);
  } catch (error) {
    loaded = false;
    statusEl.textContent = 'Não foi possível carregar os serviços. Atualize a página.';
  }
});

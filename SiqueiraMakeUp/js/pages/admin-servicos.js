import '../common.js';
import { onUser, isAdmin, listAllServices, saveService } from '../firebase.js';
import { h, formatPriceBRL } from '../utils.js';

document.querySelectorAll('[data-year]').forEach((el) => (el.textContent = new Date().getFullYear()));

const statusEl = document.querySelector('[data-admin-status]');
const area = document.querySelector('[data-admin-area]');
const listEl = document.querySelector('[data-service-list]');
const form = document.querySelector('[data-service-form]');
const titleEl = document.querySelector('[data-form-title]');
const saveBtn = document.querySelector('[data-save]');
const cancelBtn = document.querySelector('[data-cancel]');
const errorEl = document.querySelector('[data-form-error]');

let services = [];
let editingId = null;

// Aceita "250", "250,00" e "1.250,50".
function parsePrice(text) {
  const normalized = text.includes(',') ? text.replace(/\./g, '').replace(',', '.') : text;
  const value = Number(normalized);
  return Number.isFinite(value) && value >= 0 ? Math.round(value * 100) : null;
}

function resetForm() {
  editingId = null;
  form.reset();
  form.elements.active.checked = true;
  titleEl.textContent = 'Novo serviço';
  saveBtn.textContent = 'Salvar';
  cancelBtn.hidden = true;
  errorEl.textContent = '';
}

function fillForm(service) {
  editingId = service.id;
  form.elements.name.value = service.name;
  form.elements.description.value = service.description;
  form.elements.durationMinutes.value = service.durationMinutes;
  form.elements.price.value = (service.priceCents / 100).toFixed(2).replace('.', ',');
  form.elements.active.checked = service.active;
  titleEl.textContent = 'Editar serviço';
  saveBtn.textContent = 'Salvar alterações';
  cancelBtn.hidden = false;
  errorEl.textContent = '';
  form.elements.name.focus();
}

async function toggleActive(service) {
  statusEl.textContent = 'Atualizando...';
  try {
    await saveService(service.id, { active: !service.active });
    await load();
    statusEl.textContent = '';
  } catch (error) {
    statusEl.textContent = 'Não foi possível atualizar o serviço. Tente novamente.';
  }
}

function serviceItem(service) {
  return h('article', { class: service.active ? 'appt' : 'appt appt--cancelado' },
    h('div', { class: 'appt__body' },
      h('h3', { text: service.name }),
      h('p', { class: 'muted', text: service.description || 'Sem descrição' }),
      h('div', { class: 'appt__meta' },
        h('span', { text: `${service.durationMinutes} min` }),
        h('strong', { text: formatPriceBRL(service.priceCents) }),
        h('span', {
          class: service.active ? 'status-badge status-badge--confirmado' : 'status-badge status-badge--cancelado',
          text: service.active ? 'Ativo' : 'Inativo',
        }),
      ),
    ),
    h('div', { class: 'appt__actions' },
      h('button', { type: 'button', class: 'btn btn--ghost btn--small', text: 'Editar', onclick: () => fillForm(service) }),
      h('button', {
        type: 'button',
        class: 'btn btn--solid btn--small',
        text: service.active ? 'Desativar' : 'Ativar',
        onclick: () => toggleActive(service),
      }),
    ),
  );
}

function renderList() {
  listEl.replaceChildren(
    ...(services.length
      ? services.map(serviceItem)
      : [h('p', { class: 'empty', text: 'Nenhum serviço cadastrado. Use o formulário ao lado para criar o primeiro.' })]),
  );
}

async function load() {
  services = await listAllServices();
  renderList();
}

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  const data = new FormData(form);
  const name = String(data.get('name') || '').trim().replace(/\s+/g, ' ');
  const description = String(data.get('description') || '').trim().slice(0, 300);
  const durationMinutes = Number(data.get('durationMinutes'));
  const priceCents = parsePrice(String(data.get('price') || '').trim());
  const active = form.elements.active.checked;

  let message = '';
  if (name.length < 2) message = 'Informe o nome do serviço.';
  else if (!Number.isInteger(durationMinutes) || durationMinutes < 5 || durationMinutes > 480) {
    message = 'A duração deve ser entre 5 e 480 minutos.';
  } else if (priceCents === null) message = 'Informe um preço válido, por exemplo 250,00.';

  if (message) {
    errorEl.textContent = message;
    return;
  }

  saveBtn.disabled = true;
  errorEl.textContent = '';
  try {
    await saveService(editingId, { name, description, durationMinutes, priceCents, active });
    resetForm();
    await load();
    statusEl.textContent = 'Serviço salvo.';
  } catch (error) {
    errorEl.textContent = 'Não foi possível salvar. Tente novamente.';
  } finally {
    saveBtn.disabled = false;
  }
});

cancelBtn.addEventListener('click', resetForm);

onUser(async (user) => {
  if (!user) {
    location.replace('../login.html?returnTo=admin/servicos.html');
    return;
  }
  if (!isAdmin(user)) {
    statusEl.textContent = 'Acesso restrito à administradora.';
    return;
  }

  statusEl.textContent = 'Carregando...';
  try {
    await load();
    resetForm();
    statusEl.textContent = '';
    area.hidden = false;
  } catch (error) {
    statusEl.textContent = 'Não foi possível carregar os serviços. Atualize a página.';
  }
});

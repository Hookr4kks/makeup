'use strict';

(function () {
  var form = document.querySelector('[data-booking-form]');
  if (!form) return;

  var steps = Array.prototype.slice.call(form.querySelectorAll('[data-step]'));
  var indicators = Array.prototype.slice.call(document.querySelectorAll('[data-step-indicator]'));
  var dateInput = form.querySelector('input[name="date"]');
  var timeInput = form.querySelector('input[name="time"]');
  var slotsBox = form.querySelector('[data-slots]');
  var summaryBox = form.querySelector('[data-summary]');
  var submitButton = form.querySelector('[data-submit]');
  var nameInput = form.querySelector('input[name="clientName"]');
  var phoneInput = form.querySelector('input[name="clientPhone"]');
  var emailInput = form.querySelector('input[name="clientEmail"]');
  var notesInput = form.querySelector('textarea[name="notes"]');

  var current = 1;
  var selectedService = null;
  var loadedKey = '';

  if (!nameInput.value) nameInput.value = form.dataset.prefillName || '';
  if (!emailInput.value) emailInput.value = form.dataset.prefillEmail || '';

  form.addEventListener('submit', function (event) {
    event.preventDefault();
  });

  function setStepError(step, message) {
    var box = form.querySelector('[data-step="' + step + '"] [data-error]');
    if (!box) return;
    box.textContent = message || '';
    box.hidden = !message;
  }

  function goTo(step) {
    current = step;
    steps.forEach(function (el) {
      el.hidden = Number(el.dataset.step) !== step;
    });
    indicators.forEach(function (el, index) {
      el.classList.toggle('is-current', index + 1 === step);
      el.classList.toggle('is-done', index + 1 < step);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function parseResponse(response) {
    return response.json().then(function (body) {
      if (!response.ok) {
        var error = new Error(body.error || 'Algo deu errado. Tente novamente.');
        error.status = response.status;
        throw error;
      }
      return body;
    });
  }

  function setSlotsMessage(text) {
    var paragraph = document.createElement('p');
    paragraph.className = 'slots__hint';
    paragraph.textContent = text;
    slotsBox.replaceChildren(paragraph);
  }

  function renderSlots(slots) {
    if (!slots.length) {
      setSlotsMessage('Não há horários livres nesse dia. Tente outra data.');
      return;
    }

    var buttons = slots.map(function (time) {
      var button = document.createElement('button');
      button.type = 'button';
      button.className = 'slot';
      button.textContent = time;
      button.setAttribute('aria-pressed', 'false');
      button.addEventListener('click', function () {
        timeInput.value = time;
        slotsBox.querySelectorAll('.slot').forEach(function (other) {
          other.setAttribute('aria-pressed', String(other === button));
        });
        setStepError(2, '');
      });
      return button;
    });

    slotsBox.replaceChildren.apply(slotsBox, buttons);
  }

  function loadSlots() {
    timeInput.value = '';
    loadedKey = '';
    if (!selectedService || !dateInput.value) return;

    var key = selectedService.id + '|' + dateInput.value;
    setSlotsMessage('Carregando horários...');

    var url = '/api/availability?serviceId=' + encodeURIComponent(selectedService.id) +
      '&date=' + encodeURIComponent(dateInput.value);

    fetch(url, { headers: { Accept: 'application/json' } })
      .then(parseResponse)
      .then(function (body) {
        loadedKey = key;
        renderSlots(body.slots || []);
      })
      .catch(function (error) {
        setSlotsMessage(error.message || 'Não foi possível carregar os horários.');
      });
  }

  function validateStep(step) {
    if (step === 1) {
      var chosen = form.querySelector('input[name="serviceId"]:checked');
      if (!chosen) return 'Escolha um serviço para continuar.';
      selectedService = { id: chosen.value, name: chosen.dataset.name, price: chosen.dataset.price, duration: chosen.dataset.duration };
      return '';
    }

    if (step === 2) {
      if (!dateInput.value) return 'Escolha uma data.';
      if (!timeInput.value) return 'Escolha um horário livre.';
      return '';
    }

    if (step === 3) {
      if (nameInput.value.trim().length < 2) return 'Informe seu nome.';
      var digits = phoneInput.value.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 11) return 'Informe um telefone com DDD.';
      if (emailInput.value && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput.value)) return 'Informe um e-mail válido.';
      return '';
    }

    return '';
  }

  function formatDateBR(isoDate) {
    var parts = isoDate.split('-');
    return parts[2] + '/' + parts[1] + '/' + parts[0];
  }

  function buildSummary() {
    var rows = [
      ['Serviço', selectedService.name],
      ['Data', formatDateBR(dateInput.value)],
      ['Horário', timeInput.value],
      ['Cliente', nameInput.value.trim()],
      ['Telefone', phoneInput.value.trim()],
      ['Valor', selectedService.price],
    ];
    if (emailInput.value) rows.push(['E-mail', emailInput.value.trim()]);
    if (notesInput.value.trim()) rows.push(['Observações', notesInput.value.trim()]);

    var items = rows.map(function (row) {
      var wrapper = document.createElement('div');
      var term = document.createElement('dt');
      var value = document.createElement('dd');
      term.textContent = row[0];
      value.textContent = row[1];
      wrapper.append(term, value);
      return wrapper;
    });

    summaryBox.replaceChildren.apply(summaryBox, items);
  }

  form.addEventListener('click', function (event) {
    var prev = event.target.closest('[data-prev]');
    var next = event.target.closest('[data-next]');

    if (prev) {
      setStepError(current, '');
      goTo(current - 1);
      return;
    }

    if (!next) return;

    var message = validateStep(current);
    setStepError(current, message);
    if (message) return;

    if (current === 1 && dateInput.value && loadedKey !== selectedService.id + '|' + dateInput.value) {
      loadSlots();
    }

    if (current === 3) buildSummary();

    goTo(current + 1);
  });

  dateInput.addEventListener('change', function () {
    setStepError(2, '');
    loadSlots();
  });

  submitButton.addEventListener('click', function () {
    submitButton.disabled = true;
    setStepError(4, '');

    var payload = {
      serviceId: selectedService.id,
      date: dateInput.value,
      time: timeInput.value,
      clientName: nameInput.value.trim(),
      clientPhone: phoneInput.value.trim(),
      clientEmail: emailInput.value.trim(),
      notes: notesInput.value.trim(),
    };

    fetch('/api/appointments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(parseResponse)
      .then(function (body) {
        window.location.assign(body.redirectTo);
      })
      .catch(function (error) {
        submitButton.disabled = false;
        setStepError(4, error.message);
        if (error.status === 409) {
          goTo(2);
          loadSlots();
        }
      });
  });
})();

'use strict';

(function () {
  var list = document.querySelector('[data-agenda-list]');
  if (!list) return;

  list.addEventListener('click', function (event) {
    var button = event.target.closest('[data-status-action]');
    if (!button) return;

    var status = button.dataset.status;
    var id = button.dataset.id;

    if (status === 'cancelado' && !window.confirm('Cancelar este agendamento? O horário será liberado.')) {
      return;
    }

    button.disabled = true;

    fetch('/admin/api/appointments/' + encodeURIComponent(id) + '/status', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ status: status }),
    })
      .then(function (response) {
        return response.json().then(function (body) {
          if (!response.ok) throw new Error(body.error || 'Não foi possível atualizar o agendamento.');
          return body;
        });
      })
      .then(function () {
        window.location.reload();
      })
      .catch(function (error) {
        button.disabled = false;
        window.alert(error.message);
      });
  });
})();

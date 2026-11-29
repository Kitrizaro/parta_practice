/* Used by the separate facilitator window. The game supplies its own persistence adapter. */
(function (root) {
  'use strict';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, ch =>
    ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[ch]));
  const group = grade => grade <= 2 ? '1–2 классы' : grade <= 4 ? '3–4 классы' : '5–6 классы';
  const date = new Intl.DateTimeFormat('ru-RU', {dateStyle: 'short', timeStyle: 'short'});

  function studioOutcomes(blocks = []) {
    const totals = {solved: 0, hinted: 0, assisted: 0, skipped: 0, unmarked: 0};
    for (const block of blocks) {
      for (const {record} of block?.trials || []) {
        if (!record) continue;
        if (record.status === 'done') totals[record.hints || record.childHints ? 'hinted' : 'solved']++;
        else if (record.status === 'skipped') totals[record.assisted ? 'assisted' : 'skipped']++;
        else if (record.status === 'unmarked') totals.unmarked++;
      }
    }
    return totals;
  }

  function attach(doc, host) {
    const dialog = doc.createElement('dialog');
    dialog.className = 'meeting-dialog';
    dialog.setAttribute('aria-labelledby', 'meeting-title');
    dialog.innerHTML = '<header><h2 id="meeting-title"></h2><button type="button" class="coach-button small" data-private="close">Закрыть</button></header><div class="meeting-content"></div><p class="meeting-notice" role="status"></p>';
    doc.body.append(dialog);
    const title = dialog.querySelector('h2');
    const content = dialog.querySelector('.meeting-content');
    const notice = dialog.querySelector('[role="status"]');

    function show(titleText, html) {
      title.textContent = titleText;
      content.innerHTML = html;
      notice.textContent = '';
      if (!dialog.open) dialog.showModal();
      content.scrollTop = 0;
      const focus = content.querySelector('[data-autofocus]') || dialog.querySelector('[data-private="close"]');
      focus.focus({preventScroll: true});
    }
    function list(message = '') {
      const current = host.current();
      const others = host.list().filter(item => item.id !== current.id);
      const rows = others.map(item => {
        const stamp = new Date(item.updated || item.created);
        const when = Number.isNaN(stamp.getTime()) ? '' : ' · ' + date.format(stamp);
        return '<li><div><strong>' + escape(item.label) + '</strong><small>' + group(item.grade) + when +
          '</small></div><button type="button" class="coach-button small" data-private="restore" data-id="' + escape(item.id) + '" aria-label="Открыть ' + escape(item.label) + '">Открыть</button></li>';
      }).join('');
      show('Встречи', '<section class="meeting-current"><div><small>Сейчас на экране</small><h3>' +
        escape(current.demo ? 'Свободная игра' : current.label) + '</h3><p>' + group(current.grade) + '</p></div>' +
        (current.demo ? '' : '<button type="button" class="coach-button small" data-private="rename">Переименовать</button>') +
        '</section><div class="meeting-toolbar"><button type="button" class="coach-button primary" data-private="new">Новая встреча</button>' +
        '<button type="button" class="coach-button" data-private="results">Итоги</button><button type="button" class="coach-button" data-private="guide">Как провести</button>' +
        '<button type="button" class="coach-button" data-private="methods">Основа игр</button></div>' +
        (host.canExportGame() ? '<div class="meeting-toolbar"><button type="button" class="coach-button" data-private="export-game">Скачать отчёт по открытой игре</button></div>' : '') +
        '<h3>Сохранённые встречи</h3>'  + (rows ? '<ul class="meeting-list">' + rows + '</ul>' : '<p>Других сохранённых встреч пока нет.</p>'));
      notice.textContent = message;
    }
    function form(mode) {
      const current = host.current(), creating = mode === 'new';
      const options = [1,3,5].map(grade => '<option value="' + grade + '"' +
        (group(current.grade) === group(grade) ? ' selected' : '') + '>' + group(grade) + '</option>').join('');
      show(creating ? 'Новая встреча' : 'Название встречи',
        '<form data-meeting-form="' + mode + '"><label>Название без персональных данных<input name="label" data-autofocus maxlength="70" required autocomplete="off" placeholder="Например, утренняя группа" value="' +
        escape(creating ? '' : current.label) + '"></label>' +
        (creating ? '<label>Возрастная группа<select name="grade">' + options + '</select></label>' +
          '<p>После создания игровая вкладка откроет выбор приключения для этой группы.</p>' : '') +
        '<div class="meeting-toolbar"><button class="coach-button primary" type="submit">' +
        (creating ? 'Создать встречу' : 'Сохранить') + '</button><button type="button" class="coach-button" data-private="list">Назад</button></div></form>');
    }
    dialog.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      const action = button.dataset.private;
      if (!action && !button.dataset.action) return;
      event.preventDefault();
      if (action === 'close') dialog.close();
      else if (action === 'list') list();
      else if (action === 'new' || action === 'rename') form(action);
      else if (action === 'restore') {
        try { host.restore(button.dataset.id); list('Встреча открыта.'); }
        catch (error) { notice.textContent = error.message; }
      } else host.action(action || button.dataset.action, dialog);
    });
    dialog.addEventListener('submit', event => {
      const form = event.target;
      if (!form.dataset.meetingForm) return;
      event.preventDefault();
      const label = form.elements.label.value.trim().slice(0, 70);
      if (!label) {
        notice.textContent = 'Введите название встречи.';
        form.elements.label.focus();
        return;
      }
      try {
        if (form.dataset.meetingForm === 'new') host.create(label, Number(form.elements.grade.value));
        else host.rename(label);
        list(host.saved() ? 'Изменения сохранены.' : 'Встреча доступна только до закрытия вкладки. Сохраните отчёт.');
      } catch (error) { notice.textContent = error.message; }
    });
    for (const eventName of ['input','change']) {
      dialog.addEventListener(eventName, event => host.note(event.target, eventName));
    }
    return {list, show};
  }
  const api = {attach, studioOutcomes};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PartaMeetingTools = api;
})(typeof window === 'undefined' ? null : window);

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

  function attach(doc, host, getConversation = () => '') {
    const dialog = doc.createElement('dialog');
    dialog.className = 'meeting-dialog';
    dialog.setAttribute('aria-labelledby', 'meeting-title');
    dialog.innerHTML = '<header><h2 id="meeting-title"></h2><button type="button" class="coach-button small" data-private="close">Закрыть</button></header><div class="meeting-content"></div><p class="meeting-notice" role="status"></p>';
    doc.body.append(dialog);
    const title = dialog.querySelector('h2');
    const content = dialog.querySelector('.meeting-content');
    const notice = dialog.querySelector('[role="status"]');

    function show(titleText, html, wide = false) {
      dialog.classList.toggle('meeting-dialog--wide', wide);
      title.textContent = titleText;
      content.innerHTML = html;
      notice.textContent = '';
      if (!dialog.open) dialog.showModal();
      dialog.scrollTop = 0;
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
      const start = host.groups.map(({grade, label}) =>
        '<button type="button" class="coach-button" data-private="begin" data-grade="' + grade + '">' +
        'Новая встреча · ' + escape(label) + '</button>').join('');
      show('Встречи', '<section class="meeting-current"><div><small>Сейчас на экране</small><h3>' +
        escape(current.demo ? 'Свободная игра' : current.label) + '</h3><p>' + group(current.grade) + '</p></div></section>' +
        '<div class="meeting-toolbar">' + start + '</div>' +
        (getConversation() ? '<button type="button" class="coach-button" data-private="conversation">Сценарий беседы после игры</button>' : '') +
        '<h3>Сохранённые встречи</h3>' + (rows ? '<ul class="meeting-list">' + rows + '</ul>' : '<p>Других сохранённых встреч пока нет.</p>'));
      notice.textContent = message;
    }
    dialog.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button) return;
      const action = button.dataset.private;
      if (!action && !button.dataset.action) return;
      event.preventDefault();
      try {
        if (action === 'close') dialog.close();
        else if (action === 'conversation') {
          const markup = getConversation();
          if (markup) show('Сценарий беседы', markup);
        } else if (action === 'restore') {
          host.restore(button.dataset.id);
          dialog.close();
        } else if (action === 'begin') {
          host.begin(Number(button.dataset.grade));
          dialog.close();
        } else host.action(action || button.dataset.action, dialog);
      } catch (error) {
        notice.textContent = error.message;
      }
    });
    function closeDetails() {
      if (dialog.open && dialog.classList.contains('meeting-dialog--wide')) dialog.close();
    }

    return {list, show, closeDetails};
  }
  const api = {attach, group, studioOutcomes};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PartaMeetingTools = api;
})(typeof window === 'undefined' ? null : window);

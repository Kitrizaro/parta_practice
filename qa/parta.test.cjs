'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {randomUUID} = require('node:crypto');
const meetingTools = require('../facilitator/meetings.js');
const coachScript = require('../facilitator/script.js');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
const appSource = scripts.find(([, , source]) => source.includes('function renderHome()'))[2];
const prefix = 'parta_discovery_v5_';

// The fixture records markup and registered events. Layout and focus geometry require a browser.
class Element {
  constructor(doc, name) {
    this.doc = doc;
    this.name = name;
    this.dataset = {};
    this.style = {setProperty() {}, removeProperty() {}};
    this.classList = {add() {}, remove() {}, toggle() {}, contains() { return false; }};
    this.listeners = {};
    this.open = false;
  }
  set innerHTML(value) { this.markup = value; this.doc.writes.push([this.name, value]); }
  get innerHTML() { return this.markup || ''; }
  addEventListener(type, callback) { (this.listeners[type] ||= []).push(callback); }
  emit(type, target) {
    for (const listener of this.listeners[type] || []) listener({target, preventDefault() {}});
  }
  querySelector(selector) { return this.doc.querySelector(selector); }
  querySelectorAll() { return []; }
  closest() { return this; }
  insertAdjacentHTML(where, html) { this.doc.writes.push([where, html]); }
  append() {}
  replaceChildren() {}
  remove() {}
  focus() {}
  setAttribute() {}
  removeAttribute() {}
  showModal() { this.open = true; }
  close() { this.open = false; }
}

function documentFixture() {
  const doc = {
    nodes:new Map(), writes:[], listeners:{},
    addEventListener(type, callback) { (this.listeners[type] ||= []).push(callback); },
    emit(type) { for (const callback of this.listeners[type] || []) callback(); },
    createElement(name) {
      const elem = new Element(this, name);
      this.nodes.set(name, elem);
      return elem;
    },
    querySelector(name) {
      if (name === 'iframe') return null;
      if (!this.nodes.has(name)) this.nodes.set(name, new Element(this, name));
      return this.nodes.get(name);
    },
    querySelectorAll() { return []; },
    getElementById(id) { return this.querySelector('#' + id); }
  };
  doc.documentElement = doc.querySelector('html');
  doc.body = doc.querySelector('body');
  doc.head = doc.querySelector('head');
  doc.baseURI = 'https://example.test/parta/index.html';
  return doc;
}
function gameTemplate(name) {
  const declaration = appSource.split('const ' + name + '=')[1];
  assert.ok(declaration, name);
  return JSON.parse(declaration.slice(0, declaration.indexOf(';\n')));
}
function storageFixture() {
  const values = new Map();
  return {
    get length() { return values.size; },
    key: i => [...values.keys()][i] ?? null,
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}
function boot(localStorage = storageFixture(), sessionStorage = storageFixture(), serverEnabled = false) {
  const doc = documentFixture();
  doc.getElementById('parta-fixed-taskbank-v18').textContent = scripts.find(([_, attrs]) => attrs.includes('application/json'))[2];
  const api = {document:doc, localStorage, sessionStorage, crypto:{randomUUID}, location:{hash:''},
    PartaMeetingTools:meetingTools, PartaCoachScript:coachScript, matchMedia:() => ({matches:false, addEventListener() {}}),
    addEventListener() {}, setInterval() {}, setTimeout() {}, clearInterval() {}, clearTimeout() {},
    requestAnimationFrame() {}, scrollTo() {}, MutationObserver:class { observe() {} },
    Image:class {}, structuredClone, performance, URL, Blob};
  api.window = api;
  const context = vm.createContext(api);
  for (const [, attrs, source] of scripts) {
    if (attrs.includes('application/json') || attrs.includes('src=') || !source.trim()) continue;
    if (source === appSource) {
      // Expose only to this isolated test realm. The shipped application has no testing API.
      const instrumented = (serverEnabled ? source.replace('const SERVER56_ENABLED = false;', 'const SERVER56_ENABLED = true;') : source)
        .replace('window.PARTA_CABIN48=', `window.cabinFixture = {
          cabinPlaces37,
          cabinStages: grade => BANK[grade].memory,
          cabinMarkup(t, phase, selection = []) {
            const previous = active;
            active = {phase, selection};
            try {return SCENES.memory(t);} finally {active = previous;}
          }
        };
        window.PARTA_CABIN48=`)
        .replace('  window.PartaFacilitator = {open,', `  window.coachFixture = {
          content(info) { commands = []; return {markup:content(info), key:keyMarkup(info), commands}; }, meetingOverview, conversationMarkup, notesForRoute, notesMarkup
        };
        window.PartaFacilitator = {open,`);
      const end = instrumented.lastIndexOf('})();');
      vm.runInContext(instrumented.slice(0,end) +
        'window.testBridge = {host:facilitatorMeetings, renderHome, save, studioResults, lobbyHeader, islandToolbar, ...window.cabinFixture};\n' +
        instrumented.slice(end), context, {filename:'index.main.js'});
      break;
    }
    vm.runInContext(source, context);
  }
  return {doc, api, ...api.testBridge, localStorage, sessionStorage};
}

test('Экран клиента и пульт изолированы при создании, отмене и смене встречи', () => {
  const game = boot();
  const {host, doc, localStorage, sessionStorage} = game;
  assert.equal(host.current().demo, true);
  assert.equal(host.list().length, 0);
  const teacher = documentFixture();
  const privateWindow = {document:teacher, focus() {}, requestAnimationFrame() {}, addEventListener() {},
    ResizeObserver:class { observe() {} }};
  teacher.defaultView = privateWindow;
  teacher.querySelector('.coach-frame').contentDocument = documentFixture();
  game.api.open = () => null;
  assert.equal(game.api.PartaFacilitator.open(), false);
  assert.equal(teacher.nodes.has('dialog'), false);
  game.api.open = () => privateWindow;
  assert.equal(game.api.PartaFacilitator.open(), true);
  teacher.querySelector('[data-meetings]').onclick();
  const dialog = teacher.nodes.get('dialog');
  assert.equal(dialog.open, true);
  const teacherMarkup = () => teacher.querySelector('.meeting-content').innerHTML;
  const click = (name, data = {}) => dialog.emit('click', {dataset:{private:name, ...data}, closest() {return this;}});
  assert.deepEqual(Array.from(teacherMarkup().matchAll(/data-private="begin" data-grade="(\d+)"/g), match => match[1]), ['1','3']);
  for (const group of ['1–2 классы','3–4 классы']) assert.ok(teacherMarkup().includes('Новая встреча · ' + group));
  assert.doesNotMatch(teacherMarkup(), /5–6 классы|<input|<select|<textarea|<details|Скачать/);
  click('close');
  assert.equal(dialog.open, false);
  assert.equal(host.list().length, 0);
  teacher.querySelector('[data-meetings]').onclick();
  click('begin', {grade:'5'});
  assert.equal(host.current().demo, true);
  const frame = doc.createElement('iframe');
  const gameElement = doc.querySelector('#game');
  const query = gameElement.querySelector.bind(gameElement);
  gameElement.querySelector = selector => selector === 'iframe' ? frame : query(selector);
  click('begin', {grade:'3'});
  assert.equal(dialog.open, false);
  assert.match(frame.srcdoc, /PARTA_STUDIO_BOOT/);
  assert.equal(host.current().grade, 3);
  assert.match(host.current().label, /^Встреча · /);
  const first = host.current().id;
  host.note({dataset:{axis:'school'}, value:'Приватная заметка А'}, 'input');
  gameElement.querySelector = query;
  host.create('Закрытая группа <Б>', 1);
  const second = host.current().id;
  assert.notEqual(first, second);
  assert.deepEqual(Object.keys(host.current().notes), []);
  teacher.querySelector('[data-meetings]').onclick();
  assert.match(teacherMarkup(), /Закрытая группа &lt;Б&gt;/);
  click('restore', {id:first});
  assert.equal(host.current().id, first);
  assert.equal(host.current().notes.school.text, 'Приватная заметка А');
  assert.equal(JSON.parse(localStorage.getItem(prefix + second)).label, 'Закрытая группа <Б>');
  const reload = boot(localStorage, sessionStorage);
  assert.equal(reload.host.current().id, first);
  assert.equal(boot(localStorage).host.current().demo, true);
  assert.equal(host.list().length, 2);
  const legacy = {id:'legacy-v89', label:'Архив v89', grade:4, load:1, created:'2025-01-01T10:00:00Z',
    updated:'2025-01-01T10:00:00Z', runs:[], notes:{school:{text:'Из прежней версии'}}, context:[]};
  localStorage.setItem(prefix + legacy.id, JSON.stringify(legacy));
  teacher.querySelector('[data-meetings]').onclick();
  click('restore', {id:legacy.id});
  assert.equal(host.current().notes.school.text, 'Из прежней версии');
  host.create('', 1);
  const client = doc.writes.map(([, markup]) => markup).join('\n');
  for (const name of ['Тайна бухты', 'Киностудия']) assert.ok(client.includes(name), name);
  assert.doesNotMatch(client, /Сервер чудит|Закрытая группа|Приватная заметка|Группа младших|Из прежней версии|Новая встреча|Создать встречу|Настроить встречу|Карта навыков|Как провести|История встреч|ОБНОВЛЁННАЯ СБОРКА/i);
  assert.doesNotMatch(appSource, /<button\b[^>]*data-action="(?:new-session|load-session|setup|history)"/);
  assert.ok(!doc.nodes.has('dialog'), 'private dialog was mounted in the game document');
  assert.match(fs.readFileSync(path.join(root,'methodist.html'),'utf8'), /index\.html#methodist/);
  const film = gameTemplate('STUDIO_TEMPLATE');
  const server = gameTemplate('SERVER56_TEMPLATE');
  for (const template of [film,server]) {
    assert.doesNotMatch(template, /data-(?:action|do)="(?:new-session|load-session|history|setup)"/);
    const header = template.split('function header() {')[1].split('\n  }')[0];
    assert.doesNotMatch(header, /['"]coach['"]/);
  }
  assert.doesNotMatch(server, /action\('Скачать отчёт','restart-download'/);
});

test('Выключенный маршрут 5–6 сохраняет старые встречи и возвращается одним переключателем', () => {
  const local = storageFixture();
  const tab = storageFixture();
  const record = {id:'server', grade:5, label:'Сохранённая смена', runs:[], notes:{}, server56:{5:{index:2}}};
  const saved = JSON.stringify(record);
  local.setItem(prefix + record.id, saved);
  tab.setItem(prefix + 'active', record.id);
  const hidden = boot(local, tab);
  assert.equal(hidden.host.current().demo, true);
  assert.equal(hidden.host.list().length, 0);
  assert.throws(() => hidden.host.restore(record.id), /временно недоступна/);
  assert.equal(local.getItem(prefix + record.id), saved);
  const enabled = boot(local, tab, true);
  assert.equal(enabled.host.list()[0].id, record.id);
  enabled.host.restore(record.id);
  assert.equal(enabled.host.current().server56[5].index, 2);
});

test('Итоги киностудии различают решение, подсказку, разбор, пропуск и дубль без отметки', () => {
  const game = boot();
  game.host.create('Проверка итогов', 3);
  const blank = () => ({record:{status:'new'}, game:{}});
  const blocks = Array.from({length:6}, () => ({trials:Array.from({length:3}, blank)}));
  const records = blocks.flatMap(block => block.trials.map(entry => entry.record));
  const statuses = [{status:'done'}, {status:'done', childHints:1}, {status:'skipped', assisted:true},
    {status:'skipped'}, {status:'unmarked'}, {status:'working'}, {status:'done', hints:2}];
  statuses.forEach((item, index) => Object.assign(records[index], item));
  const data = {studioLaunchRevision:1, contentRevision50:2, studioTrialRevision:9, blocks};
  game.host.current().studio34 = {shared:data, solo:{0:{blocks:Array.from({length:6}, () => ({
    trials:Array.from({length:3}, () => ({record:{status:'done'}}))}))}}};
  let output;
  game.api.PartaFacilitator.showInfo = (title, markup) => {output = {title, markup};};
  game.studioResults();
  assert.equal(output.title, 'Итоги киностудии');
  assert.match(output.markup, /<progress value="6" max="18"/);
  for (const expected of ['Самостоятельно — 1','С подсказкой — 2','С разбором — 1','Пропущено — 1','Без отметки — 1']) {
    assert.ok(output.markup.includes(expected), expected);
  }
  records.forEach(record => {record.status = 'skipped'; record.assisted = false;});
  game.studioResults();
  assert.match(output.markup, /Пропущено — 18/);
  assert.doesNotMatch(output.markup, /Самостоятельно —|С подсказкой —/);
  const studio = gameTemplate('STUDIO_TEMPLATE');
  const finish = studio.slice(studio.indexOf('  function renderFinish()'), studio.indexOf('  function solutionText('));
  const view = {app:{}, state:{blocks}, totalTrials:18, stageIndices:[0,1,2,3,4,5], finishedCount:() => 18,
    ASSETS:{premiereScene:'scene.webp'}, header:() => '', btn:() => '', soloStage:null};
  vm.runInNewContext(finish + '\nrenderFinish();', view);
  assert.match(view.app.innerHTML, /Фильм готов/);
  assert.doesNotMatch(view.app.innerHTML, /Решено заданий|Подсказки|Процент/);
  records.forEach(record => {record.status = 'new';});
  game.studioResults();
  assert.match(output.markup, /<progress value="0" max="18"/);
  assert.match(output.markup, /Завершённых дублей пока нет/);
  assert.ok(!game.doc.writes.some(([,text]) => text.includes('Итоги киностудии')));
});

test('Полный экран синхронизирует главное меню, карту и игры во вложенных документах', async () => {
  const app = boot();
  const controls = [app.doc, documentFixture(), documentFixture()].map(doc => {
    const button = doc.createElement('button');
    const attrs = new Map([['aria-pressed', 'false']]);
    button.getAttribute = key => attrs.get(key);
    button.setAttribute = (key, value) => attrs.set(key, value);
    doc.querySelectorAll = selector => selector === 'button.fullscreen-button' ? [button] : [];
    return {doc, button, attrs};
  });
  app.doc.querySelector('#game').querySelectorAll = () => controls.slice(1).map(({doc}) => ({contentDocument:doc}));

  assert.match(app.islandToolbar(), /aria-label="На весь экран"[^>]*aria-pressed="false"[^]*M8 3H3v5/);

  app.doc.documentElement.requestFullscreen = () => { app.doc.fullscreenElement = app.doc.documentElement; };
  await app.api.PartaFullscreen.toggle();
  for (const {button,attrs} of controls) {
    assert.equal(attrs.get('aria-label'), 'Выйти из полного экрана');
    assert.equal(attrs.get('aria-pressed'), 'true');
    assert.match(button.innerHTML, /M3 8h5V3/);
  }
  assert.match(app.islandToolbar(), /aria-label="Выйти из полного экрана"[^>]*aria-pressed="true"[^]*M3 8h5V3/);
  assert.match(app.lobbyHeader(app.api.PartaEngine.WORLDS[0]), /aria-label="Выйти из полного экрана"/);

  app.doc.fullscreenElement = null;
  app.doc.emit('fullscreenchange');
  for (const {button,attrs} of controls) {
    assert.equal(attrs.get('aria-label'), 'На весь экран');
    assert.equal(attrs.get('aria-pressed'), 'false');
    assert.match(button.innerHTML, /M8 3H3v5/);
  }
});

test('Кнопки полноэкранного режима, пульта и темы скрыты только в увеличенных заданиях', () => {
  const {api} = boot();
  const stub = () => '';
  const common = {fullscreen:api.PartaFullscreen, facilitator:api.PartaFacilitator, clockMarkup:stub};
  const studio = gameTemplate('STUDIO_TEMPLATE');
  const server = gameTemplate('SERVER56_TEMPLATE');
  const renderHeader = (template, state) => {
    const header = template.match(/^  function header\(\) \{[^]*?^  \}/m)[0];
    return vm.runInNewContext(header + '\nheader();', {...common, ...state});
  };
  const studioOptions = {btn:stub, iconButton:stub, uiIcon:stub, soloStage:null, finishedCount:() => 0, totalTrials:18, ASSETS:{logo:''}};
  for (const screen of ['home','game']) {
    assertToolbar(renderHeader(studio, {...studioOptions, state:{screen}, boardExpanded62:false}));
  }
  const toolbarButtons = /data-(?:action|do)="(?:fullscreen|coach|theme)"/;
  assert.doesNotMatch(renderHeader(studio, {...studioOptions, state:{screen:'game'}, boardExpanded62:true}), toolbarButtons);
  const pirateTools = appSource.match(/const gameTools = ([^\n]+);/)[1];
  assertToolbar(vm.runInNewContext(pirateTools, {active:{boardExpanded62:false}, gameToolButtons:api.PartaFacilitator.toolbar}));
  assert.equal(vm.runInNewContext(pirateTools, {active:{boardExpanded62:true}}), '');
  const studioZoom = studio.match(/^function boardZoomButton62\([^]*?^\}/m)[0];
  const studioFocus = studio.match(/^  function focusBoard78\([^]*?^  \}/m)[0];
  for (const type of ['riddle','route','strategy','cast']) {
    const markup = vm.runInNewContext(studioZoom + '\n' + studioFocus + '\nfocusBoard78({type, rules:[]}, {});',
      {type, running:false, esc:String, rec:stub, riddleBoard:stub, routeBoard:stub, strategyBoard:stub, board:stub});
    assert.doesNotMatch(markup, toolbarButtons);
    assert.equal((markup.match(/data-action="zoom-board62"/g) || []).length, 1);
    assert.match(markup, /aria-label="Уменьшить игровое поле"/);
  }
  const serverOptions = {action:stub, iconAction:stub, glyph:stub, solo48:null, scopeTotal48:18, done:() => 0, boot:{logo:''}, lessonOpen48:false, state:{view:'task', index:1}, theme:'dark'};
  for (const screen of ['map','route']) {
    assertToolbar(renderHeader(server, {...serverOptions, screen, boardExpanded62:false}));
  }
  assert.doesNotMatch(renderHeader(server, {...serverOptions, screen:'route', boardExpanded62:true}), toolbarButtons);
  assert.doesNotMatch(html, /SpeechSynthesisUtterance|speechSynthesis|data-action="speak"|data-rik51="read"/);
});

test('Увеличенные задачи «Ход наперёд» используют те же варианты и обратную связь', () => {
  const template = gameTemplate('STUDIO_TEMPLATE');
  assert.match(template, /dialog\.focus-strategy79 \.strategy-content\{align-items:start;align-content:start\}/);
  const strategyBoard = template.match(/^  function strategyBoard\([^]*?^  \}/m)[0];
  const assets = new Proxy({}, {get: (_target, key) => '/assets/' + key + '.webp'});
  const helpers = {
    ASSETS:{strategy:assets, ui78:assets}, esc:String, lastTrialAnswer:r => r.last,
    terminal:r => r.status === 'done',
    btn:(content, action, classes, attrs) => '<button class="' + classes + '" data-action="' + action + '" ' + attrs + '>' + content + '</button>'
  };
  const choicesFrom = markup => markup.match(/<div class="strategy-options"[^>]*>(.*?)<\/div>/)[1];
  for (const art of ['frames','projector','envelopes']) {
    const choices = Object.fromEntries(['one','two','three'].map((key,i) => [key,{label:'Вариант ' + (i+1)}]));
    const task = {art, choices, title:'Задача', condition:'Условие', question:'Какой вариант выбрать?'};
    const record = {status:'open', last:{correct:false, answer:choices.one.label}};
    const scope = {...helpers, task, record};
    const normal = vm.runInNewContext(strategyBoard + '\nstrategyBoard(task, record);', scope);
    const zoomed = vm.runInNewContext(strategyBoard + '\nstrategyBoard(task, record, true);', {...scope});
    assert.equal(choicesFrom(zoomed), choicesFrom(normal));
    assert.equal((zoomed.match(/data-action="strategy-answer"/g) || []).length, 3);
    assert.match(zoomed, /<h2 id="strategy-question">[^<]*<\/h2>\s*<div class="strategy-options"/);
    assert.match(zoomed, /role="status">Неверно\. Попробуй ещё раз\./);
  }
});

function assertToolbar(markup) {
  const actions = Array.from(markup.matchAll(/data-(?:action|do)="(fullscreen|coach|theme)"/g), match => match[1]);
  assert.deepEqual(actions, ['fullscreen','coach','theme']);
}

test('Шапка, карта и пропавший предмет отображаются из настоящих игровых шаблонов', () => {
  const game = boot();
  const worlds = game.api.PartaEngine.WORLDS.filter(world => world.grades[0] <= 6);
  assert.equal(worlds.length, 3);
  for (const world of worlds.filter(world => world.id !== '56')) {
    const header = game.lobbyHeader(world);
    assert.equal((header.match(/data-action="world"/g) || []).length, 2);
    assert.doesNotMatch(header, /data-id="56"/);
    assert.equal((header.match(/aria-pressed="true"/g) || []).length, 1);
    assert.ok(header.includes('data-id="' + world.id + '" aria-pressed="true"'));
    assertToolbar(header);
  }
  const toolbar = game.islandToolbar();
  assert.equal((toolbar.match(/<h1\b/g) || []).length, 1);
  for (const action of ['theme', 'fullscreen', 'close-game']) {
    assert.equal(toolbar.split('data-action="' + action + '"').length, 2);
  }
  assertToolbar(toolbar);
  assert.doesNotMatch(toolbar, /<img|<header|Встречи/i);
  const pearl = {slot:0, art:'extra_pearls', label:'Жемчуг'};
  const memory = game.cabinPlaces37({before:[pearl,{slot:1}]}, [pearl]);
  assert.match(memory, /src="assets\/pearl-necklace-v91\.webp"/);
  assert.match(memory, /<span class="memory37-question" aria-hidden="true">!<\/span>/);
  assert.match(memory, /Что пропало\?/);
  for (const name of ['STUDIO_TEMPLATE','SERVER56_TEMPLATE']) {
    assert.match(gameTemplate(name), /<link rel='stylesheet' href='ui\/appearance.css'>/);
  }
});

test('На всех этапах каюты варианты ответа отделены от предметов задания', () => {
  const game = boot();
  for (const grade of [1,2]) {
    const stages = game.cabinStages(grade);
    assert.equal(stages.length, 6);
    for (const stage of stages) {
      const markup = game.cabinMarkup(stage, 'answer', [stage.answer[0]]);
      const sections = Array.from(markup.matchAll(/<section>([\s\S]*?)<\/section>/g), match => match[1]);
      assert.equal(sections.length, 2);
      assert.match(sections[0], /Каюта сейчас[\s\S]*memory37-locations/);
      assert.match(sections[1], /<header class="cabin48-section-head"><h3>Выбери пропавшие вещи<\/h3><p class="cabin48-note">Можно отметить несколько карточек<\/p><\/header>/);
      assert.equal((sections[1].match(/data-p31="memory"/g) || []).length, stage.items.length);
      assert.equal((sections[1].match(/aria-pressed="true"/g) || []).length, 1);
      assert.doesNotMatch(game.cabinMarkup(stage, 'spatial-show'), /cabin48-split/);
    }
  }
  assert.match(html, /\.board-expanded62\.family-memory \.cabin48-split \{[^}]+gap:var\(--cabin48-divider-gap\)/);
  assert.match(html, /\.cabin48-split>section\+section::before\{[^}]+border-inline-start:1px/);
  assert.match(html, /\.cabin48-split>section\+section::before\{[^}]+border-block-start:1px/);
});

test('Пульт показывает реплику, отметку ответа, четыре подсказки и ключ открытыми', () => {
  const {api} = boot();
  const calls = [];
  const {markup, key, commands} = api.coachFixture.content({
    voice:[{text:'Тиль зовёт нас в каюту. Пойдём?'}],
    skillId:'memory',
    solution:'Карточки 1 и 3',
    explanation:'Сверьте пустые места.',
    manual:correct => calls.push(['answer', correct]),
    hints:{neutral:'Есть время подумать.', prompt:'С чего начнём?', first:'Посмотри на полку.', example:'Сверим полку вместе.', used:[2], mark:level => calls.push(['hint',level])},
  });
  assert.doesNotMatch(markup, /<details|<summary|<input|<textarea|data-choice|Скачать/);
  assert.match(markup.replaceAll('\u00a0', ' '), /Тиль зовёт нас в каюту[\s\S]*Ответ ребёнка[\s\S]*Подсказки/);
  for (const label of ['П0','П1','П2','П3','П4','Учтена','С чего начнём?','Посмотри на полку.']) {
    assert.ok(markup.replaceAll('\u00a0', ' ').includes(label), label);
  }
  assert.match(key, /Правильный ответ[\s\S]*Карточки 1 и 3/);
  commands[0]();
  commands[1]();
  commands[2]();
  assert.deepEqual(calls, [['answer',true], ['answer',false], ['hint',1]]);
});

test('Игровую проверку и отметку устного ответа можно выполнить независимо', () => {
  const {api} = boot();
  const calls = [];
  const {markup, key, commands} = api.coachFixture.content({
    manual:correct => calls.push(['manual',correct]),
    controls:[{label:'Проверить',run:() => calls.push(['board'])}],
    solution:'Карточка 2',
    assisted:() => calls.push(['assisted']),
  });
  assert.match(markup,/Ответ ребёнка[\s\S]*Выбор в игре[\s\S]*Проверить выбор[\s\S]*Устный ответ/);
  assert.doesNotMatch(key,/Завершить с разбором|Пропустить/);
  commands[0]();
  commands[2]();
  assert.deepEqual(calls, [['manual',true],['board']]);
});

test('Кораблик учитывается как пространственное мышление, пиратские подсказки идут от вида к деталям', () => {
  assert.equal(coachScript.pirateSkills.planning, 'spatial');
  assert.equal(coachScript.skills.spatial[0], 'Пространственное мышление');
  assert.equal(coachScript.studioSkill({type:'route'}), 'route');
  const {steps} = coachScript.pirateHints({family:'attention'}, 'answer');
  assert.match(steps[0],/двух одного вида/);
  assert.match(steps[1],/Совпадает всё/);
  assert.match(steps[2],/шляпы/);
  assert.match(gameTemplate('STUDIO_TEMPLATE'),/order-number[\s\S]*width: clamp\(29px, 3.35vw, 48px\)/);
});

test('Первая самостоятельная попытка, помощь и пропуски считаются раздельно', () => {
  const own = (correct, help = 0) => ({correct,help});
  const task = {family:'memory'};
  const island = coachScript.pirateTrials({family:'memory', records:[
    {task, attempts:[own(false),own(true)], completed:true, help:0},
    {task, attempts:[own(true,1)], completed:true, help:1},
    {task, attempts:[], skipped:true},
    {task, attempts:[own(false),own(true)], completed:true, help:2},
    {task:{...task,practice:true}, attempts:[own(true)], completed:true},
  ]});
  const answer = correct => ({kind:'answer',correct,source:'facilitator'});
  const hint = {kind:'coach-hint',level:2};
  const trial = (status, history, fields = {}) => ({record:{status,history,...fields}});
  const studio = coachScript.savedStudioTrials({trials:[
    trial('done',[answer(true)]),
    trial('done',[hint,answer(true)], {hints:2}),
    trial('unmarked',[]),
  ]}, 2);
  const summary = coachScript.summarize('Маршрут', [...island,...studio], 'route');
  assert.deepEqual(summary.total,{attemptRight:5, attemptWrong:2, solved:5, answered:3, correct:1, wrong:2, withErrors:2, helped:3, skipped:1, unmarked:1, recovered:1});
  assert.equal(summary.priority,'memory');
  assert.equal(summary.rows[1].skill,'strategy');
  const {api} = boot();
  assert.doesNotMatch(api.coachFixture.content({summary}).markup,/Общая сводка|Когда сможете поговорить/);
  const {markup} = api.coachFixture.content({finalSummary:summary});
  assert.match(markup,/Верно[\s\S]*71%/);
  assert.match(markup,/Верные ответы с первой попытки без подсказки/);
  assert.match(markup, /71%[\s\S]*29%[\s\S]*Проверено ответов: 7/);
  assert.match(markup, /Зрительно-пространственная память[\s\S]*с помощью: 2/);
  assert.doesNotMatch(markup, /Правильный ответ|Подсказки П|ИМЯ_РОДИТЕЛЯ|Показать родителю|Ваши заметки/);
  const conversation = api.coachFixture.conversationMarkup(summary);
  assert.match(conversation,/Когда сможете поговорить с родителем наедине[\s\S]*ИМЯ_РОДИТЕЛЯ[\s\S]*Зрительно-пространственная память[\s\S]*вспоминает недавний рисунок[\s\S]*Перейти к презентации/);
  assert.doesNotMatch(markup, /Скачать|<details/);
  const zero = api.coachFixture.content({finalSummary:coachScript.summarize('Пусто',[])}).markup;
  assert.match(zero,/Проверенных ответов нет/);
  assert.doesNotMatch(zero,/0%|NaN/);
});

test('Устные отметки и итог сохраняются после открытия прежней встречи', () => {
  const game = boot();
  game.host.create('', 1);
  const run = {id:'run-a', family:'attention', grade:1, records:[
    {task:{family:'attention'}, attempts:[{correct:false,help:0,source:'facilitator'}], skipped:true},
    {task:{family:'attention'}, attempts:[{correct:true,help:0,source:'facilitator'}], completed:true},
  ]};
  game.host.current().runs.push(run);
  game.save();
  assert.equal(game.api.coachFixture.meetingOverview(), null, 'Завершённая мини-игра не даёт общей сводки');
  game.host.current().adventure = {status:'checkpoint', runIds:['run-a']};
  assert.equal(game.api.coachFixture.meetingOverview(), null, 'Промежуточная остановка не даёт общей сводки');
  game.host.current().adventure.status = 'complete';
  game.save();
  const reload = boot(game.localStorage, game.sessionStorage);
  const summary = reload.api.coachFixture.meetingOverview();
  assert.equal(summary.total.answered,2);
  assert.equal(summary.total.wrong,1);
  assert.equal(summary.total.skipped,1);
  assert.match(reload.api.coachFixture.content({finalSummary:summary}).markup,/50%/);
});

test('Пропуск последнего дубля проходит через обычное завершение игры', () => {
  const template = gameTemplate('STUDIO_TEMPLATE');
  const skip = template.match(/^  function skipTask\([^]*?^  \}/m)[0];
  const record = {status:'new',history:[]};
  const calls = [];
  vm.runInNewContext(skip + '\nskipTask();', {
    terminal:() => false, rec:() => record, captureNote() {}, save:() => calls.push('save'),
    next:() => calls.push('next'), running:false, runToken:0,
  });
  assert.equal(record.status,'skipped');
  assert.deepEqual(calls,['save','next']);
});

test('Речевые модули для пиратских заданий соответствуют П0–П4', () => {
  const {api} = boot();
  for (const grade of [1,2]) {
    const families = api.PARTA_V31_BANK[grade];
    for (const [family,tasks] of Object.entries(families)) {
      for (const task of tasks) {
        const phases = family === 'memory' ? ['spatial-ready','spatial-show','answer'] : ['answer'];
        for (const phase of phases) {
          const {neutral, steps} = coachScript.pirateHints(task, phase);
          assert.equal(new Set([neutral, ...steps]).size, 5, task.fixedKey);
          assert.ok([neutral, ...steps].every(line => typeof line === 'string' && !/undefined|неправильно|ты ошибся/i.test(line)), task.fixedKey);
        }
      }
    }
  }
  for (let grade = 1; grade <= 4; grade++) {
    for (let stage = 0; stage < 6; stage++) {
      const intro = coachScript.storyVoice(grade, stage);
      const bridge = coachScript.storyVoice(grade, stage, 'bridge');
      assert.ok(intro && bridge && intro !== bridge);
      assert.doesNotMatch(intro + bridge, /говорит:|ответил:|сказал:/);
    }
  }
  const route = coachScript.studioHints({type:'route'}, 'answer', 'R');
  assert.match(route.steps.at(-1), /стрелку вправо/);
  assert.doesNotMatch(route.neutral, /вправо/);
});

test('Справка по навыку даёт бытовые и предметные примеры для возраста ребёнка', () => {
  const template = gameTemplate('STUDIO_TEMPLATE');
  const studioBlocks = vm.runInNewContext(template.match(/const BLOCKS = \[[\s\S]*?\n\];/)[0] + '\nBLOCKS', {A:[]});
  const byAge = [
    [1, Object.values(coachScript.pirateSkills)],
    [3, ['memory', ...studioBlocks.flatMap(block => block.trials.map(coachScript.studioSkill))]],
  ];
  for (const [grade, skills] of byAge) {
    for (const skill of new Set(skills)) {
      const detail = coachScript.skillDetails(skill, grade);
      assert.ok(detail?.explanation && detail.life.length >= 2 && detail.school.length >= 2, skill);
      assert.ok(detail.school.every(row => row.grade >= grade && row.grade < grade + 2 && row.subject && row.task), skill);
      assert.ok(detail.sources.every(source => source.url.startsWith('https://edsoo.ru/')), skill);
    }
  }
  assert.notDeepEqual(coachScript.skillDetails('spatial', 1).school, coachScript.skillDetails('spatial', 3).school);
  assert.equal(coachScript.skillDetails('spatial', 6), null);
});

test('Итоговые заметки сортируются по этапам и остаются в своём прохождении', () => {
  const {api,host} = boot();
  const scope = coachScript.studioRouteKey({runId:'take-2', startedAt:'same-time'});
  const oldScope = coachScript.studioRouteKey({runId:'take-1', startedAt:'same-time'});
  const newScope = coachScript.studioRouteKey({runId:'take-3'});
  const session = host.current();
  session.runs.push({id:'cabin', family:'memory'});
  session.facilitatorNotes = {
    [scope]: {
      '4:2': {title:'Ключ переехал',text:'Отметка <проверена>',context:{stageNumber:5,stageName:'Загадки со съёмок',taskNumber:3}},
      '0:1': {title:'Проверяем массу',text:'Заметка из старой версии'},
      '0:2': {title:'Пустая',text:'  '},
    },
    [oldScope]: {'0:0':{title:'Прежний маршрут',text:'Старая отметка'}},
    'island:old-run': {'cabin:1':{title:'Каюта капитана',text:'Сохранено в прежней версии'}},
  };
  const {notesForRoute,notesMarkup} = api.coachFixture;
  const notes = notesForRoute(scope);
  assert.equal(notes.length, 2);
  assert.match(notesMarkup(notes), /Этап 1 · Контроль реквизита[\s\S]*Задание 2[\s\S]*Этап 5 · Загадки со съёмок[\s\S]*Задание 3[\s\S]*&lt;проверена&gt;/);
  assert.doesNotMatch(notesMarkup(notes), /Старая отметка|Пустая/);
  assert.equal(notesForRoute(newScope).length, 0);
  assert.equal(coachScript.studioRouteKey({startedAt:'2026-01-01'}), 'studio:route:2026-01-01');
  assert.match(notesMarkup(notesForRoute('island:old-run')), /Этап 2 · Каюта капитана[\s\S]*Задание 2/);

  const template = gameTemplate('STUDIO_TEMPLATE');
  const freshSource = template.match(/^function freshStudioProgress\([^]*?^\}/m)[0];
  const fresh = vm.runInNewContext(freshSource + '\nfreshStudioProgress', {
    STUDIO_LAUNCH_REVISION:1, STUDIO_CONTENT_REVISION:2, STUDIO_TRIAL_REVISION:9, studioRecord:() => ({}), crypto:{randomUUID},
  });
  assert.notEqual(coachScript.studioRouteKey(fresh()), coachScript.studioRouteKey(fresh()));
});

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {randomUUID} = require('node:crypto');
const meetingTools = require('../facilitator/meetings.js');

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
function boot(localStorage = storageFixture(), sessionStorage = storageFixture()) {
  const doc = documentFixture();
  doc.getElementById('parta-fixed-taskbank-v18').textContent = scripts.find(([_, attrs]) => attrs.includes('application/json'))[2];
  const api = {document:doc, localStorage, sessionStorage, crypto:{randomUUID}, location:{hash:''},
    PartaMeetingTools:meetingTools, matchMedia:() => ({matches:false, addEventListener() {}}),
    addEventListener() {}, setInterval() {}, setTimeout() {}, clearInterval() {}, clearTimeout() {},
    requestAnimationFrame() {}, scrollTo() {}, MutationObserver:class { observe() {} },
    Image:class {}, structuredClone, performance, URL, Blob};
  api.window = api;
  const context = vm.createContext(api);
  for (const [, attrs, source] of scripts) {
    if (attrs.includes('application/json') || attrs.includes('src=') || !source.trim()) continue;
    if (source === appSource) {
      // Expose only to this isolated test realm. The shipped application has no testing API.
      const instrumented = source.replace('function cabinPlaces37(', 'window.memoryFixture = cabinPlaces37; function cabinPlaces37(');
      const end = instrumented.lastIndexOf('})();');
      vm.runInContext(instrumented.slice(0,end) +
        'window.testBridge = {host:facilitatorMeetings, renderHome, save, studioResults, lobbyHeader, islandToolbar, cabinPlaces37:window.memoryFixture};\n' +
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
  const button = (name, id) => ({dataset:{private:name, id}, closest() {return this;}});
  const click = (name, id) => dialog.emit('click', button(name, id));
  const send = (label, grade, mode = 'new') => dialog.emit('submit', {
    dataset:{meetingForm:mode}, elements:{label:{value:label, focus() {}}, grade:{value:grade}}
  });
  click('new');
  assert.match(teacherMarkup(), /Создать встречу/);
  click('list');
  assert.equal(host.list().length, 0);
  click('new');
  send('   ', 3);
  assert.equal(host.list().length, 0);
  send('Закрытая группа <А>', 3);
  const first = host.current().id;
  host.note({dataset:{axis:'school'}, value:'Приватная заметка А'}, 'input');
  click('new');
  send('Закрытая группа Б', 5);
  const second = host.current().id;
  assert.notEqual(first, second);
  assert.equal(host.current().grade, 5);
  assert.deepEqual(Object.keys(host.current().notes), []);
  click('rename');
  send('Группа Б после правки', 5, 'rename');
  assert.equal(host.list().length, 2);
  click('restore', first);
  assert.equal(host.current().label, 'Закрытая группа <А>');
  assert.equal(host.current().notes.school.text, 'Приватная заметка А');
  assert.equal(JSON.parse(localStorage.getItem(prefix + second)).label, 'Группа Б после правки');
  assert.match(teacherMarkup(), /Закрытая группа &lt;А&gt;/);
  const reload = boot(localStorage, sessionStorage);
  assert.equal(reload.host.current().id, first);
  assert.equal(boot(localStorage).host.current().demo, true);
  assert.equal(host.list().length, 2);
  const legacy = {id:'legacy-v89', label:'Архив v89', grade:4, load:1, created:'2025-01-01T10:00:00Z',
    updated:'2025-01-01T10:00:00Z', runs:[], notes:{school:{text:'Из прежней версии'}}, context:[]};
  localStorage.setItem(prefix + legacy.id, JSON.stringify(legacy));
  click('restore', legacy.id);
  assert.equal(host.current().notes.school.text, 'Из прежней версии');
  click('new');
  send('Группа младших', 1);
  const client = doc.writes.map(([, markup]) => markup).join('\n');
  for (const name of ['Тайна бухты', 'Киностудия', 'Сервер']) assert.ok(client.includes(name), name);
  assert.doesNotMatch(client, /Закрытая группа|Приватная заметка|Группа младших|Из прежней версии|Новая встреча|Создать встречу|Пульт методиста|Настроить встречу|Карта навыков|Как провести|История встреч|ОБНОВЛЁННАЯ СБОРКА/i);
  assert.doesNotMatch(appSource, /<button\b[^>]*data-action="(?:new-session|load-session|setup|history|coach)"/);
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
  assert.match(view.app.innerHTML, /Решено заданий — 0 из 18/);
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

test('Полный экран есть на картах и в обычных играх, увеличенное поле сохраняет свои кнопки', () => {
  const {api} = boot();
  const stub = () => '';
  const common = {fullscreen:api.PartaFullscreen, clockMarkup:stub};
  const studio = gameTemplate('STUDIO_TEMPLATE');
  const server = gameTemplate('SERVER56_TEMPLATE');
  const renderHeader = (template, state) => {
    const header = template.match(/^  function header\(\) \{[^]*?^  \}/m)[0];
    return vm.runInNewContext(header + '\nheader();', {...common, ...state});
  };
  const studioOptions = {btn:stub, iconButton:stub, uiIcon:stub, soloStage:null, finishedCount:() => 0, totalTrials:18, ASSETS:{logo:''}};
  for (const screen of ['home','game']) {
    assert.match(renderHeader(studio, {...studioOptions, state:{screen}, boardExpanded62:false}), /data-action="fullscreen"/);
  }
  assert.doesNotMatch(renderHeader(studio, {...studioOptions, state:{screen:'game'}, boardExpanded62:true}), /fullscreen-button/);
  const serverOptions = {action:stub, iconAction:stub, glyph:stub, solo48:null, scopeTotal48:18, done:() => 0, boot:{logo:''}, lessonOpen48:false, state:{view:'task', index:1}, theme:'dark'};
  for (const screen of ['map','route']) {
    assert.match(renderHeader(server, {...serverOptions, screen, boardExpanded62:false}), /data-do="fullscreen"/);
  }
  assert.doesNotMatch(renderHeader(server, {...serverOptions, screen:'route', boardExpanded62:true}), /fullscreen-button/);
  assert.doesNotMatch(html, /SpeechSynthesisUtterance|speechSynthesis|data-action="speak"|data-rik51="read"/);
});

test('Шапка, карта и пропавший предмет отображаются из настоящих игровых шаблонов', () => {
  const game = boot();
  const worlds = game.api.PartaEngine.WORLDS.filter(world => world.grades[0] <= 6);
  assert.equal(worlds.length, 3);
  for (const world of worlds) {
    const header = game.lobbyHeader(world);
    assert.equal((header.match(/data-action="world"/g) || []).length, 3);
    assert.equal((header.match(/aria-pressed="true"/g) || []).length, 1);
    assert.ok(header.includes('data-id="' + world.id + '" aria-pressed="true"'));
    assert.equal((header.match(/data-action="theme"/g) || []).length, 1);
    assert.equal((header.match(/data-action="fullscreen"/g) || []).length, 1);
  }
  const toolbar = game.islandToolbar();
  assert.equal((toolbar.match(/<h1\b/g) || []).length, 1);
  for (const action of ['theme', 'fullscreen', 'close-game']) {
    assert.equal(toolbar.split('data-action="' + action + '"').length, 2);
  }
  assert.doesNotMatch(toolbar, /<img|<header|Встречи|Методист/i);
  const pearl = {slot:0, art:'extra_pearls', label:'Жемчуг'};
  const memory = game.cabinPlaces37({before:[pearl,{slot:1}]}, [pearl]);
  assert.match(memory, /src="assets\/pearl-necklace-v91\.webp"/);
  assert.match(memory, /<span class="memory37-question" aria-hidden="true">!<\/span>/);
  assert.match(memory, /Что пропало\?/);
  for (const name of ['STUDIO_TEMPLATE','SERVER56_TEMPLATE']) {
    assert.match(gameTemplate(name), /<link rel='stylesheet' href='ui\/appearance.css'>/);
  }
});

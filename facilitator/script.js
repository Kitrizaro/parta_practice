/* Spoken lines and observed outcomes shared by both adventures. */
(function (root) {
  'use strict';

  const island = {
    attention: [
      'Тиль собирает команду «Ласточки», а в списке появились двойники. Давай найдём два одинаковых портрета. Назовёшь номера, а я отмечу?',
      'Со списком команды закончили. Рик зовёт нас в каюту. Заглянем и посмотрим, что там лежит?',
    ],
    memory: [
      'Тиль приглашает нас в каюту. Сначала посмотришь, где лежат вещи, а потом мы проверим, что пропало. Готов заглянуть?',
      'Проверили каюту. А на столе у Тиля целый журнал, и в нём перепутались команды. Пойдём поможем капитану?',
    ],
    inhibit: [
      'Тиль просит помочь с судовым журналом. Ему важно знать, что делать сначала, а что потом. Ты будешь называть шаги, а я переставлю карточки. Договорились?',
      'С журналом разобрались. Рик тоже принёс записи. Он хочет узнать, всё ли в его историях сходится. Послушаем?',
    ],
    switch: [
      'Рик принёс истории для журнала. Я расскажу одну из них, а ты скажешь, можно ли оставить её как есть. Если что-то не сходится, покажи мне где. Готов?',
      'Истории Рика проверили. Теперь у «Ласточки» на пути рифы. Тилю нужен штурман. Поможешь провести корабль?',
    ],
    planning: [
      'Впереди рифы. Тиль просит проложить безопасный путь. Ты будешь выбирать стрелки, а я соберу маршрут. Поплывём?',
      'Маршрут проложили. На берегу нас ждёт тайник с необычным замком. Попробуем понять, какие знаки его открывают?',
    ],
    logic: [
      'Мы добрались до тайника. На замке знаки, и у них есть секрет. Посмотрим, что меняется, и выберем знак, которого не хватает. Готов?',
      'Спасибо, штурман! Мы дошли до конца. Какая остановка тебе запомнилась? Что тебе помогло, когда было трудно?',
    ],
  };

  const studio = [
    [
      'Сегодня ты режиссёр, а я помогу тебе снимать «Лунный сад». Начнём со склада: Мира просит подобрать вещи для съёмки. Скажешь, какие берём?',
      'Со складом закончили. Теперь Мира ждёт заказ у курьера. Пойдём узнаем, что нужно доставить?',
    ],
    [
      'Вот что заказала Мира. Сначала посмотрим на вещи и их номера, а потом заказ изменится. Скажи, когда будешь готов его спрятать.',
      'Заказ передали. На монтажной нам нужно обдумать несколько хитрых ходов. Проверим, что случится после твоего решения?',
    ],
    [
      'Сейчас у тебя будет несколько вариантов. Сделай паузу и представь, что случится после каждого. Какой ход ты выберешь?',
      'С ходами разобрались. В соседнем павильоне актёры ждут свои роли. Поможем распределить их по подсказкам?',
    ],
    [
      'У нас есть актёры и подсказки к ролям. Посмотри, что мы уже точно знаем. Ты скажешь, кого куда поставить, а я помогу с карточками.',
      'Кастинг закончили. На съёмках остались загадки. Я прочитаю их, а ты расскажешь, как понял ответ.',
    ],
    [
      'На съёмках случилось кое-что необычное. Я прочитаю условие. Дослушай до вопроса, а потом расскажи свою версию. Готов?',
      'Загадки обсудили. Осталось помочь роботу снять последний кадр. Пойдём на лунную площадку?',
    ],
    [
      'Роботу нужны команды, чтобы собрать предметы и доехать до финиша. Ты выберешь маршрут, а я помогу его запустить. Начинаем?',
      'Съёмки закончились. Спасибо, режиссёр! Какое решение тебе хотелось бы показать другу? Что тебе помогло его придумать?',
    ],
  ];

  const skills = {
    'visual-attention': ['Зрительное внимание', 'Сверка записи с доской или похожих цифр и знаков.', 'А когда ребёнок списывает с доски, как обычно проверяет, всё ли перенёс?'],
    conditions: ['Внимание к условиям', 'Задачи по математике с двумя условиями и инструкции из нескольких частей.', 'Как ребёнок проверяет, что выполнил все условия задачи?'],
    memory: ['Зрительная память', 'Восстановление расположения деталей на схеме или рисунке.', 'Когда нужно запомнить схему или рисунок, что ребёнку помогает?'],
    'working-memory': ['Рабочая память', 'Устный счёт и инструкции, в которых нужно удержать несколько шагов.', 'А когда в домашнем задании несколько шагов, какой из них чаще приходится напоминать?'],
    sequence: ['Последовательность действий', 'План пересказа и порядок действий в многошаговой задаче.', 'Как ребёнок обычно решает, с какого шага начать большое домашнее задание?'],
    strategy: ['Стратегическое мышление', 'Выбор способа решения задачи и планирование порядка домашней работы.', 'Бывает, что ребёнок начинает делать домашнее задание и потом переделывает? Как обычно выбирает порядок действий?'],
    logic: ['Логическое мышление', 'Текстовые задачи и поиск в рассказе факта, который подтверждает вывод.', 'Как ребёнок объясняет, на какие слова в условии он опирался?'],
    spatial: ['Пространственное мышление', 'Чтение схем, задания на клетчатом листе и ориентирование на чертеже.', 'Как ребёнок обычно ориентируется в схеме или рисунке к задаче?'],
    route: ['Планирование маршрута', 'Составление плана до начала решения и проверка его шагов.', 'Когда ребёнок решает задачу, как выбирает первый шаг и проверяет, куда он ведёт?'],
    patterns: ['Поиск закономерностей', 'Продолжение ряда чисел или фигур по одному и тому же правилу.', 'Как ребёнок объясняет, по какому правилу продолжается ряд?'],
    switch: ['Переключение правил', 'Переход к примерам с другим действием или правилом сортировки.', 'Что помогает ребёнку, когда правило в следующем задании меняется?'],
    evidence: ['Вывод по фактам', 'Поиск подтверждения ответа в тексте или таблице.', 'Может ли ребёнок показать в тексте фразу, которая подтверждает его ответ?'],
  };

  const pirateSkills = {
    attention: 'visual-attention', memory: 'memory', inhibit: 'sequence',
    switch: 'logic', planning: 'route', logic: 'patterns',
  };

  const followUp = {
    'visual-attention': ['Внимание и самопроверка', 'Когда списываешь с доски, как проверяешь, что ничего не пропустил?'],
    conditions: ['Удержание инструкции', 'Вспомни задание, где нужно сделать сразу две вещи. Как проверяешь, что сделал обе?'],
    memory: ['Запоминание с опорой на образ', 'Когда нужно запомнить картинку или схему, что ты делаешь сначала?'],
    'working-memory': ['Удержание и обновление инструкции', 'Бывало, что учитель дал несколько команд, а одну ты забыл? Что тебе помогло вспомнить?'],
    sequence: ['Планирование и самоорганизация', 'Как ты решаешь, что сделать сначала, когда собираешь портфель или садишься за домашку?'],
    strategy: ['Планирование и самоорганизация', 'Вспомни, когда начал делать задание, а дальше пришлось переделывать. Какой шаг ты бы теперь продумал заранее?'],
    logic: ['Логические операции и осознанное чтение', 'Когда решаешь задачу с условием, как понимаешь, какие слова помогают найти ответ?'],
    spatial: ['Пространственное мышление', 'Если в задаче есть схема, как ты находишь на ней то, что нужно?'],
    route: ['Планирование и проверка действий', 'Как ты понимаешь, с чего начать задание и что нужно сделать после первого шага?'],
    patterns: ['Поиск правила и перенос способа', 'Когда видишь начало ряда чисел или рисунков, как проверяешь, что нашёл правило?'],
    switch: ['Гибкость мышления', 'Как ты узнаёшь, что в следующем примере нужно действовать уже по другому правилу?'],
    evidence: ['Осознанное чтение', 'Можешь показать, где в рассказе ты нашёл подтверждение своего ответа?'],
  };

  function studioSkill(task) {
    if (task.type === 'riddle') return task.skill === 'Пространственное мышление' ? 'spatial' : 'logic';
    return {
      choose: 'conditions', memory: 'working-memory', strategy: 'strategy',
      cast: 'logic', order: 'sequence', schedule: 'sequence', route: 'route',
    }[task.type];
  }

  function pirateTrials(run) {
    return (run?.records || []).filter(record => !record.task?.practice).map(record => {
      const first = record.attempts?.[0];
      const helped = Boolean(record.help || first?.help || record.assisted);
      return {
        skill: pirateSkills[record.task?.family || run.family],
        first: first && !(first.help ?? helped) ? first.correct : null,
        withErrors: record.attempts?.some(attempt => attempt.correct === false),
        helped,
        solved: Boolean(record.completed),
        skipped: Boolean(record.skipped && !record.assisted),
        unmarked: false,
      };
    });
  }

  const isStudioHelp = event => ['coach-hint', 'hint', 'child-hint', 'peek', 'assisted'].includes(event.kind);

  function studioTrials(block, spec) {
    return (block?.trials || []).map(({record}, i) => {
      const history = record.history || [];
      const firstIndex = history.findIndex(event => event.kind === 'answer' && typeof event.correct === 'boolean');
      const helped = Boolean(record.hints || record.childHints || record.assisted || history.some(isStudioHelp));
      const beforeAnswer = firstIndex < 0 || history.slice(0, firstIndex).some(isStudioHelp);
      // Older records can have a count of hints with no corresponding history entry.
      const unknownHelpTiming = helped && !history.some(isStudioHelp);
      return {
        skill: studioSkill(spec.trials[i] || {}),
        first: beforeAnswer || unknownHelpTiming ? null : history[firstIndex].correct,
        withErrors: history.some(event => event.kind === 'answer' && event.correct === false),
        helped,
        solved: record.status === 'done',
        skipped: record.status === 'skipped' && !record.assisted,
        unmarked: record.status === 'unmarked',
      };
    });
  }

  function savedStudioTrials(block, index) {
    const type = ['choose', 'memory', 'strategy', 'cast', 'riddle', 'route'][index];
    const trials = [0, 1, 2].map(i => ({type, skill: type === 'riddle' && i === 1 ? 'Пространственное мышление' : null}));
    return studioTrials(block, {trials});
  }

  function emptyCounts() {
    return {answered: 0, correct: 0, wrong: 0, withErrors: 0, helped: 0, skipped: 0, unmarked: 0, recovered: 0};
  }

  function countTrial(count, trial) {
    if (typeof trial.first === 'boolean') {
      count.answered++;
      count[trial.first ? 'correct' : 'wrong']++;
    }
    if (trial.helped) count.helped++;
    if (trial.withErrors) count.withErrors++;
    if (trial.skipped) count.skipped++;
    if (trial.unmarked) count.unmarked++;
    if (trial.solved && trial.first === false && !trial.helped) count.recovered++;
  }

  function summarize(title, trials, kind = 'game') {
    const total = emptyCounts();
    const groups = new Map();
    for (const trial of trials) {
      countTrial(total, trial);
      if (!skills[trial.skill]) continue;
      if (!groups.has(trial.skill)) groups.set(trial.skill, emptyCounts());
      countTrial(groups.get(trial.skill), trial);
    }
    const rows = Array.from(groups, ([skill, count]) => ({
      skill, name: skills[skill][0], ...count,
    })).filter(row => row.answered || row.withErrors || row.helped || row.skipped || row.unmarked);
    const priority = rows.filter(row => row.withErrors || row.helped).sort((a, b) =>
      b.withErrors - a.withErrors || b.wrong - a.wrong || b.helped - a.helped
    )[0];
    return {title, kind, total, rows, priority: priority?.skill};
  }

  const api = {island, studio, skills, followUp, pirateSkills, studioSkill, pirateTrials, studioTrials, savedStudioTrials, summarize};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PartaCoachScript = api;
})(typeof window === 'undefined' ? null : window);

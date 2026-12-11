'use strict';
/* Спокойный планер задач.
   Главные идеи: короткий список на сегодня (до 3 главных), рутина отдельно,
   никакого красного и «просрочено», сделанное не исчезает, есть момент «достаточно».
   Данные: localStorage (работает без интернета). Между телефоном и ноутбуком
   переносятся вручную: окно «⇄ Перенос» (скопировать текст или файл → вставить). */

/* ===== Настройки ===== */
var KEY = 'calm-planner-v1';
var MAX_MAIN = 3;
var EVERY = [0, 1, 2, 3, 4, 5, 6];
var DEFAULT_ROUTINES = [
  { id: 'gym',   emoji: '🏋️', name: 'Зал',        mode: 'days', days: [1, 3, 5, 0], full: 'Тренировка',      fullMin: 90, min: 'Прогулка 20 мин',     minMin: 20 },
  { id: 'es',    emoji: '🇪🇸', name: 'Испанский',  mode: 'days', days: EVERY,        full: 'Занятие',         fullMin: 50, min: 'Карточки 10 мин',     minMin: 10 },
  { id: 'en',    emoji: '🇬🇧', name: 'Английский', mode: 'days', days: EVERY,        full: 'Занятие',         fullMin: 30, min: '10 минут',            minMin: 10 },
  { id: 'cook',  emoji: '🍳', name: 'Готовка',    mode: 'need', days: [],           full: 'Приготовить еду', fullMin: 60, min: 'Что-то простое',      minMin: 15 },
  { id: 'clean', emoji: '🧹', name: 'Уборка',     mode: 'need', days: [],           full: 'Убраться',        fullMin: 30, min: '10 минут разобрать',  minMin: 10 }
];
var EST = [0, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240];
var MINS = [5, 10, 15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 120, 150, 180];

var PHRASES = [
  'Ты не обязана успеть всё. Достаточно сделать главное.',
  'Маленький шаг — тоже движение.',
  'Отдых — часть работы, а не награда за неё.',
  'Сегодня не решает всю твою жизнь. Это просто один день.',
  'Ты стараешься. Это уже видно.',
  'Медленно — тоже вперёд.',
  'Можно делать хорошо, а не идеально.',
  'Ты имеешь право на передышку.',
  'Важно направление, а не скорость одного дня.',
  'Говори с собой так же, как с подругой.',
  'Ты уже делаешь больше, чем замечаешь.',
  'Устать — нормально. Это не значит, что ты слабая.'
];
var ENOUGH = [
  'Всё остальное сегодня — бонус, а не обязанность.',
  'Ты сделала то, что решила утром. Этого достаточно.',
  'День засчитан. Можно выдохнуть.'
];
var CLOSED = [
  'Ты сегодня поработала. Можно отдыхать без чувства вины.',
  'День закончен. Завтра будет новый, с чистого листа.',
  'Хватит на сегодня. Ты сделала достаточно.'
];
var DONE_TOAST = ['Отмечено ✓', 'Готово ✓', 'Ещё одно дело сделано ✓', 'Минус одна мысль в голове ✓'];
var MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
var WD = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
var WD_SHORT = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

/* ===== Мелкие помощники ===== */
function pad(n) { return (n < 10 ? '0' : '') + n; }
function keyOf(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
function today(now) {
  now = now || new Date();
  var date = keyOf(now);
  if (now.getHours() >= 3) return date;
  var previous = addDays(date, -1);
  return S && S.days[previous] && S.days[previous].closed ? date : previous;
}
function parseKey(k) { var p = k.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
function addDays(k, n) { var d = parseKey(k); d.setDate(d.getDate() + n); return keyOf(d); }
function diff(a, b) { return Math.round((parseKey(b) - parseKey(a)) / 864e5); } // сколько дней от a до b
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
function plural(n, one, few, many) {
  var a = n % 10, b = n % 100;
  if (a === 1 && b !== 11) return one;
  if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return few;
  return many;
}
function fmtMin(m) {
  m = +m || 0;
  if (!m) return '0 мин';
  var h = Math.floor(m / 60), r = m % 60;
  return (h ? h + ' ч' : '') + (h && r ? ' ' : '') + (r ? r + ' мин' : '');
}
function pick(list, seed) { var n = 0; for (var i = 0; i < seed.length; i++) n += seed.charCodeAt(i); return list[n % list.length]; }
function shortDate(k) { var d = parseKey(k); return d.getDate() + ' ' + MONTHS[d.getMonth()]; }

/* ===== Данные ===== */
function normalize(s) {
  s = s || {};
  s.tasks = s.tasks || [];
  s.routines = s.routines || JSON.parse(JSON.stringify(DEFAULT_ROUTINES));
  s.rlog = s.rlog || {};      // { дата: { id рутины: 'full' | 'min' } }
  s.need = s.need || {};      // { дата: [id рутин «по необходимости», добавленных на этот день] }
  s.days = s.days || {};      // { дата: { closed, hard, praise, free } }
  s.thoughts = s.thoughts || [];
  s.groups = s.groups || [];
  s.events = s.events || [];  // мероприятия: { id, title, date, start, end, place, note, repeat: '' | 'weekly', until, skip: [даты] }  // подготовка на несколько дней: { id, title, due }
  s.settings = s.settings || { free: 300 };
  return s;
}
function load() {
  var s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
  return normalize(s);
}
var S = load();
function newAdd() { return { kind: 'task', text: '', when: '', single: null, multi: [], steps: {}, due: '', ym: null, time: '', start: '', end: '', place: '', repeat: false, until: '' }; }

/* ===== Время и мероприятия ===== */
function toMin(h) { if (!h) return null; var p = h.split(':'); return +p[0] * 60 + +p[1]; }
function fromMin(m) { m = Math.max(0, Math.min(1439, m)); return pad(Math.floor(m / 60)) + ':' + pad(m % 60); }
function addMin(h, n) { return fromMin(toMin(h) + n); }
function evEnd(e) { return e.end || (e.start ? addMin(e.start, 60) : ''); }
function evDur(e) { return e.start ? Math.max(0, toMin(evEnd(e)) - toMin(e.start)) : 0; }
function evTime(e) { return e.start ? e.start + '–' + evEnd(e) : 'весь день'; }
function findEvent(id) { for (var i = 0; i < S.events.length; i++) if (S.events[i].id === id) return S.events[i]; return null; }
/* Мероприятия дня, с учётом повтора каждую неделю; по времени, «весь день» — первыми */
function eventsOn(k) {
  var wd = parseKey(k).getDay();
  return S.events.filter(function (e) {
    if ((e.skip || []).indexOf(k) >= 0) return false;
    if (e.date === k) return true;
    return e.repeat === 'weekly' && k > e.date && (!e.until || k <= e.until) && parseKey(e.date).getDay() === wd;
  }).sort(function (a, b) { return (a.start || '').localeCompare(b.start || ''); });
}
function overlaps(k, start, end, exceptId) {
  if (!start) return [];
  var s1 = toMin(start), e1 = toMin(end || addMin(start, 60));
  return eventsOn(k).filter(function (e) { return e.id !== exceptId && e.start && toMin(e.start) < e1 && toMin(evEnd(e)) > s1; });
}
function byTime(a, b) { return (a.time || '99:99').localeCompare(b.time || '99:99'); }

function agenda(k, T) {
  var evs = eventsOn(k);
  if (!evs.length) return '';
  var now = new Date(), nm = now.getHours() * 60 + now.getMinutes();
  return '<div class="agenda">' + evs.map(function (e) {
    var live = k === T && e.start && nm >= toMin(e.start) && nm < toMin(evEnd(e));
    var past = k === T && e.start && nm >= toMin(evEnd(e));
    return '<button class="ev' + (live ? ' now' : '') + (past ? ' over' : '') + '" data-act="ev-edit" data-id="' + esc(e.id) + '" data-day="' + k + '">' +
      '<span class="ev-time">' + evTime(e) + (e.start ? '<small>' + fmtMin(evDur(e)) + '</small>' : '') + '</span>' +
      '<span class="ev-body"><span class="ev-title">' + esc(e.title) + (e.repeat ? ' <span class="muted small">↻</span>' : '') + '</span>' +
      (e.place ? '<span class="muted small">📍 ' + esc(e.place) + '</span>' : '') +
      (live ? '<span class="ev-now">идёт сейчас</span>' : '') + '</span></button>';
  }).join('') + '</div>';
}
function findGroup(id) { for (var i = 0; i < S.groups.length; i++) if (S.groups[i].id === id) return S.groups[i]; return null; }
/* Текст дела для списков: у дней подготовки — «Кр по испанскому → составить план» */
function fullText(t) {
  var g = t.group ? findGroup(t.group) : null;
  return g ? '📚 ' + esc(g.title) + ' → ' + esc(t.text) : esc(t.text);
}
var ui = { add: newAdd(), later: false, thoughts: false, hardAll: false, view: 'today', calDay: null, calMonth: null };

function save() {
  S.updatedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* место кончилось — не страшно */ }
}
function dayOf(k) { return S.days[k] || (S.days[k] = {}); }
function findTask(id) { for (var i = 0; i < S.tasks.length; i++) if (S.tasks[i].id === id) return S.tasks[i]; return null; }
function findRoutine(id) { for (var i = 0; i < S.routines.length; i++) if (S.routines[i].id === id) return S.routines[i]; return null; }

function todayTasks(T) { return S.tasks.filter(function (t) { return t.plan === T && !t.inbox && t.status !== 'dropped'; }).sort(byTime); }
function mainsCount(T, exceptId) { return todayTasks(T).filter(function (t) { return t.main && t.id !== exceptId; }).length; }

function routinesToday(T) {
  var wd = parseKey(T).getDay(), log = S.rlog[T] || {}, need = S.need[T] || [];
  return S.routines.filter(function (r) {
    if (r.mode === 'days') return r.days.indexOf(wd) >= 0;
    return need.indexOf(r.id) >= 0 || !!log[r.id];
  });
}
function lastDone(id, T) {
  var best = null;
  Object.keys(S.rlog).forEach(function (k) { if (k <= T && S.rlog[k][id] && (!best || k > best)) best = k; });
  return best ? diff(best, T) : null;
}
function agoText(n) { return n === 0 ? 'сегодня' : n === 1 ? 'вчера' : n + ' ' + plural(n, 'день', 'дня', 'дней') + ' назад'; }

function dueInfo(t, T) {
  if (!t.due) return null;
  var n = diff(T, t.due);
  if (n > 2) return { text: 'срок через ' + n + ' ' + plural(n, 'день', 'дня', 'дней'), warm: false };
  if (n === 2) return { text: 'срок послезавтра', warm: true };
  if (n === 1) return { text: 'срок завтра', warm: true };
  if (n === 0) return { text: 'срок сегодня', warm: true };
  return { text: 'срок прошёл — решим спокойно', warm: true };
}

function plannedMin(T, D) {
  var m = 0, log = S.rlog[T] || {};
  routinesToday(T).forEach(function (r) {
    var l = log[r.id];
    m += (l === 'min' || (!l && D.hard)) ? (+r.minMin || 0) : (+r.fullMin || 0);
  });
  todayTasks(T).forEach(function (t) { m += +t.est || 0; });
  eventsOn(T).forEach(function (e) { m += evDur(e); });
  return m;
}

/* Всё, что засчитывается за день: дела, «продвинулась», рутина */
function doneItems(k) {
  var a = [];
  S.tasks.forEach(function (t) {
    if (t.status === 'done' && t.doneDate === k) a.push((t.main ? '★ ' : '') + fullText(t));
    else if (t.progress && t.progress[k]) a.push(fullText(t) + ' <span class="muted">— продвинулась</span>');
  });
  var log = S.rlog[k] || {};
  Object.keys(log).forEach(function (id) {
    var r = findRoutine(id);
    a.push(esc(r ? r.emoji + ' ' + r.name : 'Рутина') + (log[id] === 'min' ? ' <span class="muted">— минимум</span>' : ''));
  });
  return a;
}
function jar(T) {
  var keys = {};
  Object.keys(S.rlog).forEach(function (k) { keys[k] = 1; });
  S.tasks.forEach(function (t) {
    if (t.doneDate) keys[t.doneDate] = 1;
    if (t.progress) Object.keys(t.progress).forEach(function (k) { keys[k] = 1; });
  });
  var wd = (parseKey(T).getDay() + 6) % 7, ws = addDays(T, -wd), ms = T.slice(0, 8) + '01';
  var r = { w: 0, m: 0, all: 0 };
  Object.keys(keys).forEach(function (k) {
    var c = doneItems(k).length;
    r.all += c;
    if (k >= ws && k <= T) r.w += c;
    if (k >= ms && k <= T) r.m += c;
  });
  return r;
}

/* ===== Отрисовка ===== */
function btn(act, id, label, cls) {
  return '<button class="chip' + (cls ? ' ' + cls : '') + '" data-act="' + act + '" data-id="' + esc(id) + '">' + label + '</button>';
}

var renderedDay;
function render() {
  var T = today(), D = dayOf(T), h = '';
  renderedDay = T;
  h += header(T, D);
  h += '<nav class="views"><button class="view' + (ui.view === 'today' ? ' on' : '') + '" data-act="view-today">Сегодня</button>' +
    '<button class="view' + (ui.view === 'cal' ? ' on' : '') + '" data-act="view-cal">Календарь</button></nav>';
  if (ui.view === 'cal') {
    h += calendarView(T);
  } else if (D.closed) {
    h += closedView(T);
  } else {
    h += addBox();
    h += carryCard(T);
    if (D.hard) h += '<section class="card hard-banner"><h2>🌧 Тяжёлый день</h2><p>Сегодня можно по минимуму: одно дело и короткие версии рутины. Это тоже забота о себе, а не слабость.</p></section>';
    h += scheduleCard(T);
    h += capacity(T, D);
    h += enoughCard(T);
    h += routinesBlock(T, D);
    h += tasksBlock(T, D);
    h += inboxBlock();
    h += laterBlock(T);
    h += doneBlock(T, false);
  }
  h += thoughtsBlock();
  document.getElementById('app').innerHTML = h;
}

function header(T, D) {
  var d = parseKey(T), hr = new Date().getHours();
  var hi = hr < 5 ? 'Доброй ночи' : hr < 12 ? 'Доброе утро' : hr < 18 ? 'Добрый день' : 'Добрый вечер';
  return '<header class="top">' +
    '<div class="date">' + WD[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + '</div>' +
    '<h1>' + hi + '</h1>' +
    '<p class="phrase">' + esc(pick(PHRASES, T)) + '</p>' +
    '<div class="tools">' +
      '<button class="tool" data-act="breathe">🌬 Подышать</button>' +
      '<button class="tool" data-act="thought">💭 Меня накрыло</button>' +
      (D.closed ? '' : '<button class="tool' + (D.hard ? ' on' : '') + '" data-act="hard">🌧 Тяжёлый день</button>') +
      '<button class="tool icon" data-act="transfer" title="Перенос на другое устройство">⇄</button>' +
      '<button class="tool" data-act="settings" title="Настройки">⚙</button>' +
    '</div></header>';
}

var WHEN = [['today', 'Сегодня'], ['tomorrow', 'Завтра'], ['date', '📅 Выбрать день'], ['multi', '📚 Несколько дней'], ['later', 'Потом'], ['inbox', 'Во входящие']];

function addBox() {
  var A = ui.add, T = today();
  var h = '<section class="card add">' +
    '<div class="kind"><button class="kind-b' + (A.kind === 'task' ? ' on' : '') + '" data-act="kind" data-id="task">✓ Задача</button>' +
    '<button class="kind-b' + (A.kind === 'event' ? ' on' : '') + '" data-act="kind" data-id="event">🗓 Мероприятие</button></div>' +
    '<input id="newTask" autocomplete="off" value="' + esc(A.text) + '" placeholder="' +
    (A.kind === 'event' ? 'Что за мероприятие? Например: пара по маркетингу' : 'Что крутится в голове? Запиши и отпусти…') + '">';
  if (!A.text.trim()) return h + '<div class="hint">' + (A.kind === 'event'
    ? 'Мероприятие — то, что идёт в своё время: пара, встреча, врач. Напиши название, потом выберешь день и время.'
    : 'Начни писать — и сразу выберешь, когда это сделать. Встречу или пару записывай как «Мероприятие».') + '</div></section>';
  if (A.kind === 'event') return h + eventFields(A, T) + '</section>';
  h += '<div class="when"><div class="when-label">Когда сделаю?</div><div class="btns">' +
    WHEN.map(function (w) { return '<button class="chip' + (A.when === w[0] ? ' primary' : '') + '" data-act="when" data-id="' + w[0] + '">' + w[1] + '</button>'; }).join('') + '</div>';
  if (A.when === 'date') {
    h += '<p class="muted small">Нажми на день:</p>' + miniCal(A.ym || T.slice(0, 7), A.single ? [A.single] : []);
  }
  if (A.when === 'multi') {
    h += '<p class="muted small">Отметь дни, когда будешь готовиться. Можно выбрать пару дней сейчас, а остальные добавить потом — нажми на это дело в списке.</p>' +
      miniCal(A.ym || T.slice(0, 7), A.multi);
    var days = A.multi.slice().sort();
    if (days.length) {
      h += '<div class="steps-list">';
      days.forEach(function (d, i) {
        var dd = parseKey(d);
        h += '<div class="step-row"><div class="step-date">' + WD_SHORT[dd.getDay()] + ', ' + shortDate(d) + '</div>' +
          '<input data-step="' + d + '" value="' + esc(A.steps[d] || '') + '" placeholder="' +
          (i === 0 ? 'Мини-план, например: составить план подготовки' : 'Мини-план на этот день (можно потом)') + '"></div>';
      });
      h += '</div>';
    }
  }
  if (A.when === 'today' || A.when === 'tomorrow' || A.when === 'date') {
    h += '<label class="due-row">Время, если важно<input type="time" data-add="time" value="' + esc(A.time) + '"></label>';
  }
  h += '<label class="due-row">' + (A.when === 'multi' ? 'Когда сама кр / дедлайн' : 'Срок, если есть') +
    '<input type="date" data-add="due" value="' + esc(A.due) + '"></label>' +
    '<div class="add-btns"><button class="btn" data-act="add-go">Добавить</button><button class="btn soft" data-act="add-cancel">Отмена</button></div></div>';
  return h + '</section>';
}

/* Маленький календарь для выбора дней (прошедшие дни выбрать нельзя) */
function miniCal(ym, selected) {
  var T = today(), y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1;
  var lead = (new Date(y, m, 1).getDay() + 6) % 7, days = new Date(y, m + 1, 0).getDate();
  var h = '<div class="mini-cal"><div class="cal-head"><button class="mini" data-act="mini-prev" aria-label="Назад">‹</button>' +
    '<b>' + MONTHS_NOM[m] + ' ' + y + '</b><button class="mini" data-act="mini-next" aria-label="Вперёд">›</button></div><div class="cal-grid">' +
    ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map(function (w) { return '<div class="cal-wd">' + w + '</div>'; }).join('');
  for (var i = 0; i < lead; i++) h += '<div></div>';
  for (var d = 1; d <= days; d++) {
    var k = y + '-' + pad(m + 1) + '-' + pad(d), busy = planned(k).filter(function (t) { return t.status === 'open'; }).length;
    h += '<button class="mc-cell' + (k === T ? ' today' : '') + (selected.indexOf(k) >= 0 ? ' sel' : '') + '"' +
      (k < T ? ' disabled' : ' data-act="pick-day" data-day="' + k + '"') + '>' + d + (busy ? '<i class="dot"></i>' : '') + '</button>';
  }
  return h + '</div></div>';
}

function eventFields(A, T) {
  var d = A.single || T;
  return '<div class="when"><div class="when-label">Когда?</div>' + miniCal(A.ym || d.slice(0, 7), [d]) +
    '<div class="time-row"><label>Начало<input type="time" data-add="start" value="' + esc(A.start) + '"></label>' +
    '<label>Конец<input type="time" data-add="end" value="' + esc(A.end) + '"></label></div>' +
    '<p class="muted small">Без времени получится мероприятие на весь день.</p>' +
    '<label class="due-row">Где, если нужно<input data-add="place" value="' + esc(A.place) + '" placeholder="Например: ауд. 205, Zoom"></label>' +
    '<label class="check-row"><input type="checkbox" data-add="repeat"' + (A.repeat ? ' checked' : '') + '> Повторять каждую неделю (для пар)</label>' +
    (A.repeat ? '<label class="due-row">До какого числа повторять (можно не указывать)<input type="date" data-add="until" value="' + esc(A.until) + '"></label>' : '') +
    '<div class="add-btns"><button class="btn" data-act="add-go">Добавить</button><button class="btn soft" data-act="add-cancel">Отмена</button></div></div>';
}

function addGo() {
  var A = ui.add, T = today(), text = A.text.trim();
  if (!text) { var i0 = document.getElementById('newTask'); if (i0) i0.focus(); return; }
  if (A.kind === 'event') {
    var d = A.single || T, end = A.end;
    if (A.start && !end) end = addMin(A.start, 60);
    if (A.start && toMin(end) <= toMin(A.start)) { toast('Конец должен быть позже начала.'); return; }
    var clash = overlaps(d, A.start, end);
    var newId = uid();
    S.events.push({ id: newId, title: text, date: d, start: A.start || '', end: A.start ? end : '', place: A.place.trim(), note: '',
      repeat: A.repeat ? 'weekly' : '', until: A.repeat && A.until ? A.until : null, skip: [] });
    ui.add = newAdd();
    save(); render();
    toastAction(clash.length ? 'Добавила. Пересекается с «' + clash[0].title + '» — проверь, точно ли успеешь.'
                             : 'Добавила: ' + shortDate(d) + (A.start ? ', ' + A.start + '–' + end : ', весь день') + (A.repeat ? ', каждую неделю' : ''),
      '📅 В Google', 'ev-google', newId);
    return;
  }
  var when = A.when || 'inbox', due = A.due || null, msg;
  var base = { inbox: false, main: false, est: 0, due: due, step: '', status: 'open', created: T };
  function task(extra) { var t = { id: uid() }; for (var k in base) t[k] = base[k]; for (var e in extra) t[e] = extra[e]; return t; }
  if (when === 'multi') {
    if (!A.multi.length) { toast('Отметь в календаре хотя бы один день подготовки.'); return; }
    var gid = uid();
    S.groups.push({ id: gid, title: text, due: due });
    A.multi.slice().sort().forEach(function (d) { S.tasks.push(task({ text: (A.steps[d] || '').trim() || 'Подготовка', group: gid, plan: d })); });
    msg = 'Подготовка расписана на ' + A.multi.length + ' ' + plural(A.multi.length, 'день', 'дня', 'дней') + '.';
  } else if (when === 'date') {
    if (!A.single) { toast('Нажми на день в календаре.'); return; }
    S.tasks.push(task({ text: text, plan: A.single, time: A.time || '' }));
    msg = 'Записала на ' + shortDate(A.single);
  } else {
    var plan = when === 'today' ? T : when === 'tomorrow' ? addDays(T, 1) : null;
    S.tasks.push(task({ text: text, plan: plan, inbox: when === 'inbox', time: plan ? (A.time || '') : '' }));
    msg = when === 'today' ? 'Добавила на сегодня' : when === 'tomorrow' ? 'Записала на завтра' : when === 'later' ? 'Отложила в «Потом»' : 'Записано. Можно отпустить эту мысль.';
  }
  ui.add = newAdd();
  save(); render();
  var again = document.getElementById('newTask'); if (again) again.focus();
  toast(msg);
}

function carryCard(T) {
  var list = S.tasks.filter(function (t) { return t.status === 'open' && !t.inbox && t.plan && t.plan < T; });
  if (!list.length) return '';
  var h = '<section class="card soft-amber"><h2>Не дошли руки — это нормально</h2>' +
    '<p class="muted">Реши спокойно, что с ними делать. «Уже не важно» — тоже хороший ответ.</p>';
  list.forEach(function (t) {
    h += '<div class="row-item"><div class="t-text">' + fullText(t) + '</div><div class="btns">' +
      btn('carry-done', t.id, t.plan === addDays(T, -1) ? 'Сделано за вчера' : 'Сделано за ' + shortDate(t.plan)) +
      btn('carry-today', t.id, 'Сегодня') + btn('carry-tomorrow', t.id, 'Завтра') +
      btn('carry-later', t.id, 'Потом') + btn('drop', t.id, 'Уже не важно', 'ghost') + '</div></div>';
  });
  return h + '</section>';
}

function scheduleCard(T) {
  var a = agenda(T, keyOf(new Date()));
  if (!a) return '';
  return '<section class="card"><div class="card-head"><h2>Расписание</h2><span class="muted small">мероприятия не входят в 3 главных</span></div>' + a + '</section>';
}

function capacity(T, D) {
  var free = D.free != null ? D.free : S.settings.free;
  var p = plannedMin(T, D), over = p > free;
  var pct = free ? Math.min(100, Math.round(p / free * 100)) : 100;
  var noEst = todayTasks(T).filter(function (t) { return !t.est && t.status === 'open'; }).length;
  return '<section class="card cap">' +
    '<div class="cap-row"><span>Запланировано <b>' + fmtMin(p) + '</b> из ~<b>' + fmtMin(free) + '</b> свободного времени</span>' +
    '<span class="cap-adj"><button class="chip" data-act="free-minus">−30</button><button class="chip" data-act="free-plus">+30</button></span></div>' +
    '<div class="bar' + (over ? ' over' : '') + '"><i style="width:' + pct + '%"></i></div>' +
    (over ? '<p class="note">Похоже, на сегодня набралось больше, чем влезает в день. Дело не в тебе, а в часах. Может, что-то перенести на завтра?</p>' : '') +
    (noEst ? '<p class="muted small">У ' + noEst + ' ' + plural(noEst, 'дела', 'дел', 'дел') + ' не указано время. Нажми на дело, чтобы прикинуть.</p>' : '') +
    '</section>';
}

function enoughCard(T) {
  var mains = todayTasks(T).filter(function (t) { return t.main; });
  if (!mains.length || !mains.every(function (t) { return t.status === 'done'; })) return '';
  return '<section class="card enough"><div class="big">🌿</div><h2>Главное на сегодня сделано</h2>' +
    '<p>' + pick(ENOUGH, T) + '</p><div class="sheet-btns" style="justify-content:center">' +
    '<button class="btn" data-act="close-day">🌙 Закончить день</button></div></section>';
}

function routinesBlock(T, D) {
  var list = routinesToday(T), log = S.rlog[T] || {};
  var need = S.routines.filter(function (r) { return r.mode === 'need' && list.indexOf(r) < 0; });
  var h = '<section class="card"><div class="card-head"><h2>Рутина</h2>' +
    '<span class="muted small">не входит в 3 главных · минимум тоже засчитан</span></div>';
  if (!list.length) h += '<p class="muted">Сегодня по расписанию рутины нет.</p>';
  list.forEach(function (r) {
    var l = log[r.id], sub;
    if (l === 'full') sub = 'Сделано: ' + esc(r.full);
    else if (l === 'min') sub = 'Минимум: ' + esc(r.min) + ' — засчитано полностью';
    else sub = esc(r.full) + ' · ' + fmtMin(r.fullMin) + ' — или минимум: ' + esc(r.min);
    h += '<div class="routine' + (l ? ' done' : '') + '"><span class="r-emoji">' + esc(r.emoji) + '</span>' +
      '<div class="r-body"><div class="r-name">' + (l ? '✓ ' : '') + esc(r.name) + '</div><div class="muted small">' + sub + '</div></div>' +
      '<div class="r-btns">' +
      (l ? btn('r-undo', r.id, 'Отменить', 'ghost')
         : btn('r-full', r.id, 'Сделала', D.hard ? '' : 'primary') + btn('r-min', r.id, 'Минимум', D.hard ? 'primary' : '')) +
      (r.mode === 'need' && !l ? btn('r-remove', r.id, '✕', 'ghost') : '') +
      '</div></div>';
  });
  if (need.length) {
    h += '<div class="need"><div class="muted small">По необходимости — нажми, если сегодня нужно:</div><div class="need-row">';
    need.forEach(function (r) {
      var last = lastDone(r.id, T);
      h += '<button class="chip" data-act="r-need" data-id="' + esc(r.id) + '">＋ ' + esc(r.emoji) + ' ' + esc(r.name) +
        (last != null ? ' <span class="muted">· ' + agoText(last) + '</span>' : '') + '</button>';
    });
    h += '</div></div>';
  }
  return h + '</section>';
}

function taskRow(t, T) {
  var done = t.status === 'done', part = t.progress && t.progress[T], meta = [];
  if (t.time) meta.push('🕐 ' + t.time);
  if (t.est) meta.push('⏱ ' + fmtMin(t.est));
  var di = dueInfo(t, T);
  if (di) meta.push('<span class="' + (di.warm ? 'warm' : '') + '">' + di.text + '</span>');
  if (part && !done) meta.push('<span class="ok">продвинулась сегодня ✓</span>');
  var h = '<div class="task' + (done ? ' done' : '') + '">' +
    '<button class="chk' + (done ? ' on' : '') + '" data-act="toggle" data-id="' + esc(t.id) + '" aria-label="Готово">' + (done ? '✓' : '') + '</button>' +
    '<div class="t-body" data-act="edit" data-id="' + esc(t.id) + '">' + groupLine(t) + '<div class="t-text">' + esc(t.text) + '</div>' +
    (meta.length ? '<div class="t-meta">' + meta.join(' · ') + '</div>' : '') + '</div>' +
    '<div class="t-acts">' +
    (done ? '' : '<button class="mini" data-act="part" data-id="' + esc(t.id) + '" title="Продвинулась, но не закончила">½</button>') +
    '<button class="mini star' + (t.main ? ' on' : '') + '" data-act="star" data-id="' + esc(t.id) + '" title="Главное дело">' + (t.main ? '★' : '☆') + '</button>' +
    '</div></div>';
  if (!done) {
    if (t.step) h += '<div class="step">👣 Первый шаг: ' + esc(t.step) + ' ' + btn('step-done', t.id, 'Сделала шаг') + '</div>';
    else if (t.main) h += '<button class="link step-link" data-act="step" data-id="' + esc(t.id) + '">👣 С чего начать? Придумать шаг на 5 минут</button>';
  }
  return h;
}

function tasksBlock(T, D) {
  var all = todayTasks(T);
  var mains = all.filter(function (t) { return t.main; });
  var smalls = all.filter(function (t) { return !t.main; });
  if (D.hard && !ui.hardAll) {
    var open = mains.concat(smalls).filter(function (t) { return t.status === 'open'; });
    return '<section class="card"><div class="card-head"><h2>Одно дело на сегодня</h2></div>' +
      (open[0] ? taskRow(open[0], T) : '<p class="muted">Открытых дел нет. Можно просто отдыхать.</p>') +
      (open.length > 1 ? '<button class="link" data-act="hard-all">Показать остальное (' + (open.length - 1) + ')</button>' : '') +
      '</section>';
  }
  var h = '<section class="card"><div class="card-head"><h2>Главное</h2><span class="muted small">' + mains.length + ' из ' + MAX_MAIN + '</span></div>';
  if (!mains.length) h += '<p class="muted">Выбери до трёх главных дел (☆ у дела). Тогда будет понятно, когда день засчитан.</p>';
  mains.forEach(function (t) { h += taskRow(t, T); });
  h += '</section><section class="card"><div class="card-head"><h2>Мелкие дела</h2></div>';
  if (!smalls.length) h += '<p class="muted">Пока пусто.</p>';
  smalls.forEach(function (t) { h += taskRow(t, T); });
  return h + '</section>';
}

function inboxBlock() {
  var list = S.tasks.filter(function (t) { return t.status === 'open' && t.inbox; });
  if (!list.length) return '';
  var h = '<section class="card"><div class="card-head"><h2>Входящие</h2><span class="muted small">разбери, когда будет минутка</span></div>';
  list.forEach(function (t) {
    h += '<div class="row-item"><div class="t-text t-body" data-act="edit" data-id="' + esc(t.id) + '">' + fullText(t) + '</div><div class="btns">' +
      btn('to-today', t.id, 'Сегодня') + btn('to-main', t.id, '☆ Главное') + btn('to-later', t.id, 'Потом') +
      btn('del', t.id, '✕', 'ghost') + '</div></div>';
  });
  return h + '</section>';
}

function laterBlock(T) {
  var list = S.tasks.filter(function (t) { return t.status === 'open' && !t.inbox && (!t.plan || t.plan > T); });
  if (!list.length) return '';
  list.sort(function (a, b) { return (a.due || a.plan || '9999').localeCompare(b.due || b.plan || '9999'); });
  var h = '<section class="card"><div class="card-head fold" data-act="fold-later"><h2>Потом <span class="count">' + list.length + '</span></h2>' +
    '<span class="muted small">' + (ui.later ? 'свернуть ▴' : 'показать ▾') + '</span></div>';
  if (!ui.later) return h + '<p class="muted small">Свёрнуто, чтобы не давило. Эти дела никуда не денутся.</p></section>';
  list.forEach(function (t) {
    var meta = [];
    if (t.plan) meta.push('на ' + shortDate(t.plan));
    var di = dueInfo(t, T);
    if (di) meta.push('<span class="' + (di.warm ? 'warm' : '') + '">' + di.text + '</span>');
    if (t.est) meta.push('⏱ ' + fmtMin(t.est));
    h += '<div class="row-item"><div class="t-body" data-act="edit" data-id="' + esc(t.id) + '"><div class="t-text">' + fullText(t) + '</div>' +
      (meta.length ? '<div class="t-meta">' + meta.join(' · ') + '</div>' : '') + '</div>' +
      '<div class="btns">' + btn('to-today', t.id, 'Сегодня') + btn('drop', t.id, 'Уже не важно', 'ghost') + '</div></div>';
  });
  return h + '</section>';
}

function doneBlock(T, closed) {
  var items = doneItems(T), j = jar(T), D = dayOf(T);
  var h = '<section class="card"><div class="card-head"><h2>Сделано сегодня <span class="count">' + items.length + '</span></h2></div>';
  h += items.length ? '<ul class="done-list"><li>' + items.join('</li><li>') + '</li></ul>'
                    : '<p class="muted">Пока пусто. День только начинается, и это нормально.</p>';
  h += '<div class="jar"><div><b>' + j.w + '</b><span>за неделю</span></div><div><b>' + j.m + '</b><span>за месяц</span></div><div><b>' + j.all + '</b><span>всего</span></div></div>' +
    '<p class="muted small">Копилка не сгорает: пропущенный день ничего не отнимает.</p>' +
    '<div class="evening"><label for="praise">За что я себя сегодня похвалю?</label>' +
    '<textarea id="praise" data-input="praise" placeholder="Необязательно. Даже маленькое считается.">' + esc(D.praise || '') + '</textarea></div>';
  h += closed ? '<button class="link" data-act="reopen">Открыть день обратно</button>'
              : '<button class="btn" data-act="close-day">🌙 Закончить день</button>';
  return h + '</section>';
}

function closedView(T) {
  return '<section class="card closed"><div class="big">🌙</div><h2>День закрыт</h2><p>' + pick(CLOSED, T) + '</p>' +
    '<p class="muted">Незаконченные дела спрятаны до завтра. Они никуда не денутся, а ты сейчас отдыхаешь.</p></section>' +
    doneBlock(T, true);
}

function thoughtsBlock() {
  if (!S.thoughts.length) return '';
  var h = '<section class="card"><div class="card-head fold" data-act="fold-thoughts"><h2>💭 Разобранные мысли <span class="count">' + S.thoughts.length + '</span></h2>' +
    '<span class="muted small">' + (ui.thoughts ? 'свернуть ▴' : 'показать ▾') + '</span></div>';
  if (!ui.thoughts) return h + '</section>';
  S.thoughts.forEach(function (t) {
    h += '<div class="thought"><div class="muted small">' + shortDate(t.date) + '</div>' +
      (t.a ? '<div><b>Мысль:</b> ' + esc(t.a) + '</div>' : '') +
      (t.b ? '<div><b>Факты:</b> ' + esc(t.b) + '</div>' : '') +
      (t.c ? '<div><b>Подруге я бы сказала:</b> ' + esc(t.c) + '</div>' : '') +
      (t.d ? '<div><b>По-доброму:</b> ' + esc(t.d) + '</div>' : '') +
      '<button class="link danger" data-act="th-del" data-id="' + esc(t.id) + '">Удалить</button></div>';
  });
  return h + '</section>';
}

/* ===== Календарь =====
   Прошлые дни показывают только сделанное (не «что не успела»), будущие — что запланировано и сроки. */
function shiftMonth(ym, n) {
  var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1 + n;
  var d = new Date(y, m, 1);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1);
}
var MONTHS_NOM = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

function planned(k) { return S.tasks.filter(function (t) { return t.plan === k && !t.inbox && t.status !== 'dropped'; }).sort(byTime); }
function dueOn(k) {
  var seen = {};
  return S.tasks.filter(function (t) {
    if (t.due !== k || t.status !== 'open') return false;
    if (t.group) { if (seen[t.group]) return false; seen[t.group] = 1; }
    return true;
  });
}
function groupTasks(gid) {
  return S.tasks.filter(function (x) { return x.group === gid && x.status !== 'dropped'; })
    .sort(function (a, b) { return (a.plan || '9999').localeCompare(b.plan || '9999'); });
}
function dueWhere(t) {
  if (t.group) {
    var ds = groupTasks(t.group).filter(function (x) { return x.plan; }).map(function (x) { return shortDate(x.plan); });
    return ds.length ? 'готовлюсь: ' + ds.join(', ') : 'дни подготовки ещё не выбраны';
  }
  return t.plan ? 'делаю ' + shortDate(t.plan) : t.inbox ? 'во входящих' : 'в «Потом», без даты';
}
function groupLine(t) {
  var g = t.group ? findGroup(t.group) : null;
  if (!g) return '';
  var list = groupTasks(g.id), n = list.indexOf(t) + 1;
  return '<div class="t-group">📚 ' + esc(g.title) + (list.length > 1 && n ? ' · день ' + n + ' из ' + list.length : '') + '</div>';
}

function calendarView(T) {
  var ym = ui.calMonth || T.slice(0, 7);
  var sel = ui.calDay || T;
  var y = +ym.slice(0, 4), m = +ym.slice(5, 7) - 1;
  var first = new Date(y, m, 1), lead = (first.getDay() + 6) % 7;   // неделя с понедельника
  var days = new Date(y, m + 1, 0).getDate();
  var h = '<section class="card cal"><div class="cal-head">' +
    '<button class="mini" data-act="cal-prev" aria-label="Предыдущий месяц">‹</button>' +
    '<h2>' + MONTHS_NOM[m] + ' ' + y + '</h2>' +
    '<button class="mini" data-act="cal-next" aria-label="Следующий месяц">›</button></div>' +
    '<div class="cal-grid">' + ['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map(function (w) { return '<div class="cal-wd">' + w + '</div>'; }).join('');
  for (var i = 0; i < lead; i++) h += '<div></div>';
  for (var d = 1; d <= days; d++) {
    var k = y + '-' + pad(m + 1) + '-' + pad(d), marks = '';
    if (k < T) {
      var n = doneItems(k).length;
      if (n) marks = '<span class="cal-done">✓' + n + '</span>';
    } else {
      var open = planned(k).filter(function (t) { return t.status === 'open'; }).length;
      for (var j = 0; j < Math.min(open, 3); j++) marks += '<i class="dot"></i>';
      if (open > 3) marks += '<span class="cal-more">+' + (open - 3) + '</span>';
      if (dueOn(k).length) marks += '<i class="dot due"></i>';
      var ne = eventsOn(k).length;
      for (var x = 0; x < Math.min(ne, 2); x++) marks += '<i class="dot ev"></i>';
    }
    h += '<button class="cal-cell' + (k === T ? ' today' : '') + (k === sel ? ' sel' : '') + (k < T ? ' past' : '') +
      '" data-act="cal-day" data-day="' + k + '"><span class="cal-num">' + d + '</span><span class="cal-marks">' + marks + '</span></button>';
  }
  h += '</div><div class="cal-legend muted small"><span><i class="dot"></i> дела</span><span><i class="dot due"></i> срок</span><span><i class="dot ev"></i> мероприятие</span><span><span class="cal-done">✓</span> сделано</span>' +
    (sel !== T || ym !== T.slice(0, 7) ? '<button class="link" data-act="cal-today">К сегодня</button>' : '') + '</div></section>';
  return h + calDayPanel(sel, T);
}

function calDayPanel(k, T) {
  var d = parseKey(k), n = diff(T, k);
  var rel = n === 0 ? ' · сегодня' : n === 1 ? ' · завтра' : n === -1 ? ' · вчера' : '';
  var h = '<section class="card"><div class="card-head"><h2>' + WD[d.getDay()].replace(/^./, function (c) { return c.toUpperCase(); }) + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + rel + '</h2></div>';
  h += agenda(k, keyOf(new Date()));
  if (k >= T) h += '<div class="sheet-btns" style="margin:6px 0 10px"><button class="chip" data-act="ev-new" data-day="' + k + '">＋ Мероприятие</button></div>';
  if (k < T) {
    var items = doneItems(k);
    h += items.length ? '<p class="muted small">Что ты сделала в этот день:</p><ul class="done-list"><li>' + items.join('</li><li>') + '</li></ul>'
                      : '<p class="muted">В этот день ничего не отмечено. Отдыхать — тоже нормально.</p>';
    var pr = (S.days[k] || {}).praise;
    if (pr) h += '<p class="facts">💚 ' + esc(pr) + '</p>';
    return h + '</section>';
  }
  var list = planned(k), dues = dueOn(k).filter(function (t) { return t.plan !== k; });
  var wd = d.getDay(), routineMin = 0, rNames = [];
  S.routines.forEach(function (r) { if (r.mode === 'days' && r.days.indexOf(wd) >= 0) { routineMin += +r.fullMin || 0; rNames.push(r.emoji + ' ' + r.name); } });
  var taskMin = 0; list.forEach(function (t) { taskMin += +t.est || 0; });
  eventsOn(k).forEach(function (e) { taskMin += evDur(e); });
  if (!list.length) h += '<p class="muted">' + (eventsOn(k).length ? 'Задач на этот день пока нет.' : 'На этот день пока ничего не запланировано.') + '</p>';
  list.forEach(function (t) {
    var meta = [];
    if (t.time) meta.push('🕐 ' + t.time);
    if (t.main) meta.push('★ главное');
    if (t.est) meta.push('⏱ ' + fmtMin(t.est));
    var di = dueInfo(t, T); if (di) meta.push('<span class="' + (di.warm ? 'warm' : '') + '">' + di.text + '</span>');
    h += '<div class="task' + (t.status === 'done' ? ' done' : '') + '">' +
      '<button class="chk' + (t.status === 'done' ? ' on' : '') + '" data-act="toggle" data-id="' + esc(t.id) + '" aria-label="Готово">' + (t.status === 'done' ? '✓' : '') + '</button>' +
      '<div class="t-body" data-act="edit" data-id="' + esc(t.id) + '">' + groupLine(t) + '<div class="t-text">' + esc(t.text) + '</div>' +
      (meta.length ? '<div class="t-meta">' + meta.join(' · ') + '</div>' : '') + '</div></div>';
  });
  if (dues.length) {
    h += '<p class="muted small" style="margin-top:12px">Срок в этот день:</p>';
    dues.forEach(function (t) {
      h += '<div class="row-item"><div class="t-body" data-act="edit" data-id="' + esc(t.id) + '"><div class="t-text">⏳ ' + (t.group ? esc((findGroup(t.group) || {}).title || t.text) : esc(t.text)) + '</div>' +
        '<div class="t-meta">' + dueWhere(t) + '</div></div></div>';
    });
  }
  if (rNames.length) h += '<p class="muted small" style="margin-top:12px">Рутина: ' + esc(rNames.join(', ')) + '</p>';
  h += '<p class="muted small">Уже занято примерно ' + fmtMin(routineMin + taskMin) + ' из ~' + fmtMin(S.settings.free) + ' свободного времени.</p>';
  h += '<div class="add-btns"><input id="calTask" autocomplete="off" placeholder="Вписать дело на этот день…">' +
    '<button class="btn" data-act="cal-add">Добавить</button></div>';
  return h + '</section>';
}

function addToDay(k) {
  var input = document.getElementById('calTask');
  var text = input ? input.value.trim() : '';
  if (!text) { if (input) input.focus(); return; }
  S.tasks.push({ id: uid(), text: text, inbox: false, plan: k, main: false, est: 0, due: null, step: '', status: 'open', created: today() });
  save(); render();
  var again = document.getElementById('calTask'); if (again) again.focus();
  toast('Записала на ' + shortDate(k));
}

/* ===== Окна ===== */
function openModal(html) {
  var m = document.getElementById('modal');
  m.innerHTML = '<div class="sheet">' + html + '</div>';
  m.className = 'modal show';
}
function closeModal() {
  stopBreath();
  var m = document.getElementById('modal');
  m.className = 'modal';
  m.innerHTML = '';
  if (pendingRender) { pendingRender = false; render(); }
}
function modalOpen() { return document.getElementById('modal').classList.contains('show'); }

function options(list, value, fmt) {
  return list.map(function (v) { return '<option value="' + v + '"' + (+value === v ? ' selected' : '') + '>' + fmt(v) + '</option>'; }).join('');
}

function editTask(id) {
  var t = findTask(id); if (!t) return;
  var T = today();
  var where = t.inbox ? 'inbox' : t.plan === T ? 'today' : t.plan === addDays(T, 1) ? 'tomorrow' : t.plan ? 'date' : 'later';
  var sel = function (v) { return where === v ? ' selected' : ''; };
  var g = t.group ? findGroup(t.group) : null;
  openModal('<h2>' + (g ? '📚 ' + esc(g.title) : 'Дело') + '</h2>' +
    '<label>' + (g ? 'Мини-план на этот день' : 'Что сделать') + '<textarea id="e-text">' + esc(t.text) + '</textarea></label>' +
    '<label>Сколько примерно займёт<select id="e-est">' + options(EST, t.est || 0, function (v) { return v ? fmtMin(v) : 'не знаю'; }) + '</select></label>' +
    '<label>Когда делаю<select id="e-where">' +
      '<option value="today"' + sel('today') + '>Сегодня</option><option value="tomorrow"' + sel('tomorrow') + '>Завтра</option>' +
      '<option value="date"' + sel('date') + '>В конкретный день</option><option value="later"' + sel('later') + '>Потом, без даты</option>' +
      '<option value="inbox"' + sel('inbox') + '>Во входящих</option></select></label>' +
    '<label id="e-plan-wrap"' + (where === 'date' ? '' : ' style="display:none"') + '>День<input type="date" id="e-plan" value="' + esc(t.plan || '') + '"></label>' +
    '<label>Срок, если есть<input type="date" id="e-due" value="' + esc(t.due || '') + '"></label>' +
    '<label class="row"><input type="checkbox" id="e-main"' + (t.main ? ' checked' : '') + '> Главное дело дня</label>' +
    '<label>Время, если важно<input type="time" id="e-time" value="' + esc(t.time || '') + '"></label>' +
    '<label>Первый шаг на 5 минут<input id="e-step" value="' + esc(t.step || '') + '" placeholder="Например: открыть документ и написать заголовок"></label>' +
    groupSection(t) +
    '<div class="sheet-btns"><button class="btn" data-act="save-task" data-id="' + esc(t.id) + '">Сохранить</button>' +
    '<button class="btn soft" data-act="close">Отмена</button>' +
    '<button class="link" data-act="drop" data-id="' + esc(t.id) + '">Уже не важно</button>' +
    '<button class="link danger" data-act="del" data-id="' + esc(t.id) + '">Удалить</button></div>');
}

/* Google Календарь: открываем его страницу «новое мероприятие» с уже заполненными полями.
   Напоминание ставит сам Google Календарь (по умолчанию — за 30 минут). */
function gcalUrl(e) {
  function stamp(d, t) { return d.replace(/-/g, '') + (t ? 'T' + t.replace(':', '') + '00' : ''); }
  var dates = e.start ? stamp(e.date, e.start) + '/' + stamp(e.date, evEnd(e))
                      : stamp(e.date) + '/' + stamp(addDays(e.date, 1));
  var p = { action: 'TEMPLATE', text: e.title, dates: dates };
  if (e.place) p.location = e.place;
  if (e.note) p.details = e.note;
  try { p.ctz = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (er) {}
  if (e.repeat === 'weekly') p.recur = 'RRULE:FREQ=WEEKLY' + (e.until ? ';UNTIL=' + e.until.replace(/-/g, '') + 'T235959Z' : '');
  return 'https://calendar.google.com/calendar/render?' + Object.keys(p).map(function (k) {
    return k + '=' + encodeURIComponent(p[k]);
  }).join('&');
}
function sendToGoogle(id) {
  var e = findEvent(id); if (!e) return;
  var w = window.open(gcalUrl(e), '_blank');
  if (!w) location.href = gcalUrl(e);
  e.gcal = Date.now();
  save();
}

function eventModal(id, day) {
  var e = id ? findEvent(id) : null;
  var v = e || { title: '', date: day || today(), start: '', end: '', place: '', note: '', repeat: '', until: null };
  var btns = '<button class="btn" data-act="ev-save" data-id="' + esc(id || '') + '" data-day="' + esc(day || v.date) + '">Сохранить</button>' +
    '<button class="btn soft" data-act="close">Отмена</button>';
  if (e) btns = '<button class="btn gcal" data-act="ev-google" data-id="' + esc(id) + '">📅 В Google Календарь</button>' + btns;
  if (e && e.repeat) btns += '<button class="link danger" data-act="ev-skip" data-id="' + esc(id) + '" data-day="' + esc(day) + '">Убрать только ' + shortDate(day) + '</button>' +
    '<button class="link danger" data-act="ev-del" data-id="' + esc(id) + '">Удалить все повторения</button>';
  else if (e) btns += '<button class="link danger" data-act="ev-del" data-id="' + esc(id) + '">Удалить</button>';
  openModal('<h2>🗓 ' + (e ? 'Мероприятие' : 'Новое мероприятие') + '</h2>' +
    (e && e.repeat ? '<p class="muted small">Повторяется каждую неделю. Изменения применятся ко всем повторениям.</p>' : '') +
    '<label>Название<input id="v-title" value="' + esc(v.title) + '" placeholder="Например: пара по маркетингу"></label>' +
    '<label>' + (v.repeat ? 'Первый день' : 'Дата') + '<input type="date" id="v-date" value="' + esc(v.date) + '"></label>' +
    '<div class="time-row"><label>Начало<input type="time" id="v-start" value="' + esc(v.start) + '"></label>' +
    '<label>Конец<input type="time" id="v-end" value="' + esc(v.end) + '"></label></div>' +
    '<p class="muted small">Без времени — на весь день.</p>' +
    '<label>Где<input id="v-place" value="' + esc(v.place) + '"></label>' +
    '<label>Заметка<textarea id="v-note">' + esc(v.note) + '</textarea></label>' +
    '<label>Повтор<select id="v-repeat"><option value="">Не повторять</option><option value="weekly"' + (v.repeat === 'weekly' ? ' selected' : '') + '>Каждую неделю</option></select></label>' +
    '<label>Повторять до (можно не указывать)<input type="date" id="v-until" value="' + esc(v.until || '') + '"></label>' +
    (e && e.gcal ? '<p class="muted small">Уже отправляла в Google Календарь ' + shortDate(keyOf(new Date(e.gcal))) +
      '. Если меняла время или место — отправь ещё раз, а старое событие удали в Google Календаре.</p>' : '') +
    (e && e.repeat && e.skip && e.skip.length ? '<p class="muted small">Убранные отдельные дни в Google не переносятся — их там нужно удалить вручную.</p>' : '') +
    '<div class="sheet-btns">' + btns + '</div>');
  if (!e) setTimeout(function () { var f = document.getElementById('v-title'); if (f) f.focus(); }, 50);
}
function saveEvent(id) {
  var g = function (x) { return document.getElementById(x).value; };
  var title = g('v-title').trim(), date = g('v-date'), start = g('v-start'), end = g('v-end');
  if (!title) { toast('Напиши название.'); return; }
  if (!date) { toast('Выбери дату.'); return; }
  if (start && !end) end = addMin(start, 60);
  if (!start) end = '';
  if (start && toMin(end) <= toMin(start)) { toast('Конец должен быть позже начала.'); return; }
  var e = id ? findEvent(id) : null;
  if (!e) { e = { id: uid(), skip: [] }; S.events.push(e); }
  e.title = title; e.date = date; e.start = start; e.end = end;
  e.place = g('v-place').trim(); e.note = g('v-note').trim();
  e.repeat = g('v-repeat'); e.until = e.repeat ? (g('v-until') || null) : null;
  var clash = overlaps(date, start, end, e.id);
  save(); closeModal(); render();
  toast(clash.length ? 'Сохранила. Пересекается с «' + clash[0].title + '».' : 'Сохранила');
}

function groupSection(t) {
  var g = t.group ? findGroup(t.group) : null;
  if (!g) return '';
  var h = '<h3>Все дни подготовки</h3><ul class="done-list plain">';
  groupTasks(g.id).forEach(function (x) {
    h += '<li>' + (x.status === 'done' ? '✓ ' : '○ ') + (x.plan ? shortDate(x.plan) : 'без даты') + ' — ' + esc(x.text) + (x.id === t.id ? ' <span class="muted">(это)</span>' : '') + '</li>';
  });
  return h + '</ul><label>Добавить ещё день подготовки<input type="date" id="g-date" min="' + today() + '"></label>' +
    '<input id="g-step" placeholder="Мини-план на этот день (можно потом)" style="margin-top:6px">' +
    '<div class="sheet-btns"><button class="chip" data-act="g-add" data-id="' + esc(t.id) + '">＋ Добавить день</button></div>';
}

function saveTask(id) {
  var t = findTask(id); if (!t) return;
  var T = today();
  var text = document.getElementById('e-text').value.trim();
  if (text) t.text = text;
  t.est = +document.getElementById('e-est').value || 0;
  t.due = document.getElementById('e-due').value || null;
  if (t.group) {  // срок общий для всех дней подготовки
    var g = findGroup(t.group); if (g) g.due = t.due;
    S.tasks.forEach(function (x) { if (x.group === t.group) x.due = t.due; });
  }
  t.step = document.getElementById('e-step').value.trim();
  t.time = document.getElementById('e-time').value || '';
  var where = document.getElementById('e-where').value;
  t.inbox = where === 'inbox';
  t.plan = where === 'today' ? T : where === 'tomorrow' ? addDays(T, 1)
         : where === 'date' ? (document.getElementById('e-plan').value || null) : null;
  t.main = document.getElementById('e-main').checked;
  if (t.main && t.plan === T && mainsCount(T, t.id) >= MAX_MAIN) {
    t.main = false;
    toast('Главных уже три — это хороший предел. Дело добавлено как мелкое.');
  }
  save(); closeModal(); render();
}

function stepModal(id) {
  var t = findTask(id); if (!t) return;
  openModal('<h2>👣 С чего начать?</h2><p class="muted">Большое дело страшно начинать целиком. Какой самый маленький шаг можно сделать за 5 минут?</p>' +
    '<p><b>' + fullText(t) + '</b></p>' +
    '<label>Первый шаг<input id="s-step" placeholder="Например: открыть файл и написать план из трёх пунктов"></label>' +
    '<div class="sheet-btns"><button class="btn" data-act="save-step" data-id="' + esc(t.id) + '">Готово</button><button class="btn soft" data-act="close">Отмена</button></div>');
  setTimeout(function () { var el = document.getElementById('s-step'); if (el) el.focus(); }, 50);
}

var breathTimer = null;
function breathe() {
  openModal('<h2>🌬 Минута дыхания</h2><p class="muted">Дыши вместе с кругом: вдох, пауза, выдох, пауза — по 4 секунды. Сбилась — ничего страшного, просто продолжай.</p>' +
    '<div class="breath-wrap"><div class="breath" id="breath"></div><div class="breath-word" id="bword">Приготовься…</div></div>' +
    '<p class="muted small" id="bcount" style="text-align:center"></p>' +
    '<div class="sheet-btns" style="justify-content:center"><button class="btn soft" data-act="close">Закрыть</button></div>');
  var phases = [['Вдох', 1], ['Пауза', 1], ['Выдох', 0.45], ['Пауза', 0.45]], i = 0, total = 16;
  function step() {
    var c = document.getElementById('breath'); if (!c) return;
    if (i >= total) { document.getElementById('bword').textContent = 'Готово 🌿'; document.getElementById('bcount').textContent = 'Можно повторить, если хочется.'; return; }
    var p = phases[i % 4];
    c.style.transform = 'scale(' + p[1] + ')';
    document.getElementById('bword').textContent = p[0];
    document.getElementById('bcount').textContent = 'Круг ' + (Math.floor(i / 4) + 1) + ' из 4';
    i++;
    breathTimer = setTimeout(step, 4000);
  }
  breathTimer = setTimeout(step, 1500);
}
function stopBreath() { clearTimeout(breathTimer); breathTimer = null; }

function thoughtModal() {
  var items = doneItems(today());
  var facts = items.length
    ? '<div class="facts">Факт: сегодня ты уже отметила ' + items.length + ' ' + plural(items.length, 'дело', 'дела', 'дел') + ':<br>' +
      items.map(function (x) { return '✓ ' + x; }).join('<br>') + '</div>'
    : '';
  openModal('<h2>💭 Разобрать мысль</h2><p class="muted">Мысль — это не факт. Давай посмотрим на неё со стороны. Отвечать на всё не обязательно, даже одна строчка помогает.</p>' +
    '<label>Какая мысль крутится?<textarea id="th-a" placeholder="Например: я сегодня сделала слишком мало"></textarea></label>' +
    facts +
    '<label>Какие факты за и против?<textarea id="th-b" placeholder="Что я на самом деле сделала? Что было объективно трудно?"></textarea></label>' +
    '<label>Что бы я сказала подруге с такой мыслью?<textarea id="th-c"></textarea></label>' +
    '<label>Как сказать себе это по-доброму?<textarea id="th-d" placeholder="Например: я сделала то, что смогла, и на сегодня этого хватит"></textarea></label>' +
    '<div class="sheet-btns"><button class="btn" data-act="save-thought">Сохранить</button><button class="btn soft" data-act="close">Закрыть</button></div>');
}
function saveThought() {
  var v = function (id) { return document.getElementById(id).value.trim(); };
  var t = { id: uid(), date: today(), a: v('th-a'), b: v('th-b'), c: v('th-c'), d: v('th-d') };
  closeModal();
  if (!t.a && !t.b && !t.c && !t.d) return;
  S.thoughts.unshift(t);
  save(); render();
  toast('Сохранила. Хорошо, что ты разобрала её, а не держала в себе.');
}

/* Настройки: свободное время и рутина */
var draft = null;
function settingsModal() {
  if (!draft) draft = JSON.parse(JSON.stringify(S.routines));
  var freeOpts = []; for (var m = 120; m <= 720; m += 30) freeOpts.push(m);
  var h = '<h2>⚙ Настройки</h2>' +
    '<label>Сколько обычно свободного времени в день (без пар и дороги)<select id="s-free">' + options(freeOpts, S.settings.free, fmtMin) + '</select></label>' +
    '<h3>Рутина</h3><p class="muted small">«По дням недели» — появляется сама в выбранные дни. «По необходимости» — добавляешь одним нажатием, когда нужно.</p>';
  draft.forEach(function (r, i) {
    h += '<div class="r-edit" data-i="' + i + '">' +
      '<div class="row2"><input class="re-emoji" value="' + esc(r.emoji) + '" maxlength="4"><input class="re-name" value="' + esc(r.name) + '" placeholder="Название"></div>' +
      '<div class="row2"><select class="re-mode"><option value="days"' + (r.mode === 'days' ? ' selected' : '') + '>По дням недели</option>' +
        '<option value="need"' + (r.mode === 'need' ? ' selected' : '') + '>По необходимости</option></select></div>' +
      '<div class="re-days"' + (r.mode === 'days' ? '' : ' style="display:none"') + '>' +
        [1, 2, 3, 4, 5, 6, 0].map(function (d) {
          return '<label><input type="checkbox" value="' + d + '"' + (r.days.indexOf(d) >= 0 ? ' checked' : '') + '>' + WD_SHORT[d] + '</label>';
        }).join('') + '</div>' +
      '<div class="row2"><input class="re-full" value="' + esc(r.full) + '" placeholder="Обычная версия"><select class="re-fullMin">' + options(MINS, r.fullMin, fmtMin) + '</select></div>' +
      '<div class="row2"><input class="re-min" value="' + esc(r.min) + '" placeholder="Минимальная версия"><select class="re-minMin">' + options(MINS, r.minMin, fmtMin) + '</select></div>' +
      '<button class="link danger" data-act="r-del" data-i="' + i + '">Удалить</button></div>';
  });
  h += '<div class="sheet-btns"><button class="chip" data-act="r-add">＋ Добавить рутину</button></div>' +
    '<div class="sheet-btns"><button class="btn" data-act="save-settings">Сохранить</button><button class="btn soft" data-act="cancel-settings">Отмена</button></div>';
  openModal(h);
}
function readSettings() {
  var out = [];
  document.querySelectorAll('.r-edit').forEach(function (el) {
    var r = draft[+el.dataset.i];
    out.push({
      id: r.id,
      emoji: el.querySelector('.re-emoji').value.trim() || '•',
      name: el.querySelector('.re-name').value.trim() || 'Без названия',
      mode: el.querySelector('.re-mode').value,
      days: Array.prototype.map.call(el.querySelectorAll('.re-days input:checked'), function (c) { return +c.value; }),
      full: el.querySelector('.re-full').value.trim(),
      fullMin: +el.querySelector('.re-fullMin').value,
      min: el.querySelector('.re-min').value.trim(),
      minMin: +el.querySelector('.re-minMin').value
    });
  });
  return out;
}

var toastTimer = null;
function toast(msg) {
  var el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('act');
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3500);
}

/* Удаление с кнопкой «Вернуть»: перед удалением запоминаем все данные,
   и пару секунд их можно вернуть одним нажатием. */
var undoSnap = null;
function toastAction(msg, label, act, id) {
  var el = document.getElementById('toast');
  el.innerHTML = esc(msg) + ' <button class="toast-btn" data-act="' + act + '" data-id="' + esc(id) + '">' + label + '</button>';
  el.classList.add('show', 'act');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove('show', 'act'); }, 8000);
}
function toastUndo(msg, snap) {
  undoSnap = snap;
  var el = document.getElementById('toast');
  el.innerHTML = esc(msg) + ' <button class="toast-btn" data-act="undo">Вернуть</button>';
  el.classList.add('show', 'act');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove('show', 'act'); undoSnap = null; }, 7000);
}

/* ===== Действия ===== */

function setPlan(t, plan) {
  var T = today();
  t.inbox = false;
  t.plan = plan;
  if (plan === T && t.main && mainsCount(T, t.id) >= MAX_MAIN) {
    t.main = false;
    toast('Главных уже три. Дело добавлено как мелкое.');
  }
}

function handle(act, id, el) {
  var T = today(), D = dayOf(T), t = id ? findTask(id) : null, r;
  var snap = /^(del|drop|ev-del|ev-skip|th-del)$/.test(act) ? JSON.stringify(S) : null;
  switch (act) {
    case 'undo':
      if (!undoSnap) return;
      S = normalize(JSON.parse(undoSnap)); undoSnap = null;
      save(); render(); toast('Вернула ✓');
      return;
    case 'add-go': addGo(); return;
    case 'add-cancel': ui.add = newAdd(); render(); return;
    case 'when':
      ui.add.when = id; render();
      if (id !== 'date' && id !== 'multi') { var ni = document.getElementById('newTask'); if (ni) ni.focus(); }
      return;
    case 'kind':
      ui.add.kind = id;
      if (id === 'event' && !ui.add.single) ui.add.single = T;
      render();
      var ki = document.getElementById('newTask'); if (ki) ki.focus();
      return;
    case 'ev-new': eventModal(null, el.dataset.day); return;
    case 'ev-edit': eventModal(id, el.dataset.day); return;
    case 'ev-save': saveEvent(id); return;
    case 'ev-google':
      sendToGoogle(id);
      if (modalOpen()) closeModal();
      document.getElementById('toast').classList.remove('show', 'act');
      return;
    case 'ev-skip':
      var es = findEvent(id); if (!es) return;
      es.skip = es.skip || []; es.skip.push(el.dataset.day);
      closeModal(); toastUndo('Убрала только ' + shortDate(el.dataset.day), snap);
      break;
    case 'ev-del':
      S.events = S.events.filter(function (x) { return x.id !== id; });
      closeModal(); toastUndo('Мероприятие удалено', snap);
      break;
    case 'pick-day':
      var k = el.dataset.day;
      if (ui.add.kind === 'event' || ui.add.when === 'date') ui.add.single = k;
      else { var i = ui.add.multi.indexOf(k); if (i >= 0) ui.add.multi.splice(i, 1); else ui.add.multi.push(k); }
      render(); return;
    case 'mini-prev': case 'mini-next':
      ui.add.ym = shiftMonth(ui.add.ym || T.slice(0, 7), act === 'mini-next' ? 1 : -1); render(); return;
    case 'g-add':
      if (!t) return;
      var gd = document.getElementById('g-date').value;
      if (!gd) { toast('Выбери дату.'); return; }
      S.tasks.push({ id: uid(), text: document.getElementById('g-step').value.trim() || 'Подготовка', group: t.group, plan: gd, inbox: false, main: false, est: 0, due: t.due, step: '', status: 'open', created: T });
      save(); render(); editTask(id); toast('Добавила день подготовки: ' + shortDate(gd));
      return;
    case 'toggle':
      if (!t) return;
      if (t.status === 'done') { t.status = 'open'; t.doneDate = null; }
      else { t.status = 'done'; t.doneDate = T; toast(pick(DONE_TOAST, t.id + T)); }
      break;
    case 'part':
      if (!t) return;
      t.progress = t.progress || {};
      if (t.progress[T]) delete t.progress[T];
      else { t.progress[T] = true; toast('Продвинулась — это засчитано.'); }
      break;
    case 'star':
      if (!t) return;
      if (!t.main && mainsCount(T, t.id) >= MAX_MAIN) { toast('Главных уже три — это хороший предел. Остальное пусть будет мелким.'); return; }
      t.main = !t.main;
      break;
    case 'edit': editTask(id); return;
    case 'save-task': saveTask(id); return;
    case 'step': stepModal(id); return;
    case 'save-step':
      if (!t) return;
      t.step = (document.getElementById('s-step').value || '').trim();
      closeModal();
      break;
    case 'step-done':
      if (!t) return;
      t.step = ''; t.progress = t.progress || {}; t.progress[T] = true;
      toast('Шаг сделан! Если хочется, придумай следующий.');
      break;
    case 'carry-done':
      if (!t || t.status !== 'open' || !t.plan || t.plan >= T) return;
      t.status = 'done';
      t.doneDate = t.plan;
      toast('Отмечено за ' + shortDate(t.plan));
      break;
    case 'carry-today': case 'to-today': if (t) setPlan(t, T); break;
    case 'carry-tomorrow': if (t) setPlan(t, addDays(T, 1)); break;
    case 'carry-later': case 'to-later': if (t) setPlan(t, null); break;
    case 'to-main':
      if (!t) return;
      t.main = true; setPlan(t, T);
      break;
    case 'drop':
      if (!t) return;
      t.status = 'dropped'; t.dropDate = T;
      if (modalOpen()) closeModal();
      toastUndo('Отпустила. Это тоже решение.', snap);
      break;
    case 'del':
      if (!t) return;
      S.tasks = S.tasks.filter(function (x) { return x.id !== id; });
      if (modalOpen()) closeModal();
      toastUndo('Дело удалено', snap);
      break;
    case 'r-full': case 'r-min':
      S.rlog[T] = S.rlog[T] || {};
      S.rlog[T][id] = act === 'r-full' ? 'full' : 'min';
      toast(act === 'r-min' ? 'Минимум — тоже засчитано полностью.' : pick(DONE_TOAST, id + T));
      break;
    case 'r-undo':
      if (S.rlog[T]) delete S.rlog[T][id];
      break;
    case 'r-need':
      S.need[T] = S.need[T] || [];
      if (S.need[T].indexOf(id) < 0) S.need[T].push(id);
      break;
    case 'r-remove':
      S.need[T] = (S.need[T] || []).filter(function (x) { return x !== id; });
      break;
    case 'free-minus': case 'free-plus':
      var cur = D.free != null ? D.free : S.settings.free;
      D.free = Math.max(30, cur + (act === 'free-plus' ? 30 : -30));
      break;
    case 'hard':
      D.hard = !D.hard; ui.hardAll = false;
      if (D.hard) toast('Хорошо. Сегодня по минимуму — это тоже забота о себе.');
      break;
    case 'hard-all': ui.hardAll = true; render(); return;
    case 'close-day':
      D.closed = true;
      window.scrollTo(0, 0);
      break;
    case 'reopen': D.closed = false; break;
    case 'fold-later': ui.later = !ui.later; render(); return;
    case 'view-today': ui.view = 'today'; render(); return;
    case 'view-cal': ui.view = 'cal'; render(); return;
    case 'cal-day': ui.calDay = el.dataset.day; render(); return;
    case 'cal-prev': case 'cal-next':
      ui.calMonth = shiftMonth(ui.calMonth || T.slice(0, 7), act === 'cal-next' ? 1 : -1); render(); return;
    case 'cal-today': ui.calDay = T; ui.calMonth = T.slice(0, 7); render(); return;
    case 'cal-add': addToDay(ui.calDay || T); return;
    case 'fold-thoughts': ui.thoughts = !ui.thoughts; render(); return;
    case 'breathe': breathe(); return;
    case 'thought': thoughtModal(); return;
    case 'save-thought': saveThought(); return;
    case 'th-del':
      S.thoughts = S.thoughts.filter(function (x) { return x.id !== id; });
      toastUndo('Запись удалена', snap);
      break;
    case 'settings': draft = null; settingsModal(); return;
    case 'r-add':
      draft = readSettings();
      draft.push({ id: uid(), emoji: '✨', name: '', mode: 'days', days: EVERY.slice(), full: '', fullMin: 30, min: '', minMin: 10 });
      settingsModal(); return;
    case 'r-del':
      draft = readSettings();
      draft.splice(+el.dataset.i, 1);
      settingsModal(); return;
    case 'save-settings':
      S.routines = readSettings();
      S.settings.free = +document.getElementById('s-free').value;
      draft = null; closeModal();
      toast('Сохранила настройки');
      break;
    case 'cancel-settings': draft = null; closeModal(); return;
    case 'transfer': transferModal(); return;
    case 'tr-copy': trCopy(); return;
    case 'tr-file': trFile(); return;
    case 'tr-load': importText(document.getElementById('tr-in').value); return;
    case 'tr-undo': trUndo(); return;
    case 'close': closeModal(); return;
    default: return;
  }
  save();
  render();
}

/* ===== События ===== */
document.addEventListener('click', function (e) {
  if (e.target.id === 'modal') { draft = null; closeModal(); return; }
  var el = e.target.closest('[data-act]');
  if (!el) return;
  handle(el.dataset.act, el.dataset.id, el);
});
document.addEventListener('keydown', function (e) {
  if (e.target.id === 'newTask' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addGo(); }
  if (e.target.id === 'calTask' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addToDay(ui.calDay || today()); }
  if (e.target.id === 's-step' && e.key === 'Enter') { e.preventDefault(); handle('save-step', document.querySelector('[data-act="save-step"]').dataset.id); }
  if (e.key === 'Escape' && modalOpen()) { draft = null; closeModal(); }
});
document.addEventListener('input', function (e) {
  if (e.target.id === 'newTask') {
    var had = !!ui.add.text.trim();
    ui.add.text = e.target.value;
    if (had !== !!ui.add.text.trim()) {  // плашка «Когда сделаю?» появляется или прячется
      render();
      var inp = document.getElementById('newTask');
      inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length);
    }
    return;
  }
  if (e.target.dataset && e.target.dataset.step) { ui.add.steps[e.target.dataset.step] = e.target.value; return; }
  if (e.target.dataset && e.target.dataset.add) {
    var key = e.target.dataset.add;
    ui.add[key] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (key === 'repeat') render();
    return;
  }
  if (e.target.dataset && e.target.dataset.input === 'praise') { dayOf(today()).praise = e.target.value; save(); }
});
document.addEventListener('change', function (e) {
  if (e.target.id === 'e-where') document.getElementById('e-plan-wrap').style.display = e.target.value === 'date' ? '' : 'none';
  if (e.target.classList.contains('re-mode')) {
    e.target.closest('.r-edit').querySelector('.re-days').style.display = e.target.value === 'days' ? '' : 'none';
  }
});
setInterval(function () { if (!document.hidden && renderedDay !== today()) safeRender(); }, 1000);
document.addEventListener('visibilitychange', function () { if (!document.hidden) safeRender(); });
document.addEventListener('focusout', function () { if (pendingRender) setTimeout(safeRender, 0); });

/* Не перерисовывать, пока человек печатает или открыто окно: иначе пропадёт набранный текст */
var pendingRender = false;
function safeRender() {
  var a = document.activeElement;
  if (modalOpen() || (a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA'))) { pendingRender = true; return; }
  pendingRender = false;
  render();
}

/* ===== Перенос между устройствами (вручную) =====
   Все данные — это один текст. Копируешь его на одном устройстве и вставляешь на другом.
   Перед заменой старые данные сохраняются, и их можно вернуть одной кнопкой. */
var BACKUP_KEY = 'calm-planner-backup';

function exportText() { return 'CALM1' + JSON.stringify(S); }

function transferModal(msg) {
  var hasBackup = false;
  try { hasBackup = !!localStorage.getItem(BACKUP_KEY); } catch (e) {}
  var when = S.updatedAt ? new Date(S.updatedAt) : null;
  openModal('<h2>⇄ Перенос на другое устройство</h2>' +
    '<p class="muted">Здесь копируешь все свои дела, рутину и мысли одним текстом и вставляешь на телефоне или ноутбуке.</p>' +
    (msg ? '<p class="facts">' + msg + '</p>' : '') +
    '<h3>1. Отсюда забрать</h3>' +
    '<p class="muted small">Последнее изменение здесь: ' + (when ? when.getDate() + ' ' + MONTHS[when.getMonth()] + ', ' + pad(when.getHours()) + ':' + pad(when.getMinutes()) : 'ещё не было') + '.</p>' +
    '<div class="sheet-btns"><button class="btn" data-act="tr-copy">Скопировать мои данные</button>' +
    '<button class="btn soft" data-act="tr-file">Сохранить файлом</button></div>' +
    '<textarea id="tr-out" readonly style="display:none;margin-top:10px;min-height:90px"></textarea>' +
    '<h3>2. Сюда вставить</h3>' +
    '<p class="muted small">Данные на этом устройстве заменятся теми, что вставишь. Старые я сохраню, их можно вернуть.</p>' +
    '<textarea id="tr-in" placeholder="Вставь сюда скопированный текст (Cmd+V или долгое нажатие → Вставить)"></textarea>' +
    '<div class="sheet-btns"><button class="btn" data-act="tr-load">Загрузить</button>' +
    '<label class="btn soft" style="margin:0;color:var(--sage-ink)">Загрузить из файла<input type="file" id="tr-fileinput" accept=".txt,.json,text/plain,application/json" style="display:none"></label></div>' +
    (hasBackup ? '<div class="sheet-btns"><button class="link" data-act="tr-undo">↩ Вернуть данные, которые были до последней загрузки</button></div>' : '') +
    '<div class="sheet-btns"><button class="btn soft" data-act="close">Закрыть</button></div>' +
    '<p class="muted small">Совет: переноси в одну сторону. Например, вечером с телефона на ноутбук. Если менять дела на обоих устройствах между переносами, останется версия, которую загрузила последней.</p>');
}

function trCopy() {
  var text = exportText();
  var out = document.getElementById('tr-out');
  out.value = text;
  out.style.display = '';
  out.focus(); out.select();
  var done = function () { toast('Скопировано. Вставь на другом устройстве.'); };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(done, function () {
      try { document.execCommand('copy'); done(); } catch (e) { toast('Выдели текст в поле и скопируй вручную.'); }
    });
  } else {
    try { document.execCommand('copy'); done(); } catch (e) { toast('Выдели текст в поле и скопируй вручную.'); }
  }
}

function trFile() {
  try {
    var blob = new Blob([exportText()], { type: 'text/plain' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'спокойный-планер-' + today() + '.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
    toast('Файл сохранён в «Загрузки». Его можно отправить себе через AirDrop или облако.');
  } catch (e) { toast('Не получилось сохранить файл. Попробуй «Скопировать».'); }
}

function importText(text) {
  text = (text || '').trim();
  if (text.indexOf('CALM1') === 0) text = text.slice(5);
  var data;
  try { data = JSON.parse(text); } catch (e) { data = null; }
  if (!data || typeof data !== 'object' || !Array.isArray(data.tasks)) {
    toast('Не похоже на данные планера. Проверь, что скопировалось всё целиком.');
    return;
  }
  try { localStorage.setItem(BACKUP_KEY, JSON.stringify(S)); } catch (e) {}
  S = normalize(data);
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
  closeModal(); render();
  toast('Готово! Данные перенесены (' + S.tasks.length + ' ' + plural(S.tasks.length, 'дело', 'дела', 'дел') + ').');
}

function trUndo() {
  var b = null;
  try { b = JSON.parse(localStorage.getItem(BACKUP_KEY)); } catch (e) {}
  if (!b) return;
  var cur = JSON.stringify(S);
  S = normalize(b);
  try { localStorage.setItem(KEY, JSON.stringify(S)); localStorage.setItem(BACKUP_KEY, cur); } catch (e) {}
  closeModal(); render();
  toast('Вернула данные, которые были раньше.');
}

document.addEventListener('change', function (e) {
  if (e.target.id !== 'tr-fileinput' || !e.target.files || !e.target.files[0]) return;
  var reader = new FileReader();
  reader.onload = function () { importText(String(reader.result)); };
  reader.readAsText(e.target.files[0]);
});

render();

/* Офлайн-приложение: когда планер открыт по ссылке (не как файл), сохраняем его в телефоне,
   чтобы он запускался без интернета, и просим браузер не стирать данные. */
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
    reg.update().catch(function () {});  // при каждом запуске проверять, нет ли новой версии
  }).catch(function () {});
  // Пришла новая версия — один раз тихо перезагрузиться, чтобы сразу её показать
  var hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', function () {
    if (hadController && !window.__reloaded && !modalOpen()) { window.__reloaded = true; location.reload(); }
  });
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
}

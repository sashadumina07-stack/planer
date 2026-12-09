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
function today() { return keyOf(new Date()); }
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
  s.settings = s.settings || { free: 300 };
  return s;
}
function load() {
  var s = null;
  try { s = JSON.parse(localStorage.getItem(KEY)); } catch (e) { s = null; }
  return normalize(s);
}
var S = load();
var ui = { later: false, thoughts: false, hardAll: false };

function save() {
  S.updatedAt = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* место кончилось — не страшно */ }
}
function dayOf(k) { return S.days[k] || (S.days[k] = {}); }
function findTask(id) { for (var i = 0; i < S.tasks.length; i++) if (S.tasks[i].id === id) return S.tasks[i]; return null; }
function findRoutine(id) { for (var i = 0; i < S.routines.length; i++) if (S.routines[i].id === id) return S.routines[i]; return null; }

function todayTasks(T) { return S.tasks.filter(function (t) { return t.plan === T && !t.inbox && t.status !== 'dropped'; }); }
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
  return m;
}

/* Всё, что засчитывается за день: дела, «продвинулась», рутина */
function doneItems(k) {
  var a = [];
  S.tasks.forEach(function (t) {
    if (t.status === 'done' && t.doneDate === k) a.push((t.main ? '★ ' : '') + esc(t.text));
    else if (t.progress && t.progress[k]) a.push(esc(t.text) + ' <span class="muted">— продвинулась</span>');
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

function render() {
  var T = today(), D = dayOf(T), h = '';
  h += header(T, D);
  if (D.closed) {
    h += closedView(T);
  } else {
    h += addBox();
    h += carryCard(T);
    if (D.hard) h += '<section class="card hard-banner"><h2>🌧 Тяжёлый день</h2><p>Сегодня можно по минимуму: одно дело и короткие версии рутины. Это тоже забота о себе, а не слабость.</p></section>';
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

function addBox() {
  return '<section class="card add">' +
    '<input id="newTask" autocomplete="off" placeholder="Что крутится в голове? Запиши и отпусти…">' +
    '<div class="add-btns"><button class="btn" data-act="add-inbox">Во входящие</button>' +
    '<button class="btn soft" data-act="add-today">На сегодня</button></div>' +
    '<div class="hint">Enter — во входящие. Записанное не потеряется, его можно выкинуть из головы.</div></section>';
}

function carryCard(T) {
  var list = S.tasks.filter(function (t) { return t.status === 'open' && !t.inbox && t.plan && t.plan < T; });
  if (!list.length) return '';
  var h = '<section class="card soft-amber"><h2>Не дошли руки — это нормально</h2>' +
    '<p class="muted">Реши спокойно, что с ними делать. «Уже не важно» — тоже хороший ответ.</p>';
  list.forEach(function (t) {
    h += '<div class="row-item"><div class="t-text">' + esc(t.text) + '</div><div class="btns">' +
      btn('carry-today', t.id, 'Сегодня') + btn('carry-tomorrow', t.id, 'Завтра') +
      btn('carry-later', t.id, 'Потом') + btn('drop', t.id, 'Уже не важно', 'ghost') + '</div></div>';
  });
  return h + '</section>';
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
  if (t.est) meta.push('⏱ ' + fmtMin(t.est));
  var di = dueInfo(t, T);
  if (di) meta.push('<span class="' + (di.warm ? 'warm' : '') + '">' + di.text + '</span>');
  if (part && !done) meta.push('<span class="ok">продвинулась сегодня ✓</span>');
  var h = '<div class="task' + (done ? ' done' : '') + '">' +
    '<button class="chk' + (done ? ' on' : '') + '" data-act="toggle" data-id="' + esc(t.id) + '" aria-label="Готово">' + (done ? '✓' : '') + '</button>' +
    '<div class="t-body" data-act="edit" data-id="' + esc(t.id) + '"><div class="t-text">' + esc(t.text) + '</div>' +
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
    h += '<div class="row-item"><div class="t-text t-body" data-act="edit" data-id="' + esc(t.id) + '">' + esc(t.text) + '</div><div class="btns">' +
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
    h += '<div class="row-item"><div class="t-body" data-act="edit" data-id="' + esc(t.id) + '"><div class="t-text">' + esc(t.text) + '</div>' +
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
  openModal('<h2>Дело</h2>' +
    '<label>Что сделать<textarea id="e-text">' + esc(t.text) + '</textarea></label>' +
    '<label>Сколько примерно займёт<select id="e-est">' + options(EST, t.est || 0, function (v) { return v ? fmtMin(v) : 'не знаю'; }) + '</select></label>' +
    '<label>Когда делаю<select id="e-where">' +
      '<option value="today"' + sel('today') + '>Сегодня</option><option value="tomorrow"' + sel('tomorrow') + '>Завтра</option>' +
      '<option value="date"' + sel('date') + '>В конкретный день</option><option value="later"' + sel('later') + '>Потом, без даты</option>' +
      '<option value="inbox"' + sel('inbox') + '>Во входящих</option></select></label>' +
    '<label id="e-plan-wrap"' + (where === 'date' ? '' : ' style="display:none"') + '>День<input type="date" id="e-plan" value="' + esc(t.plan || '') + '"></label>' +
    '<label>Срок, если есть<input type="date" id="e-due" value="' + esc(t.due || '') + '"></label>' +
    '<label class="row"><input type="checkbox" id="e-main"' + (t.main ? ' checked' : '') + '> Главное дело дня</label>' +
    '<label>Первый шаг на 5 минут<input id="e-step" value="' + esc(t.step || '') + '" placeholder="Например: открыть документ и написать заголовок"></label>' +
    '<div class="sheet-btns"><button class="btn" data-act="save-task" data-id="' + esc(t.id) + '">Сохранить</button>' +
    '<button class="btn soft" data-act="close">Отмена</button>' +
    '<button class="link" data-act="drop" data-id="' + esc(t.id) + '">Уже не важно</button>' +
    '<button class="link danger" data-act="del" data-id="' + esc(t.id) + '">Удалить</button></div>');
}

function saveTask(id) {
  var t = findTask(id); if (!t) return;
  var T = today();
  var text = document.getElementById('e-text').value.trim();
  if (text) t.text = text;
  t.est = +document.getElementById('e-est').value || 0;
  t.due = document.getElementById('e-due').value || null;
  t.step = document.getElementById('e-step').value.trim();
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
    '<p><b>' + esc(t.text) + '</b></p>' +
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
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.remove('show'); }, 3500);
}

/* ===== Действия ===== */
function addTask(toToday) {
  var input = document.getElementById('newTask');
  var text = input ? input.value.trim() : '';
  if (!text) { if (input) input.focus(); return; }
  var T = today();
  S.tasks.push({ id: uid(), text: text, inbox: !toToday, plan: toToday ? T : null, main: false, est: 0, due: null, step: '', status: 'open', created: T });
  save(); render();
  var again = document.getElementById('newTask'); if (again) again.focus();
  toast(toToday ? 'Добавила на сегодня' : 'Записано. Можно отпустить эту мысль.');
}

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
  switch (act) {
    case 'add-inbox': addTask(false); return;
    case 'add-today': addTask(true); return;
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
      toast('Отпустила. Это тоже решение.');
      break;
    case 'del':
      if (!t) return;
      S.tasks = S.tasks.filter(function (x) { return x.id !== id; });
      if (modalOpen()) closeModal();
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
    case 'fold-thoughts': ui.thoughts = !ui.thoughts; render(); return;
    case 'breathe': breathe(); return;
    case 'thought': thoughtModal(); return;
    case 'save-thought': saveThought(); return;
    case 'th-del':
      S.thoughts = S.thoughts.filter(function (x) { return x.id !== id; });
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
  if (e.target.id === 'newTask' && e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addTask(false); }
  if (e.target.id === 's-step' && e.key === 'Enter') { e.preventDefault(); handle('save-step', document.querySelector('[data-act="save-step"]').dataset.id); }
  if (e.key === 'Escape' && modalOpen()) { draft = null; closeModal(); }
});
document.addEventListener('input', function (e) {
  if (e.target.dataset && e.target.dataset.input === 'praise') { dayOf(today()).praise = e.target.value; save(); }
});
document.addEventListener('change', function (e) {
  if (e.target.id === 'e-where') document.getElementById('e-plan-wrap').style.display = e.target.value === 'date' ? '' : 'none';
  if (e.target.classList.contains('re-mode')) {
    e.target.closest('.r-edit').querySelector('.re-days').style.display = e.target.value === 'days' ? '' : 'none';
  }
});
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
  navigator.serviceWorker.register('sw.js').catch(function () {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
}

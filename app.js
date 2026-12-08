'use strict';

/* ==========================================================
   دفتر — a small notebook to-do
   Plain static files. No build step, no dependencies.
   ========================================================== */

const KEY = 'daftar.v1';
const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const AR_DAYS = ['الحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
const EN_DAYS = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const EN_MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

const REMIND_STEPS = [null, 0, 5, 10, 15, 30, 60, 120];
const REPEATS = ['once', 'daily', 'weekly'];
const REPEAT_LABEL = { once: 'مرة واحدة', daily: 'يومي', weekly: 'أسبوعي' };
const REPEAT_SHORT = { daily: 'يومي', weekly: 'أسبوعي' };

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const pad2 = n => String(n).padStart(2, '0');
const uid = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const arNum = n => String(n).replace(/\d/g, d => AR_DIGITS[+d]);

function ymd(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function fromYmd(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); }
function addDays(d, n) { const c = new Date(d.getTime()); c.setDate(c.getDate() + n); return c; }
function todayYmd() { return ymd(new Date()); }
function tomorrowYmd() { return ymd(addDays(new Date(), 1)); }
function atTime(dateYmd, hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const d = fromYmd(dateYmd);
  d.setHours(h, m, 0, 0);
  return d;
}
function fmtTime(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  const ap = h >= 12 ? 'PM' : 'AM';
  let hh = h % 12;
  if (hh === 0) hh = 12;
  return `${hh}:${pad2(m)} ${ap}`;
}
function dayStamp(d) {
  return `${EN_DAYS[d.getDay()]} · ${pad2(d.getDate())} ${EN_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
function dayLabel(dateYmd) {
  const t = todayYmd();
  const tm = tomorrowYmd();
  const y = ymd(addDays(new Date(), -1));
  if (dateYmd === t) return 'النهارده';
  if (dateYmd === tm) return 'بكرة';
  if (dateYmd === y) return 'امبارح';
  const d = fromYmd(dateYmd);
  return `${AR_DAYS[d.getDay()]} ${arNum(d.getDate())} ${AR_MONTHS[d.getMonth()]}`;
}
function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/* ---------------- state ---------------- */

let state = loadState();

function loadState() {
  const blank = { view: 'today', hintDismissed: false, tasks: [] };
  let raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { return blank; }
  if (!raw) return blank;
  try {
    const d = JSON.parse(raw);
    const tasks = Array.isArray(d.tasks) ? d.tasks.filter(isTask).map(normalize) : [];
    return {
      view: ['today', 'tomorrow', 'all'].includes(d.view) ? d.view : 'today',
      hintDismissed: !!d.hintDismissed,
      tasks
    };
  } catch (e) { return blank; }
}

function isTask(t) { return t && typeof t === 'object' && typeof t.text === 'string' && typeof t.date === 'string'; }

function normalize(t) {
  return {
    id: t.id || uid(),
    text: String(t.text).slice(0, 200),
    note: typeof t.note === 'string' ? t.note.slice(0, 200) : '',
    date: /^\d{4}-\d{2}-\d{2}$/.test(t.date) ? t.date : todayYmd(),
    time: /^\d{2}:\d{2}$/.test(t.time || '') ? t.time : '',
    remind: REMIND_STEPS.includes(t.remind) ? t.remind : null,
    repeat: REPEATS.includes(t.repeat) ? t.repeat : 'once',
    done: !!t.done,
    createdAt: Number(t.createdAt) || Date.now(),
    notifiedFor: typeof t.notifiedFor === 'string' ? t.notifiedFor : null
  };
}

function saveState() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode / quota */ }
}

/* ---------------- rendering ---------------- */

const els = {
  app: $('#app'),
  list: $('#list'),
  datestamp: $('#datestamp'),
  title: $('#book-title'),
  sub: $('#book-sub'),
  tabs: $('#tabs'),
  hintSlot: $('#hint-slot'),
  bulk: $('#bulk-slot'),
  sheet: $('#sheet'),
  toast: $('#toast'),
  toastMsg: $('#toast-msg'),
  toastAct: $('#toast-act')
};

const ICON_BELL = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0c0 5 2 6 2 6H4s2-1 2-6"/><path d="M10 19a2 2 0 0 0 4 0"/></svg>';
const ICON_CHECK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3.5 10.8 7.6 15 16.5 4.6"/></svg>';
const ICON_X = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3.2 3.2l7.6 7.6M10.8 3.2l-7.6 7.6"/></svg>';

function countLabel(n) {
  if (n === 1) return 'مهمة واحدة';
  if (n === 2) return 'مهمتين';
  if (n <= 10) return `${arNum(n)} مهام`;
  return `${arNum(n)} مهمة`;
}

function doneLabel(n) {
  if (n === 1) return 'واحدة خلصت';
  if (n === 2) return 'اتنين خلصوا';
  return `${arNum(n)} خلصوا`;
}

function viewTasks() {
  const t = todayYmd();
  const tm = tomorrowYmd();
  if (state.view === 'today') return state.tasks.filter(x => x.date === t);
  if (state.view === 'tomorrow') return state.tasks.filter(x => x.date === tm);
  // "all": hide what is already finished on a past day
  return state.tasks.filter(x => !(x.done && x.date < t));
}

function cmpTask(a, b) {
  const ta = a.time || '99:99';
  const tb = b.time || '99:99';
  if (ta !== tb) return ta < tb ? -1 : 1;
  return (a.createdAt || 0) - (b.createdAt || 0);
}

function isLate(t) {
  if (t.done) return false;
  const today = todayYmd();
  if (t.date < today) return true;
  if (t.date === today && t.time) return Date.now() > atTime(t.date, t.time).getTime();
  return false;
}

function taskHtml(t) {
  const late = isLate(t);
  const cls = ['task'];
  if (t.done) cls.push('is-done');
  if (late) cls.push('is-late');
  const meta = [];
  if (t.time) meta.push(`<span class="t-time">${ICON_BELL}<span>${fmtTime(t.time)}</span></span>`);
  if (late) meta.push('<span class="t-late">فات وقته</span>');
  if (t.repeat !== 'once') meta.push(`<span class="t-pill">${REPEAT_SHORT[t.repeat]}</span>`);
  if (t.remind != null && t.time) meta.push(`<span class="t-pill">تذكير</span>`);

  return `<li class="${cls.join(' ')}" data-id="${t.id}">
    <span class="swipe-label" aria-hidden="true">امسح</span>
    <div class="t-row">
      <div class="t-body">
        <div class="t-text">${esc(t.text)}</div>
        ${t.note ? `<div class="t-note">${esc(t.note)}</div>` : ''}
        ${meta.length ? `<div class="t-meta">${meta.join('')}</div>` : ''}
      </div>
      <button class="check" type="button" role="checkbox" aria-checked="${t.done}" aria-label="${t.done ? 'رجّعها' : 'خلصتها'}">${ICON_CHECK}</button>
      <button class="t-del" type="button" aria-label="امسح المهمة">${ICON_X}</button>
    </div>
  </li>`;
}

function render() {
  const tasks = viewTasks();
  const today = todayYmd();

  els.datestamp.textContent = dayStamp(new Date());
  els.title.textContent = state.view === 'today' ? 'دفتر النهارده'
    : state.view === 'tomorrow' ? 'دفتر بكرة'
      : 'الدفتر كله';

  const doneCount = tasks.filter(t => t.done).length;
  els.sub.textContent = tasks.length
    ? countLabel(tasks.length) + (doneCount ? ` · ${doneLabel(doneCount)}` : '')
    : '';

  // group by day
  const groups = new Map();
  tasks.slice().sort(cmpTask).forEach(t => {
    if (!groups.has(t.date)) groups.set(t.date, []);
    groups.get(t.date).push(t);
  });

  const dates = Array.from(groups.keys()).sort();
  let html = '';
  if (!dates.length) {
    html = `<div class="empty">
      <div class="big">${state.view === 'tomorrow' ? 'بكرة فاضي.' : 'الدفتر فاضي.'}</div>
      <div class="small">اكتب أول مهمة من الزرار اللي تحت — سطر واحد بس، ولو عايز وقت وتذكير حدّدهم.</div>
    </div>`;
  }
  dates.forEach(date => {
    const items = groups.get(date);
    const left = items.filter(t => !t.done).length;
    html += `<section class="day">
      <div class="dayhead">
        <span class="dot" aria-hidden="true"></span>
        <span class="dayname">${esc(dayLabel(date))}</span>
        <span class="dcount">${arNum(left)}</span>
      </div>
      <ul class="tasks" style="list-style:none;margin:0;padding:0">
        ${items.map(taskHtml).join('')}
      </ul>
    </section>`;
  });

  els.list.innerHTML = html;

  $$('.tab', els.tabs).forEach(b => {
    const on = b.dataset.view === state.view;
    b.classList.toggle('is-active', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });

  renderHint();
  renderBulk();
  updateBadge();
}

/* the "clear what is done" action only exists while something in this view is done */
function renderBulk() {
  const done = viewTasks().filter(t => t.done).length;
  els.bulk.innerHTML = done
    ? `<div class="bulk"><button class="bulk-btn" id="clear-done" type="button">امسح اللي خلص <span class="bulk-n">${arNum(done)}</span></button></div>`
    : '';
}

function renderHint() {
  const slot = els.hintSlot;
  const supported = 'Notification' in window;
  const granted = supported && Notification.permission === 'granted';
  const hasReminder = state.tasks.some(t => !t.done && t.remind != null && t.time);

  if (granted || state.hintDismissed || !hasReminder || !supported) { slot.innerHTML = ''; return; }

  const installed = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent);

  let copy = 'فعّل الإشعارات عشان الدفتر يفكّرك في معاد المهمة.';
  if (isIOS && !installed) {
    copy = 'على الآيفون: ضيف الدفتر للشاشة الرئيسية الأول (زر المشاركة ← "إضافة إلى الشاشة الرئيسية")، وبعد كده فعّل الإشعارات من جوه التطبيق.';
  }

  slot.innerHTML = `<div class="hint">
    <p>${esc(copy)}</p>
    <div class="hint-actions">
      <button class="hint-btn" type="button" id="hint-allow">فعّل الإشعارات</button>
      <button class="hint-x" type="button" id="hint-dismiss">مش دلوقتي</button>
    </div>
  </div>`;
}

function updateBadge() {
  const left = state.tasks.filter(t => !t.done).length;
  try {
    if (navigator.setAppBadge) {
      if (left > 0) navigator.setAppBadge(left); else navigator.clearAppBadge();
    }
  } catch (e) { /* not supported */ }
}

/* ---------------- sheet ---------------- */

let draft = null;

function openSheet(task, defaultDate) {
  draft = task
    ? JSON.parse(JSON.stringify(task))
    : { id: null, text: '', note: '', date: defaultDate || todayYmd(), time: '', remind: null, repeat: 'once', done: false, createdAt: null, notifiedFor: null };

  $('#sheet-title').textContent = task ? 'تعديل المهمة' : 'مسودة جديدة';
  $('#del').hidden = !task;
  $('#cal-row').hidden = !task;
  $('#f-text').value = draft.text || '';
  $('#f-note').value = draft.note || '';
  $('#f-time').value = draft.time || '';
  $('#f-date').value = draft.date || todayYmd();

  syncSheet();
  document.body.classList.add('sheet-open');
  els.sheet.setAttribute('aria-hidden', 'false');
  setTimeout(() => { try { $('#f-text').focus({ preventScroll: true }); } catch (e) { } }, 260);
}

function closeSheet() {
  document.body.classList.remove('sheet-open');
  els.sheet.setAttribute('aria-hidden', 'true');
  draft = null;
}

function syncSheet() {
  if (!draft) return;

  // time
  const tw = $('#timewrap');
  const hasTime = !!draft.time;
  tw.classList.toggle('has-time', hasTime);
  if (hasTime) {
    const [h, m] = draft.time.split(':').map(Number);
    const ap = h >= 12 ? 'PM' : 'AM';
    let hh = h % 12; if (hh === 0) hh = 12;
    $('#timedisplay').textContent = `${hh}:${pad2(m)}`;
    $('#ampm').textContent = ap;
  } else {
    $('#timedisplay').textContent = '--:--';
    $('#ampm').textContent = '';
  }

  // day chips
  const today = todayYmd(), tm = tomorrowYmd();
  $$('.chip[data-day]').forEach(c => {
    const k = c.dataset.day;
    let on = false;
    if (k === 'today') on = draft.date === today;
    else if (k === 'tomorrow') on = draft.date === tm;
    else if (k === 'pick') on = draft.date !== today && draft.date !== tm;
    c.classList.toggle('is-active', on);
  });
  const dateChip = $('#chip-date');
  const isOther = draft.date !== today && draft.date !== tm;
  dateChip.textContent = isOther ? dayLabel(draft.date) : '+ تاريخ';

  // reminder
  const ri = REMIND_STEPS.indexOf(draft.remind);
  const idx = ri < 0 ? 0 : ri;
  $('#remind-value').textContent = remindLabel(REMIND_STEPS[idx]);
  $('#remind-minus').disabled = idx === 0;
  $('#remind-plus').disabled = idx === REMIND_STEPS.length - 1;
  $('#remind-value').style.color = idx === 0 ? 'var(--muted)' : 'var(--ink)';

  // repeat
  $('#repeat-value').textContent = REPEAT_LABEL[draft.repeat] || REPEAT_LABEL.once;

  // what the calendar event will do, in the same words as the reminder row
  const calHint = $('#cal-hint');
  if (calHint) {
    if (!draft.time) calHint.textContent = 'تنبيه ٩ الصبح';
    else if (!draft.remind) calHint.textContent = 'تنبيه في الميعاد';
    else calHint.textContent = draft.remind === 0
      ? 'تنبيه في الميعاد'
      : `تنبيه قبل ${remindLabel(draft.remind)}`;
  }
}

function remindLabel(v) {
  if (v == null) return 'بدون';
  if (v === 0) return 'في الميعاد';
  if (v < 60) return `${v} دقيقة`;
  if (v === 60) return 'ساعة';
  return 'ساعتين';
}

function flash(el) {
  el.classList.remove('is-flash');
  void el.offsetWidth;
  el.classList.add('is-flash');
  setTimeout(() => el.classList.remove('is-flash'), 400);
}

function saveDraft() {
  const text = $('#f-text').value.trim();
  if (!text) { $('#f-text').focus(); flash($('.field-task')); return; }

  const time = $('#f-time').value || '';
  const next = {
    id: draft.id || uid(),
    text,
    note: $('#f-note').value.trim(),
    date: draft.date || todayYmd(),
    time,
    remind: time ? draft.remind : null,
    repeat: draft.repeat,
    done: !!draft.done,
    createdAt: draft.createdAt || Date.now(),
    notifiedFor: draft.notifiedFor || null
  };

  // a changed schedule gets a fresh reminder
  if (draft.time !== next.time || draft.date !== next.date || draft.remind !== next.remind) next.notifiedFor = null;

  const i = state.tasks.findIndex(t => t.id === next.id);
  if (i >= 0) state.tasks[i] = next; else state.tasks.push(next);

  saveState();
  closeSheet();
  render();

  if (next.remind != null && next.time && !next.done) askPermission(next);
}

async function askPermission(task) {
  if (!('Notification' in window)) { toast('المتصفح ده مش بيدعم الإشعارات'); return; }
  if (Notification.permission === 'denied') {
    toast('الإشعارات مقفولة، افتحها من إعدادات المتصفح');
    return;
  }
  if (Notification.permission === 'granted') {
    toast(`تمام، هفكّرك قبل ${remindLabel(task.remind)}`);
    tick();
    return;
  }
  try {
    const p = await Notification.requestPermission();
    if (p === 'granted') { toast('تمام، هفكّرك في معادها'); tick(); }
    else toast('مفيش إشعارات، هيفضل الدفتر يوريك المهمة بس');
  } catch (e) { toast('مش عارف أطلب إذن الإشعارات'); }
  render();
}

function deleteDraft() {
  if (!draft || !draft.id) return;
  const t = state.tasks.find(x => x.id === draft.id);
  if (!t) return;
  if (!window.confirm(`أمسح "${t.text}"؟`)) return;
  state.tasks = state.tasks.filter(x => x.id !== t.id);
  saveState();
  closeSheet();
  render();
  toast('اتمسحت');
}

/* ---------------- add to calendar ---------------- */

/* The phone calendar is the only thing that can wake him while the app is
   closed. This hands it one event, already filled in, so he only taps Save. */

function icsEscape(s) {
  return String(s)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/* RFC 5545 folds lines at 75 octets; Arabic is multi-byte, so count bytes */
function icsFold(line) {
  const enc = new TextEncoder();
  const out = [];
  let cur = '';
  let bytes = 0;
  for (const ch of String(line)) {
    const n = enc.encode(ch).length;
    if (bytes + n > 74) { out.push(cur); cur = ' '; bytes = 1; }
    cur += ch;
    bytes += n;
  }
  out.push(cur);
  return out.join('\r\n');
}

function icsStamp(dateYmd, hhmm) {
  return dateYmd.replace(/-/g, '') + 'T' + hhmm.replace(':', '') + '00';
}

function icsNowUtc() {
  const d = new Date();
  return `${d.getUTCFullYear()}${pad2(d.getUTCMonth() + 1)}${pad2(d.getUTCDate())}T`
    + `${pad2(d.getUTCHours())}${pad2(d.getUTCMinutes())}${pad2(d.getUTCSeconds())}Z`;
}

/* A task is a point in time, so the calendar gets a short block plus an alarm:
   being reminded is the whole reason for adding it. Times stay local (no Z),
   so the event sits at the hour he wrote, on whatever phone opens it. */
function buildIcs(task) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Daftar//Daftar//AR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    'UID:' + task.id + '@daftar',
    'DTSTAMP:' + icsNowUtc()
  ];

  if (task.time) {
    const [h, m] = task.time.split(':').map(Number);
    const end = new Date(fromYmd(task.date).getTime() + (h * 60 + m + 30) * 60000);
    lines.push('DTSTART:' + icsStamp(task.date, task.time));
    lines.push('DTEND:' + icsStamp(ymd(end), `${pad2(end.getHours())}:${pad2(end.getMinutes())}`));
  } else {
    lines.push('DTSTART;VALUE=DATE:' + task.date.replace(/-/g, ''));
    lines.push('DTEND;VALUE=DATE:' + ymd(addDays(fromYmd(task.date), 1)).replace(/-/g, ''));
  }

  lines.push('SUMMARY:' + icsEscape(task.text));
  if (task.note) lines.push('DESCRIPTION:' + icsEscape(task.note));
  lines.push('STATUS:CONFIRMED');
  lines.push('TRANSP:TRANSPARENT');

  lines.push('BEGIN:VALARM');
  lines.push('ACTION:DISPLAY');
  lines.push('DESCRIPTION:' + icsEscape(task.text));
  if (!task.time) lines.push('TRIGGER:PT9H');
  else if (!task.remind) lines.push('TRIGGER:PT0M');
  else lines.push('TRIGGER:-PT' + task.remind + 'M');
  lines.push('END:VALARM');

  lines.push('END:VEVENT');
  lines.push('END:VCALENDAR');
  return lines.map(icsFold).join('\r\n') + '\r\n';
}

/* plain ASCII on purpose: a browser that cannot take a non-Latin download
   name saves the file as "download", and then Calendar will not open it */
function icsFileName(task) {
  const stamp = task.date.replace(/-/g, '') + (task.time ? '-' + task.time.replace(':', '') : '');
  return 'daftar-' + stamp + '.ics';
}

/* A blob URL plus the download attribute is the combination both sides accept:
   Chrome and Android save it as a file, iOS Safari hands a blob .ics to
   Calendar and shows the add-event sheet. Same bytes either way. */
function saveIcs(ics, filename) {
  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.rel = 'noopener';
  a.href = href;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.dispatchEvent(new MouseEvent('click', { view: window, button: 0, bubbles: true, cancelable: false }));
  a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 10000);
}

function addDraftToCalendar() {
  if (!draft || !draft.id) return;

  const text = $('#f-text').value.trim();
  if (!text) { $('#f-text').focus(); flash($('.field-task')); return; }

  const time = $('#f-time').value || '';
  const task = {
    id: draft.id,
    text,
    note: $('#f-note').value.trim(),
    date: draft.date || todayYmd(),
    time,
    remind: time ? draft.remind : null
  };

  /* the sheet is the source of truth: if he changed the time here, the task
     keeps it too, so the notebook and the calendar never disagree */
  const saved = state.tasks.find(t => t.id === draft.id);
  if (saved) {
    const changed = saved.text !== task.text || saved.note !== task.note ||
      saved.date !== task.date || saved.time !== task.time || saved.remind !== task.remind;
    if (changed) {
      if (saved.time !== task.time || saved.date !== task.date || saved.remind !== task.remind) saved.notifiedFor = null;
      Object.assign(saved, task);
      saveState();
      render();
    }
  }
  Object.assign(draft, task);
  syncSheet();

  saveIcs(buildIcs(task), icsFileName(task));
  toast('الحدث جاهز، دوس حفظ في الكالندر');
}

/* ---------------- actions ---------------- */

function toggleDone(id) {
  const t = state.tasks.find(x => x.id === id);
  if (!t) return;
  t.done = !t.done;

  if (t.done) {
    t.notifiedFor = t.notifiedFor; // keep, so a finished task does not re-fire
    if (t.repeat === 'daily' || t.repeat === 'weekly') {
      const step = t.repeat === 'daily' ? 1 : 7;
      let d = fromYmd(t.date);
      const today = todayYmd();
      do { d = addDays(d, step); } while (ymd(d) <= today);
      const nextDate = ymd(d);
      const dup = state.tasks.some(x => !x.done && x.text === t.text && x.date === nextDate && x.time === t.time);
      if (!dup) {
        state.tasks.push({
          id: uid(),
          text: t.text,
          note: t.note,
          date: nextDate,
          time: t.time,
          remind: t.remind,
          repeat: t.repeat,
          done: false,
          createdAt: Date.now(),
          notifiedFor: null
        });
      }
    }
  }

  saveState();
  render();
}

/* ---------------- delete, undo, clear completed ---------------- */

let undoBatch = null;

/* items: [{ task, index }] - index is where the task sat in state.tasks */
function removeTasks(items, msg) {
  if (!items.length) return;
  const ids = new Set(items.map(it => it.task.id));
  state.tasks = state.tasks.filter(t => !ids.has(t.id));
  saveState();
  render();
  undoBatch = { items };
  toast(msg, { label: 'تراجع', fn: undoDelete });
}

function undoDelete() {
  if (!undoBatch) { hideToast(); return; }
  const items = undoBatch.items.slice().sort((a, b) => a.index - b.index);
  const ids = new Set(state.tasks.map(t => t.id));
  items.forEach(it => {
    if (ids.has(it.task.id)) return;
    state.tasks.splice(Math.min(it.index, state.tasks.length), 0, it.task);
  });
  undoBatch = null;
  saveState();
  render();
  hideToast();
  toast(items.length === 1 ? 'رجّعت المهمة' : `رجّعت ${arNum(items.length)} مهام`);
}

function deleteTask(id) {
  const i = state.tasks.findIndex(t => t.id === id);
  if (i < 0) return;
  removeTasks([{ task: state.tasks[i], index: i }], 'اتمسحت');
}

function clearCompleted() {
  const done = viewTasks().filter(t => t.done);
  if (!done.length) return;
  const items = done
    .map(t => ({ task: t, index: state.tasks.indexOf(t) }))
    .filter(it => it.index >= 0);
  removeTasks(items, done.length === 1 ? 'اتمسحت المهمة اللي خلصت' : `اتمسحت ${arNum(done.length)} مهام`);
}

/* ---------------- notifications ---------------- */

let swReg = null;

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').then(r => { swReg = r; }).catch(() => { });
    navigator.serviceWorker.ready.then(r => { swReg = r; tick(); }).catch(() => { });
  });
}

function iconUrl() { return new URL('icons/icon-192.png', location.href).href; }

async function fireNotification(task, late) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return false;

  const when = task.time ? fmtTime(task.time) : '';
  const title = late ? `فات معادها: ${task.text}` : `تذكير: ${task.text}`;
  const body = late
    ? (when ? `كان معادها ${when}` : 'كان معادها')
    : [when, dayLabel(task.date)].filter(Boolean).join(' · ');

  const opts = {
    body,
    tag: 'task-' + task.id,
    renotify: true,
    dir: 'rtl',
    lang: 'ar',
    icon: iconUrl(),
    badge: iconUrl(),
    data: { url: new URL('./', location.href).href, id: task.id }
  };

  try {
    const reg = swReg || await navigator.serviceWorker.getRegistration();
    if (reg && reg.showNotification) { await reg.showNotification(title, opts); return true; }
  } catch (e) { /* fall through */ }

  try { new Notification(title, opts); return true; } catch (e) { return false; }
}

function tick() {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const now = Date.now();
  let changed = false;

  state.tasks.forEach(t => {
    if (t.done || !t.time || t.remind == null) return;
    const at = atTime(t.date, t.time).getTime() - t.remind * 60000;
    const key = `${t.date} ${t.time} ${t.remind}`;
    if (t.notifiedFor === key) return;
    const diff = now - at;
    if (diff < 0) return;
    if (diff > 6 * 3600 * 1000) { t.notifiedFor = key; changed = true; return; } // too old to be useful
    fireNotification(t, diff > 90000);
    t.notifiedFor = key;
    changed = true;
  });

  if (changed) saveState();
}

setInterval(tick, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { tick(); render(); } });
window.addEventListener('focus', () => { tick(); });

/* ---------------- toast ---------------- */

let toastTimer = null;
let toastAction = null;

function toast(msg, action) {
  els.toastMsg.textContent = msg;
  toastAction = action ? action.fn : null;
  if (action) {
    els.toastAct.textContent = action.label;
    els.toastAct.hidden = false;
  } else {
    els.toastAct.hidden = true;
  }
  els.toast.classList.add('is-on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, action ? 7000 : 2600);
}

function hideToast() {
  clearTimeout(toastTimer);
  els.toast.classList.remove('is-on');
  els.toastAct.hidden = true;
  toastAction = null;
}

/* ---------------- wiring ---------------- */

$('#fab').addEventListener('click', () => {
  openSheet(null, state.view === 'tomorrow' ? tomorrowYmd() : todayYmd());
});

$('#quickadd').addEventListener('click', () => {
  openSheet(null, state.view === 'tomorrow' ? tomorrowYmd() : todayYmd());
});

els.tabs.addEventListener('click', e => {
  const b = e.target.closest('.tab');
  if (!b) return;
  state.view = b.dataset.view;
  saveState();
  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

els.list.addEventListener('click', e => {
  if (Date.now() < clickBlock) return;

  const del = e.target.closest('.t-del');
  if (del) {
    const li = del.closest('.task');
    if (li) deleteTask(li.dataset.id);
    return;
  }

  const row = e.target.closest('.task');
  if (!row) return;
  const id = row.dataset.id;
  if (e.target.closest('.check')) { toggleDone(id); return; }
  const t = state.tasks.find(x => x.id === id);
  if (t) openSheet(t);
});

els.bulk.addEventListener('click', e => {
  if (e.target.closest('#clear-done')) clearCompleted();
});

els.toastAct.addEventListener('click', () => {
  const fn = toastAction;
  if (fn) fn();
});

/* ---------------- swipe the row away ---------------- */

const SWIPE_MIN = 12;     // how far a finger goes before the gesture picks an axis
const SWIPE_DELETE = 96;  // how far left the row has to go to be let go

let swipe = null;
let clickBlock = 0;

els.list.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && e.button !== 0) return;
  const li = e.target.closest('.task');
  if (!li) return;
  if (e.target.closest('.check') || e.target.closest('.t-del')) return;
  swipe = {
    li,
    rowEl: $('.t-row', li),
    id: li.dataset.id,
    x0: e.clientX,
    y0: e.clientY,
    dx: 0,
    axis: null,
    pid: e.pointerId
  };
});

els.list.addEventListener('pointermove', e => {
  if (!swipe || e.pointerId !== swipe.pid) return;
  const dx = e.clientX - swipe.x0;
  const dy = e.clientY - swipe.y0;

  if (!swipe.axis) {
    if (Math.abs(dx) < SWIPE_MIN && Math.abs(dy) < SWIPE_MIN) return;
    swipe.axis = Math.abs(dx) > Math.abs(dy) * 1.3 ? 'x' : 'y';
    if (swipe.axis === 'x') {
      swipe.li.classList.add('is-swiping');
      swipe.rowEl.style.transition = 'none';
      try { swipe.li.setPointerCapture(e.pointerId); } catch (err) { }
    }
  }
  if (swipe.axis !== 'x') return;

  swipe.dx = Math.min(0, dx); // left only
  swipe.rowEl.style.transform = `translate3d(${swipe.dx}px,0,0)`;
});

function endSwipe(e) {
  if (!swipe || (e && e.pointerId !== swipe.pid)) return;
  const s = swipe;
  swipe = null;
  if (s.axis !== 'x') return;

  clickBlock = Date.now() + 400;

  if (s.dx <= -SWIPE_DELETE) {
    s.rowEl.style.transition = 'transform .2s ease, opacity .2s ease';
    s.rowEl.style.transform = 'translate3d(-104%,0,0)';
    s.rowEl.style.opacity = '0';
    setTimeout(() => deleteTask(s.id), 140);
  } else {
    s.rowEl.style.transition = '';
    s.rowEl.style.transform = '';
    s.li.classList.remove('is-swiping');
  }
}

els.list.addEventListener('pointerup', endSwipe);
els.list.addEventListener('pointercancel', endSwipe);

els.hintSlot.addEventListener('click', async e => {
  if (e.target.closest('#hint-dismiss')) { state.hintDismissed = true; saveState(); renderHint(); return; }
  if (e.target.closest('#hint-allow')) {
    const p = await askPermissionSilent();
    if (p === 'granted') { toast('تمام، الإشعارات شغالة'); tick(); }
    else if (p === 'denied') toast('الإشعارات مقفولة من إعدادات المتصفح');
    render();
  }
});

async function askPermissionSilent() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission !== 'default') return Notification.permission;
  try { return await Notification.requestPermission(); } catch (e) { return 'denied'; }
}

/* sheet controls */
$('#cancel').addEventListener('click', closeSheet);
$('#del').addEventListener('click', deleteDraft);
$('#save').addEventListener('click', saveDraft);
$('#cal-add').addEventListener('click', addDraftToCalendar);

$('#f-text').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveDraft(); } });
$('#f-note').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); saveDraft(); } });

$('#f-time').addEventListener('input', e => {
  draft.time = e.target.value || '';
  if (draft.time && draft.remind == null) draft.remind = null;
  syncSheet();
});

$('#chips').addEventListener('click', e => {
  const b = e.target.closest('.chip');
  if (!b) return;
  const k = b.dataset.day;
  if (k === 'today') draft.date = todayYmd();
  else if (k === 'tomorrow') draft.date = tomorrowYmd();
  else if (k === 'pick') {
    const inp = $('#f-date');
    if (inp.showPicker) { try { inp.showPicker(); } catch (err) { inp.click(); } }
    else inp.click();
  }
  syncSheet();
});

$('#f-date').addEventListener('change', e => {
  if (e.target.value) draft.date = e.target.value;
  syncSheet();
});

$('#remind-minus').addEventListener('click', () => stepRemind(-1));
$('#remind-plus').addEventListener('click', () => stepRemind(1));

function stepRemind(dir) {
  let idx = REMIND_STEPS.indexOf(draft.remind);
  if (idx < 0) idx = 0;
  const nextIdx = Math.min(REMIND_STEPS.length - 1, Math.max(0, idx + dir));
  const val = REMIND_STEPS[nextIdx];

  // a reminder needs a time: fill the next round hour so it is visible, never silent
  if (val != null && !draft.time) {
    const d = new Date();
    d.setHours(d.getHours() + 1, 0, 0, 0);
    draft.time = `${pad2(d.getHours())}:00`;
    $('#f-time').value = draft.time;
    toast('حطيت الوقت كده، غيّره لو مش مناسب');
  }
  draft.remind = val;
  syncSheet();
}

$('#repeat-value').addEventListener('click', () => {
  const i = REPEATS.indexOf(draft.repeat);
  draft.repeat = REPEATS[(i + 1) % REPEATS.length];
  syncSheet();
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && document.body.classList.contains('sheet-open')) closeSheet();
});

/* keep the header honest if the app sits open past midnight */
setInterval(() => {
  const d = els.datestamp.textContent;
  const now = dayStamp(new Date());
  if (d !== now) render();
}, 60000);

render();
tick();

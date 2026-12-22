(() => {
'use strict';
const $ = s => document.querySelector(s);
const pad = n => String(n).padStart(2, '0');
const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const KIND = {lecture:'лекция', practice:'практика', seminar:'семинар', lab:'лаб. работа', retake:'пересдача', exam:'экзамен', consult:'консультация'};
const DAY = 864e5;
const dayStart = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const sameDay = (a, b) => dayStart(a).getTime() === dayStart(b).getTime();
const join = (...a) => a.filter(Boolean).map(esc).join(' · ');
const chunk = (a, n) => { const r = []; for (let i = 0; i < a.length; i += n) r.push(a.slice(i, i + n)); return r.length ? r : [[]]; };

let DATA = null, EV = [], si = 0, pi = 0, rotTimer = null, lastPages = 1;

function dayLabel(d, now) {
  const diff = Math.round((dayStart(d) - dayStart(now)) / DAY);
  if (diff === 0) return 'сегодня';
  if (diff === 1) return 'завтра';
  return d.toLocaleDateString('ru-RU', {weekday: 'short', day: 'numeric', month: 'numeric'});
}
function badge(e) {
  if (e.status === 'moved') return '<span class="b moved">перенос</span>';
  if (e.kind === 'retake' || e.kind === 'exam') return `<span class="b retake">${KIND[e.kind]}</span>`;
  return '';
}
function prep(data) {
  return data.events.map(e => ({...e, s: new Date(e.start), e: new Date(e.end)})).sort((a, b) => a.s - b.s);
}

/* слайд 1: аудитории */
function roomCol(room, now) {
  const list = EV.filter(e => e.room === room && sameDay(e.s, now));
  const busy = list.some(e => e.s <= now && now < e.e);
  let marked = false;
  const rows = list.map(e => {
    let st = e.e <= now ? 'past' : (e.s <= now ? 'now' : 'future');
    if (st === 'future' && !busy && !marked) { st = 'next'; marked = true; }
    const prog = st === 'now' ? Math.round((now - e.s) / (e.e - e.s) * 100) : 0;
    return `<div class="row ${st}">
      <div class="time">${hm(e.s)}<small>${hm(e.e)}</small></div>
      <div class="body">
        <div class="subj">${esc(e.subject)}${badge(e)}</div>
        <div class="meta">${join(e.group, e.teacher, !badge(e) && KIND[e.kind])}</div>
        ${st === 'now' ? `<div class="lp"><i style="width:${prog}%"></i></div>` : ''}
      </div></div>`;
  }).join('');
  return `<section class="col"><h2>${esc(room)}<small class="${busy ? 'busy' : ''}">${busy ? 'идёт занятие' : 'свободна'}</small></h2>
    <div class="rows">${rows || '<div class="empty">Сегодня занятий нет</div>'}</div></section>`;
}
function slideRooms(now) {
  const rooms = DATA.settings.rooms || [];
  return [`<div class="cols">${rooms.map(r => roomCol(r, now)).join('')}</div>`];
}

/* слайд 2: преподаватели */
function nextFor(key, now) {
  const m = new Map();
  for (const e of EV) {
    const k = e[key]; if (!k) continue;
    if (!m.has(k)) m.set(k, null);
    if (!m.get(k) && e.e > now) m.set(k, e);
  }
  return [...m.entries()].sort((a, b) => {
    if (!a[1] !== !b[1]) return a[1] ? -1 : 1;
    return a[1] ? a[1].s - b[1].s : a[0].localeCompare(b[0], 'ru');
  });
}
function whenHtml(e, now) {
  const ongoing = e.s <= now;
  return ongoing ? `<span class="tag now">идёт сейчас</span> до ${hm(e.e)}` : `${dayLabel(e.s, now)} ${hm(e.s)}`;
}
function slideTeachers(now) {
  const cards = nextFor('teacher', now).map(([name, e]) => {
    if (!e) return `<div class="card none"><div class="name">${esc(name)}</div><div class="what">ближайших занятий нет</div></div>`;
    const cls = e.s <= now ? 'now' : (sameDay(e.s, now) ? 'soon' : '');
    return `<div class="card ${cls}"><div class="name">${esc(name)}</div>
      <div class="when">${whenHtml(e, now)}${badge(e)}</div>
      <div class="what">${join(e.room, e.group, e.subject)}</div></div>`;
  });
  if (!cards.length) return [];
  return chunk(cards, 12).map(p => `<div class="grid t">${p.join('')}</div>`);
}

/* слайд 3: группы */
function slideGroups(now) {
  const cards = nextFor('group', now).map(([g, e]) => {
    if (!e) return `<div class="card none"><div class="name">${esc(g)}</div><div class="what">ближайших занятий нет</div></div>`;
    const cls = e.s <= now ? 'now' : (sameDay(e.s, now) ? 'soon' : '');
    return `<div class="card ${cls}"><div class="name">${esc(g)}</div>
      <div class="when">${whenHtml(e, now)}${badge(e)}</div>
      <div class="what">${join(e.room, e.subject)}</div><div class="what">${esc(e.teacher)}</div></div>`;
  });
  if (!cards.length) return [];
  return chunk(cards, 12).map(p => `<div class="grid g">${p.join('')}</div>`);
}

/* слайд 4: автобус */
let BUS = [];
const fmtMin = m => m >= 60 ? `${Math.floor(m / 60)} ч ${m % 60} мин` : `${m} мин`;
function departures(now, n = 40) {
  const out = [];
  for (let k = 0; k < 2 && out.length < n; k++) {
    const base = new Date(dayStart(now).getTime() + k * DAY + 12 * 3600e3);
    for (const b of BUS) {
      const [h, m] = b.time.split(':').map(Number);
      const d = new Date(base.getFullYear(), base.getMonth(), base.getDate(), h, m);
      if (d > now) out.push({d, bus: b.bus});
    }
  }
  return out.slice(0, n);
}
function slideBus(now) {
  const dep = departures(now);
  if (!dep.length) return ['<div class="bus"><div class="big"><div class="at">Расписание не задано</div></div></div>'];
  const first = dep[0], mins = Math.max(0, Math.ceil((first.d - now) / 60000));
  const val = mins >= 60
    ? `${Math.floor(mins / 60)}<small>ч</small>${mins % 60}<small>мин</small>`
    : `${mins}<small>мин</small>`;
  const rest = dep.slice(1).map(x =>
    `<div class="it"><b>${hm(x.d)}</b><em>${esc(x.bus)}</em><span>через ${fmtMin(Math.ceil((x.d - now) / 60000))}</span></div>`).join('');
  return [`<div class="bus">
    <div class="big${mins <= 10 ? ' soon' : ''}"><div class="to">Автобус ${esc(first.bus)}</div><div class="mins">${val}</div><div class="at">отправление в ${hm(first.d)}</div></div>
    <div class="list"><h3>Далее</h3>${rest}</div></div>`];
}

const SLIDES = [
  {title: () => 'Сегодня в аудиториях', pages: slideRooms},
  {title: () => 'Преподаватели: ближайшее занятие', pages: slideTeachers},
  {title: () => 'Группы: ближайшее занятие', pages: slideGroups},
  {title: () => 'Автобус до южки', pages: slideBus},
];

/* отрисовка и ротация */
function pagesFor(i, now) {
  try { return SLIDES[i].pages(now); }
  catch (err) { console.error(err); return [`<div class="empty">Ошибка слайда: ${esc(err.message)}</div>`]; }
}
function render(animate) {
  if (!DATA) return;
  const now = new Date(), slide = SLIDES[si];
  const pages = pagesFor(si, now);
  lastPages = pages.length;
  if (pi >= pages.length) pi = 0;
  $('#title').textContent = slide.title() + (pages.length > 1 ? `  ·  ${pi + 1}/${pages.length}` : '');
  $('#stage').innerHTML = `<div class="page" ${animate ? '' : 'style="animation:none"'}>${pages[pi] || ''}</div>`;
  fitBusList();
  $('#dots').innerHTML = SLIDES.map((_, i) => `<i class="${i === si ? 'on' : ''}"></i>`).join('');
}
// обрезка списка по высоте
function fitBusList() {
  const list = document.querySelector('.bus .list');
  if (!list) return;
  const limit = list.getBoundingClientRect().bottom - parseFloat(getComputedStyle(list).paddingBottom);
  const items = [...list.querySelectorAll('.it')];
  for (let i = items.length - 1; i >= 0 && items[i].getBoundingClientRect().bottom > limit; i--) items[i].remove();
}
function restartProgress(sec) {
  const bar = $('#progress i');
  bar.style.transition = 'none'; bar.style.width = '0';
  void bar.offsetWidth;
  bar.style.transition = `width ${sec}s linear`; bar.style.width = '100%';
}
function schedule() {
  const sec = DATA.settings.slide_seconds || 15;
  restartProgress(sec);
  rotTimer = setTimeout(advance, sec * 1000);
}
function go(delta) {
  clearTimeout(rotTimer);
  const now = new Date(), n = SLIDES.length;
  pi += delta;
  let pages = pagesFor(si, now);
  for (let g = 0; g < 2 * n && (!pages.length || pi < 0 || pi >= pages.length); g++) {
    if (pi < 0) { si = (si - 1 + n) % n; pages = pagesFor(si, now); pi = pages.length - 1; }
    else { si = (si + 1) % n; pages = pagesFor(si, now); pi = 0; }
  }
  render(true);
  schedule();
}
const advance = () => go(1);

document.addEventListener('keydown', e => {
  if (!DATA || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === 'ArrowRight') go(1);
  else if (e.key === 'ArrowLeft') go(-1);
  else return;
  e.preventDefault();
});

function tickClock() {
  const n = new Date();
  $('#time').textContent = hm(n);
  $('#date').textContent = n.toLocaleDateString('ru-RU', {weekday: 'long', day: 'numeric', month: 'long'});
}
function checkStale() {
  const age = DATA ? Date.now() - new Date(DATA.checked) : Infinity;
  const el = $('#stale');
  el.hidden = age < 20 * 60e3;
  if (!el.hidden && DATA) el.textContent = `⚠ данные расписания от ${hm(new Date(DATA.checked))}`;
}
function applyTheme() {
  document.documentElement.dataset.theme = DATA.settings.theme === 'light' ? 'light' : 'dark';
}
function parseBus(raw) {
  const rows = Array.isArray(raw)
    ? raw
    : Object.entries(raw || {}).flatMap(([bus, times]) => (Array.isArray(times) ? times : []).map(time => ({time, bus})));
  return rows
    .filter(r => r && /^\d{1,2}:\d{2}$/.test(String(r.time)))
    .map(r => ({time: String(r.time), bus: String(r.bus ?? '')}))
    .sort((a, b) => a.time.localeCompare(b.time, 'en', {numeric: true}) || a.bus.localeCompare(b.bus, 'ru'));
}
async function loadBus() {
  try {
    const r = await fetch('bus.json?_=' + Date.now(), {cache: 'no-store'});
    if (!r.ok) throw new Error('bus.json: HTTP ' + r.status);
    BUS = parseBus(await r.json());
  } catch (e) { console.warn('bus load failed', e); }
}
async function load() {
  loadBus();
  try {
    const r = await fetch('data.json?_=' + Date.now(), {cache: 'no-store'});
    const d = await r.json();
    const changed = !DATA || d.version !== DATA.version;
    if (changed) { const first = !DATA; DATA = d; applyTheme(); EV = prep(d); render(false); if (first) schedule(); }
    else DATA.checked = d.checked;
  } catch (e) { console.warn('load failed', e); }
  checkStale();
}

tickClock();
setInterval(tickClock, 1000);
setInterval(() => render(false), 20000);
setInterval(load, 10000);
setInterval(() => location.reload(), 6 * 3600e3);
load();
})();
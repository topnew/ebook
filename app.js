'use strict';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const $new = s => document.createElement(s);
const on = (event, selector, fn) => {
  if (typeof selector === 'function') return window.addEventListener(event, selector);
  window.addEventListener(event, e => {
    const el = e.target.closest?.(selector);
    if (el) fn.call(el, e);
  });
};
const state = { books: [], book: null, vol: 1 };
const defaults = { theme: 'paper', font: 22, line: 1.9 };
const saved = readJSON('ebook.settings', defaults);
const settings = { ...defaults, ...saved };

function readJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}
function save(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} }
function clamp(n, min, max) { return Math.min(max, Math.max(min, n)); }
function toast(message) {
  const el = $('#toast'); el.textContent = message; el.classList.add('visible');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove('visible'), 3000);
}

function parseCSV(text) {
  text = text.replace(/^\uFEFF/, '');
  const rows = []; let row = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (c === ',' && !quoted) { row.push(cell.trim()); cell = ''; }
    else if ((c === '\n' || c === '\r') && !quoted) {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
      row = []; cell = '';
    } else cell += c;
  }
  row.push(cell.trim()); if (row.some(Boolean)) rows.push(row);
  const headers = rows.shift() || [];
  return rows.map(r => Object.fromEntries(headers.map((h, i) => [h, r[i] || ''])));
}

function applySettings() {
  settings.theme = ['light', 'paper', 'dark'].includes(settings.theme) ? settings.theme : 'paper';
  settings.font = clamp(Number(settings.font) || 22, 16, 34);
  settings.line = clamp(Number(settings.line) || 1.9, 1.4, 2.4);
  document.body.dataset.theme = settings.theme;
  $(':root').style.setProperty('--font-size', settings.font + 'px');
  $(':root').style.setProperty('--line-height', settings.line);
  $('#font-value').textContent = settings.font;
  $('#line-value').textContent = settings.line.toFixed(1);
  $$('[data-set-theme]').forEach(b => b.classList.toggle('active', b.dataset.setTheme === settings.theme));
  settings.fontFamily = settings.fontFamily || 'system-ui';
  $(':root').style.setProperty('--font-family', settings.fontFamily);
  $('#font-family').value = settings.fontFamily;
  settings.bg = ['a.webp', 'b.webp', 'c.webp', 'd.png', 'e.png'].includes(settings.bg) ? settings.bg : 'e.png';
  $('#bg').style.backgroundImage = `url("${settings.bg}")`;
  settings.op = (settings.op >= 0 && settings.op <= 100) ? settings.op : 12;
  $('#bg').style.opacity = settings.op / 100;
  $('out').textContent = settings.op + '%';
  $('#settings input').value = settings.op;
  $$('#settings img').forEach(b => b.classList.toggle('on', b.getAttribute('src') === settings.bg));
  save('ebook.settings', settings);
}
function showLibrary() {
  state.book = null;
  $('#reader').hidden = true; $('#books').hidden = false; $('#title').textContent = '讀萬卷書，行萬里路';
  history.replaceState(null, '', location.pathname);
  window.scrollTo(0, 0);
}
function showBooks() {
  const container = $('#books'); container.replaceChildren();
  for (const book of state.books) {
    const button = $new('button'); button.className = 'book-card';
    const name = $new('span'); name.className = 'name'; name.textContent = book.title;
    const author = $new('span'); author.className = 'author'; author.textContent = book.author;
    const desc = $new('span'); desc.className = 'desc'; desc.textContent = book.description;
    button.append(name, author, desc);
    button.addEventListener('click', () => openBook(book.id, 0));
    container.append(button);
  }
}
async function openBook(id, vol = 1, restore = false) {
  const book = state.books.find(b => b.id === id); if (!book) return toast('找不到這本書');
  vol = clamp(Math.floor(Number(vol) || 0), 0, Number(book.vol));
  const path = book.vol == 1
    ? `lib/${book.id}.txt`
    : `lib/${book.id}/${String(vol).padStart(3, '0')}.txt`;
  let text;
  try {
    let response = await fetch(path);
    // If index (000.txt) doesn't exist, fall back to volume 1
    if (!response.ok && vol === 0) {
      vol = 1;
      response = await fetch(`lib/${book.id}/001.txt`);
    }
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    text = await response.text();
  } catch (error) {
    toast(`無法載入 ${path}`); return;
  }
  state.book = book; state.vol = vol;
  $('#books').hidden = true; $('#reader').hidden = false;
  $('#title').innerHTML = `<b onclick="openBook('${book.id}',1)">${book.title}</b> · ` + (vol < 2 ? `${book.author}${book.vol > 1 ? ` · 共 ${book.vol} 卷` : ''}` : `第 ${vol} 卷`);
  $('#content').innerHTML = text;
  const select = $('#vols'); select.replaceChildren();
  for (let i = 1; i <= Number(book.vol); i++) {
    const option = new Option(`第 ${i} 卷`, String(i)); select.add(option);
  }
  select.value = String(vol);
  $('#prev').disabled = vol <= 1; $('#next').disabled = vol >= Number(book.vol);
  history.replaceState(null, '', `#${encodeURIComponent(book.id)}${vol ? `/${vol}` : ''}`);
  const last = readJSON('ebook.last', {});
  window.scrollTo(0, restore && last.id === id && last.vol === vol ? last.y || 0 : 0);
  save('ebook.last', { id, vol, y: window.scrollY });
  $('nav').hidden = book.vol == 1;
}
function changeVol(n) { if (state.book) openBook(state.book.id, state.vol + n); }

on('click', '#home', showLibrary);
on('click', '#prev', () => changeVol(-1));
on('click', '#next', () => changeVol(1));
on('change', '#vols', e => openBook(state.book.id, Number(e.target.value)));
on('click', '#settings-btn', () => {
  $('#settings').hidden = !$('#settings').hidden;
  $('#settings-btn').setAttribute('aria-expanded', String(!$('#settings').hidden));
});
on('click', e => {
  if ($('#settings').contains(e.target) || $('#settings-btn').contains(e.target)) return;
  $('#settings').hidden = true;
  $('#settings-btn').setAttribute('aria-expanded', 'false');
});
on('click', '#font-down', () => { settings.font--; applySettings(); });
on('click', '#font-up', () => { settings.font++; applySettings(); });
on('click', '#line-down', () => { settings.line = +(settings.line - .1).toFixed(1); applySettings(); });
on('click', '#line-up', () => { settings.line = +(settings.line + .1).toFixed(1); applySettings(); });
on('click', '[data-set-theme]', function(){ settings.theme = this.dataset.setTheme; applySettings(); });
//on('change', '#font-family', function(){ settings.fontFamily = this.value; applySettings(); });
$('#settings input').oninput = e => { settings.op = e.target.value; applySettings(); };
on('click', '#settings img', e => { settings.bg = e.target.getAttribute('src'); applySettings(); });

let specialFontLoaded = false;
async function loadSpecialFont() {
  if (specialFontLoaded) return;
  try {
    const font = new FontFace( 'ToneOzPY', 'url("./ToneOzPyKai.woff2")' );
    await font.load();
    document.fonts.add(font);
    specialFontLoaded = true;
  } catch (err) {
    console.error('Failed to load ToneOzPY font:', err);
    alert('繁体拼音字体加载失败');
    throw err;
  }
}
on('change', '#font-family', async function() {
  const selected = this.value;
  if (selected === 'ToneOzPY') {
    try {
      await loadSpecialFont();
    } catch {
      this.value = settings.fontFamily || 'system-ui'; return;
    }
  }
  settings.fontFamily = selected;
  applySettings();
});

let scrollTimer;
on('scroll', () => {
  if (!state.book) return;
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => save('ebook.last', { id: state.book.id, vol: state.vol, y: window.scrollY }), 200);
});

let lastY = window.scrollY;
on('scroll', () => {
  const y = Math.max(0, window.scrollY);
  $('header').classList.toggle('hide', y > lastY && y > 70);
  lastY = y;
});

const foot = [
  '書山有徑勤為路，學海無涯苦作舟。',
  '黑髮不知勤學早，白首方悔讀書遲。',
  '少壯不努力，老大徒傷悲。',
  '業精於勤，荒於嬉；行成於思，毀於隨。',
  '讀書破萬卷，下筆如有神。',
  '寶劍鋒從磨礪出，梅花香自苦寒來。',
  '一寸光陰一寸金，寸金難買寸光陰。',
  '讀萬卷書，行萬里路。',
  '學而不思則罔，思而不學則殆。',
  '溫故而知新，可以為師矣。',
  '紙上得來終覺淺，絕知此事要躬行。',
  '千里之行，始於足下。',
  '鍥而不捨，金石可鏤。',
  '天行健，君子以自強不息。',
  '非淡泊無以明志，非寧靜無以致遠。',
  '及時當勉勵，歲月不待人。'
];
$('footer').textContent = foot[Math.floor(Math.random() * foot.length)];

async function init() {
  applySettings();
  try {
    const response = await fetch('index.txt');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.books = parseCSV(await response.text()).filter(b => /^[a-zA-Z0-9_-]+$/.test(b.id) && Number.isInteger(Number(b.vol)) && Number(b.vol) > 0);
    showBooks();
    const match = /^#([^/]+)\/(\d+)$/.exec(location.hash);
    if (match) await openBook(decodeURIComponent(match[1]), Number(match[2]));
    else {
      const last = readJSON('ebook.last', null);
      if (last && state.books.some(b => b.id === last.id)) await openBook(last.id, last.vol, true);
    }
  } catch (error) { $('#books').textContent = '無法讀取 index.txt。請使用本機 HTTP 伺服器開啟。'; }
}

on('hashchange', () => {
  const match = /^#([^/]+)\/(\d+)$/.exec(location.hash);
  if (match) openBook(decodeURIComponent(match[1]), Number(match[2]));
  else showLibrary();
});

init();
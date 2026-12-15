import './style.css';
import { arrange, suggestLayout, clampInt, resolveSortKey, sortStudents, BALANCE_ORDERS } from './arrange.js';
import { parseTable, textToRows } from './parse-table.js';
import { extractMeta } from './meta.js';
import { renderChart, renderList, sortLabel, esc, idText } from './render.js';
import { SAMPLE_ROWS } from './sample.js';
import { renderOrderPreview, renderOrderTiles } from './preview.js';
import { t, setLang, applyI18n } from './i18n.js';

// Chỉ thiết lập phòng/giao diện được lưu trên máy. Danh sách thí sinh chỉ nằm trong bộ nhớ của trang
// và mất khi đóng hoặc tải lại trang.
const STORE_KEY = 'xcn-settings-v2';
const DEFAULTS = {
  examName: '',
  school: '',
  subject: '',
  roomName: '',
  examDate: '',
  session: '',
  rows: 7,
  cols: 3,
  deskCount: 21,
  seatsPerDesk: 2,
  sortKey: 'auto',
  fillOrder: 'col',
  balanceCols: true,
  startCorner: 'front-left',
  doorPos: 'front-right',
  teacherPos: 'front-left',
  showProctor2: true,
  showName: true,
  showClass: false,
  showDeskNo: true,
  chartFont: 17,
  uiFont: 18,
  theme: 'light',
  lang: 'vi',
};
// Đổi các mục này thì phải xếp lại từ đầu.
const ARRANGE_KEYS = ['rows', 'cols', 'deskCount', 'seatsPerDesk', 'sortKey', 'fillOrder', 'startCorner', 'balanceCols'];

const $ = (sel) => document.querySelector(sel);
const state = {
  zoom: null, // null: vừa khung; số: tỉ lệ người dùng chọn
  cfg: loadSettings(),
  students: [],
  sheets: [], // trang tính chọn được trong ô "Trang tính"
  allSheets: [], // mọi trang tính của file đang mở (cho "Tải toàn bộ")
  fileName: '',
  sheetName: null, // trang tính đang mở; null khi danh sách lấy từ dữ liệu thử hoặc dán vào
  layout: null,
  seed: 1,
  editing: false,
  editSnapshot: null, // bản sao danh sách + sơ đồ lúc bật chỉnh sửa, để "Huỷ thay đổi"
  editChanged: false, // có thay đổi chưa lưu trong lần chỉnh sửa này
  picking: null, // chỗ đang chờ chọn nơi đổi tới ("deskIdx-seatIdx")
  selected: null, // chỗ đang mở popup ("deskIdx-seatIdx")
  dirty: false, // đã chỉnh sửa thủ công sơ đồ kể từ lần xếp gần nhất
  nextId: 0,
  status: () => t('s1.empty'), // dòng trạng thái mục 1, dạng hàm để đổi ngôn ngữ vẫn viết lại được
};

function loadSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(STORE_KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}
function saveSettings() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state.cfg));
  } catch {
    /* trình duyệt chặn lưu trữ: bỏ qua */
  }
}

let toastTimer;
function toast(msg, isError = false) {
  const box = $('#toast');
  box.textContent = msg;
  box.classList.toggle('error', isError);
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 3500);
}

// ---------- Sự cố ----------
/** Lỗi do không tải được một phần mã của web (máy chủ đang bảo trì, mất mạng, hoặc web vừa được cập nhật). */
function isLoadError(err) {
  return /dynamically imported module|importing a module script failed|error loading dynamically imported module|failed to fetch|load failed|unable to preload/i.test(
    String(err?.message || err),
  );
}

/** Thanh thông báo sự cố ở đầu trang, có nút tải lại. kind: 'load' (không tải được) | 'error' (lỗi khi chạy). */
function showProblem(kind) {
  let bar = $('#problemBar');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'problemBar';
    bar.className = 'problem-bar';
    bar.setAttribute('role', 'alert');
    document.body.prepend(bar);
  }
  bar.innerHTML = `<span>${t(kind === 'load' ? 'problem.load' : 'problem.error')}</span>
    <button type="button" class="btn small primary" data-act="reload">${t('problem.reload')}</button>
    <button type="button" class="btn small ghost" data-act="close" aria-label="${t('problem.close')}">✕</button>`;
  bar.querySelector('[data-act="reload"]').onclick = () => location.reload();
  bar.querySelector('[data-act="close"]').onclick = () => bar.remove();
}

/** Dòng trạng thái ở mục 1. fn trả về HTML theo ngôn ngữ hiện tại. */
function setStatus(fn) {
  state.status = fn;
  $('#listStatus').innerHTML = fn();
}

// ---------- Giao diện chung ----------
function applyTheme() {
  const dark = state.cfg.theme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const btn = $('#themeToggle');
  btn.textContent = dark ? t('theme.light') : t('theme.dark');
  btn.setAttribute('aria-pressed', String(dark));
}
/** Đổi toàn bộ chữ trên giao diện theo state.cfg.lang (mặc định tiếng Việt). */
function applyLang() {
  setLang(state.cfg.lang);
  const lang = state.cfg.lang === 'en' ? 'en' : 'vi';
  document.documentElement.lang = lang;
  document.title = t('app.title');
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('app.description'));
  applyI18n();
  document.querySelectorAll('[data-i18n-n]').forEach((el) => (el.textContent = t('s3.seatsN', Number(el.dataset.i18nN))));
  // Nút đổi ngôn ngữ ghi tên ngôn ngữ kia, bằng chính ngôn ngữ đó.
  $('#langToggle').lang = lang === 'en' ? 'vi' : 'en';
  $('#listStatus').innerHTML = state.status();
  applyTheme();
}
function applyUiFont() {
  document.documentElement.style.fontSize = `${state.cfg.uiFont}px`;
  if (state.layout) fitChart();
}
function fillInputs() {
  document.querySelectorAll('[data-setting]').forEach((el) => {
    const v = state.cfg[el.dataset.setting];
    if (el.type === 'checkbox') el.checked = Boolean(v);
    else if (el.type === 'radio') el.checked = el.value === String(v);
    else el.value = v ?? '';
  });
  $('#chartFontOut').textContent = `${state.cfg.chartFont}px`;
}
function readInput(el) {
  const key = el.dataset.setting;
  if (el.type === 'checkbox') return el.checked;
  if (el.type === 'number' || el.type === 'range' || key === 'seatsPerDesk') return el.value === '' ? '' : Number(el.value);
  return el.value;
}

// ---------- Dữ liệu ----------
function rearrange() {
  const c = state.cfg;
  state.layout = arrange(state.students, {
    rows: c.rows,
    cols: c.cols,
    deskCount: c.deskCount || c.rows * c.cols,
    seatsPerDesk: c.seatsPerDesk,
    sortKey: c.sortKey,
    fillOrder: c.fillOrder,
    startCorner: c.startCorner,
    balanceCols: c.balanceCols,
    seed: state.seed,
  });
  state.selected = null;
  state.dirty = false;
}

function unplaced() {
  const placed = new Set();
  state.layout.desks.forEach((d) => d.seats.forEach((st) => st && placed.add(st)));
  const rest = state.students.filter((st) => !placed.has(st));
  return sortStudents(rest, resolveSortKey(state.students, state.cfg.sortKey), state.seed);
}

function seatOf(student) {
  for (let d = 0; d < state.layout.desks.length; d++) {
    const s = state.layout.desks[d].seats.indexOf(student);
    if (s >= 0) return [d, s];
  }
  return null;
}
function getSeat(key) {
  const [d, s] = key.split('-').map(Number);
  return { desk: state.layout.desks[d], s };
}
function removeStudent(st) {
  const pos = seatOf(st);
  if (pos) state.layout.desks[pos[0]].seats[pos[1]] = null;
  state.students = state.students.filter((x) => x !== st);
}

// ---------- Vẽ ----------
function render() {
  const { layout, cfg, students } = state;
  const rest = unplaced();
  layout.overflow = rest;
  const ui = { editing: state.editing, selected: state.selected, picking: state.picking };
  renderChart($('#chart'), layout, cfg, ui);
  renderList($('#listTable'), layout, rest);

  const capacity = layout.desks.length * layout.seatsPerDesk;
  const placedCount = students.length - rest.length;
  const dropouts = students.filter((s) => s.dropout).length;
  $('#capacityInfo').textContent =
    t('msg.capacity', capacity, layout.desks.length, layout.seatsPerDesk, students.length) + (dropouts ? t('msg.dropouts', dropouts) : '');
  $('#summary').textContent = students.length
    ? t('msg.summary', placedCount, students.length, layout.rows, layout.cols, sortLabel(layout.sortKey)) + (state.dirty ? t('msg.summaryDirty') : '')
    : '';

  const warn = [];
  if (!students.length)
    warn.push(`<div class="note">${t('warn.noList')}</div>`);
  if (rest.length) warn.push(`<div class="warn">${t('warn.unplaced', rest.length)}</div>`);
  if (cfg.deskCount > cfg.rows * cfg.cols) warn.push(`<div class="warn">${t('warn.tooManyDesks', cfg.deskCount, cfg.rows, cfg.cols)}</div>`);
  $('#warnings').innerHTML = warn.join('');

  renderOrderTiles(cfg);
  renderOrderPreview($('#orderPreview'), cfg, students.length);
  $('#balanceField').hidden = !BALANCE_ORDERS.includes(cfg.fillOrder);

  $('#btnReshuffle').hidden = cfg.sortKey !== 'random';
  const eb = $('#btnEdit');
  eb.setAttribute('aria-pressed', String(state.editing));
  eb.textContent = state.editing ? t('edit.on') : t('edit.off');
  document.body.classList.toggle('is-editing', state.editing);
  if (state.editing) {
    const src = state.picking && getSeat(state.picking);
    const who = src?.desk?.seats[src.s];
    $('#editBannerText').innerHTML = who
      ? t('edit.picking', esc(idText(who) || who.name))
      : t('edit.banner') + (state.editChanged ? t('edit.unsaved') : '');
  }
  fitChart();
}

const desktopMq = window.matchMedia('(min-width: 961px)');
const ZOOM_MIN = 0.15;
const ZOOM_MAX = 3;

/** Desktop: khung sơ đồ cao đúng phần còn trống của cột phải, để tự cuộn cả 2 chiều khi phóng to. */
function sizeScroller(print) {
  const scroller = $('.chart-scroll');
  if (print || !desktopMq.matches) {
    scroller.style.height = '';
    return;
  }
  const out = $('.output');
  const top = scroller.getBoundingClientRect().top - out.getBoundingClientRect().top + out.scrollTop;
  const h = out.clientHeight - top - parseFloat(getComputedStyle(out).paddingBottom) - 2;
  scroller.style.height = `${Math.floor(Math.max(320, h))}px`;
}

/** Tỉ lệ để cả sơ đồ nằm gọn trong khung (desktop: vừa cả bề ngang lẫn chiều cao; điện thoại: vừa bề ngang). */
function fitZoom(availWidth) {
  const chart = $('#chart');
  const scroller = $('.chart-scroll');
  const prev = chart.style.zoom;
  chart.style.zoom = '';
  const w = chart.scrollWidth;
  const h = chart.scrollHeight;
  chart.style.zoom = prev;
  const cs = getComputedStyle(scroller);
  const padX = parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight);
  const padY = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const availW = availWidth ?? scroller.clientWidth - padX;
  let z = w > availW && availW > 0 ? availW / w : 1;
  if (availWidth === undefined && desktopMq.matches) {
    const availH = scroller.clientHeight - padY;
    if (availH > 120 && h > availH) z = Math.min(z, availH / h);
  }
  return Math.max(ZOOM_MIN, Math.min(1, z));
}

/** Đặt tỉ lệ sơ đồ: state.zoom = null là "vừa khung". Không ảnh hưởng ảnh/file xuất ra. */
function fitChart(availWidth) {
  const chart = $('#chart');
  const scroller = $('.chart-scroll');
  scroller.classList.toggle('zoomed', state.zoom != null && availWidth === undefined);
  if (!scroller.classList.contains('zoomed')) scroller.style.padding = '';
  sizeScroller(availWidth !== undefined);
  let z = availWidth !== undefined || state.zoom == null ? fitZoom(availWidth) : state.zoom;
  chart.style.zoom = Math.abs(z - 1) < 0.001 ? '' : String(z);
  if (state.zoom == null && availWidth === undefined) {
    // Chữ không co giãn đúng tỉ lệ nên có thể còn tràn vài px: thu thêm cho vừa hẳn.
    for (let i = 0; i < 3; i++) {
      const overY = desktopMq.matches ? scroller.scrollHeight - scroller.clientHeight : 0;
      const overX = scroller.scrollWidth - scroller.clientWidth;
      if (overY <= 0 && overX <= 0) break;
      const k = Math.min(
        overY > 0 ? (scroller.clientHeight - 60) / (scroller.clientHeight - 60 + overY) : 1,
        overX > 0 ? (scroller.clientWidth - 40) / (scroller.clientWidth - 40 + overX) : 1,
      );
      z = Math.max(ZOOM_MIN, z * k * 0.995);
      chart.style.zoom = String(z);
    }
    scroller.scrollLeft = 0;
    scroller.scrollTop = 0;
  }
  $('#zoomVal').textContent = `${Math.round(z * 100)}%`;
  $('#zoomFit').disabled = state.zoom == null;
  positionPop();
}

/**
 * Phóng to/thu nhỏ mà điểm của sơ đồ đang nằm dưới (clientX, clientY) đứng yên tại đó
 * (mặc định: giữa khung). Khi cần, khung được đệm thêm khoảng trống quanh sơ đồ để
 * điểm đó vẫn ghim được dù sơ đồ đang nhỏ hơn khung hoặc đang ở sát mép.
 */
function setZoom(next, clientX, clientY) {
  const scroller = $('.chart-scroll');
  const chart = $('#chart');
  const cur = Number(chart.style.zoom) || 1;
  const z = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, next));
  if (Math.abs(z - cur) < 0.001) return;
  const sr = scroller.getBoundingClientRect();
  const ax = clientX ?? sr.left + scroller.clientWidth / 2;
  const ay = clientY ?? sr.top + scroller.clientHeight / 2;
  const r0 = chart.getBoundingClientRect();
  const fx = (ax - r0.left) / r0.width;
  const fy = (ay - r0.top) / r0.height;
  state.zoom = z;
  fitChart();
  placeChart(ax - fx * chart.getBoundingClientRect().width, ay - fy * chart.getBoundingClientRect().height);
}

/** Đặt góc trên-trái của sơ đồ tại (left, top) trên màn hình, bằng cách chỉnh lề đệm và vị trí cuộn của khung. */
function placeChart(left, top) {
  const scroller = $('.chart-scroll');
  const chart = $('#chart');
  scroller.style.padding = '';
  const cs = getComputedStyle(scroller);
  const base = ['Top', 'Right', 'Bottom', 'Left'].map((k) => parseFloat(cs[`padding${k}`]));
  // Một chiều: vị trí mong muốn P (tính từ mép trong khung), kích thước sơ đồ W, bề rộng khung V.
  const axis = (P, W, V, b0, b1) => {
    const pad0 = Math.max(b0, P);
    const scroll = pad0 - P;
    return [pad0, Math.max(b1, V + scroll - pad0 - W), scroll];
  };
  // Lặp 2 lần vì thanh cuộn hiện/ẩn làm đổi bề rộng khung.
  for (let i = 0; i < 2; i++) {
    const sr = scroller.getBoundingClientRect();
    const r = chart.getBoundingClientRect();
    const [pl, pr, sl] = axis(left - sr.left - scroller.clientLeft, r.width, scroller.clientWidth, base[3], base[1]);
    let [pt, pb, st] = [base[0], base[2], 0];
    if (desktopMq.matches) [pt, pb, st] = axis(top - sr.top - scroller.clientTop, r.height, scroller.clientHeight, base[0], base[2]);
    scroller.style.padding = `${pt}px ${pr}px ${pb}px ${pl}px`;
    scroller.scrollLeft = sl;
    if (desktopMq.matches) scroller.scrollTop = st;
  }
}

function confirmDiscard() {
  if (!confirmSaveEdits()) return false;
  return !state.dirty || window.confirm(t('confirm.discard'));
}

// ---------- Nạp danh sách ----------
const META_KEYS = ['examName', 'school', 'roomName', 'subject', 'examDate', 'session'];

/** Điền thông tin phòng thi đọc được từ đầu file vào mục 2 và tô sáng các ô vừa điền. */
function applyMeta(meta) {
  document.querySelectorAll('.autofilled').forEach((el) => el.classList.remove('autofilled'));
  const keys = META_KEYS.filter((k) => meta[k]);
  for (const k of keys) {
    state.cfg[k] = meta[k];
    const el = document.getElementById(k);
    el.value = meta[k];
    el.classList.add('autofilled');
  }
  if (keys.length) saveSettings();
  return keys;
}

/** sourceLabel: hàm trả về tên nguồn (file, trang tính…) theo ngôn ngữ hiện tại. */
function useRows(rows, sourceLabel, red) {
  const { students, header, headerRow } = parseTable(rows, { red });
  if (!students.length) {
    toast(t('load.none'), true);
    setStatus(() => t('load.failed'));
    return false;
  }
  if (!confirmDiscard()) return false;
  state.students = students;
  state.nextId = students.length;
  const withSbd = students.filter((s) => s.sbd).length;
  const n = students.length;
  const filled = applyMeta(extractMeta(rows, headerRow));
  const dropouts = students.filter((s) => s.dropout);
  setStatus(
    () =>
      t('load.done', n, esc(sourceLabel()), withSbd ? t('load.withSbd', withSbd, n) : t('load.noSbd')) +
      (dropouts.length ? t('load.dropouts', dropouts.length, esc(dropouts.map((s) => s.sbd || s.name).join(', '))) : '') +
      (header ? '' : t('load.noHeader')) +
      (filled.length ? t('load.filled', filled.map((k) => t(`meta.${k}`)).join(', ')) : ''),
  );
  rearrange();
  render();
  return true;
}

async function handleFile(file) {
  if (!file) return;
  setStatus(() => t('load.reading'));
  try {
    const { readFile } = await import('./read-file.js');
    const all = await readFile(file);
    // Bỏ trang tính ẩn (ví dụ trang macro lạ) và trang trống.
    const usable = all.filter((s) => !s.hidden && s.rows.some((r) => r.some(Boolean)));
    state.sheets = usable.length ? usable : all;
    const select = $('#sheetSelect');
    select.innerHTML = state.sheets.map((s, i) => `<option value="${i}">${s.name.replace(/</g, '&lt;')}</option>`).join('');
    $('#sheetField').hidden = state.sheets.length < 2;
    // Mở sẵn trang phòng thi đầu tiên có học sinh; trang "DS…" (danh sách cả khối) chỉ mở khi không có trang nào khác.
    const hasStudents = state.sheets.map((s) => parseTable(s.rows).students.length > 0);
    const room = state.sheets.findIndex((s, i) => hasStudents[i] && !/^DS\d*$/i.test(s.name.trim()));
    const idx = Math.max(0, room >= 0 ? room : hasStudents.indexOf(true));
    select.value = String(idx);
    if (useRows(state.sheets[idx].rows, () => t('src.file', file.name), state.sheets[idx].red)) {
      state.allSheets = all;
      state.fileName = file.name;
      state.sheetName = state.sheets[idx].name;
    }
  } catch (err) {
    console.error(err);
    if (isLoadError(err)) {
      showProblem('load');
      setStatus(() => t('problem.load'));
      return;
    }
    toast(t('load.badFile'), true);
    setStatus(() => t('load.fileError'));
  }
}

// ---------- Chỉnh sửa thủ công trên sơ đồ ----------
// Bật chỉnh sửa: bấm vào ô của một học sinh để mở popup (đổi chỗ, sửa, xoá). Mọi thay đổi chỉ được giữ
// khi bấm "Lưu"; "Huỷ thay đổi" trả lại danh sách và sơ đồ như lúc bật. Quên lưu thì được nhắc.

function enterEdit() {
  state.editSnapshot = structuredClone({ students: state.students, layout: state.layout, nextId: state.nextId });
  state.editing = true;
  state.editChanged = false;
  state.picking = null;
  state.selected = null;
  render();
  toast(t('toast.editOn'));
  // Điện thoại: mọi thao tác chỉnh sửa nằm ở màn hình Sơ đồ.
  if (!desktopMq.matches) gotoTab('chart');
}

/** Thoát chỉnh sửa. save = true: giữ thay đổi; false: trả lại như lúc bật. */
function exitEdit(save) {
  if (!save && state.editSnapshot) {
    state.students = state.editSnapshot.students;
    state.layout = state.editSnapshot.layout;
    state.nextId = state.editSnapshot.nextId;
  }
  if (save && state.editChanged) state.dirty = true;
  const changed = state.editChanged;
  state.editing = false;
  state.editSnapshot = null;
  state.editChanged = false;
  state.picking = null;
  state.selected = null;
  closePop();
  render();
  toast(save ? (changed ? t('edit.saved') : t('toast.editOff')) : t('edit.cancelled'));
}

/**
 * Trước một thao tác cần thoát chỉnh sửa (đổi trang, nạp file, xếp lại, tải file...): nếu còn thay đổi chưa lưu
 * thì hỏi lưu. OK: lưu rồi làm tiếp; Huỷ: ở lại chỉnh sửa, không làm thao tác đó.
 */
function confirmSaveEdits(message = t('edit.remind')) {
  if (!state.editing) return true;
  if (state.editChanged && !window.confirm(message)) return false;
  exitEdit(true);
  return true;
}

function markChanged() {
  state.editChanged = true;
}

/** Đổi chỗ hai ô; ô đích trống thì là chuyển chỗ. */
function moveOrSwap(fromKey, toKey) {
  const A = getSeat(fromKey);
  const B = getSeat(toKey);
  const moved = !B.desk.seats[B.s];
  [A.desk.seats[A.s], B.desk.seats[B.s]] = [B.desk.seats[B.s], A.desk.seats[A.s]];
  markChanged();
  return moved;
}

// ----- Popup trên ô học sinh -----
const pop = () => $('#seatPop');
function closePop() {
  const el = pop();
  el.hidden = true;
  el.innerHTML = '';
  el.dataset.seat = '';
}

/** Đặt popup ngay phía trên ô (không đủ chỗ thì phía dưới), không tràn khỏi màn hình. */
function positionPop() {
  const el = pop();
  if (el.hidden) return;
  const seat = document.querySelector(`#chart [data-seat="${el.dataset.seat}"]`);
  if (!seat) return closePop();
  const r = seat.getBoundingClientRect();
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  const gap = 8;
  let top = r.top - h - gap;
  const below = top < gap;
  if (below) top = r.bottom + gap;
  const left = Math.min(Math.max(gap, r.left + r.width / 2 - w / 2), window.innerWidth - w - gap);
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(Math.min(top, window.innerHeight - h - gap))}px`;
  el.classList.toggle('below', below);
}

function openPop(key, mode = 'menu') {
  const { desk, s } = getSeat(key);
  const st = desk?.seats[s];
  if (!st) return closePop();
  const el = pop();
  const who = `${esc(idText(st))}${st.name ? ` – ${esc(st.name)}` : ''}`;
  if (mode === 'edit') {
    el.innerHTML = `<form class="pop-form" data-form="edit">
      <div class="pop-title">${t('pop.editTitle')}</div>
      <label>${t('pop.sbd')}<input name="sbd" value="${esc(st.sbd)}" autocomplete="off" /></label>
      <label>${t('pop.name')}<input name="name" value="${esc(st.name)}" autocomplete="off" /></label>
      <div class="pop-actions">
        <button type="submit" class="btn small primary">${t('pop.done')}</button>
        <button type="button" class="btn small" data-pop="back">${t('pop.cancel')}</button>
      </div>
    </form>`;
  } else {
    el.innerHTML = `<div class="pop-title">${who}</div>
      <div class="pop-actions">
        <button type="button" class="btn small primary" data-pop="move">${t('pop.move')}</button>
        <button type="button" class="btn small" data-pop="edit">${t('pop.edit')}</button>
        <button type="button" class="btn small danger" data-pop="delete">${t('pop.delete')}</button>
        <button type="button" class="btn small ghost pop-x" data-pop="close" aria-label="${t('pop.close')}">✕</button>
      </div>`;
  }
  el.dataset.seat = key;
  el.hidden = false;
  positionPop();
  (el.querySelector('input') || el.querySelector('button'))?.focus();
}

function selectSeat(key) {
  state.selected = key;
  render();
  openPop(key);
}
function deselect() {
  closePop();
  if (state.selected) {
    state.selected = null;
    render();
  }
}

function bindEditing() {
  $('#btnEdit').addEventListener('click', () => (state.editing ? exitEdit(true) : enterEdit()));
  $('#btnEditSave').addEventListener('click', () => exitEdit(true));
  $('#btnEditCancel').addEventListener('click', () => {
    if (state.editChanged && !window.confirm(t('edit.confirmCancel'))) return;
    exitEdit(false);
  });

  $('#chart').addEventListener('click', (e) => {
    if (!state.editing) return;
    const key = e.target.closest('[data-seat]')?.dataset.seat;
    if (!key) return;
    if (state.picking) {
      const from = state.picking;
      state.picking = null;
      if (from !== key) toast(moveOrSwap(from, key) ? t('edit.moved') : t('edit.swapped'));
      render();
      return;
    }
    const { desk, s } = getSeat(key);
    if (!desk.seats[s] || state.selected === key) return deselect();
    selectSeat(key);
  });

  const el = pop();
  el.addEventListener('click', (e) => {
    const act = e.target.closest('[data-pop]')?.dataset.pop;
    const key = el.dataset.seat;
    if (!act || !key) return;
    if (act === 'close') return deselect();
    if (act === 'back') return openPop(key);
    if (act === 'edit') return openPop(key, 'edit');
    if (act === 'move') {
      closePop();
      state.selected = null;
      state.picking = key;
      render();
      return;
    }
    if (act === 'delete') {
      const { desk, s } = getSeat(key);
      const st = desk.seats[s];
      if (st) {
        removeStudent(st);
        markChanged();
        toast(t('edit.deleted', idText(st) || st.name));
      }
      deselect();
      render();
    }
  });
  el.addEventListener('submit', (e) => {
    e.preventDefault();
    const key = el.dataset.seat;
    const { desk, s } = getSeat(key);
    const st = desk.seats[s];
    const form = new FormData(e.target);
    const sbd = String(form.get('sbd') || '').trim();
    const name = String(form.get('name') || '').replace(/\s+/g, ' ').trim();
    if (st && (sbd !== st.sbd || name !== st.name)) {
      st.sbd = sbd;
      st.name = name;
      markChanged();
    }
    deselect();
    render();
  });

  // Bấm ra ngoài popup và ngoài sơ đồ: đóng popup.
  document.addEventListener('pointerdown', (e) => {
    if (pop().hidden) return;
    if (e.target.closest('#seatPop') || e.target.closest('#chart [data-seat]')) return;
    deselect();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !state.editing) return;
    if (!pop().hidden) deselect();
    else if (state.picking) {
      state.picking = null;
      render();
    }
  });
  $('.chart-scroll').addEventListener('scroll', positionPop);
  window.addEventListener('resize', positionPop);
  // Quên bấm "Lưu" mà đóng hoặc tải lại trang.
  window.addEventListener('beforeunload', (e) => {
    if (state.editing && state.editChanged) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}

// ---------- Thiết lập ----------
function bindSettings() {
  document.querySelectorAll('[data-setting]').forEach((el) => {
    const evt = el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'radio' ? 'change' : 'input';
    el.addEventListener(evt, () => {
      const key = el.dataset.setting;
      el.classList.remove('autofilled');
      let v = readInput(el);
      const numeric = ['rows', 'cols', 'deskCount'].includes(key);
      if (numeric && v === '') return; // đang gõ dở
      if (numeric) v = clampInt(v, 1, key === 'rows' ? 30 : key === 'cols' ? 20 : 600);
      if (ARRANGE_KEYS.includes(key) && !confirmDiscard()) {
        fillInputs();
        return;
      }
      const prevTotal = state.cfg.rows * state.cfg.cols;
      state.cfg[key] = v;
      // Đổi số hàng/dãy khi số bàn đang bằng cả lưới thì số bàn đổi theo.
      if ((key === 'rows' || key === 'cols') && (state.cfg.deskCount === prevTotal || state.cfg.deskCount > state.cfg.rows * state.cfg.cols)) {
        state.cfg.deskCount = state.cfg.rows * state.cfg.cols;
        $('#deskCount').value = state.cfg.deskCount;
      }
      if (key === 'chartFont') $('#chartFontOut').textContent = `${v}px`;
      saveSettings();
      if (ARRANGE_KEYS.includes(key)) rearrange();
      render();
    });
  });

  const fileInput = $('#fileInput');
  fileInput.addEventListener('change', () => {
    handleFile(fileInput.files[0]);
    fileInput.value = '';
  });
  const dz = $('#dropzone');
  ['dragenter', 'dragover'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove('over'); }));
  dz.addEventListener('drop', (e) => handleFile(e.dataTransfer.files[0]));

  $('#sheetSelect').addEventListener('change', (e) => {
    const s = state.sheets[Number(e.target.value)];
    if (s && useRows(s.rows, () => t('src.sheet', s.name), s.red)) state.sheetName = s.name;
  });
  $('#btnTemplate').addEventListener('click', async () => {
    try {
      (await import('./read-file.js')).downloadTemplate();
    } catch (err) {
      console.error(err);
      if (isLoadError(err)) showProblem('load');
      else toast(t('problem.error'), true);
    }
  });
  const notFromFile = () => {
    state.allSheets = [];
    state.fileName = '';
    state.sheetName = null;
  };
  $('#btnSample').addEventListener('click', () => useRows(SAMPLE_ROWS, () => t('src.sample')) && notFromFile());
  $('#btnPasteToggle').addEventListener('click', () => {
    const box = $('#pasteBox');
    box.hidden = !box.hidden;
    if (!box.hidden) $('#pasteText').focus();
  });
  $('#btnPasteApply').addEventListener('click', () => useRows(textToRows($('#pasteText').value), () => t('src.paste')) && notFromFile());
  $('#btnClear').addEventListener('click', () => {
    if (!state.students.length || !window.confirm(t('confirm.clear'))) return;
    state.students = [];
    rearrange();
    setStatus(() => t('status.cleared'));
    render();
  });

  $('#btnSuggest').addEventListener('click', () => {
    const c = state.cfg;
    if (!state.students.length) return toast(t('toast.loadFirst'), true);
    if (!confirmDiscard()) return;
    const g = suggestLayout({ studentCount: state.students.length, seatsPerDesk: c.seatsPerDesk, cols: c.cols });
    Object.assign(c, { rows: g.rows, cols: g.cols, deskCount: g.deskCount });
    fillInputs();
    saveSettings();
    rearrange();
    render();
    toast(t('toast.suggested', g.rows, g.cols, g.deskCount));
  });
  $('#btnReshuffle').addEventListener('click', () => {
    if (!confirmDiscard()) return;
    state.seed = Math.floor(Math.random() * 1e9);
    rearrange();
    render();
  });
  $('#btnReset').addEventListener('click', () => {
    if (!confirmDiscard()) return;
    state.cfg = { ...DEFAULTS, theme: state.cfg.theme, uiFont: state.cfg.uiFont, lang: state.cfg.lang };
    saveSettings();
    fillInputs();
    rearrange();
    render();
    toast(t('toast.reset'));
  });

  $('#themeToggle').addEventListener('click', (e) => {
    const flip = () => {
      state.cfg.theme = state.cfg.theme === 'dark' ? 'light' : 'dark';
      saveSettings();
      applyTheme();
    };
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!document.startViewTransition || reduce) return flip();
    // Giao diện mới lan ra thành hình tròn từ tâm nút bấm, phủ tới góc xa nhất của màn hình.
    const r = e.currentTarget.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const y = r.top + r.height / 2;
    const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(flip);
    vt.ready.then(() => {
      document.documentElement.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${radius}px at ${x}px ${y}px)`] },
        { duration: 600, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', pseudoElement: '::view-transition-new(root)' },
      );
    });
  });
  $('#langToggle').addEventListener('click', () => {
    state.cfg.lang = state.cfg.lang === 'en' ? 'vi' : 'en';
    saveSettings();
    applyLang();
    render();
  });
  $('#fsUp').addEventListener('click', () => {
    state.cfg.uiFont = Math.min(26, state.cfg.uiFont + 1);
    saveSettings();
    applyUiFont();
  });
  $('#fsDown').addEventListener('click', () => {
    state.cfg.uiFont = Math.max(14, state.cfg.uiFont - 1);
    saveSettings();
    applyUiFont();
  });
}

// ---------- Xuất file ----------
// ---------- Tải toàn bộ (ZIP) ----------
// Kích thước từng phòng nhớ theo tên phòng (chỉ là thông tin phòng học, không phải dữ liệu học sinh).
const SIZES_KEY = 'xcn-room-sizes-v1';
function loadSizes() {
  try {
    return JSON.parse(localStorage.getItem(SIZES_KEY) || '{}');
  } catch {
    return {};
  }
}
function saveSizes(sizes) {
  try {
    localStorage.setItem(SIZES_KEY, JSON.stringify(sizes));
  } catch {
    /* trình duyệt chặn lưu trữ: bỏ qua */
  }
}

const batch = { rooms: [], sizes: {}, busy: false, mod: null };

const isOpenRoom = (room) => room.name === state.sheetName;
function batchSize(room) {
  if (isOpenRoom(room)) return { rows: state.layout.rows, cols: state.layout.cols, seatsPerDesk: state.layout.seatsPerDesk };
  const { cleanSize } = batch.mod;
  return cleanSize(batch.sizes[room.roomName] || { rows: state.cfg.rows, cols: state.cfg.cols, seatsPerDesk: state.cfg.seatsPerDesk });
}
/** Số chỗ còn thiếu của một phòng (0 nếu đủ). */
function batchShortage(room) {
  if (isOpenRoom(room)) return state.layout.overflow?.length || 0;
  return Math.max(0, room.students.length - batch.mod.capacity(batchSize(room)));
}

function renderBatch() {
  const rooms = batch.rooms;
  const roomCount = rooms.filter((r) => r.isRoom).length;
  $('#batchIntro').innerHTML = t('batch.intro', esc(state.fileName), roomCount, rooms.length - roomCount);
  const head = ['colSheet', 'colRoom', 'colCount', 'colRows', 'colCols', 'colSpd', 'colStatus'].map((k) => `<th>${t(`batch.${k}`)}</th>`).join('');
  const body = rooms
    .map((room, i) => {
      if (!room.isRoom) {
        return `<tr class="skip"><td>${esc(room.name)}</td><td colspan="5"></td><td>${t(`batch.skip.${room.reason}`)}</td></tr>`;
      }
      const size = batchSize(room);
      const short = batchShortage(room);
      const open = isOpenRoom(room);
      const num = (field, max) =>
        `<input type="number" min="1" max="${max}" data-room="${i}" data-field="${field}" value="${size[field]}"${open ? ' disabled' : ''} aria-label="${esc(room.roomName)} ${t(`batch.${field === 'rows' ? 'colRows' : field === 'cols' ? 'colCols' : 'colSpd'}`)}" />`;
      const status = open ? (short ? t('batch.short', short) : t('batch.open')) : short ? t('batch.short', short) : t('batch.ok', batch.mod.capacity(size));
      return `<tr${short ? ' class="short"' : ''}><td>${esc(room.name)}</td><td>${esc(room.roomName)}</td><td>${room.students.length}</td>
        <td>${num('rows', 30)}</td><td>${num('cols', 20)}</td><td>${num('seatsPerDesk', 4)}</td><td${short ? '' : ' class="ok"'}>${status}</td></tr>`;
    })
    .join('');
  $('#batchTable').innerHTML = `<thead><tr>${head}</tr></thead><tbody>${body}</tbody>`;
  const shortRooms = rooms.filter((r) => r.isRoom && batchShortage(r)).map((r) => esc(r.roomName));
  $('#batchWarn').innerHTML = shortRooms.length ? `<div class="warn">${t('batch.shortBlock', shortRooms.join(', '))}</div>` : '';
  $('#batchGo').disabled = batch.busy || !roomCount || shortRooms.length > 0;
}

async function openBatch() {
  if (!state.allSheets.length) return toast(t('batch.noFile'), true);
  if (!confirmSaveEdits(t('batch.saveFirst', state.cfg.roomName))) return;
  try {
    batch.mod = await import('./batch.js');
  } catch (err) {
    console.error(err);
    return showProblem('load');
  }
  batch.rooms = batch.mod.classifySheets(state.allSheets);
  batch.sizes = loadSizes();
  $('#batchSubject').value = state.cfg.subject || '';
  $('#batchDate').value = state.cfg.examDate || '';
  $('#batchProgress').textContent = '';
  renderBatch();
  $('#batchDialog').showModal();
  if (!state.cfg.subject) $('#batchSubject').focus();
}

/** Ghi môn / ngày từ hộp thoại vào thiết lập chung và mục 2. */
function setMeta(key, value) {
  state.cfg[key] = value;
  const el = document.getElementById(key);
  if (el) el.value = value;
  saveSettings();
}

async function runBatch() {
  const subject = $('#batchSubject').value.trim();
  if (!subject) {
    toast(t('batch.needSubject'), true);
    $('#batchSubject').focus();
    return;
  }
  setMeta('subject', subject);
  setMeta('examDate', $('#batchDate').value);
  render();
  batch.busy = true;
  renderBatch();
  const progress = $('#batchProgress');
  try {
    const blob = await batch.mod.buildZip({
      rooms: batch.rooms.map((r) => (isOpenRoom(r) && state.cfg.roomName ? { ...r, roomName: state.cfg.roomName } : r)),
      cfg: state.cfg,
      sizes: batchSize,
      layoutFor: (room) => (isOpenRoom(room) ? state.layout : null),
      host: $('#batchChart'),
      render: (el, layout, cfg) => renderChart(el, layout, cfg, {}),
      onProgress: (done, total, room) => {
        progress.textContent = done < total ? t('batch.progress', done, total, room) : t('batch.zipping');
      },
    });
    const name = batch.mod.zipName(subject, state.fileName);
    const { download } = await import('./export.js');
    download(blob, name);
    progress.textContent = t('batch.done', name, batch.rooms.filter((r) => r.isRoom).length);
  } catch (err) {
    console.error(err);
    progress.textContent = '';
    if (isLoadError(err)) showProblem('load');
    else toast(t('batch.failed'), true);
  } finally {
    batch.busy = false;
    $('#batchChart').innerHTML = '';
    renderBatch();
  }
}

function bindBatch() {
  $('#btnBatch').addEventListener('click', openBatch);
  $('#batchGo').addEventListener('click', runBatch);
  $('#batchTable').addEventListener('change', (e) => {
    const inp = e.target.closest('input[data-room]');
    if (!inp) return;
    const room = batch.rooms[Number(inp.dataset.room)];
    const size = { ...batchSize(room), [inp.dataset.field]: Number(inp.value) };
    batch.sizes[room.roomName] = batch.mod.cleanSize(size);
    saveSizes(batch.sizes);
    renderBatch();
  });
  $('#batchDialog').addEventListener('cancel', (e) => {
    if (batch.busy) e.preventDefault(); // đang tạo file thì không đóng
  });
  $('#batchClose').addEventListener('click', (e) => {
    if (batch.busy) e.preventDefault();
  });
}

function bindExport() {
  document.querySelectorAll('[data-export]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const kind = btn.dataset.export;
      if (!state.students.length) return toast(t('toast.nothingToExport'), true);
      if (!confirmSaveEdits()) return;
      btn.disabled = true;
      const old = btn.textContent;
      btn.textContent = t('export.busy');
      state.selected = null;
      render();
      try {
        const ex = await import('./export.js');
        const chart = $('#chart');
        if (kind === 'png') await ex.exportPng(chart, state.cfg);
        if (kind === 'pdf') await ex.exportPdf(chart, state.cfg);
        if (kind === 'docx') await ex.exportDocx(state.layout, state.cfg);
        if (kind === 'xlsx') await ex.exportXlsx(state.layout, state.cfg);
        toast(t('toast.exported'));
      } catch (err) {
        console.error(err);
        if (isLoadError(err)) showProblem('load');
        else toast(t('toast.exportFailed'), true);
      } finally {
        btn.disabled = false;
        btn.textContent = old;
      }
    }),
  );
  $('#btnPrint').addEventListener('click', () => {
    if (!confirmSaveEdits()) return;
    state.selected = null;
    render();
    window.print();
  });
}

window.addEventListener('resize', () => fitChart());

// Lăn chuột trong khung sơ đồ: phóng to / thu nhỏ quanh vị trí con trỏ.
$('.chart-scroll').addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const cur = Number($('#chart').style.zoom) || 1;
    const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY; // dòng → px
    setZoom(cur * Math.exp(-Math.max(-120, Math.min(120, delta)) * 0.0018), e.clientX, e.clientY);
  },
  { passive: false },
);

// Kéo chuột trong khung sơ đồ để di chuyển (vì lăn chuột đã dùng để phóng to/thu nhỏ).
{
  const scroller = $('.chart-scroll');
  let drag = null;
  scroller.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse' || e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, left: scroller.scrollLeft, top: scroller.scrollTop, moved: false, id: e.pointerId };
  });
  scroller.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 5) return;
    if (!drag.moved) {
      drag.moved = true;
      scroller.setPointerCapture(e.pointerId);
      scroller.classList.add('panning');
    }
    scroller.scrollLeft = drag.left - dx;
    scroller.scrollTop = drag.top - dy;
  });
  const end = () => {
    if (!drag) return;
    if (drag.moved) {
      scroller.classList.remove('panning');
      // Vừa kéo xong thì không coi là bấm chọn chỗ.
      const swallow = (ev) => ev.stopPropagation();
      window.addEventListener('click', swallow, { capture: true, once: true });
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
    }
    drag = null;
  };
  scroller.addEventListener('pointerup', end);
  scroller.addEventListener('pointercancel', end);
}
$('#zoomIn').addEventListener('click', () => setZoom((Number($('#chart').style.zoom) || 1) * 1.2));
$('#zoomOut').addEventListener('click', () => setZoom((Number($('#chart').style.zoom) || 1) / 1.2));
$('#zoomFit').addEventListener('click', () => {
  state.zoom = null;
  fitChart();
});

// Điện thoại: chia trang thành 3 màn hình, chuyển bằng thanh tab ở đáy.
function gotoTab(tab) {
  document.body.dataset.tab = tab;
  document.querySelectorAll('.mobile-tabs [data-goto]').forEach((b) => {
    if (b.dataset.goto === tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
  window.scrollTo(0, 0);
  if (tab === 'chart') fitChart();
}
document.querySelectorAll('.mobile-tabs [data-goto]').forEach((b) => b.addEventListener('click', () => gotoTab(b.dataset.goto)));
document.body.dataset.tab = 'list';
desktopMq.addEventListener('change', () => fitChart());
// Khi in: A4 dọc trừ lề còn khoảng 720px chiều ngang.
window.addEventListener('beforeprint', () => fitChart(720));
window.addEventListener('afterprint', () => fitChart());

applyLang();
applyUiFont();
fillInputs();
bindSettings();
bindEditing();
bindExport();
bindBatch();
rearrange();
render();

// App đã chạy được: tắt màn hình "đang bảo trì" của index.html (nếu lỡ hiện do lỗi không liên quan).
window.__xcnReady = true;
const downScreen = document.getElementById('site-down');
if (downScreen) {
  downScreen.hidden = true;
  downScreen.style.display = '';
}
// Lỗi xảy ra trong lúc dùng: báo cho người dùng thay vì để nút bấm im lặng không chạy.
// Không gọi preventDefault: để lỗi đi tiếp tới nơi gọi, nơi đó tự báo "không tải được" thay vì "file hỏng".
window.addEventListener('vite:preloadError', () => showProblem('load'));
window.addEventListener('error', (e) => {
  if (e.target !== window && e.target?.tagName) return; // ảnh/tệp phụ không tải được: bỏ qua
  if (/ResizeObserver loop/i.test(e.message || '')) return; // cảnh báo vô hại của trình duyệt
  if (e.filename && new URL(e.filename, location.href).origin !== location.origin) return; // lỗi của tiện ích trình duyệt
  showProblem(isLoadError(e.error || e.message) ? 'load' : 'error');
});
window.addEventListener('unhandledrejection', (e) => showProblem(isLoadError(e.reason) ? 'load' : 'error'));

// Lưu sẵn app trong trình duyệt để vẫn mở được khi máy chủ (GitHub Pages) không phản hồi.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => navigator.serviceWorker.register('./sw.js').catch((err) => console.warn('service worker', err)));
}

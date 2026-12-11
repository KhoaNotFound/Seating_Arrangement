import './style.css';
import { arrange, suggestLayout, clampInt, resolveSortKey, sortStudents } from './arrange.js';
import { parseTable, textToRows } from './parse-table.js';
import { extractMeta } from './meta.js';
import { renderChart, renderList, renderUnplaced, renderSeatEditor, SORT_LABELS } from './render.js';
import { SAMPLE_ROWS } from './sample.js';
import { renderOrderPreview, renderOrderTiles } from './preview.js';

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
  rows: 6,
  cols: 6,
  deskCount: 36,
  seatsPerDesk: 1,
  sortKey: 'auto',
  fillOrder: 'col',
  startCorner: 'front-left',
  doorPos: 'front-right',
  teacherPos: 'front-left',
  showProctor2: true,
  showName: true,
  showDob: false,
  showClass: false,
  showDeskNo: true,
  underline: true,
  chartFont: 17,
  uiFont: 18,
  theme: 'light',
};
// Đổi các mục này thì phải xếp lại từ đầu.
const ARRANGE_KEYS = ['rows', 'cols', 'deskCount', 'seatsPerDesk', 'sortKey', 'fillOrder', 'startCorner'];

const $ = (sel) => document.querySelector(sel);
const state = {
  zoom: null, // null: vừa khung; số: tỉ lệ người dùng chọn
  cfg: loadSettings(),
  students: [],
  sheets: [],
  layout: null,
  seed: 1,
  editing: false,
  selected: null, // "deskIdx-seatIdx"
  dirty: false, // đã chỉnh sửa thủ công sơ đồ kể từ lần xếp gần nhất
  nextId: 0,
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
  const t = $('#toast');
  t.textContent = msg;
  t.classList.toggle('error', isError);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3500);
}

// ---------- Giao diện chung ----------
function applyTheme() {
  const dark = state.cfg.theme === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  const btn = $('#themeToggle');
  btn.textContent = dark ? 'Chế độ sáng' : 'Chế độ tối';
  btn.setAttribute('aria-pressed', String(dark));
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

function findStudent(uid) {
  return state.students.find((s) => s.idx === Number(uid));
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
function newStudent() {
  const st = { idx: state.nextId++, stt: '', sbd: '', name: '', dob: '', cls: '', gender: '', note: '' };
  state.students.push(st);
  return st;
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
  const ui = { editing: state.editing, selected: state.selected };
  renderChart($('#chart'), layout, cfg, ui);
  renderList($('#listTable'), layout, rest, state.editing);
  renderUnplaced($('#unplaced'), rest, state.editing);
  renderSeatEditor($('#seatEditor'), layout, ui);

  const capacity = layout.desks.length * layout.seatsPerDesk;
  const placedCount = students.length - rest.length;
  $('#capacityInfo').textContent = `Sức chứa: ${capacity} chỗ (${layout.desks.length} bàn × ${layout.seatsPerDesk} chỗ). Sĩ số: ${students.length}.`;
  $('#summary').textContent = students.length
    ? `Đã xếp ${placedCount}/${students.length} thí sinh vào ${layout.rows} hàng × ${layout.cols} dãy, theo ${SORT_LABELS[layout.sortKey] || ''}.${state.dirty ? ' Có chỉnh sửa thủ công.' : ''}`
    : '';

  const warn = [];
  if (!students.length)
    warn.push('<div class="note">Chưa có danh sách thí sinh. Chọn file ở mục 1, bấm <b>Dùng dữ liệu thử</b> để xem trước, hoặc bật <b>Chỉnh sửa thủ công</b> để nhập tay.</div>');
  if (rest.length) warn.push(`<div class="warn">Còn <b>${rest.length}</b> thí sinh chưa có chỗ. Hãy tăng số hàng, số dãy, số bàn hoặc số chỗ mỗi bàn, hoặc xếp tay ở chế độ chỉnh sửa.</div>`);
  if (cfg.deskCount > cfg.rows * cfg.cols) warn.push(`<div class="warn">Số bàn sử dụng (${cfg.deskCount}) lớn hơn số ô trên sơ đồ (${cfg.rows} × ${cfg.cols}), chỉ dùng được ${cfg.rows * cfg.cols} bàn.</div>`);
  $('#warnings').innerHTML = warn.join('');

  renderOrderTiles(cfg);
  renderOrderPreview($('#orderPreview'), cfg);

  $('#btnReshuffle').hidden = cfg.sortKey !== 'random';
  const eb = $('#btnEdit');
  eb.setAttribute('aria-pressed', String(state.editing));
  eb.textContent = state.editing ? '✏️ Chỉnh sửa thủ công: ĐANG BẬT' : '✏️ Chỉnh sửa thủ công: TẮT';
  document.body.classList.toggle('is-editing', state.editing);
  $('#btnAddStudent').hidden = !state.editing;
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

/** Vẽ lại nhưng giữ con trỏ trong ô nhập đang gõ. */
function renderKeepFocus() {
  const a = document.activeElement;
  const key = a?.dataset?.uid !== undefined ? { uid: a.dataset.uid, field: a.dataset.field, inList: Boolean(a.closest('#listTable')) } : null;
  render();
  if (key) {
    const scope = key.inList ? '#listTable' : '#seatEditor';
    const el = document.querySelector(`${scope} [data-uid="${key.uid}"][data-field="${key.field}"]`);
    el?.focus();
  }
}

/** Sau khi sửa danh sách: nếu sơ đồ chưa bị sửa tay thì xếp lại theo dữ liệu mới. */
function afterListChange() {
  if (!state.dirty) rearrange();
  renderKeepFocus();
}

function confirmDiscard() {
  return !state.dirty || window.confirm('Thao tác này sẽ xếp lại từ đầu và bỏ các chỉnh sửa thủ công trên sơ đồ. Tiếp tục?');
}

// ---------- Nạp danh sách ----------
const META_LABELS = { examName: 'kỳ kiểm tra', school: 'hội đồng/trường', roomName: 'phòng', subject: 'môn', examDate: 'ngày', session: 'buổi' };

/** Điền thông tin phòng thi đọc được từ đầu file vào mục 2 và tô sáng các ô vừa điền. */
function applyMeta(meta) {
  document.querySelectorAll('.autofilled').forEach((el) => el.classList.remove('autofilled'));
  const keys = Object.keys(META_LABELS).filter((k) => meta[k]);
  for (const k of keys) {
    state.cfg[k] = meta[k];
    const el = document.getElementById(k);
    el.value = meta[k];
    el.classList.add('autofilled');
  }
  if (keys.length) saveSettings();
  return keys.map((k) => META_LABELS[k]);
}

function useRows(rows, sourceLabel) {
  const { students, header, headerRow } = parseTable(rows);
  if (!students.length) {
    toast('Không tìm thấy thí sinh nào. Kiểm tra file có cột "Họ và tên" và "SBD" hoặc "STT".', true);
    $('#listStatus').textContent = 'Không đọc được danh sách.';
    return;
  }
  if (!confirmDiscard()) return;
  state.students = students;
  state.nextId = students.length;
  const withSbd = students.filter((s) => s.sbd).length;
  const basis = withSbd ? `có SBD: ${withSbd}/${students.length}` : 'chưa có SBD, sẽ xếp theo số thứ tự';
  const filled = applyMeta(extractMeta(rows, headerRow));
  $('#listStatus').innerHTML =
    `Đã nạp <b>${students.length}</b> thí sinh từ ${sourceLabel} (${basis}).${header ? '' : ' Không thấy dòng tiêu đề, cột đã được đoán tự động.'}` +
    (filled.length ? ` Đã điền sẵn ${filled.join(', ')} ở mục 2 (ô tô xanh), hãy xem lại.` : '');
  rearrange();
  render();
}

async function handleFile(file) {
  if (!file) return;
  $('#listStatus').textContent = 'Đang đọc file…';
  try {
    const { readFile } = await import('./read-file.js');
    state.sheets = await readFile(file);
    const select = $('#sheetSelect');
    select.innerHTML = state.sheets.map((s, i) => `<option value="${i}">${s.name.replace(/</g, '&lt;')}</option>`).join('');
    $('#sheetField').hidden = state.sheets.length < 2;
    const idx = Math.max(0, state.sheets.findIndex((s) => parseTable(s.rows).students.length));
    select.value = String(idx);
    useRows(state.sheets[idx].rows, `file "${file.name}"`);
  } catch (err) {
    console.error(err);
    toast('Không đọc được file. Hãy dùng file Excel (.xlsx, .xls) hoặc .csv.', true);
    $('#listStatus').textContent = 'Lỗi đọc file.';
  }
}

// ---------- Chỉnh sửa thủ công trên sơ đồ ----------
function swapSeats(a, b) {
  const A = getSeat(a);
  const B = getSeat(b);
  [A.desk.seats[A.s], B.desk.seats[B.s]] = [B.desk.seats[B.s], A.desk.seats[A.s]];
  state.dirty = true;
}
function placeStudent(st, key) {
  const from = seatOf(st);
  const T = getSeat(key);
  const occupant = T.desk.seats[T.s];
  if (from) state.layout.desks[from[0]].seats[from[1]] = occupant; // đổi chỗ nếu thí sinh đang ngồi chỗ khác
  T.desk.seats[T.s] = st;
  state.dirty = true;
}
function firstEmptySeat() {
  for (let d = 0; d < state.layout.desks.length; d++) {
    const s = state.layout.desks[d].seats.indexOf(null);
    if (s >= 0) return `${d}-${s}`;
  }
  return null;
}

function bindEditing() {
  $('#btnEdit').addEventListener('click', () => {
    state.editing = !state.editing;
    state.selected = null;
    render();
    toast(state.editing ? 'Đã bật chỉnh sửa: bấm 2 chỗ để đổi chỗ, sửa trực tiếp trong danh sách.' : 'Đã tắt chỉnh sửa thủ công.');
    // Điện thoại: mọi thao tác chỉnh sửa nằm ở màn hình Sơ đồ.
    if (state.editing && !desktopMq.matches) gotoTab('chart');
  });
  $('#btnRearrange').addEventListener('click', () => {
    if (!confirmDiscard()) return;
    rearrange();
    render();
    toast('Đã xếp lại theo thiết lập hiện tại.');
  });

  const chart = $('#chart');
  chart.addEventListener('click', (e) => {
    if (!state.editing) return;
    const el = e.target.closest('[data-seat]');
    if (!el) return;
    const key = el.dataset.seat;
    if (!state.selected) state.selected = key;
    else if (state.selected === key) state.selected = null;
    else {
      swapSeats(state.selected, key);
      state.selected = null;
    }
    render();
  });
  chart.addEventListener('dragstart', (e) => {
    const el = e.target.closest('[data-seat]');
    if (!state.editing || !el) return;
    e.dataTransfer.setData('text/plain', `seat:${el.dataset.seat}`);
    e.dataTransfer.effectAllowed = 'move';
  });
  chart.addEventListener('dragover', (e) => {
    if (state.editing && e.target.closest('[data-seat]')) e.preventDefault();
  });
  chart.addEventListener('drop', (e) => {
    const el = e.target.closest('[data-seat]');
    if (!state.editing || !el) return;
    e.preventDefault();
    const data = e.dataTransfer.getData('text/plain');
    if (data.startsWith('seat:')) {
      const from = data.slice(5);
      if (from !== el.dataset.seat) swapSeats(from, el.dataset.seat);
    } else if (data.startsWith('stu:')) {
      const st = findStudent(data.slice(4));
      if (st) placeStudent(st, el.dataset.seat);
    }
    state.selected = null;
    render();
  });

  const up = $('#unplaced');
  up.addEventListener('dragstart', (e) => {
    const chip = e.target.closest('[data-uid]');
    if (chip) e.dataTransfer.setData('text/plain', `stu:${chip.dataset.uid}`);
  });
  up.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-uid]');
    if (!chip) return;
    const st = findStudent(chip.dataset.uid);
    const target = state.selected || firstEmptySeat();
    if (!target) return toast('Không còn chỗ trống. Hãy chọn một chỗ để thay, hoặc tăng số bàn.', true);
    placeStudent(st, target);
    state.selected = null;
    render();
  });

  // Ô nhập trong bảng sửa chỗ đang chọn: cập nhật ngay khi gõ, không xếp lại.
  const editor = $('#seatEditor');
  editor.addEventListener('input', (e) => {
    const inp = e.target.closest('[data-uid][data-field]');
    if (!inp) return;
    const st = findStudent(inp.dataset.uid);
    if (st) st[inp.dataset.field] = inp.value.trim();
    renderChart($('#chart'), state.layout, state.cfg, { editing: state.editing, selected: state.selected });
    fitChart();
    renderList($('#listTable'), state.layout, state.layout.overflow, state.editing);
  });
  editor.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (!act || !state.selected) return;
    const { desk, s } = getSeat(state.selected);
    if (act === 'deselect') state.selected = null;
    if (act === 'unseat') {
      desk.seats[s] = null;
      state.dirty = true;
      state.selected = null;
    }
    if (act === 'delete') {
      const st = desk.seats[s];
      if (st && window.confirm(`Xoá thí sinh "${st.name || st.sbd}" khỏi danh sách?`)) {
        removeStudent(st);
        state.selected = null;
      }
    }
    if (act === 'new-here') {
      const st = newStudent();
      desk.seats[s] = st;
      state.dirty = true;
      render();
      editor.querySelector('[data-field="sbd"]')?.focus();
      return;
    }
    render();
  });

  // Bảng danh sách: sửa trực tiếp (trước hoặc sau khi xếp).
  const list = $('#listTable');
  list.addEventListener('change', (e) => {
    const inp = e.target.closest('[data-uid][data-field]');
    if (!inp) return;
    const st = findStudent(inp.dataset.uid);
    if (!st) return;
    st[inp.dataset.field] = inp.value.trim();
    // Đợi trình duyệt chuyển con trỏ sang ô kế tiếp rồi mới vẽ lại.
    setTimeout(afterListChange, 0);
  });
  list.addEventListener('click', (e) => {
    const uid = e.target.closest('[data-del]')?.dataset.del;
    if (uid === undefined) return;
    const st = findStudent(uid);
    if (st && window.confirm(`Xoá thí sinh "${st.name || st.sbd || 'chưa có tên'}" khỏi danh sách?`)) {
      removeStudent(st);
      afterListChange();
    }
  });
  $('#btnAddStudent').addEventListener('click', () => {
    const st = newStudent();
    afterListChange();
    $('#listDetails').open = true;
    const inp = document.querySelector(`#listTable [data-uid="${st.idx}"][data-field="sbd"]`);
    inp?.scrollIntoView({ block: 'center' });
    inp?.focus();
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
    if (s) useRows(s.rows, `trang tính "${s.name}"`);
  });
  $('#btnTemplate').addEventListener('click', async () => (await import('./read-file.js')).downloadTemplate());
  $('#btnSample').addEventListener('click', () => useRows(SAMPLE_ROWS, 'dữ liệu thử'));
  $('#btnPasteToggle').addEventListener('click', () => {
    const box = $('#pasteBox');
    box.hidden = !box.hidden;
    if (!box.hidden) $('#pasteText').focus();
  });
  $('#btnPasteApply').addEventListener('click', () => useRows(textToRows($('#pasteText').value), 'danh sách đã dán'));
  $('#btnClear').addEventListener('click', () => {
    if (!state.students.length || !window.confirm('Xoá toàn bộ danh sách thí sinh đang mở?')) return;
    state.students = [];
    rearrange();
    $('#listStatus').textContent = 'Đã xoá danh sách.';
    render();
  });

  $('#btnSuggest').addEventListener('click', () => {
    const c = state.cfg;
    if (!state.students.length) return toast('Hãy nạp danh sách thí sinh trước.', true);
    if (!confirmDiscard()) return;
    const g = suggestLayout({ studentCount: state.students.length, seatsPerDesk: c.seatsPerDesk, cols: c.cols });
    Object.assign(c, { rows: g.rows, cols: g.cols, deskCount: g.deskCount });
    fillInputs();
    saveSettings();
    rearrange();
    render();
    toast(`Đã đặt ${g.rows} hàng × ${g.cols} dãy, dùng ${g.deskCount} bàn.`);
  });
  $('#btnReshuffle').addEventListener('click', () => {
    if (!confirmDiscard()) return;
    state.seed = Math.floor(Math.random() * 1e9);
    rearrange();
    render();
  });
  $('#btnReset').addEventListener('click', () => {
    if (!confirmDiscard()) return;
    state.cfg = { ...DEFAULTS, theme: state.cfg.theme, uiFont: state.cfg.uiFont };
    saveSettings();
    fillInputs();
    rearrange();
    render();
    toast('Đã khôi phục thiết lập mặc định.');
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
function bindExport() {
  document.querySelectorAll('[data-export]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      const kind = btn.dataset.export;
      if (!state.students.length) return toast('Chưa có danh sách thí sinh để xuất.', true);
      btn.disabled = true;
      const old = btn.textContent;
      btn.textContent = 'Đang xuất…';
      state.selected = null;
      render();
      try {
        const ex = await import('./export.js');
        const chart = $('#chart');
        if (kind === 'png') await ex.exportPng(chart, state.cfg);
        if (kind === 'pdf') await ex.exportPdf(chart, state.cfg);
        if (kind === 'docx') await ex.exportDocx(state.layout, state.cfg);
        if (kind === 'xlsx') await ex.exportXlsx(state.layout, state.cfg);
        toast('Đã tạo file, xem trong thư mục Tải xuống.');
      } catch (err) {
        console.error(err);
        toast('Xuất file không thành công. Hãy thử lại.', true);
      } finally {
        btn.disabled = false;
        btn.textContent = old;
      }
    }),
  );
  $('#btnPrint').addEventListener('click', () => {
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

applyTheme();
applyUiFont();
fillInputs();
bindSettings();
bindEditing();
bindExport();
rearrange();
render();

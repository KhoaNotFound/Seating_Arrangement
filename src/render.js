// Vẽ sơ đồ phòng thi (HTML) theo mẫu "Sơ đồ bố trí chỗ ngồi học sinh", và bảng danh sách vị trí.

export const SORT_LABELS = {
  sbd: 'số báo danh',
  stt: 'số thứ tự',
  name: 'tên (A → Z)',
  original: 'thứ tự trong danh sách',
  random: 'ngẫu nhiên',
};

export const POS_LABELS = {
  'front-left': 'phía trên, bên trái',
  'front-right': 'phía trên, bên phải',
  'front-center': 'phía trên, ở giữa',
  'back-left': 'phía dưới, bên trái',
  'back-right': 'phía dưới, bên phải',
  'back-center': 'phía dưới, ở giữa',
};

export const LABELS = {
  title: 'SƠ ĐỒ BỐ TRÍ CHỖ NGỒI HỌC SINH',
  proctor1: 'BÀN GIÁM THỊ 1',
  proctor2: 'VỊ TRÍ CHỖ NGỒI GIÁM THỊ 2',
  door: 'CỬA VÀO',
};

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
}

export function formatDateVN(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso || '';
}

export const DOTS = '……………';

/** Phần đầu sơ đồ, dùng chung cho web và các bản xuất. Ô bỏ trống thì để dấu chấm cho điền tay. */
export function headerParts(cfg) {
  const info = [
    ['Phòng KT số:', cfg.roomName],
    ['Môn:', cfg.subject],
    ['Ngày kiểm tra:', formatDateVN(cfg.examDate)],
  ];
  if (cfg.session) info.push(['Buổi:', cfg.session]);
  return {
    exam: ['KỲ KIỂM TRA:', cfg.examName],
    council: ['HĐ coi KT:', cfg.school],
    info,
  };
}

/** Vị trí ngồi của giám thị 2: cuối phòng ở giữa, hoặc đầu phòng nếu bàn giám thị 1 đã ở cuối phòng. */
export function proctor2Pos(cfg) {
  if (!cfg.showProctor2) return null;
  return cfg.teacherPos === 'back-center' ? 'front-center' : 'back-center';
}

export function deskWord(seatsPerDesk) {
  return seatsPerDesk > 1 ? 'Bàn' : 'Chỗ';
}

/** Vị trí chữ của một chỗ ngồi, ví dụ "Bàn 3, chỗ 2 (hàng 2, dãy 1)". */
export function seatLabel(desk, s, seatsPerDesk) {
  const seat = seatsPerDesk > 1 ? `, chỗ ${s + 1}` : '';
  return `${deskWord(seatsPerDesk)} ${desk.no}${seat} (hàng ${desk.r + 1}, dãy ${desk.c + 1})`;
}

const DOOR_ICON =
  '<svg viewBox="0 0 24 24" width="1.2em" height="1.2em" aria-hidden="true"><path fill="currentColor" d="M5 21V4a1 1 0 0 1 1-1h9.5a1 1 0 0 1 1 1v1H19a1 1 0 0 1 1 1v15h1.5v2h-19v-2H5Zm2 0h7.5V5H7v16Zm9.5 0H18V7h-1.5v14ZM11.5 12h1.5v2h-1.5v-2Z"/></svg>';

function stripHtml(side, cfg) {
  const p2 = proctor2Pos(cfg);
  const slot = (where) => {
    const pos = `${side}-${where}`;
    const items = [];
    if (cfg.teacherPos === pos) items.push(`<div class="proctor p1">${LABELS.proctor1}</div>`);
    if (p2 === pos) items.push(`<div class="proctor p2">${LABELS.proctor2}</div>`);
    if (cfg.doorPos === pos) {
      const door = `<div class="door door-${where}">${DOOR_ICON}<span>${LABELS.door}</span></div>`;
      if (where === 'left') items.unshift(door);
      else items.push(door);
    }
    return `<div class="slot ${where}">${items.join('')}</div>`;
  };
  return `<div class="strip ${side}">${slot('left')}${slot('center')}${slot('right')}</div>`;
}

function seatHtml(student, deskIdx, s, cfg, ui) {
  const key = `${deskIdx}-${s}`;
  const cls = ['seat'];
  if (!student) cls.push('empty');
  if (ui.selected === key) cls.push('selected');
  const drag = ui.editing ? ' draggable="true"' : '';
  const tag = ui.editing ? 'button type="button"' : 'div';
  const end = ui.editing ? 'button' : 'div';
  if (!student) {
    return `<${tag} class="${cls.join(' ')}" data-seat="${key}"${drag}><span class="nm">Trống</span></${end}>`;
  }
  const lines = [`<span class="sbd">${esc(student.sbd || (student.stt ? `STT ${student.stt}` : ''))}</span>`];
  if (cfg.showName) lines.push(`<span class="nm">${esc(student.name)}</span>`);
  const extra = [];
  if (cfg.showDob && student.dob) extra.push(esc(student.dob));
  if (cfg.showClass && student.cls) extra.push(esc(student.cls));
  if (extra.length) lines.push(`<span class="ex">${extra.join(' · ')}</span>`);
  return `<${tag} class="${cls.join(' ')}" data-seat="${key}"${drag}>${lines.join('')}</${end}>`;
}

function line([label, value], bold) {
  return `<span class="lbl">${esc(label)}</span> <span class="val${value ? '' : ' dots'}${bold ? ' b' : ''}">${esc(value || DOTS)}</span>`;
}

export function renderChart(el, layout, cfg, ui) {
  const h = headerParts(cfg);
  const word = deskWord(layout.seatsPerDesk);
  const desks = layout.desks
    .map((d, i) => {
      const seats = d.seats.map((st, s) => seatHtml(st, i, s, cfg, ui)).join('');
      return `<div class="desk" style="grid-row:${d.r + 1};grid-column:${d.c + 1}">
        ${cfg.showDeskNo ? `<div class="desk-no">${word} ${d.no}</div>` : ''}
        <div class="seats">${seats}</div>
      </div>`;
    })
    .join('');

  el.style.setProperty('--chart-fs', `${cfg.chartFont}px`);
  el.classList.toggle('no-underline', !cfg.underline);
  el.classList.toggle('editing', Boolean(ui.editing));
  el.innerHTML = `
    <div class="chart-top">
      <div>${line(h.exam)}</div>
      <div class="b">${line(h.council, true)}</div>
    </div>
    <h2 class="chart-title">${LABELS.title}</h2>
    <div class="chart-info">${h.info.map((p) => `<span>${line(p)}</span>`).join('')}</div>
    <div class="room">
      ${stripHtml('front', cfg)}
      <div class="desks" style="grid-template-columns:repeat(${layout.cols}, max-content);grid-template-rows:repeat(${layout.rows}, auto)">${desks}</div>
      ${stripHtml('back', cfg)}
    </div>
    <div class="signs">
      <div><b>GIÁM THỊ 1</b><i>(Ký, ghi rõ họ tên)</i><span class="dots">…………………………………</span></div>
      <div><b>GIÁM THỊ 2</b><i>(Ký, ghi rõ họ tên)</i><span class="dots">…………………………………</span></div>
    </div>`;
}

/** Danh sách theo thứ tự chỗ: [{ student, desk, s, deskIdx }] */
export function placements(layout) {
  const out = [];
  layout.desks.forEach((d, deskIdx) => d.seats.forEach((st, s) => st && out.push({ student: st, desk: d, s, deskIdx })));
  return out;
}

const FIELDS = [
  ['sbd', 'SBD'],
  ['name', 'Họ và tên'],
  ['dob', 'Ngày sinh'],
  ['cls', 'Lớp'],
];

/**
 * Bảng thí sinh. Ở chế độ chỉnh sửa, các ô là ô nhập và có nút xoá.
 * rows: thí sinh đã có chỗ (theo thứ tự chỗ) rồi đến thí sinh chưa có chỗ.
 */
export function renderList(table, layout, unplaced, editing) {
  const placed = placements(layout);
  const items = [
    ...placed.map((p) => ({ st: p.student, pos: seatLabel(p.desk, p.s, layout.seatsPerDesk) })),
    ...unplaced.map((st) => ({ st, pos: 'Chưa có chỗ', over: true })),
  ];
  if (!items.length) {
    table.innerHTML = `<tbody><tr><td class="muted">Chưa có thí sinh.${editing ? ' Bấm "Thêm thí sinh" để nhập tay.' : ''}</td></tr></tbody>`;
    return;
  }
  const cell = (st, f) =>
    editing
      ? `<td><input class="cell-input" data-uid="${st.idx}" data-field="${f}" value="${esc(st[f])}" aria-label="${f}" /></td>`
      : `<td>${esc(st[f])}</td>`;
  const body = items
    .map(
      ({ st, pos, over }, i) =>
        `<tr${over ? ' class="over"' : ''}><td>${i + 1}</td>${FIELDS.map(([f]) => cell(st, f)).join('')}<td>${esc(pos)}</td>${
          editing ? `<td><button type="button" class="btn tiny danger" data-del="${st.idx}" title="Xoá thí sinh này">Xoá</button></td>` : ''
        }</tr>`,
    )
    .join('');
  table.innerHTML = `<thead><tr><th>TT</th>${FIELDS.map(([, l]) => `<th>${l}</th>`).join('')}<th>Vị trí</th>${editing ? '<th></th>' : ''}</tr></thead><tbody>${body}</tbody>`;
}

export function renderUnplaced(el, unplaced, editing) {
  if (!editing || !unplaced.length) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  el.hidden = false;
  el.innerHTML = `<div class="up-title">Thí sinh chưa có chỗ (${unplaced.length}): bấm vào tên để xếp vào chỗ đang chọn hoặc chỗ trống đầu tiên, hoặc kéo thả vào sơ đồ.</div>
    <div class="chips">${unplaced
      .map((st) => `<button type="button" class="chip" draggable="true" data-uid="${st.idx}">${esc(st.sbd ? `${st.sbd} – ` : '')}${esc(st.name || '(chưa có tên)')}</button>`)
      .join('')}</div>`;
}

/** Bảng sửa thông tin chỗ đang chọn (chế độ chỉnh sửa). */
export function renderSeatEditor(el, layout, ui) {
  if (!ui.editing || !ui.selected) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  const [d, s] = ui.selected.split('-').map(Number);
  const desk = layout.desks[d];
  if (!desk) {
    el.hidden = true;
    return;
  }
  const st = desk.seats[s];
  el.hidden = false;
  const where = esc(seatLabel(desk, s, layout.seatsPerDesk));
  if (!st) {
    el.innerHTML = `<div class="se-head"><b>Đang chọn:</b> ${where}, đang trống.</div>
      <p class="hint">Bấm vào một chỗ khác để chuyển thí sinh ở chỗ đó sang đây, chọn tên trong danh sách chưa có chỗ, hoặc thêm thí sinh mới.</p>
      <div class="row-actions"><button type="button" class="btn small primary" data-act="new-here">Thêm thí sinh mới vào chỗ này</button>
      <button type="button" class="btn small" data-act="deselect">Bỏ chọn</button></div>`;
    return;
  }
  el.innerHTML = `<div class="se-head"><b>Đang chọn:</b> ${where}. Bấm vào chỗ khác để đổi chỗ.</div>
    <div class="se-grid">${FIELDS.map(
      ([f, l]) => `<label>${l}<input class="cell-input" data-uid="${st.idx}" data-field="${f}" value="${esc(st[f])}" /></label>`,
    ).join('')}</div>
    <div class="row-actions">
      <button type="button" class="btn small" data-act="unseat">Đưa ra khỏi chỗ</button>
      <button type="button" class="btn small danger" data-act="delete">Xoá thí sinh</button>
      <button type="button" class="btn small" data-act="deselect">Bỏ chọn</button>
    </div>`;
}

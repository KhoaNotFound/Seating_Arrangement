// Vẽ sơ đồ phòng thi (HTML) theo mẫu "Sơ đồ bố trí chỗ ngồi học sinh", và bảng danh sách vị trí.
import { t } from './i18n.js';

/** Tên cách xếp đang dùng, để ghép vào câu tóm tắt ("theo số báo danh"). */
export function sortLabel(key) {
  return t(`sortLabel.${key}`);
}

/** Nhãn trên sơ đồ theo ngôn ngữ đang chọn (getter để luôn lấy đúng ngôn ngữ hiện tại). */
export const LABELS = {
  get title() {
    return t('chart.title');
  },
  get proctor1() {
    return t('chart.proctor1');
  },
  get proctor2() {
    return t('chart.proctor2');
  },
  get door() {
    return t('chart.door');
  },
};

/** Ô SBD của một thí sinh: SBD, hoặc "STT n" khi chưa có SBD. */
export function idText(st) {
  return st.sbd || (st.stt ? t('chart.stt', st.stt) : '');
}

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
    [t('chart.room'), cfg.roomName],
    [t('chart.subject'), cfg.subject],
    [t('chart.date'), formatDateVN(cfg.examDate)],
  ];
  if (cfg.session) info.push([t('chart.session'), cfg.session]);
  return {
    exam: [t('chart.exam'), cfg.examName],
    council: [t('chart.council'), cfg.school],
    info,
  };
}

/** Vị trí ngồi của giám thị 2: cuối phòng ở giữa, hoặc đầu phòng nếu bàn giám thị 1 đã ở cuối phòng. */
export function proctor2Pos(cfg) {
  if (!cfg.showProctor2) return null;
  return cfg.teacherPos === 'back-center' ? 'front-center' : 'back-center';
}

export function deskWord(seatsPerDesk) {
  return seatsPerDesk > 1 ? t('chart.desk') : t('chart.seat');
}

/** Vị trí chữ của một chỗ ngồi, ví dụ "Bàn 3, chỗ 2 (hàng 2, dãy 1)". */
export function seatLabel(desk, s, seatsPerDesk) {
  return t('seat.label', deskWord(seatsPerDesk), desk.no, seatsPerDesk > 1 ? s + 1 : 0, desk.r + 1, desk.c + 1);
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
  else if (student.dropout) cls.push('dropout');
  if (ui.selected === key) cls.push('selected');
  const drag = ui.editing ? ' draggable="true"' : '';
  const tag = ui.editing ? 'button type="button"' : 'div';
  const end = ui.editing ? 'button' : 'div';
  if (!student) {
    return `<${tag} class="${cls.join(' ')}" data-seat="${key}"${drag}><span class="nm">${t('chart.empty')}</span></${end}>`;
  }
  const lines = [`<span class="sbd">${esc(idText(student))}</span>`];
  // Học sinh bỏ học: giữ ghế đúng thứ tự SBD nhưng để trống, ghi "Bỏ học" thay cho tên.
  if (student.dropout) {
    lines.push(`<span class="nm">${t('chart.dropout')}</span>`);
    return `<${tag} class="${cls.join(' ')}" data-seat="${key}"${drag}>${lines.join('')}</${end}>`;
  }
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
      <div><b>${t('chart.sign1')}</b><i>${t('chart.signNote')}</i><span class="dots">…………………………………</span></div>
      <div><b>${t('chart.sign2')}</b><i>${t('chart.signNote')}</i><span class="dots">…………………………………</span></div>
    </div>`;
}

/** Danh sách theo thứ tự chỗ: [{ student, desk, s, deskIdx }] */
export function placements(layout) {
  const out = [];
  layout.desks.forEach((d, deskIdx) => d.seats.forEach((st, s) => st && out.push({ student: st, desk: d, s, deskIdx })));
  return out;
}

const FIELDS = ['sbd', 'name', 'dob', 'cls'];
const fieldLabel = (f) => t(`col.${f}`);

/**
 * Bảng thí sinh. Ở chế độ chỉnh sửa, các ô là ô nhập và có nút xoá.
 * rows: thí sinh đã có chỗ (theo thứ tự chỗ) rồi đến thí sinh chưa có chỗ.
 */
export function renderList(table, layout, unplaced, editing) {
  const placed = placements(layout);
  const items = [
    ...placed.map((p) => ({
      st: p.student,
      pos: seatLabel(p.desk, p.s, layout.seatsPerDesk) + (p.student.dropout ? ` (${t('chart.dropout')})` : ''),
      drop: p.student.dropout,
    })),
    ...unplaced.map((st) => ({ st, pos: t('list.unseated'), over: true })),
  ];
  if (!items.length) {
    table.innerHTML = `<tbody><tr><td class="muted">${t('list.empty')}${editing ? t('list.emptyEdit') : ''}</td></tr></tbody>`;
    return;
  }
  const cell = (st, f) =>
    editing
      ? `<td><input class="cell-input" data-uid="${st.idx}" data-field="${f}" value="${esc(st[f])}" aria-label="${fieldLabel(f)}" /></td>`
      : `<td>${esc(st[f])}</td>`;
  const body = items
    .map(
      ({ st, pos, over, drop }, i) =>
        `<tr${over ? ' class="over"' : drop ? ' class="dropout"' : ''}><td>${i + 1}</td>${FIELDS.map((f) => cell(st, f)).join('')}<td>${esc(pos)}</td>${
          editing ? `<td><button type="button" class="btn tiny danger" data-del="${st.idx}" title="${t('list.deleteTitle')}">${t('list.delete')}</button></td>` : ''
        }</tr>`,
    )
    .join('');
  table.innerHTML = `<thead><tr><th>${t('col.no')}</th>${FIELDS.map((f) => `<th>${fieldLabel(f)}</th>`).join('')}<th>${t('col.pos')}</th>${editing ? '<th></th>' : ''}</tr></thead><tbody>${body}</tbody>`;
}

export function renderUnplaced(el, unplaced, editing) {
  if (!editing || !unplaced.length) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }
  el.hidden = false;
  el.innerHTML = `<div class="up-title">${t('unplaced.title', unplaced.length)}</div>
    <div class="chips">${unplaced
      .map((st) => `<button type="button" class="chip" draggable="true" data-uid="${st.idx}">${esc(st.sbd ? `${st.sbd} – ` : '')}${esc(st.name || t('unplaced.noName'))}</button>`)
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
    el.innerHTML = `<div class="se-head"><b>${t('se.selected')}</b> ${t('se.emptySeat', where)}</div>
      <p class="hint">${t('se.emptyHint')}</p>
      <div class="row-actions"><button type="button" class="btn small primary" data-act="new-here">${t('se.newHere')}</button>
      <button type="button" class="btn small" data-act="deselect">${t('se.deselect')}</button></div>`;
    return;
  }
  el.innerHTML = `<div class="se-head"><b>${t('se.selected')}</b> ${t('se.swapHint', where)}</div>
    <div class="se-grid">${FIELDS.map(
      (f) => `<label>${fieldLabel(f)}<input class="cell-input" data-uid="${st.idx}" data-field="${f}" value="${esc(st[f])}" /></label>`,
    ).join('')}</div>
    <div class="row-actions">
      <button type="button" class="btn small" data-act="dropout">${st.dropout ? t('se.undrop') : t('se.drop')}</button>
      <button type="button" class="btn small" data-act="unseat">${t('se.unseat')}</button>
      <button type="button" class="btn small danger" data-act="delete">${t('se.delete')}</button>
      <button type="button" class="btn small" data-act="deselect">${t('se.deselect')}</button>
    </div>`;
}

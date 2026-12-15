// Hình minh hoạ thứ tự điền chỗ: ô tô màu chuyển dần từ xanh (xếp trước) sang cam (xếp sau),
// mũi tên nối các chỗ theo đúng thứ tự xếp. Dùng chung hàm seatSequence với thuật toán xếp thật,
// nên hình luôn khớp với sơ đồ sẽ ra.
import { seatSequence, usedSeats, clampInt, BALANCE_ORDERS } from './arrange.js';
import { t } from './i18n.js';

let uid = 0;

function hue(x) {
  return Math.round(210 - x * 185); // 210 xanh dương → 25 cam
}

/**
 * Vẽ lưới bàn dạng SVG, đánh số theo từng chỗ ngồi (thứ tự thí sinh).
 * mini: hình thu nhỏ cho ô chọn (bàn 1 chỗ, không đánh số, có vạch "bảng" phía trên).
 * count: sĩ số; khi có, chỉ đánh số các chỗ sẽ có người (đã chia đều cho các dãy nếu balanceCols).
 */
export function orderSvg({ rows, cols, deskCount, fillOrder, startCorner, seatsPerDesk = 1, mini = false, count, balanceCols = true }) {
  rows = clampInt(rows, 1, 30);
  cols = clampInt(cols, 1, 20);
  const total = rows * cols;
  const n = clampInt(deskCount ?? total, 0, total);
  const spd = mini ? 1 : clampInt(seatsPerDesk, 1, 4);
  const seq = seatSequence({ rows, cols, deskCount: n, seatsPerDesk: spd, fillOrder, startCorner });
  const { desks } = seq;
  const seats = count > 0 ? usedSeats(seq.seats, count, { rows, fillOrder, startCorner, balanceCols }) : seq.seats;

  const seatW = mini ? 18 : spd === 1 ? 30 : 26;
  const w = seatW * spd + (spd > 1 ? 4 : 0);
  const h = mini ? 18 : 30;
  const gx = mini ? 8 : spd > 1 ? 12 : 14;
  const gy = mini ? 8 : 14;
  const pad = mini ? 4 : 6;
  const top = mini ? 10 : 0; // chừa chỗ cho vạch "bảng" ở hình nhỏ
  const W = pad * 2 + cols * w + (cols - 1) * gx;
  const H = pad * 2 + top + rows * h + (rows - 1) * gy;
  const dx = (c) => pad + c * (w + gx); // mép trái bàn
  const sx = (c, s) => dx(c) + (spd > 1 ? 2 : 0) + seatW * (s + 0.5); // tâm chỗ ngồi
  const cy = (r) => pad + top + r * (h + gy) + h / 2;
  const id = `pvArrow${++uid}`;
  const last = Math.max(1, seats.length - 1);

  // Màu của bàn: theo chỗ được xếp sớm nhất trong bàn.
  const firstSeat = new Map();
  seats.forEach((st, k) => {
    if (!firstSeat.has(st.desk)) firstSeat.set(st.desk, k);
  });
  const deskAt = new Map(desks.map((d, k) => [`${d.r}-${d.c}`, k]));

  const parts = [];
  parts.push(
    `<defs><marker id="${id}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="${mini ? 5 : 5.5}" markerHeight="${mini ? 5 : 5.5}" orient="auto"><path class="pv-arrow" d="M0,0 L10,5 L0,10 z"/></marker></defs>`,
  );
  if (mini) parts.push(`<rect class="pv-board" x="${pad}" y="2" width="${W - pad * 2}" height="4" rx="2"/>`);

  // Các bàn
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = dx(c);
      const y = cy(r) - h / 2;
      const k = deskAt.get(`${r}-${c}`);
      if (k === undefined || !firstSeat.has(k)) {
        parts.push(`<rect class="pv-empty" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`);
        continue;
      }
      const f = firstSeat.get(k) ?? 0;
      const hh = hue(f / last);
      const late = seats[f]?.phase === 2; // cả bàn thuộc đợt 2: tô nhạt, viền đứt
      parts.push(
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="hsl(${hh} ${late ? '60% 92%' : '85% 80%'})" stroke="hsl(${hh} 55% ${late ? 58 : 38}%)" stroke-width="${f === 0 ? 2.5 : 1.2}"${late ? ' stroke-dasharray="3 2"' : ''}/>`,
      );
      for (let s = 1; s < spd; s++) {
        const lx = x + 2 + seatW * s;
        parts.push(`<line x1="${lx}" y1="${y + 3}" x2="${lx}" y2="${y + h - 3}" stroke="hsl(${hh} 55% 38%)" stroke-opacity="0.45"/>`);
      }
    }
  }

  // Mũi tên nối chỗ trước với chỗ sau. Sát nhau (kể cả chéo, tính trên lưới chỗ ngồi): nét liền; nhảy cách: nét đứt.
  const gcol = (st) => st.c * spd + st.s;
  for (let k = 1; k < seats.length; k++) {
    const a = seats[k - 1];
    const b = seats[k];
    if (a.phase !== b.phase) continue; // không nối đợt 1 sang đợt 2
    if (b.phase === 2 && mini) continue; // hình nhỏ: chỉ vẽ đường đi đợt 1 cho đỡ rối
    const x1 = sx(a.c, a.s), y1 = cy(a.r), x2 = sx(b.c, b.s), y2 = cy(b.r);
    const adjacent = Math.max(Math.abs(a.r - b.r), Math.abs(gcol(a) - gcol(b))) === 1;
    parts.push(
      `<path class="${adjacent ? 'pv-step' : 'pv-jump'}${b.phase === 2 ? ' pv-late' : ''}" d="M${x1},${y1} L${(x1 + x2) / 2},${(y1 + y2) / 2} L${x2},${y2}" marker-mid="url(#${id})"/>`,
    );
  }

  // Số thứ tự thí sinh (hình lớn) hoặc chấm bắt đầu (hình nhỏ)
  if (seats.length) {
    if (mini) {
      const st = seats[0];
      parts.push(`<circle class="pv-start" cx="${sx(st.c, st.s)}" cy="${cy(st.r)}" r="4.5"/>`);
    } else {
      const fs = seats.length > 99 ? 9 : 11.5;
      seats.forEach((st, k) => {
        const x = sx(st.c, st.s);
        parts.push(
          `<circle class="pv-node${k === 0 ? ' pv-first' : ''}${st.phase === 2 ? ' pv-late' : ''}" cx="${x}" cy="${cy(st.r)}" r="${k === 0 ? 10.5 : 9.5}"/>` +
            `<text class="pv-num" x="${x}" y="${cy(st.r)}" font-size="${fs}">${k + 1}</text>`,
        );
      });
    }
  }

  return `<svg class="pv-svg${mini ? ' mini' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-hidden="${mini}" xmlns="http://www.w3.org/2000/svg">${parts.join('')}</svg>`;
}

function slotHtml(items) {
  return items.map(([cls, text]) => `<span class="${cls}">${text}</span>`).join('');
}

/**
 * Khung xem trước: lưới thật của phòng + vị trí cửa vào, bàn giám thị 1.
 * count: sĩ số hiện tại; khi đang chia đều cho các dãy thì hình đánh số theo đúng sĩ số đó.
 */
export function renderOrderPreview(el, cfg, count = 0) {
  const slots = { 'front-left': [], 'front-center': [], 'front-right': [], 'back-left': [], 'back-center': [], 'back-right': [] };
  slots[cfg.teacherPos]?.push(['pv-teacher', t('pv.teacher')]);
  slots[cfg.doorPos]?.push(['pv-door', t('pv.door')]);
  if (!slots['front-center'].length) slots['front-center'].push(['pv-front', t('pv.front')]);
  const strip = (side) =>
    `<div class="pv-strip">${['left', 'center', 'right'].map((p) => `<div class="pv-slot ${p}">${slotHtml(slots[`${side}-${p}`])}</div>`).join('')}</div>`;

  const rows = clampInt(cfg.rows, 1, 30);
  const cols = clampInt(cfg.cols, 1, 20);
  const used = Math.min(clampInt(cfg.deskCount, 0, 600), rows * cols);
  const spd = clampInt(cfg.seatsPerDesk, 1, 4);
  const { seats } = seatSequence({ rows, cols, deskCount: used, seatsPerDesk: spd, fillOrder: cfg.fillOrder, startCorner: cfg.startCorner });
  const balanced = count > 0 && count < seats.length && cfg.balanceCols !== false && BALANCE_ORDERS.includes(cfg.fillOrder);
  const firstWave = seats.filter((st) => st.phase !== 2).length;
  const waveNote =
    firstWave < seats.length
      ? t('pv.wave', firstWave)
      : '';
  const what =
    spd > 1
      ? t('pv.whatMulti', spd)
      : t('pv.whatSingle');
  el.innerHTML = `
    <div class="pv-room">
      ${strip('front')}
      ${orderSvg({ ...cfg, rows, cols, deskCount: used, seatsPerDesk: spd, count: balanced ? count : 0 })}
      ${strip('back')}
    </div>
    <div class="pv-legend"><span class="pv-grad" aria-hidden="true"></span><span>${t('pv.first')}</span><span class="pv-sep">→</span><span>${t('pv.last')}</span></div>
    <p class="hint">${what} ${t('pv.explain')}${waveNote}
    ${t('pv.dashed')}${used < rows * cols ? t('pv.unused') : ''}${balanced ? t('pv.balanced', count) : ''}</p>`;
}

/** Vẽ hình thu nhỏ trong các ô chọn "Thứ tự điền chỗ" và "Bắt đầu từ". */
export function renderOrderTiles(cfg) {
  document.querySelectorAll('[data-fig-fill]').forEach((fig) => {
    fig.innerHTML = orderSvg({ rows: 4, cols: 4, fillOrder: fig.dataset.figFill, startCorner: cfg.startCorner, mini: true });
  });
  document.querySelectorAll('[data-fig-corner]').forEach((fig) => {
    fig.innerHTML = orderSvg({ rows: 4, cols: 4, fillOrder: cfg.fillOrder, startCorner: fig.dataset.figCorner, mini: true });
  });
}

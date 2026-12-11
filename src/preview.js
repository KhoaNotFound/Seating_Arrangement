// Hình minh hoạ thứ tự điền chỗ: ô tô màu chuyển dần từ xanh (bàn đầu tiên) sang cam (bàn cuối),
// mũi tên nối các bàn theo đúng thứ tự xếp. Dùng chung hàm deskSequence với thuật toán xếp thật,
// nên hình luôn khớp với sơ đồ sẽ ra.
import { deskSequence, clampInt } from './arrange.js';

let uid = 0;

function hue(t) {
  return Math.round(210 - t * 185); // 210 xanh dương → 25 cam
}

/**
 * Vẽ lưới bàn dạng SVG.
 * mini: hình thu nhỏ cho ô chọn (không đánh số, có vạch "bảng" phía trên).
 */
export function orderSvg({ rows, cols, deskCount, fillOrder, startCorner, seatsPerDesk = 1, mini = false }) {
  rows = clampInt(rows, 1, 30);
  cols = clampInt(cols, 1, 20);
  const total = rows * cols;
  const n = clampInt(deskCount ?? total, 0, total);
  const spd = mini ? 1 : clampInt(seatsPerDesk, 1, 4);
  const seq = deskSequence({ rows, cols, deskCount: n, fillOrder, startCorner });

  const w = mini ? 18 : 30 + 14 * (spd - 1);
  const h = mini ? 18 : 30;
  const gx = mini ? 8 : 14;
  const gy = mini ? 8 : 14;
  const pad = mini ? 4 : 6;
  const top = mini ? 10 : 0; // chừa chỗ cho vạch "bảng" ở hình nhỏ
  const W = pad * 2 + cols * w + (cols - 1) * gx;
  const H = pad * 2 + top + rows * h + (rows - 1) * gy;
  const cx = (c) => pad + c * (w + gx) + w / 2;
  const cy = (r) => pad + top + r * (h + gy) + h / 2;
  const id = `pvArrow${++uid}`;

  const order = new Map(seq.map((d, k) => [`${d.r}-${d.c}`, k]));
  const parts = [];
  parts.push(
    `<defs><marker id="${id}" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="${mini ? 5 : 5.5}" markerHeight="${mini ? 5 : 5.5}" orient="auto"><path class="pv-arrow" d="M0,0 L10,5 L0,10 z"/></marker></defs>`,
  );
  if (mini) parts.push(`<rect class="pv-board" x="${pad}" y="2" width="${W - pad * 2}" height="4" rx="2"/>`);

  // Các bàn
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = cx(c) - w / 2;
      const y = cy(r) - h / 2;
      const k = order.get(`${r}-${c}`);
      if (k === undefined) {
        parts.push(`<rect class="pv-empty" x="${x}" y="${y}" width="${w}" height="${h}" rx="3"/>`);
        continue;
      }
      const hh = hue(seq.length > 1 ? k / (seq.length - 1) : 0);
      const late = seq[k].phase === 2; // đợt 2: tô nhạt, viền đứt
      parts.push(
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="hsl(${hh} ${late ? '60% 92%' : '85% 80%'})" stroke="hsl(${hh} 55% ${late ? 58 : 38}%)" stroke-width="${k === 0 ? 2.5 : 1.2}"${late ? ' stroke-dasharray="3 2"' : ''}/>`,
      );
      // Vạch chia chỗ trong bàn nhiều chỗ
      for (let s = 1; s < spd; s++) {
        const sx = x + (w * s) / spd;
        parts.push(`<line x1="${sx}" y1="${y + 3}" x2="${sx}" y2="${y + h - 3}" stroke="hsl(${hh} 55% 38%)" stroke-opacity="0.45"/>`);
      }
    }
  }

  // Mũi tên nối bàn trước với bàn sau. Hai bàn sát nhau (kể cả chéo): nét liền; nhảy cách bàn: nét đứt.
  for (let k = 1; k < seq.length; k++) {
    const a = seq[k - 1];
    const b = seq[k];
    const x1 = cx(a.c), y1 = cy(a.r), x2 = cx(b.c), y2 = cy(b.r);
    const adjacent = Math.max(Math.abs(a.r - b.r), Math.abs(a.c - b.c)) === 1; // kể cả bàn chéo ngay cạnh
    if (a.phase !== b.phase) continue; // không nối đợt 1 sang đợt 2
    if (b.phase === 2 && mini) continue; // hình nhỏ: chỉ vẽ đường đi đợt 1 cho đỡ rối
    parts.push(
      `<path class="${adjacent ? 'pv-step' : 'pv-jump'}${b.phase === 2 ? ' pv-late' : ''}" d="M${x1},${y1} L${(x1 + x2) / 2},${(y1 + y2) / 2} L${x2},${y2}" marker-mid="url(#${id})"/>`,
    );
  }

  // Số thứ tự (hình lớn) hoặc chấm bắt đầu (hình nhỏ)
  if (seq.length) {
    if (mini) {
      const s = seq[0];
      parts.push(`<circle class="pv-start" cx="${cx(s.c)}" cy="${cy(s.r)}" r="4.5"/>`);
    } else {
      const fs = n > 99 ? 9.5 : 11.5;
      seq.forEach((d, k) => {
        parts.push(
          `<circle class="pv-node${k === 0 ? ' pv-first' : ''}${d.phase === 2 ? ' pv-late' : ''}" cx="${cx(d.c)}" cy="${cy(d.r)}" r="${k === 0 ? 10.5 : 9.5}"/>` +
            `<text class="pv-num" x="${cx(d.c)}" y="${cy(d.r)}" font-size="${fs}">${k + 1}</text>`,
        );
      });
    }
  }

  return `<svg class="pv-svg${mini ? ' mini' : ''}" viewBox="0 0 ${W} ${H}" role="img" aria-hidden="${mini}" xmlns="http://www.w3.org/2000/svg">${parts.join('')}</svg>`;
}

function slotHtml(items) {
  return items.map(([cls, text]) => `<span class="${cls}">${text}</span>`).join('');
}

/** Khung xem trước: lưới thật của phòng + vị trí cửa vào, bàn giám thị 1. */
export function renderOrderPreview(el, cfg) {
  const slots = { 'front-left': [], 'front-center': [], 'front-right': [], 'back-left': [], 'back-center': [], 'back-right': [] };
  slots[cfg.teacherPos]?.push(['pv-teacher', 'Bàn GT 1']);
  slots[cfg.doorPos]?.push(['pv-door', 'Cửa vào']);
  if (!slots['front-center'].length) slots['front-center'].push(['pv-front', 'Phía bảng']);
  const strip = (side) =>
    `<div class="pv-strip">${['left', 'center', 'right'].map((p) => `<div class="pv-slot ${p}">${slotHtml(slots[`${side}-${p}`])}</div>`).join('')}</div>`;

  const rows = clampInt(cfg.rows, 1, 30);
  const cols = clampInt(cfg.cols, 1, 20);
  const used = Math.min(clampInt(cfg.deskCount, 0, 600), rows * cols);
  const word = Number(cfg.seatsPerDesk) > 1 ? 'Bàn' : 'Chỗ';
  const seq = deskSequence({ rows, cols, deskCount: used, fillOrder: cfg.fillOrder, startCorner: cfg.startCorner });
  const firstWave = seq.filter((d) => d.phase !== 2).length;
  const waveNote =
    firstWave < seq.length
      ? ` Ô đậm (1–${firstWave}) là đợt 1, thí sinh ngồi cách nhau; ô nhạt chỉ dùng khi sĩ số vượt ${firstWave * (Number(cfg.seatsPerDesk) || 1)}.`
      : '';
  el.innerHTML = `
    <div class="pv-room">
      ${strip('front')}
      ${orderSvg({ ...cfg, rows, cols, deskCount: used })}
      ${strip('back')}
    </div>
    <div class="pv-legend"><span class="pv-grad" aria-hidden="true"></span><span>bàn xếp trước</span><span class="pv-sep">→</span><span>bàn xếp sau</span></div>
    <p class="hint">Số trong ô là số "${word}" trên sơ đồ. Thí sinh đứng đầu danh sách (SBD hoặc STT nhỏ nhất) ngồi ô 1, rồi lần lượt theo mũi tên.${waveNote}
    Nét đứt: nhảy sang bàn không sát bàn trước.${used < rows * cols ? ' Ô viền đứt: bàn không dùng.' : ''}</p>`;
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

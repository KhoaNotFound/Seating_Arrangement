// Xuất sơ đồ ra PNG, PDF, Word, Excel. Các thư viện được tải khi cần để trang mở nhanh.
import { headerParts, placements, seatLabel, deskWord, proctor2Pos, idText, LABELS, DOTS } from './render.js';
import { t } from './i18n.js';
import { normalize } from './parse-table.js';

export function fileBase(cfg) {
  const parts = [t('file.base'), cfg.roomName && `${t('file.room')}_${cfg.roomName}`, cfg.subject];
  return parts
    .filter(Boolean)
    .map((p) => normalize(p).replace(/\s+/g, '_') || p)
    .join('_');
}

export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/**
 * Chụp sơ đồ ở giao diện sáng.
 * warm: chụp nháp một lần trước để trình duyệt nạp xong font (khi xuất hàng loạt chỉ cần ở sơ đồ đầu tiên).
 */
async function captureChart(chartEl, { warm = true } = {}) {
  const { toPng } = await import('html-to-image');
  const zoom = chartEl.style.zoom;
  chartEl.style.zoom = '';
  chartEl.classList.add('capturing');
  try {
    const opts = { pixelRatio: 2, backgroundColor: '#ffffff', cacheBust: true };
    if (warm) await toPng(chartEl, opts);
    return await toPng(chartEl, opts);
  } finally {
    chartEl.classList.remove('capturing');
    chartEl.style.zoom = zoom;
  }
}

export async function exportPng(chartEl, cfg) {
  const dataUrl = await captureChart(chartEl);
  const blob = await (await fetch(dataUrl)).blob();
  download(blob, `${fileBase(cfg)}.png`);
}

export async function exportPdf(chartEl, cfg) {
  const bytes = await chartPdfBytes(chartEl);
  download(new Blob([bytes], { type: 'application/pdf' }), `${fileBase(cfg)}.pdf`);
}

/** Sơ đồ đang vẽ trong chartEl thành một trang PDF A4 (ArrayBuffer). */
export async function chartPdfBytes(chartEl, { warm = true } = {}) {
  const dataUrl = await captureChart(chartEl, { warm });
  const { jsPDF } = await import('jspdf');
  // Chuyển sang JPEG để file PDF nhẹ.
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = reject;
    i.src = dataUrl;
  });
  const landscape = img.width > img.height * 1.15;
  const pdf = new jsPDF({ orientation: landscape ? 'landscape' : 'portrait', unit: 'mm', format: 'a4' });
  const pw = pdf.internal.pageSize.getWidth();
  const ph = pdf.internal.pageSize.getHeight();
  const margin = 10;
  const scale = Math.min((pw - 2 * margin) / img.width, (ph - 2 * margin) / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);
  pdf.addImage(canvas.toDataURL('image/jpeg', 0.92), 'JPEG', (pw - w) / 2, margin, w, h);
  return pdf.output('arraybuffer');
}

/**
 * Word theo mẫu: A4, Times New Roman; khung phòng là một bảng, mỗi chỗ ngồi là một ô có viền,
 * giữa các dãy có lối đi; cửa vào là chỗ hở trên tường, kèm bàn giám thị 1 và vị trí giám thị 2.
 */
export async function exportDocx(layout, cfg) {
  download(await docxBlob(layout, cfg), `${fileBase(cfg)}.docx`);
}

/** File Word của sơ đồ (dùng cho tải riêng và tải toàn bộ). */
export async function docxBlob(layout, cfg) {
  const d = await import('docx');
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, AlignmentType, PageOrientation, BorderStyle, ShadingType, VerticalAlign, HeightRule, TableLayoutType } = d;

  const FONT = 'Times New Roman';
  const S = layout.seatsPerDesk;
  const C = layout.cols;
  const seatCols = C * S;
  const landscape = seatCols > 7;
  const pageW = landscape ? 16840 : 11907;
  const marginLR = 1134;
  const tableW = Math.min(pageW - 2 * marginLR + 1000, landscape ? 15400 : 10707);

  // Lưới cột: [mép] (chỗ × S) [lối đi] (chỗ × S) ... [mép]
  const EDGE = 300;
  const AISLE = C > 1 ? Math.max(240, Math.min(600, Math.round((tableW * 0.18) / (C - 1)))) : 0;
  const seatW = Math.floor((tableW - 2 * EDGE - (C - 1) * AISLE) / seatCols);
  const cols = [EDGE];
  for (let c = 0; c < C; c++) {
    for (let s = 0; s < S; s++) cols.push(seatW);
    if (c < C - 1) cols.push(AISLE);
  }
  cols.push(EDGE);
  const N = cols.length;
  const deskStart = (c) => 1 + c * (S + 1); // vị trí cột lưới của chỗ đầu tiên thuộc dãy c

  const fs = Math.max(16, Math.min(26, Math.round((seatW / 1500) * 26))); // cỡ chữ (nửa point) theo độ rộng ô
  const none = { style: BorderStyle.NIL, size: 0, color: 'auto' };
  const wall = { style: BorderStyle.SINGLE, size: 12, color: '000000' };
  const thin = { style: BorderStyle.SINGLE, size: 6, color: '000000' };

  const para = (runs, align = AlignmentType.CENTER, o = {}) =>
    new Paragraph({ alignment: align, spacing: { before: o.before ?? 0, after: o.after ?? 0 }, children: runs });
  const run = (text, o = {}) =>
    new TextRun({ text, font: FONT, bold: o.bold, italics: o.italics, size: o.size, color: o.color });

  /** Ô lưới; borders: các cạnh cần vẽ (mặc định không viền). */
  const cell = (span, children, o = {}) => {
    const w = cols.slice(o.at ?? 0, (o.at ?? 0) + span).reduce((a, b) => a + b, 0);
    return new TableCell({
      columnSpan: span > 1 ? span : undefined,
      width: { size: w, type: WidthType.DXA },
      borders: { top: o.top ?? none, bottom: o.bottom ?? none, left: o.left ?? none, right: o.right ?? none },
      shading: o.fill ? { type: ShadingType.CLEAR, fill: o.fill, color: 'auto' } : undefined,
      verticalAlign: o.vAlign ?? VerticalAlign.CENTER,
      margins: { top: 40, bottom: 40, left: 40, right: 40 },
      children: children.length ? children : [para([])],
    });
  };

  /** Một hàng gồm các khối đặt theo vị trí cột lưới, chỗ còn lại để trống; có tường trái/phải. */
  const rowOf = (blocks, height, o = {}) => {
    const cells = [];
    let at = 0;
    const sorted = blocks.filter(Boolean).sort((a, b) => a.at - b.at);
    const filler = (from, to) => {
      if (to > from) cells.push({ at: from, span: to - from, children: [] });
    };
    for (const b of sorted) {
      if (b.at < at) continue; // trùng chỗ: bỏ qua
      filler(at, b.at);
      cells.push(b);
      at = b.at + b.span;
    }
    filler(at, N);
    return new TableRow({
      height: { value: height, rule: o.exact ? HeightRule.EXACT : HeightRule.ATLEAST },
      cantSplit: true,
      children: cells.map((b) =>
        cell(b.span, b.children, {
          at: b.at,
          fill: b.fill,
          top: b.top ?? (o.topWall ? wall : b.boxed ? b.boxBorder : none),
          bottom: b.bottom ?? (o.bottomWall ? wall : b.boxed ? b.boxBorder : none),
          left: b.at === 0 ? (b.leftWall ?? wall) : b.boxed ? b.boxBorder : none,
          right: b.at + b.span === N ? (b.rightWall ?? wall) : b.boxed ? b.boxBorder : none,
        }),
      ),
    });
  };

  // Vị trí các khối trong hàng đầu/cuối phòng.
  // Nếu cửa cùng phía với một khối thì khối lùi vào một dãy để chừa chỗ cho chữ "CỬA VÀO".
  const spanFor = (where, shift = false) => {
    const k = shift && C > 1 ? 1 : 0;
    if (where === 'left') return { at: deskStart(k), span: S };
    if (where === 'right') return { at: deskStart(C - 1 - k), span: S };
    const mid = Math.floor((C - 1) / 2);
    return C % 2 === 1 || C === 1 ? { at: deskStart(mid), span: S } : { at: deskStart(mid), span: 2 * S + 1 };
  };
  const box = (text, o = {}) => ({
    boxed: true,
    boxBorder: o.dashed ? { style: BorderStyle.DASHED, size: 8, color: '000000' } : { style: BorderStyle.SINGLE, size: 10, color: '000000' },
    fill: o.fill,
    children: [para([run(text, { bold: true, size: o.size ?? 22 })])],
  });
  const p2 = proctor2Pos(cfg);
  const sideRow = (side) => {
    const blocks = [];
    const doorWhere = cfg.doorPos.startsWith(side) ? cfg.doorPos.split('-')[1] : null;
    for (const where of ['left', 'center', 'right']) {
      const pos = `${side}-${where}`;
      const shift = doorWhere === where;
      if (cfg.teacherPos === pos) blocks.push({ ...spanFor(where, shift), ...box(LABELS.proctor1, { fill: 'E0ECFF' }) });
      else if (p2 === pos) blocks.push({ ...spanFor(where, shift), ...box(LABELS.proctor2, { dashed: true, size: 18 }) });
    }
    // Cửa vào: chữ đặt sát tường, đường tường ở cạnh đó để trống (chỗ hở).
    if (doorWhere) {
      const left = doorWhere === 'left';
      const span = 1 + S;
      const at = left ? 0 : N - span;
      const doorText = [para([run(left ? `◄ ${LABELS.door}` : `${LABELS.door} ►`, { bold: true, size: 20, color: 'B45309' })], left ? AlignmentType.LEFT : AlignmentType.RIGHT)];
      blocks.push({ at, span, children: doorText, fill: 'FDE68A', ...(left ? { leftWall: none } : { rightWall: none }) });
    }
    return rowOf(blocks, side === 'front' ? 1000 : 850);
  };

  // Các hàng chỗ ngồi, xen kẽ hàng ghi số bàn (cũng là khoảng cách giữa các hàng).
  const grid = new Map(layout.desks.map((desk) => [`${desk.r}-${desk.c}`, desk]));
  const word = deskWord(S);
  const bodyRows = [];
  for (let r = 0; r < layout.rows; r++) {
    const labels = [];
    const seats = [];
    for (let c = 0; c < C; c++) {
      const desk = grid.get(`${r}-${c}`);
      if (!desk) continue;
      labels.push({ at: deskStart(c), span: S, children: cfg.showDeskNo ? [para([run(`${word} ${desk.no}`, { italics: true, size: 16, color: '555555' })])] : [] });
      desk.seats.forEach((st, s) => {
        const lines = st?.dropout
          ? [para([run(idText(st), { bold: true, size: fs + 2, color: '6B7280' })]), para([run(t('chart.dropout'), { size: fs, italics: true, color: '6B7280' })])]
          : st
          ? [
              para([run(idText(st), { bold: true, size: fs + 2 })]),
              ...(cfg.showName ? [para([run(st.name, { size: fs })])] : []),
              ...(cfg.showClass && st.cls ? [para([run(st.cls, { size: fs - 4, italics: true })])] : []),
            ]
          : [];
        seats.push({ at: deskStart(c) + s, span: 1, boxed: true, boxBorder: thin, children: lines });
      });
    }
    bodyRows.push(rowOf(labels, cfg.showDeskNo ? 300 : 397));
    bodyRows.push(rowOf(seats, 851));
  }

  const roomTable = new Table({
    width: { size: tableW, type: WidthType.DXA },
    columnWidths: cols,
    layout: TableLayoutType.FIXED,
    alignment: AlignmentType.CENTER,
    rows: [rowOf([], 140, { exact: true, topWall: true }), sideRow('front'), ...bodyRows, rowOf([], 200), sideRow('back'), rowOf([], 140, { exact: true, bottomWall: true })],
  });

  const h = headerParts(cfg);
  const val = (v) => run(v || DOTS, { size: v ? 26 : 20 });
  const header = [
    para([run(`${h.exam[0]} `), val(h.exam[1])], AlignmentType.LEFT),
    para([run(`${h.council[0]} `, { bold: true }), run(h.council[1] || DOTS, { bold: Boolean(h.council[1]), size: h.council[1] ? 26 : 20 })], AlignmentType.LEFT),
    para([run(LABELS.title, { bold: true, size: 34 })], AlignmentType.CENTER, { before: 160, after: 60 }),
    para(h.info.flatMap(([l, v], i) => [run(`${i ? '     ' : ''}${l} `, { bold: true }), val(v)]), AlignmentType.CENTER, { after: 160 }),
  ];
  const signs = new Table({
    width: { size: tableW, type: WidthType.DXA },
    alignment: AlignmentType.CENTER,
    borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
    rows: [
      new TableRow({
        children: [t('chart.sign1'), t('chart.sign2')].map(
          (label) =>
            new TableCell({
              width: { size: Math.floor(tableW / 2), type: WidthType.DXA },
              borders: { top: none, bottom: none, left: none, right: none },
              children: [
                para([run(label, { bold: true })], AlignmentType.CENTER, { before: 160 }),
                para([run(t('chart.signNote'), { italics: true, size: 22 })]),
                para([run('……………………………………', { size: 20 })], AlignmentType.CENTER, { before: 900 }),
              ],
            }),
        ),
      }),
    ],
  });

  // Trang 2: danh sách vị trí.
  const listBorder = { top: thin, bottom: thin, left: thin, right: thin };
  const lc = (text, bold) => new TableCell({ borders: listBorder, margins: { left: 80, right: 80 }, children: [para([run(String(text ?? ''), { bold, size: 24 })], AlignmentType.LEFT)] });
  const listRows = placements(layout).map(({ student: st, desk, s }, i) => new TableRow({ children: [i + 1, st.sbd, st.name, st.dob, st.cls, seatLabel(desk, s, S)].map((v) => lc(v)) }));
  const overRows = (layout.overflow || []).map((st) => new TableRow({ children: ['–', st.sbd, st.name, st.dob, st.cls, t('list.unseated')].map((v) => lc(v)) }));
  const list = [
    para([run(t('doc.listTitle'), { bold: true, size: 30 })], AlignmentType.CENTER, { after: 60 }),
    para(h.info.flatMap(([l, v], i) => [run(`${i ? '     ' : ''}${l} `, { bold: true }), val(v)]), AlignmentType.CENTER, { after: 160 }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [new TableRow({ tableHeader: true, children: ['no', 'sbd', 'name', 'dob', 'cls', 'pos'].map((k) => lc(t(`col.${k}`), true)) }), ...listRows, ...overRows],
    }),
  ];

  const margin = { top: 540, bottom: 567, left: marginLR, right: marginLR };
  const doc = new Document({
    creator: t('app.title'),
    title: LABELS.title,
    styles: { default: { document: { run: { font: FONT, size: 26 } } } },
    sections: [
      { properties: { page: { size: { orientation: landscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT }, margin } }, children: [...header, roomTable, signs] },
      { properties: { page: { size: { orientation: PageOrientation.PORTRAIT }, margin } }, children: list },
    ],
  });
  return Packer.toBlob(doc);
}

export async function exportXlsx(layout, cfg) {
  const XLSX = await import('xlsx');
  const S = layout.seatsPerDesk;
  const width = layout.cols * (S + 1);
  const h = headerParts(cfg);
  const rows = [
    [`${h.exam[0]} ${h.exam[1] || DOTS}`],
    [`${h.council[0]} ${h.council[1] || DOTS}`],
    [LABELS.title],
    [h.info.map(([l, v]) => `${l} ${v || DOTS}`).join('    ')],
    [],
  ];
  const p2 = proctor2Pos(cfg);
  const sideRow = (side) => {
    const r = new Array(width).fill('');
    const put = (where, text) => {
      const i = where === 'left' ? 0 : where === 'right' ? width - 2 : Math.max(0, Math.floor(width / 2) - 1);
      r[i] = r[i] ? `${r[i]} / ${text}` : text;
    };
    for (const where of ['left', 'center', 'right']) {
      const pos = `${side}-${where}`;
      if (cfg.teacherPos === pos) put(where, LABELS.proctor1);
      if (p2 === pos) put(where, LABELS.proctor2);
      if (cfg.doorPos === pos) put(where, LABELS.door);
    }
    return r;
  };
  rows.push(sideRow('front'), []);
  const grid = new Map(layout.desks.map((desk) => [`${desk.r}-${desk.c}`, desk]));
  const word = deskWord(S);
  for (let r = 0; r < layout.rows; r++) {
    const label = new Array(width).fill('');
    const sbd = new Array(width).fill('');
    const name = new Array(width).fill('');
    for (let c = 0; c < layout.cols; c++) {
      const desk = grid.get(`${r}-${c}`);
      if (!desk) continue;
      label[c * (S + 1)] = `${word} ${desk.no}`;
      desk.seats.forEach((st, s) => {
        sbd[c * (S + 1) + s] = st ? idText(st) : t('chart.empty');
        name[c * (S + 1) + s] = st ? (st.dropout ? t('chart.dropout') : st.name) : '';
      });
    }
    rows.push(label, sbd, name, []);
  }
  rows.push(sideRow('back'));

  const ws1 = XLSX.utils.aoa_to_sheet(rows);
  ws1['!cols'] = Array.from({ length: width }, (_, i) => ({ wch: (i + 1) % (S + 1) === 0 ? 3 : 22 }));
  const list = [[...['no', 'sbd', 'name', 'dob', 'cls'].map((k) => t(`col.${k}`)), word, t('col.seat'), t('col.row'), t('col.col'), t('col.note')]];
  placements(layout).forEach(({ student: st, desk, s }, i) =>
    list.push([i + 1, st.sbd, st.name, st.dob, st.cls, desk.no, s + 1, desk.r + 1, desk.c + 1, st.dropout ? t('chart.dropout') : '']),
  );
  (layout.overflow || []).forEach((st) => list.push(['–', st.sbd, st.name, st.dob, st.cls, t('list.unseated')]));
  const ws2 = XLSX.utils.aoa_to_sheet(list);
  ws2['!cols'] = [{ wch: 5 }, { wch: 10 }, { wch: 28 }, { wch: 12 }, { wch: 8 }, { wch: 8 }, { wch: 6 }, { wch: 6 }, { wch: 6 }, { wch: 10 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws1, t('sheet.chart'));
  XLSX.utils.book_append_sheet(wb, ws2, t('sheet.list'));
  XLSX.writeFile(wb, `${fileBase(cfg)}.xlsx`);
}

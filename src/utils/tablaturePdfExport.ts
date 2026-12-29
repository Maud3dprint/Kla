import { GeneratedTablature } from './tablatureGenerator';

/**
 * Pure TypeScript PDF 1.4 vector generator for crisp, printable A4 Landscape tablature sheets.
 * Uses built-in Type1 Helvetica & Courier fonts with WinAnsiEncoding (full French accent support).
 */

const WINANSI_SPECIAL: Record<number, number> = {
  0x20ac: 0x80, // €
  0x201a: 0x82, // ‚
  0x0192: 0x83, // ƒ
  0x201e: 0x84, // „
  0x2026: 0x85, // …
  0x2020: 0x86, // †
  0x2021: 0x87, // ‡
  0x02c6: 0x88, // ˆ
  0x2030: 0x89, // ‰
  0x0160: 0x8a, // Š
  0x2039: 0x8b, // ‹
  0x0152: 0x8c, // Œ
  0x017d: 0x8e, // Ž
  0x2018: 0x91, // ‘
  0x2019: 0x92, // ’
  0x201c: 0x93, // “
  0x201d: 0x94, // ”
  0x2022: 0x95, // •
  0x2013: 0x96, // –
  0x2014: 0x97, // —
  0x02dc: 0x98, // ˜
  0x2122: 0x99, // ™
  0x0161: 0x9a, // š
  0x203a: 0x9b, // ›
  0x0153: 0x9c, // œ
  0x017e: 0x9e, // ž
  0x0178: 0x9f, // Ÿ
  0x2265: 0x3e, // ≥ -> '>' fallback
  0x2192: 0x2d, // → -> '-' fallback
};

function encodePdfWinAnsiLiteral(text: string): string {
  let out = '(';
  for (let i = 0; i < text.length; i++) {
    const cp = text.charCodeAt(i);
    let byte = 0x3f; // '?'
    if (cp >= 0x20 && cp <= 0x7e) {
      byte = cp;
    } else if (cp >= 0xa0 && cp <= 0xff) {
      byte = cp;
    } else if (WINANSI_SPECIAL[cp] !== undefined) {
      byte = WINANSI_SPECIAL[cp];
    } else if (cp === 0x00b7) {
      byte = 0xb7; // ·
    }

    if (byte === 0x28 || byte === 0x29 || byte === 0x5c) {
      out += '\\' + String.fromCharCode(byte);
    } else if (byte < 0x20 || byte > 0x7e) {
      out += '\\' + byte.toString(8).padStart(3, '0');
    } else {
      out += String.fromCharCode(byte);
    }
  }
  return out + ')';
}

function wrapText(text: string, maxChars: number): string[] {
  if (text.length <= maxChars) return [text];
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function asciiBytes(str: string): Uint8Array {
  const arr = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) {
    arr[i] = str.charCodeAt(i) & 0xff;
  }
  return arr;
}

function concatChunks(chunks: Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export function exportTablatureToPdfBlob(params: {
  tab: GeneratedTablature;
  songName: string;
  bpm: number;
  scaleName: string;
}): Blob {
  const { tab, songName, bpm, scaleName } = params;

  // A4 Landscape in PDF points (72 dpi): 842 x 595 pt
  const pageW = 842;
  const pageH = 595;
  const marginX = 36;
  const contentW = pageW - marginX * 2; // 770 pt
  const footerY = 26;

  const pages: string[][] = [];
  let cmds: string[] = [];
  let cursorY = pageH - 34;

  const drawText = (
    font: 'F1' | 'F2' | 'F3' | 'F4',
    size: number,
    x: number,
    y: number,
    text: string,
    rgb: [number, number, number] = [0.09, 0.13, 0.18]
  ) => {
    cmds.push(
      `BT /${font} ${size.toFixed(1)} Tf ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg 1 0 0 1 ${x.toFixed(2)} ${y.toFixed(2)} Tm ${encodePdfWinAnsiLiteral(text)} Tj ET`
    );
  };

  const fillRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    rgb: [number, number, number]
  ) => {
    cmds.push(
      `${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`
    );
  };

  const strokeRect = (
    x: number,
    y: number,
    w: number,
    h: number,
    rgb: [number, number, number],
    lineWidth = 0.75
  ) => {
    cmds.push(
      `${lineWidth.toFixed(2)} w ${rgb[0].toFixed(3)} ${rgb[1].toFixed(3)} ${rgb[2].toFixed(3)} RG ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re S`
    );
  };

  const startNewPage = (isFirst: boolean) => {
    if (cmds.length > 0) {
      pages.push(cmds);
    }
    cmds = [];
    // Crisp white paper background
    fillRect(0, 0, pageW, pageH, [1, 1, 1]);

    if (isFirst) {
      // Studio header banner
      const bannerH = 66;
      const bannerY = pageH - 28 - bannerH;
      fillRect(marginX, bannerY, contentW, bannerH, [0.10, 0.14, 0.20]);
      fillRect(marginX, bannerY, 6, bannerH, [0.95, 0.45, 0.08]);

      const title = `${songName.trim() || 'Ma composition'}  —  ${tab.instrumentName}`;
      drawText('F2', 17, marginX + 18, bannerY + 41, title, [1, 1, 1]);
      drawText(
        'F1',
        10,
        marginX + 18,
        bannerY + 23,
        `${tab.tabStyleLabel}  ·  ${bpm} BPM  ·  Gamme : ${scaleName}`,
        [0.82, 0.87, 0.93]
      );
      drawText('F1', 9, marginX + 18, bannerY + 9, tab.tuningLabel, [0.64, 0.72, 0.80]);

      // Brand mark right side
      drawText('F2', 10, pageW - marginX - 68, bannerY + 42, 'KlaSynth', [1.0, 0.58, 0.16]);
      drawText('F1', 8.5, pageW - marginX - 68, bannerY + 28, 'Tablature', [0.75, 0.82, 0.89]);

      cursorY = bannerY - 16;
    } else {
      // Compact continuation header
      drawText(
        'F2',
        10.5,
        marginX,
        pageH - 34,
        `${songName.trim() || 'Ma composition'} — ${tab.instrumentName} (suite)`,
        [0.15, 0.20, 0.28]
      );
      fillRect(marginX, pageH - 42, contentW, 1.2, [0.82, 0.86, 0.90]);
      cursorY = pageH - 56;
    }
  };

  startNewPage(true);

  for (const blk of tab.sections) {
    // Compute exact font size so longest monospace line fits cleanly inside card
    const allMono = blk.chordLine ? [blk.chordLine, ...blk.lines] : [...blk.lines];
    const maxLen = Math.max(40, ...allMono.map((l) => l.length));
    // Courier character width = 0.6 * fontSize
    const idealFont = Math.min(10.5, Math.max(7.2, (contentW - 28) / (maxLen * 0.6)));
    const lineHeight = idealFont * 1.42;

    const summaryLines = blk.noteSummary ? wrapText(`Notes : ${blk.noteSummary}`, 112) : [];
    const headerBarH = 22;
    const monoPadTop = 10;
    const monoHeight = allMono.length * lineHeight;
    const summaryHeight = summaryLines.length > 0 ? 10 + summaryLines.length * 11.5 : 0;
    const cardHeight = headerBarH + monoPadTop + monoHeight + summaryHeight + 12;

    if (cursorY - cardHeight < footerY + 18) {
      startNewPage(false);
    }

    const cardBottomY = cursorY - cardHeight;

    // Card background + crisp border
    fillRect(marginX, cardBottomY, contentW, cardHeight, [0.975, 0.982, 0.990]);
    strokeRect(marginX, cardBottomY, contentW, cardHeight, [0.76, 0.82, 0.88], 0.8);

    // Section header strip
    const headerY = cursorY - headerBarH;
    fillRect(marginX, headerY, contentW, headerBarH, [0.90, 0.93, 0.96]);
    fillRect(marginX, headerY, 4, headerBarH, [0.95, 0.45, 0.08]);

    const secTitle = `Section ${blk.section}${blk.roleLabel ? ` — ${blk.roleLabel}` : ''}`;
    drawText('F2', 10.5, marginX + 12, headerY + 7, secTitle, [0.09, 0.13, 0.18]);
    drawText(
      'F1',
      8.5,
      pageW - marginX - 155,
      headerY + 7.5,
      '16 temps (4 mesures de 4 doubles croches)',
      [0.35, 0.43, 0.52]
    );

    // Monospace tablature lines
    let lineY = headerY - monoPadTop - idealFont * 0.85;
    if (blk.chordLine) {
      drawText('F4', idealFont, marginX + 14, lineY, blk.chordLine, [0.02, 0.42, 0.65]);
      lineY -= lineHeight;
    }

    blk.lines.forEach((line, idx) => {
      const isBeatHeader = idx === 0;
      drawText(
        isBeatHeader ? 'F4' : 'F3',
        idealFont,
        marginX + 14,
        lineY,
        line,
        isBeatHeader ? [0.45, 0.52, 0.60] : [0.08, 0.11, 0.16]
      );
      lineY -= lineHeight;
    });

    if (summaryLines.length > 0) {
      const dividerY = lineY + lineHeight - 5;
      fillRect(marginX + 12, dividerY, contentW - 24, 0.6, [0.84, 0.88, 0.92]);
      let sumY = dividerY - 12;
      for (const sLine of summaryLines) {
        drawText('F1', 8.5, marginX + 14, sumY, sLine, [0.27, 0.35, 0.44]);
        sumY -= 11.5;
      }
    }

    cursorY = cardBottomY - 14;
  }

  if (cmds.length > 0) {
    pages.push(cmds);
  }

  // Append page footers now that total page count is known
  const totalPages = pages.length;
  pages.forEach((pageCmds, idx) => {
    const footerLeft = `${songName.trim() || 'KlaSynth'} · ${tab.instrumentName} · ${bpm} BPM`;
    const footerRight = `Page ${idx + 1} / ${totalPages}`;
    pageCmds.push(
      `BT /F1 8.5 Tf 0.450 0.520 0.600 rg 1 0 0 1 ${marginX.toFixed(2)} ${footerY.toFixed(2)} Tm ${encodePdfWinAnsiLiteral(footerLeft)} Tj ET`
    );
    pageCmds.push(
      `BT /F2 8.5 Tf 0.300 0.370 0.460 rg 1 0 0 1 ${(pageW - marginX - 58).toFixed(2)} ${footerY.toFixed(2)} Tm ${encodePdfWinAnsiLiteral(footerRight)} Tj ET`
    );
  });

  // Assemble PDF objects with exact byte offsets
  // Obj 1: Catalog
  // Obj 2: Pages
  // Obj 3: Helvetica (F1)
  // Obj 4: Helvetica-Bold (F2)
  // Obj 5: Courier (F3)
  // Obj 6: Courier-Bold (F4)
  // For each page i: Obj (7 + 2*i) = Page, Obj (8 + 2*i) = Content stream
  const objects: Uint8Array[] = [];
  const pageObjIds: number[] = [];
  for (let i = 0; i < totalPages; i++) {
    pageObjIds.push(7 + i * 2);
  }

  objects.push(asciiBytes('<< /Type /Catalog /Pages 2 0 R >>'));
  objects.push(
    asciiBytes(
      `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${totalPages} >>`
    )
  );
  objects.push(
    asciiBytes(
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'
    )
  );
  objects.push(
    asciiBytes(
      '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>'
    )
  );
  objects.push(
    asciiBytes(
      '<< /Type /Font /Subtype /Type1 /BaseFont /Courier /Encoding /WinAnsiEncoding >>'
    )
  );
  objects.push(
    asciiBytes(
      '<< /Type /Font /Subtype /Type1 /BaseFont /Courier-Bold /Encoding /WinAnsiEncoding >>'
    )
  );

  for (let i = 0; i < totalPages; i++) {
    const contentId = 8 + i * 2;
    const streamStr = pages[i].join('\n');
    const streamBytes = asciiBytes(streamStr);

    objects.push(
      asciiBytes(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 3 0 R /F2 4 0 R /F3 5 0 R /F4 6 0 R >> >> /Contents ${contentId} 0 R >>`
      )
    );
    objects.push(
      concatChunks([
        asciiBytes(`<< /Length ${streamBytes.length} >>\nstream\n`),
        streamBytes,
        asciiBytes('\nendstream'),
      ])
    );
  }

  const pdfChunks: Uint8Array[] = [];
  // Binary comment line after %PDF-1.4 per spec
  const header = new Uint8Array([
    0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34, 0x0a,
    0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a,
  ]);
  pdfChunks.push(header);

  let byteOffset = header.length;
  const offsets: number[] = [0]; // obj 0 free entry

  for (let idx = 0; idx < objects.length; idx++) {
    offsets.push(byteOffset);
    const prefix = asciiBytes(`${idx + 1} 0 obj\n`);
    const suffix = asciiBytes('\nendobj\n');
    pdfChunks.push(prefix, objects[idx], suffix);
    byteOffset += prefix.length + objects[idx].length + suffix.length;
  }

  const xrefStart = byteOffset;
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  pdfChunks.push(asciiBytes(xref));

  const finalBytes = concatChunks(pdfChunks);
  const copy = new Uint8Array(finalBytes.length);
  copy.set(finalBytes);
  return new Blob([copy], { type: 'application/pdf' });
}

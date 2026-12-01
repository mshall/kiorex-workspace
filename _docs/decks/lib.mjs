// Shared helpers: brand palette, mermaid -> PNG rendering (headless Chromium), slide builders.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pptxgen from 'pptxgenjs';
import { launch } from '../pdf/lib/pdf.mjs';

export const here = path.dirname(fileURLToPath(import.meta.url));
export const repo = path.resolve(here, '../..');
export const P = { indigo: '3730A3', ocean: '0369A1', coral: 'E8735E', deep: '11102E', ground: 'F4F6FC', ink: '1A1D36', mute: '535B7B', white: 'FFFFFF', soft: 'E6E8F5', green: '15803D', amber: 'B45309', red: 'B91C1C' };
export const F = { head: 'Cambria', body: 'Calibri' };

const THEME = { primaryColor: '#F1F1F9', primaryTextColor: '#1A1D36', primaryBorderColor: '#3730A3', lineColor: '#535B7B', secondaryColor: '#EDF5F8', tertiaryColor: '#FDF5F4', noteBkgColor: '#FEF3C7', noteBorderColor: '#B45309', actorBkg: '#3730A3', actorTextColor: '#FFFFFF', actorBorder: '#221E62', signalColor: '#3F4663', fontSize: '24px', taskBkgColor: '#6C67BC', taskBorderColor: '#3730A3', activeTaskBkgColor: '#0369A1', doneTaskBkgColor: '#4F96BD', milestoneBkgColor: '#E8735E', sectionBkgColor: '#F1F1F9', altSectionBkgColor: '#FFFFFF', gridColor: '#CFD3E6' };

// Pull a Mermaid block out of a handbook file by a distinctive substring.
export function mermaidBlock(file, key) {
  const t = fs.readFileSync(path.join(repo, '_docs/handbook', file), 'utf8');
  const re = /```mermaid\n([\s\S]*?)```/g; let m;
  while ((m = re.exec(t))) if (m[1].includes(key)) return m[1];
  throw new Error(`no mermaid block in ${file} containing ${key}`);
}

export async function renderDiagrams(defs) {
  const out = path.join(here, '.diagrams'); fs.mkdirSync(out, { recursive: true });
  const browser = await launch();
  const page = await browser.newPage({ deviceScaleFactor: 2, viewport: { width: 1500, height: 900 } });
  await page.setContent('<html><body style="margin:0;background:#fff"><div id="h" style="display:inline-block;padding:12px;background:#fff"></div></body></html>');
  await page.addScriptTag({ path: path.join(here, '../pdf/node_modules/mermaid/dist/mermaid.min.js') });
  await page.evaluate((t) => window.mermaid.initialize({ startOnLoad: false, theme: 'base', themeVariables: t, securityLevel: 'loose', flowchart: { htmlLabels: true, useMaxWidth: false, nodeSpacing: 40, rankSpacing: 50 }, sequence: { useMaxWidth: false, actorFontSize: 22, messageFontSize: 20, noteFontSize: 20 }, gantt: { useMaxWidth: false, useWidth: 1000, fontSize: 18, sectionFontSize: 20, barHeight: 34, barGap: 10, topPadding: 70, leftPadding: 130, rightPadding: 40, numberSectionStyles: 2 }, er: { useMaxWidth: false, fontSize: 20 } }), THEME);
  const res = {};
  for (const [name, code] of Object.entries(defs)) {
    const svg = await page.evaluate(async (c) => (await window.mermaid.render('d' + Math.random().toString(36).slice(2), c)).svg, code);
    if (svg.includes('Syntax error')) throw new Error('diagram failed: ' + name);
    await page.evaluate((s) => { document.getElementById('h').innerHTML = s; const e = document.querySelector('#h svg'); e.style.maxWidth = 'none'; }, svg);
    const el = await page.$('#h svg'); const box = await el.boundingBox();
    const file = path.join(out, name + '.png'); await el.screenshot({ path: file });
    res[name] = { file, w: box.width, h: box.height };
  }
  await browser.close();
  return res;
}

export function newDeck(title) {
  const d = new pptxgen(); d.layout = 'LAYOUT_16x9'; d.title = title; d.author = 'Kiorex'; d.company = 'Kiorex';
  return d;
}
const FOOT = 'Kiorex · Kiorly · Confidential · status as of 1 Dec 2026';
export function cover(d, title, sub, tag) {
  const s = d.addSlide(); s.background = { color: P.deep };
  s.addShape(d.ShapeType.ellipse, { x: 7.2, y: -1.2, w: 4.6, h: 4.6, fill: { color: P.indigo, transparency: 35 }, line: { color: P.indigo, transparency: 100 }, objectName: 'motif' });
  s.addShape(d.ShapeType.ellipse, { x: 8.3, y: 2.6, w: 3.2, h: 3.2, fill: { color: P.ocean, transparency: 45 }, line: { color: P.ocean, transparency: 100 }, objectName: 'motif2' });
  s.addText('KIOREX · KIORLY', { x: 0.6, y: 0.55, w: 5, h: 0.4, fontFace: F.body, fontSize: 14, bold: true, color: P.coral, charSpacing: 6, isTextBox: true, margin: 0 });
  s.addText(title, { x: 0.6, y: 1.6, w: 7.2, h: 1.8, fontFace: F.head, fontSize: 40, bold: true, color: P.white, isTextBox: true, margin: 0, valign: 'top' });
  s.addText(sub, { x: 0.6, y: 3.5, w: 6.8, h: 1.0, fontFace: F.body, fontSize: 18, color: 'CFD3E6', isTextBox: true, margin: 0, valign: 'top' });
  s.addText(tag, { x: 0.6, y: 4.9, w: 8, h: 0.35, fontFace: F.body, fontSize: 12, color: '9AA1C5', isTextBox: true, margin: 0 });
  return s;
}
export function slide(d, title, section) {
  const s = d.addSlide(); s.background = { color: P.white };
  s.addText(title, { x: 0.5, y: 0.3, w: 9, h: 0.7, fontFace: F.head, fontSize: 28, bold: true, color: P.indigo, isTextBox: true, margin: 0, valign: 'top', fit: 'shrink' });
  s.addText(FOOT, { x: 0.5, y: 5.25, w: 7, h: 0.25, fontFace: F.body, fontSize: 10, color: P.mute, isTextBox: true, margin: 0 });
  if (section) s.addText(section, { x: 6.5, y: 0.08, w: 3, h: 0.22, fontFace: F.body, fontSize: 10, color: P.coral, bold: true, align: 'right', isTextBox: true, margin: 0 });
  s.slideNumber = { x: 9.2, y: 5.25, w: 0.4, h: 0.25, fontFace: F.body, fontSize: 10, color: P.mute };
  return s;
}
export function pic(s, d, x, y, w, h) { // contain
  const r = Math.min(w / d.w, h / d.h); const pw = d.w * r, ph = d.h * r;
  s.addImage({ path: d.file, x: x + (w - pw) / 2, y: y + (h - ph) / 2, w: pw, h: ph, altText: 'diagram' });
}
export function bullets(s, items, x, y, w, h, size = 14) {
  s.addText(items.map((t, i) => ({ text: t, options: { bullet: { indent: 16 }, breakLine: i < items.length - 1, paraSpaceAfter: 6 } })), { x, y, w, h, fontFace: F.body, fontSize: size, color: P.ink, valign: 'top', isTextBox: true, margin: 0 });
}
export function stat(s, d, x, y, w, big, label, color = P.indigo) {
  s.addShape(d.ShapeType.roundRect, { x, y, w, h: 1.25, fill: { color: P.ground }, line: { color: P.soft, width: 1 }, rectRadius: 0.1, objectName: 'stat-card' });
  s.addText(big, { x: x + 0.1, y: y + 0.1, w: w - 0.2, h: 0.7, fontFace: F.head, fontSize: 30, bold: true, color, align: 'center', isTextBox: true, margin: 0 });
  s.addText(label, { x: x + 0.1, y: y + 0.8, w: w - 0.2, h: 0.4, fontFace: F.body, fontSize: 11, color: P.mute, align: 'center', isTextBox: true, margin: 0, valign: 'top' });
}
export function pill(s, d, x, y, w, text, color) {
  s.addShape(d.ShapeType.roundRect, { x, y, w, h: 0.28, fill: { color }, line: { color, width: 0 }, rectRadius: 0.14, objectName: 'pill' });
  s.addText(text, { x, y, w, h: 0.28, fontFace: F.body, fontSize: 10, bold: true, color: P.white, align: 'center', valign: 'middle', isTextBox: true, margin: 0 });
}
export function chartOpts(extra = {}) {
  return { chartColors: [P.indigo, P.ocean, P.coral, '6C67BC'], catAxisLabelColor: P.ink, valAxisLabelColor: P.ink, catAxisLabelFontFace: F.body, valAxisLabelFontFace: F.body, catAxisLabelFontSize: 12, valAxisLabelFontSize: 11, valGridLine: { color: 'DDE0EE', size: 0.5 }, catGridLine: { style: 'none' }, showLegend: false, dataLabelFontFace: F.body, dataLabelFontSize: 12, dataLabelColor: P.ink, ...extra };
}

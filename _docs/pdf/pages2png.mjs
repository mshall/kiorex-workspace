// QA helper: split a PDF into per-page PNGs using pdf-lib + macOS sips (no extra installs).
//   node pages2png.mjs file.pdf outDir [maxWidthPx=1000]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { PDFDocument } from 'pdf-lib';
const [, , file, outDir, w = '1000'] = process.argv;
fs.mkdirSync(outDir, { recursive: true });
const src = await PDFDocument.load(fs.readFileSync(file));
const base = path.basename(file, '.pdf');
for (let i = 0; i < src.getPageCount(); i++) {
  const d = await PDFDocument.create();
  const [p] = await d.copyPages(src, [i]); d.addPage(p);
  const one = path.join(outDir, `${base}-p${String(i + 1).padStart(2, '0')}.pdf`);
  fs.writeFileSync(one, await d.save());
  execFileSync('sips', ['-s', 'format', 'png', '-Z', w, one, '--out', one.replace(/\.pdf$/, '.png')], { stdio: 'ignore' });
  fs.rmSync(one);
}
console.log(`${src.getPageCount()} pages -> ${outDir}`);

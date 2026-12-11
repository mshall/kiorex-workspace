// Shared print theme for the Kiorex guides (PDF). Tokens from _brand/tokens.json: indigo #362FA2, ocean #0369A1, coral #E8735E (graphics only), Plus Jakarta Sans, IBM Plex Sans Arabic.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '../../..');
const F = (p) => 'file://' + path.join(ROOT, p);
export const fontFaces = `
@font-face{font-family:'Plus Jakarta Sans';font-weight:400;src:url('${F('_brand/fonts/plus-jakarta-sans-400.woff2')}')}
@font-face{font-family:'Plus Jakarta Sans';font-weight:500;src:url('${F('_brand/fonts/plus-jakarta-sans-500.woff2')}')}
@font-face{font-family:'Plus Jakarta Sans';font-weight:600;src:url('${F('_brand/fonts/plus-jakarta-sans-600.woff2')}')}
@font-face{font-family:'Plus Jakarta Sans';font-weight:700;src:url('${F('_brand/fonts/plus-jakarta-sans-700.woff2')}')}
@font-face{font-family:'IBM Plex Sans Arabic';font-weight:400;src:url('${F('_brand/fonts/ibm-plex-sans-arabic-400.woff2')}')}
@font-face{font-family:'IBM Plex Sans Arabic';font-weight:600;src:url('${F('_brand/fonts/ibm-plex-sans-arabic-600.woff2')}')}
@font-face{font-family:'JetBrains Mono';font-weight:400;src:url('${F('_docs/pdf/fonts/jetbrains-mono-latin-400-normal.woff2')}')}
@font-face{font-family:'JetBrains Mono';font-weight:600;src:url('${F('_docs/pdf/fonts/jetbrains-mono-latin-600-normal.woff2')}')}
`;
export const css = fontFaces + `
:root{--indigo:#362FA2;--ocean:#0369A1;--coral:#E8735E;--coral-text:#8F4944;--ground:#F4F6FC;--ink:#0F172A;--muted:#475569;--line:#D5D9EC;--i50:#EEF0FB;--o50:#E8F3F9;--c50:#FDF1EE;--g50:#E8F6EE;--green:#15803D;--amber:#B45309}
@page{size:A4;margin:25mm 16mm 21mm 16mm}
@page cover{margin:0}
*{box-sizing:border-box}
html{font-family:'Plus Jakarta Sans','IBM Plex Sans Arabic',sans-serif;font-size:9.1pt;line-height:1.5;color:var(--ink);-webkit-print-color-adjust:exact;print-color-adjust:exact}
body{margin:0}
[dir=rtl],.ar{font-family:'IBM Plex Sans Arabic','Plus Jakarta Sans',sans-serif;line-height:1.75;letter-spacing:0}
h1,h2,h3,.ct,.bf{font-family:'Plus Jakarta Sans','IBM Plex Sans Arabic',sans-serif}
/* chapter opener */
.opener{position:relative;margin:0 0 7mm;padding:0 0 5mm;border-bottom:1px solid var(--line)}
.opener .num{font:700 54pt/1 'Plus Jakarta Sans';color:transparent;-webkit-text-stroke:1.2px var(--indigo);opacity:.55;position:absolute;right:0;top:-3mm;letter-spacing:-.02em}
.opener .eyebrow{font:600 8pt 'Plus Jakarta Sans';letter-spacing:.3em;color:var(--ocean);margin:0 0 2.5mm}
.opener h1{font-size:25pt;line-height:1.12;color:var(--indigo);margin:0 0 3.5mm;font-weight:700;max-width:135mm;letter-spacing:-.01em}
.opener .bar{height:3px;width:44mm;background:linear-gradient(90deg,var(--indigo),var(--ocean));border-radius:2px;position:relative}
.opener .bar:after{content:"";position:absolute;left:calc(100% + 3mm);top:0;width:6mm;height:3px;background:var(--coral);border-radius:2px}
h2{font-size:13pt;line-height:1.25;font-weight:700;color:var(--indigo);margin:6.5mm 0 2.6mm;padding-bottom:1.4mm;border-bottom:1.5px solid var(--i50);break-after:avoid;display:flex;gap:2.6mm;align-items:baseline}
h2 .sn{flex:none;font:700 8.2pt 'Plus Jakarta Sans';background:var(--indigo);color:#fff;border-radius:1.6mm;padding:.7mm 2mm;letter-spacing:.04em}
h3{font-size:10.4pt;color:var(--ocean);margin:5mm 0 1.6mm;font-weight:700;break-after:avoid}
p{margin:0 0 2.7mm}
.lead{font-size:11pt;line-height:1.6;color:var(--ink);font-weight:500}
b,strong{font-weight:700}
a{color:var(--ocean);text-decoration:none}
code{font-family:'JetBrains Mono',monospace;font-size:7.7pt;background:var(--i50);color:#2E2784;padding:.25mm 1.1mm;border-radius:1mm;word-break:break-word}
pre{font-family:'JetBrains Mono',monospace;font-size:7.6pt;line-height:1.5;background:#0F172A;color:#E2E8F0;padding:3.2mm 3.6mm;border-radius:2.2mm;white-space:pre-wrap;word-break:break-word;border-left:3px solid var(--coral);margin:2mm 0 4mm;break-inside:avoid}
pre code{background:none;color:inherit;padding:0;font-size:inherit}
ul,ol{margin:0 0 3.2mm;padding-left:5mm} li{margin:0 0 1.3mm}
ul li::marker{color:var(--ocean)}
ul.check{list-style:none;padding-left:0}
ul.check li{position:relative;padding-left:7.5mm;break-inside:avoid}
ul.check li:before{content:"";position:absolute;left:0;top:.7mm;width:3.8mm;height:3.8mm;border:1.4px solid var(--indigo);border-radius:1mm;background:#fff}
ol.steps{list-style:none;counter-reset:s;padding:0;margin:0 0 4mm;position:relative}
ol.steps li{counter-increment:s;position:relative;padding:0 0 2.6mm 10mm;break-inside:avoid;margin:0}
ol.steps li:before{content:counter(s);position:absolute;left:0;top:-.3mm;width:6.4mm;height:6.4mm;border-radius:50%;background:var(--indigo);color:#fff;font:700 8.4pt 'Plus Jakarta Sans';text-align:center;line-height:6.4mm;z-index:1}
ol.steps li:after{content:"";position:absolute;left:3.1mm;top:6.4mm;bottom:.2mm;width:1.2px;background:var(--line)}
ol.steps li:last-child:after{display:none}
table{width:100%;border-collapse:separate;border-spacing:0;margin:2.4mm 0 4.6mm;font-size:8.5pt;border:1px solid var(--line);border-radius:2mm;overflow:hidden}
th{background:var(--indigo);color:#fff;text-align:left;padding:2mm 2.6mm;font-weight:600;font-size:8.2pt;letter-spacing:.02em}
thead th:nth-child(odd){background:#362FA2} thead{background:linear-gradient(90deg,#362FA2,#0369A1)} thead th{background:transparent}
td{padding:1.5mm 2.5mm;vertical-align:top;border-top:1px solid var(--line)}
tbody tr:first-child td{border-top:0}
tbody tr:nth-child(even) td{background:#F6F7FD}
tr{break-inside:avoid} thead{display:table-header-group}
td:first-child{font-weight:600}
td:first-child code{white-space:nowrap;word-break:normal}
.pill{display:inline-block;font:700 7.2pt 'Plus Jakarta Sans';padding:.3mm 2.2mm;border-radius:5mm;background:var(--i50);color:var(--indigo);letter-spacing:.03em;white-space:nowrap}
.pill.pass,.pill.green{background:#DCF3E4;color:#0F6A32}.pill.fixed{background:#E0EEFA;color:#0B5A8A}.pill.skip,.pill.amber{background:#FDEFD2;color:#8A4A06}.pill.open{background:#FBE0DC;color:#8F2B1F}.pill.design,.pill.ind{background:var(--i50);color:var(--indigo)}
.callout{position:relative;border:1px solid var(--line);border-left:4px solid var(--ocean);background:var(--o50);border-radius:0 2.2mm 2.2mm 0;padding:2.8mm 3.6mm 2.8mm 11mm;margin:3.2mm 0 4.6mm;break-inside:avoid}
.callout:before{content:"i";position:absolute;left:3mm;top:2.7mm;width:5mm;height:5mm;border-radius:50%;background:var(--ocean);color:#fff;font:700 8pt/5mm 'Plus Jakarta Sans';text-align:center}
.callout .ct{font:700 9.4pt 'Plus Jakarta Sans';color:#075985;margin-bottom:.8mm}
.callout p:last-child{margin:0}
.callout.warn{border-left-color:var(--coral);background:var(--c50)} .callout.warn:before{content:"!";background:#C2543F} .callout.warn .ct{color:var(--coral-text)}
.callout.ok{border-left-color:var(--green);background:var(--g50)} .callout.ok:before{content:"\\2713";background:var(--green)} .callout.ok .ct{color:#0F6A32}
.callout.rule{border-left-color:var(--indigo);background:var(--i50)} .callout.rule:before{content:"\\00A7";background:var(--indigo)} .callout.rule .ct{color:var(--indigo)}
.kpis{display:flex;gap:3mm;margin:4mm 0 4mm}
.kpi{flex:1;background:#fff;border:1px solid var(--line);border-radius:2.6mm;padding:3mm 3.2mm;border-top:3.5px solid var(--indigo);break-inside:avoid}
.kpi:nth-child(2){border-top-color:var(--ocean)} .kpi:nth-child(3){border-top-color:var(--coral)} .kpi:nth-child(4){border-top-color:var(--green)}
.kpi b{display:block;font:700 22pt 'Plus Jakarta Sans';color:var(--indigo);line-height:1.1;letter-spacing:-.02em}
.kpi span{font-size:7.9pt;color:var(--muted);display:block;margin-top:1.2mm;line-height:1.4}
.verdict{background:var(--i50);border:1px solid var(--line);border-radius:2.6mm;padding:3.4mm;margin:2mm 0 3mm;font-size:10.2pt}
figure{margin:3mm auto 5mm;width:86%;break-inside:avoid}
figure.narrow{width:54%}
.shot{position:relative;border:1px solid var(--line);border-radius:2mm;box-shadow:0 1px 6px rgba(54, 47, 162,.14);background:#fff;overflow:hidden}
.shot img{display:block;width:100%;height:100%;object-fit:cover;object-position:top}
.pair{display:flex;gap:4mm;margin:3mm 0 5mm}.pair figure{width:50%;margin:0}
figcaption{font-size:7.9pt;color:var(--muted);margin-top:1.6mm;line-height:1.45}
figcaption b{color:var(--indigo)}
.pin{position:absolute;width:5mm;height:5mm;margin:-2.5mm 0 0 -2.5mm;border-radius:50%;background:#C2543F;color:#fff;font:700 7.5pt 'Plus Jakarta Sans';text-align:center;line-height:5mm;border:1.4px solid #fff;box-shadow:0 0 0 1px #C2543F}
.mask{position:absolute;background:#fff}
blockquote{margin:3mm 0 4mm;padding:2.6mm 4mm;border-left:3px solid var(--ocean);background:var(--o50);border-radius:0 2mm 2mm 0}
blockquote p:last-child{margin:0}
hr{border:0;border-top:1px solid var(--line);margin:5mm 0}
/* cover */
.cover{page:cover;height:297mm;width:210mm;position:relative;color:#fff;overflow:hidden;background:linear-gradient(140deg,#2E2784 0%,#362FA2 38%,#1E5AA8 72%,#0369A1 100%)}
.cover .grid{position:absolute;inset:0;background-image:linear-gradient(rgba(255,255,255,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(255,255,255,.055) 1px,transparent 1px);background-size:14mm 14mm}
.cover .wm{position:absolute;right:-34mm;top:78mm;width:170mm;opacity:.1}
.cover .glow{position:absolute;right:-40mm;bottom:-50mm;width:150mm;height:150mm;border-radius:50%;background:radial-gradient(circle,rgba(232,115,94,.35),transparent 65%)}
.cover .logo{position:absolute;left:20mm;top:22mm;width:76mm}.cover .logo svg{width:100%;height:auto;display:block}
.cover .tagline{position:absolute;right:20mm;top:29mm;font:600 8pt 'Plus Jakarta Sans';letter-spacing:.28em;color:#C9CCF2}
.cover .eyebrow{position:absolute;left:20mm;top:98mm;font:700 9.5pt 'Plus Jakarta Sans';letter-spacing:.32em;color:#C9CCF2;display:flex;align-items:center;gap:4mm}
.cover .eyebrow:before{content:"";width:12mm;height:3px;border-radius:2px;background:var(--coral)}
.cover h1{position:absolute;left:20mm;top:108mm;width:152mm;color:#fff;font:700 38pt/1.08 'Plus Jakarta Sans';margin:0;letter-spacing:-.02em}
.cover .tag{position:absolute;left:20mm;top:178mm;width:140mm;font-size:12pt;line-height:1.55;color:#E7E8FA}
.cover .pulse{position:absolute;left:0;right:0;top:214mm}
.cover .meta{position:absolute;left:20mm;bottom:22mm;right:20mm;font-size:8.6pt;color:#D5D8F5;display:flex;justify-content:space-between;gap:6mm;border-top:1px solid rgba(255,255,255,.32);padding-top:4mm}
.cover .meta b{display:block;color:#fff;font:700 9.4pt 'Plus Jakarta Sans';margin-bottom:.6mm}
/* toc */
.toc{margin-top:5mm}
.toc .row{display:flex;align-items:baseline;gap:2.4mm;margin:2.7mm 0 0;break-inside:avoid}
.toc .row .n{font:700 10pt 'Plus Jakarta Sans';color:#fff;background:var(--indigo);border-radius:1.6mm;padding:.4mm 1.8mm;min-width:8mm;text-align:center}
.toc .row .t{font:700 11.3pt 'Plus Jakarta Sans';color:var(--indigo)}
.toc .row .d{flex:1;border-bottom:1.5px dotted #A9AEDB;transform:translateY(-1px)}
.toc .row .p{font:700 10.4pt 'Plus Jakarta Sans';color:var(--indigo)}
.toc .subs{margin:.8mm 0 0 11.5mm;font-size:7.8pt;color:var(--muted);columns:2;column-gap:8mm}
.toc .subs div{break-inside:avoid;margin:0 0 .3mm;line-height:1.4}
`;

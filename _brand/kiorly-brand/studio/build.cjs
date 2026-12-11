// Builds the Kiorly Brand Approval Studio: ONE self-contained HTML (no network, synthetic data only).
//   node _brand/kiorly-brand/studio/build.cjs  ->  studio/kiorly-brand-approval-studio.html
// Uses the generated SVGs and tokens.css verbatim, so it shows exactly what the products ship.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, ".."), brand = path.join(root, "..");
const REG = JSON.parse(fs.readFileSync(path.join(root, "registry.resolved.json"), "utf8"));
const css = fs.readFileSync(path.join(brand, "tokens.css"), "utf8");
const svg = {};
for (const id of Object.keys(REG.products)) { const p = id === "core" ? "kiorly" : "kiorly-" + id; svg[id] = {}; for (const s of ["logo", "logo-dark", "icon", "icon-dark"]) svg[id][s] = fs.readFileSync(path.join(root, "dist/svg", `${p}-${s}.svg`), "utf8").replace(/\s+width="\d+"\s+height="\d+"/, ""); }
const data = { products: REG.products, svg };
const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Kiorly Brand Approval Studio</title>
<style>${css}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--kx-bg);color:var(--kx-text)}
[dir=rtl] body{font-family:"Tajawal","IBM Plex Sans Arabic",system-ui,sans-serif}
.bar{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;gap:12px;align-items:center;padding:12px 20px;background:var(--kx-surface);border-bottom:1px solid var(--kx-border)}
.bar label{font-size:12px;color:var(--kx-text-muted);display:flex;flex-direction:column;gap:2px}.bar select,.bar button{font:inherit;padding:6px 10px;border-radius:8px;border:1px solid var(--kx-border-strong);background:var(--kx-surface);color:var(--kx-text)}
.bar button[aria-pressed=true]{background:var(--kx-primary);color:var(--kx-on-primary);border-color:transparent}
main{padding:24px;display:grid;gap:24px;max-width:1280px;margin:auto}
h2{font-size:14px;letter-spacing:.04em;text-transform:uppercase;color:var(--kx-text-muted);margin:0 0 10px}
.card{background:var(--kx-surface);border:1px solid var(--kx-border);border-radius:16px;padding:20px;box-shadow:var(--kx-shadow-1)}
.logos{display:flex;flex-wrap:wrap;gap:24px;align-items:center}.logos svg{height:64px;width:auto}.logos .ic svg{height:56px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px}.tile{border:1px solid var(--kx-border);border-radius:12px;padding:12px;display:grid;gap:8px;background:var(--kx-bg-subtle);cursor:pointer}
.tile svg{height:36px;width:auto}.tile[aria-current=true]{outline:2px solid var(--kiorly-product-accent);outline-offset:2px}.tile small{color:var(--kx-text-muted)}
.frame{border:1px solid var(--kx-border);border-radius:16px;overflow:hidden;background:var(--kx-bg);transition:max-width .2s}.frame.mobile{max-width:390px;margin:auto}
.nav{display:flex;align-items:center;gap:14px;padding:12px 16px;background:var(--kx-surface);border-bottom:1px solid var(--kx-border)}.nav svg{height:30px;width:auto}.nav .sp{flex:1}
.pill{display:inline-block;padding:2px 10px;border-radius:99px;background:var(--kiorly-product-accent-soft);color:var(--kiorly-product-accent-text);font-weight:600;font-size:13px}
.btn{display:inline-block;padding:10px 16px;border-radius:10px;background:var(--kiorly-primary-action);color:var(--kx-on-primary);font-weight:600;border:0}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;padding:16px}.kpi{border:1px solid var(--kx-border);border-radius:12px;padding:12px;background:var(--kx-surface)}.kpi b{font-size:22px;display:block}
.bars{display:flex;gap:6px;align-items:end;height:70px;padding:0 16px 16px}.bars i{flex:1;background:var(--kiorly-product-accent);border-radius:4px 4px 0 0;opacity:.9}.bars i:nth-child(odd){background:var(--kx-secondary)}
.sem{display:flex;gap:8px;flex-wrap:wrap;padding:0 16px 16px}.sem span{padding:3px 10px;border-radius:99px;font-size:12px;font-weight:600}
.s-ok{background:var(--kx-success-soft);color:var(--kx-success)}.s-w{background:var(--kx-warning-soft);color:var(--kx-warning)}.s-d{background:var(--kx-danger-soft);color:var(--kx-danger)}
.note{color:var(--kx-text-muted);font-size:13px}.hero{padding:28px 20px;display:grid;gap:12px}.hero h1{margin:0;font-size:28px}
</style></head><body data-kiorly-product="core"><div class="bar" id="bar"></div><main>
<section class="card"><h2 id="t-logos">Logo set for the selected product</h2><div class="logos" id="logos"></div><p class="note" id="n-logo"></p></section>
<section class="card"><h2 id="t-prod">All products</h2><div class="grid" id="grid"></div></section>
<section class="card"><h2 id="t-prev">Representative screens (synthetic data)</h2><div class="frame" id="frame"></div><p class="note">Illustrative surfaces built from the shipped tokens and logos; real application screenshots are listed in the evidence pack.</p></section>
</main><script>
const D=${JSON.stringify(data)};const S={p:"core",t:"light",l:"en",v:"desktop"};
const T={en:{logos:"Logo set for the selected product",prod:"All products",prev:"Representative screens (synthetic data)",product:"Product",theme:"Theme",lang:"Language",view:"Preview",light:"Light",dark:"Dark",system:"System",desktop:"Desktop",mobile:"Mobile",home:"Home",today:"Today",appts:"Appointments",rev:"Revenue",alerts:"Alerts",book:"Book now",hero:"Care you can trust",ok:"Paid",wait:"Pending",crit:"Critical result",logoNote:"Only the accent bars and the 'ly' change per product; Indigo, 'kior', Coral are fixed.",pick:"Select a product to preview"},
ar:{logos:"مجموعة الشعار للمنتج المحدد",prod:"كل المنتجات",prev:"شاشات تمثيلية (بيانات تجريبية)",product:"المنتج",theme:"المظهر",lang:"اللغة",view:"المعاينة",light:"فاتح",dark:"داكن",system:"النظام",desktop:"حاسوب",mobile:"جوال",home:"الرئيسية",today:"اليوم",appts:"المواعيد",rev:"الإيرادات",alerts:"تنبيهات",book:"احجز الآن",hero:"رعاية تثق بها",ok:"مدفوع",wait:"قيد الانتظار",crit:"نتيجة حرجة",logoNote:"فقط أعمدة اللون المميز وحرفا 'ly' يتغيران حسب المنتج، والباقي ثابت.",pick:"اختر منتجاً للمعاينة"}};
const $=(i)=>document.getElementById(i);
function theme(){const t=S.t==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):S.t;document.documentElement.setAttribute("data-theme",t);document.documentElement.classList.toggle("dark",t==="dark");document.documentElement.lang=S.l;document.documentElement.dir=S.l==="ar"?"rtl":"ltr";return t}
function name(id){const p=D.products[id];return S.l==="ar"?p.nameAr:p.name}
function render(){const t=theme(),L=T[S.l];document.body.setAttribute("data-kiorly-product",S.p);
$("bar").innerHTML='<label>'+L.product+'<select id="sp">'+Object.keys(D.products).map(k=>'<option value="'+k+'"'+(k===S.p?" selected":"")+'>'+name(k)+'</option>').join("")+'</select></label>'+
['light','dark','system'].map(k=>'<button data-t="'+k+'" aria-pressed="'+(S.t===k)+'">'+L[k]+'</button>').join("")+
['en','ar'].map(k=>'<button data-l="'+k+'" aria-pressed="'+(S.l===k)+'">'+(k==="en"?"English":"العربية")+'</button>').join("")+
['desktop','mobile'].map(k=>'<button data-v="'+k+'" aria-pressed="'+(S.v===k)+'">'+L[k]+'</button>').join("");
$("t-logos").textContent=L.logos;$("t-prod").textContent=L.prod;$("t-prev").textContent=L.prev;$("n-logo").textContent=L.logoNote;
const s=D.svg[S.p];$("logos").innerHTML='<div>'+s["logo"]+'</div><div style="background:#101322;padding:12px 16px;border-radius:12px">'+s["logo-dark"]+'</div><div class="ic">'+s["icon"]+'</div><div class="ic" style="background:#101322;padding:8px;border-radius:12px">'+s["icon-dark"]+'</div>';
$("grid").innerHTML=Object.keys(D.products).map(k=>'<div class="tile" data-p="'+k+'" '+(k===S.p?'aria-current="true"':'')+'>'+D.svg[k][t==="dark"?"logo-dark":"logo"]+'<small>'+name(k)+'</small></div>').join("");
const lab=D.products[S.p].label;const logo=D.svg[S.p][t==="dark"?"logo-dark":"logo"];
$("frame").className="frame "+S.v;$("frame").innerHTML='<div class="nav">'+logo+(lab?'<span class="pill">'+(S.l==="ar"?D.products[S.p].nameAr.replace(/^كيورلي\\s*/,""):lab)+'</span>':'')+'<span class="sp"></span><span>'+L.home+'</span></div>'+
'<div class="hero"><h1>'+L.hero+'</h1><div><span class="btn">'+L.book+'</span></div></div>'+
'<div class="kpis"><div class="kpi"><small>'+L.today+'</small><b>128</b></div><div class="kpi"><small>'+L.appts+'</small><b>42</b></div><div class="kpi"><small>'+L.rev+'</small><b>18,450</b></div></div>'+
'<div class="bars">'+[40,62,35,80,55,70,48,90,66,52].map(h=>'<i style="height:'+h+'%"></i>').join("")+'</div>'+
'<div class="sem"><span class="s-ok">'+L.ok+'</span><span class="s-w">'+L.wait+'</span><span class="s-d">'+L.crit+'</span></div>';
$("sp").onchange=e=>{S.p=e.target.value;render()};document.querySelectorAll("[data-t]").forEach(b=>b.onclick=()=>{S.t=b.dataset.t;render()});document.querySelectorAll("[data-l]").forEach(b=>b.onclick=()=>{S.l=b.dataset.l;render()});document.querySelectorAll("[data-v]").forEach(b=>b.onclick=()=>{S.v=b.dataset.v;render()});document.querySelectorAll(".tile").forEach(b=>b.onclick=()=>{S.p=b.dataset.p;render()})}
render();</script></body></html>`;
fs.writeFileSync(path.join(__dirname, "kiorly-brand-approval-studio.html"), html);
console.log("studio built", (html.length / 1024).toFixed(0) + " KB");

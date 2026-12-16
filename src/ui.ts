import { escHtml, type Lang } from './utils';

export const translate = (lang: Lang) => (tr: string, en: string) => lang === 'tr' ? tr : en;
export const scriptJson = (data: unknown) => JSON.stringify(data).replace(/</g, '\\u003c');

const styles = `
:root{--ink:#172d33;--muted:#52676c;--paper:#f5f6f1;--line:#d4deda;--green:#086251;--pale:#e4f3eb;--lime:#dbf879;--warn:#a23e21;--mono:ui-monospace,Consolas,monospace}
*{box-sizing:border-box;min-width:0}
body{margin:0;background:var(--paper);color:var(--ink);font:1rem/1.55 system-ui,sans-serif;overflow-wrap:anywhere}
::selection{background:#d3f38e;color:#142e25}
a{color:var(--green);text-underline-offset:.25em}
a:hover{text-decoration-thickness:2px}
:focus-visible{outline:3px solid #135ad8;outline-offset:4px}
[hidden]{display:none!important}
.skip{position:absolute;left:-200vw;z-index:5;background:white;padding:1rem}
.skip:focus{left:1rem;top:.5rem}
.wrap{max-width:74rem;margin:auto;padding-inline:clamp(1rem,4vw,3rem)}
header,footer{border-block-end:1px solid var(--line)}
header .wrap,footer .wrap,.row,.split,nav,.brand{display:flex;align-items:center;gap:.7rem;flex-wrap:wrap}
header .wrap,footer .wrap,.split{justify-content:space-between}
header .wrap,footer .wrap{padding-block:1rem}
nav{gap:.25rem}
.brand,.brand:hover,nav a,.btn,.btn:hover{text-decoration:none}
.brand{font-size:1.1rem;letter-spacing:-.045em;font-weight:800;color:var(--ink);margin-right:auto}
nav a{font-size:.9rem;color:var(--muted);font-weight:600;display:inline-flex;align-items:center;min-height:44px;padding:.4rem .7rem;border-radius:.65rem}
nav a:hover,nav a[aria-current]{color:var(--green);background:#dfebe3}
.lang{font:600 .85rem var(--mono);display:grid;place-items:center;min-height:44px;min-width:44px;border:1px solid var(--line);border-radius:50%}
main.wrap{min-height:70vh;padding-block:clamp(1.75rem,5vw,4.8rem)}
footer{border-top:1px solid var(--line);color:var(--muted);font-size:.9rem}
h1,h2,h3,p,dl,dd,ol,ul,fieldset{margin:0}
h1,h2,h3{line-height:1.12;letter-spacing:-.045em;text-wrap:balance}
h1{font-size:clamp(2.1rem,5vw,3.8rem)}
h2{font-size:clamp(1.3rem,3vw,1.85rem)}
h3{font-size:1.12rem;letter-spacing:-.02em}
p{color:var(--muted);max-width:68ch}
.eyebrow,.tag{font:700 .79rem/1.45 var(--mono);letter-spacing:.08em;color:var(--green)}
.eyebrow{text-transform:uppercase}
.tag{display:inline-block;padding:.35rem .6rem;border-radius:.4rem;background:var(--pale);letter-spacing:0}
.lead{font-size:clamp(1.05rem,2vw,1.2rem);max-width:58ch}
.small,small{color:var(--muted);font-size:.9rem}
.stack,.grid,.pair,.trio{display:grid;gap:1rem;align-content:start}
.stack{gap:clamp(1.25rem,3vw,2rem)}
.pair{grid-template-columns:repeat(2,minmax(0,1fr))}
.trio{grid-template-columns:repeat(3,minmax(0,1fr))}
.card{background:#fff;border:1px solid var(--line);border-radius:1.15rem;padding:clamp(1rem,3vw,1.8rem)}
.note{padding:1rem;border-radius:.7rem;background:var(--pale);color:#194c42}
.error,.bad{color:var(--warn)}
.good{color:var(--green)}
code,.mono{font-family:var(--mono);font-variant-numeric:tabular-nums}
dt{color:var(--muted)}
dd{font-weight:650;text-align:right}
dl>div,.item{display:flex;gap:.65rem;align-items:center;justify-content:space-between;flex-wrap:wrap;border-bottom:1px solid var(--line);padding:.78rem 0}
dl>div:last-child,.item:last-child{border:0}
ol,ul{padding-inline-start:1.4rem}
li+li{margin-top:.55rem}
button,.btn,input,select,textarea{font:inherit;color:inherit;border-radius:.72rem;min-height:46px;border:1px solid #95aaa6;background:#fff;max-width:100%;padding:.62rem .85rem}
input,select,textarea{width:100%;line-height:1.45}
input[type=radio],input[type=checkbox]{min-height:1.12rem;width:1.12rem;accent-color:var(--green);flex:none}
button,.btn{cursor:pointer;font-weight:650;text-align:center;padding-inline:1.1rem;display:inline-flex;justify-content:center;align-items:center;gap:.5rem}
button:hover,.btn:hover{background:#eef6ef;color:var(--green);border-color:var(--green)}
.primary{background:var(--green);color:white;border-color:var(--green)}
.primary:hover{background:#10473d;color:white}
button:disabled{cursor:default;opacity:.55}
label,legend,summary{font-weight:600}
label{display:grid;gap:.4rem}
fieldset{border:0;padding:0}
legend{padding:0;margin-bottom:.65rem}
summary{cursor:pointer;padding-block:.5rem}
.grow{flex:1 1 14rem}
@media(max-width:54rem){
  nav{order:3;width:100%;justify-content:space-between}
  nav a{padding:.3rem .4rem;font-size:.84rem}
  header .wrap{padding-block:.65rem;gap:.35rem}
  .trio{grid-template-columns:1fr}
}
@media(max-width:42rem){
  .pair{grid-template-columns:1fr}
  nav{justify-content:flex-start}
  .card{border-radius:.95rem}
}
@media(prefers-reduced-motion:reduce){*{scroll-behavior:auto!important;transition:none!important}}
`;

export function page(lang: Lang, route: string, title: string, body: string, script = '', css = '', params = new URLSearchParams()) {
  const t = translate(lang);
  const other = lang === 'tr' ? 'en' : 'tr';
  const alternate = new URLSearchParams(params);
  alternate.set('lang', other);
  const routes = [
    ['/setup', t('Kurulum', 'Setup')],
    ['/whoami', t('Bağlantı', 'Connection')],
    ['/blocklist', t('Liste', 'List')],
    ['/transparency', t('Şeffaflık', 'Transparency')],
    ['/admin/dashboard', t('Panel', 'Admin')],
  ];
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer"><meta name="theme-color" content="#f5f6f1">
<title>${escHtml(title)} · UnfilteredHub</title>
<style>${styles}${css}</style>
</head>
<body>
<a class="skip" href="#main">${t('İçeriğe geç','Skip to content')}</a>
<header><div class="wrap">
<a class="brand" href="/?lang=${lang}">
<svg width="35" height="35" viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="11" fill="#086251"/><path d="M9 10v9a9 9 0 0 0 18 0v-9" stroke="#dbf879" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="18" cy="15" r="3.5" fill="white"/></svg>
UnfilteredHub</a>
<nav aria-label="${t('Ana menü','Main menu')}">${routes.map(([path, name]) =>
    `<a href="${path}?lang=${lang}"${route === path ? ' aria-current="page"' : ''}>${name}</a>`).join('')}</nav>
<a class="lang" href="${route}?${escHtml(alternate.toString())}" lang="${other}" hreflang="${other}" aria-label="${other === 'tr' ? 'Türkçe' : 'English'}">${other.toUpperCase()}</a>
</div></header>
<main class="wrap stack" id="main">${body}</main>
<footer><div class="wrap"><span>UnfilteredHub · DNS over HTTPS</span>
<a href="https://github.com/hamzaciftci/unfiltered-hub" rel="noreferrer">${t('GitHub’da kaynak kod','Source on GitHub')} ↗</a></div></footer>
${script ? `<script>${script}</script>` : ''}
</body></html>`;
}

export function copyScript(lang: Lang) {
  const t = translate(lang);
  return `
document.querySelectorAll('[data-copy]').forEach(button => {
  button.addEventListener('click', async () => {
    const el = document.getElementById(button.dataset.copy);
    const result = document.getElementById(button.dataset.copy + 'Status');
    try {
      await navigator.clipboard.writeText(el.textContent);
      result.textContent = '${t('Kopyalandı', 'Copied')}';
    } catch {
      window.getSelection()?.selectAllChildren(el);
      result.textContent = '${t('Metni elle kopyalayın.', 'Copy the text manually.')}';
    }
  });
});`;
}

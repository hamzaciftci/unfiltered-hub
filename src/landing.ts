import { CORE_BLOCKLIST_SIZE } from './blocklist';
import { impactWidget } from './impactWidget';
import { copyScript, page, translate } from './ui';
import { dohUrl, normalizeHost } from './uiHost';
import type { Lang } from './utils';

const css = `
.hero{display:grid;grid-template-columns:1.18fr 1fr;align-items:center;gap:clamp(1rem,4vw,4rem)}
.hero h1{font-size:clamp(2.65rem,5.7vw,4.85rem);letter-spacing:-.065em;line-height:1.01}
.hero h1 span{color:var(--green)}
.hero .lead{max-width:38ch}
.route{background:radial-gradient(circle at 50% 40%,#1c6152,#103b36 75%);color:white;border-radius:1.55rem;padding:1.35rem;align-self:stretch;display:grid;align-content:space-between}
.route svg{width:100%;display:block;max-height:18rem}
.route small{color:#c2ded2}
.route .eyebrow{color:var(--lime)}
.route .address{border-top:1px solid #ffffff44;padding-top:1rem;display:grid;gap:.6rem}
.route code{font-size:.91rem}
.route button{background:none;color:var(--lime);border-color:#ffffff66;font-size:.875rem;padding:.4rem .85rem}
.route button:hover{background:#17483f}
.route button:focus-visible{outline-color:var(--lime)}
.links{border-top:1px solid var(--line);padding-top:1.6rem;margin-top:1rem;gap:1.6rem}
.links article{display:grid;gap:.7rem;align-content:start}
.links a{color:var(--ink)}
@media(max-width:48rem){.hero{grid-template-columns:1fr;gap:1.8rem}.route svg{max-height:13rem}}
`;

// Each connection runs through the Worker. The diagram is illustrative, never a live status indicator.
const network = `<svg viewBox="0 0 460 250" aria-hidden="true" fill="none">
<defs><pattern id="dots" width="16" height="16" patternUnits="userSpaceOnUse"><circle cx="8" cy="8" r="1" fill="#b1d6c9" opacity=".28"/></pattern></defs>
<rect width="460" height="250" fill="url(#dots)"/>
<g stroke="#8de2b6" stroke-width="1.8">
<path d="M53 125H407M230 125C320 125 305 53 388 53M230 125C320 125 305 197 388 197"/>
<g stroke-dasharray="3 5" opacity=".85"><circle cx="230" cy="125" r="86"/><circle cx="230" cy="125" r="66"/></g></g>
<g stroke="#d7f2dc" stroke-width="2.6" fill="#173f3a">
<rect x="23" y="96" width="39" height="58" rx="8"/><path d="M38 146h9" stroke-linecap="round"/>
<rect x="375" y="40" width="52" height="26" rx="7"/><rect x="375" y="112" width="52" height="26" rx="7"/><rect x="375" y="184" width="52" height="26" rx="7"/></g>
<g fill="#d7f678"><circle cx="387" cy="53" r="4"/><circle cx="387" cy="125" r="4"/><circle cx="387" cy="197" r="4"/>
<rect x="110" y="120" width="10" height="10" rx="2"/><rect x="322" y="120" width="10" height="10" rx="2"/>
<circle cx="230" cy="125" r="48"/></g>
<path d="M208 109v20a22 22 0 0 0 44 0v-20" stroke="#103b36" stroke-width="9" stroke-linecap="round"/>
<circle cx="230" cy="119" r="8" fill="#103b36"/></svg>`;

export function generateLandingPage(lang: Lang, publicStats = false, requestHost = '') {
  const t = translate(lang);
  const host = normalizeHost(requestHost);
  const widget = publicStats ? impactWidget(lang) : null;
  const title = t('Kişisel DNS sunucusu','Personal DNS server');
  const links = [
    ['blocklist', t('Neler engelleniyor?', 'What gets blocked?'), t(
      `Yerleşik listedeki ${CORE_BLOCKLIST_SIZE} alan adını arayın veya listeyi indirin. Kişisel kurallar burada görünmez.`,
      `Search or download ${CORE_BLOCKLIST_SIZE} built-in domains. Personal rules stay private.`)],
    ['transparency', t('Sorgular nereye gidiyor?', 'Where do queries go?'), t(
      'DNS sağlayıcılarını, önbellek politikasını ve gizlilik sınırlarını inceleyin.',
      'Review upstream providers, caching policies and privacy limits.')],
    ['admin/dashboard', t('Kuralları yönet', 'Manage rules'), t(
      'Yönetici anahtarınızla engel nedenini bulun ve izin vermeden önce etkisini görün.',
      'Use your admin key to check a rule and preview the impact of allowing a domain.')],
  ];
  return page(lang, '/', title, `
<section class="hero">
<div class="stack">
<span class="eyebrow">${title}</span>
<h1>${t('DNS ayarları<br><span>sizin elinizde.</span>', 'Your DNS,<br><span>your rules.</span>')}</h1>
<p class="lead">${t('Cihazınızın DNS sorgularını HTTPS ile şifreleyin. Reklam ve izleyici alanlarını kendi sunucunuzda filtreleyin.', 'Encrypt DNS queries over HTTPS. Filter ad and tracker domains on a server you control.')}</p>
<div class="row">
<a class="btn primary" href="/setup?lang=${lang}">${t('Cihazı kur','Set up a device')} →</a>
<a class="btn" href="/whoami?lang=${lang}">${t('Bağlantıyı test et','Test connection')}</a>
</div></div>
<div class="route"><span class="eyebrow">DNS over HTTPS</span>${network}
<div class="address">
<small>${t('Cihaz → Worker → DNS sağlayıcısı','Device → Worker → DNS provider')}</small>
${host ? `<code id="workerUrl">${dohUrl(host)}</code><div class="row"><button data-copy="workerUrl">${t('Adresi kopyala','Copy address')}</button><span id="workerUrlStatus" role="status"></span></div>` :
`<small>${t('Yerel önizleme · Kurulumda HTTPS sunucunuzu girin.', 'Local preview · Enter your HTTPS server during setup.')}</small>`}
</div></div></section>
<section class="trio links">${links.map(([route, text, desc])=>`<article><h3><a href="/${route}?lang=${lang}">${text} ↗</a></h3><p>${desc}</p></article>`).join('')}</section>
${widget?.html ?? ''}
<p class="small">${t('DoH yalnızca DNS trafiğini şifreler. IP adresinizi gizlemez. Cloudflare ve seçilen DNS sağlayıcısı sorguları görebilir.', 'DoH encrypts DNS traffic only. Your IP address remains visible. Cloudflare and the selected DNS provider can see queries.')}</p>`,
    copyScript(lang) + (widget?.js ?? ''), css);
}

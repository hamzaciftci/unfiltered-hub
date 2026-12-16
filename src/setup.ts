import qrcode from 'qrcode-generator';
import { escHtml, type Lang } from './utils';
import { copyScript, page, translate } from './ui';
import { dohUrl, generateDnsStamp, normalizeHost } from './uiHost';
import { diagnostics } from './whoami';

const deviceNames = {
  ios: 'iPhone · iPad · Mac', android: 'Android', windows: 'Windows 11',
  chrome: 'Chrome · Edge', firefox: 'Firefox',
};
type Device = keyof typeof deviceNames;

function instructions(lang: Lang, host: string, device: Device) {
  const t = translate(lang);
  const entries = {
    ios: [
      t('Doğru sunucuyu gördüğünüzü kontrol edin. Bu imzasız profil DNS ayarını tüm ağlar için değiştirir.', 'Check the destination first. This unsigned profile changes DNS for all networks.'),
      t('Profili indirin. iOS’te Ayarlar → İndirilen Profil, Mac’te Sistem Ayarları → Aygıt Yönetimi bölümünde gözden geçirip yükleyin.', 'Download the profile. Review and install it in Settings → Profile Downloaded on iOS or System Settings → Device Management on Mac.'),
      t('Aygıt Yönetimi bölümünde UnfilteredHub DoH profilini kaldırın.', 'Remove the UnfilteredHub DoH profile in Device Management.'),
    ],
    android: [
      t('DoH destekleyen bir uygulama açın. Örneğin Intra’da özel DNS sunucusu seçeneğine HTTPS adresini yapıştırıp etkinleştirin.', 'Open a DoH app. For example, paste the HTTPS address into the custom DNS server option in Intra and enable it.'),
      t('Android’in Özel DNS alanı bir DoT sunucusu bekler. Bu Worker yalnızca HTTPS sunar. JSON dosyası sistem profili olarak yüklenemez.', 'The Android Private DNS field expects a DoT host. This Worker serves HTTPS only. The JSON file is not a system profile.'),
      t('Uygulamayı durdurun ve önceki DNS yapılandırmasına dönün.', 'Stop the app and restore your previous DNS configuration.'),
    ],
    chrome: [
      t('Chrome veya Edge ayarlarında “Güvenli DNS” araması yapın.', 'Search for “Secure DNS” in Chrome or Edge settings.'),
      t('Özel sağlayıcı seçip HTTPS adresini yapıştırın. Bu seçim yalnızca tarayıcı için geçerlidir.', 'Select a custom provider and paste the HTTPS address. Only this browser is affected.'),
      t('Güvenli DNS için önceki sağlayıcınızı yeniden seçin.', 'Select your previous Secure DNS provider again.'),
    ],
    firefox: [
      t('Ayarlar → Gizlilik ve Güvenlik → HTTPS üzerinden DNS bölümünü açın.', 'Open Settings → Privacy & Security → DNS over HTTPS.'),
      t('Özel sağlayıcı seçip HTTPS adresini yapıştırın. Bu ayar Firefox için geçerlidir.', 'Select a custom provider and paste the HTTPS address. This setting applies to Firefox.'),
      t('Önceki koruma düzeyini ve DNS sağlayıcınızı seçin.', 'Restore your previous protection level and DNS provider.'),
    ],
    windows: [
      t('Chrome, Edge veya Firefox’ta Güvenli DNS ayarından özel sağlayıcıyı seçin.', 'Select a custom provider in Secure DNS settings in Chrome, Edge or Firefox.'),
      t('HTTPS adresini yapıştırın. Windows’un sistem DNS ayarı ayrıca bir sunucu IP adresi gerektirir. Bu kurulum yalnız tarayıcıyı kapsar.', 'Paste the HTTPS address. Windows system DNS also requires a server IP. These steps cover the browser only.'),
      t('Tarayıcıda önceki DNS sağlayıcısını seçin.', 'Restore the previous browser DNS provider.'),
    ],
  };
  const [first, second, undo] = entries[device];
  const action = device === 'ios'
    ? `<a class="btn primary" href="/apple-profile?domain=${host}">${t('Apple profilini indir','Download Apple profile')} ↓</a>`
    : device === 'android'
      ? `<a class="btn" href="/android-config?domain=${host}">${t('JSON indir','Download JSON')} ↓</a>
<details><summary>DNS Stamp</summary><code id="stamp">${generateDnsStamp(host)}</code>
<div class="row"><button data-copy="stamp">${t('Damgayı kopyala','Copy stamp')}</button><span role="status" id="stampStatus"></span></div></details>`
      : '';
  return `<article class="card grid"><h2>${deviceNames[device]}</h2>
<ol><li>${first}</li><li>${second}</li></ol><div>${action}</div>
<details><summary>${t('Önceki ayara dönüş','Restore previous settings')}</summary><p>${undo}</p></details></article>`;
}

export function generateSetupPage(lang: Lang, requestHost: string, params = new URLSearchParams()) {
  const t = translate(lang);
  const title = t('Cihaz kurulumu','Device setup');
  const selected = params.get('device');
  const host = normalizeHost(params.get('domain'));
  const device = selected && Object.hasOwn(deviceNames, selected) ? selected as Device : null;
  if (!host || !device) {
    return page(lang, '/setup', title, `
<div class="grid"><span class="eyebrow">01 / 02 · DNS over HTTPS</span><h1>${title}</h1>
<p class="lead">${t('Cihazınızı seçin. Yüklemeden önce adresi ve uygulanacak ayarları görebilirsiniz.', 'Choose your device. Review the address and settings before installing.')}</p></div>
<form class="card stack" method="get" action="/setup">
<input type="hidden" name="lang" value="${lang}">
<fieldset><legend>${t('Cihaz veya tarayıcı','Device or browser')}</legend>
<div class="options">${Object.entries(deviceNames).map(([key, label]) => `<label class="device"><input type="radio" name="device" value="${key}" required${key === device ? ' checked' : ''}>${label}</label>`).join('')}</div></fieldset>
<div class="grid"><label>${t('Worker alan adı','Worker hostname')}
<input id="domainInput" name="domain" required autocapitalize="none" spellcheck="false" autocomplete="off" aria-describedby="hint" value="${host || normalizeHost(requestHost) || ''}" placeholder="dns.example.com"></label>
<p id="hint" class="small">${t('Yalnızca güvendiğiniz bir sunucunun alan adını girin. Alan adınız için HTTPS etkin olmalı.', 'Only use a server you trust. Enter a domain with HTTPS enabled.')}</p></div>
<div><button class="primary">${t('Ayarları önizle','Preview settings')} →</button></div></form>`, '', `
.options{display:grid;gap:.7rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,10.8rem),1fr))}
.device{display:flex;align-items:center;gap:.5rem;border:1px solid var(--line);padding:1rem .6rem;border-radius:.8rem;cursor:pointer}
.device:has(:checked){background:var(--pale);border-color:var(--green)}
.device:hover{border-color:var(--green)}`, host ? new URLSearchParams({domain:host}) : undefined);
  }

  const url = dohUrl(host);
  const qr = qrcode(0, 'M');
  qr.addData(url, 'Byte');
  qr.make();
  const test = diagnostics(lang, 'https://' + host);
  return page(lang, '/setup', title, `
<div class="grid">
<div class="split"><span class="eyebrow">02 / 02 · ${deviceNames[device]}</span>
<a href="/setup?domain=${host}&amp;lang=${lang}">${t('Cihazı veya adresi değiştir','Change device or address')}</a></div>
<h1>${t('Ayarları kontrol edin','Review your settings')}</h1>
<p class="lead">${t('Devam etmeden önce mevcut DNS ayarınızı not edin. Bu sunucunun işletmecisi DNS sorgularınızı görebilir.', 'Note your previous DNS settings first. The operator of this server can see your DNS queries.')}</p></div>
<div class="pair">
<article class="card grid"><h2>${t('DoH adresi','DoH address')}</h2>
<code id="dohUrlDisplay">${url}</code>
<div class="row"><button data-copy="dohUrlDisplay">${t('Adresi kopyala','Copy address')}</button><span role="status" id="dohUrlDisplayStatus"></span></div>
<div role="img" class="qr" aria-label="QR · ${url}">${qr.createSvgTag({ cellSize:4, margin:16, scalable:true })}</div>
<p class="small">${t('QR kodu yalnızca yukarıdaki adresi içerir.', 'This QR code contains only the address shown above.')}</p></article>
${instructions(lang,host,device)}</div>${test.html}`,
    copyScript(lang) + test.js,
    '.qr{width:min(100%,13rem)}.qr svg{display:block;width:100%;height:auto;shape-rendering:crispEdges}',
    new URLSearchParams({ domain: host, device }));
}

import type { DnsUpstream } from './resolver';
import { detectLang, escHtml, type Lang } from './utils';
import { page, scriptJson, translate } from './ui';

export function diagnostics(lang: Lang, origin = '', jsonSupported: boolean | null = null) {
  const t = translate(lang);
  const idle = t('Test edilmedi','Not tested');
  const html = `<section class="card grid" aria-labelledby="checkHeading">
<h2 id="checkHeading">${t('Bağlantı testi','Connection check')}</h2>
<p>${t('Test, JSON destekleyen sunucuya example.com için bir A sorgusu gönderir. Cihazın ikili DoH bağlantısını veya diğer uygulamaların DNS ayarlarını doğrulamaz.',
    'This test sends one A query for example.com to a JSON-capable server. It cannot verify binary DoH or DNS settings in other apps.')}</p>
<div class="row"><button type="button" class="primary" id="testBtn">${t('Bağlantıyı test et','Test connection')}</button>
<code>${escHtml(origin)}/dns-query</code></div>
<dl id="testResult" aria-live="polite" aria-busy="false">
<div><dt>${t('Worker erişimi', 'Worker reachability')}</dt><dd id="workerStatus">${idle}</dd></div>
<div><dt>${t('Örnek DNS yanıtı', 'Sample DNS response')}</dt><dd id="dnsStatus">${idle}</dd></div>
<div><dt>${t('Cihazın DNS yolu', 'Device DNS path')}</dt><dd id="pathStatus">${t('Doğrulanamadı','Unverified')}</dd></div>
</dl>
</section>`;
  const js = String.raw`
(() => {
  const el = id => document.getElementById(id);
  const status = (id, label, state = '') => {
    el(id).textContent = label;
    el(id).className = state;
  };
  const origin = ${scriptJson(origin)};
  const endpoint = origin + '/dns-query?name=example.com&type=A';
  const supportsJson = ${scriptJson(jsonSupported)};
  el('testBtn').addEventListener('click', async () => {
    el('testBtn').disabled = true;
    el('testResult').setAttribute('aria-busy','true');
    status('workerStatus','${t('Deneniyor…','Testing…')}');
    status('dnsStatus','…');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const options = {cache:'no-store', credentials:'omit', redirect:'error', signal:controller.signal};
      let canTest = supportsJson;
      if (canTest === null && origin) {
        const info = await fetch(origin + '/transparency?format=json',options)
          .then(res => res.ok ? res.json() : null).catch(() => null);
        if (Array.isArray(info?.resolvers) && info.resolvers.every(r => r.json === null)) canTest = false;
      }
      if (canTest === false) {
        status('workerStatus','${t('Sayfaya erişildi','Page reached')}','good');
        status('dnsStatus','${t('JSON sağlayıcısı yok. İkili DoH doğrulanamadı.', 'No JSON provider. Binary DoH is unverified.')}');
        return;
      }
      const started = performance.now();
      const response = await fetch(endpoint, {...options,headers:{Accept:'application/dns-json'}});
      status('workerStatus','${t('Erişildi','Reached')} · HTTP ' + response.status, response.ok ? 'good' : 'bad');
      const json = await response.json().catch(() => null);
      const matching = x => x?.type === 1 && /^example\.com\.?$/i.test(x.name);
      const ipv4 = ip => typeof ip === 'string' && ip.split('.').length === 4 &&
        ip.split('.').every(part => /^\d{1,3}$/.test(part) && Number(part) <= 255);
      const valid = response.ok && json?.Status === 0 && !json.TC && matching(json.Question?.[0]) &&
        Array.isArray(json.Answer) && json.Answer.some(a => matching(a) && ipv4(a.data));
      if (valid) {
        status('dnsStatus','${t('Geçerli A kaydı', 'Valid A record')} · ' + Math.round(performance.now()-started) + ' ms','good');
      } else {
        const reason = json?.Status === 2 ? 'SERVFAIL' : json?.Status === 3 ? 'NXDOMAIN' :
          Number.isInteger(json?.Status) ? 'RCODE ' + json.Status : '${t('Geçersiz yanıt', 'Invalid response')}';
        status('dnsStatus','${t('Başarısız', 'Failed')} · ' + reason,'bad');
      }
    } catch {
      status('workerStatus','${t('Erişim doğrulanamadı', 'Reachability unknown')}','bad');
      status('dnsStatus','${t('Yanıt alınamadı', 'No response')}','bad');
    } finally {
      clearTimeout(timeout);
      el('testResult').setAttribute('aria-busy','false');
      el('testBtn').disabled = false;
    }
  });
})();`;
  return { html, js };
}

export async function handleWhoAmI(request: Request, upstreams: DnsUpstream[]): Promise<Response> {
  const url = new URL(request.url);
  const accept = request.headers.get('Accept') ?? '';
  const headers = { 'Cache-Control': 'no-store', Vary: 'Accept, Accept-Language' };
  if (url.searchParams.get('format') === 'json' ||
      (accept.includes('application/json') && !accept.includes('text/html'))) {
    return Response.json({
      worker_reachable: true, dns_response: null, using_unfilteredhub: null, device_dns: 'unverified',
      resolver: null, configured_resolvers: upstreams.map(u => u.name),
    }, { headers });
  }
  const lang = detectLang(url, request);
  const t = translate(lang);
  const test = diagnostics(lang, url.origin, upstreams.some(u=>!!u.jsonUrl));
  const title = t('Bağlantıyı denetle','Check your connection');
  return new Response(page(lang, '/whoami', title, `
<div class="grid"><span class="eyebrow">${escHtml(url.host)}</span><h1>${title}</h1></div>
${test.html}
<div class="row"><a class="btn" href="/setup?lang=${lang}">${t('Cihaz kurulumu','Device setup')} →</a>
<a href="/transparency?lang=${lang}">${t('Sunucu ayarları','Server settings')}</a></div>`, test.js), {
    headers: { ...headers, 'Content-Type': 'text/html; charset=utf-8' },
  });
}

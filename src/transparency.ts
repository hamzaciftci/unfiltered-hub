import { version } from '../package.json';
import { getScoreHeader, type DnsUpstream } from './resolver';
import { CORE_BLOCKLIST_SIZE } from './blocklist';
import { detectLang, escHtml } from './utils';
import { page, translate } from './ui';

interface Settings {
  VERSION?: string;
  BUILD_TIME?: string;
  PUBLIC_STATS?: string;
  UPSTREAM_STRICT?: string;
  DNS_PRIVACY?: string;
  EXTENDED_ERRORS?: string;
}

export function handleTransparency(request: Request, url: URL, upstreams: DnsUpstream[], env: Settings) {
  const data = {
    service:'unfilteredhub-doh', version, buildTime:env.BUILD_TIME || null,
    region:request.cf?.colo || 'local',
    resolvers:upstreams.map(u=>({ name:u.name, endpoint:u.url, json:u.jsonUrl || null, priority:u.priority })),
    resolverScores:getScoreHeader(upstreams), strict:env.UPSTREAM_STRICT === 'true',
    privacy:{ stripEcs:env.DNS_PRIVACY !== 'false', publicStats:env.PUBLIC_STATS === 'true' },
    extendedErrors:env.EXTENDED_ERRORS === 'true',
    cache:{ backend:'Cloudflare Cache API', maxTTL:3600, negativeMaxTTL:300, minTTL:0 },
    abuse:{ enabled:true, rateLimit:200, windowSeconds:60, blockSeconds:300, perIsolate:true },
    blocklist:{ coreSize:CORE_BLOCKLIST_SIZE, kvExtensible:true },
    timestamp:Date.now(),
  };
  const headers = { 'Cache-Control':'no-store','X-Transparency-Version':data.version };
  if (url.searchParams.get('format')==='json') return Response.json(data,{headers:{...headers,'Access-Control-Allow-Origin':'*'}});
  const lang = detectLang(url,request);
  const t = translate(lang);
  const title = t('Sunucu ve gizlilik','Server and privacy');
  const state = (on:boolean)=>on ? t('Açık','On') : t('Kapalı','Off');
  const row = (label:string,value:string)=>`<div><dt>${label}</dt><dd>${escHtml(value)}</dd></div>`;
  const html = page(lang,'/transparency',title,`
<div class="grid"><span class="eyebrow">${t('Şeffaflık','Transparency')}</span>
<h1>${title}</h1>
<p class="lead">${t('HTTPS, cihaz ile Worker arasındaki DNS trafiğini şifreler. Cloudflare ve seçilen sağlayıcı sorgularınızı işleyebilir. Hesap düzeyindeki günlük ayarları bu sayfadan doğrulanamaz.',
    'HTTPS encrypts DNS traffic between your device and the Worker. Cloudflare and the selected provider can process your queries. This page cannot verify account-level logging.')}</p></div>
<div class="pair">
<section class="card grid"><h2>${t('Yapılandırma','Configuration')}</h2><dl>
${row(t('Sürüm','Release'),data.version)}
${row(t('Derleme zamanı','Build time'),data.buildTime ?? t('Belirtilmedi','Not supplied'))}
${row(t('Bölge','Region'),String(data.region))}
${row(t('Herkese açık sayaçlar','Public counters'),state(data.privacy.publicStats))}
${row(t('ECS bilgisini kaldırma','Remove ECS'),state(data.privacy.stripEcs))}
${row('Extended DNS Errors',state(data.extendedErrors))}
</dl></section>
<section class="card grid"><h2>${t('Sağlayıcı seçimi','Provider selection')}</h2>
<p>${t('Sıra, puanların eşit olduğu durumlarda kullanılır. Skorlar bu Worker sürecindeki tahminlerdir. Gecikme ölçümü olarak yorumlanmamalı.',
    'Priority breaks ties. Scores are estimates in this Worker instance and do not represent measured latency.')}</p><dl>
${data.resolvers.map(u=>row(u.priority+' · '+u.name, u.json ? 'DoH + JSON' : 'DoH')).join('')}
${row(t('Sıkı seçim','Strict selection'),state(data.strict))}
</dl><code class="small">${escHtml(data.resolverScores)}</code></section>
</div>
<section class="card grid"><h2>${t('Filtre ve önbellek','Filtering and cache')}</h2>
<p>${t('Alan adı kuralları önbellekten önce uygulanır. İzinler önceliklidir. Cihaz önbelleği değişiklikleri geciktirebilir.',
    'Domain rules run before the cache. Allows take priority. Device caching may delay changes.')}</p>
<dl>${row(t('Yerleşik alan adı sayısı','Built-in domains'),String(data.blocklist.coreSize))}
${row(t('En uzun TTL · olumlu / olumsuz','Maximum TTL · positive / negative'),'3600 s / 300 s')}
${row(t('Süreç başına IP sınırı','Per-IP limit per instance'),t('200 sorgu/dk','200 queries/min'))}</dl>
<div class="row"><a class="btn" href="/blocklist?lang=${lang}">${t('Listeyi incele','Browse list')}</a>
<a href="/transparency?format=json">JSON ↗</a></div></section>`);
  return new Response(html,{headers:{...headers,'Content-Type':'text/html; charset=utf-8'}});
}

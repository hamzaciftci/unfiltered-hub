import { getStats } from './stats';
import { getBestLatency, type DnsUpstream } from './resolver';
import type { Lang } from './utils';
import { translate } from './ui';

export async function getImpactData(kv:KVNamespace | undefined, upstreams:DnsUpstream[], enabled = false) {
  if (!enabled) return { available:false };
  const stats = await getStats(kv);
  if (!stats) return { available:false };
  return {
    available:true, date:stats.date, lastFlushAt:stats.lastFlushAt ?? null, sampled:false, approximate:true,
    totalQueries:stats.total, blockedQueries:stats.blocked, abusePrevented:stats.abused,
    cacheHitRate:stats.total ? Math.round(stats.cached * 100 / stats.total) : null,
    errorRate:stats.total && stats.failed != null ? Math.round(stats.failed * 100 / stats.total) : null,
    avgLatencyMs:getBestLatency(upstreams),
  };
}

export async function handleImpactApi(kv:KVNamespace | undefined, upstreams:DnsUpstream[], enabled = false) {
  return Response.json(await getImpactData(kv,upstreams,enabled), {headers:{'Cache-Control':'no-store'}});
}

export function impactWidget(lang:Lang) {
  const t = translate(lang);
  const html = `<section class="card grid">
<h2>${t('Bugünkü kullanım','Usage today')} · UTC</h2>
<p id="usage">${t('Veri yok','No data')}</p>
<small>${t('Toplu sayaçlar gecikmeli ve yaklaşık değerlerdir.', 'Aggregate counters are delayed estimates.')}</small>
</section>`;
  const js = `
if (!document.hidden) fetch('/api/impact',{cache:'no-store'})
  .then(r=>r.ok ? r.json() : null)
  .then(data=>{
    if (!data?.available) return;
    const parts = [data.date, data.totalQueries+' ${t('sorgu','queries')}', data.blockedQueries+' ${t('engel','blocked')}'];
    if (data.cacheHitRate != null) parts.push('${t('Önbellek','Cache')} '+data.cacheHitRate+'%');
    document.getElementById('usage').textContent = parts.join(' · ');
  }).catch(()=>{});`;
  return {html,js};
}

import { describe, expect, it, vi } from 'vitest';
import { version } from '../package.json';
import { generateMobileConfig } from '../src/apple-profile';
import { generateAndroidConfig, generateAndroidGuide } from '../src/android-profile';
import { generateSetupPage } from '../src/setup';
import { generateLandingPage } from '../src/landing';
import { generateDashboard } from '../src/dashboard';
import { dashboardScript } from '../src/uiAdmin';
import { handleTransparency } from '../src/transparency';
import { handleBlocklistPage } from '../src/blocklistViewer';
import { diagnostics, handleWhoAmI } from '../src/whoami';
import { normalizeHost } from '../src/uiHost';
import { handleImpactApi } from '../src/impactWidget';
import { UPSTREAMS } from '../src/resolver';

const host = 'dns.example.com';
const url = 'https://' + host + '/dns-query';
const setup = (device:string) => new URLSearchParams({device,domain:host});
const req = new Request('https://' + host + '/whoami?format=json',{headers:{'CF-Connecting-IP':'192.0.2.4'}});

describe('Setup and privacy',()=>{
  it('uses one canonical DoH URL for the QR preview and both exported formats',()=>{
    const config=generateAndroidConfig(url);
    expect(config.doh.url).toBe(url);
    expect(Object.keys(config.stamps)).toEqual(['filtered']);
    const stamp=Buffer.from(config.stamps.filtered.slice(7),'base64url');
    expect(stamp[0]).toBe(2);
    expect(stamp.subarray(12,12+host.length).toString()).toBe(host);
    expect(stamp.subarray(13+host.length).toString()).toBe('/dns-query');
    expect(generateMobileConfig(host.toUpperCase())).toContain('<string>'+url+'</string>');
    const android=generateAndroidGuide(url);
    expect(android).toContain('QR · '+url);
    expect(android).toContain(config.stamps.filtered);
    expect(android).not.toContain('Private DNS provider hostname');
    expect(generateSetupPage('en',host,setup('ios'))).toContain('/apple-profile?domain='+host);
    expect(generateSetupPage('en',host,setup('ios'))).toContain('class="qr"');
  });

  it('rejects credentials, unexpected paths, invalid DNS labels and IP literals',()=>{
    expect(normalizeHost(' HTTPS://DNS.EXAMPLE.COM/dns-query ')).toBe(host);
    for(const x of [null,'','localhost','a..test','x.-test','<x>.test','127.0.0.1','a.test:443','a.test?b',
      'https://a.test@b.test','http://example.com','a.test/path', 'x'.repeat(64)+'.test']){
      expect(normalizeHost(x)).toBeNull();
    }
  });

  it('keeps public counters private by default and does not read KV',async()=>{
    const kv={get:vi.fn()} as unknown as KVNamespace;
    expect(generateLandingPage('en')).not.toContain('/api/impact');
    expect(await (await handleImpactApi(kv,UPSTREAMS)).json()).toEqual({available:false});
    expect(kv.get).not.toHaveBeenCalled();
    expect(await (await handleImpactApi(undefined,UPSTREAMS,true)).json()).toEqual({available:false});
  });

  it('does not infer DNS settings, a client identity or a build time from an HTTP request',async()=>{
    const report=await (await handleWhoAmI(req,UPSTREAMS)).json();
    expect(report).toMatchObject({using_unfilteredhub:null,device_dns:'unverified',resolver:null});
    expect(report).not.toHaveProperty('client_id');
    expect(JSON.stringify(report)).not.toContain('192.0.2.4');
    const meta=await handleTransparency(req,new URL(req.url),UPSTREAMS,{ VERSION:'0.0.0' }).json();
    expect(meta).toMatchObject({version,buildTime:null,privacy:{publicStats:false}});
  });

  for (const lang of ['tr','en'] as const) it('compiles all inline scripts and escapes search content in '+lang,async()=>{
    const search=new URL('https://'+host+'/blocklist?lang='+lang);
    search.searchParams.set('search','</script><script>alert(1)</script>');
    const viewer=await handleBlocklistPage(req,search).text();
    expect(viewer).not.toContain('<script>alert(');
    for (const html of [viewer,generateLandingPage(lang,true,host),generateDashboard(lang),
      generateSetupPage(lang,host,setup('ios')),generateAndroidGuide(host,lang),
      await (await handleWhoAmI(new Request('https://'+host+'/whoami?lang='+lang),UPSTREAMS)).text()]){
      expect(html).toContain('<html lang="'+lang+'">');
      const scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
      expect(scripts).toHaveLength(1);
      expect(()=>new Function(scripts[0][1])).not.toThrow();
    }
  });
});

// Run the emitted script against a minimal DOM so these checks never reach a real resolver or admin.
function fixture(){
  const entries=new Map<string,any>();
  const make=()=>({
    addEventListener(type:string,fn:Function){this['on'+type]=fn;},
    setAttribute(){},append(){},replaceChildren(){},focus(){},reset(){},querySelectorAll(){return [];},
    selectedOptions:[{text:'Balanced'}],
  });
  const get=(id:string)=>{
    if(!entries.has(id)) entries.set(id,make());
    return entries.get(id);
  };
  const document={...make(),getElementById:get,createElement:make,hidden:false};
  return {document,get};
}

it('separates HTTP success from SERVFAIL, empty answers and a real A answer',async()=>{
  const {document,get}=fixture();
  const answer={name:'example.com.',type:1,data:'192.0.2.1'};
  const fetch=vi.fn()
    .mockResolvedValueOnce(Response.json({Status:2}))
    .mockResolvedValueOnce(Response.json({Status:0,Question:[answer],Answer:[]}))
    .mockResolvedValueOnce(Response.json({Status:0,Question:[answer],Answer:[answer]}));
  new Function('document','fetch',diagnostics('en').js)(document,fetch);
  await get('testBtn').onclick();
  expect(get('workerStatus').textContent).toContain('HTTP 200');
  expect(get('dnsStatus').textContent).toContain('SERVFAIL');
  await get('testBtn').onclick();
  expect(get('dnsStatus').className).toBe('bad');
  await get('testBtn').onclick();
  expect(get('dnsStatus').className).toBe('good');
});

it('skips JSON when the only resolver is wire-only on setup and connection pages',async()=>{
  for (const supports of [false,null]) {
    const {document,get}=fixture();
    const fetch=vi.fn(async()=>Response.json({resolvers:[{name:'Quad9',json:null}]}));
    new Function('document','fetch',diagnostics('en','https://'+host,supports).js)(document,fetch);
    await get('testBtn').onclick();
    expect(fetch).toHaveBeenCalledTimes(supports===null ? 1 : 0);
    expect(get('dnsStatus').textContent).toContain('Binary DoH is unverified');
  }
});

it('stops hidden polling, refreshes visible stats and signs out after idle time',async()=>{
  vi.useFakeTimers();
  try {
    const {document,get}=fixture();
    const fetch=vi.fn(async(path:string)=>Response.json(path==='/admin/stats' ?
      {queries:{today:null,weekly:[]},blocklist:{kvAvailable:false}} :
      {profile:'balanced',custom:{domains:[]},focus:{windows:[]},strictDomains:[],sources:[]}));
    const script=dashboardScript('en');
    expect(script).not.toMatch(/localStorage|sessionStorage|innerHTML/);
    new Function('document','window','fetch',script)(document,document,fetch);
    get('loginKeyInput').value='local-fixture';
    await get('login').onsubmit({preventDefault(){}});
    await vi.advanceTimersByTimeAsync(0);
    expect(get('totalQueries').textContent).toBe('No data');
    expect(get('loginKeyInput').value).toBe('');
    expect(get('latencyRow').hidden).toBe(true);
    fetch.mockClear();
    document.hidden=true;
    await vi.advanceTimersByTimeAsync(5*60_000);
    expect(fetch).not.toHaveBeenCalled();
    document.hidden=false;
    await vi.advanceTimersByTimeAsync(5*60_000);
    expect(fetch.mock.calls.map(c=>c[0])).toEqual(['/admin/stats']);
    await vi.advanceTimersByTimeAsync(5*60_000);
    expect(get('dashboardMain').hidden).toBe(true);
    expect(get('loginError').textContent).toContain('expired');
  } finally { vi.useRealTimers(); }
});

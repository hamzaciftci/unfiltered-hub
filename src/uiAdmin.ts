import type { Lang } from './utils';

// A single same-origin script. The key and draft changes live in this closure only.
// API values enter the DOM as text, never as HTML or executable handlers.
export function dashboardScript(lang: Lang) {
  return String.raw`
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const all = (query, root = document) => [...root.querySelectorAll(query)];
  const lang = '${lang}';
  const t = (tr, en) => lang === 'tr' ? tr : en;
  const locale = t('tr-TR','en-GB');
  const none = t('Veri yok','No data');
  const format = value => Number.isFinite(value) ? value.toLocaleString(locale) : none;
  const date = (value, timeZone = 'UTC') => value ? new Date(value).toLocaleString(locale,{timeZone}) + ' ' + timeZone : none;
  const node = (tag, text, cls = '') => {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    return el;
  };
  const show = (id, on) => { $(id).hidden = !on; };
  const set = (id, text) => { $(id).textContent = text; };
  let session = null, idleTimer, monitor, lastRefresh = 0;
  let rules, kv = false, pending, cursor, listVersion = 0, draft = 0;
  const idle = 15 * 60 * 1000;
  const interval = 5 * 60 * 1000;
  const sessionExpired = t('Oturum sona erdi. Yeniden giriş yapın.', 'Session expired. Sign in again.');
  const conflict = t('Kurallar değişti. Yenileyin ve tekrar önizleyin.', 'Rules changed. Refresh and preview again.');
  const invalid = t('Alan adlarını, saat dilimini ve zaman aralıklarını kontrol edin.', 'Check domain names, time zone and time windows.');
  const notify = (text, bad = false) => {
    set('message',text);
    $('message').className = bad ? 'bad' : '';
  };
  function discard() {
    draft++;
    pending = null;
    show('preview',false);
    $('changes').replaceChildren();
    set('scope','');
  }
  function signOut(message = '') {
    session?.abort.abort();
    session = null;
    clearTimeout(idleTimer);
    clearInterval(monitor);
    kv = false;
    rules = null;
    listVersion++;
    discard();
    for (const id of ['login','inspect','edit','configure']) $(id).reset();
    for (const id of ['domainList','sources','windows','decision','activeProfile','transition','weeklyChart','revision','storage','domainCount']) $(id).replaceChildren();
    for (const id of ['totalQueries','blockedQueries','cachedQueries','errorRate','coreSize','kvSize','latency','lastFlush','lastRefresh','kvStatus']) set(id,none);
    show('decision',false);
    show('revisionInfo',false);
    show('publicationConflict',false);
    show('dashboardMain',false);
    show('login',true);
    set('loginError', message);
    $('loginKeyInput').value = '';
    $('loginKeyInput').focus();
  }
  function touch() {
    if (!session || document.hidden) return;
    if (Date.now() >= session.until) return signOut(sessionExpired);
    clearTimeout(idleTimer);
    session.until = Date.now() + idle;
    idleTimer = setTimeout(() => signOut(sessionExpired), idle);
  }
  ['pointerdown','keydown','input'].forEach(type=>document.addEventListener(type,touch));
  window.addEventListener('pagehide',()=>signOut());
  async function api(path, body, method = body ? 'POST' : 'GET') {
    const current = session;
    if (!current || document.hidden) throw new Error(t('Sekme etkin değil.', 'Inactive tab.'));
    if (Date.now() >= current.until) { signOut(sessionExpired); throw new Error(sessionExpired); }
    const response = await fetch('/admin/' + path, {
      method, signal:current.abort.signal, redirect:'error', cache:'no-store', credentials:'omit',
      headers:{'X-API-Key':current.key,'Content-Type':'application/json'},
      body:body && JSON.stringify(body),
    });
    const data = await response.json().catch(()=>null);
    if (current !== session) throw new Error(sessionExpired);
    if (response.status === 401 || response.status === 403) {
      const msg=t('Anahtar veya erişim izni geçersiz.', 'Invalid key or access denied.');
      signOut(msg);
      throw new Error(msg);
    }
    if (response.status === 409) { discard(); throw new Error(conflict); }
    if (response.status === 429) throw new Error(t('İstek sınırına ulaşıldı. Daha sonra deneyin.', 'Rate limit reached. Try later.'));
    if (response.status === 503) throw new Error(t('Yönetim veya depolama kullanılamıyor.', 'Administration or storage unavailable.'));
    if (!response.ok || !data) throw new Error(invalid);
    return data;
  }
  function run(fn) {
    const current = session;
    Promise.resolve().then(fn).catch(e=>{
      if (current === session && session) notify(e.message,true);
    });
  }
  function submit(id,fn) {
    $(id).addEventListener('submit',event=>{event.preventDefault();run(fn);});
  }
  function renderStats(data) {
    const today=data.queries?.today;
    const counts=data.blocklist;
    lastRefresh=Date.now();
    kv=!!counts?.kvAvailable;
    set('kvStatus',kv ? t('KV etkin','KV enabled') : t('KV bağlı değil','KV not configured'));
    set('totalQueries',format(today?.total));
    set('blockedQueries',format(today?.blocked));
    set('cachedQueries',format(today?.cached));
    set('errorRate',today?.total && Number.isFinite(today.failed) ?
      (today.failed/today.total).toLocaleString(locale,{style:'percent',maximumFractionDigits:2}) : none);
    set('coreSize',format(counts?.coreSize));
    set('kvSize',kv ? format(counts.kvSize)+' / '+format(counts.allowSize) : none);
    set('lastFlush',date(today?.lastFlushAt));
    set('lastRefresh',date(lastRefresh));
    show('latencyRow',Number.isFinite(data.avgLatencyMs));
    set('latency',Number.isFinite(data.avgLatencyMs) ? format(data.avgLatencyMs)+' ms' : none);
    const weekly=(data.queries?.weekly || []).filter(Boolean).sort((a,b)=>a.date.localeCompare(b.date));
    const chart=$('weeklyChart');
    chart.replaceChildren();
    if (!weekly.length) chart.textContent=none;
    const max=Math.max(...weekly.map(d=>d.total||0),1);
    for(const d of weekly){
      const row=node('div','');
      const meter=node('meter','');
      meter.max=max;
      meter.value=d.total || 0;
      meter.setAttribute('aria-label',d.date);
      row.append(node('span',d.date,'mono small'),meter,node('b',format(d.total)));
      chart.append(row);
    }
  }
  async function poll(){
    if (document.hidden || !session || session.loading) return;
    if (Date.now() >= session.until) return signOut(sessionExpired);
    if (Date.now()-lastRefresh < interval) return;
    const current=session;
    current.loading=true;
    try { renderStats(await api('stats')); }
    finally { current.loading=false; }
  }
  document.addEventListener('visibilitychange',()=>{if (!document.hidden && session) run(poll);});
  $('logout').onclick=()=>signOut();
  $('login').addEventListener('submit',async event=>{
    event.preventDefault();
    if ($('loginBtn').disabled) return;
    const key=$('loginKeyInput').value.trim();
    if (!key) return;
    $('loginBtn').disabled=true;
    set('loginError','');
    $('loginKeyInput').value='';
    session={key,until:Date.now()+idle,abort:new AbortController()};
    const current=session;
    touch();
    try{
      const data=await api('stats');
      renderStats(data);
      show('login',false);
      show('dashboardMain',true);
      showTab('overview');
      $('reload').focus();
      monitor=setInterval(()=>run(poll),interval);
      run(loadRules);
    } catch(e){ if(session===current) signOut(e.message); }
    finally{ $('loginBtn').disabled=false; }
  });
  $('reload').onclick=()=>run(async()=>{
    discard();
    notify('');
    renderStats(await api('stats'));
    await loadRules();
    if (!$('lists').hidden) await loadList();
    notify(t('Yenilendi.','Refreshed.'));
  });
  function showTab(id) {
    discard();
    notify('');
    all('[data-screen]').forEach(el=>{el.hidden=el.id!==id;});
    all('[data-tab]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.tab===id)));
    if (id==='lists') run(()=>loadList());
  }
  all('[data-tab]').forEach(el=>el.onclick=()=>showTab(el.dataset.tab));

  // Rules do not require a DNS lookup. All search data goes in request bodies.
  const sources={
    allow:t('Kişisel izin','Personal allow'),manual:t('Kişisel veya özel engel','Manual or custom block'),
    focus:t('Odak','Focus'),import:t('İçe aktarılan','Imported'),core:t('Yerleşik liste','Built-in list'),
    none:t('Eşleşme yok','No match'),
  };
  const decisionText=d=>[d.blocked?t('Engelli','Blocked'):t('İzinli','Allowed'),
    sources[d.source],d.matched,d.matched ? t('Öncelik ','Priority ')+d.priority : ''].filter(Boolean).join(' · ');
  const lines = id => [...new Set($(id).value.toLowerCase().split(/[\s,]+/).filter(Boolean))];
  const value = id => $(id).value.trim().toLowerCase().replace(/\.$/,'');
  function checkRevision(data){
    if (!rules || rules.revision!==data.revision) throw new Error(conflict);
  }
  async function loadRules(){
    const r=await api('rules');
    rules=r;
    discard();
    set('revision', t('Sürüm ','Revision ')+r.revision+' · '+t('Yayımlanan ','Published ')+r.published);
    set('storage',r.coordinated ?
      t('Yayın ve cihaz önbelleği nedeniyle sonuçlar gecikebilir.', 'Publication and device caches can delay changes.') :
      t('Profil, odak ve geri alma için RULE_STORE ile BLOCKLIST bağlantısı gerekir.', 'Profiles, focus and undo require RULE_STORE and BLOCKLIST bindings.'));
    show('revisionInfo',true);
    show('publicationConflict',!!r.publicationConflict);
    show('undo',!!r.canUndo && r.coordinated && !r.publicationConflict);
    show('edit',kv);
    $('compare').disabled=!r.coordinated;
    $('configFields').disabled=!r.coordinated;
    $('focusFields').disabled=!r.coordinated;
    $('profile').value=r.profile;
    set('activeProfile',t('Etkin','Active')+' · '+$('profile').selectedOptions[0].text);
    set('strict',r.strictDomains.join(', '));
    show('custom',r.profile==='custom');
    $('core').checked=r.custom.core;
    $('imported').checked=r.custom.imported;
    $('extra').value=r.custom.domains.join('\n');
    $('enabled').checked=r.focus.enabled;
    $('zone').value=r.focus.timeZone;
    $('pause').value='';
    const tz=r.focus.timeZone;
    const paused=r.focus.pausedUntil>Date.now();
    set('transition',!r.focus.enabled ? t('Odak kapalı','Focus disabled') :
      (paused ? t('Duraklatma sonu ','Paused until ')+date(r.focus.pausedUntil,tz)+' · ' : '')+
      t('Sonraki geçiş ','Next transition ')+(r.nextTransition?date(r.nextTransition,tz):'—'));
    $('windows').replaceChildren();
    $('addWindow').disabled=false;
    r.focus.windows.forEach(addWindow);
    $('sources').replaceChildren();
    if (!r.sources.length) set('sources',none);
    for(const s of r.sources){
      const row=node('div','','grid');
      row.append(node('strong',s.name+' · '+s.license),
        node('span',date(s.updatedAt)+' · '+format(s.count)+t(' alan',' domains')+' · '+format(s.skipped)+t(' atlandı',' skipped')),
        node('code','SHA-256 · '+s.version,'small'));
      $('sources').append(row);
    }
    show('decision',false);
  }
  submit('inspect',async()=>{
    discard();
    show('decision',false);
    const domain=value('domain');
    const data=await api('rules/explain',{domain});
    if (value('domain')!==domain) return;
    set('decision',data.domain+' → '+decisionText(data));
    show('decision',true);
    $('target').value=data.domain;
    $('action').value='add';
    $('list').value=data.blocked ? 'allow' : 'block';
    $('samples').value='';
  });
  $('domain').oninput=()=>show('decision',false);
  async function loadList(more=false) {
    const version=++listVersion;
    const list=$('browseList').value;
    if (!more) { $('domainList').replaceChildren(); cursor=null;set('domainCount',''); }
    show('more',false);
    if (!kv) { set('domainList',none);return; }
    const data=await api('blocklist?list='+list+'&limit=50&cursor='+encodeURIComponent(cursor || '0'));
    if (version!==listVersion) return;
    if (rules) checkRevision(data);
    cursor=data.cursor;
    set('domainCount',format(data.total));
    if (!data.total) set('domainList',t('Liste boş.','The list is empty.'));
    for (const domain of data.domains){
      const row=node('div','','item');
      const button=node('button',list==='import'?t('İzin ver','Allow'):t('Kaldır','Remove'));
      button.onclick=()=>{
        showTab('rules');
        $('list').value=list==='import'?'allow':list;
        $('action').value=list==='import'?'add':'remove';
        $('target').value=domain;
        $('samples').value='';
        $('domain').value=domain;
        show('decision',false);
        $('previewRule').focus();
      };
      row.append(node('code',domain),button);
      $('domainList').append(row);
    }
    show('more',!data.complete);
  }
  $('browseList').onchange=()=>run(()=>loadList());
  $('more').onclick=()=>run(()=>loadList(true));

  // Editing a form invalidates its preview, including previews still in flight.
  ['configure','edit'].forEach(id=>$(id).addEventListener('input',discard));
  function preview(data, request, scope, version) {
    if (draft!==version) return;
    checkRevision(data);
    const changes=$('changes');
    changes.replaceChildren();
    for(const item of data.changes){
      const row=node('div','','change');
      row.append(node('b',item.domain,'mono'));
      for (const field of ['before','after']) {
        const cell=node('div','',field);
        cell.append(node('small',field==='before'?t('Şimdi','Now'):t('Öneri','Proposed')),node('span',decisionText(item[field])));
        row.append(cell);
      }
      changes.append(row);
    }
    set('scope',scope);
    pending=request;
    $('apply').disabled=data.changed===0 || !!rules.publicationConflict;
    if (data.changed===0) changes.prepend(node('p',t('Liste değişmeyecek.','No list changes.')));
    show('preview',true);
    $('preview').focus();
  }
  submit('edit',async()=>{
    if (!rules || !kv) return;
    discard();
    const version=draft;
    const domain=value('target'), list=$('list').value, action=$('action').value;
    const samples=[domain,...(domain.length<=251?['a.'+domain]:[]),...lines('samples')];
    const body={domains:[domain],list,revision:rules.revision};
    const data=await api('rules/preview',{...body,action,samples:[...new Set(samples)]});
    preview(data,{path:'blocklist',method:action==='remove'?'DELETE':'POST',body},
      $('list').selectedOptions[0].text+' · '+$('action').selectedOptions[0].text+' · '+
      domain+t(' ve tüm alt alanları',' and all subdomains'),version);
  });
  $('profile').onchange=()=>show('custom',$('profile').value==='custom');
  for (const name of (Intl.supportedValuesOf?.('timeZone') || ['Europe/Istanbul']).concat(['UTC'])){
    const option=node('option',name);
    option.value=name;
    $('timezones').append(option);
  }
  function addWindow(data){
    const root=$('windowTemplate').content.firstElementChild.cloneNode(true);
    all('input[type=checkbox]',root).forEach(input=>{input.checked=data.days.includes(Number(input.value));});
    root.querySelector('.start').value=data.start;
    root.querySelector('.end').value=data.end;
    root.querySelector('.domains').value=data.domains.join('\n');
    root.querySelector('.remove').onclick=()=>{
      discard();
      root.remove();
      $('addWindow').disabled=false;
      $('addWindow').focus();
    };
    $('windows').append(root);
    $('addWindow').disabled=$('windows').children.length>=16;
  }
  $('addWindow').onclick=()=>{
    discard();
    addWindow({days:[1,2,3,4,5],start:'09:00',end:'17:00',domains:[]});
    $('windows').lastElementChild.querySelector('input').focus();
  };
  submit('configure',async()=>{
    if (!rules?.coordinated) return;
    discard();
    const version=draft;
    const windows=all('.window',$('windows')).map(root=>({
      days:all('input[type=checkbox]:checked',root).map(input=>Number(input.value)),
      start:root.querySelector('.start').value, end:root.querySelector('.end').value,
      domains:root.querySelector('.domains').value.split(/[\s,]+/).filter(Boolean),
    }));
    const pause=$('pause').value;
    const focus={
      enabled:$('enabled').checked,windows,timeZone:$('zone').value.trim(),
      pausedUntil:pause==='' ? rules.focus.pausedUntil : pause==='0' ? 0 : Date.now()+Number(pause)*60000,
    };
    const body={revision:rules.revision,profile:$('profile').value,focus};
    if (body.profile==='custom') body.custom={core:$('core').checked,imported:$('imported').checked,domains:lines('extra')};
    const data=await api('rules/compare',{...body,samples:lines('compareSamples')});
    const scope=$('profile').selectedOptions[0].text+' · '+(focus.enabled?
      t('Odak açık','Focus on')+' · '+focus.timeZone+' · '+windows.length+t(' aralık',' windows')+
        (focus.pausedUntil>Date.now() ? ' · '+t('Duraklatma sonu ','Paused until ')+date(focus.pausedUntil,focus.timeZone) : '') :
      t('Odak kapalı','Focus disabled'));
    preview(data,{path:'rules/config',body},scope,version);
  });
  async function save(request) {
    if (!request || !session || session.saving) return;
    const current=session;
    current.saving=true;
    $('apply').disabled=true;
    $('undo').disabled=true;
    try {
      await api(request.path,request.body,request.method);
      discard();
      notify(t('Kaydedildi. Değişikliklerin yayılması biraz zaman alabilir.', 'Saved. Changes may take time to propagate.'));
      await loadRules();
      if (!$('lists').hidden) await loadList();
      $('message').setAttribute('tabindex','-1');
      $('message').focus();
    } finally {
      current.saving=false;
      $('undo').disabled=false;
      $('apply').disabled=false;
    }
  }
  $('apply').onclick=()=>run(()=>save(pending));
  $('cancel').onclick=()=>{
    discard();
    ($('rules').hidden ? $('compare') : $('previewRule')).focus();
  };
  $('undo').onclick=()=>{
    if (rules?.canUndo && confirm(t('Son değişikliği geri alıp önceki ayarları geri yüklemek istiyor musunuz?', 'Undo the last change and restore the previous settings?')))
      run(()=>save({path:'rules/undo',body:{revision:rules.revision}}));
  };
})();`;
}

import type { Lang } from './utils';
import { translate, page } from './ui';
import { dashboardScript } from './uiAdmin';

const css = `
.login{margin:3vh auto;width:min(100%,29rem)}
.login button{width:100%}
.manage{gap:.45rem}
.manage button{border:1px solid var(--line);background:transparent;padding:.55rem .8rem}
.manage [aria-pressed=true]{color:white;background:var(--green)}
#message:not(:empty){position:sticky;z-index:2;top:.7rem;padding:.9rem 1rem;background:#183d38;color:white;box-shadow:0 .3rem 1rem #0002;border-radius:.6rem}
#message.bad:not(:empty){background:#8c381f}
.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr));gap:.7rem}
.metrics>div{padding:1.1rem;background:white;border:1px solid var(--line);border-radius:.9rem;display:grid;gap:.35rem}
.metrics b{font-size:1.6rem;letter-spacing:-.04em;font-variant-numeric:tabular-nums}
.history{display:grid;gap:.6rem}
.history>div{display:flex;gap:.75rem;align-items:center;flex-wrap:wrap}
.history meter{flex:1 1 3rem;width:100%;height:1.25rem;accent-color:var(--green)}
.daylist{display:flex;gap:.5rem;flex-wrap:wrap}
.daylist label{display:flex;align-items:center;font-size:.92rem;padding:.5rem;border:1px solid var(--line);border-radius:.5rem}
.window{background:var(--paper);padding:1rem;border-radius:1rem}
.inline{display:flex;align-items:center;gap:.4rem}
[data-screen]{scroll-margin-top:5rem}
#preview{border-color:#589487;scroll-margin-top:5rem}
.change{display:grid;grid-template-columns:1fr 1fr;gap:.7rem;padding:1rem 0;border-top:1px solid var(--line)}
.change b{grid-column:1/-1}
.change>div{display:grid;gap:.2rem;align-content:start}
.change .after{color:var(--green)}
@media(max-width:32rem){.change{grid-template-columns:1fr}}
`;

export function generateDashboard(lang: Lang = 'en'): string {
  const t = translate(lang);
  const title = t('Yönetim paneli','Admin dashboard');
  const noData = t('Veri yok','No data');
  const preview = t('Etkisini önizle','Preview changes');
  const sections = {
    overview: t('Özet','Overview'), rules:t('Kural denetimi','Rule check'),
    lists:t('Listeler','Lists'), policy:t('Profiller ve odak','Profiles & focus'),
  };
  const labels = [
    ['totalQueries',t('Sorgu','Queries')], ['blockedQueries',t('Engel','Blocked')],
    ['cachedQueries',t('Önbellek isabeti','Cache hits')], ['errorRate',t('Hata oranı','Error rate')],
  ];
  const days = t('Pzt Sal Çar Per Cum Cmt Paz','Mon Tue Wed Thu Fri Sat Sun').split(' ');
  return page(lang, '/admin/dashboard', title, `
<form class="card stack login" id="login" method="post" autocomplete="off">
<div class="grid"><span class="eyebrow">UnfilteredHub · Admin</span><h1>${title}</h1>
<p>${t('Anahtar yalnızca bu sayfanın belleğinde kalır. 15 dakika işlem yapmazsanız veya sayfayı yenilerseniz oturum kapanır.',
    'The key stays in page memory only. Refreshing or 15 minutes of inactivity signs you out.')}</p></div>
<label>${t('Yönetici anahtarı','Admin key')}<input id="loginKeyInput" type="password" autocomplete="off" required></label>
<button id="loginBtn" class="primary">${t('Oturum aç','Sign in')} →</button>
<p id="loginError" role="alert" class="error"></p>
</form>

<div id="dashboardMain" class="stack" hidden>
<div class="split"><h1>${title}</h1>
<div class="row"><button id="reload">${t('Yenile','Refresh')}</button><button id="logout">${t('Çıkış','Sign out')}</button></div></div>
<div class="row manage" role="group" aria-label="${t('Panel bölümleri','Dashboard sections')}">
${Object.entries(sections).map(([id,label])=>`<button data-tab="${id}" aria-controls="${id}" aria-pressed="${id==='overview'}">${label}</button>`).join('')}</div>
<div role="status" id="message"></div>
<div role="alert" id="publicationConflict" class="card bad" hidden>
<strong>${t('KV yayın çakışması','KV publication conflict')}</strong>
<p>${t('Kuralların yayını durdu. Eski yazıcıyı kapatın, etkin listeyi kayıtlı sürümle karşılaştırın ve uyumsuzluk giderilince yenileyin. Bu sürede değişiklikler kaydedilemez.',
    'Rule publication is paused. Disable the old writer, compare the active snapshot with the saved revision, then refresh after reconciling them. Changes cannot be saved until then.')}</p>
</div>

<section class="grid" id="overview" data-screen>
<div class="split"><h2>${t('Bugün','Today')} · UTC</h2><span class="tag" id="kvStatus"></span></div>
<div class="metrics">${labels.map(([id,label]) => `<div><span>${label}</span><b id="${id}">${noData}</b></div>`).join('')}</div>
<div class="pair">
<article class="card grid"><h3>${t('Son 7 gün · Sorgular','Last 7 days · Queries')}</h3><div id="weeklyChart" class="history"></div></article>
<article class="card grid"><h3>${t('Ölçüm ayrıntıları','Measurement details')}</h3><dl>
<div><dt>${t('Son kayıt','Last flush')}</dt><dd id="lastFlush"></dd></div>
<div><dt>${t('Panel yenilemesi','Dashboard update')}</dt><dd id="lastRefresh"></dd></div>
<div id="latencyRow" hidden><dt>${t('Önde gelen sağlayıcı · EMA','Leading provider · EMA')}</dt><dd id="latency"></dd></div>
<div><dt>${t('Yerleşik alanlar','Built-in domains')}</dt><dd id="coreSize"></dd></div>
<div><dt>${t('KV engelleri / izinleri','KV blocks / allows')}</dt><dd id="kvSize"></dd></div></dl>
<p class="small">${t('Sayaçlar yaklaşık değerlerdir. Kısa ömürlü Worker süreçlerinde henüz yazılmamış sorgular eksik kalabilir. Sayılar görünür sekmede beş dakikada bir yenilenir.',
    'Counts are estimates. Short-lived Workers can lose unflushed events. Metrics refresh every five minutes while visible.')}</p></article>
</div></section>

<section class="grid" data-screen id="rules" hidden>
<form id="inspect" class="card grid" method="post" autocomplete="off">
<h2>${t('Neden engellendi?', 'Why was it blocked?')}</h2>
<p>${t('Geçerli kuralları denetleyin. Bu araç DNS sağlayıcısına sorgu göndermez ve arama geçmişi saklamaz.',
    'Check the current rules. This tool sends no query to a DNS provider and stores no search history.')}</p>
<div class="row" style="align-items:end">
<label class="grow">${t('Alan adı','Domain')}<input id="domain" required placeholder="img.shop.example" maxlength="254" spellcheck="false" autocapitalize="off"></label>
<button class="primary">${t('Kararı göster','Explain decision')}</button></div>
<div class="note" id="decision" role="status" hidden></div>
</form>
<form id="edit" class="card grid" method="post" autocomplete="off" hidden>
<h2>${t('Kişisel kural','Personal rule')}</h2>
<div class="pair">
<label>${t('Liste','List')}<select id="list"><option value="allow">${t('İzin','Allow')}</option><option value="block">${t('Engel','Block')}</option></select></label>
<label>${t('İşlem','Action')}<select id="action"><option value="add">${t('Ekle','Add')}</option><option value="remove">${t('Kaldır','Remove')}</option></select></label>
</div>
<label>${t('Hedef alan','Target domain')}<input id="target" required maxlength="254" placeholder="img.shop.example" spellcheck="false" autocapitalize="off"></label>
<p>${t('İzinler tüm engellerden önce gelir. Bir kural hedef alanla birlikte tüm alt alanlarını da etkiler.', 'Allows take priority over all blocks. A rule covers the target and all its subdomains.')}</p>
<label>${t('Ek örnekler · İsteğe bağlı','Additional samples · Optional')}<textarea id="samples" rows="2" placeholder="cdn.img.shop.example"></textarea></label>
<div><button id="previewRule" class="primary">${preview}</button></div>
</form>
</section>

<section id="lists" data-screen class="grid" hidden>
<div class="card grid"><div class="split"><h2>${t('Alan listeleri','Domain lists')}</h2><span class="tag" id="domainCount"></span></div>
<label>${t('Kaynak','Source')}
<select id="browseList"><option value="block">${t('Kişisel engeller','Personal blocks')}</option><option value="allow">${t('Kişisel izinler','Personal allows')}</option><option value="import">${t('İçe aktarılanlar','Imported')}</option></select></label>
<div id="domainList"></div><div><button id="more" hidden>${t('Daha fazla','Load more')}</button></div>
<a href="/blocklist?lang=${lang}" target="_blank" rel="noopener">${t('Yerleşik listeyi aç','Open the built-in list')} ↗</a></div>
<div class="card grid"><h2>${t('Kaynak kayıtları','Source records')}</h2><div id="sources" class="grid"></div></div>
</section>

<section class="grid" id="policy" data-screen hidden>
<form id="configure" class="grid" method="post" autocomplete="off">
<fieldset class="card grid" id="configFields">
<h2>${t('Tek etkin profil','One active profile')}</h2>
<p id="activeProfile" class="note"></p>
<label>${t('Karşılaştırılacak profil','Profile to compare')}
<select id="profile"><option value="balanced">${t('Dengeli','Balanced')}</option>
<option value="strict">${t('Sıkı','Strict')}</option><option value="custom">${t('Özel','Custom')}</option></select></label>
<p>${t('Dengeli profil yerleşik ve içe aktarılmış listeleri kullanır. Kişisel izinler ve engeller her profilde geçerlidir.',
    'Balanced uses the built-in and imported lists. Personal rules apply to every profile.')}</p>
<p class="small">${t('Sıkı profilin ek engelleri','Extra blocks in Strict')} · <span id="strict"></span></p>
<div id="custom" class="grid" hidden>
<label class="inline"><input type="checkbox" id="core">${t('Yerleşik liste','Built-in list')}</label>
<label class="inline"><input type="checkbox" id="imported">${t('İçe aktarılan liste','Imported list')}</label>
<label>${t('Ek engeller · En çok 500 alan','Extra blocks · Up to 500 domains')}<textarea rows="4" id="extra"></textarea></label>
</div>
</fieldset>

<fieldset class="card grid" id="focusFields">
<h2>${t('Odak saatleri','Focus hours')}</h2>
<p id="transition" class="note"></p>
<label class="inline"><input id="enabled" type="checkbox">${t('Zamanlamayı aç','Enable scheduling')}</label>
<div class="pair">
<label>${t('Saat dilimi','Time zone')}<input id="zone" required list="timezones" placeholder="Europe/Istanbul"></label><datalist id="timezones"></datalist>
<label>${t('Duraklatma','Pause')}
<select id="pause"><option value="">${t('Değiştirme','Keep current state')}</option><option value="0">${t('Sürdür','Resume')}</option><option value="15">15 ${t('dakika','minutes')}</option><option value="60">1 ${t('saat','hour')}</option></select></label>
</div>
<p class="small">${t('Günler başlangıç saatine aittir. Bitiş daha erkense ertesi güne taşar. Cihaz önbelleği geçişi geciktirebilir.',
    'Days refer to the start time. Earlier end times cross midnight. Device caches can delay changes.')}</p>
<div id="windows" class="grid"></div>
<div><button type="button" id="addWindow">+ ${t('Zaman aralığı ekle','Add time window')}</button></div>
</fieldset>
<template id="windowTemplate">
<fieldset class="grid window">
<legend>${t('Zaman aralığı','Time window')}</legend>
<div class="daylist">${days.map((day,i)=>`<label><input type="checkbox" value="${(i+1)%7}">${day}</label>`).join('')}</div>
<div class="pair"><label>${t('Başlangıç','Start')}<input type="time" required class="start"></label>
<label>${t('Bitiş','End')}<input type="time" required class="end"></label></div>
<label>${t('Engellenecek alanlar · En çok 100','Domains to block · Up to 100')}<textarea rows="2" required class="domains"></textarea></label>
<div><button type="button" class="remove">${t('Aralığı kaldır','Remove window')}</button></div>
</fieldset></template>
<div class="card grid"><label>${t('Örnek alanlar · Her satıra bir tane, en çok 100','Sample domains · One per line, up to 100')}<textarea id="compareSamples" rows="3" required placeholder="example.com"></textarea></label>
<p>${t('Mevcut ayarlarla seçimlerinizi şu an için karşılaştırın. Onay verdiğinizde profil ve odak ayarları birlikte uygulanır.',
    'Compare your choices with current decisions at this instant. Confirming applies the profile and focus settings together.')}</p>
<div><button class="primary" id="compare">${t('Karşılaştır','Compare')}</button></div></div>
</form>
</section>

<article id="preview" class="card grid" tabindex="-1" hidden>
<h2>${t('Değişiklik önizlemesi','Preview changes')}</h2>
<p class="note" id="scope"></p><div id="changes"></div>
<div class="row"><button class="primary" id="apply">${t('Onayla ve uygula','Confirm and apply')}</button>
<button id="cancel">${t('İptal','Cancel')}</button></div>
</article>

<div class="card grid" id="revisionInfo"><div class="split"><span id="revision"></span>
<button id="undo" hidden>${t('Son değişikliği geri al','Undo last change')}</button></div>
<small id="storage"></small></div>
</div>`, dashboardScript(lang), css);
}

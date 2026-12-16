/**
 * UnfilteredHub — Public Blocklist Viewer
 * Transparent, paginated, searchable view of the embedded core blocklist.
 *
 * Endpoints:
 *   GET /blocklist           → HTML page (paginated, searchable, bilingual)
 *   GET /blocklist?format=json → JSON response
 *   GET /blocklist.txt       → Plain text export (one domain per line)
 *   GET /blocklist.json      → JSON array export
 *
 * Only exposes the embedded CORE_BLOCKLIST.
 * KV custom entries are never shown (privacy of admin config).
 */

import { copyScript, page, translate } from './ui';
import { CORE_BLOCKLIST, CORE_BLOCKLIST_SIZE } from './blocklist';
import { escHtml, detectLang, type Lang } from './utils';

/* ── Constants ─────────────────────────────────────────── */

const PAGE_SIZE = 50;
const CACHE_HEADER = 'public, max-age=300';

/* ── Sorted domain cache (computed once per isolate) ──── */

let sortedDomains: string[] | null = null;

function getDomains(): string[] {
  if (!sortedDomains) {
    sortedDomains = [...CORE_BLOCKLIST].sort();
  }
  return sortedDomains;
}

/* ── Search + Pagination ───────────────────────────────── */

interface PageResult {
  domains: string[];
  total: number;
  page: number;
  totalPages: number;
  search: string;
}

function getPage(page: number, search: string): PageResult {
  let filtered = getDomains();

  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter(d => d.includes(q));
  }

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const safePage = Math.max(1, Math.min(page, totalPages));
  const start = (safePage - 1) * PAGE_SIZE;
  const domains = filtered.slice(start, start + PAGE_SIZE);

  return { domains, total, page: safePage, totalPages, search };
}

/* ── Export: Plain Text ────────────────────────────────── */

export function handleBlocklistTxt(): Response {
  const text = getDomains().join('\n');
  return new Response(text, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': 'attachment; filename="unfilteredhub-blocklist.txt"',
      'Cache-Control': CACHE_HEADER,
      'X-Blocklist-Count': String(CORE_BLOCKLIST_SIZE),
    },
  });
}

/* ── Export: JSON Array ────────────────────────────────── */

export function handleBlocklistJson(): Response {
  return Response.json(getDomains(), {
    headers: {
      'Content-Disposition': 'attachment; filename="unfilteredhub-blocklist.json"',
      'Cache-Control': CACHE_HEADER,
      'X-Blocklist-Count': String(CORE_BLOCKLIST_SIZE),
    },
  });
}

/* ── JSON API Response ─────────────────────────────────── */

function buildJsonResponse(result: PageResult): Response {
  return Response.json({
    blocklist: result.domains,
    total: result.total,
    page: result.page,
    totalPages: result.totalPages,
    pageSize: PAGE_SIZE,
    search: result.search || null,
    coreSize: CORE_BLOCKLIST_SIZE,
  }, {
    headers: {
      'Cache-Control': CACHE_HEADER,
      'X-Blocklist-Count': String(CORE_BLOCKLIST_SIZE),
      'Access-Control-Allow-Origin': '*',
    },
  });
}


function buildHtmlResponse(result:PageResult,lang:Lang):Response {
  const { domains, total, totalPages, search } = result;
  const t=translate(lang);
  const title=t('Yerleşik engel listesi','Built-in blocklist');
  const params = (p:number) => new URLSearchParams({ lang, page:String(p), search });
  const link = (p:number,name:string)=>`<a class="btn" href="/blocklist?${escHtml(params(p).toString())}">${name}</a>`;
  const html=page(lang,'/blocklist',title,`
<div class="grid"><span class="eyebrow">${CORE_BLOCKLIST_SIZE} · ${t('Alan adı','Domains')}</span><h1>${title}</h1>
<p class="lead">${t('Bu liste yalnızca yazılımla gelen alan adlarını gösterir. Etkin kurallar profile ve yönetici izinlerine göre değişebilir.',
      'Only built-in domains are public. Active filtering depends on the selected profile and personal rules.')}</p></div>
<section class="card grid">
<form class="row" method="get" action="/blocklist" style="align-items:end" role="search">
<input type="hidden" name="lang" value="${lang}">
<label class="grow">${t('Alan adı ara','Find a domain')}
<input type="search" id="searchInput" name="search" value="${escHtml(search)}" maxlength="253" spellcheck="false" autocomplete="off"></label>
<button class="primary">${t('Ara','Search')}</button>
${search ? `<a class="btn" href="/blocklist?lang=${lang}">${t('Temizle','Clear')}</a>` : ''}</form>
<div class="split"><b>${total} ${t('sonuç','results')}</b>
<div class="row">${t('Tümünü indir','Download all')} <a href="/blocklist.txt">TXT</a> <a href="/blocklist.json">JSON</a></div></div>
<div>${domains.map((domain,i)=>`<div class="item"><code id="d${i}">${escHtml(domain)}</code>
<div class="row"><span class="small" id="d${i}Status" role="status"></span><button data-copy="d${i}" aria-label="${t('Kopyala','Copy')} ${escHtml(domain)}">${t('Kopyala','Copy')}</button></div></div>`).join('')}</div>
<div class="split"><span>${t('Sayfa','Page')} ${result.page} / ${totalPages}</span><div class="row">
${result.page>1?link(result.page-1,t('← Önceki','← Previous')):''}
${result.page<totalPages?link(result.page+1,t('Sonraki →','Next →')):''}</div></div></section>`,
    copyScript(lang),'',params(result.page));
  return new Response(html,{headers:{
    'Content-Type':'text/html; charset=utf-8','Cache-Control':search?'no-store':CACHE_HEADER,
    'Vary':'Accept-Language','X-Blocklist-Count':String(CORE_BLOCKLIST_SIZE),
  }});
}

export function handleBlocklistPage(request:Request,url:URL):Response {
  const pageNumber=Math.max(1,Number.parseInt(url.searchParams.get('page') || '1',10) || 1);
  const search=(url.searchParams.get('search') || '').trim().slice(0,253);
  const result=getPage(pageNumber,search);
  if (url.searchParams.get('format') === 'json') return buildJsonResponse(result);
  return buildHtmlResponse(result,detectLang(url,request));
}

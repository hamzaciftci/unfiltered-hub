# UnfilteredHub v3 technical reference

[DNS API](#dns-api) · [Admin API](#admin-api) · [Storage](#storage-and-publication) · [Türkçe](#teknik-kılavuz) · [User guide](USAGE.md) · [Deployment](PRODUCTION_CHECKLIST.md)

This reference covers [the Worker on `main`](src/index.ts). Check the [v3.0.0 release notes](CHANGELOG.md#v300) when comparing an instance with a GitHub release.

## DNS API

| Request | Contract |
| --- | --- |
| `GET /dns-query?name=example.com&type=A&do=1&cd=0` | JSON. Type defaults to A. `do` requests DNSSEC data and `cd` controls the checking-disabled flag. |
| `GET /dns-query?dns=…` | One wire-format question encoded as unpadded Base64URL. Keep JSON fields out of this URL. |
| `POST /dns-query` | Raw DNS bytes, `Content-Type: application/dns-message`, up to 65,535 bytes. |
| `OPTIONS /dns-query` | Public CORS preflight. Admin calls are same-origin. |

The binary interface follows [RFC 8484](https://www.rfc-editor.org/rfc/rfc8484.html). JSON is a separate convenience interface. The following examples ask for the same A record, using the default local Wrangler address. Both can reach external resolvers.

```sh
curl -i 'http://localhost:8787/dns-query?name=example.com&type=A'
curl -sS -H 'Accept: application/dns-message' \
  'http://localhost:8787/dns-query?dns=AAABAAABAAAAAAAAB2V4YW1wbGUDY29tAAABAAE' \
  --output answer.bin
```

**Read HTTP and DNS status separately.** A local policy block returns NXDOMAIN (JSON `Status: 3`) with `X-Cache: BYPASS`. A provider can independently return NXDOMAIN. Use the authenticated rule check to identify a local match. HTTP 502 indicates that no compatible provider returned a usable answer.

### Resolution and caching

1. [The router](src/index.ts) checks the request, then runs abuse checks and domain policy before cache lookup. Personal allows take precedence over manual and custom blocks, focus windows, imported domains and the built-in list.
2. [The cache](src/cache.ts) separates JSON and wire responses. Eligible binary GET and POST requests can share answers. The Worker restores the client transaction ID and reduces record lifetimes. Positive answers have a 3,600-second ceiling. Negative answers require SOA data and have a 300-second ceiling. Lower TTLs, HTTP cache limits and response age can reduce these further.
3. [The resolver](src/resolver.ts) ranks compatible providers by latency and failure history. Cloudflare and Google accept both formats. Quad9 is wire-only here. `UPSTREAM` sets preference. With `UPSTREAM_STRICT="true"` an empty or incompatible selection leaves no fallback. Timeouts are three seconds per provider within a five-second overall budget. A failed question enters a five-second cooldown.

`DNS_PRIVACY` defaults to enabled and removes client subnet information from wire requests. `EXTENDED_ERRORS="true"` enables EDE 15 or 17 for compatible local blocks. The Worker relies on the upstream for DNSSEC validation.

### Public diagnostics

Check the [public Worker’s health](https://dns.unfilteredhub.workers.dev/health) and [resolver settings](https://dns.unfilteredhub.workers.dev/transparency?format=json) before sending a query. Neither endpoint performs a DNS lookup. The operator, Cloudflare and the selected resolver can process DNS queries. Use a sample name for testing.

```sh
base='https://dns.unfilteredhub.workers.dev'
curl -fsS "$base/health"
curl -fsS "$base/transparency?format=json"
curl -i "$base/dns-query?name=example.com&type=A"
```

Look for `"status": "ok"` and `"service": "unfilteredhub-doh"` in the health response. A resolver with `"json": null` in the transparency response supports only wire queries here. For the sample query, check for DNS `Status: 0` and an A record for `example.com` in `Answer`. See [device testing](USAGE.md#test-dns) for the limits of this check.

| GET path | What it answers |
| --- | --- |
| `/health` | HTTP service status, package version and selected resolvers. No DNS probe. |
| `/whoami?format=json` | Why the device's default DNS path remains unverified. Use the HTML page for a sample lookup. |
| `/transparency?format=json` | Provider capabilities, configuration and cache policy. |
| `/blocklist.txt` or `/blocklist.json` | Built-in domains only. Personal and imported lists stay private. |
| `/api/impact` | Optional daily totals. Public display requires `PUBLIC_STATS="true"`, enabled counting and available data. |

## Admin API

**Use the following routes only on your own Worker.** The public instance’s dashboard is reserved for its operator. `GET /admin/dashboard` always serves the sign-in page. To enable administration, follow the [admin dashboard steps](README.en.md#admin-dashboard). Authenticate API calls with `X-API-Key` or HMAC-SHA256. Never include the key in a URL. Missing or weak `ADMIN_KEY` configuration disables protected calls. See [security guidance](SECURITY.md) and [authentication tests](test/adminAuth.test.ts).

For HMAC, sign this UTF-8 string with `ADMIN_KEY`. Keep the exact query order and leading `?` when present. Hash the raw body bytes, or empty bytes for a bodyless request.

```text
METHOD:pathname+search:timestamp:nonce:sha256(body)
```

Use the uppercase method, `X-Timestamp` as ten-digit Unix seconds within five minutes and a unique `X-Nonce` matching `[A-Za-z0-9_-]{16,64}`. Encode the body digest and `X-Signature` as lowercase hexadecimal. Replay checks are per isolate. Admin body limits are 1 MiB, or 8 MiB for rule imports.

| Method and route | Purpose |
| --- | --- |
| `GET /admin/stats` | List sizes, UTC counters, weekly history and available resolver latency. |
| `GET /admin/rules` | Read `revision`, `published`, coordination state, undo availability, policy and sources. |
| `POST /admin/rules/explain` | Evaluate `{"domain":"img.shop.example"}` without a DNS lookup. |
| `GET /admin/blocklist?list=allow&limit=100` | Read `block`, `allow` or `import` pages. Pass the returned `cursor` until it is null. |
| `POST /admin/rules/preview` | Preview an add or remove operation against sample names. |
| `POST /admin/blocklist` or `DELETE /admin/blocklist` | Add or remove personal rules. Send `list`, `domains` and the reviewed `revision`. |
| `POST /admin/blocklist/refresh` | Refresh the handling isolate's rule cache. |
| `POST /admin/rules/compare` | Preview a profile and focus schedule against `samples`. |
| `POST /admin/rules/config` | Save configuration with the current revision. |
| `POST /admin/rules/import` | Preview both sources. Publication requires explicit application and the reviewed revision. |
| `POST /admin/rules/undo` | Restore the preceding state as a new revision. |

For example, send this JSON body to `POST /admin/rules/preview`. Substitute the current revision for `4`. On HTTP 409, read the current state and preview again.

```json
{
  "revision": 4,
  "action": "add",
  "list": "allow",
  "domains": ["img.shop.example"],
  "samples": ["shop.example", "img.shop.example", "cdn.img.shop.example"]
}
```

## Storage and publication

- **No bindings** · The built-in policy and DNS forwarding work independently of KV. With `BLOCKLIST` KV alone, use a single editor to avoid competing writes.
- **Rules** · Add `RULE_STORE` with KV for versioned edits, profiles, schedules, imports and undo. SQLite keeps the latest two revisions. `revision` tracks a saved change and `published` tracks publication to KV. Existing isolates can retain a prior snapshot for about five minutes. KV propagation and client caches can extend this delay.
- **Statistics** · Adding `STATS_STORE` to KV deduplicates daily counter batches. Isolates can lose unflushed counts. KV-only updates can overlap. Daily KV records expire after eight days. `STATS_ENABLED="false"` stops new counts and public display.
- **Migration** · Back up the active snapshot, check migration tags and stop legacy writers before switching. Review [binding examples](wrangler.toml) and the [production checklist](PRODUCTION_CHECKLIST.md).

## Teknik kılavuz

Cihaz kurulumu ve günlük kullanım için [USAGE.md](USAGE.md), hesap ve dağıtım kontrolleri için [PRODUCTION_CHECKLIST.md](PRODUCTION_CHECKLIST.md) dosyasını okuyun. Bu belge `main` dalındaki kodu açıklar. [v3.0.0 sürüm notlarını](CHANGELOG.md#sürüm-300) inceleyin. Genel sunucunun [durumunu](https://dns.unfilteredhub.workers.dev/health) ve [sağlayıcı ayarlarını](https://dns.unfilteredhub.workers.dev/transparency?lang=tr) DNS sorgusu göndermeden kontrol edebilirsiniz. [Örnek API çağrıları](#public-diagnostics) yalnızca son adımda `example.com` için sorgu gönderir.

## Yerel geliştirme

Node.js `^22.19.0 || >=24.0.0`, npm 10+ ve kilitli bağımlılıkları kullanın.

```sh
npm ci --ignore-scripts
npm run check
npx playwright install chromium
npm run test:browser
```

| Komut | İşlev |
| --- | --- |
| `npm run typecheck` | `src` altında TypeScript tür denetimi |
| `npm test` | Node üzerinde Vitest. Sağlayıcı yanıtları taklit edilir. Sayaç testlerinde `node:sqlite` kullanılır. |
| `npm run build` | Wrangler dry-run ile `dist/index.js` üretimi |
| `npm run test:worker` | Derlenmiş paketi yerel Miniflare üzerinde sınar. Önce build gerekir. |
| `npm run check` | Sırayla tür denetimi, Vitest, build ve Worker testleri |
| `npm run test:browser` | Derlenmiş paketle Playwright ve yerel Worker. Chromium gerekir. |
| `npm run dev` | Yerel Wrangler sunucusu. Normal DNS çözümlemesi dış sağlayıcılara gidebilir. |

`src/index.ts` Worker giriş noktasıdır. `/health` sürümü `package.json` üzerinden alır. `/transparency?format=json` hizmet ayarlarını ve sağlayıcı yeteneklerini gösterir. `/health` çağrısı sağlayıcıları sınamaz. `/whoami?format=json` cihazın DNS yolunu `unverified` ve `using_unfilteredhub` alanını `null` döndürür.

## Yapılandırma

`wrangler.toml` içindeki metin değişkenlerinde `"true"` ve `"false"` kullanılır. Gizli anahtarı repoya veya bu dosyaya yazmayın.

| Ad | Varsayılan ve etkisi |
| --- | --- |
| `UPSTREAM` | Öncelik sırası `cloudflare,google,quad9`. Örnek tercih `google,cloudflare`. |
| `UPSTREAM_STRICT` | Kapalı. Açılınca yalnızca `UPSTREAM` içinde adı geçen bilinen sağlayıcılar seçilir. Boş veya uyumsuz aday listesi dışarıya istek göndermeden çözümlemeyi durdurur. |
| `DNS_PRIVACY` | Açık. İkili istekteki EDNS Client Subnet (ECS) kaldırılır. Google JSON sorgusunda `edns_client_subnet=0.0.0.0/0` istenir. |
| `EXTENDED_ERRORS` | Kapalı. Açılınca yerel engeller için EDNS istemcilerine EDE eklenir. |
| `PUBLIC_STATS` | Kapalı. Açılınca KV’deki günlük toplu veriler `/api/impact` ve ana sayfada kullanılabilir. |
| `STATS_ENABLED` | Açık. `"false"` seçildiğinde yeni DNS sayımları ile herkese açık istatistik gösterimi durur. Kurallar çalışmayı sürdürür. Önceden planlanan kayıtlar tamamlanabilir. |
| `ADMIN_KEY` | Secret. Eksik veya zayıf olduğunda korunan yönetim istekleri 503 döner. Yerel geliştirmede `.dev.vars` kullanılır. |
| `ADMIN_ALLOWED_IPS` | İsteğe bağlı, virgülle ayrılmış tam adresler. Yönetim kısıtı `CF-Connecting-IP` üzerinden uygulanır. |
| `BLOCKLIST` | KV namespace. Dinamik kural görüntüsü ve günlük sayaçları tutar. |
| `RULE_STORE` | SQLite Durable Object, `RuleStore`. `BLOCKLIST` ile sürümlü yazma, içe aktarma ve geri alma sağlar. |
| `RULE_SEED_SHA256` | İlk kurulum için isteğe bağlı bütünlük denetimi. Önceki KV değerinin satır sonları dahil tam UTF-8 içeriğinin SHA-256 hex özeti kullanılır. Geçiş adımları için [yayın kontrol listesine](PRODUCTION_CHECKLIST.md) bakın. |
| `STATS_STORE` | SQLite Durable Object, `StatsStore`. Sayaç paketlerini tekilleştirir ve sonuçları `BLOCKLIST` bağlantısına aktarır. |
| `ADMIN_LIMITER` | İsteğe bağlı ek yönetim sınırı. Yerel okuma, yazma ve hatalı giriş sayaçları ayrı çalışır. |

Yalnızca temel DNS için KV, Durable Object veya yönetici anahtarı gerekmez. SQLite sınıfları için bağlama ve migration örnekleri `wrangler.toml` içindedir. Var olan kurulumu güncellerken önce etkin migration geçmişini ve kural yedeğini kontrol edin.

## DNS yolu

1. `index.ts` yöntemi ve istek biçimini ayırır. `dnsJson.ts` ve `dnsWire.ts` soruyu doğrular.
2. `abuse.ts` IP başına yerel sayaçları ve sorgu türünü denetler. ANY, CHAOS veya büyük TXT için REFUSED üretilebilir. Dakikada 200 sorgu sınırının aşılması veya üç şüpheli sorgu beş dakikalık sınıra yol açar. Bu sayılar Worker süreci başınadır.
3. `blocker.ts` ve `policy.ts` alan adını ve üst alanları değerlendirir. Yerel engelde NXDOMAIN üretilir. Önbelleğe ve üst sağlayıcıya gidilmez.
4. `cache.ts` Cloudflare Cache API üzerinde biçim ve politika ile uyumlu yanıtı arar. İsabette işlem kimliği ve kalan süreler güncellenir.
5. `resolver.ts` uyumlu adayları sırayla dener. Yanıt doğrulanır. Uygun yanıtın saklanması ve günlük sayım `ctx.waitUntil` üzerinden yürütülür.

| İstek | Biçim |
| --- | --- |
| `GET /dns-query?name=example.com&type=A&do=1&cd=0` | JSON. Varsayılan tür A. `do` DNSSEC verisi ister, `cd` üst sağlayıcıya doğrulama tercihinin iletilmesini sağlar. |
| `GET /dns-query?dns=…` | Dolgusuz Base64URL ile kodlanmış tek DNS sorusu |
| `POST /dns-query` | Ham DNS iletisi. `Content-Type: application/dns-message`, en fazla 65.535 bayt |
| `OPTIONS /dns-query` | Herkese açık DoH için CORS ön isteği |

İkili ileti [RFC 8484](https://www.rfc-editor.org/rfc/rfc8484.html) biçimindedir. JSON, sağlayıcıya özgü ayrı bir arayüzdür. Worker DNSSEC imzasını kendisi doğrulamaz. İkili soruda standart sorgu ve en çok bir EDNS0 OPT kabul edilir. Geçersiz biçim üst sağlayıcıya aktarılmaz.

### Sağlayıcı seçimi

| Sağlayıcı | JSON GET | İkili GET ve POST |
| --- | --- | --- |
| [Cloudflare](https://developers.cloudflare.com/1.1.1.1/encryption/dns-over-https/make-api-requests/dns-json/) | `https://cloudflare-dns.com/dns-query` | `https://cloudflare-dns.com/dns-query` |
| [Google](https://developers.google.com/speed/public-dns/docs/doh) | `https://dns.google/resolve` | `https://dns.google/dns-query` |
| [Quad9](https://docs.quad9.net/services/) | Aday listesinden çıkarılır | `https://dns.quad9.net/dns-query` |

Sıkı seçim kapalıyken adı yazılmamış sağlayıcılar listenin sonuna eklenir. Sıralamada başarı gecikmesinin üstel ortalaması ve hata oranı kullanılır. Puan `0.7 × gecikme + 300 × hata oranı` olarak hesaplanır. Düşük puan önce denenir. Eşitlikte yapılandırmadaki öncelik kullanılır. Yerel ölçüm penceresi 10 dakikadır.

Sağlayıcı başına en çok üç saniye ve tüm denemeler için beş saniye ayrılır. Süreye gövde okuması dahildir. Yönlendirme izlenmez. Hatalı HTTP durumu, geçersiz içerik türü, soru uyuşmazlığı, eksik veya bozuk gövde ve SERVFAIL başka bir uyumlu adayın denenmesine neden olabilir. Geçerli NXDOMAIN çözümleme sonucudur ve tekrar gönderilmez. Bütün adaylar başarısız olursa HTTP 502 döner. Aynı soru ve ayarlar için beş saniyelik ayrı bir bekleme uygulanır. Bu süreç içi bekleme listesi en çok 1.024 anahtar tutar.

### TTL, EDNS ve gizlilik

- Pozitif yanıtlar en çok 3.600 saniye, negatif yanıtlar en çok 300 saniye saklanır. Daha kısa kayıt süresi veya HTTP önbellek sınırı geçerlidir. `Age` düşülür. TTL 10 ve `Age: 4` için en çok altı saniye kalır. Sıfır süreli yanıt paylaşılmaz.
- NXDOMAIN veya istenen türü içermeyen yanıt için Authority bölümünde SOA gerekir. SOA TTL ve MINIMUM değerlerinden küçüğü üst sınırdır. SOA taşımayan negatif yanıt saklanmaz. [RFC 8484 bölüm 5.1](https://www.rfc-editor.org/rfc/rfc8484.html#section-5.1) ve [RFC 2308 bölüm 5](https://www.rfc-editor.org/rfc/rfc2308.html#section-5) bu kuralları açıklar.
- JSON ile ikili yanıtlar ayrı tutulur. İkili GET ve POST aynı sorunun önbelleğini paylaşabilir. Anahtarda sağlayıcı listesi, gizlilik tercihi, ad, tür, DO ve CD bulunur. İkili sorguda sınıf, EDNS ve başlık bayrakları da dikkate alınır. İstemci seçenekli sorgu ve OPT kaydı içeren ikili yanıt paylaşılmaz. [RFC 6891](https://www.rfc-editor.org/rfc/rfc6891.html#section-6.1)
- `EXTENDED_ERRORS="true"` iken EDNS destekli sorgularda yerleşik veya içe aktarılan engel EDE 15, kişisel veya odak engeli EDE 17 alır. Özel kural metni eklenmez. Gerçek NXDOMAIN yanıtına yerel EDE eklenmez. [RFC 8914](https://www.rfc-editor.org/rfc/rfc8914.html#section-4.16)
- Üst sağlayıcıdan çözülen veya önbellekten dönen yanıtlarda `X-Resolver`, `X-Resolver-Score`, `X-Cache`, `X-Cache-TTL` ve `X-Abuse-Flag` tanı başlıkları bulunur. Yerel engelde `X-Cache: BYPASS` kullanılır. Skor milisaniye ölçümü değildir.

## Yönetim API’si

Yönetim çağrılarını yalnızca kendi Worker’ınızda yapın. Genel sunucunun paneli yalnızca işletmeciye açıktır. `GET /admin/dashboard` her zaman giriş ekranını gösterir. Yönetimi etkinleştirmek için [README’deki adımları](README.md#yönetim-paneli) izleyin. Panel kullanıcının anahtarını sayfa belleğinde tutar. `admin.ts` yönetim API çağrılarını `adminAuth.ts` ile doğrular. Örneklerdeki alan adları ve sürüm numaraları temsilidir.

### HMAC ve istek doğrulama

`X-API-Key` başlığı kullanın veya HMAC-SHA256 ile imzalayın. Anahtarı URL’ye eklemeyin. HMAC için aşağıdaki alanları UTF-8 metinde iki nokta karakteriyle araya boşluk koymadan birleştirin.

```text
METHOD:pathname+search:timestamp:nonce:sha256(body)
```

- HTTP yöntemini büyük harfle yazın. `pathname+search` tam yolu ve varsa `?` işaretiyle başlayan sorgu dizisini, parametre sırasını koruyarak içerir.
- `X-Timestamp` on basamaklı Unix saniyesidir. Saat farkı en çok beş dakika olabilir.
- `X-Nonce` her istekte benzersiz, 16–64 karakterli `[A-Za-z0-9_-]` dizisidir. Tekrar denetimi çalışan Worker sürecine özgüdür.
- Gönderilen gövdenin ham baytlarının SHA-256 özetini küçük harfli hex biçimine çevirin. Gövdesiz istekte boş bayt dizisini özetleyin.
- Birleştirilen metni `ADMIN_KEY` ile HMAC-SHA256 kullanarak imzalayın. `X-Signature` 64 küçük harfli hex karakteridir. İmzadan sonra JSON gövdesini yeniden biçimlendirmeyin.

### Uç noktalar

| Yöntem ve yol | Girdi ve sonuç |
| --- | --- |
| `GET /admin/stats` | Liste boyutları, `queries.today`, `queries.weekly` ve varsa ölçülmüş gecikme |
| `GET /admin/rules` | `revision`, `published`, `coordinated`, `canUndo`, profil, odak, sonraki geçiş ve kaynaklar |
| `POST /admin/rules/explain` | `{"domain":"img.shop.example"}` için karar, kaynak, eşleşen üst alan, öncelik ve sürüm |
| `GET /admin/blocklist?list=allow&limit=100` | `block`, `allow` veya `import` listesinden sayfa. Dönen `cursor` sonraki isteğe aktarılır. |
| `POST /admin/rules/preview` | Kişisel ekleme veya kaldırmayı örnekler üzerinde hesaplar. Yazma yapmaz. |
| `POST /admin/blocklist` | `list`, `domains` ve tercihen `revision` ile kişisel engel veya izin ekler. |
| `DELETE /admin/blocklist` | Aynı gövdeyle belirtilen kişisel kuralları kaldırır. |
| `POST /admin/blocklist/refresh` | Yalnızca isteğe bakan Worker sürecinin kural belleğini yeniler. |
| `POST /admin/rules/compare` | Aday profil veya odak ayarını `samples` içinde verilen örneklerle karşılaştırır. |
| `POST /admin/rules/config` | Güncel `revision` ile profil, özel liste veya odak ayarını kaydeder. |
| `POST /admin/rules/import` | İki kaynağı önizler. `apply: true` ve geçerli sürümle içe aktarılan katmanı değiştirir. |
| `POST /admin/rules/undo` | Güncel `revision` ile bir önceki durumu yeni sürüm olarak kaydeder. |

`config`, `import` ve `undo` için `RULE_STORE` ile `BLOCKLIST` gerekir. İçe aktarılan katman kişisel liste API’sinden değiştirilemez. Alan adlarında ASCII veya Punycode kullanın. Kişisel kural hedefin tüm alt alanlarını kapsar.

Örnek önizleme gövdesi aşağıdadır. Onaydan sonra `POST /admin/blocklist` için yalnızca `revision`, `list` ve `domains` gönderin. 409 durumunda sürümü yeniden okuyup farkı hesaplayın.

```json
{
  "revision": 4,
  "action": "add",
  "list": "allow",
  "domains": ["img.shop.example"],
  "samples": ["shop.example", "img.shop.example", "cdn.img.shop.example"]
}
```

Örnek profil ve odak karşılaştırması pazartesiden cumaya 22.00’de başlayan ve ertesi gün 07.00’de biten aralıklar tanımlar. `days` için pazar 0, cumartesi 6’dır. `pausedUntil` Unix milisaniyesidir. `0` duraklamayı kaldırır. En çok 16 aralık ve aralık başına 100 alan kullanılabilir. Kaydetmek için `samples` yerine güncel `revision` gönderin.

```json
{
  "profile": "custom",
  "custom": {"core": true, "imported": true, "domains": ["ads.example"]},
  "focus": {
    "enabled": true,
    "timeZone": "Europe/Istanbul",
    "pausedUntil": 0,
    "windows": [
      {"days": [1, 2, 3, 4, 5], "start": "22:00", "end": "07:00", "domains": ["video.example"]}
    ]
  },
  "samples": ["video.example", "ads.example"]
}
```

## Kural yaşam döngüsü

`policy.ts` izin → kişisel ve özel engel → etkin odak → içe aktarılan liste → yerleşik liste sırasını uygular. `balanced` temel iki listeyi kullanır. `strict` ek yerleşik kurallar uygular. `custom` profilinde bu listeler ayrı ayrı kapatılabilir. Kişisel izinler ve engeller her profilde korunur.

`RuleStore` mevcut KV görüntüsünü ilk açılışta okur. Eski satır biçimindeki engeller kişisel sayılır. `@` ile başlayan satırlar izindir. SQLite son iki sürümü tutar. Kişisel değişiklikler aynı içe aktarım verisini paylaşabilir. Kaydın tamamlanmasıyla tüm cihazların yeni kurala geçmesi farklı zamanlardadır.

1. Yönetim ekranı son kaydı `revision` olarak görür.
2. Alarm, `bl:snapshot:v1` anahtarına SHA-256 bütünlük özeti içeren tam görüntü yazar. Başarılı yazımla `published` ilerler.
3. DNS tarafı derlenen görüntüyü Worker sürecinde yaklaşık beş dakika tutar. Yeni görüntü bozuk veya eski olduğunda varsa son geçerli kurallar kullanılmaya devam eder. Soğuk başlangıçta KV okunamazsa yerleşik varsayılanlar kullanılır.
4. KV yayılımı, daha önceki cihaz önbellekleri ve arka planda yenileme ek gecikme yaratabilir. Kural kararı Worker’ın DNS önbelleğinden önce verilir.

### Liste içe aktarma

`scripts/import-blocklist.ts` iki yerel dosya okur. `src/listImport.ts` Hosts satırlarını ve basit `||domain^` kurallarını ayıklar. Yol, istisna, joker ve değiştirici içeren AdGuard kuralları tüm alanı kapsayan engele dönüştürülmez. Dosya içeriğinin SHA-256 özeti, son değişiklik zamanı, lisans, sayılar ve atlanan örnekler denetlenebilir.

```sh
npm run import -- --hosts hosts.txt --adguard filter.txt
npm run import -- --hosts hosts.txt --adguard filter.txt --url https://dns.example
```

İlk çağrı çevrimdışı rapor üretir. İkincisi `ADMIN_KEY` ortam değişkeni ile belirtilen Worker’ın güncel sürümüne karşı önizleme yapar. Sadece size ait doğrulanmış HTTPS kök adresini kullanın. Araç yönlendirme takip etmez.

Uygulama için aynı dosyalarla ve aynı seçeneklerle `--apply --revision N` ekleyin. `N` önizlemedeki sürüm olmalıdır. `--hosts-license` ve `--adguard-license` ile doğrulanmış lisans adlarını belirtin. Yeni alan sayısı öncekinin %75’inin altına düşüyorsa silinen örnekleri kontrol edin. Yalnızca beklenen daralmada `--confirm-shrink` ekleyin. Eksik veya boş kaynak kabul edilmez. Yayın çıktısında `queued` görülürse `published` değerini ayrıca izleyin.

Dosya başına 64 MiB ve kaynak başına 500.000 alan sınırı vardır. Birleştirilmiş alan metninin bütçesi 1.900.000 bayttır. `--max-per-source` açıkça verilirse kaynaklar belirtilen sayıda alanla sınırlandırılabilir. Azaltılmış kapsamı yeniden önizleyin.

## İstatistiklerin tutarlılığı

`stats.ts` günlük UTC sayaçlarını Worker belleğinde tutar. İlk istek aktarım saatini başlatır. Beş dakika geçtikten sonraki istek bekleyen paketleri gönderir. Gün değiştiğinde önceki kayıtlar ait oldukları UTC gününde kalır. Kayıt alanları `total`, `blocked`, `cached`, `abused`, `failed`, `date` ve `lastFlushAt` değerleridir.

`StatsStore` etkinse SQLite paket kimliğini ve günlük sayımı tek işlemde yazar. Alındı yanıtı kaybolursa aynı paket kimliği yeniden gönderilir. Sonraki olaylar ayrı pakette kalır. KV kopyası `stats:YYYY-MM-DD` anahtarına yazılır. İlk alarm yaklaşık bir saniye sonraya, sonraki yazımlar gün başına en az beş dakika arayla planlanır. KV yazma hatasında sonraki alarm tekrar dener. Günlük KV kaydı sekiz günlük saklama süresine sahiptir.

Tek başına KV kullanıldığında eşzamanlı Worker süreçlerinin güncellemeleri çakışabilir. Her iki modelde de kısa ömürlü süreçler aktarılmamış sayımları kaybedebilir. Sayılar yaklaşık kabul edilmelidir. Sayaç paketlerinde alan adı, IP veya sorgu gövdesi bulunmaz. DNS önbelleği ve platform günlükleri ayrı konulardır. [Güvenlik kılavuzu](SECURITY.md)

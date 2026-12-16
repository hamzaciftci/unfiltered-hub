<div align="center">

<img src="assets/banner.svg" alt="UnfilteredHub — Cloudflare Workers üzerinde kendi DNS-over-HTTPS sunucun" width="100%">

<br>

[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![CI](https://github.com/hamzaciftci/unfiltered-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/hamzaciftci/unfiltered-hub/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![Node.js 22.19 or 24+](https://img.shields.io/badge/Node.js-22.19%20or%2024%2B-339933?logo=node.js&logoColor=white)](package.json)
[![RFC 8484](https://img.shields.io/badge/RFC-8484-5865F2)](https://datatracker.ietf.org/doc/html/rfc8484)
[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-blue)](LICENSE)

[English](README.md) · **Türkçe**

[Hızlı başlangıç](#hızlı-başlangıç) · [Özellikler](#özellikler) · [Bütçe](#cloudflare-ücretsiz-katman-bütçesi) · [Güvenlik](#güvenlik-modeli) · [Mimari](#mimari) · [Belgeler](#belgeler)

</div>

---


**UnfilteredHub 3.0.0**, Cloudflare Workers üzerinde çalışan kişisel bir DNS-over-HTTPS (DoH) vekilidir. Cihazınızı kurabilir, bir alanın neden engellendiğini inceleyebilir ve istisna tanımlamadan önce etkisini görebilirsiniz. Worker, yerleşik listeyle veritabanı olmadan da DNS hizmeti sunar.

## Hızlı başlangıç

Node.js `^22.19.0 || >=24.0.0` ve npm 10 veya üstünü kullanın. Yerel kontroller için Cloudflare hesabı gerekmez.

```bash
git clone https://github.com/hamzaciftci/unfiltered-hub.git
cd unfiltered-hub
npm ci --ignore-scripts
npm run check
npx playwright install chromium
npm run test:browser
npm run dev
```

`npm run check` sırasıyla TypeScript kontrolünü, Vitest testlerini, yayın yapmayan Worker derlemesini ve Miniflare entegrasyon testlerini çalıştırır. Tarayıcı testleri bu derlemeyi kullanır. Wrangler’ın gösterdiği adresi açın. `/health` uç noktası HTTP işleyicisini kontrol eder. `/whoami` sayfasından örnek bir DNS isteği gönderebilirsiniz. Geçerli bir yanıt yalnızca o isteği doğrular. Cihazın varsayılan DNS yolu doğrulanmamış kalır.

### Cihaz bağlama

HTTPS ile çalışan Worker’ınızda `/setup` sayfasını açın. Cihazınızı veya tarayıcınızı seçin, sunucu adını doğrulayın ve oluşturulan adresi inceleyin. Önce eski DNS ayarlarınızı not edin.

- **Apple** · İmzasız `.mobileconfig` profilini yüklemeden önce kontrol edin. Önceki ayara dönmek için profili kaldırın.
- **Android** · Intra gibi özel DoH adresi kabul eden bir uygulama kullanın. Android’in Özel DNS alanı DoT sunucusu bekler. Worker HTTPS sunar. JSON yapılandırması ve DNS Stamp aynı filtreli adresi belirtir.
- **Tarayıcılar ve Windows** · Chrome, Edge veya Firefox’ta özel Güvenli DNS sağlayıcısı seçin. Bu ayar yalnızca ilgili tarayıcıyı kapsar.
- **QR kodu** · Kod yalnızca HTTPS adresini içerir. Taratmak DNS ayarlarını değiştirmez.

### Kendi Worker’ınızı yayımlama

Hedef hesabı, [wrangler.toml](wrangler.toml) içindeki bağlantıları ve kalan kotaları doğrulayın. [Yayın kontrol listesini](PRODUCTION_CHECKLIST.md) inceleyin. Aşağıdaki komutları yalnızca o hesaba yayın yapacağınız zaman çalıştırın.

```bash
npx wrangler login
npx wrangler whoami
npm run deploy
```

`dns.example.com` yerine size ait gerçek HTTPS alan adını kullanın. Örneğin `https://dns.example.com/dns-query?name=example.com&type=A` adresi, uyumlu sağlayıcı varsa DNS JSON yanıtı döndürür. GET isteğinde sorgu URL’de görünür. İstemciniz destekliyorsa ikili POST yöntemini tercih edin.

## Özellikler

| Adres | İşlev |
|---|---|
| `/dns-query` | [RFC 8484](https://www.rfc-editor.org/rfc/rfc8484) ikili DNS sorgusu için GET `?dns=` veya POST `application/dns-message`, JSON sorgusu için GET `?name=&type=` |
| `/setup` | Tek bir alan adından Apple profili, Android yapılandırması, DNS Stamp ve QR kodu üretimi |
| `/whoami` | HTTP erişimi, örnek DNS yanıtı ve cihaz doğrulamasının sınırları. `?format=json` desteği |
| `/blocklist` | Yerleşik alan adlarında arama, sayfalama, `/blocklist.txt` ve `/blocklist.json` dosyaları. Kişisel kurallar gizli kalır |
| `/transparency` | Derleme bilgisi, sağlayıcı sırası, puanlar ve önbellek politikası. `?format=json` desteği |
| `/admin/dashboard` | Oturum açma, UTC sayaçları, karar inceleme, kural yönetimi ve profil karşılaştırma |
| `/api/impact` | Herkese açık sayaçlar varsayılan olarak kapalıdır. Kapalıysa veya veri yoksa `{"available":false}` döner |

### Depolama ve kural yönetimi

| Yapılandırma | Kullanılabilen işlevler |
|---|---|
| Ek bağlantı yok | Yerleşik filtre, bellek içi sınırlar, Cache API, DNS çözümleme, genel bilgiler ve kurulum |
| `BLOCKLIST` KV | Kişisel izin ve engeller, bellekte tutulan liste, yaklaşık günlük istatistikler. Eski modda aynı anda tek kişi düzenleme yapmalı |
| KV + `RULE_STORE` | Sürüm denetimi, yayın sırası, içe aktarma, profiller, zamanlama ve geri alma için SQLite Durable Object |
| KV + `STATS_STORE` | Günlük sayaç paketlerinin tekrar sayılmasını önleyen ve KV yazmalarını koordine eden SQLite Durable Object |

Mevcut kurulumda önce etkin listeyi yedekleyin ve migration etiketlerini inceleyin. [wrangler.toml](wrangler.toml) isteğe bağlı bağlantılarla SQLite geçişini birlikte örnekler. Eski listedeki kayıtlar kişisel kural olarak korunur. Kurulum için [USAGE.md](USAGE.md), API ve depolama modeli için [DOCS.md](DOCS.md) dosyasına bakın.

1. **Kural denetimi** bölümüne `img.shop.example` gibi bir alan girin. Sunucu, DNS sağlayıcısına sorgu göndermeden eşleşen üst alanı, kaynağı ve önceliği gösterir.
2. Gereken en dar alanda izni veya engeli önizleyin. Kural tüm alt alanları kapsar. Kişisel izinler önceliklidir. Ardından elle girilen engeller, odak saatleri, içe aktarılan kurallar ve yerleşik liste gelir. İzin verilen bir alan üst sağlayıcıda yine çözümlenemeyebilir.
3. Önceki ve önerilen kararları karşılaştırıp onaylayın. Sürüm çakışırsa yenileyip tekrar önizleyin. `RULE_STORE` açıkken son değişikliği geri alabilirsiniz. Yayın sırası, KV yayılımı ve cihaz önbelleği görünür sonucu geciktirebilir.
4. **Profiller ve odak** bölümünde Dengeli, Sıkı ve Özel profilleri aynı örneklerle karşılaştırın. Sıkı profil, Dengeli’ye altı alan ekler. Özel profilde yerleşik ve içe aktarılmış listeleri seçip ek engeller tanımlayabilirsiniz. `/dns-query` için tek profil etkindir. Profil değişince kişisel kurallar korunur.
5. Odak saatleri varsayılan olarak kapalıdır. Saat dilimini, başlangıç günlerini, saatleri ve alanları seçin. Bitiş saati daha erkense aralık ertesi güne taşar. Kaydetmeden önce o andaki etkiyi önizleyin. Panel sıradaki geçişi gösterir ve 15 veya 60 dakika duraklatma sunar.

### İçe aktarılan listeleri yenileme

Kullanım izniniz olan yerel dosyalarla çevrimdışı önizleme yapın.

```bash
npm run import -- --hosts hosts.txt --adguard filter.txt
```

Bu komut boş listeyle karşılaştırma yapar, boyutları ve atlanan satırları bildirir. Mevcut kurulumla farkları görmek için kimlik doğrulamalı önizlemeyi kullanın. Yayın için lisans bilgileri, incelenmiş sürüm ve açık uygulama seçeneği gerekir. %25’ten fazla küçülme ayrıca onay ister. Yayın öncesinde [USAGE.md](USAGE.md) ve [DOCS.md](DOCS.md) dosyalarını inceleyin. KV’deki etkin listenin doğrudan üzerine yazmayın.

## Mimari

```text
Cihaz → HTTPS Worker → doğrulama → kötüye kullanım denetimi → alan kuralları
    ├─ Engel → yerel NXDOMAIN
    ├─ Önbellek isabeti → kalan TTL ile yanıt
    └─ Önbellek ıskası → uyumlu sağlayıcı → doğrulama → yanıt ve uygun kayıtların önbelleğe alınması

Yönetim → RuleStore → KV’de sürümlü liste → Worker belleğinde kurallar
UTC sayaçları → isteğe bağlı StatsStore → KV → yönetici paneli
```

- **Sağlayıcılar** · Cloudflare ve Google bu uygulamada hem JSON hem ikili DNS destekler. Google JSON yolu `/resolve` şeklindedir. Quad9 yalnızca ikili sorgularda kullanılır. Uyarlanabilir sıralama gecikme ve hata geçmişini dikkate alır. `UPSTREAM` tercih sırasını belirler. `UPSTREAM_STRICT="true"` etkinse uyumlu sağlayıcıları açıkça tanımlayın. Liste boşsa veya biçimle uyumsuzsa yedek sağlayıcı kullanılmaz.
- **Önbellek** · Kurallar önbellek erişiminden önce değerlendirilir. Olumlu kayıtların üst sınırı 3.600 saniyedir. Olumsuz kayıtlarda SOA bilgisi gerekir ve üst sınır 300 saniyedir. TTL ve HTTP yanıtının yaşı her iki süreyi de sıfıra indirebilir. SERVFAIL yanıtı DNS kaydı olarak önbellekten sunulmaz. Geçici arıza sırasında kısa bir bekleme, art arda sağlayıcı çağrılarını sınırlar.
- **Protokol** · İkili yanıttaki işlem kimliği sorguyu yapan istemciye aittir. Önbellek anahtarları DO/CD bayraklarını ve sağlayıcı politikasını içerir. Özel EDNS seçenekleri ve OPT içeren yanıtlar ortak önbellekten tekrar kullanılmaz. `DNS_PRIVACY="true"` istemci alt ağı bilgisini kaldırır. DNSSEC doğrulaması üst sağlayıcıya bağlıdır.
- **Yerel engeller** · Engellenen sorgu NXDOMAIN döndürür. `EXTENDED_ERRORS="true"` uyumlu EDNS istemcilerine kişisel kural metnini paylaşmadan EDE 15 veya 17 iletir.

| Kaynak dosyalar | Sorumluluk |
|---|---|
| `src/index.ts`, `dnsJson.ts`, `dnsWire.ts`, `resolver.ts`, `cache.ts` | İstekler, protokol kontrolleri, sağlayıcı seçimi ve önbellek süresi |
| `blocklist.ts`, `blocker.ts`, `policy.ts`, `listImport.ts`, `ruleStore.ts` | Alan kuralları, liste biçimleri, odak, yayın ve geri alma |
| `abuse.ts`, `admin.ts`, `adminAuth.ts`, `rateLimiter.ts` | DNS sınırları, API, yönetici erişimi ve istek sınırları |
| `stats.ts`, `statsStore.ts`, `impactWidget.ts` | Günlük sayılar ve isteğe bağlı genel özet |
| `ui*.ts`, `landing.ts`, `dashboard.ts`, `setup.ts`, `*-profile.ts` | Ortak ekranlar, yönetim, kurulum ve profiller |
| `whoami.ts`, `transparency.ts`, `blocklistViewer.ts` | Tanılama ve genel politika bilgileri |

## Güvenlik modeli

DoH, cihaz ile Worker ve Worker ile sağlayıcı arasındaki bağlantıları şifreler. Cloudflare ve seçilen üst sağlayıcı DNS verilerini işleyebilir. Bağlandığınız IP adresleri ağda görünür. DNS filtresi, aynı alan adından gelen reklamlarla asıl içeriği ayıramaz ve VPN işlevi görmez.

- Uygulama tek tek sorgu geçmişi tutmadan toplu sayaçlar üretir. Repodaki yapılandırmada Worker günlükleri ve izleri kapalıdır. Hesap ayarlarını, ara sunucuları, üst sağlayıcı günlüklerini ve istemci geçmişini ayrıca değerlendirin. `PUBLIC_STATS="true"` yalnızca günlük toplamları herkese açmak istiyorsanız kullanılmalı.
- Güçlü ve rastgele bir `ADMIN_KEY` değerini `npx wrangler secret put ADMIN_KEY` ile tanımlayın. Yerelde `.dev.vars.example` dosyasını Git’in yok saydığı `.dev.vars` dosyasına kopyalayın. Anahtarı URL’ye veya izlenen dosyaya koymayın. Anahtar eksikse, 16 karakterden kısaysa veya bilinen zayıf değerlerden biriyse yönetim kapalı kalır.
- Panel anahtarı yalnızca sayfa belleğinde tutar ve `X-API-Key` başlığında gönderir. Yenilemede veya 15 dakika hareketsizlikte oturum kapanır. `ADMIN_ALLOWED_IPS` erişimi isteğe bağlı sınırlar. HMAC istemcileri [DOCS.md](DOCS.md) içindeki güncel zaman damgası, nonce ve gövdeye bağlı imza biçimini kullanmalıdır. Tekrar denetimleri Worker süreciyle sınırlıdır.
- DNS sınırları her Worker sürecinin kendi belleğinde uygulanır. Tehlikeli sorgu türleri ve yüksek entropili adlar dâhil şüpheli etiketler denetlenir. Varsayılan sınır IP başına dakikada 200 sorgudur. Aşırı trafik veya tekrarlanan şüpheli sorgular beş dakikalık engel getirebilir. HTTP 429 yanıtında `Retry-After` bulunur. Yönetim okumaları, yazmaları ve başarısız girişler ayrı sınırlara tabidir.

## Cloudflare ücretsiz katman bütçesi

Ücretsiz planda [Workers sınırları](https://developers.cloudflare.com/workers/platform/limits/) günlük 100.000 istek ve istek başına 10 ms CPU, [KV sınırları](https://developers.cloudflare.com/kv/platform/limits/) günlük 100.000 okuma ve 1.000 yazmadır. İsteğe bağlı depolamayı açmadan önce [Durable Objects sınırlarını](https://developers.cloudflare.com/durable-objects/platform/limits/) ve hesabın kalan kapasitesini kontrol edin.

- Önbellek isabeti de bir Worker çağrısıdır. Her etkin süreç kuralları okuyabilir ve sayaçlarını yazabilir. Büyük listeler CPU ve bellek tüketimini artırır.
- KV değişiklikleri [zamanla yayılır](https://developers.cloudflare.com/kv/concepts/how-kv-works/). Yerel liste beş dakikalık aralıkla yenilenir. Yayılım daha uzun sürebilir. Yenileme başarısız olursa bellekteki geçerli liste korunur. Yeni açılan bir Worker yalnızca yerleşik filtreye dönebilir.
- İstatistikler yaklaşık değerlerdir. Kısa ömürlü süreçler yazılmamış sayaçları kaybedebilir. Yalnızca KV kullanıldığında eşzamanlı yazmalar çakışabilir. Günlük sayaçlar UTC’ye göre ayrılır ve sekiz gün tutulur. Açık oturumda görünür panel beş dakikada bir yenilenir. Arka plandaki sekmeler otomatik yenilemeyi durdurur.

## Belgeler

[USAGE.md](USAGE.md) cihaz kurulumunu ve günlük işlemleri, [DOCS.md](DOCS.md) protokol ve API ayrıntılarını açıklar. Katkı, hata bildirimi veya yayın için [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) ve [PRODUCTION_CHECKLIST.md](PRODUCTION_CHECKLIST.md) dosyalarına bakın.

[CI](.github/workflows/ci.yml) Node 22 ve 24 üzerinde çalışır. Tarayıcı senaryolarını Node 24 ile yürütür ve bağımlılıkları denetler.

## Lisans

[MIT](LICENSE)

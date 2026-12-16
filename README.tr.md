<div align="center">

<a href="https://unfilteredhub-doh.nobetci-eczane.workers.dev/?lang=tr"><img src="assets/banner.svg" alt="UnfilteredHub — Cloudflare Workers üzerinde kendi DNS-over-HTTPS sunucun" width="100%"></a>

<br>

[![CI](https://github.com/hamzaciftci/unfiltered-hub/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/hamzaciftci/unfiltered-hub/actions/workflows/ci.yml)
[![Canlı hizmet durumu](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Funfilteredhub-doh.nobetci-eczane.workers.dev%2Fhealth&query=%24.status&label=production&color=086251)](https://unfilteredhub-doh.nobetci-eczane.workers.dev/health)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![Paket](https://img.shields.io/github/package-json/v/hamzaciftci/unfiltered-hub/main?label=package&color=172d33)](package.json)
[![GitHub Release](https://img.shields.io/github/v/release/hamzaciftci/unfiltered-hub?label=release&color=086251)](https://github.com/hamzaciftci/unfiltered-hub/releases/latest)
[![MIT](https://img.shields.io/badge/license-MIT-086251)](LICENSE)

[English](README.md) · **Türkçe** · **[Canlı site](https://unfilteredhub-doh.nobetci-eczane.workers.dev/?lang=tr)** · [Cihaz kurulumu](https://unfilteredhub-doh.nobetci-eczane.workers.dev/setup?lang=tr) · [DNS API](DOCS.md#dns-yolu)

[Başlangıç](#hızlı-başlangıç) · [Cihazlar](#cihaz-bağlama) · [Özellikler](#özellikler) · [Mimari](#mimari) · [Testler](#testler) · [Dağıtım](#dağıtım) · [Güvenlik](#güvenlik-modeli) · [Belgeler](#belgeler) · [CHANGELOG](#changelog)

</div>

**UnfilteredHub**, kendi Cloudflare hesabınızda çalıştırabileceğiniz bir DNS-over-HTTPS (DoH) vekilidir. Worker, sorguyu DNS sağlayıcısına göndermeden önce reklam ve izleyici alan adlarını filtreler. Yerleşik liste için veritabanı gerekmez. Kendi sunucunuzda bir engelin nedenini görebilir ve ekleyeceğiniz istisnanın hangi alt alanları etkileyeceğini önceden inceleyebilirsiniz.

Bu yerel panel örneğinde `doubleclick.net` kuralı, `ads.doubleclick.net` alt alanını da engelliyor. Panel, DNS sorgusu göndermeden geçerli kuralları denetliyor.

![Kural denetimi, alt alanı engelleyen üst alanı ve yerleşik listeyi gösteriyor](assets/rule-tr.png)

## Canlı hizmeti deneyin

[Canlı Worker](https://unfilteredhub-doh.nobetci-eczane.workers.dev/?lang=tr) ile [main dalındaki paket](package.json) [v3.0.0](https://unfilteredhub-doh.nobetci-eczane.workers.dev/health) sürümünde. [GitHub sürümü](https://github.com/hamzaciftci/unfiltered-hub/releases/tag/v3.0.0) 16 Aralık 2026’da yayımlandı.

**DoH adresi**

```text
https://unfilteredhub-doh.nobetci-eczane.workers.dev/dns-query
```

[Örnek A sorgusu gönderin](https://unfilteredhub-doh.nobetci-eczane.workers.dev/dns-query?name=example.com&type=A) · [Filtre listesini inceleyin](https://unfilteredhub-doh.nobetci-eczane.workers.dev/blocklist?lang=tr) · [Bağlantıyı sınayın](https://unfilteredhub-doh.nobetci-eczane.workers.dev/whoami?lang=tr)

Kişisel DNS trafiğinizi yönlendirmeden önce [sağlayıcıları ve gizlilik ayarlarını inceleyin](https://unfilteredhub-doh.nobetci-eczane.workers.dev/transparency?lang=tr). Hizmetin işletmecisi ve üst DNS sağlayıcısı sorguladığınız adları görebilir. Bu sunucuda yönetim kapalıdır. Kuralları yönetmek için [kendi Worker’ınızı yayımlayın](#dağıtım).

## Hızlı başlangıç

Node.js `^22.19.0 || >=24.0.0` ve npm 10 veya üstünü kullanın. Yerel kontroller için Cloudflare hesabı gerekmez.

```bash
git clone https://github.com/hamzaciftci/unfiltered-hub.git
cd unfiltered-hub
npm ci --ignore-scripts
npm run dev
```

Wrangler’ın gösterdiği adresi açın. `/health` yanıtında `"status": "ok"` ve `"service": "unfilteredhub-doh"` değerlerini arayın. Bu kontrol DNS sağlayıcısına bağlanmadan HTTP işleyicisini sınar. `/whoami` üzerinden örnek bir sorgu gönderin. Geçerli yanıt yalnızca o sorguyu doğrular. Cihazınız günlük kullanımda başka bir DNS sunucusuna bağlanıyor olabilir.

## Cihaz bağlama

[Cihaz kurulumunu](https://unfilteredhub-doh.nobetci-eczane.workers.dev/setup?lang=tr) açın veya [kendi Worker’ınızda](#dağıtım) `/setup` sayfasına gidin. Önce mevcut DNS ayarlarınızı kaydedin. Cihazınızı seçin ve ayarları uygulamadan önce sunucu adını kontrol edin.

![Android seçiliyken canlı Worker adresini gösteren kurulum ekranı](assets/setup-tr.png)

- **Apple** · İmzasız `.mobileconfig` profilini yüklemeden önce kontrol edin. Önceki ayara dönmek için profili kaldırın.
- **Android** · Intra gibi özel DoH adresi kabul eden bir uygulama kullanın. Android’in Özel DNS alanı DoT sunucusu bekler. Worker HTTPS sunar. JSON yapılandırması ve DNS Stamp aynı filtreli adresi belirtir.
- **Tarayıcılar ve Windows** · Chrome, Edge veya Firefox’ta özel Güvenli DNS sağlayıcısı seçin. Bu ayar yalnızca ilgili tarayıcıyı kapsar.
- **QR kodu** · Kod yalnızca HTTPS adresini içerir. Taratmak DNS ayarlarını değiştirmez.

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

Mevcut kurulumda önce etkin listeyi yedekleyin ve migration etiketlerini inceleyin. [wrangler.toml](wrangler.toml) isteğe bağlı bağlantılarla SQLite geçişini birlikte örnekler. Eski listedeki kayıtlar kişisel kural olarak korunur. Kurulum için [USAGE.md](USAGE.md#kullanım-kılavuzu), API ve depolama modeli için [DOCS.md](DOCS.md#teknik-kılavuz) dosyasına bakın.

<details>
<summary>Kuralları inceleyin, istisnaları önizleyin ve odak saatlerini ayarlayın</summary>

1. **Kural denetimi** bölümüne `img.shop.example` gibi bir alan girin. Sunucu, DNS sağlayıcısına sorgu göndermeden eşleşen üst alanı, kaynağı ve önceliği gösterir.
2. Gereken en dar alanda izni veya engeli önizleyin. Kural tüm alt alanları kapsar. Kişisel izinler önceliklidir. Ardından elle girilen engeller, odak saatleri, içe aktarılan kurallar ve yerleşik liste gelir. İzin verilen bir alan üst sağlayıcıda yine çözümlenemeyebilir.
3. Önceki ve önerilen kararları karşılaştırıp onaylayın. Sürüm çakışırsa yenileyip tekrar önizleyin. `RULE_STORE` açıkken son değişikliği geri alabilirsiniz. Yayın sırası, KV yayılımı ve cihaz önbelleği görünür sonucu geciktirebilir.
4. **Profiller ve odak** bölümünde Dengeli, Sıkı ve Özel profilleri aynı örneklerle karşılaştırın. Sıkı profil, Dengeli’ye altı alan ekler. Özel profilde yerleşik ve içe aktarılmış listeleri seçip ek engeller tanımlayabilirsiniz. `/dns-query` için tek profil etkindir. Profil değişince kişisel kurallar korunur.
5. Odak saatleri varsayılan olarak kapalıdır. Saat dilimini, başlangıç günlerini, saatleri ve alanları seçin. Bitiş saati daha erkense aralık ertesi güne taşar. Kaydetmeden önce o andaki etkiyi önizleyin. Panel sıradaki geçişi gösterir ve 15 veya 60 dakika duraklatma sunar.

</details>

<details>
<summary>İçe aktarılan listeleri önizleyin ve yenileyin</summary>

Kullanım izniniz olan yerel dosyalarla çevrimdışı önizleme yapın.

```bash
npm run import -- --hosts hosts.txt --adguard filter.txt
```

Bu komut boş listeyle karşılaştırma yapar, boyutları ve atlanan satırları bildirir. Mevcut kurulumla farkları görmek için kimlik doğrulamalı önizlemeyi kullanın. Yayın için lisans bilgileri, incelenmiş sürüm ve açık uygulama seçeneği gerekir. %25’ten fazla küçülme ayrıca onay ister. Yayın öncesinde [USAGE.md](USAGE.md#kullanım-kılavuzu) ve [DOCS.md](DOCS.md#teknik-kılavuz) dosyalarını inceleyin. KV’deki etkin listenin doğrudan üzerine yazmayın.

</details>

## Mimari

[TypeScript Worker](src/index.ts), Cloudflare Cache API’ye erişmeden **önce** alan kurallarını değerlendirir. Engellenen alan adı için üst sağlayıcıya sorgu gönderilmez.

### Teknoloji yığını

| Katman | Teknoloji |
|---|---|
| Çalışma ortamı | Cloudflare Workers üzerinde katı modda TypeScript, dağıtım için Wrangler |
| DNS | RFC 8484 ikili iletileri, JSON sorguları ve Cloudflare Cache API |
| İsteğe bağlı depolama | Kural kopyaları ve sayaçlar için Workers KV, yazmaları koordine etmek için SQLite tabanlı Durable Objects |
| Arayüz | Sunucuda üretilen HTML, CSS, tarayıcıda JavaScript ve `qrcode-generator` |
| Doğrulama | Vitest, Miniflare, Playwright ve GitHub Actions |

### DNS sorgusunun izlediği yol

```mermaid
flowchart TD
    A["Cihaz · HTTPS üzerinden DNS"] --> B["Worker · Sorgu ve sınır denetimi"]
    B --> C{"Alan kuralları"}
    C -->|Engelli| D["Yerel NXDOMAIN"]
    C -->|İzinli| E{"Cache API"}
    E -->|Kayıt var| F["Kalan TTL ile yanıt"]
    E -->|Kayıt yok| G["Uyumlu sağlayıcıya sorgu"]
    G --> H["Yanıt doğrulama ve TTL hesabı"]
    H --> F
    H -.->|Uygun kayıtlar| E
```

RuleStore etkinse kuralların her sürümünü Workers KV’ye yazar. Her Worker kendi kopyasını yükler. İsteğe bağlı StatsStore, panelde gösterilen günlük UTC toplamlarının KV’ye yazılmasını koordine eder.

<details>
<summary>Sağlayıcı seçimi, önbellek ve DNS protokolü</summary>

- **Sağlayıcılar** · Cloudflare ve Google bu uygulamada hem JSON hem ikili DNS destekler. Google JSON yolu `/resolve` şeklindedir. Quad9 yalnızca ikili sorgularda kullanılır. Uyarlanabilir sıralama gecikme ve hata geçmişini dikkate alır. `UPSTREAM` tercih sırasını belirler. `UPSTREAM_STRICT="true"` etkinse uyumlu sağlayıcıları açıkça tanımlayın. Liste boşsa veya biçimle uyumsuzsa yedek sağlayıcı kullanılmaz.
- **Önbellek** · Kurallar önbellek erişiminden önce değerlendirilir. Olumlu kayıtların üst sınırı 3.600 saniyedir. Olumsuz kayıtlarda SOA bilgisi gerekir ve üst sınır 300 saniyedir. TTL ve HTTP yanıtının yaşı her iki süreyi de sıfıra indirebilir. SERVFAIL yanıtı DNS kaydı olarak önbellekten sunulmaz. Geçici arıza sırasında kısa bir bekleme, art arda sağlayıcı çağrılarını sınırlar.
- **Protokol** · İkili yanıttaki işlem kimliği sorguyu yapan istemciye aittir. Önbellek anahtarları DO/CD bayraklarını ve sağlayıcı politikasını içerir. Özel EDNS seçenekleri ve OPT içeren yanıtlar ortak önbellekten tekrar kullanılmaz. `DNS_PRIVACY="true"` istemci alt ağı bilgisini kaldırır. DNSSEC doğrulaması üst sağlayıcıya bağlıdır.
- **Yerel engeller** · Engellenen sorgu NXDOMAIN döndürür. `EXTENDED_ERRORS="true"` uyumlu EDNS istemcilerine kişisel kural metnini paylaşmadan EDE 15 veya 17 iletir.

</details>

<details>
<summary>Kaynak dosyalar ve sorumlulukları</summary>

| Kaynak dosyalar | Sorumluluk |
|---|---|
| `src/index.ts`, `dnsJson.ts`, `dnsWire.ts`, `resolver.ts`, `cache.ts` | İstekler, protokol kontrolleri, sağlayıcı seçimi ve önbellek süresi |
| `blocklist.ts`, `blocker.ts`, `policy.ts`, `listImport.ts`, `ruleStore.ts` | Alan kuralları, liste biçimleri, odak, yayın ve geri alma |
| `abuse.ts`, `admin.ts`, `adminAuth.ts`, `rateLimiter.ts` | DNS sınırları, API, yönetici erişimi ve istek sınırları |
| `stats.ts`, `statsStore.ts`, `impactWidget.ts` | Günlük sayılar ve isteğe bağlı genel özet |
| `ui*.ts`, `landing.ts`, `dashboard.ts`, `setup.ts`, `*-profile.ts` | Ortak ekranlar, yönetim, kurulum ve profiller |
| `whoami.ts`, `transparency.ts`, `blocklistViewer.ts` | Tanılama ve genel politika bilgileri |

</details>

## Testler

Aşağıdaki komutları proje dizininde çalıştırın. Playwright testleri `check` komutunun derlediği Worker paketini kullanır.

```bash
npm run check
npx playwright install chromium
npm run test:browser
```

- **`npm run check`** TypeScript denetimini, Vitest testlerini, Wrangler’ın yayın yapmayan deneme derlemesini ve Miniflare entegrasyon testlerini çalıştırır.
- **`npm run test:browser`** Chromium’da Türkçe ve İngilizce arayüzleri mobil ve masaüstü genişliklerinde sınar.
- [GitHub Actions](.github/workflows/ci.yml) kontrolleri ve bağımlılık denetimini Node.js 22 ve 24 üzerinde, tarayıcı testlerini Node.js 24 üzerinde çalıştırır.

## Dağıtım

GitHub Actions yalnızca kontrolleri çalıştırır. Yayını ayrıca Wrangler ile yaparsınız. Benzersiz bir Worker adı seçip önce test ortamında deneyin. Mevcut hizmeti güncellerken etkin bağlantıları, gizli değerleri ve geçiş geçmişini koruyun.

Hedef hesabı, [wrangler.toml](wrangler.toml) içindeki bağlantıları ve kalan kotaları doğrulayın. [Güvenlik modelini](#güvenlik-modeli), [ücretsiz plan kotalarını](#cloudflare-ücretsiz-katman-bütçesi) ve [yayın kontrol listesini](PRODUCTION_CHECKLIST.md) inceleyin. Aşağıdaki komutları yalnızca o hesaba yayın yapacağınız zaman çalıştırın.

```bash
npx wrangler login
npx wrangler whoami
npm run deploy
```

`dns.example.com` yerine size ait gerçek HTTPS alan adını kullanın. Örneğin `https://dns.example.com/dns-query?name=example.com&type=A` adresi, uyumlu sağlayıcı varsa DNS JSON yanıtı döndürür. GET isteğinde sorgu URL’de görünür. İstemciniz destekliyorsa ikili POST yöntemini tercih edin.

## Güvenlik modeli

DoH, cihaz ile Worker ve Worker ile sağlayıcı arasındaki bağlantıları şifreler. Cloudflare ve seçilen üst sağlayıcı DNS verilerini işleyebilir. Bağlandığınız IP adresleri ağda görünür. DNS filtresi, aynı alan adından gelen reklamlarla asıl içeriği ayıramaz ve VPN işlevi görmez.

- Uygulama tek tek sorgu geçmişi tutmadan toplu sayaçlar üretir. Repodaki yapılandırmada Worker günlükleri ve izleri kapalıdır. Hesap ayarlarını, ara sunucuları, üst sağlayıcı günlüklerini ve istemci geçmişini ayrıca değerlendirin. `PUBLIC_STATS="true"` yalnızca günlük toplamları herkese açmak istiyorsanız kullanılmalı.
- Güçlü ve rastgele bir `ADMIN_KEY` değerini `npx wrangler secret put ADMIN_KEY` ile tanımlayın. Yerelde `.dev.vars.example` dosyasını Git’in yok saydığı `.dev.vars` dosyasına kopyalayın. Anahtarı URL’ye veya izlenen dosyaya koymayın. Anahtar eksikse, 16 karakterden kısaysa veya bilinen zayıf değerlerden biriyse yönetim kapalı kalır.
- Panel anahtarı yalnızca sayfa belleğinde tutar ve `X-API-Key` başlığında gönderir. Yenilemede veya 15 dakika hareketsizlikte oturum kapanır. `ADMIN_ALLOWED_IPS` erişimi isteğe bağlı sınırlar. HMAC istemcileri [DOCS.md](DOCS.md#hmac-ve-istek-doğrulama) içindeki güncel zaman damgası, nonce ve gövdeye bağlı imza biçimini kullanmalıdır. Tekrar denetimleri Worker süreciyle sınırlıdır.
- DNS sınırları her Worker sürecinin kendi belleğinde uygulanır. Tehlikeli sorgu türleri ve yüksek entropili adlar dâhil şüpheli etiketler denetlenir. Varsayılan sınır IP başına dakikada 200 sorgudur. Aşırı trafik veya tekrarlanan şüpheli sorgular beş dakikalık engel getirebilir. HTTP 429 yanıtında `Retry-After` bulunur. Yönetim okumaları, yazmaları ve başarısız girişler ayrı sınırlara tabidir.

## Cloudflare ücretsiz katman bütçesi

Ücretsiz planda [Workers sınırları](https://developers.cloudflare.com/workers/platform/limits/) günlük 100.000 istek ve istek başına 10 ms CPU, [KV sınırları](https://developers.cloudflare.com/kv/platform/limits/) günlük 100.000 okuma ve 1.000 yazmadır. İsteğe bağlı depolamayı açmadan önce [Durable Objects sınırlarını](https://developers.cloudflare.com/durable-objects/platform/limits/) ve hesabın kalan kapasitesini kontrol edin.

- Önbellek isabeti de bir Worker çağrısıdır. Her etkin süreç kuralları okuyabilir ve sayaçlarını yazabilir. Büyük listeler CPU ve bellek tüketimini artırır.
- KV değişiklikleri [zamanla yayılır](https://developers.cloudflare.com/kv/concepts/how-kv-works/). Yerel liste beş dakikalık aralıkla yenilenir. Yayılım daha uzun sürebilir. Yenileme başarısız olursa bellekteki geçerli liste korunur. Yeni açılan bir Worker yalnızca yerleşik filtreye dönebilir.
- İstatistikler yaklaşık değerlerdir. Kısa ömürlü süreçler yazılmamış sayaçları kaybedebilir. Yalnızca KV kullanıldığında eşzamanlı yazmalar çakışabilir. Günlük sayaçlar UTC’ye göre ayrılır ve sekiz gün tutulur. Açık oturumda görünür panel beş dakikada bir yenilenir. Arka plandaki sekmeler otomatik yenilemeyi durdurur.

## Belgeler

- **Kullanım** · [Cihaz kurulumu ve sorun giderme](USAGE.md#kullanım-kılavuzu) · [Yayın kontrol listesi](PRODUCTION_CHECKLIST.md)
- **Entegrasyon** · [DNS API](DOCS.md#dns-yolu) · [Yönetim API’si](DOCS.md#uç-noktalar) · [Teknik kılavuz](DOCS.md#teknik-kılavuz)
- **Katkı** · [Katkı kılavuzu](CONTRIBUTING.md#katkı-rehberi) · [Güvenlik bildirimi](SECURITY.md#güvenlik-açığı-bildirme)

## CHANGELOG

| Sürüm | Durum veya tarih | Öne çıkan değişiklikler |
|---|---|---|
| [3.0.0](CHANGELOG.md#v300) | [Canlıda](https://unfilteredhub-doh.nobetci-eczane.workers.dev/health) · 2026-12-16 | Kural değişikliklerini önizleyebilir, filtre profillerini karşılaştırabilir ve odak saatlerini planlayabilirsiniz. |
| [2.0.0](https://github.com/hamzaciftci/unfiltered-hub/releases/tag/v2.0.0) | 2026-07-07 | İkili DNS yanıtları için önbellek ve kişisel izin kuralları eklendi. KV’ye yazma sayısını azaltmak için sayaçlar toplu kaydedilmeye başladı. |
| [1.0.0](https://github.com/hamzaciftci/unfiltered-hub/tree/v1.0.0) | 2026-02-15 | İlk sürümde alan adı filtreleme, uyarlanabilir DNS sağlayıcısı seçimi ve cihaz kurulum sihirbazı sunuldu. |

[Tüm değişiklikler](CHANGELOG.md) · [v2.0.0 ile v3.0.0’ı karşılaştırın](https://github.com/hamzaciftci/unfiltered-hub/compare/v2.0.0...v3.0.0) · [v3’e geçmeden önce](CHANGELOG.md#before-upgrading)

## Lisans

[MIT](LICENSE) · Telif hakkı © 2025 UnfilteredHub

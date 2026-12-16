# CHANGELOG

**Türkçe** · [English](#english) · [README](README.md) · [English README](README.en.md) · [GitHub sürümleri](https://github.com/hamzaciftci/unfiltered-hub/releases) · [Yayın kontrol listesi](PRODUCTION_CHECKLIST.md)

UnfilteredHub’ın tam sürüm geçmişi. README dosyaları yalnızca kısa bir özet içerir. `main` dalındaki paket sürümünü, çalışan Worker’ı ve son GitHub sürümünü ayrı değerlendirin.

## Türkçe

### Henüz yayımlanmayan değişiklikler

Bu değişiklikler `main` dalında, [3.0.0](#sürüm-300) sonrasında yapıldı. Paket sürümü hâlâ 3.0.0.

- **Yönetim paneli rehberi.** İki README’ye paneli etkinleştirme, oturum açma, bölümler, güvenli değişiklik akışı ve hata yanıtlarını anlatan bölüm eklendi. [Türkçe](README.md#yönetim-paneli) · [English](README.en.md#admin-dashboard)
- **Genel hizmette yönetim açıldı.** 16 Aralık 2026’da genel Worker’a `ADMIN_KEY` Secret’ı eklendi. Panel yalnızca işletmeciye açık. Worker kodu ve DNS davranışı değişmedi. Hazır hizmet kullanıcılarının bir şey yapması gerekmez.
- **Türkçe ana README.** `README.md` Türkçe oldu. İngilizce içerik `README.en.md` dosyasına, tam sürüm geçmişi bu dosyaya taşındı. Eski `README.tr.md` bağlantıları yerine `README.md` kullanın.
- **Cihaz kurulum rehberleri.** Belgeler ve kurulum görselleri genel hizmetin `dns.unfilteredhub.workers.dev` adresine göre güncellendi.

### Sürüm 3.0.0

2026-12-16 · [GitHub sürümü](https://github.com/hamzaciftci/unfiltered-hub/releases/tag/v3.0.0) · [v2.0.0 ile v3.0.0’ı karşılaştırın](https://github.com/hamzaciftci/unfiltered-hub/compare/v2.0.0...v3.0.0) · [Paket](package.json)

16 Aralık 2026’da [genel kullanıma açık Worker](https://dns.unfilteredhub.workers.dev/health), [`97bb9de`](https://github.com/hamzaciftci/unfiltered-hub/commit/97bb9de5b04f83f35e4238b0df8151fcec83ad37) commit’indeki **3.0.0** sürümünü çalıştırıyordu. Yönetim erişimi kapalıydı. Kendi v3 kurulumunuzda paket sürümünü `/health` yanıtından, dağıtılan commit’i ise dağıtım kaydından kontrol edin.

#### Cihaz kurulumu ve filtreleme

- Cihaz ayarlarını Türkçe veya İngilizce önizleyebilirsiniz. `/whoami` sayfası HTTP erişimini ve örnek DNS sorgusunun sonucunu ayrı gösterir.
- Bir alan adıyla hangi kuralın eşleştiğini görebilir ve değişikliği kaydetmeden önce alt alanlara etkisini inceleyebilirsiniz.
- KV ile birlikte kullanılan isteğe bağlı SQLite tabanlı `RuleStore`, kural sürümlerini saklar. Değişiklikleri geri alabilir, Hosts ve AdGuard listelerini içe aktarabilir, filtre profilleri ve odak saatleri tanımlayabilirsiniz.

#### DNS ve gizlilik

- Worker, sorgu biçimini destekleyen sağlayıcıları seçer. Sıkı seçimle yedek sağlayıcıları sınırlayabilirsiniz. Quad9 yalnızca ikili DNS sorgularını destekler.
- Worker önbellekteki yanıtları kullanırken HTTP yanıtının yaşını ve negatif yanıtların SOA verilerini dikkate alır. Yerel engeller için isteğe bağlı olarak Extended DNS Errors bilgisi ekleyebilir.
- İstatistikler varsayılan olarak yalnızca yöneticilere açıktır. İsteğe bağlı `StatsStore`, günlük toplamları KV’ye yazmadan önce yinelenen sayaç paketlerini ayıklar.

#### Yükseltmeden önce

- **İmzalı istek gönderen yönetim istemcilerini güncelleyin.** [v3 imzası](DOCS.md#hmac-ve-istek-doğrulama) sorgu dizesini, tek kullanımlık bir değeri ve istek gövdesinin özetini içerir. Eski imzalar doğrulanmaz.
- **Kuralları yedekleyin ve geçiş geçmişini inceleyin.** SQLite bağlantılarını etkinleştirmeden önce [geçiş ve geri alma adımlarını](PRODUCTION_CHECKLIST.md) izleyin. Eski ve yeni yöntemin aynı kural kaydına eşzamanlı yazmasını önleyin.
- [Node.js ve npm gereksinimlerini](package.json) kontrol edin. [CI iş akışı](.github/workflows/ci.yml) Node.js 22 ve 24 üzerinde çalışır. Chromium testleri Node.js 24’te yürütülür.

### Sürüm 2.0.0

2026-07-07 · [GitHub sürümü](https://github.com/hamzaciftci/unfiltered-hub/releases/tag/v2.0.0) · [v1.0.0 ile v2.0.0’ı karşılaştırın](https://github.com/hamzaciftci/unfiltered-hub/compare/v1.0.0...v2.0.0)

- İkili DNS yanıtları için TTL denetimi yapan ve işlem kimliğini her istemciye göre yeniden yazan bir önbellek eklendi.
- Worker artık alan adının her parçası için KV okumak yerine ortak bir kural kopyası kullanıyor. Kişisel izin kuralları ve bir yenileme uç noktası eklendi.
- DNS hız sınırları Worker örneğinin belleğine taşındı. KV’ye daha az yazmak için günlük istatistikler toplu kaydedilmeye başladı.
- Anahtar eksik veya zayıfsa yönetim erişimi kapatıldı. DNS, önbellek ve KV kullanımı için otomatik testler eklendi.

### Sürüm 1.0.0

2026-02-15 · [Kaynak kodu](https://github.com/hamzaciftci/unfiltered-hub/tree/v1.0.0)

- İlk Cloudflare Worker sürümü, DNS-over-HTTPS üzerinden alan adı filtreleme, uyarlanabilir sağlayıcı seçimi ve hız sınırlaması sundu.
- Kurulum sihirbazı, QR kodları, herkese açık tanılama sayfaları ve kimlik doğrulamalı yönetim paneli eklendi.

## English

[Türkçe](#türkçe) · **English**

### Unreleased

These changes are on `main` since [v3.0.0](#v300). The package version is still 3.0.0.

- **Admin dashboard guide.** Both READMEs gained a section on turning the dashboard on, signing in, each screen, the safe change flow and error responses. [Türkçe](README.md#yönetim-paneli) · [English](README.en.md#admin-dashboard)
- **Administration enabled on the public service.** On 16 December 2026 the public Worker received an `ADMIN_KEY` secret. Only the operator can sign in. The Worker code and DNS behaviour did not change. Public service users need to do nothing.
- **Turkish main README.** `README.md` is now Turkish. The English content moved to `README.en.md` and the full release history to this file. Use `README.md` instead of old `README.tr.md` links.
- **Device setup guides.** The documentation and setup images now use the public service address `dns.unfilteredhub.workers.dev`.

### v3.0.0

2026-12-16 · [GitHub release](https://github.com/hamzaciftci/unfiltered-hub/releases/tag/v3.0.0) · [Compare v2.0.0 with v3.0.0](https://github.com/hamzaciftci/unfiltered-hub/compare/v2.0.0...v3.0.0) · [Package](package.json)

On 16 December 2026, the [public Worker](https://dns.unfilteredhub.workers.dev/health) was running version **3.0.0** from [`97bb9de`](https://github.com/hamzaciftci/unfiltered-hub/commit/97bb9de5b04f83f35e4238b0df8151fcec83ad37) with administration disabled. Check `/health` for a v3 instance's package version and the deployment record for its exact commit.

#### Device setup and filtering

- Preview device settings in English or Turkish. Check HTTP reachability and a sample DNS result separately on `/whoami`.
- Inspect which rule matched a domain and preview the effect on its descendants before saving.
- Use the optional SQLite-backed `RuleStore` with KV for revisions, undo, Hosts and AdGuard imports, filter profiles and scheduled focus hours.

#### DNS and privacy

- Select compatible providers by request format. A strict provider list can restrict fallback. Quad9 handles wire requests only.
- Account for HTTP age and negative-answer SOA data when reusing responses. Optionally attach Extended DNS Errors to local blocks.
- Keep public statistics off by default. The optional `StatsStore` deduplicates counter batches before publishing daily totals to KV.

#### Before upgrading

- **Update signed admin clients.** The [v3 signature](DOCS.md#admin-api) includes the query string, a nonce and a digest of the exact request body. Older signatures fail authentication.
- **Back up rules and review migration history.** Follow the [migration and rollback checklist](PRODUCTION_CHECKLIST.md) before enabling SQLite bindings. Avoid running legacy and coordinated writers against the same snapshot.
- Check [Node.js and npm requirements](package.json). The [CI workflow](.github/workflows/ci.yml) exercises Node 22 and 24, with Chromium tests on Node 24.

### v2.0.0

2026-07-07 · [GitHub release](https://github.com/hamzaciftci/unfiltered-hub/releases/tag/v2.0.0) · [Compare v1.0.0 with v2.0.0](https://github.com/hamzaciftci/unfiltered-hub/compare/v1.0.0...v2.0.0)

- Added wire-format caching with TTL checks and transaction ID rewriting for each client.
- Replaced per-label KV reads with a shared rule snapshot. Added personal allow rules and a refresh endpoint.
- Moved DNS rate limits into isolate memory and batched daily statistics to reduce KV writes.
- Disabled admin access for weak or missing keys and added automated coverage for DNS, caching and KV usage.

### v1.0.0

2026-02-15 · [Source code](https://github.com/hamzaciftci/unfiltered-hub/tree/v1.0.0)

- Introduced a Cloudflare Worker for DNS-over-HTTPS with domain filtering, adaptive upstream selection and rate limits.
- Added a setup wizard, QR codes, public diagnostic pages and authenticated administration.

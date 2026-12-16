<div align="center">

<a href="https://dns.unfilteredhub.workers.dev/?lang=tr"><img src="assets/banner.svg" alt="UnfilteredHub — Cloudflare Workers üzerinde kendi DNS-over-HTTPS sunucun" width="100%"></a>

<br>

[![CI](https://github.com/hamzaciftci/unfiltered-hub/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/hamzaciftci/unfiltered-hub/actions/workflows/ci.yml)
[![Canlı hizmet durumu](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fdns.unfilteredhub.workers.dev%2Fhealth&query=%24.status&label=production&color=086251)](https://dns.unfilteredhub.workers.dev/health)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![Paket](https://img.shields.io/github/package-json/v/hamzaciftci/unfiltered-hub/main?label=package&color=172d33)](package.json)
[![GitHub Release](https://img.shields.io/github/v/release/hamzaciftci/unfiltered-hub?label=release&color=086251)](https://github.com/hamzaciftci/unfiltered-hub/releases/latest)
[![MIT](https://img.shields.io/badge/license-MIT-086251)](LICENSE)

[English](README.md) · **Türkçe** · **[Canlı site](https://dns.unfilteredhub.workers.dev/?lang=tr)** · [Cihaz kurulumu](https://dns.unfilteredhub.workers.dev/setup?lang=tr) · [DNS API](DOCS.md#dns-yolu)

[Önce deneyin](#canlı-hizmeti-deneyin) · [Kurulum](#hızlı-başlangıç) · [Diğer cihazlar](#cihaz-bağlama) · [Kullanım](#günlük-kullanım) · [Kendi sunucunuz](#kendi-sunucunuzu-kurun) · [Yönetim paneli](#yönetim-paneli)

[Özellikler](#özellikler) · [Mimari](#mimari) · [Testler](#testler) · [Dağıtım](#dağıtım) · [Güvenlik](#güvenlik-modeli) · [Belgeler](#belgeler) · [CHANGELOG](#changelog)

</div>

# UnfilteredHub ne işe yarar?

**UnfilteredHub, internette gezinirken bilinen reklam ve takip adreslerine yapılan bağlantıları azaltır.** Hazır hizmeti tarayıcınızda kullanmak için hesap açmanız, kod indirmeniz veya sunucu kurmanız gerekmez.

Bir haber sitesi açtığınızı düşünün. Tarayıcınız hem haberi hem de başka bir şirketin sunduğu reklamı yüklemek isteyebilir. Bunun için önce her iki sunucunun IP adresini öğrenmesi gerekir. Alan adlarını IP adreslerine çeviren sisteme **DNS** denir.

UnfilteredHub, haber sitesinin adresini verir. Reklam sunucusu engel listesindeyse onun adresini vermez. Böylece haberi okuyabilir, ayrı bir sunucudan gelen o reklamın yüklenmesini önleyebilirsiniz.

## Size ne kazandırır?

- **Daha az takip isteği.** Listedeki bir takip sunucusuna bağlantı kurulmadan önce isteği durdurur. Bu sayede bazı reklamlar ve izleme kodları hiç yüklenmez.
- **Şifreli adres sorguları.** Tarayıcınız veya uygulamanız, alan adlarını UnfilteredHub’a HTTPS üzerinden şifreleyerek sorar. Bu yönteme DNS-over-HTTPS (DoH) denir.
- **Kendi kurulumunuzda kontrol.** Bir uygulama çalışmazsa hangi kuralın engel olduğunu görebilir, tüm filtreyi kapatmadan yalnızca gereken adrese izin verebilirsiniz.

Filtre yalnızca bu hizmete gönderilen DNS sorgularına uygulanır. Reklam ve asıl içerik aynı alan adından geliyorsa ikisini ayıramaz. Örneğin YouTube’daki video reklamlarının tamamını engellemez. IP adresinizi gizlemez.

## Canlı hizmeti deneyin

**Ayarlarınızı değiştirmeden** aşağıdaki iki bağlantıyı açın. Tarayıcıda kısa bir metin yanıtı (JSON) göreceksiniz.

| Deneme | Yanıtı nasıl okursunuz? |
|---|---|
| [İzin verilen alan adı · example.com](https://dns.unfilteredhub.workers.dev/dns-query?name=example.com&type=A) | `"Status":0` ve `Answer` bölümündeki IP adresleri, sorgunun başarılı olduğunu gösterir. |
| [Engellenen alan adı · ads.doubleclick.net](https://dns.unfilteredhub.workers.dev/dns-query?name=ads.doubleclick.net&type=A) | `"Status":3` ile birlikte `Blocked by UnfilteredHub` yazıyorsa adresi filtre engellemiştir. Bu bağlantı reklam sitesini açmaz. |

Bu bağlantılar yalnızca örnek sorgu gönderir. Filtreyi günlük kullanımda etkinleştirmek için aşağıdaki kurulumu yapın.

## Hızlı başlangıç

**Bilgisayarda önce tek bir tarayıcıda deneyebilirsiniz.** Bu şekilde telefonunuzun ve diğer uygulamalarınızın ayarları değişmez. Hazır hizmeti seçerseniz işletmeci, Cloudflare ve DNS sağlayıcısı sorguladığınız alan adlarını görebilir. Önce [gizlilik ve sağlayıcı bilgilerini inceleyin](https://dns.unfilteredhub.workers.dev/transparency?lang=tr).

**Kopyalayacağınız DNS adresi**

```text
https://dns.unfilteredhub.workers.dev/dns-query
```

1. Chrome’da **Ayarlar → Gizlilik ve güvenlik → Güvenlik** bölümünü açın. Mevcut DNS ayarınızı not edin.
2. **Güvenli DNS kullan** seçeneğini açın ve sağlayıcı listesinden özel sağlayıcıyı seçin.
3. Yukarıdaki adresi `https://` ile başlayıp `/dns-query` ile bitecek şekilde yapıştırın. Ana sayfanın `?lang=tr` içeren adresi bu alanda kullanılmaz.
4. [Bağlantı sayfasında](https://dns.unfilteredhub.workers.dev/whoami?lang=tr) **Bağlantıyı test et** düğmesine basın. [Sonuçları nasıl okuyacağınızı](#günlük-kullanım) aşağıda bulabilirsiniz.

Ayar görünmüyorsa cihazınız bir kurum veya ebeveyn tarafından yönetiliyor olabilir. [Chrome’un resmi kılavuzu](https://support.google.com/chrome/answer/10468685?co=GENIE.Platform%3DDesktop&hl=tr)

## Cihaz bağlama

[Cihaz kurulumunu açın](https://dns.unfilteredhub.workers.dev/setup?lang=tr), cihazınızı seçin ve **Ayarları önizle** düğmesine basın. Hazır hizmet için sunucu adını olduğu gibi bırakın. Kendi sunucunuzu kurduysanız onun alan adını girin. Önizleme ve QR kodu cihazın ayarlarını kendiliğinden değiştirmez.

![Android seçiliyken canlı Worker adresini gösteren kurulum ekranı](assets/setup-tr.png)

| Cihaz veya tarayıcı | Nasıl kurulur? |
|---|---|
| **Android** | Intra gibi özel DoH adresi kabul eden bir uygulamada özel sunucuyu seçin. Tam DNS adresini yapıştırıp etkinleştirin. Android’in **Özel DNS** alanı DoT sunucu adı bekler ve bu HTTPS adresini kabul etmez. JSON ve DNS Stamp seçenekleri aynı filtreli adresi kullanır. |
| **iPhone ve iPad** | Kurulum ekranından Apple profilini indirin. **Ayarlar → İndirilen Profil** bölümünde sunucu adını kontrol edin. Profil imzasızdır ve tüm ağlarda DNS ayarını değiştirir. Yalnızca güveniyorsanız yükleyin. [Apple’ın yönergeleri](https://support.apple.com/en-us/102400) |
| **Mac** | Apple profilini indirin. **Sistem Ayarları → Aygıt Yönetimi** bölümünde aynı kontrolleri yaparak yükleyin. |
| **Edge ve Firefox** | Edge ayarlarında **Güvenli DNS** ifadesini arayın. Firefox’ta **Gizlilik ve Güvenlik → HTTPS üzerinden DNS** bölümünü açın. Özel sağlayıcıyı seçip tam DNS adresini girin. Windows’ta da bu yöntem yalnızca seçtiğiniz tarayıcıyı etkiler. |

## Günlük kullanım

Kurulumdan sonra UnfilteredHub sayfasını açık tutmanız gerekmez. Tarayıcınızı her zamanki gibi kullanın. [Yerleşik listede](https://dns.unfilteredhub.workers.dev/blocklist?lang=tr) bir alan adını arayabilir veya listeyi indirebilirsiniz.

- **Test sonucu.** “Erişildi · HTTP 200” sunucuya ulaşıldığını, “Geçerli A kaydı” ise `example.com` için adres alındığını gösterir. Sayfa diğer uygulamaların DNS ayarlarını göremediği için “Cihazın DNS yolu” alanında “Doğrulanamadı” yazabilir.
- **Bir site açılmıyorsa** önceki DNS sağlayıcınıza dönüp aynı siteyi tekrar deneyin. Hazır hizmette herkes aynı filtreyi kullanır. Size özel istisnalar için [kendi sunucunuzu kurabilirsiniz](#kendi-sunucunuzu-kurun).
- **Kullanmayı bırakmak için** tarayıcıda önceki sağlayıcınızı geri seçin, Android’de DoH uygulamasını devre dışı bırakın veya Apple cihazınızda UnfilteredHub profilini kaldırın. [Sorun giderme rehberi](USAGE.md#sorun-giderme)

## Kendi sunucunuzu kurun

Hazır hizmetin yönetim paneli yalnızca işletmeciye açıktır ve kuralları tüm kullanıcılar için ortaktır. Kendi izin listenizi oluşturmak veya odak saatleri belirlemek istiyorsanız projeyi kendi Cloudflare hesabınızda çalıştırın. Tüm cihazlarınız aynı sunucu adresini kullanıyorsa etkin profil ortaktır.

### Önce bilgisayarınızda çalıştırın

Node.js `^22.19.0 || >=24.0.0` ve npm 10 veya üstünü kullanın. Yerel kontroller için Cloudflare hesabı gerekmez.

```bash
git clone https://github.com/hamzaciftci/unfiltered-hub.git
cd unfiltered-hub
npm ci --ignore-scripts
npm run dev
```

Wrangler’ın gösterdiği adresi açın. `/health` yanıtında `"status": "ok"` ve `"service": "unfilteredhub-doh"` değerlerini arayın. Bu kontrol DNS sağlayıcısına bağlanmadan HTTP işleyicisini sınar. `/whoami` üzerinden örnek bir sorgu gönderin. Geçerli yanıt yalnızca o sorguyu doğrular. Cihazınız günlük kullanımda başka bir DNS sunucusuna bağlanıyor olabilir.

### Kendi kurallarınızı kullanın

1. [Dağıtım adımlarıyla](#dağıtım) projeyi kendi Cloudflare hesabınızda yayımlayın. Yerleşik filtre için veritabanı gerekmez. Kişisel kuralları kaydetmek için [depolama bağlantılarını](#depolama-ve-kural-yönetimi) yapılandırın ve [yönetim panelini etkinleştirin](#paneli-etkinleştirin).
2. Kendi sunucunuzda `/admin/dashboard?lang=tr` adresini açın. **Kural denetimi** bölümüne `ads.doubleclick.net` yazıp **Kararı göster** düğmesine basın. Panel, DNS sağlayıcısına sorgu göndermeden hangi üst alanın eşleştiğini gösterir.
3. Bir istisna gerekiyorsa yalnızca gereken alt alan için izni önizleyin. Önceki ve yeni kararı karşılaştırıp kaydedin. Cihaz kurulumundaki hazır adresi kendi Worker adresinizle değiştirin.

![Kural denetimi, alt alanı engelleyen üst alanı ve yerleşik listeyi gösteriyor](assets/rule-tr.png)

[Canlı sayfa](https://dns.unfilteredhub.workers.dev/?lang=tr) ve DNS hizmeti aynı Cloudflare Worker üzerinde çalışır. [Ana sayfa](src/landing.ts), [ortak tasarım](src/ui.ts) ve [sayfaları yönlendiren kod](src/index.ts) bu depodadır. [16 Aralık 2026’da yayımlanan v3.0.0](https://github.com/hamzaciftci/unfiltered-hub/releases/tag/v3.0.0) sürümünü [canlı sunucuyla](https://dns.unfilteredhub.workers.dev/health) ve [paketle](package.json) karşılaştırabilirsiniz.

## Yönetim paneli

Panelde günlük sayaçları izler, bir alan adının neden engellendiğini görür, kişisel izin ve engel ekler, profilleri ve odak saatlerini yönetirsiniz. Hazır hizmetin paneli yalnızca işletmeciye açıktır. Kendi kurallarınız için [kendi sunucunuzu kurun](#kendi-sunucunuzu-kurun) ve aşağıdaki adımları kendi Worker adresinizde uygulayın. Kendi anahtarınızı başka birinin sunucusundaki giriş ekranına yazmayın.

### Paneli etkinleştirin

`ADMIN_KEY` adlı bir Secret tanımlanana kadar panel kapalıdır. Giriş ekranı görünse de yönetim istekleri HTTP 503 döndürür.

1. Parola yöneticinizde rastgele bir değer üretin. 64 onaltılık karakter (32 bayt) önerilir. Uygulama 16 karakterden kısa ve bilinen zayıf değerleri reddeder.
2. Cloudflare panelinde **Workers & Pages → Worker’ınız → Settings → Variables and Secrets → Add** yolunu izleyin. Türü **Secret**, adı `ADMIN_KEY` olarak seçin. Değeri yapıştırıp **Deploy** düğmesine basın. Komut satırında `npx wrangler secret put ADMIN_KEY` aynı işi yapar.
3. Anahtar göndermeden `https://<worker-adresiniz>/admin/stats` adresini açın. **401** yanıtı panelin açıldığını gösterir. **503** görürseniz anahtar eksik veya zayıftır.

Secret eklemek kodu değiştirmeden yeni bir Worker sürümü yayımlar. DNS sorguları kesilmez. Anahtar Cloudflare’da şifreli saklanır. Repoya, `wrangler.toml` dosyasına veya bir URL’ye yazmayın.

### Oturum açın

`https://<worker-adresiniz>/admin/dashboard?lang=tr` adresini açın. Anahtarı **Yönetici anahtarı** alanına yapıştırıp **Oturum aç** düğmesine basın. Anahtar yalnızca sayfanın belleğinde kalır ve her istekte `X-API-Key` başlığıyla gönderilir. Sayfayı yenilediğinizde, 15 dakika işlem yapmadığınızda veya **Çıkış** düğmesine bastığınızda silinir. Verileri güncellemek için tarayıcıyı yenilemek yerine paneldeki **Yenile** düğmesini kullanın.

### Bölümler

| Bölüm | Ne işe yarar? | Örnek |
|---|---|---|
| **Özet** | Bugünkü UTC toplamlarını, son 7 günü ve KV durumunu gösterir. Toplamlar sorgu, engel, önbellek isabeti ve hata oranını kapsar. | Sayaçlar yaklaşıktır. Toplu yazıldıkları için birkaç dakika gecikebilir. |
| **Kural denetimi** | Bir alan adının neden engellendiğini veya izinli olduğunu DNS sorgusu göndermeden açıklar. Kişisel izin ve engel önizlemesi de bu bölümdedir. | `ads.doubleclick.net` → Engelli · Yerleşik liste · `doubleclick.net` |
| **Listeler** | Kişisel engelleri, kişisel izinleri ve içe aktarılan alanları sayfa sayfa gösterir. | Satırdaki **Kaldır** veya **İzin ver** düğmesi önizleme formunu doldurur. |
| **Profiller ve odak** | Dengeli, Sıkı ve Özel profilleri örnek alanlarla karşılaştırır. Odak saatlerini planlar. | Sıkı profilde `criteo.com` engellenir. |

### Değişiklikleri güvenle uygulayın

1. **Etkisini önizle** veya **Karşılaştır** düğmesine basın. Önizleme hiçbir şeyi kaydetmez.
2. **Şimdi** ve **Öneri** sütunlarını karşılaştırın. Kural, hedef alanla birlikte tüm alt alanlarını kapsar.
3. Sonuç doğruysa **Onayla ve uygula** düğmesine basın. Değişiklik bu sunucuyu kullanan tüm cihazları etkiler. KV yayılımı ve cihaz önbellekleri nedeniyle sonucun görünmesi birkaç dakika sürebilir.
4. Gerekirse **Son değişikliği geri al** ile önceki ayarları yeni bir sürüm olarak geri yükleyin.

Kural, profil, odak ve içe aktarma ayrıntıları [kullanım kılavuzunda](USAGE.md#3-yanlış-engeli-düzeltin) yer alır.

### Hata yanıtları

| Yanıt | Anlamı ve yapılacak iş |
|---|---|
| 401 | Anahtar yanlış veya eksik. Tahminle tekrar denemeyin. Art arda 10 hatalı deneme beş dakikalık kilit getirir. |
| 403 | `ADMIN_ALLOWED_IPS` tanımlıysa IP adresiniz listede değildir. |
| 409 | Kurallar başka bir oturumda değişti. **Yenile** düğmesine basıp tekrar önizleyin. |
| 429 | İstek sınırına ulaşıldı. Bir süre bekleyin. |
| 503 | `ADMIN_KEY` eksik veya zayıftır ya da işlemin gerektirdiği depolama bağlantısı yoktur. |

### Ek koruma, anahtar yenileme ve kapatma

- **Cloudflare Access isteğe bağlıdır.** Worker’ınız Cloudflare’daki kendi alan adınızda çalışıyorsa yalnızca `/admin` ve alt yollarını kapsayan bir self-hosted Access uygulaması ekleyebilirsiniz. Gizli pencerede hem `/admin/dashboard` hem de `/admin/stats` için erişimin engellendiğini doğrulayın. Worker’ın tamamını Access arkasına almayın. DNS istemcileri giriş sayfasını geçemez ve hizmet kesilir. [Cloudflare’ın belgesine](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/) göre yola sınırlı uygulama hesapta etkin bir alan adı gerektirir. Yalnızca workers.dev adresi olan kurulumlarda güçlü anahtar, hatalı giriş kilidi ve isteğe bağlı `ADMIN_ALLOWED_IPS` kullanılır.
- **Anahtar sızarsa** aynı adla yeni bir değer tanımlayıp Deploy edin. Eski anahtar yeni sürümle geçersiz olur. Ardından istenmeyen kuralları **Listeler** bölümünden kaldırın.
- **Paneli kapatmak için** `ADMIN_KEY` Secret’ını silip Deploy edin. Yönetim istekleri yeniden 503 döndürür. DNS hizmeti etkilenmez.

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

- **Kullanım** · [Cihaz kurulumu ve sorun giderme](USAGE.md#kullanım-kılavuzu) · [Yönetim paneli](#yönetim-paneli) · [Yayın kontrol listesi](PRODUCTION_CHECKLIST.md)
- **Entegrasyon** · [DNS API](DOCS.md#dns-yolu) · [Yönetim API’si](DOCS.md#uç-noktalar) · [Teknik kılavuz](DOCS.md#teknik-kılavuz)
- **Katkı** · [Katkı kılavuzu](CONTRIBUTING.md#katkı-rehberi) · [Güvenlik bildirimi](SECURITY.md#güvenlik-açığı-bildirme)

## CHANGELOG

| Sürüm | Durum veya tarih | Öne çıkan değişiklikler |
|---|---|---|
| [3.0.0](#v300) | [Canlıda](https://dns.unfilteredhub.workers.dev/health) · 2026-12-16 | Kural değişikliklerini önizleyebilir, filtre profillerini karşılaştırabilir ve odak saatlerini planlayabilirsiniz. |
| [2.0.0](#v200) | 2026-07-07 | İkili DNS yanıtları için önbellek ve kişisel izin kuralları eklendi. KV’ye yazma sayısını azaltmak için sayaçlar toplu kaydedilmeye başladı. |
| [1.0.0](#v100) | 2026-02-15 | İlk sürümde alan adı filtreleme, uyarlanabilir DNS sağlayıcısı seçimi ve cihaz kurulum sihirbazı sunuldu. |

[Yükseltmeden önce](#yükseltmeden-önce) · [GitHub sürümleri](https://github.com/hamzaciftci/unfiltered-hub/releases) · [Yayın kontrol listesi](PRODUCTION_CHECKLIST.md)

### Henüz yayımlanmayan değişiklikler

[v3.0.0](#v300) sonrasında cihaz kurulum rehberleri ve genel hizmet bağlantıları güncellendi. Ayrıntılı sürüm geçmişi artık her iki README’de yer alıyor.

- **Yönetim paneli rehberi.** Paneli etkinleştirme, oturum açma, bölümler, güvenli değişiklik akışı ve hata yanıtları artık [tek bölümde](#yönetim-paneli) anlatılıyor.
- **Genel hizmette yönetim açıldı.** 16 Aralık 2026’da genel Worker’a `ADMIN_KEY` Secret’ı eklendi. Panel yalnızca işletmeciye açık. Worker kodu ve DNS davranışı değişmedi. Hazır hizmet kullanıcılarının bir şey yapması gerekmez.

### v3.0.0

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

### v2.0.0

2026-07-07 · [GitHub sürümü](https://github.com/hamzaciftci/unfiltered-hub/releases/tag/v2.0.0) · [v1.0.0 ile v2.0.0’ı karşılaştırın](https://github.com/hamzaciftci/unfiltered-hub/compare/v1.0.0...v2.0.0)

- İkili DNS yanıtları için TTL denetimi yapan ve işlem kimliğini her istemciye göre yeniden yazan bir önbellek eklendi.
- Worker artık alan adının her parçası için KV okumak yerine ortak bir kural kopyası kullanıyor. Kişisel izin kuralları ve bir yenileme uç noktası eklendi.
- DNS hız sınırları Worker örneğinin belleğine taşındı. KV’ye daha az yazmak için günlük istatistikler toplu kaydedilmeye başladı.
- Anahtar eksik veya zayıfsa yönetim erişimi kapatıldı. DNS, önbellek ve KV kullanımı için otomatik testler eklendi.

### v1.0.0

2026-02-15 · [Kaynak kodu](https://github.com/hamzaciftci/unfiltered-hub/tree/v1.0.0)

- İlk Cloudflare Worker sürümü, DNS-over-HTTPS üzerinden alan adı filtreleme, uyarlanabilir sağlayıcı seçimi ve hız sınırlaması sundu.
- Kurulum sihirbazı, QR kodları, herkese açık tanılama sayfaları ve kimlik doğrulamalı yönetim paneli eklendi.

## Lisans

[MIT](LICENSE) · Telif hakkı © 2025 UnfilteredHub

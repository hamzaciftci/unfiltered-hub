# UnfilteredHub v3 user guide

[Connect a device](#connect-a-device) · [Test DNS](#test-dns) · [Fix a false positive](#fix-a-false-positive) · [Troubleshooting](#troubleshooting) · [Türkçe](#kullanım-kılavuzu)

## Connect a device

Before using the public Worker, review its [providers and privacy settings](https://dns.unfilteredhub.workers.dev/transparency?lang=en). The operator, Cloudflare and the selected resolver can process your queries. Everyone using this endpoint shares one filter profile. For personal rules, [deploy your own Worker](PRODUCTION_CHECKLIST.md).

1. Save your current DNS settings. Open the [public setup wizard](https://dns.unfilteredhub.workers.dev/setup?lang=en) or `/setup?lang=en` on your own HTTPS Worker.
2. Select a device and check the hostname or DoH URL. Choose **Preview settings** and verify the destination before installing. The QR code contains the URL only.
3. If your client accepts a custom DoH URL, paste the full address from the preview. For the public Worker, use the URL below.

```text
https://dns.unfilteredhub.workers.dev/dns-query
```

| Device | Set up | Restore |
| --- | --- | --- |
| iPhone, iPad or Mac | Download the unsigned Apple profile. Review the server and network scope before installing through profile management. | Remove the UnfilteredHub DoH profile. |
| Android | Enter the HTTPS URL in a DoH app, or copy the DNS Stamp if supported. Android's Private DNS hostname field uses DoT. The JSON export describes the settings for a client. | Disable the app and restore the saved configuration. |
| Chrome, Edge or Firefox | Choose a custom secure DNS provider and paste the full DoH URL. This covers the browser only, including on Windows 11. | Select the previous provider and protection level. |

## Test DNS

Open the [public connection check](https://dns.unfilteredhub.workers.dev/whoami?lang=en) or `/whoami?lang=en` on your own Worker. Select **Test connection**. Read the results independently.

- **Worker reachability** shows whether the page or DNS endpoint responded over HTTP. Check `/health` for the service version and provider list.
- **Sample DNS response** checks a single JSON A query for `example.com`. HTTP 200 alone does not establish that it returned a usable IPv4 address. If strict provider selection allows only Quad9, the page skips the JSON test and leaves binary DoH unverified.
- **Device DNS path** stays unverified. The web page cannot determine which resolver other applications use.

## Fix a false positive

Only the operator can sign in to the public Worker’s dashboard. The rule, profile and import instructions below apply to [your own deployment](DOCS.md#storage-and-publication). To turn the dashboard on, follow the [admin dashboard steps](README.md#admin-dashboard).

1. Sign in at `/admin/dashboard?lang=en` on your own trusted origin. Reloading the page or leaving it idle for 15 minutes clears the key.
2. In **Rule check**, enter the affected hostname, such as `img.shop.example`. The result identifies a matching parent without sending an upstream query.
3. Choose the smallest exception. An allow for `img.shop.example` also covers `cdn.img.shop.example`. Include that name and `shop.example` in the samples and select **Preview changes**.
4. Review the results before **Confirm and apply**. If the revision has changed, refresh and preview again. Personal allows take precedence. An upstream resolver may still filter a name.
5. In coordinated mode, compare the saved and published revisions. Wait for KV propagation and cached answers to expire. **Undo last change** restores the previous policy as a new revision.

### Profiles and focus hours

Profiles, schedules and undo require `BLOCKLIST` and `RULE_STORE`. **Balanced** uses built-in and imported lists. **Strict** adds blocks. **Custom** lets you switch either list off and add up to 500 domains. Personal rules persist. `UPSTREAM_STRICT` controls resolver choice independently.

Choose a time zone and the days a focus window starts. A Monday window from 22:00 to 07:00 ends on Tuesday. Overlapping windows combine their domains. Personal allows still win. Pause for 15 or 60 minutes if needed. Use **Compare** with up to 100 sample domains to see the current effect. Confirmation saves both profile and schedule.

### Counters and imports

**Overview** shows UTC totals and up to seven days of history. An active dashboard refreshes about every five minutes. Background tabs pause polling. Missing days and delayed writes can leave gaps. Latency reflects provider measurements at the Worker. Public totals are off by default.

For a local preview, run `npm run import -- --hosts hosts.txt --adguard filter.txt` from the installed project. It compares with an empty list. A remote preview sends your admin key and list data to the specified origin. Verify ownership first, check both licenses and review the revision before applying. See the [import command](scripts/import-blocklist.ts) and [storage model](DOCS.md#storage-and-publication).

## Troubleshooting

| Symptom | Next step |
| --- | --- |
| HTTP 400, 413 or 415 | Check the hostname, body size and binary POST media type. |
| HTTP 401 or 403 | Check credentials and allowed IPs. Never append keys to a URL. |
| HTTP 409 | Refresh the revision and preview again. Review large deletions separately. |
| HTTP 429 | Follow `Retry-After` when provided. |
| DNS returns HTTP 502 | Check provider compatibility in `/transparency?format=json` and allow five seconds for the failure cooldown. |
| Admin returns HTTP 503 | Check the admin secret and required storage bindings. |
| Ads still appear | Check cached answers and the configured DNS client. DNS cannot separate ads from wanted content on the same hostname. |

DoH encrypts DNS traffic. It leaves your public IP unchanged. Cloudflare and the selected resolver can process queries. Remove DNS history and identifiers before sharing screenshots or logs.

## Kullanım kılavuzu

Genel DNS-over-HTTPS (DoH) sunucusuna bağlanmadan önce [sağlayıcı ve gizlilik ayarlarını](https://dns.unfilteredhub.workers.dev/transparency?lang=tr) inceleyin. İşletmeci, Cloudflare ve seçilen sağlayıcı sorgularınızı işleyebilir. Kişisel kurallar için [kendi Worker’ınızı kurun](PRODUCTION_CHECKLIST.md).

Aynı adrese bağlanan tüm cihazlar ortak filtre profilini kullanır. `dns.example` temsili bir sunucudur. DoH destekleyen uygulamalara genel sunucunun tam adresini girebilirsiniz.

```text
https://dns.unfilteredhub.workers.dev/dns-query
```

## 1. Hedef adresi kontrol edin

1. Önceki DNS ayarlarınızı kaydedin. [Genel sunucunun kurulum sayfasını](https://dns.unfilteredhub.workers.dev/setup?lang=tr) veya kendi Worker’ınızda `/setup?lang=tr` adresini açın.
2. Cihazı seçin. Sunucu alan adını veya tam DoH adresini girin. `dns.example` ve `https://dns.example/dns-query` aynı hedefi belirtir.
3. **Ayarları önizle** düğmesini seçin. Hedefin seçtiğiniz sunucuya ait olduğunu doğrulayın. QR kodu yalnızca gösterilen HTTPS adresini içerir. QR kodu Worker içinde üretilir.
4. Aşağıdaki cihaz adımlarını uygulayın. Sorun yaşarsanız kaydettiğiniz DNS ayarlarına dönün.

### Cihaza göre uygulama

| Cihaz | Yapılacak işlem | Önceki ayara dönüş |
| --- | --- | --- |
| iPhone, iPad, Mac | İmzasız Apple profilini indirin. Hedefi ve ağ kapsamını inceleyin. Profili aygıtın profil yönetimi bölümünden yükleyin. | Aygıt Yönetimi bölümünde UnfilteredHub DoH profilini kaldırın. |
| Android | DoH destekleyen bir uygulamada özel sunucu adresini kullanın. Uygulama DNS Stamp kabul ediyorsa aynı hedefin damgasını kopyalayabilirsiniz. | Uygulamayı durdurun ve kayıtlı DNS yapılandırmanızı geri yükleyin. |
| Chrome, Edge | Güvenli DNS ayarında özel sağlayıcıyı seçin ve tam HTTPS adresini yapıştırın. | Önceki sağlayıcıyı seçin. |
| Firefox | Gizlilik ve Güvenlik bölümünde HTTPS üzerinden DNS ayarına özel sunucuyu girin. | Önceki koruma düzeyine ve sağlayıcıya dönün. |
| Windows 11 | Tarayıcınız için yukarıdaki adımları uygulayın. Bu işlem yalnızca o tarayıcıyı kapsar. | Tarayıcıdaki DNS seçimini geri alın. |

Android’in sistem düzeyindeki Özel DNS alanı DNS-over-TLS (DoT) kullanır. Bu Worker DoH sunar. İndirilen JSON dosyası uygulama ayarlarını tarif eder. Android’e sistem profili olarak yüklenemez. Tarayıcı ayarları da diğer uygulamaların DNS seçimini değiştirmez.

## 2. Bağlantıyı sınayın

[Genel sunucunun bağlantı testini](https://dns.unfilteredhub.workers.dev/whoami?lang=tr) veya kendi Worker’ınızda `/whoami?lang=tr` adresini açın. **Bağlantıyı test et** düğmesi JSON destekleyen bir sağlayıcı varsa `example.com` için bir A sorgusu gönderir. Üç sonucu ayrı değerlendirin.

| Gösterge | Nasıl okunur? |
| --- | --- |
| Worker erişimi | Bir HTTP yanıtı alındı mı? `/health` sürümü ve yapılandırılmış sağlayıcıları gösterir. |
| Örnek DNS yanıtı | Beklenen soru, başarılı DNS durumu ve geçerli bir IPv4 yanıtı var mı? Tek başına HTTP 200 yeterli değildir. |
| Cihazın DNS yolu | Diğer uygulamaların hangi sunucuya başvurduğu bu testle belirlenemez. Bu alan “Doğrulanamadı” olarak kalır. |

Sıkı sağlayıcı seçimi yalnızca Quad9 ile sınırlandırılmışsa sayfa JSON bağlantı testini atlar. İkili DoH bağlantısı doğrulanmadan kalır. Sağlayıcı biçimlerini `/transparency?format=json` sayfasından inceleyin.

## 3. Yanlış engeli düzeltin

Genel sunucunun paneline yalnızca işletmeci giriş yapabilir. Kural, profil ve içe aktarma işlemleri için kendi Worker’ınızda `/admin/dashboard?lang=tr` sayfasını açın. Paneli etkinleştirmek için [README’deki adımları](README.tr.md#yönetim-paneli) izleyin. Anahtarı giriş ekranına yazın. Anahtar sayfa belleğinde tutulur. Tarayıcı sayfasını yeniden yüklemek veya 15 dakika işlem yapmamak oturumu kapatır.

Örneğin `img.shop.example` açılmıyorsa şu yolu izleyin.

1. **Kural denetimi** ekranına yalnızca alan adını yazın. Kontrol, üst DNS sağlayıcısına sorgu göndermeden eşleşen kuralı gösterir.
2. Engelin `shop.example` gibi daha geniş bir kuraldan gelip gelmediğine bakın. Yalnızca gereken alt alan için **İzin** ve **Ekle** seçin.
3. Ek örnekler alanına `cdn.img.shop.example` ve `shop.example` yazın. **Etkisini önizle** ile sonuçları karşılaştırın. Yeni izin hedefi ve onun alt alanlarını kapsar.
4. Sonuç uygunsa **Onayla ve uygula** seçin. Bir sürüm çakışmasında panelde **Yenile** düğmesini kullanın ve önizlemeyi tekrarlayın.
5. Sürümlü yönetimde **Sürüm** ile **Yayımlanan** değerlerini karşılaştırın. Yayın, KV yayılımı, Worker belleği ve cihaz önbelleği nedeniyle geçiş gecikebilir. Gerekiyorsa **Son değişikliği geri al** ile önceki kuralları yeni bir sürüm olarak uygulayın.

**İzinler her zaman önce gelir.** Diğer kurallar sırasıyla kişisel veya özel profil engelleri, odak saatleri, içe aktarılan liste ve yerleşik liste üzerinden değerlendirilir. Hiçbiri eşleşmezse Worker çözümleme yapar. Üst sağlayıcının ayrı bir filtre politikası olabilir.

**Listeler** ekranında kişisel engelleri, kişisel izinleri ve içe aktarılan alanları ayrı inceleyin. Kaynak kayıtları sürüm özetini, kaynak dosya zamanını, lisansı ve atlanan satırları gösterir. Herkese açık `/blocklist` ekranı yalnızca yerleşik listeyi içerir.

## 4. Profil ve odak saatlerini seçin

**Profiller ve odak** bölümünde aynı anda tek profil etkindir. Profiller, zamanlama, sürümlü güncelleme ve geri alma için `BLOCKLIST` ile `RULE_STORE` birlikte gerekir.

- **Dengeli** yerleşik listeyle içe aktarılan listeyi birlikte kullanır.
- **Sıkı** bunlara ek olarak panelde gösterilen alanları engeller.
- **Özel** iki listeyi bağımsız açmanıza ve en çok 500 ek engel tanımlamanıza izin verir.

Profilin **Sıkı** seçeneği alan adlarını etkiler. `UPSTREAM_STRICT` ise sorguların hangi sağlayıcılara gidebileceğini belirler.

Odak saatleri başlangıçta kapalıdır. Saat dilimini, başlangıç günlerini, saat aralığını ve engellenecek alanları seçin. Örneğin `Europe/Istanbul` ile pazartesi 22.00–07.00 aralığı salı 07.00’de sona erer. Çakışan aralıkların alanları birleşir. Kişisel izinler geçerliliğini korur. Zamanlamayı panelden 15 dakika veya bir saat duraklatabilirsiniz.

En çok 100 örnek alan girip **Karşılaştır** düğmesine basın. Karşılaştırma o andaki sonuçları gösterir. Onay verdiğinizde profil ve odak ayarları birlikte kaydedilir.

## 5. Sayaçları yorumlayın

**Özet** ekranında UTC gününe göre toplam sorgu, engel, önbellek isabeti, hata oranı ve yedi günlük geçmiş bulunur. Etkin sekmede açık oturum yaklaşık beş dakikada bir veriyi yeniler. Gizli sekmede otomatik sorgulama durur.

- Paneli yenilediğiniz zamanla sayaçların son kaydedildiği zaman farklı olabilir. Veriler toplu aktarıldığı için kısa ömürlü Worker süreçlerindeki sayımlar eksik kalabilir.
- Ölçüm olmadığında gecikme gösterilmez. Ölçülen süre, o Worker sürecindeki seçilen üst sağlayıcının tahminidir. Cihazınızdaki toplam süreyi göstermez.
- `BLOCKLIST` KV bağlantısı yoksa kayıtlı sayım verisi kullanılamaz. Herkese açık istatistikler varsayılan olarak kapalıdır.
- Geçmişte veri olmayan günler grafikte gösterilmez. Sunucu işletmecisi `STATS_ENABLED="false"` ile yeni sayımları ve herkese açık gösterimi durdurabilir. Kişisel kurallar çalışmayı sürdürür.

## 6. Yerel deneme ve liste içe aktarma

Node.js `^22.19.0 || >=24.0.0` ve npm 10+ kullanın. Proje kökünde şu komutları çalıştırın.

```sh
npm ci --ignore-scripts
npm run check
npx playwright install chromium
npm run test:browser
npm run dev
```

`npm run check` yerel paketi hazırlar ve Worker testlerini çalıştırır. Tarayıcı testleri için Playwright Chromium kurulumu gerekir. `npm run dev` ile açılan yerel adresi terminalden okuyun. DNS sorguları gerçek sağlayıcılara gidebilir. Çevrimdışı test için otomatik testleri kullanın.

İçe aktarma komutu iki yerel dosya bekler. Desteklenen iki örnek satır `0.0.0.0 ads.example` ve `||tracker.example^` biçimindedir. Dosya kaynaklarını ve kullanım izinlerini kendiniz doğrulayın.

```sh
npm run import -- --hosts hosts.txt --adguard filter.txt
```

Bu komut ağ bağlantısı kurmaz. Sonucu boş bir listeye göre hesaplar. Gerçek farkı görmek için yalnızca kendi HTTPS Worker adresinizi `--url https://dns.example` ile ekleyin. Araç bu aşamada `ADMIN_KEY` ortam değişkenini kullanır ve listeyi önizleme için Worker’a gönderir. Önizleme etkin listeyi değiştirmez. Uygulama, sürüm ve lisans koşulları [teknik kılavuzda](DOCS.md) açıklanır.

## Sorun giderme

| Belirti | Kontrol |
| --- | --- |
| HTTP 400, 413 veya 415 | Hedef alan adını, DNS ileti boyutunu ve ikili POST için `Content-Type` değerini denetleyin. |
| HTTP 401 veya 403 | Anahtarı ve izin verilen yönetici IP listesini denetleyin. Anahtarı URL’ye eklemeyin. |
| HTTP 409 | Güncel sürümü okuyup değişikliği yeniden önizleyin. Büyük liste küçülmelerini ayrıca inceleyin. |
| HTTP 429 | `Retry-After` başlığındaki süreyi bekleyin. |
| DNS için HTTP 502 | İzin verilen sağlayıcıları ve biçimi denetleyin. Aynı sorgu için beş saniyelik bekleme olabilir. |
| Yönetimde HTTP 503 | Anahtarın etkinliğini ve işlemin gerektirdiği depolama bağlantılarını denetleyin. |
| Reklam görünüyor | Sayfa ile reklam aynı alan adından geliyorsa DNS bunları ayrı ayrı seçemez. Ayrıca cihazın kayıtlı yanıt kullanıp kullanmadığına bakın. |

DoH yalnızca DNS trafiğini şifreler. İnternet bağlantınızın çıkış IP’sini değiştirmez. Cloudflare ve kullanılan sağlayıcı sorguları işleyebilir. GET isteklerinde soru URL’de yer aldığından erişim günlüklerini ve ekran görüntülerini paylaşmadan önce gözden geçirin.

[İç mimari ve API](DOCS.md) · [Güvenlik](SECURITY.md) · [Yayın kontrolleri](PRODUCTION_CHECKLIST.md)

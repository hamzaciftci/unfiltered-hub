# UnfilteredHub v3 kullanım kılavuzu

Kendi DNS-over-HTTPS (DoH) sunucunuzun adresini cihazınıza ekleyin. Bir uygulama açılmazsa alan adını panelde denetleyin. Değişikliği önce örnekler üzerinde görün, ardından uygulayın.

Bu kılavuzdaki `dns.example` temsili bir sunucudur. Kendi Worker adresinizi kullanın. Birden fazla cihaz aynı adrese bağlandığında hepsi aynı filtre profilini kullanır.

## 1. Hedef adresi kontrol edin

1. Worker ana sayfasını açın. Türkçe için `/?lang=tr`, İngilizce için `/?lang=en` kullanabilirsiniz.
2. `/setup?lang=tr` sayfasında cihazı seçin. Sunucu alan adını veya tam DoH adresini girin. `dns.example` ve `https://dns.example/dns-query` aynı hedefi belirtir.
3. **Ayarları önizle** düğmesini seçin. Alan adının size ait olduğunu doğrulayın. QR kodu yalnızca gösterilen HTTPS adresini içerir. QR kodu Worker içinde üretilir.
4. Önceki DNS ayarlarınızı kaydedin. Daha sonra gerekirse bu ayarlara dönebilirsiniz.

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

`/whoami?lang=tr` sayfasında **Bağlantıyı test et** düğmesi `example.com` için bir A sorgusu gönderir. Üç sonucu ayrı değerlendirin.

| Gösterge | Nasıl okunur? |
| --- | --- |
| Worker erişimi | Bir HTTP yanıtı alındı mı? `/health` sürümü ve yapılandırılmış sağlayıcıları gösterir. |
| Örnek DNS yanıtı | Beklenen soru, başarılı DNS durumu ve geçerli bir IPv4 yanıtı var mı? Tek başına HTTP 200 yeterli değildir. |
| Cihazın DNS yolu | Diğer uygulamaların hangi sunucuya başvurduğu bu testle belirlenemez. Bu alan “Doğrulanamadı” olarak kalır. |

Sıkı sağlayıcı seçimi yalnız Quad9 ile sınırlandırılmışsa ikili DoH çalışırken JSON bağlantı testi başarısız olabilir. Sağlayıcı biçimlerini `/transparency?format=json` sayfasından inceleyin.

## 3. Yanlış engeli düzeltin

`/admin/dashboard?lang=tr` sayfasını yalnızca güvendiğiniz Worker üzerinde açın. Anahtarı giriş ekranına yazın. Anahtar sayfa belleğinde tutulur. Tarayıcı sayfasını yeniden yüklemek veya 15 dakika işlem yapmamak oturumu kapatır.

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

Node.js 22.19+ veya 24 ve npm 10+ kullanın. Proje kökünde şu komutları çalıştırın.

```sh
npm ci --ignore-scripts
npm run check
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

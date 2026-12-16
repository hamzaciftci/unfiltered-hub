# Security policy

[English](#report-a-vulnerability) · [Türkçe](#güvenlik-açığı-bildirme) · [API reference](DOCS.md#admin-api) · [Deployment checklist](PRODUCTION_CHECKLIST.md)

## Report a vulnerability

**Keep vulnerability details private.** Security fixes target the current `main` branch. Older commits and tags have no separate support line.

1. GitHub private vulnerability reporting was disabled for this repository as of 16 December 2026. If you have a verified private channel to the maintainer, use it.
2. If you need a private channel, use the [public feature request form](https://github.com/hamzaciftci/unfiltered-hub/issues/new?template=feature_request.yml) only to request a private contact. For the problem, write “I need a private contact.” For the proposal, ask “How can I contact the maintainer privately?” Leave out all technical details, attachments, credentials and personal information. Wait for a verified private channel.
3. In private, include the affected commit, expected behavior, a minimal reproduction using synthetic data, likely impact and any suggested fix. Redact keys, IP addresses, real DNS history and account identifiers.

The project's response targets are an initial reply within 48 hours, an update within seven days and a fix within 7–30 days depending on severity.

## What the Worker protects

Before routing personal DNS traffic through the public Worker, review its [resolver and privacy settings](https://dns.unfilteredhub.workers.dev/transparency?lang=en). The operator can see the names you query. The page cannot verify account-level logging or upstream retention. Only the operator signs in to this instance’s dashboard. Never enter your own Worker’s key on its sign-in page or point an authenticated import at it.

| Boundary | Behavior and limits |
| --- | --- |
| DNS transport | Use HTTPS for clients. The Worker contacts upstream resolvers over HTTPS. Cloudflare and the selected resolver can process DNS data. GET URLs expose the question to anyone with access to request URLs. |
| Public routes | DNS, setup, profiles, health, diagnostics, the built-in list and dashboard sign-in HTML are public. Public aggregate totals are disabled by default. |
| Admin data | Admin API requests require `X-API-Key` or a [v3 HMAC signature](DOCS.md#admin-api). `ADMIN_ALLOWED_IPS` can further restrict access. Signing covers the query string, nonce and body digest. Replay tracking is local to one isolate. |
| Retention | Counters exclude domains and client IPs. Rate limiting uses transient client state. DNS caching, stored rules and provider logs have separate lifetimes. Check account-level logging even though the supplied configuration disables invocation logs and traces. |
| DNS answers | The Worker checks request and response structure. Cache keys distinguish provider policy, format and DNSSEC flags. TTL limits are 3,600 seconds for positive answers and 300 for eligible negative answers. DNSSEC validation depends on the resolver. |
| Input and abuse | Host checks, XML escaping, bounded request bodies and pagination limit input handling. Per-isolate limits can vary across instances. Account-level protections need separate review. |

## Operator checklist

- Generate a random `ADMIN_KEY` of at least 32 characters, for example with `openssl rand -hex 32` in a private terminal. Store it as a Worker secret. Keep local keys in the ignored `.dev.vars`. Replace exposed keys promptly.
- A weak or missing key disables protected API calls with HTTP 503. Invalid credentials return 401. A disallowed IP returns 403. Use the dashboard only on an origin you trust. Sign-out, reload or 15 minutes of inactivity clears its in-memory key.
- Verify your HTTPS origin before remote import previews or publication. Both send the admin key to that destination. Local previews need no Cloudflare API token.
- Keep the Cloudflare proxy active for custom proxied routes. Review dependencies, billing limits, rule backups and migrations before deployment. Restrict access to the KV namespace and its snapshots.

## Güvenlik açığı bildirme

**Açığın ayrıntılarını herkese açık paylaşmayın.** Güvenlik düzeltmeleri güncel `main` dalına uygulanır. Eski sürümler için ayrı destek verilmez.

1. 16 Aralık 2026 itibarıyla bu depoda GitHub üzerinden özel güvenlik açığı bildirimi kapalıdır. Proje sahibine ulaşabildiğiniz doğrulanmış özel bir kanal varsa onu kullanın.
2. Özel bir kanal yoksa [herkese açık öneri formunda](https://github.com/hamzaciftci/unfiltered-hub/issues/new?template=feature_request.yml) sorun alanına “Özel bir iletişim kanalı gerekiyor.” yazın. Öneri alanında yalnızca “Proje sahibine özel olarak nasıl ulaşabilirim?” diye sorun. Teknik ayrıntı, ek, anahtar veya kişisel bilgi paylaşmayın. Doğrulanmış özel kanalı bekleyin.
3. Özel raporda ilgili commit’i, beklenen davranışı, örnek verilerle tekrarlama adımlarını, olası etkiyi ve varsa çözüm önerisini belirtin. IP adreslerini, DNS geçmişini ve hesap bilgilerini çıkarın.

İlk yanıt için 48 saat, durum güncellemesi için yedi gün, düzeltme için önem derecesine göre 7–30 gün hedeflenir.

### Gizlilik ve işletim

Kişisel DNS trafiğinizi genel sunucuya yönlendirmeden önce [sağlayıcı ve gizlilik ayarlarını](https://dns.unfilteredhub.workers.dev/transparency?lang=tr) inceleyin. Sunucu işletmecisi sorguladığınız alan adlarını görebilir. Bu sayfa hesap düzeyindeki günlükleri veya sağlayıcıların veri saklama sürelerini doğrulayamaz. Genel sunucunun paneline yalnızca işletmeci giriş yapar. Kendi Worker’ınızın anahtarını bu sunucuya panelden veya içe aktarma aracıyla göndermeyin.

- İstemci ve üst sağlayıcı bağlantılarında HTTPS kullanın. Cloudflare ve seçilen sağlayıcı DNS verilerini işleyebilir. GET adreslerinde sorgu görülebilir. Sayaçlar alan adı veya IP içermez. Önbellek, KV kuralları ve platform günlüklerini ayrıca inceleyin. Varsayılan yapılandırmada çağrı günlükleri, izler ve herkese açık istatistikler kapalıdır.
- Kurulum, profil, DNS, tanılama, yerleşik liste ve giriş sayfası herkese açıktır. Yönetim verileri için `X-API-Key` veya [v3 HMAC imzası](DOCS.md#admin-api) gerekir. Eski imzalar geçersizdir. Tekrar ve hız kontrolleri Worker örneğiyle sınırlıdır. `ADMIN_ALLOWED_IPS` ek kısıtlama sağlar.
- En az 32 karakterli rastgele `ADMIN_KEY` üretin. Worker secret kullanın, yerel anahtarı `.dev.vars` içinde tutun ve sızan anahtarları yenileyin. Panelde çıkış, sayfa yenileme veya 15 dakika hareketsizlik anahtarı bellekten siler. İçe aktarma aracı uzaktan önizlemede de anahtarı gönderir. Yalnızca doğrulanmış kendi HTTPS hedefinizi kullanın.
- Önbellek anahtarı biçim, sağlayıcı ve DNSSEC bayraklarını ayırır. Pozitif yanıtlar en çok 3.600, uygun negatif yanıtlar 300 saniye saklanır. DNSSEC doğrulaması üst sağlayıcıya bağlıdır. Alan adı, XML, istek boyutu ve sayfalama denetimleri girdileri sınırlar.
- KV erişimini sınırlayın. Cloudflare üzerinden yönlendirilen özel alan adlarında proxy’yi açık tutun. Bağımlılıkları, yedekleri ve [yayın kontrollerini](PRODUCTION_CHECKLIST.md) düzenli gözden geçirin.

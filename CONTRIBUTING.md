# Contributing to UnfilteredHub

[English](#choose-a-contribution) · [Türkçe](#katkı-rehberi) · [API reference](DOCS.md) · [Security policy](SECURITY.md)

## Choose a contribution

| Goal | Where to start |
| --- | --- |
| Report a bug | [Search issues](https://github.com/hamzaciftci/unfiltered-hub/issues) first. Use the [bug form](https://github.com/hamzaciftci/unfiltered-hub/issues/new?template=bug_report.yml) to describe the expected and actual behavior, reproduction steps, OS, browser, Node.js and Wrangler versions. |
| Suggest a feature | [Open an issue](https://github.com/hamzaciftci/unfiltered-hub/issues/new/choose) before starting a large change. Explain the use case, alternatives, DNS compatibility, privacy impact and Worker resource costs. |
| Improve documentation | Keep [English](README.md) and [Turkish](README.tr.md) examples aligned. Include a linked `CHANGELOG` section in every README. Update the full release history in [English](README.md#changelog) and [Turkish](README.tr.md#changelog) together. Distinguish the package version on `main`, the deployed Worker and the latest GitHub release. Check links, commands and UI labels in both languages. |
| Propose a domain | Follow the [blocklist criteria](#blocklist-criteria). Personal preferences belong in your own policy. |
| Report a vulnerability | Follow [SECURITY.md](SECURITY.md) privately. Keep technical details out of public issues and pull requests. |

Be patient with new contributors and discuss the change on its merits. Harassment, personal attacks, deliberate provocation and sharing private information without permission can lead to a warning or removal.

## Run the project locally

Fork [the repository](https://github.com/hamzaciftci/unfiltered-hub), clone your fork and run these commands from its root. Use Git, Node.js `^22.19.0 || >=24.0.0` and npm 10 or later. The lockfile supplies TypeScript and Wrangler.

```sh
git remote add upstream https://github.com/hamzaciftci/unfiltered-hub.git
git fetch upstream
git switch -c docs/device-guide upstream/main
npm ci --ignore-scripts
npm run check
npx playwright install chromium
npm run test:browser
```

Choose a branch name that describes your work. Skip `git remote add` if `upstream` already points to this project. Local checks run without a Cloudflare account. The [CI workflow](.github/workflows/ci.yml) runs the checks on Node 22 and 24, browser tests on 24 and `npm audit --audit-level=high`.

### Manual checks

Start `npm run dev` and copy the URL Wrangler prints. The following example assumes the default local port. Unblocked queries can reach real DNS providers.

```sh
curl -i 'http://localhost:8787/health'
curl -i 'http://localhost:8787/dns-query?name=test.doubleclick.net&type=A'
```

With the built-in policy and no overrides, the second request matches the parent domain and returns DNS `Status: 3` with `X-Cache: BYPASS`. Check the [DNS reference](DOCS.md#dns-api) for binary requests and cache behavior.

For local admin work, copy [.dev.vars.example](.dev.vars.example) to the ignored `.dev.vars` and generate a fresh local secret. Never reuse production credentials. Sensitive values can also appear in terminal history, headers, QR codes, logs and screenshots. Use synthetic DNS questions for bug reports and packet examples.

### Choose the right test

`npm run check` runs strict TypeScript checks, Vitest, a Wrangler dry-run build and Miniflare integration tests in sequence. Rebuild after source edits before running `npm run test:worker` or `npm run test:browser` alone.

| Change | Regression cases |
| --- | --- |
| [Policy](src/policy.ts) or [blocker](src/blocker.ts) | Exact host, descendant, sibling and allow override in [blocker tests](test/blocker.test.ts) and [policy tests](test/policy.test.ts) |
| DNS parsing or cache | JSON, binary GET and POST, transaction IDs, TTL and failure paths in [DNS contracts](test/dns-contract.test.ts) and [cache tests](test/cache.test.ts) |
| Management or storage | Unauthorized calls, stale revisions, migration, retries and KV writes in [admin tests](test/adminAuth.test.ts), [rule tests](test/ruleStore.test.ts) and [Worker tests](test/worker.mjs) |
| Device setup or dashboard | [Playwright flows](test/browser.spec.mjs) with both languages, keyboard navigation and narrow screens |

Use mocked providers for repeatable cases. Keep tests independent of live account data. Run automated checks against a local Worker and keep load tests off the public instance. The [technical guide](DOCS.md) explains why policy checks precede cache access and why rules and counters follow separate storage paths.

## Blocklist criteria

Add entries to the relevant category in [src/blocklist.ts](src/blocklist.ts). Include evidence for widespread ad or tracker domains, verified malicious hosts or cryptomining. Check that blocking a parent and all its descendants preserves legitimate services. Avoid shared infrastructure, transient hosts and unverified entries. Document the source and permission to reuse any third-party list.

## Submit a pull request

1. Follow [strict ES2022 TypeScript](tsconfig.json). Prefer `const`, explicit return types for exported functions and precise types over `any`. Use camelCase for functions and variables, PascalCase for types and UPPER_SNAKE_CASE for constants. Match nearby file names and group imports by external, local and type-only dependencies.
2. Keep commits focused and buildable. Use [Conventional Commits](https://www.conventionalcommits.org/) such as `fix(cache): preserve shorter record lifetimes` or `docs: explain browser setup`. Other common types include `feat`, `test`, `refactor`, `perf`, `style` and `chore`.
3. Push your branch to your fork with `git push -u origin HEAD`. Target `main` and complete the [pull request template](.github/PULL_REQUEST_TEMPLATE.md). Include motivation, linked issues, checks run, redacted screenshots for UI changes and any privacy, cache, cost or migration impact.
4. Respond to review comments and rerun affected checks after changes. The project asks for passing CI and at least one approval. Allow roughly one to seven days for an initial review. Security reports have [separate response targets](SECURITY.md).

By contributing, you agree to distribute your contribution under the project's [MIT license](LICENSE).

## Katkı rehberi

- Hata ve öneriler için önce [mevcut kayıtları](https://github.com/hamzaciftci/unfiltered-hub/issues) tarayın. Büyük değişiklikleri kodlamadan önce tartışın. Beklenen ve gerçekleşen davranışı, yeniden üretme adımlarını ve ortam sürümlerini yazın. Güvenlik açıklarını [özel olarak bildirin](SECURITY.md).
- Saygılı ve yapıcı olun. Taciz, kişisel saldırı ve izinsiz bilgi paylaşımı uyarı veya projeden çıkarılmayla sonuçlanabilir.
- Kendi fork’unuzda güncel `upstream/main` üzerinden dal açın. [Kurulum komutları](#run-the-project-locally) için Cloudflare hesabı gerekmez. `npm run dev` gerçek sağlayıcılara sorgu gönderebilir. Yerel anahtarı yalnızca `.dev.vars` içinde tutun.
- Bir alan adı öneriyorsanız kaynağı ve gerekçeyi belirtin. Üst alan engelinin meşru alt alanları etkilemediğini doğrulayın. Kişisel tercihleri kendi kurallarınızda saklayın.
- Küçük ve derlenebilir commit’ler oluşturun. İki README dosyasını birlikte güncelleyin. [Testleri](#choose-the-right-test) çalıştırın, hassas verileri çıkarın ve [PR şablonunda](.github/PULL_REQUEST_TEMPLATE.md) Worker maliyeti ile gizlilik etkisini açıklayın. CI kontrolleri ve en az bir onay beklenir.
- Her README’ye gezinme menüsünden erişilen bir `CHANGELOG` bölümü ekleyin. [Türkçe](README.tr.md#changelog) ve [İngilizce](README.md#changelog) sürüm geçmişlerini birlikte güncelleyin. `main` dalındaki paket sürümünü, çalışan Worker’ı ve son GitHub sürümünü ayrı belirtin.
- Katkılar [MIT lisansı](LICENSE) kapsamında yayımlanır.

<div align="center">

<a href="https://dns.unfilteredhub.workers.dev/?lang=en"><img src="assets/banner.svg" alt="UnfilteredHub — Self-hosted DNS-over-HTTPS on Cloudflare Workers" width="100%"></a>

<br>

[![CI](https://github.com/hamzaciftci/unfiltered-hub/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/hamzaciftci/unfiltered-hub/actions/workflows/ci.yml)
[![Production health](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fdns.unfilteredhub.workers.dev%2Fhealth&query=%24.status&label=production&color=086251)](https://dns.unfilteredhub.workers.dev/health)
[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![Package](https://img.shields.io/github/package-json/v/hamzaciftci/unfiltered-hub/main?label=package&color=172d33)](package.json)
[![GitHub Release](https://img.shields.io/github/v/release/hamzaciftci/unfiltered-hub?label=release&color=086251)](https://github.com/hamzaciftci/unfiltered-hub/releases/latest)
[![MIT](https://img.shields.io/badge/license-MIT-086251)](LICENSE)

**English** · [Türkçe](README.tr.md) · **[Live service](https://dns.unfilteredhub.workers.dev/?lang=en)** · [Set up a device](https://dns.unfilteredhub.workers.dev/setup?lang=en) · [DNS API](DOCS.md#dns-api)

[Try it](#try-the-live-service) · [Quick start](#quick-start) · [Other devices](#connect-a-device) · [Everyday use](#everyday-use) · [Run your own server](#run-your-own-server) · [Admin dashboard](#admin-dashboard)

[Features](#features) · [Architecture](#architecture) · [Tests](#tests) · [Deploy](#deployment) · [Security](#security-model) · [Docs](#documentation) · [CHANGELOG](#changelog)

</div>

# What does UnfilteredHub do?

**UnfilteredHub helps your browser make fewer connections to known advertising and tracking services.** You can use the public service without creating an account, downloading code or running a server.

Imagine opening a news article. Your browser might also try to load an ad from another company. First it needs the IP address of each server. The system that translates domain names into IP addresses is called **DNS**.

UnfilteredHub returns the address of the news site. If the ad server is on the blocklist, it withholds that address. You can read the article without loading that particular ad.

## What you gain

- **Fewer requests to trackers.** Blocking a listed domain before your browser connects can prevent some ads and tracking scripts from loading at all.
- **Encrypted lookups.** Your browser or app sends domain names to UnfilteredHub over an encrypted HTTPS connection. This is called DNS over HTTPS (DoH).
- **Control on your own server.** If an app stops working, you can see which rule got in the way and allow just the name it needs while keeping the rest of the filter in place.

Only DNS requests sent through this service are filtered. DNS cannot separate ads from content served by the same domain, so some ads, including YouTube video ads, may still appear. It does not hide your IP address.

## Try the live service

Open these two links **without changing any settings**. Your browser will show a short text response in JSON format.

| Try a lookup | How to read the result |
|---|---|
| [An ordinary domain · example.com](https://dns.unfilteredhub.workers.dev/dns-query?name=example.com&type=A) | `"Status":0` and IP addresses in `Answer` mean the name resolved. |
| [A listed domain · ads.doubleclick.net](https://dns.unfilteredhub.workers.dev/dns-query?name=ads.doubleclick.net&type=A) | `"Status":3` together with `Blocked by UnfilteredHub` confirms a policy block. The link does not visit the ad server. |

These links send sample queries only. Follow the steps below to turn on filtering for everyday browsing.

## Quick start

**Start with one browser on your computer.** Your phone and other apps will keep their current settings. On the public service, the operator, Cloudflare and the upstream DNS provider can see the names you look up. [Review the privacy settings and providers](https://dns.unfilteredhub.workers.dev/transparency?lang=en) before you connect.

**Copy this DNS address**

```text
https://dns.unfilteredhub.workers.dev/dns-query
```

1. In Chrome, open **Settings → Privacy and security → Security**. Make a note of your current DNS setting.
2. Turn on **Use secure DNS** and choose a custom provider from the list.
3. Paste the complete address above, starting with `https://` and ending in `/dns-query`. The homepage address ending in `?lang=en` will not work here.
4. Open the [connection page](https://dns.unfilteredhub.workers.dev/whoami?lang=en) and select **Test connection**. See [how to read the results](#everyday-use) below.

A managed device or parental controls can make this setting unavailable. [Chrome’s official guide](https://support.google.com/chrome/answer/10468685?co=GENIE.Platform%3DDesktop&hl=en)

## Connect a device

Open [device setup](https://dns.unfilteredhub.workers.dev/setup?lang=en), choose your device and select **Preview settings**. Leave the hostname as shown for the public service, or enter the hostname of your own server. Neither the preview nor scanning the QR code changes your settings automatically.

![Device setup with Android selected and the public Worker hostname](assets/setup-en.png)

| Device or browser | How to connect |
|---|---|
| **Android** | In a DoH app such as Intra, select a custom server, paste the full DNS address and enable it. Android’s system **Private DNS** field expects a DoT hostname and cannot use this HTTPS URL. The JSON export and DNS Stamp use the same filtered address. |
| **iPhone and iPad** | Download the Apple profile from the setup page. In **Settings → Profile Downloaded**, review the destination. The profile is unsigned and changes DNS across networks. Install it only if you trust the server. [Apple’s instructions](https://support.apple.com/en-us/102400) |
| **Mac** | Download the Apple profile and make the same checks in **System Settings → Device Management** before installing. |
| **Edge and Firefox** | Search Edge settings for **Secure DNS**. In Firefox, open **Privacy & Security → DNS over HTTPS**. Choose a custom provider and enter the full DNS address. These settings affect only the selected browser, including on Windows. |

## Everyday use

You can close the UnfilteredHub page after setup. Browse as usual. To check a domain, [search or download the built-in list](https://dns.unfilteredhub.workers.dev/blocklist?lang=en).

- **Read the test results.** “Reached · HTTP 200” means the page contacted the server. “Valid A record” means it received an address for `example.com`. “Device DNS path” may still say “Unverified” because the page cannot inspect DNS settings in other apps.
- **If a site stops working**, switch back to your previous DNS provider and try the site again. Everyone on the public service shares the same filter. For personal exceptions, [run your own server](#run-your-own-server).
- **To stop filtering**, restore your previous provider in the browser, disable the DoH app on Android or remove the UnfilteredHub profile on your Apple device. [Troubleshooting guide](USAGE.md#troubleshooting)

## Run your own server

Only the operator can sign in to the public service’s dashboard, and its rules apply to every user. To create your own allowlist or schedule focus hours, run the project in your own Cloudflare account. Devices using the same server address share one active profile.

### Start locally

Use Node.js `^22.19.0 || >=24.0.0` and npm 10 or later. The local checks do not need a Cloudflare account.

```bash
git clone https://github.com/hamzaciftci/unfiltered-hub.git
cd unfiltered-hub
npm ci --ignore-scripts
npm run dev
```

Open the URL printed by Wrangler. Check `/health` for `"status": "ok"` and `"service": "unfilteredhub-doh"`. This tests the HTTP handler without contacting a DNS provider. Use `/whoami` to send an example query. A valid answer verifies that request alone. The device may still use another resolver for everyday traffic.

### Use your own rules

1. [Deploy the project](#deployment) to your Cloudflare account. Built-in filtering works without a database. To save personal rules, [configure storage](#storage-and-rule-management) and [turn on the admin dashboard](#turn-on-the-dashboard).
2. Open `/admin/dashboard?lang=en` on your server. In **Rule check**, enter `ads.doubleclick.net` and select **Explain decision**. The dashboard shows which parent domain matched without sending a DNS query to a provider.
3. If you need an exception, preview an allow rule for the narrowest useful subdomain. Compare the old and new decisions before saving. Replace the public address in your device settings with your own Worker address.

![The rule inspector traces an ad subdomain to a built-in block on its parent domain](assets/rule-en.png)

The [live website](https://dns.unfilteredhub.workers.dev/?lang=en) and DNS service run on the same Cloudflare Worker. This repository contains the [homepage](src/landing.ts), [shared layout](src/ui.ts) and [request routing](src/index.ts). Compare the [v3.0.0 release of 16 December 2026](https://github.com/hamzaciftci/unfiltered-hub/releases/tag/v3.0.0) with the [running service](https://dns.unfilteredhub.workers.dev/health) and [package](package.json).

## Admin dashboard

The dashboard lets you watch daily counters, see why a domain was blocked, add personal allow and block rules, and manage profiles and focus hours. Only the operator can sign in to the public service’s dashboard. For your own rules, [run your own server](#run-your-own-server) and follow these steps on your own Worker address. Never type your own key into the sign-in page of a server you do not control.

### Turn on the dashboard

The dashboard stays off until you define a secret named `ADMIN_KEY`. The sign-in page still loads, but admin requests return HTTP 503.

1. Generate a random value in your password manager. 64 hexadecimal characters (32 bytes) are recommended. The Worker rejects values shorter than 16 characters and known weak values.
2. In the Cloudflare dashboard, open **Workers & Pages → your Worker → Settings → Variables and Secrets → Add**. Choose type **Secret** and name `ADMIN_KEY`. Paste the value and select **Deploy**. On the command line, `npx wrangler secret put ADMIN_KEY` does the same.
3. Open `https://<your-worker>/admin/stats` without sending a key. **401** means the dashboard is on. **503** means the key is missing or too weak.

Adding a secret publishes a new Worker version without changing the code. DNS queries keep working. Cloudflare stores the key encrypted. Never put it in the repository, `wrangler.toml` or a URL.

### Sign in

Open `https://<your-worker>/admin/dashboard?lang=en`. Paste the key into **Admin key** and select **Sign in**. The key stays in page memory only and travels in the `X-API-Key` header of each request. Refreshing the page, 15 minutes of inactivity or **Sign out** clears it. Use the dashboard’s **Refresh** button instead of reloading the browser tab.

### Sections

| Section | What it does | Example |
|---|---|---|
| **Overview** | Shows today’s UTC totals, the last 7 days and the KV status. Totals cover queries, blocks, cache hits and error rate. | Counts are estimates and can lag by a few minutes because they are written in batches. |
| **Rule check** | Explains why a domain is blocked or allowed without sending a DNS query. Personal allow and block previews also live here. | `ads.doubleclick.net` → Blocked · Built-in list · `doubleclick.net` |
| **Lists** | Pages through personal blocks, personal allows and imported domains. | A row’s **Remove** or **Allow** button fills in the preview form. |
| **Profiles & focus** | Compares the Balanced, Strict and Custom profiles on sample domains and schedules focus hours. | The Strict profile blocks `criteo.com`. |

### Apply changes safely

1. Select **Preview changes** or **Compare**. A preview saves nothing.
2. Compare the **Now** and **Proposed** columns. A rule covers the target domain and all its subdomains.
3. If the result is right, select **Confirm and apply**. The change affects every device using this server. KV propagation and device caches can delay the visible result by a few minutes.
4. If needed, **Undo last change** restores the previous settings as a new revision.

The [user guide](USAGE.md#fix-a-false-positive) covers rules, profiles, focus hours and imports in more detail.

### Error responses

| Response | Meaning and next step |
|---|---|
| 401 | Wrong or missing key. Do not keep guessing. Ten failed attempts in a row trigger a five-minute lockout. |
| 403 | If `ADMIN_ALLOWED_IPS` is set, your IP address is not on the list. |
| 409 | The rules changed in another session. Select **Refresh** and preview again. |
| 429 | Rate limit reached. Wait a while. |
| 503 | `ADMIN_KEY` is missing or weak, or the operation needs a storage binding that is not configured. |

### Extra protection, key rotation and turning it off

- **Cloudflare Access is optional.** If your Worker runs on your own domain in Cloudflare, you can add a self-hosted Access application that covers only `/admin` and its subpaths. In a private window, confirm that both `/admin/dashboard` and `/admin/stats` are blocked. Never put the whole Worker behind Access. DNS clients cannot pass a sign-in page and the service would stop. According to [Cloudflare’s documentation](https://developers.cloudflare.com/cloudflare-one/access-controls/applications/http-apps/self-hosted-public-app/), a path-limited application needs an active domain in the account. On workers.dev-only setups, rely on a strong key, the failed-attempt lockout and optionally `ADMIN_ALLOWED_IPS`.
- **If the key leaks**, set a new value under the same name and deploy. The old key stops working with the new version. Then remove unwanted rules in **Lists**.
- **To turn the dashboard off**, delete the `ADMIN_KEY` secret and deploy. Admin requests return 503 again. DNS service is not affected.

## Features

| Entry point | What you can do |
|---|---|
| `/dns-query` | Send [RFC 8484](https://www.rfc-editor.org/rfc/rfc8484) wire queries using GET `?dns=` or POST `application/dns-message`, or JSON GET `?name=&type=` |
| `/setup` | Generate an Apple profile, Android configuration, DNS Stamp and QR code from the hostname you enter |
| `/whoami` | See HTTP reachability, the sample DNS result and the limits of device verification. JSON is available with `?format=json` |
| `/blocklist` | Search the built-in domains, browse pages or export `/blocklist.txt` and `/blocklist.json`. Personal rules stay private |
| `/transparency` | Inspect build information, provider order, scores and cache policy. Also supports `?format=json` |
| `/admin/dashboard` | Sign in, view aggregate UTC counters, inspect decisions, manage rules and compare policies |
| `/api/impact` | Public totals are off by default. Returns `{"available":false}` when disabled or data is missing |

### Storage and rule management

| Configuration | Capabilities |
|---|---|
| No bindings | Core filter, in-memory limits, Cache API, DNS forwarding, public information and setup |
| `BLOCKLIST` KV | Personal allows and blocks, cached snapshot and approximate daily statistics. Use a single editor in legacy mode |
| KV + `RULE_STORE` | SQLite Durable Object for version checks, queued publication, imports, profiles, schedules and undo |
| KV + `STATS_STORE` | SQLite Durable Object for deduplicating daily batches and coordinating KV writes |

For an existing deployment, back up the active snapshot and review migration tags first. The optional bindings and SQLite migration are shown together in [wrangler.toml](wrangler.toml). Legacy entries remain personal rules. See [USAGE.md](USAGE.md) for setup and [DOCS.md](DOCS.md) for the API and storage model.

<details>
<summary>Inspect a rule, preview an exception and schedule focus hours</summary>

1. Open **Rule check**. Enter a host, such as `img.shop.example`. The server evaluates the policy without an upstream lookup. The result shows the matching parent, the source and its priority.
2. Preview an allow or block for the smallest useful domain. Every rule covers its descendants. Personal allows take priority, then manual blocks, focus hours, imported rules and the built-in list. An allowed name may still fail upstream.
3. Review the before/after decisions and confirm. A revision conflict requires a refresh and a new preview. In coordinated mode you can restore the preceding revision. Publication, KV propagation and client caches may delay the visible result.
4. In **Profiles & focus**, compare Balanced, Strict or Custom on the same samples. Strict adds six domains to Balanced. Custom controls the built-in and imported lists and adds extra blocks. Only one profile is active across `/dns-query`. Personal rules survive profile changes.
5. Focus hours are off by default. Select the time zone, start days, hours and domains. An end time earlier than the start crosses midnight. Preview the current effect before saving. The panel shows the next transition and offers 15- or 60-minute pauses.

</details>

<details>
<summary>Preview and refresh imported lists</summary>

Use local files you have permission to use. Start with an offline preview.

```bash
npm run import -- --hosts hosts.txt --adguard filter.txt
```

This compares with an empty list and reports sizes and skipped entries. For a diff against an existing installation, use the documented authenticated preview. Publication requires licenses, a reviewed revision and an explicit apply flag. Shrinking by more than 25% requires separate confirmation. See [USAGE.md](USAGE.md) and [DOCS.md](DOCS.md) before publishing. Do not overwrite the KV snapshot directly.

</details>

## Architecture

The [TypeScript Worker](src/index.ts) checks the policy **before** reading from the Cloudflare Cache API. A blocked domain never reaches an upstream resolver.

### Technology stack

| Layer | Technology |
|---|---|
| Runtime | TypeScript in strict mode on Cloudflare Workers, deployed with Wrangler |
| DNS | RFC 8484 wire messages, JSON queries and Cloudflare Cache API |
| Optional storage | Workers KV for snapshots and counters, SQLite-backed Durable Objects for coordinated writes |
| Interface | Server-rendered HTML, CSS, browser JavaScript and `qrcode-generator` |
| Verification | Vitest, Miniflare, Playwright and GitHub Actions |

### DNS request path

```mermaid
flowchart TD
    A["Device · DNS over HTTPS"] --> B["Worker · Validate query and check limits"]
    B --> C{"Domain policy"}
    C -->|Blocked| D["Local NXDOMAIN"]
    C -->|Allowed| E{"Cache API"}
    E -->|Hit| F["Reply with remaining TTL"]
    E -->|Miss| G["Query a compatible resolver"]
    G --> H["Validate reply and calculate TTL"]
    H --> F
    H -.->|If cacheable| E
```

With coordinated editing, RuleStore publishes versioned snapshots to Workers KV. Each Worker instance loads its own copy. Optional StatsStore coordinates writes of daily UTC totals to KV for the dashboard.

<details>
<summary>Provider selection, caching and DNS protocol details</summary>

- **Providers** · Cloudflare and Google support JSON and wire requests here. Google JSON uses `/resolve`. Quad9 is wire-only in this implementation. Adaptive ranking uses latency and failure history. `UPSTREAM` sets preference. With `UPSTREAM_STRICT="true"`, configure an explicit compatible list. An empty or incompatible selection leaves no fallback.
- **Cache** · The Worker evaluates rules before cache access. Positive entries have a 3,600-second ceiling. Negative entries require SOA information and have a 300-second ceiling. TTL and HTTP age can reduce both to zero. SERVFAIL is never served as a cached DNS answer. A short failure cooldown limits repeated upstream calls.
- **Protocol** · Wire transaction IDs follow the requesting client. Cache keys account for DO/CD and upstream policy. Private EDNS options and OPT-bearing replies bypass shared reuse. `DNS_PRIVACY="true"` removes client subnet information. DNSSEC validation depends on the upstream.
- **Local blocks** · A blocked query returns NXDOMAIN. `EXTENDED_ERRORS="true"` enables EDE 15 or 17 for compatible EDNS clients without publishing personal rule text.

</details>

<details>
<summary>Source files by responsibility</summary>

| Code | Responsibility |
|---|---|
| `src/index.ts`, `dnsJson.ts`, `dnsWire.ts`, `resolver.ts`, `cache.ts` | Requests, protocol checks, provider selection and cache lifetime |
| `blocklist.ts`, `blocker.ts`, `policy.ts`, `listImport.ts`, `ruleStore.ts` | Domain rules, list formats, focus schedules, publication and rollback |
| `abuse.ts`, `admin.ts`, `adminAuth.ts`, `rateLimiter.ts` | DNS limits, API endpoints, access and request limits |
| `stats.ts`, `statsStore.ts`, `impactWidget.ts` | Daily counts and optional public summaries |
| `ui*.ts`, `landing.ts`, `dashboard.ts`, `setup.ts`, `*-profile.ts` | Shared UI, dashboard, setup and profiles |
| `whoami.ts`, `transparency.ts`, `blocklistViewer.ts` | Diagnostics and public policy information |

</details>

## Tests

Run these commands from the project root. The Playwright tests use the Worker bundle built by `check`.

```bash
npm run check
npx playwright install chromium
npm run test:browser
```

- **`npm run check`** runs TypeScript, Vitest, a Wrangler dry run and Miniflare integration tests.
- **`npm run test:browser`** exercises the English and Turkish interfaces in Chromium at mobile and desktop widths.
- [GitHub Actions](.github/workflows/ci.yml) runs the checks and dependency audit on Node.js 22 and 24, with browser tests on Node.js 24.

## Deployment

GitHub Actions runs CI only. Publishing is a separate Wrangler step. Start with a unique Worker name and a test deployment. On an existing service, preserve the active bindings, secrets and migration history before you deploy.

Confirm the target account, bindings and budget in [wrangler.toml](wrangler.toml) and review the [security model](#security-model), [free tier budget](#cloudflare-free-tier-budget) and [production checklist](PRODUCTION_CHECKLIST.md). Only run the following when you intend to publish to that account.

```bash
npx wrangler login
npx wrangler whoami
npm run deploy
```

Use your actual HTTPS origin in place of `dns.example.com`. For example, `https://dns.example.com/dns-query?name=example.com&type=A` returns DNS JSON if a compatible provider is available. A GET URL contains the question. Prefer binary POST when the client supports it.

## Security model

DoH encrypts the device-to-Worker and Worker-to-provider links. Cloudflare and the selected upstream can process DNS data. Destination IPs remain visible on the network. DNS filtering cannot separate ads served from the same host as wanted content or provide VPN anonymity.

- The application keeps aggregate counters without a per-query history. The checked-in configuration disables Worker logs and traces. Account settings, external proxies, upstream logging and client history need separate review. Enable `PUBLIC_STATS="true"` only if you want to share daily totals.
- Set a strong random `ADMIN_KEY` through `npx wrangler secret put ADMIN_KEY`. For local development, copy `.dev.vars.example` to the ignored `.dev.vars`. Never put the key in a URL or tracked file. Missing, short (under 16 characters) or known weak keys disable admin access.
- The dashboard keeps the key in page memory, sends `X-API-Key`, and signs out on refresh or 15 minutes of inactivity. `ADMIN_ALLOWED_IPS` optionally restricts access. HMAC clients must use the current timestamp, nonce and body-bound signature format in [DOCS.md](DOCS.md#admin-api). Replay checks are local to a Worker instance.
- DNS limits use bounded, per-isolate memory. The policy checks dangerous query types and suspicious labels, including high-entropy names. The default cap is 200 requests per minute per IP. Excessive or repeatedly suspicious traffic can trigger a five-minute block. HTTP 429 includes `Retry-After`. Admin reads, writes and failed attempts have separate limits.

## Cloudflare free tier budget

Allow for [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) of 100,000 requests per day and 10 ms CPU per request, plus [KV limits](https://developers.cloudflare.com/kv/platform/limits/) of 100,000 reads and 1,000 writes per day on Free. Check [Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits/) and remaining account capacity before enabling optional storage.

- A cache hit still invokes the Worker. Every active isolate can load its own rules and flush counters. Large snapshots cost CPU and memory.
- KV updates are [eventually consistent](https://developers.cloudflare.com/kv/concepts/how-kv-works/). The local snapshot refresh interval is five minutes. Propagation can take longer. A failed refresh retains a valid in-memory snapshot when available. A cold Worker may fall back to built-in filtering.
- Statistics are approximate. Short-lived instances can lose unflushed counts and parallel KV-only writes can overlap. Counters use UTC dates and eight-day retention. Visible dashboards poll every five minutes while signed in. Background tabs pause automatic refresh.

## Documentation

- **Use the service** · [Device setup and troubleshooting](USAGE.md) · [Admin dashboard](#admin-dashboard) · [Production checklist](PRODUCTION_CHECKLIST.md)
- **Integrate** · [DNS API](DOCS.md#dns-api) · [Admin API](DOCS.md#admin-api) · [Technical guide](DOCS.md)
- **Contribute** · [Contributor guide](CONTRIBUTING.md) · [Security reports](SECURITY.md)

## CHANGELOG

| Version | Status or date | Highlights |
|---|---|---|
| [3.0.0](#v300) | [Live](https://dns.unfilteredhub.workers.dev/health) · 2026-12-16 | Preview rule changes, compare filter profiles and schedule focus hours. |
| [2.0.0](#v200) | 2026-07-07 | Cache binary DNS responses, add personal allow rules and batch statistics to reduce KV writes. |
| [1.0.0](#v100) | 2026-02-15 | Initial DoH proxy with domain filtering, adaptive resolver selection and a device setup wizard. |

[Before upgrading](#before-upgrading) · [GitHub releases](https://github.com/hamzaciftci/unfiltered-hub/releases) · [Upgrade checklist](PRODUCTION_CHECKLIST.md)

### Unreleased

Since [v3.0.0](#v300), the device guides and public service links have been updated. Both READMEs now include the full release history.

- **Admin dashboard guide.** One [section](#admin-dashboard) now covers turning the dashboard on, signing in, each screen, the safe change flow and error responses.
- **Administration enabled on the public service.** On 16 December 2026 the public Worker received an `ADMIN_KEY` secret. Only the operator can sign in. The Worker code and DNS behaviour did not change. Public service users need to do nothing.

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

## License

[MIT](LICENSE) · Copyright © 2025 UnfilteredHub

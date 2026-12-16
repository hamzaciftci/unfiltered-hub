<div align="center">

<img src="assets/banner.svg" alt="UnfilteredHub — Self-hosted DNS-over-HTTPS on Cloudflare Workers" width="100%">

<br>

[![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-F38020?logo=cloudflare&logoColor=white)](https://workers.cloudflare.com/)
[![CI](https://github.com/hamzaciftci/unfiltered-hub/actions/workflows/ci.yml/badge.svg)](https://github.com/hamzaciftci/unfiltered-hub/actions/workflows/ci.yml)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white)](tsconfig.json)
[![Node.js 22.19 or 24+](https://img.shields.io/badge/Node.js-22.19%20or%2024%2B-339933?logo=node.js&logoColor=white)](package.json)
[![RFC 8484](https://img.shields.io/badge/RFC-8484-5865F2)](https://datatracker.ietf.org/doc/html/rfc8484)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue)](LICENSE)

**English** · [Türkçe](README.tr.md)

[Quick start](#quick-start) · [Features](#features) · [Budget](#cloudflare-free-tier-budget) · [Security](#security-model) · [Architecture](#architecture) · [Docs](#documentation)

</div>

---


**UnfilteredHub 3.0.0** is a personal DNS-over-HTTPS (DoH) proxy running on Cloudflare Workers. Set up a device, check why a domain was blocked and preview an exception before you apply it. The Worker can serve DNS with its built-in list and no database.

## Quick start

Use Node.js `^22.19.0 || >=24.0.0` and npm 10 or later. The local checks do not need a Cloudflare account.

```bash
git clone https://github.com/hamzaciftci/unfiltered-hub.git
cd unfiltered-hub
npm ci --ignore-scripts
npm run check
npx playwright install chromium
npm run test:browser
npm run dev
```

`npm run check` runs TypeScript, Vitest, a dry-run Worker build and Miniflare integration tests. Browser tests use that build. Open the URL printed by Wrangler. `/health` verifies the HTTP handler. `/whoami` can send a sample DNS request to this Worker. A valid answer confirms that request only. The device's default DNS route remains unverified.

### Connect a device

Open `/setup` on your HTTPS Worker. Choose a device or browser, confirm the host and review the generated address. Save the old DNS settings first.

- **Apple** · Review the unsigned `.mobileconfig` before installing. Remove the profile to restore the previous configuration.
- **Android** · Use an app that accepts a custom DoH URL, such as Intra. The Android Private DNS hostname field expects DoT. This Worker serves HTTPS. The JSON export and DNS Stamp describe the same filtered endpoint.
- **Browsers and Windows** · Choose a custom secure DNS provider in Chrome, Edge or Firefox. This covers that browser only.
- **QR** · The QR code contains the HTTPS endpoint only. Scanning it does not install DNS settings.

### Publish your own Worker

Confirm the target account, bindings and budget in [wrangler.toml](wrangler.toml) and review the [production checklist](PRODUCTION_CHECKLIST.md). Only run the following when you intend to publish to that account.

```bash
npx wrangler login
npx wrangler whoami
npm run deploy
```

Use your actual HTTPS origin in place of `dns.example.com`. For example, `https://dns.example.com/dns-query?name=example.com&type=A` returns DNS JSON if a compatible provider is available. A GET URL contains the question. Prefer binary POST when the client supports it.

## Features

| Entry point | What you can do |
|---|---|
| `/dns-query` | Send [RFC 8484](https://www.rfc-editor.org/rfc/rfc8484) wire queries using GET `?dns=` or POST `application/dns-message`, or JSON GET `?name=&type=` |
| `/setup` | Generate an Apple profile, Android configuration, DNS Stamp and QR code from one verified hostname format |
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

1. Open **Rule check**. Enter a host, such as `img.shop.example`. The server evaluates the policy without an upstream lookup. The result shows the matching parent, the source and its priority.
2. Preview an allow or block for the smallest useful domain. Every rule covers its descendants. Personal allows take priority, then manual blocks, focus hours, imported rules and the built-in list. An allowed name may still fail upstream.
3. Review the before/after decisions and confirm. A revision conflict requires a refresh and a new preview. In coordinated mode you can restore the preceding revision. Publication, KV propagation and client caches may delay the visible result.
4. In **Profiles & focus**, compare Balanced, Strict or Custom on the same samples. Strict adds six domains to Balanced. Custom controls the built-in and imported lists and adds extra blocks. Only one profile is active across `/dns-query`. Personal rules survive profile changes.
5. Focus hours are off by default. Select the time zone, start days, hours and domains. An end time earlier than the start crosses midnight. Preview the current effect before saving. The panel shows the next transition and offers 15- or 60-minute pauses.

### Refresh imported lists

Use local files you have permission to use. Start with an offline preview.

```bash
npm run import -- --hosts hosts.txt --adguard filter.txt
```

This compares with an empty list and reports sizes and skipped entries. For a diff against an existing installation, use the documented authenticated preview. Publication requires licenses, a reviewed revision and an explicit apply flag. Shrinking by more than 25% requires separate confirmation. See [USAGE.md](USAGE.md) and [DOCS.md](DOCS.md) before publishing. Do not overwrite the KV snapshot directly.

## Architecture

```text
Device → HTTPS Worker → parse and validate → abuse checks → domain policy
    ├─ Block → local NXDOMAIN
    ├─ Cache hit → aged answer
    └─ Cache miss → eligible provider → validate and age → reply and cache if eligible

Admin → RuleStore → versioned KV snapshot → per-isolate policy
UTC counters → optional StatsStore → KV → authenticated dashboard
```

- **Providers** · Cloudflare and Google support JSON and wire requests here. Google JSON uses `/resolve`. Quad9 is wire-only in this implementation. Adaptive ranking uses latency and failure history. `UPSTREAM` sets preference. With `UPSTREAM_STRICT="true"`, configure an explicit compatible list. An empty or incompatible selection leaves no fallback.
- **Cache** · The Worker evaluates rules before cache access. Positive entries have a 3,600-second ceiling. Negative entries require SOA information and have a 300-second ceiling. TTL and HTTP age can reduce both to zero. SERVFAIL is never served as a cached DNS answer. A short failure cooldown limits repeated upstream calls.
- **Protocol** · Wire transaction IDs follow the requesting client. Cache keys account for DO/CD and upstream policy. Private EDNS options and OPT-bearing replies bypass shared reuse. `DNS_PRIVACY="true"` removes client subnet information. DNSSEC validation depends on the upstream.
- **Local blocks** · A blocked query returns NXDOMAIN. `EXTENDED_ERRORS="true"` enables EDE 15 or 17 for compatible EDNS clients without publishing personal rule text.

| Code | Responsibility |
|---|---|
| `src/index.ts`, `dnsJson.ts`, `dnsWire.ts`, `resolver.ts`, `cache.ts` | Requests, protocol checks, provider selection and cache lifetime |
| `blocklist.ts`, `blocker.ts`, `policy.ts`, `listImport.ts`, `ruleStore.ts` | Domain rules, list formats, focus schedules, publication and rollback |
| `abuse.ts`, `admin.ts`, `adminAuth.ts`, `rateLimiter.ts` | DNS limits, API endpoints, access and request limits |
| `stats.ts`, `statsStore.ts`, `impactWidget.ts` | Daily counts and optional public summaries |
| `ui*.ts`, `landing.ts`, `dashboard.ts`, `setup.ts`, `*-profile.ts` | Shared UI, dashboard, setup and profiles |
| `whoami.ts`, `transparency.ts`, `blocklistViewer.ts` | Diagnostics and public policy information |

## Security model

DoH encrypts the device-to-Worker and Worker-to-provider links. Cloudflare and the selected upstream can process DNS data. Destination IPs remain visible on the network. DNS filtering cannot separate ads served from the same host as wanted content or provide VPN anonymity.

- The application keeps aggregate counters without a per-query history. The checked-in configuration disables Worker logs and traces. Account settings, external proxies, upstream logging and client history need separate review. Enable `PUBLIC_STATS="true"` only if you want to share daily totals.
- Set a strong random `ADMIN_KEY` through `npx wrangler secret put ADMIN_KEY`. For local development, copy `.dev.vars.example` to the ignored `.dev.vars`. Never put the key in a URL or tracked file. Missing, short (under 16 characters) or known weak keys disable admin access.
- The dashboard keeps the key in page memory, sends `X-API-Key`, and signs out on refresh or 15 minutes of inactivity. `ADMIN_ALLOWED_IPS` optionally restricts access. HMAC clients must use the current timestamp, nonce and body-bound signature format in [DOCS.md](DOCS.md). Replay checks are local to a Worker instance.
- DNS limits use bounded, per-isolate memory. The policy checks dangerous query types and suspicious labels, including high-entropy names. The default cap is 200 requests per minute per IP. Excessive or repeatedly suspicious traffic can trigger a five-minute block. HTTP 429 includes `Retry-After`. Admin reads, writes and failed attempts have separate limits.

## Cloudflare free tier budget

Allow for [Workers limits](https://developers.cloudflare.com/workers/platform/limits/) of 100,000 requests per day and 10 ms CPU per request, plus [KV limits](https://developers.cloudflare.com/kv/platform/limits/) of 100,000 reads and 1,000 writes per day on Free. Check [Durable Objects limits](https://developers.cloudflare.com/durable-objects/platform/limits/) and remaining account capacity before enabling optional storage.

- A cache hit still invokes the Worker. Every active isolate can load its own rules and flush counters. Large snapshots cost CPU and memory.
- KV updates are [eventually consistent](https://developers.cloudflare.com/kv/concepts/how-kv-works/). The local snapshot refresh interval is five minutes. Propagation can take longer. A failed refresh retains a valid in-memory snapshot when available. A cold Worker may fall back to built-in filtering.
- Statistics are approximate. Short-lived instances can lose unflushed counts and parallel KV-only writes can overlap. Counters use UTC dates and eight-day retention. Visible dashboards poll every five minutes while signed in. Background tabs pause automatic refresh.

## Documentation

[USAGE.md](USAGE.md) covers devices and daily operations. [DOCS.md](DOCS.md) covers protocol and API details. Review [CONTRIBUTING.md](CONTRIBUTING.md), [SECURITY.md](SECURITY.md) and [PRODUCTION_CHECKLIST.md](PRODUCTION_CHECKLIST.md) before contributing, reporting issues or publishing.

[CI](.github/workflows/ci.yml) checks Node 22 and 24, runs browser flows on Node 24 and audits dependencies.

## License

[MIT](LICENSE)

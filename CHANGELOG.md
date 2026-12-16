# Changelog

[Overview](README.md) · [Türkçe](README.tr.md) · [Upgrade checklist](PRODUCTION_CHECKLIST.md) · [GitHub releases](https://github.com/hamzaciftci/unfiltered-hub/releases)

## Unreleased

The [package on main](package.json) is **3.0.0**. As of 16 December 2026, the latest GitHub release is [v2.0.0](https://github.com/hamzaciftci/unfiltered-hub/releases/tag/v2.0.0). The changes below cover [v2.0.0 through main](https://github.com/hamzaciftci/unfiltered-hub/compare/v2.0.0...main).

On that date, the [public Worker](https://unfilteredhub-doh.nobetci-eczane.workers.dev/health) was running version **3.0.0** from [`8106302`](https://github.com/hamzaciftci/unfiltered-hub/commit/8106302bc6e27d7bb31b1aa1358fb733da078563) with administration disabled. Check `/health` for a v3 instance's package version and the deployment record for its exact commit.

### Device setup and filtering

- Preview device settings in English or Turkish. Check HTTP reachability and a sample DNS result separately on `/whoami`.
- Inspect which rule matched a domain and preview the effect on its descendants before saving.
- Use the optional SQLite-backed `RuleStore` with KV for revisions, undo, Hosts and AdGuard imports, filter profiles and scheduled focus hours.

### DNS and privacy

- Select compatible providers by request format. A strict provider list can restrict fallback. Quad9 handles wire requests only.
- Account for HTTP age and negative-answer SOA data when reusing responses. Optionally attach Extended DNS Errors to local blocks.
- Keep public statistics off by default. The optional `StatsStore` deduplicates counter batches before publishing daily totals to KV.

### Before upgrading

- **Update signed admin clients.** The [v3 signature](DOCS.md#admin-api) includes the query string, a nonce and a digest of the exact request body. Older signatures fail authentication.
- **Back up rules and review migration history.** Follow the [migration and rollback checklist](PRODUCTION_CHECKLIST.md) before enabling SQLite bindings. Avoid running legacy and coordinated writers against the same snapshot.
- Check [Node.js and npm requirements](package.json). The [CI workflow](.github/workflows/ci.yml) exercises Node 22 and 24, with Chromium tests on Node 24.

## [v2.0.0](https://github.com/hamzaciftci/unfiltered-hub/releases/tag/v2.0.0) · 2026-07-07

- Added wire-format caching with TTL checks and transaction ID rewriting for each client.
- Replaced per-label KV reads with a shared rule snapshot. Added personal allow rules and a refresh endpoint.
- Moved DNS rate limits into isolate memory and batched daily statistics to reduce KV writes.
- Disabled admin access for weak or missing keys and added automated coverage for DNS, caching and KV usage.

[Compare v1.0.0 with v2.0.0](https://github.com/hamzaciftci/unfiltered-hub/compare/v1.0.0...v2.0.0)

## [v1.0.0](https://github.com/hamzaciftci/unfiltered-hub/tree/v1.0.0) · 2026-02-15

- Introduced a Cloudflare Worker for DNS-over-HTTPS with domain filtering, adaptive upstream selection and rate limits.
- Added a setup wizard, QR codes, public diagnostic pages and authenticated administration.

# Unfiltered Hub v3 release checklist

Record the candidate SHA, the operating account, target Worker, current deployment ID, test results and rollback version privately. Keep credentials, incoming requests, IP addresses, rule contents and customer data out of release notes.

## 1. Run the release checks

1. Use an up-to-date Node 22 (22.19 or later) and Node 24. Install from the lockfile with `npm ci --ignore-scripts`. Run `npm run check` and `npm audit --audit-level=high` on each.
2. Install the Chromium test runtime with `npx playwright install chromium`. Run `npm run test:browser` against the build from step 1. The browser test intercepts network requests and runs the built Worker locally.
3. Review Turkish and English at 360 and 1440 px. Check keyboard navigation, zoom, long domains, the disabled and configured admin states, session expiry, failed DNS diagnostics, undo and profile comparison. Never enter a production key in automated tests.
4. Compare profiles, QR and downloaded configuration for one test origin. Verify native installation and removal on a disposable device before claiming device compatibility. Opening the web page cannot prove device-wide DNS routing.
5. Compare at least three runs of the same request mix against the base build. Separate first request, blocked name, cache hit and upstream miss. Investigate a p95 increase above 10% before release. A local round trip includes the test runner. Measure Worker CPU against the actual traffic and list size in staging.
6. Check CI on the exact head SHA before merging. Retest every fix. A Wrangler dry run only produces a bundle.

## 2. Choose deployment mode

| Mode | Bindings and secrets | Behavior |
| --- | --- | --- |
| Basic | None | Built-in filters, DoH and public guides. No admin access or persistent counters. |
| Legacy KV | BLOCKLIST and ADMIN_KEY | Single-editor manual rules and approximate statistics. Concurrent KV writes can lose changes. |
| Coordinated | BLOCKLIST, ADMIN_KEY, RULE_STORE and STATS_STORE | SQLite-backed Durable Objects coordinate rule history, profiles, focus windows, imports and deduplicated statistics. |

- Use distinct Worker names, namespaces, secrets and routes for staging and production. Do not commit account-specific config. The commented bindings in `wrangler.toml` are examples. Verify the actual bindings and routes on the target before deploying. A config with omitted bindings can disconnect existing storage.
- Keep `PUBLIC_STATS` and `EXTENDED_ERRORS` off unless selected. Preserve `DNS_PRIVACY`. Check `UPSTREAM` before enabling `UPSTREAM_STRICT`. A Quad9-only deployment supports binary DNS queries but has no compatible JSON upstream.
- Set `BUILD_TIME` to the candidate's UTC build timestamp if available. An unset value is reported as unavailable. The package version is part of the bundle.
- The admin API requires a strong secret. Prefer a random value with at least 32 characters, set by the owner through the account's secret manager. Use `ADMIN_ALLOWED_IPS` where practical. Verify empty and weak credentials fail closed.
- Validate the absence of request bodies, query parameters, individual domains, keys and IP addresses in application logs with synthetic requests. Review account-level logging, traces, analytics and retention separately. Do not infer privacy from a single Worker setting.

## 3. Upgrade data without losing manual rules

1. Freeze old writers, including any legacy import jobs. Back up the active KV snapshot and configuration to protected storage. Verify a restore in a separate namespace. Keep the old bindings intact.
2. Start with the existing KV snapshot. Each old block and allow entry is treated as personal because its source cannot be inferred. Pin the initial copy with `RULE_SEED_SHA256` using the SHA-256 hex digest of the exact UTF-8 KV payload, including original line endings. A mismatched seed is rejected. Review duplicates later. Never replace this snapshot with an empty import.
3. Introduce the SQLite classes as a separate, compatible deployment. Review migration tags on the target. Use a fresh unique migration for genuinely new classes. Do not replay initial migrations or delete existing classes. Test initialization with the previous data and keep a rollback build with the same exports and storage schema.
4. Validate the coordinated writer on staging. Create an exception, preview a subdomain, undo the change, and compare the resulting decision. Run a partial-source import test. Confirm a stale revision returns 409 and that a failed KV write leaves the previous published state intact.
5. Wait until published and edited revisions match. Check other edge locations separately. KV replication and the five-minute in-memory snapshot can delay visibility. Refresh affects one isolate. Only one version of the management writer may accept edits during rollout.
6. If the panel reports `publicationConflict`, keep edits frozen and compare the KV payload to the backed-up and coordinated revisions. Check for stale replicas and older writers before resolving anything. KV offers no atomic compare-and-set operation.
7. Resume edits after traffic converges. Keep the external backup. In-app undo covers the preceding revision only.

## 4. Capacity and release gates

- Check [Workers limits](https://developers.cloudflare.com/workers/platform/limits/), [KV limits](https://developers.cloudflare.com/kv/platform/limits/), [Durable Objects pricing](https://developers.cloudflare.com/durable-objects/platform/pricing/) and the actual account's remaining allowance. Worker requests include cache hits and dashboard loads. Cold list parsing, imports and large policy comparisons require independent CPU measurements.
- Review aggregated account metrics at 80% of the daily budget. Turn off public counters and set `STATS_ENABLED=false` if needed. This is an operator action. It stops new batches, while existing alarms can still finish pending writes. Do not switch to a paid plan automatically.
- For an existing service with compatible bindings, promote the candidate through 5%, 25% and 100% when [gradual deployment](https://developers.cloudflare.com/workers/versions-and-deployments/gradual-deployments/) is available. For the first two steps, observe at least 15 minutes and 100 control queries per step. If the sample is insufficient, report that explicitly and use isolated staging for synthetic traffic. New Workers require a separate staging deployment first.
- Check `/health` and `/transparency?format=json` against the candidate and Cloudflare deployment ID. Confirm the expected provider set and flags. Verify a known valid A/AAAA answer and an expected block over JSON and binary GET/POST. Distinguish transport failure, DNS failure and policy blocks. Use read-only production checks.
- Stop on loss of rules, disclosure, wrong answers, unexpected providers, quota errors, a failed smoke test or unexplained latency regression. Record the failing gate. Do not promote the affected version.

## 5. Recover

[Worker rollback](https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/) does not restore stored data. A class lifecycle change can restrict rollback targets. With authorization, select the compatible known-good deployment. Freeze writes before restoring rules. Prefer a new revision through the coordinator or recover the backed-up state in a separate namespace with a matching coordinator. Do not edit KV behind an active writer. Confirm the active version, counts, representative exceptions, DNS and admin reads before resuming traffic.

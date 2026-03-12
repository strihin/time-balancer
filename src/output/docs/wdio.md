# WDIO Adapter — Phase 1

> Foundation phase. All work here must be complete and stable before moving to any other framework adapter.

---

## Goal

Replace `weight-generation/parse-wdio-logs.awk` with a fully typed TypeScript parser implementing the shared `LogParser` interface. Validate it against real log data from `.input/`.

---

## LogParser Interface (shared contract)

All framework adapters implement this:

```typescript
interface LogParser {
  parse(input: string): ParsedTestResult[];
}

interface ParsedTestResult {
  specKey: string;   // relative path without .spec.ts, e.g. "menu/account"
  duration: number;  // seconds (averaged across runs)
  count: number;     // max scenario/test count seen across runs
}
```

Location: `src/parsers/types.ts`

---

## WDIO Log Format

The parser must handle all three runner variants from real logs:

### Web (chrome)
```
[0-0] RUNNING in chrome - file:///src/specs/admin-portal/menu/account.spec.ts
[chrome 145.0.7632.116 linux #0-0] 3 passing (1m 12.4s)
```

### Mobile — Android
```
[0-0] RUNNING in Android on Android - file:///src/specs/nextgen/item-calculation/half-and-half.spec.ts
[app.apk Android #0-0] 2 passing (3m 45s)
```

### Mobile — iOS
```
[0-0] RUNNING in iOS on iOS - file:///src/specs/nextgen/menu/items.spec.ts
[app.ipa iOS #0-0] 1 passing (2m 30s)
```

### Retry pattern
```
[0-4] RETRYING in chrome - file:///src/specs/admin-portal/account/customer.spec.ts
[0-4] RUNNING in chrome - file:///src/specs/admin-portal/account/customer.spec.ts
[chrome ... #0-4] 2 passing (2m 10s) (1 retries)
```
Retries: average the duration, do **not** increment run count.

### Failures on separate line
```
[chrome ... #0-3] 1 passing (5m 17.4s)
[chrome ... #0-3] 2 failing
```
Failing count adds to `count`, does not affect duration.

---

## Implementation Checklist

### Core parser
- [x] Create `src/parsers/types.ts` — `LogParser` and `ParsedTestResult` interfaces
- [x] Create `src/parsers/wdio.ts` — `WdioLogParser` class implementing `LogParser`
  - Extract worker ID from `[N-N]` prefix
  - Map worker → spec path on `RUNNING` line
  - Strip folder prefix (e.g. `admin-portal/`) and `.spec.ts` suffix → `specKey`
  - Parse duration: `(Xm Y.Zs)` → seconds
  - Parse counts: sum `N passing`, `N failing`, `N skipping/skipped`
  - Average duration across multiple shards running the same spec
  - Track retries: skip run count increment on retry, average duration only

### CLI integration
- [x] Add `generate-weights` subcommand to `src/cli.ts`
  ```
  time-balancer generate-weights --input <path> --component AP --env dev --framework wdio
  ```
  - `--input` accepts file or directory (mirrors bash behavior)
  - Directory mode: auto-detect `test-logs-*-N/test_results.log` pattern
  - Write output to provided `--output` path (default: `weights-<env>.json`)

### Weight file output
- [x] Produces valid weights JSON with `metadata` and `tests` keys
- [x] Support `extends` field on read (already implemented in `src/loaders/index.ts`)

---

## Test Data

Real WDIO log files are available in `.input/` for validation:

| Path | Contents |
|------|----------|
| `.input/2026-03-05/dev/AP/test-logs-AP-{1-5}/test_results.log` | AP web run, 5 shards, March 2026 |
| `.input/2026-03-02/test-logs-AP/test-logs-AP-{1-5}/test_results.log` | AP web run, 5 shards, March 2026 |
| `.input/kiosk/wdio.log` | Single-file mobile/kiosk log |
| `.input/kiosk/wdio-appium.log` | Appium mobile log |

---

## Unit Tests

File: `tests/parsers/wdio.test.ts` ✓ (11 tests passing)

| Test | Input | Expected |
|------|-------|----------|
| ✓ Parse single passing spec | `[0-0] RUNNING ... PASSED` block | 1 result with correct key/duration/count |
| ✓ Parse seconds-only duration | `(7.9s)` | 8s |
| ✓ Parse mobile Android spec | Android `RUNNING` + result block | specKey without `nextgen/` prefix |
| ✓ Average duration across workers | Same spec on workers 0-0 and 0-1 | duration = average |
| ✓ Retry: only first run kept | RETRYING then second result block | duration = first run; spec_map cleared between blocks |
| ✓ Failing line adds to count | `1 passing` + `2 failing` on next line | count = 3 |
| ✓ Arrow override | `=> billing/plans` in RUNNING line | specKey = `billing/plans` |
| ✓ No folder option | No folder configured | strips to filename only |
| ✓ Multiple specs in one log | 2 workers, 2 specs | 2 results |
| ✓ Empty log | Empty string | `[]` |
| ✓ Log with no matches | Random text | `[]` |

---

## Validation Against Real Data

After implementation, verify against `.input/2026-03-05/dev/AP/`:

```bash
# Run TS parser
npx tsx src/cli.ts generate-weights \
  --input .input/2026-03-05/dev/AP \
  --component AP \
  --env dev \
  --framework wdio

# Compare output with AWK baseline
awk -v folder="admin-portal" -f weight-generation/parse-wdio-logs.awk \
  .input/2026-03-05/dev/AP/test-logs-AP-1/test_results.log
```

Expected: same spec keys and durations (within rounding) as the AWK script produces.

---

## Done Criteria

- [x] `WdioLogParser` passes all unit tests (11/11)
- [x] `generate-weights` CLI produces output matching AWK script on `.input/2026-03-05/dev/AP/` (57 specs, identical keys, integer-rounded durations)
- [x] No AWK or bash required at runtime
- [x] `src/parsers/types.ts` exported from `src/index.ts` for adapter authors
- [x] `tsconfig.json` no longer extends a missing parent path ✓

---

## Next

Once all items above are checked off → proceed to [adapters.md](./adapters.md).

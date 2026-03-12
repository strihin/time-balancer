import { describe, expect, it } from 'vitest';

import { WdioLogParser } from '../../src/parsers/wdio.js';

// ── Fixtures ─────────────────────────────────────────────────────────────────

/** Minimal web (chrome) log: one passing spec with minutes+seconds duration */
const WEB_SINGLE_PASSING = `
[0-0] RUNNING in chrome - file:///src/specs/my-app/group-a/spec-one.spec.ts
[0-0] PASSED in chrome - file:///src/specs/my-app/group-a/spec-one.spec.ts

 "spec" Reporter:
------------------------------------------------------------------
[chrome 145.0.7632.116 linux #0-0] Running: chrome (v145.0) on linux
[chrome 145.0.7632.116 linux #0-0]
[chrome 145.0.7632.116 linux #0-0] 36 passing (5m 49.3s)
`.trim();

/** Spec with only seconds (no minutes) */
const WEB_SECONDS_ONLY = `
[0-0] RUNNING in chrome - file:///src/specs/my-app/group-a/spec-two.spec.ts
[0-0] PASSED in chrome - file:///src/specs/my-app/group-a/spec-two.spec.ts

------------------------------------------------------------------
[chrome 145.0.7632.116 linux #0-0]
[chrome 145.0.7632.116 linux #0-0] 1 passing (7.9s)
`.trim();

/** Mobile Android log */
const MOBILE_ANDROID = `
[0-0] RUNNING in Android on Android - file:///src/specs/my-mobile/group-b/spec-mobile.spec.ts
[0-0] PASSED in Android on Android - file:///src/specs/my-mobile/group-b/spec-mobile.spec.ts

------------------------------------------------------------------
[app.apk Android #0-0]
[app.apk Android #0-0] 3 passing (3m 45s)
`.trim();

/** Retry: first run has failing, second run is a retry with passing */
const WEB_WITH_RETRY = `
[0-4] RUNNING in chrome - file:///src/specs/my-app/group-a/spec-retry.spec.ts
[0-4] RETRYING in chrome - file:///src/specs/my-app/group-a/spec-retry.spec.ts

------------------------------------------------------------------
[chrome 145.0.7632.116 linux #0-4]
[chrome 145.0.7632.116 linux #0-4] 1 passing (5m 23.6s)
[chrome 145.0.7632.116 linux #0-4] 2 failing

------------------------------------------------------------------
[chrome 145.0.7632.116 linux #0-4] Running: chrome on linux
[chrome 145.0.7632.116 linux #0-4]
[chrome 145.0.7632.116 linux #0-4] 3 passing (1m 17.1s)
`.trim();

/**
 * Two different workers running the same spec (simulates two combined shard logs).
 * Worker 0-0 and 0-1 both execute the same spec → durations averaged.
 * Uses distinct worker IDs so spec_map cleanup for 0-0 does not affect 0-1.
 */
const TWO_SHARDS_SAME_SPEC = `
[0-0] RUNNING in chrome - file:///src/specs/my-app/group-b/spec-plans.spec.ts
[0-1] RUNNING in chrome - file:///src/specs/my-app/group-b/spec-plans.spec.ts

------------------------------------------------------------------
[chrome 145.0.7632.116 linux #0-0]
[chrome 145.0.7632.116 linux #0-0] 2 passing (2m 47.6s)
------------------------------------------------------------------
[chrome 145.0.7632.116 linux #0-1]
[chrome 145.0.7632.116 linux #0-1] 2 passing (3m 12.4s)
`.trim();

/** Failing count on separate line — no duration on that line */
const FAILING_ON_SEPARATE_LINE = `
[0-7] RUNNING in chrome - file:///src/specs/my-app/group-c/sub/spec-three.spec.ts
[0-7] PASSED in chrome - file:///src/specs/my-app/group-c/sub/spec-three.spec.ts

------------------------------------------------------------------
[chrome 145.0.7632.116 linux #0-7]
[chrome 145.0.7632.116 linux #0-7] 2 passing (1m 59.1s)
[chrome 145.0.7632.116 linux #0-7] 1 failing
`.trim();

/** Arrow "=>" override in RUNNING line */
const ARROW_OVERRIDE = `
[0-0] RUNNING in chrome - file:///src/specs/my-app/group-d/spec-arrow.spec.ts => group-b/spec-plans
[0-0] PASSED in chrome - file:///src/specs/my-app/group-d/spec-arrow.spec.ts

------------------------------------------------------------------
[chrome 145.0.7632.116 linux #0-0]
[chrome 145.0.7632.116 linux #0-0] 4 passing (1m 5s)
`.trim();

// ── Tests ─────────────────────────────────────────────────────────────────────

describe('WdioLogParser', () => {
  const parser = new WdioLogParser({ folder: 'my-app' });

  it('returns empty array for empty input', () => {
    expect(parser.parse('')).toEqual([]);
    expect(parser.parse('   \n  ')).toEqual([]);
  });

  it('returns empty array for unrelated text', () => {
    expect(parser.parse('no results here\njust some text')).toEqual([]);
  });

  it('parses a single passing web spec with minutes+seconds duration', () => {
    const results = parser.parse(WEB_SINGLE_PASSING);

    expect(results).toHaveLength(1);
    expect(results[0].specKey).toBe('group-a/spec-one');
    expect(results[0].count).toBe(36);
    // 5m 49.3s = 349.3s → rounded to 349
    expect(results[0].duration).toBe(349);
  });

  it('parses a spec with seconds-only duration (no minutes)', () => {
    const results = parser.parse(WEB_SECONDS_ONLY);

    expect(results).toHaveLength(1);
    expect(results[0].specKey).toBe('group-a/spec-two');
    expect(results[0].duration).toBe(8); // 7.9s → 8
    expect(results[0].count).toBe(1);
  });

  it('parses a mobile Android spec correctly', () => {
    const mobileParser = new WdioLogParser({ folder: 'my-mobile' });
    const results = mobileParser.parse(MOBILE_ANDROID);

    expect(results).toHaveLength(1);
    expect(results[0].specKey).toBe('group-b/spec-mobile');
    expect(results[0].count).toBe(3);
    // 3m 45s = 225s
    expect(results[0].duration).toBe(225);
  });

  it('handles retry: records first run duration; retry result is dropped when spec_map is cleared', () => {
    const results = parser.parse(WEB_WITH_RETRY);

    expect(results).toHaveLength(1);
    const r = results[0];
    expect(r.specKey).toBe('group-a/spec-retry');
    // count: 1 passing (from the result line) + 2 failing (from the separate failing line) = 3
    expect(r.count).toBe(3);
    // Only the first run is recorded (5m 23.6s = 323.6s → 324).
    // The retry result block is skipped because spec_map is cleared by the
    // spec-reporter session header line between the two blocks (mirrors AWK behaviour).
    expect(r.duration).toBe(324);
  });

  it('adds failing count from a separate line to the spec count', () => {
    const results = parser.parse(FAILING_ON_SEPARATE_LINE);

    expect(results).toHaveLength(1);
    const r = results[0];
    expect(r.specKey).toBe('group-c/sub/spec-three');
    // 2 passing + 1 failing = 3
    expect(r.count).toBe(3);
    // duration from "1m 59.1s" = 119.1 → 119
    expect(r.duration).toBe(119);
  });

  it('averages duration when the same spec is processed by two different workers', () => {
    const results = parser.parse(TWO_SHARDS_SAME_SPEC);

    expect(results).toHaveLength(1);
    const r = results[0];
    expect(r.specKey).toBe('group-b/spec-plans');
    // Worker 0-0: 2m 47.6s = 167.6s
    // Worker 0-1: 3m 12.4s = 192.4s
    // Average: (167.6 + 192.4) / 2 = 180
    expect(r.duration).toBe(180);
    expect(r.count).toBe(2);
  });

  it('uses specKey from "=>" override in RUNNING line', () => {
    const results = parser.parse(ARROW_OVERRIDE);

    expect(results).toHaveLength(1);
    expect(results[0].specKey).toBe('group-b/spec-plans');
  });

  it('works without a folder option (strips only filename)', () => {
    const noFolderParser = new WdioLogParser();
    const results = noFolderParser.parse(WEB_SINGLE_PASSING);

    expect(results).toHaveLength(1);
    // Without folder, strips back to just "spec-one" (last segment)
    expect(results[0].specKey).toBe('spec-one');
  });

  it('parses multiple specs from a single log', () => {
    const multiLog = `
[0-0] RUNNING in chrome - file:///src/specs/my-app/group-a/spec-one.spec.ts
[0-1] RUNNING in chrome - file:///src/specs/my-app/group-b/spec-plans.spec.ts

------------------------------------------------------------------
[chrome 145.0.7632.116 linux #0-0]
[chrome 145.0.7632.116 linux #0-0] 36 passing (5m 49.3s)
------------------------------------------------------------------
[chrome 145.0.7632.116 linux #0-1]
[chrome 145.0.7632.116 linux #0-1] 2 passing (2m 47.6s)
    `.trim();

    const results = parser.parse(multiLog);
    expect(results).toHaveLength(2);

    const keys = results.map(r => r.specKey).sort();
    expect(keys).toEqual(['group-a/spec-one', 'group-b/spec-plans']);
  });
});

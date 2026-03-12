import type { LogParser, ParsedTestResult } from './types.js';

/**
 * Options for the WDIO log parser.
 */
export interface WdioLogParserOptions {
  /**
   * Folder name used as the spec-key boundary in the log path.
   * e.g. "my-app" → strips everything up to and including "my-app/" from the spec path.
   * When omitted, strips back to just the filename.
   */
  folder?: string;
}

interface SpecEntry {
  duration: number;
  count: number;
  runs: number;
}

/**
 * Parses WDIO combined stdout logs and extracts per-spec execution data.
 *
 * Supported log formats:
 *   Web:    [0-0] RUNNING in chrome|firefox|safari|edge - file:///src/specs/<folder>/group-a/spec-one.spec.ts
 *   Mobile: [0-0] RUNNING in Android|iOS on <device> - file:///src/specs/<folder>/group-b/spec-mobile.spec.ts
 *
 * Result lines (with duration):
 *   [chrome 145.0.7632.116 linux #0-0] 36 passing (5m 49.3s)
 *   [app.apk Android #0-0] 2 passing (3m 45s)
 *
 * Failing line (without duration, follows a passing line):
 *   [chrome 145.0.7632.116 linux #0-4] 2 failing
 */
export class WdioLogParser implements LogParser {
  private readonly folder: string;

  constructor(options: WdioLogParserOptions = {}) {
    this.folder = options.folder ?? '';
  }

  parse(input: string): ParsedTestResult[] {
    if (!input.trim()) return [];

    const lines = input.split('\n');

    // worker ID → spec key
    const specMap = new Map<string, string>();
    // spec key → accumulated data
    const specs = new Map<string, SpecEntry>();

    // Retry-tracking state: last_spec_worker / last_spec_had_failures
    let lastSpecWorker = '';
    const workerHadFailures = new Map<string, boolean>();

    for (const rawLine of lines) {
      const line = rawLine.trimEnd();

      // ── RUNNING line ────────────────────────────────────────────────────────
      // [0-0] RUNNING in chrome - file:///src/specs/<folder>/group-a/spec-one.spec.ts
      // [0-0] RUNNING in Android on Android - file:///src/specs/<folder>/...spec.ts
      if (/\[\d+-\d+\] RUNNING in (chrome|firefox|safari|edge|opera|ie|Android|iOS)/i.test(line)) {
        const workerId = extractLeadingWorkerId(line);
        if (!workerId) continue;

        const specKey = this.extractSpecKey(line);
        if (specKey) {
          specMap.set(workerId, specKey);
        }
        continue;
      }

      // ── Result line WITH duration ────────────────────────────────────────────
      // [chrome ... #0-0] 36 passing (5m 49.3s)
      // [app.apk Android #0-0] 2 passing (3m 45s)
      if (
        /(#\d+-\d+\]|Android #\d+-\d+\]|iOS #\d+-\d+\]).*(passing|failing|skipping|skipped) \(/.test(
          line,
        )
      ) {
        const workerId = extractHashWorkerId(line);
        if (!workerId || !specMap.has(workerId)) continue;

        const specKey = specMap.get(workerId) ?? '';
        if (!specKey) continue;;
        const duration = extractDuration(line);
        const count = extractCounts(line);

        if (duration > 0) {
          const isRetry =
            lastSpecWorker === workerId &&
            (workerHadFailures.get(workerId) ?? false);

          const existing = specs.get(specKey);
          if (existing) {
            if (isRetry) {
              // Retry: average duration only, do not increment run count
              existing.duration = (existing.duration + duration) / 2;
            } else {
              // New independent run: average and increment
              existing.duration = (existing.duration + duration) / 2;
              existing.runs += 1;
            }
            existing.count = Math.max(existing.count, count);
          } else {
            specs.set(specKey, { duration, count, runs: 1 });
          }

          // Reset failure flag after a passing result
          workerHadFailures.set(workerId, false);
        }

        lastSpecWorker = workerId;
        continue;
      }

      // ── Failing/skipping line WITHOUT duration ───────────────────────────────
      // [chrome ... #0-4] 2 failing
      if (
        /(#\d+-\d+\]|Android #\d+-\d+\]|iOS #\d+-\d+\]).*(failing|skipping|skipped)$/.test(
          line,
        )
      ) {
        const workerId = extractHashWorkerId(line);
        if (!workerId) continue;
        if (workerId !== lastSpecWorker) continue;
        if (!specMap.has(workerId)) continue;

        const specKey = specMap.get(workerId) ?? '';
        if (!specKey) continue;;
        const additionalCount = extractCounts(line);

        const existing = specs.get(specKey);
        if (existing) {
          existing.count += additionalCount;
        }

        // Mark this worker as having failures → next execution is a retry
        workerHadFailures.set(workerId, true);
        continue;
      }

      // ── Cleanup: non-result line for last_spec_worker ───────────────────────
      // If we see any other spec-reporter line for the worker that had the last
      // result, clear the mapping so we don't misattribute future counts.
      if (
        /(#\d+-\d+\]|Android #\d+-\d+\]|iOS #\d+-\d+\])/.test(line) &&
        !/(passing|failing|skipping)/.test(line)
      ) {
        const workerId = extractHashWorkerId(line);
        if (workerId && workerId === lastSpecWorker) {
          specMap.delete(workerId);
          lastSpecWorker = '';
        }
      }
    }

    return Array.from(specs.entries()).map(([specKey, entry]) => ({
      specKey,
      duration: Math.round(entry.duration),
      count: entry.count,
    }));
  }

  /**
   * Extract the spec key from a RUNNING line.
   * Strips folder prefix and .spec.ts suffix from a log path to produce a spec key.
   * When "=>" is present in the line, uses text after "=>" instead.
   */
  private extractSpecKey(line: string): string {
    // If "=>" marker present, use everything after it (trimmed)
    const arrowIdx = line.indexOf('=> ');
    if (arrowIdx !== -1) {
      return line.slice(arrowIdx + 3).trim();
    }

    // Extract path from file:/// URL
    const fileMatch = line.match(/file:\/\/\/(.+\.spec\.ts)/);
    if (!fileMatch) return '';

    let path = fileMatch[1]; // e.g. "src/specs/<folder>/group-a/spec-one.spec.ts"

    if (this.folder) {
      // Strip everything up to and including "folder/"
      const marker = `${this.folder  }/`;
      const idx = path.indexOf(marker);
      if (idx !== -1) {
        path = path.slice(idx + marker.length);
      }
    } else {
      // No folder: strip to just the filename
      const lastSlash = path.lastIndexOf('/');
      if (lastSlash !== -1) {
        path = path.slice(lastSlash + 1);
      }
    }

    // Remove .spec.ts suffix (and anything after it)
    return path.replace(/\.spec\.ts.*$/, '');
  }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Extract worker ID from a leading [N-N] bracket (RUNNING lines).
 * e.g. "[0-4] RUNNING ..." → "0-4"
 */
function extractLeadingWorkerId(line: string): string | null {
  const m = line.match(/^\[(\d+-\d+)\]/);
  return m ? m[1] : null;
}

/**
 * Extract worker ID from a #N-N] pattern (result/reporter lines).
 * e.g. "[chrome ... #0-4] 1 passing (5m 23.6s)" → "0-4"
 */
function extractHashWorkerId(line: string): string | null {
  const m = line.match(/#(\d+-\d+)\]/);
  return m ? m[1] : null;
}

/**
 * Sum all N passing/failing/skipping/skipped counts on a line.
 * e.g. "1 passing (5m 23.6s)" → 1
 *      "1 passing (5m) 2 failing" → 3
 */
function extractCounts(line: string): number {
  let count = 0;
  const re = /(\d+) (passing|failing|skipping|skipped)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(line)) !== null) {
    count += parseInt(m[1], 10);
  }
  return count;
}

/**
 * Parse duration from a "(Xm Y.Zs)" or "(Y.Zs)" pattern.
 * Returns total seconds. Returns 0 if no valid duration found.
 * e.g. "(5m 49.3s)" → 349.3   "(51.3s)" → 51.3   "(1m 9s)" → 69
 */
function extractDuration(line: string): number {
  let mins = 0;
  let secs = 0;

  const minMatch = line.match(/\((\d+)m/);
  if (minMatch) {
    mins = parseInt(minMatch[1], 10);
  }

  // Seconds: optional leading space, integer or decimal, followed by "s)"
  const secMatch = line.match(/ ?(\d+(?:\.\d+)?)s\)/);
  if (secMatch) {
    secs = parseFloat(secMatch[1]);
  }

  return mins * 60 + secs;
}

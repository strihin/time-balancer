# Framework Adapters — Phases 2–5

> Start here only after [wdio.md](./wdio.md) is fully complete.
>
> All adapters implement the shared `LogParser` interface defined in `src/parsers/types.ts`.

---

## Phase 2 — Playwright

> **Input:** Playwright JSON report (`--reporter=json`)

### Log format
```json
{
  "suites": [{
    "file": "src/specs/checkout/payment.spec.ts",
    "specs": [{
      "tests": [{
        "results": [{ "duration": 12400, "status": "passed" }]
      }]
    }]
  }]
}
```
Note: Playwright durations are in **milliseconds** — convert to seconds.

### Checklist
- [ ] Implement `src/parsers/playwright.ts`
  - Walk `suites[].specs[].tests[].results[]`
  - `specKey`: strip `specsPath` prefix and `.spec.ts` suffix from `file`
  - Duration: average across retried results within same spec
  - Count: number of `specs` entries under each file
- [ ] Add `--framework playwright` to `generate-weights` CLI
- [ ] Add `framework: 'playwright'` to `ComponentConfig`
- [ ] Unit tests in `tests/parsers/playwright.test.ts`
  - passing spec, skipped spec, retry (multiple results for same spec), nested suites
- [ ] Integration test with a fixture from a real Playwright run

### Done criteria
- [ ] All unit tests pass
- [ ] `generate-weights --framework playwright` produces valid weights JSON

---

## Phase 3 — Cypress

> **Input:** Mochawesome JSON report (most common) or JUnit XML

### Log format (Mochawesome)
```json
{
  "results": [{
    "suites": [{
      "tests": [{
        "title": "should checkout",
        "duration": 8500,
        "pass": true,
        "pending": false
      }]
    }],
    "file": "cypress/e2e/checkout/payment.cy.ts"
  }]
}
```

### Retry handling
Cypress retries appear as **duplicate test entries** with the same title. Keep only the last result per title.

### Checklist
- [ ] Implement `src/parsers/cypress.ts`
  - Walk `results[].suites[].tests[]`
  - `specKey`: strip `specsPath` and `.cy.ts` / `.spec.ts` suffix from `file`
  - Deduplicate retried tests by title, keep final result
  - Count: number of non-pending tests per file
- [ ] Add `--framework cypress` to `generate-weights` CLI
- [ ] Add `framework: 'cypress'` to `ComponentConfig`
- [ ] Unit tests in `tests/parsers/cypress.test.ts`
  - passing, failing, pending, retry deduplication
- [ ] Optional: JUnit XML parser as alternative input

### Done criteria
- [ ] All unit tests pass
- [ ] `generate-weights --framework cypress` produces valid weights JSON

---

## Phase 4 — Puppeteer & Vitest / Jest

### Puppeteer

> Puppeteer has no built-in reporter. A minimal helper reporter must be provided.

**Required reporter output format** (define this first):
```json
[
  {
    "file": "tests/checkout/payment.test.ts",
    "duration": 9200,
    "passed": 3,
    "failed": 0
  }
]
```

- [ ] Define reporter helper in `src/reporters/puppeteer.ts` (exported for users to import)
- [ ] Implement `src/parsers/puppeteer.ts` consuming that format
- [ ] Document required setup: how to plug the reporter into a Puppeteer test runner (Jest + Puppeteer, or custom)
- [ ] Unit tests in `tests/parsers/puppeteer.test.ts`

---

### Vitest

> **Input:** Vitest JSON reporter (`--reporter=json`)

```json
{
  "testResults": [{
    "testFilePath": "/abs/path/src/specs/menu.test.ts",
    "perfStats": { "runtime": 4200 },
    "numPassingTests": 5
  }]
}
```

- [ ] Implement `src/parsers/vitest.ts`
  - `specKey`: strip absolute prefix down to relative path, strip extension
  - `count`: `numPassingTests + numFailingTests` (or default `1` if absent)
  - `duration`: `perfStats.runtime` in ms → seconds
- [ ] `count` is optional in `ParsedTestResult` — default to `1` for file-level frameworks
- [ ] Add `--framework vitest` flag
- [ ] Unit tests in `tests/parsers/vitest.test.ts`

---

### Jest

> Same JSON structure as Vitest with minor field differences.

- [ ] Implement `src/parsers/jest.ts`
  - `perfStats.end - perfStats.start` for duration (Jest uses start/end timestamps)
  - Otherwise same mapping as Vitest
- [ ] Add `--framework jest` flag
- [ ] Unit tests in `tests/parsers/jest.test.ts`

---

## Phase 5 — Plugin System & Ecosystem

> Open extension model so any framework can be supported without changing the core package.

### Plugin API
- [ ] Allow custom `LogParser` registration via config:
  ```json
  {
    "parserPlugin": "./my-custom-parser.ts"
  }
  ```
  The plugin file must export a default class implementing `LogParser`.

### Quality & DX
- [ ] `time-balancer analyze` command — prints distribution quality report:
  - imbalance % across shards
  - estimated idle time per instance
  - suggested instance count changes
- [ ] JSON Schema validation for `time-balancer.config.json`, weights, and rules files (using `ajv`, already a dependency)

### Ecosystem
- [ ] GitHub Actions composite action (`hr-auto/time-balancer-action`) wrapping the CLI
- [ ] Documentation site (VitePress)
- [ ] Semantic versioning + changelog automation (changesets)

---

## Adapter Summary

| Framework | Input format | File | Status |
|-----------|-------------|------|--------|
| WDIO | stdout log | `src/parsers/wdio.ts` | Phase 1 (see wdio.md) |
| Playwright | JSON report | `src/parsers/playwright.ts` | Phase 2 |
| Cypress | Mochawesome JSON | `src/parsers/cypress.ts` | Phase 3 |
| Puppeteer | Custom reporter JSON | `src/parsers/puppeteer.ts` | Phase 4 |
| Vitest | JSON reporter | `src/parsers/vitest.ts` | Phase 4 |
| Jest | JSON reporter | `src/parsers/jest.ts` | Phase 4 |
| Custom | User-defined | plugin path | Phase 5 |

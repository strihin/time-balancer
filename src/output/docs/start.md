# Time Balancer — Roadmap

Utility to distribute tests across parallel CI jobs based on historical execution times (weights).
Shipping as **npm package only** (no bash dependency). Expanding from WDIO-only to all major JS/TS test frameworks.

---

## Documents

| File | Covers |
|------|--------|
| **[wdio.md](./wdio.md)** | Phase 1 — WDIO parser, `generate-weights` CLI, validation against real logs |
| **[adapters.md](./adapters.md)** | Phases 2–5 — Playwright, Cypress, Puppeteer, Vitest/Jest, plugin system |

> Work through `wdio.md` first. Only move to `adapters.md` once all done criteria in Phase 1 are checked off.

---

## Phase Overview

### Phase 1 — Foundation & WDIO → [wdio.md](./wdio.md)

- Drop bash runtime dependency
- Define `LogParser` interface (`src/parsers/types.ts`)
- Migrate AWK log parser → `src/parsers/wdio.ts`
- Add `generate-weights` CLI command
- Validate against real logs in `.input/`
- Publish `2.x` to npm

### Phase 2 — Playwright → [adapters.md](./adapters.md#phase-2--playwright)

- JSON report parser (`--reporter=json`)
- `--framework playwright` CLI flag

### Phase 3 — Cypress → [adapters.md](./adapters.md#phase-3--cypress)

- Mochawesome JSON parser
- Retry deduplication

### Phase 4 — Puppeteer & Vitest / Jest → [adapters.md](./adapters.md#phase-4--puppeteer--vitest--jest)

- Custom reporter helper for Puppeteer
- File-level distribution for unit test frameworks

### Phase 5 — Plugin System & Ecosystem → [adapters.md](./adapters.md#phase-5--plugin-system--ecosystem)

- User-supplied `LogParser` plugins
- `analyze` command, Actions action, docs site

---

## Decision Log

| Decision | Choice | Rationale |
|----------|--------|-----------|
| Shipping format | npm package only | No shell runtime dependency, easier versioning |
| Bash scripts | Remove from runtime | Kept only as migration wrappers, not required |
| Log parsing | TypeScript parsers per framework | Unified codebase, testable, no AWK dependency |
| Extension model | `LogParser` interface + plugin config | Open/closed principle, supports any future framework |
| Framework priority | WDIO → Playwright → Cypress → Puppeteer → Vitest/Jest | By adoption and current team usage |
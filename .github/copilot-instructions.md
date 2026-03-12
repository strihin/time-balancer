# Time Balancer - AI Agent Instructions

## Project Overview

TypeScript npm package for distributing WebdriverIO test specs across parallel CI instances using historical execution time data. Replaces bash scripts with typed, testable code while maintaining 100% compatibility.

**Core Concept**: Uses greedy load-balancing algorithm to distribute test files across N instances based on actual durations from JSON weights files, optimizing parallel execution time.

## Architecture

### Data Flow Pipeline

```
Config JSON → ConfigLoader → Component Definition
Weights JSON → loadWeights → Test execution times
Suites JSON → extractSuitePatterns → Test file patterns
Instance Rules JSON → calculateInstanceCount → Shard count
                                    ↓
              distributeTests (greedy algorithm) → Map<instance, tests[]>
                                    ↓
              generateShardDistribution → ShardDistribution
                                    ↓
              writeShardFiles → .tmp/shard-specs/shard_N_specs.json
```

### Module Responsibilities

- **`config/loader.ts`**: Loads `time-balancer.config.json`, resolves all file paths, validates component existence
- **`loaders/index.ts`**: Reads weights/suites/rules JSON files, filters tests by patterns, handles weight inheritance via `extends`
- **`distributor/index.ts`**: Greedy algorithm implementation, affinity group processing, instance count calculation
- **`output/index.ts`**: GitHub Actions format, shard file generation, console output formatting
- **`index.ts`**: `TimeBalancer` class orchestrates full workflow, `runTimeBalancer()` is main entry point

## Critical Patterns

### Configuration Resolution

Config uses template variables (e.g., `weightsFile: "weights-{env}.json"`) resolved at runtime:
```typescript
config.getWeightsFile('AP', 'dev') // → packages/.../weights-dev.json
```

All paths in config are **relative to repo root**. `ConfigLoader.repoRoot = process.cwd()`.

### Weight Inheritance

Weights files support `extends` field for DRY principle:
```json
{
  "extends": "weights-base.json",
  "tests": { "new-test": { "duration": 45, "count": 3 } }
}
```
Loader recursively merges base weights with overrides.

### Suite Pattern Matching

Suites JSON uses **nested category structure**. `suiteCategories` array defines lookup order:
```json
// Component config
{ "suiteCategories": ["functionalitySuites", "criticalSuites"] }

// Suites JSON
{
  "functionalitySuites": {
    "menu": ["./src/specs/AP/menu/**/*.spec.ts"]
  }
}
```
`extractSuitePatterns()` tries each category until match found.

### Greedy Distribution Algorithm

1. Process affinity groups first (keep related tests together on same shard)
2. Sort remaining tests by duration (largest first)
3. Assign each test to shard with minimum total duration
4. Filter out empty shards and re-index sequentially

**Affinity groups prevent tests from being split** even if it creates imbalance.

### Instance Count Calculation

Rules define thresholds:
```json
{
  "rules": [
    { "maxCount": 20, "instances": 2 },  // ≤20 scenarios → 2 instances
    { "maxCount": 100, "instances": 5 }  // ≤100 scenarios → 5 instances
  ]
}
```
Never exceeds number of test files (`Math.min(rule.instances, totalFiles)`).

## Development Workflows

### Running Tests
```bash
yarn test           # Vitest watch mode
yarn typecheck      # Type checking without emit
```

### CLI Testing
```bash
npx tsx src/cli.ts distribute -s smoke -c MyComponent -e dev --debug
```
Use `tsx` for unbuilt TypeScript execution during development.

### Debugging Distribution

Enable `--debug` flag to see:
- Component path resolution
- Matched test files and scenario counts
- Instance count calculation
- Pattern matching results

Output goes to `stderr` to not interfere with GitHub Actions output on `stdout`.

### Adding New Components

1. Update `time-balancer.config.json` with new component entry
2. Ensure `package` key references existing package definition
3. Create corresponding suites/weights/rules JSON files
4. Test with: `time-balancer validate --config ./time-balancer.config.json`

## Common Issues

### "No tests matched for suite"

Check:
1. `suiteCategories` array matches keys in suites JSON
2. Patterns use correct path format (`./src/specs/...`)
3. Weight file keys match pattern (without `.spec.ts` suffix)

### Empty Shards

Occurs when `instanceCount > test files`. Distributor automatically filters empty shards and re-indexes (shard_1, shard_2, etc.).

### Weight Key Mismatches

Weights use **relative paths from specsPath without .spec.ts**:
```
Weight key: "menu/items/edit"
Full path: "packages/e2e-tests/src/specs/AP/menu/items/edit.spec.ts"
```
`normalizePattern()` handles conversion.

## Testing Strategy

Tests in `tests/distributor.test.ts` focus on:
- Greedy algorithm correctness (largest-first placement)
- Affinity group enforcement
- Instance count rules
- Empty shard filtering

Use `vitest` globals (no import needed for `describe`, `it`, `expect`).

## GitHub Actions Integration

`formatGitHubOutput()` produces `key=value` format for `$GITHUB_OUTPUT`:
```bash
instance_list=[1,2,3]
instance_count=3
triggered_suite=smoke
shards=[["spec1.ts"],["spec2.ts"],["spec3.ts"]]
```

Consume in workflow with `fromJson()`:
```yaml
matrix:
  instance: ${{ fromJson(needs.distribute.outputs.instance_list) }}
```

## File Naming Conventions

- Shard files: `shard_${N}_specs.json` (1-indexed)
- Weight files: `weights-{env}.json` template
- Config: `time-balancer.config.json` (default location in `packages/shared/src/time-balancer/`)

## Type System

All types in `src/types/index.ts`. Key interfaces:
- `TimeBalancerConfig`: Top-level config structure
- `ComponentConfig`: Per-component settings (paths, categories)
- `WeightsFile`: Test duration data with optional inheritance
- `InstanceRules`: Distribution rules + affinity groups
- `TestObject`: Internal representation with `key`, `duration`, `count`
- `ShardDistribution`: Final output format

Use strict TypeScript (`strict: true`). No `any` types unless interfacing with untyped JSON.

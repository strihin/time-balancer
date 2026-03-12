# time-balancer

Universal test distribution system for WebdriverIO (WDIO) multi-package projects.

## Features

- 🎯 **Configuration-Driven**: Define components in JSON, no code changes needed
- ⚡ **Load Balancing**: Greedy algorithm distributes tests based on actual execution times
- 🔄 **Affinity Groups**: Keep related tests together on same instance
- 📊 **Multi-Package**: Works across web, mobile, and API test packages
- 🚀 **CI/CD Ready**: GitHub Actions output format built-in
- 📦 **TypeScript**: Fully typed API for programmatic usage

## Installation

```bash
# In your monorepo root
yarn add time-balancer --dev

# Or using npm
npm install time-balancer --save-dev
```

## Quick Start

### 1. Create Configuration

Create `time-balancer.config.json`:

```json
{
  "version": "2.0.0",
  "components": {
    "MyApp": {
      "name": "My Application",
      "package": "e2e-tests",
      "specsPath": "src/specs/my-app",
      "suitesFile": "config/suites.json",
      "weightsFile": "config/weights-{env}.json",
      "suiteCategories": ["smoke", "regression"],
      "wdioConfig": "packages/e2e-tests/wdio.conf.ts"
    }
  },
  "packages": {
    "e2e-tests": {
      "type": "web",
      "framework": "wdio",
      "runner": "local",
      "basePath": "packages/e2e-tests"
    }
  }
}
```

### 2. Run Distribution

```bash
# CLI usage
npx time-balancer distribute -s smoke -c MyApp -e dev

# Programmatic usage
import { runTimeBalancer } from 'time-balancer';

await runTimeBalancer({
  suite: 'smoke',
  component: 'MyApp',
  env: 'dev'
});
```

### 3. GitHub Actions Integration

```yaml
- name: Distribute Tests
  id: distribute
  run: |
    npx time-balancer distribute -s ${{ inputs.suite }} -c MyApp -e dev >> $GITHUB_OUTPUT

- name: Run Tests
  strategy:
    matrix:
      instance: ${{ fromJson(steps.distribute.outputs.instance_list) }}
  run: |
    # Tests are distributed in .tmp/shard-specs/shard_${{ matrix.instance }}_specs.json
```

## CLI Commands

### distribute

Distribute tests across parallel instances:

```bash
time-balancer distribute [options]

Options:
  -s, --suite <suite>         Test suite name (required)
  -c, --component <component> Component identifier (required)
  -e, --env <env>            Environment: dev, staging, prod (required)
  --config <path>            Path to config file
  --debug                    Enable debug output
```

### validate

Validate configuration file:

```bash
time-balancer validate [options]

Options:
  --config <path>  Path to config file
```

## Programmatic API

### TimeBalancer Class

```typescript
import { TimeBalancer } from 'time-balancer';

const balancer = new TimeBalancer('./time-balancer.config.json', true);
await balancer.initialize();

const distribution = await balancer.distribute({
  suite: 'smoke',
  component: 'MyApp',
  env: 'dev'
});

console.log(distribution.instanceCount); // Number of shards
console.log(distribution.shards);        // Test file paths per shard
```

### Helper Functions

```typescript
import { 
  loadConfig,
  loadWeights,
  distributeTests 
} from 'time-balancer';

// Load configuration
const config = await loadConfig('./time-balancer.config.json');
const components = config.getComponents();

// Load test weights
const weights = await loadWeights('./weights-dev.json');

// Distribute tests
const shards = distributeTests(testObjects, 3, affinityGroups);
```

## Configuration

### Component Configuration

```typescript
interface ComponentConfig {
  name: string;              // Human-readable name
  package: string;           // Package identifier
  specsPath: string;         // Path to test specs
  suitesFile: string;        // Suite definitions JSON
  weightsFile: string;       // Weights file template (use {env})
  instanceRulesFile?: string;// Distribution rules
  suiteCategories: string[]; // Suite lookup categories
  wdioConfig?: string;       // WDIO config path
  defaultEnv?: string;       // Default environment
}
```

### Affinity Groups

Keep related tests on the same instance:

```json
{
  "component": "MyApp",
  "rules": [
    { "maxCount": 20, "instances": 2 },
    { "maxCount": 100, "instances": 5 }
  ],
  "affinityGroups": {
    "auth": ["login", "signup", "logout"],
    "payment": ["checkout", "billing"]
  }
}
```

## Weight Generation

Generate weights from WDIO logs:

```bash
# Parse logs and update weights
yarn workspace time-balancer generate-weights \
  --logs ./wdio-logs \
  --output ./weights-dev.json
```

## Migration from Shell Scripts

The TypeScript version maintains 100% compatibility with the original bash implementation:

| Shell Version | TypeScript Equivalent |
|--------------|----------------------|
| `time-balancer-single.sh` | `time-balancer distribute` |
| `display-shard-info.sh` | Included in distribution output |
| `constants.sh` | `ConfigLoader` class |
| Environment variables | CLI options or config |

## Development

```bash
# Build
yarn build

# Watch mode
yarn dev

# Run tests
yarn test

# Type check
yarn typecheck

# Lint
yarn lint
```

## Architecture

```
src/
├── config/          # Configuration loading & validation
├── loaders/         # Suite, weights, rules loaders
├── distributor/     # Test distribution algorithm
├── output/          # Shard file generation & formatting
├── types/           # TypeScript type definitions
├── index.ts         # Main API
└── cli.ts           # CLI interface
```

## License

MIT

# Migration Guide: Shell Scripts → TypeScript Package

This guide helps you migrate from the bash-based time-balancer to the new TypeScript package.

## Overview

The TypeScript package (`time-balancer`) provides:
- ✅ Type safety and IDE autocomplete
- ✅ Better error messages
- ✅ Easier testing and debugging
- ✅ npm package distribution
- ✅ 100% compatibility with shell version

## Step-by-Step Migration

### 1. Install Package

```bash
# Add to your workspace
yarn add time-balancer --dev

# Or globally
npm install -g time-balancer
```

### 2. Update Configuration

Copy your existing config or create new one:

```bash
# If you have time-balancer.config.json already
cp packages/shared/src/time-balancer/time-balancer.config.json .

# Verify it loads
npx time-balancer validate --config ./time-balancer.config.json
```

### 3. Update GitHub Actions

**Before (Shell):**
```yaml
- name: Distribute Tests
  id: distribute
  run: |
    ./packages/shared/src/time-balancer/core/time-balancer-single.sh \
      ${{ inputs.suite }} \
      ${{ inputs.component }} \
      ${{ inputs.env }} \
      >> $GITHUB_OUTPUT
```

**After (TypeScript):**
```yaml
- name: Build Time Balancer
  run: yarn workspace time-balancer build

- name: Distribute Tests
  id: distribute
  run: |
    npx time-balancer distribute \
      --suite ${{ inputs.suite }} \
      --component ${{ inputs.component }} \
      --env ${{ inputs.env }} \
      >> $GITHUB_OUTPUT
```

### 4. Update Local Scripts

**Before (package.json):**
```json
{
  "scripts": {
    "distribute": "./packages/shared/src/time-balancer/core/time-balancer-single.sh"
  }
}
```

**After (package.json):**
```json
{
  "scripts": {
    "distribute": "time-balancer distribute"
  }
}
```

### 5. Programmatic Usage

If you were sourcing shell functions, replace with TypeScript imports:

**Before (Shell):**
```bash
source ./packages/shared/src/time-balancer/core/config-loader.sh
COMPONENTS=$(get_components)
```

**After (TypeScript):**
```typescript
import { loadConfig } from 'time-balancer/config';

const config = await loadConfig();
const components = config.getComponents();
```

## Feature Parity

| Feature | Shell Version | TypeScript Version | Status |
|---------|--------------|-------------------|--------|
| Test distribution | ✅ | ✅ | Same algorithm |
| Affinity groups | ✅ | ✅ | Same behavior |
| Weight inheritance | ✅ | ✅ | Same logic |
| Instance rules | ✅ | ✅ | Same calculation |
| GitHub Actions output | ✅ | ✅ | Same format |
| Shard files | ✅ | ✅ | Same JSON |
| Configuration | JSON | JSON | Same schema |

## Command Comparison

### Distribution

**Shell:**
```bash
./core/time-balancer-single.sh smoke AP dev
```

**TypeScript:**
```bash
time-balancer distribute -s smoke -c AP -e dev
```

### With Debug

**Shell:**
```bash
DEBUG=1 ./core/time-balancer-single.sh smoke AP dev
```

**TypeScript:**
```bash
time-balancer distribute -s smoke -c AP -e dev --debug
```

### Custom Config

**Shell:**
```bash
TIME_BALANCER_CONFIG=/path/to/config.json ./core/time-balancer-single.sh ...
```

**TypeScript:**
```bash
time-balancer distribute ... --config /path/to/config.json
```

## API Migration

### Config Loading

**Shell:**
```bash
source core/config-loader.sh
validate_component "AP"
SPECS_PATH=$(get_component_specs_path "AP")
```

**TypeScript:**
```typescript
import { loadConfig } from 'time-balancer/config';

const config = await loadConfig();
const isValid = config.validateComponent('AP');
const specsPath = config.getComponentSpecsPath('AP');
```

### Test Distribution

**Shell:**
```bash
# Built into time-balancer-single.sh
# No direct API
```

**TypeScript:**
```typescript
import { distributeTests } from 'time-balancer';

const shards = distributeTests(
  tests,
  instanceCount,
  affinityGroups
);
```

### Shard Output

**Shell:**
```bash
# Generated automatically in .tmp/shard-specs/
```

**TypeScript:**
```typescript
import { 
  generateShardDistribution,
  writeShardFiles 
} from 'time-balancer';

const distribution = generateShardDistribution(shards, suite, componentPath);
await writeShardFiles(distribution, outputDir);
```

## Breaking Changes

### None! 🎉

The TypeScript version maintains 100% compatibility:
- Same configuration format
- Same output format
- Same shard file structure
- Same GitHub Actions integration

You can run both versions side-by-side during migration.

## Testing Migration

Run both versions and compare output:

```bash
# Shell version
./core/time-balancer-single.sh smoke AP dev > shell-output.txt

# TypeScript version
time-balancer distribute -s smoke -c AP -e dev > ts-output.txt

# Compare (should be identical except debug logs)
diff shell-output.txt ts-output.txt
```

## Troubleshooting

### Module not found

```bash
# Make sure to build first
yarn workspace time-balancer build
```

### Config validation errors

```bash
# Validate your config
time-balancer validate --config ./time-balancer.config.json
```

### Different output

Check that:
1. Same configuration file
2. Same weights file
3. Same suite definitions
4. Same instance rules

### Performance

TypeScript version may be slightly slower on first run due to JIT compilation, but subsequent runs are comparable to shell version.

## Rollback Plan

If you need to rollback:

1. Keep shell scripts in `packages/shared/src/time-balancer/`
2. Update workflows to use shell version
3. Report issues to maintainers

Both versions can coexist indefinitely.

## Benefits After Migration

1. **Type Safety**: Catch errors at compile time
2. **Better Errors**: Clear stack traces and error messages
3. **IDE Support**: Autocomplete and inline documentation
4. **Testing**: Unit tests for all logic
5. **Extensibility**: Easy to add custom logic
6. **Portability**: Install via npm/yarn anywhere

## Next Steps

After successful migration:

1. Remove shell scripts (optional)
2. Add TypeScript tests for custom logic
3. Extend with custom distribution strategies
4. Contribute improvements back to package

## Support

- Documentation: `packages/time-balancer/README.md`
- Examples: `packages/time-balancer/examples/`
- Issues: GitHub Issues
- Slack: #time-balancer

## Timeline

Recommended migration timeline:

- **Week 1**: Install package, validate config, test locally
- **Week 2**: Update one workflow, run parallel with shell
- **Week 3**: Migrate all workflows
- **Week 4**: Remove shell scripts (optional)

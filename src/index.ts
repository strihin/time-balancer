import { ConfigLoader } from './config/loader.js';
import {
  calculateInstanceCount,
  distributeTests,
} from './distributor/index.js';
import {
  extractSuitePatterns,
  filterTests,
  loadInstanceRules,
  loadSuiteDefinition,
  loadWeights,
} from './loaders/index.js';
import {
  formatGitHubOutput,
  generateShardDistribution,
  printDistributionSummary,
  writeShardFiles,
} from './output/index.js';
import type {
  DistributionOptions,
  ShardDistribution,
  TestObject,
} from './types/index.js';

// Re-export parser types and implementations for programmatic use
export type { LogParser, ParsedTestResult } from './parsers/index.js';
export { WdioLogParser } from './parsers/index.js';
export type { WdioLogParserOptions } from './parsers/index.js';
export { distributeTests } from './distributor/index.js';
export { extractSuitePatterns, filterTests, loadSuiteDefinition, loadWeights } from './loaders/index.js';

/**
 * Main time-balancer orchestrator
 */
export class TimeBalancer {
  private configLoader: ConfigLoader;

  private debug: boolean;

  constructor(configPath?: string, debug = false) {
    this.configLoader = new ConfigLoader(configPath);
    this.debug = debug;
  }

  /**
   * Initialize configuration
   */
  async initialize(): Promise<void> {
    await this.configLoader.load();
  }

  /**
   * Distribute tests for a given suite
   * @param options
   */
  async distribute(options: DistributionOptions): Promise<ShardDistribution> {
    const { suite, component, env } = options;

    this.log(`Starting distribution for ${component}:${suite} (${env})`);

    // Validate component
    if (!this.configLoader.validateComponent(component)) {
      throw new Error(`Unknown component: ${component}`);
    }

    // Load configuration
    const componentPath = this.configLoader.getComponentSpecsPath(component);
    const suitesFile = this.configLoader.getSuitesFile(component);
    const weightsFile = this.configLoader.getWeightsFile(component, env);
    const instanceRulesFile = this.configLoader.getInstanceRulesFile(component);
    const suiteCategories = this.configLoader.getSuiteCategories(component);

    this.log(`Component path: ${componentPath}`);
    this.log(`Suites file: ${suitesFile}`);
    this.log(`Weights file: ${weightsFile}`);

    // Load data files
    const [suiteDefinition, weights, instanceRules] = await Promise.all([
      loadSuiteDefinition(suitesFile),
      loadWeights(weightsFile),
      loadInstanceRules(instanceRulesFile),
    ]);

    // Extract patterns for suite
    const patterns = extractSuitePatterns(
      suiteDefinition,
      suite,
      suiteCategories,
    );
    this.log(`Suite patterns: ${patterns.join(', ')}`);

    // Filter tests based on patterns
    const matchedTests = filterTests(weights, patterns, componentPath);
    const totalFiles = matchedTests.length;
    const totalScenarios = matchedTests.reduce((sum, t) => sum + t.count, 0);

    this.log(`Matched ${totalFiles} files with ${totalScenarios} scenarios`);

    if (totalFiles === 0) {
      throw new Error(`No tests matched for suite: ${suite}`);
    }

    // Calculate instance count
    const instanceCount = calculateInstanceCount(
      totalScenarios,
      totalFiles,
      instanceRules,
    );

    this.log(`Using ${instanceCount} instances`);

    // Convert to TestObject array
    const testObjects: TestObject[] = matchedTests.map(test => ({
      ...test,
      fullPath: `${componentPath}/${test.key}.spec.ts`,
    }));

    // Distribute tests across shards
    const shards = distributeTests(
      testObjects,
      instanceCount,
      instanceRules?.affinityGroups,
    );

    // Generate output
    const distribution = generateShardDistribution(
      shards,
      suite,
      componentPath,
    );

    return distribution;
  }

  /**
   * Run full distribution workflow
   * @param options
   */
  async run(options: DistributionOptions): Promise<void> {
    await this.initialize();

    const distribution = await this.distribute(options);

    // Write shard files
    const outputDir = this.configLoader.getShardOutputDir();
    await writeShardFiles(distribution, outputDir);

    // Print summary
    const componentPrefix = options.component.toUpperCase();
    printDistributionSummary(distribution, componentPrefix);

    // Print GitHub Actions output
    console.warn(formatGitHubOutput(distribution));
  }

  /**
   * Get configuration loader
   */
  getConfigLoader(): ConfigLoader {
    return this.configLoader;
  }

  /**
   * Debug logging
   * @param message
   */
  private log(message: string): void {
    if (this.debug) {
      console.error(`[DEBUG] ${message}`);
    }
  }
}

/**
 * Create and run time-balancer
 * @param options
 */
export async function runTimeBalancer(
  options: DistributionOptions,
): Promise<void> {
  const balancer = new TimeBalancer(options.configPath, options.debug);
  await balancer.run(options);
}

/**
 * Example: Custom distribution logic
 */

import {
  distributeTests,
  extractSuitePatterns,
  filterTests,
  loadSuiteDefinition,
  loadWeights,
} from 'time-balancer';
import { loadConfig } from 'time-balancer/config';

/**
 *
 */
async function customDistribution() {
  // Load configuration
  const config = await loadConfig('./time-balancer.config.json');

  const component = 'MyApp';
  const suite = 'regression';
  const env = 'staging';

  // Get paths
  const suitesFile = config.getSuitesFile(component);
  const weightsFile = config.getWeightsFile(component, env);
  const componentPath = config.getComponentSpecsPath(component);
  const categories = config.getSuiteCategories(component);

  // Load data
  const [suiteDefinition, weights] = await Promise.all([
    loadSuiteDefinition(suitesFile),
    loadWeights(weightsFile),
  ]);

  // Extract and filter
  const patterns = extractSuitePatterns(suiteDefinition, suite, categories);
  const tests = filterTests(weights, patterns, componentPath);

  console.log(`Found ${tests.length} tests for ${suite}`);

  // Custom distribution with 4 instances
  const shards = distributeTests(tests, 4);

  // Process shards
  for (const [instance, tests] of shards.entries()) {
    const totalDuration = tests.reduce((sum: any, t: { duration: any; }) => sum + t.duration, 0);
    console.log(`Shard ${instance}: ${tests.length} tests, ${totalDuration}s`);
  }
}

customDistribution().catch(console.error);

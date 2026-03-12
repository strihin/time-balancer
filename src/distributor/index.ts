import type { InstanceRules, TestObject } from '../types/index.js';

/**
 * Calculate optimal instance count based on scenario count and rules
 * @param totalScenarios
 * @param totalFiles
 * @param rules
 */
export function calculateInstanceCount(
  totalScenarios: number,
  totalFiles: number,
  rules: InstanceRules | null,
): number {
  if (!rules || !rules.rules || rules.rules.length === 0) {
    return 1;
  }

  // Find first rule that matches scenario count
  for (const rule of rules.rules) {
    if (totalScenarios <= rule.maxCount) {
      // Don't exceed number of files
      return Math.min(rule.instances, totalFiles);
    }
  }

  // Default to last rule's instance count if no match
  const lastRule = rules.rules[rules.rules.length - 1];
  return Math.min(lastRule.instances, totalFiles);
}

/**
 * Distribute tests across shards using greedy algorithm
 * @param tests
 * @param instanceCount
 * @param affinityGroups
 */
export function distributeTests(
  tests: TestObject[],
  instanceCount: number,
  affinityGroups?: Record<string, string[]>,
): Map<number, TestObject[]> {
  // Initialize shards
  const shards = new Map<number, TestObject[]>();
  const shardTimes = new Map<number, number>();
  const assignedTests = new Set<string>();

  for (let i = 1; i <= instanceCount; i++) {
    shards.set(i, []);
    shardTimes.set(i, 0);
  }

  // Process affinity groups first
  if (affinityGroups) {
    for (const [_groupName, patterns] of Object.entries(affinityGroups)) {
      const groupTests: TestObject[] = [];
      let groupTime = 0;

      // Find all tests matching affinity patterns
      for (const pattern of patterns) {
        const matchingTests = tests.filter(
          test => test.key.includes(pattern) && !assignedTests.has(test.key),
        );

        for (const test of matchingTests) {
          groupTests.push(test);
          groupTime += test.duration;
          assignedTests.add(test.key);
        }
      }

      // Assign entire group to lightest shard
      if (groupTests.length > 0) {
        const lightestShard = findLightestShard(shardTimes);
        const shardList = shards.get(lightestShard) ?? [];
        shardList.push(...groupTests);
        shards.set(lightestShard, shardList);
        shardTimes.set(
          lightestShard,
          (shardTimes.get(lightestShard) ?? 0) + groupTime,
        );
      }
    }
  }

  // Sort remaining tests by duration (largest first)
  const remainingTests = tests
    .filter(test => !assignedTests.has(test.key))
    .sort((a, b) => b.duration - a.duration);

  // Distribute using greedy algorithm
  for (const test of remainingTests) {
    const lightestShard = findLightestShard(shardTimes);
    const shardList = shards.get(lightestShard) ?? [];
    shardList.push(test);
    shards.set(lightestShard, shardList);
    shardTimes.set(
      lightestShard,
      (shardTimes.get(lightestShard) ?? 0) + test.duration,
    );
  }

  // Filter out empty shards
  const activeShards = new Map<number, TestObject[]>();
  let newIndex = 1;

  for (let i = 1; i <= instanceCount; i++) {
    const tests = shards.get(i) ?? [];
    if (tests.length > 0) {
      activeShards.set(newIndex, tests);
      newIndex++;
    }
  }

  return activeShards;
}

/**
 * Find shard with minimum total duration
 * @param shardTimes
 */
function findLightestShard(shardTimes: Map<number, number>): number {
  let lightestShard = 1;
  let minTime = shardTimes.get(1) ?? 0;

  for (const [shard, time] of shardTimes.entries()) {
    if (time < minTime) {
      minTime = time;
      lightestShard = shard;
    }
  }

  return lightestShard;
}

/**
 * Calculate total duration for a shard
 * @param tests
 */
export function calculateShardDuration(tests: TestObject[]): number {
  return tests.reduce((sum, test) => sum + test.duration, 0);
}

/**
 * Calculate total scenario count for a shard
 * @param tests
 */
export function calculateShardScenarioCount(tests: TestObject[]): number {
  return tests.reduce((sum, test) => sum + test.count, 0);
}

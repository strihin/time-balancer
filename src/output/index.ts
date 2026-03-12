import { mkdir, writeFile } from 'node:fs/promises';

import { calculateShardDuration } from '../distributor/index.js';
import type {
  ShardDistribution,
  ShardSummary,
  TestObject,
} from '../types/index.js';

/**
 * Generate shard distribution output
 * @param shards
 * @param suite
 * @param componentPath
 */
export function generateShardDistribution(
  shards: Map<number, TestObject[]>,
  suite: string,
  componentPath: string,
): ShardDistribution {
  const instanceList: number[] = [];
  const shardsArray: string[][] = [];
  const summary: ShardSummary[] = [];

  for (const [instance, tests] of shards.entries()) {
    instanceList.push(instance);

    // Convert test keys to full paths
    const specPaths = tests.map(test => `${componentPath}/${test.key}.spec.ts`);
    shardsArray.push(specPaths);

    // Generate summary
    summary.push({
      instance,
      duration: calculateShardDuration(tests),
      specCount: tests.length,
      specs: tests.map(t => t.key),
    });
  }

  return {
    instanceList,
    instanceCount: shards.size,
    triggeredSuite: suite,
    shards: shardsArray,
    summary,
  };
}

/**
 * Write shard files to disk
 * @param distribution
 * @param outputDir
 */
export async function writeShardFiles(
  distribution: ShardDistribution,
  outputDir: string,
): Promise<void> {
  // Create output directory
  await mkdir(outputDir, { recursive: true });

  // Write individual shard files
  for (let i = 0; i < distribution.instanceCount; i++) {
    const shardFile = `${outputDir}/shard_${i + 1}_specs.json`;
    const content = JSON.stringify(distribution.shards[i], null, 2);
    await writeFile(shardFile, content, 'utf-8');
  }
}

/**
 * Format GitHub Actions output
 * @param distribution
 */
export function formatGitHubOutput(distribution: ShardDistribution): string {
  const { instanceList, instanceCount, triggeredSuite, shards } = distribution;

  const output: string[] = [];

  output.push(`instance_list=${JSON.stringify(instanceList)}`);
  output.push(`instance_count=${instanceCount}`);
  output.push(`triggered_suite=${triggeredSuite}`);
  // Use JSON string directly without EOF heredoc to avoid shell parsing issues
  output.push(`shards=${JSON.stringify(shards)}`);

  return output.join('\n');
}

/**
 * Print distribution summary to console
 * @param distribution
 * @param componentPrefix
 */
export function printDistributionSummary(
  distribution: ShardDistribution,
  componentPrefix: string,
): void {
  console.warn('');

  // Print shard details
  for (const shard of distribution.summary) {
    const mins = Math.floor(shard.duration / 60);
    const secs = shard.duration % 60;
    const specList = shard.specs.join(', ');

    console.warn(
      `${componentPrefix}-${shard.instance} | ⏱️  ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} | ` +
        `${shard.specCount} specs: [${specList}]`,
    );
  }

  console.warn('');
  console.warn('✅ Test Distribution Complete:');
  console.warn(`   Suite: ${distribution.triggeredSuite}`);
  console.warn(`   Shards created: ${distribution.instanceCount}`);
  console.warn(
    `   Total specs: ${distribution.summary.reduce((sum, s) => sum + s.specCount, 0)}`,
  );
  console.warn('');
}

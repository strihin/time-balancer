/**
 * Example: Basic usage of time-balancer API
 */

import { TimeBalancer } from 'time-balancer';

async function main() {
  // Create time balancer instance
  const balancer = new TimeBalancer('./time-balancer.config.json', true);

  // Initialize configuration
  await balancer.initialize();

  // Distribute tests
  const distribution = await balancer.distribute({
    suite: 'smoke',
    component: 'MyApp',
    env: 'dev',
  });

  console.log('Distribution Results:');
  console.log('====================');
  console.log(`Suite: ${distribution.triggeredSuite}`);
  console.log(`Instances: ${distribution.instanceCount}`);
  console.log('');

  // Print each shard
  for (const shard of distribution.summary) {
    const mins = Math.floor(shard.duration / 60);
    const secs = shard.duration % 60;
    
    console.log(`Shard ${shard.instance}:`);
    console.log(`  Duration: ${mins}m ${secs}s`);
    console.log(`  Specs: ${shard.specCount}`);
    console.log(`  Tests: ${shard.specs.join(', ')}`);
    console.log('');
  }
}

main().catch(console.error);

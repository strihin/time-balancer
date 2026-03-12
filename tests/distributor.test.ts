import { describe, expect, it } from 'vitest';

import {
  calculateInstanceCount,
  distributeTests,
} from '../src/distributor/index.js';
import type { InstanceRules, TestObject } from '../src/types/index.js';

describe('Test Distribution', () => {
  const mockTests: TestObject[] = [
    { key: 'test1', duration: 100, count: 5 },
    { key: 'test2', duration: 80, count: 3 },
    { key: 'test3', duration: 60, count: 2 },
    { key: 'test4', duration: 40, count: 1 },
  ];

  describe('distributeTests', () => {
    it('should distribute tests evenly across shards', () => {
      const shards = distributeTests(mockTests, 2);

      expect(shards.size).toBe(2);

      // Check all tests are distributed
      const allTests = Array.from(shards.values()).flat();
      expect(allTests).toHaveLength(4);
    });

    it('should use greedy algorithm (largest first)', () => {
      const shards = distributeTests(mockTests, 2);

      const shard1 = shards.get(1)!;

      // First shard should get largest test
      expect(shard1.some(t => t.key === 'test1')).toBe(true);
    });

    it('should respect affinity groups', () => {
      const affinityGroups = {
        group1: ['test1', 'test2'],
      };

      const shards = distributeTests(mockTests, 2, affinityGroups);

      // test1 and test2 should be on same shard
      const shard1 = shards.get(1)!;
      const shard2 = shards.get(2)!;

      const hasTest1Shard1 = shard1.some(t => t.key === 'test1');
      const hasTest2Shard1 = shard1.some(t => t.key === 'test2');
      const hasTest1Shard2 = shard2.some(t => t.key === 'test1');
      const hasTest2Shard2 = shard2.some(t => t.key === 'test2');

      // Both should be on same shard
      expect(
        (hasTest1Shard1 && hasTest2Shard1) || (hasTest1Shard2 && hasTest2Shard2),
      ).toBe(true);
    });

    it('should filter out empty shards', () => {
      const smallTests: TestObject[] = [
        { key: 'test1', duration: 50, count: 2 },
      ];

      const shards = distributeTests(smallTests, 5);

      // Should only have 1 shard for 1 test
      expect(shards.size).toBe(1);
    });
  });

  describe('calculateInstanceCount', () => {
    const mockRules: InstanceRules = {
      component: 'TEST',
      rules: [
        { maxCount: 20, instances: 2 },
        { maxCount: 50, instances: 3 },
        { maxCount: 100, instances: 5 },
      ],
    };

    it('should return correct instance count for scenario ranges', () => {
      expect(calculateInstanceCount(10, 10, mockRules)).toBe(2);
      expect(calculateInstanceCount(30, 10, mockRules)).toBe(3);
      expect(calculateInstanceCount(60, 10, mockRules)).toBe(5);
    });

    it('should not exceed number of files', () => {
      expect(calculateInstanceCount(100, 2, mockRules)).toBe(2);
    });

    it('should default to 1 when no rules provided', () => {
      expect(calculateInstanceCount(50, 10, null)).toBe(1);
    });

    it('should use last rule for counts exceeding max', () => {
      expect(calculateInstanceCount(200, 10, mockRules)).toBe(5);
    });
  });
});

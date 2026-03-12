import { readFile } from 'node:fs/promises';

import type {
  InstanceRules,
  SuiteDefinition,
  TestWeight,
  WeightsFile,
} from '../types/index.js';

/**
 * Load and parse weights JSON file
 * @param weightsPath
 */
export async function loadWeights(
  weightsPath: string,
): Promise<Record<string, TestWeight>> {
  const content = await readFile(weightsPath, 'utf-8');
  const weights: WeightsFile = JSON.parse(content);

  // Handle extends (weight inheritance)
  if (weights.extends) {
    const basePath = weightsPath.replace(/[^/]+$/, weights.extends);
    const baseWeights = await loadWeights(basePath);
    return { ...baseWeights, ...weights.tests };
  }

  return weights.tests;
}

/**
 * Load instance rules configuration
 * @param rulesPath
 */
export async function loadInstanceRules(
  rulesPath: string | null,
): Promise<InstanceRules | null> {
  if (!rulesPath) {
    return null;
  }

  try {
    const content = await readFile(rulesPath, 'utf-8');
    return JSON.parse(content);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      return null;
    }
    throw error;
  }
}

/**
 * Load suite definitions
 * @param suitePath
 */
export async function loadSuiteDefinition(
  suitePath: string,
): Promise<SuiteDefinition> {
  const content = await readFile(suitePath, 'utf-8');
  return JSON.parse(content);
}

/**
 * Extract suite patterns from suite definition
 * @param suiteDefinition
 * @param suite
 * @param categories
 */
export function extractSuitePatterns(
  suiteDefinition: SuiteDefinition,
  suite: string,
  categories: string[],
): string[] {
  // Try each category in order
  for (const category of categories) {
    const categoryData = suiteDefinition[category];

    if (!categoryData) {
      continue;
    }

    // Handle direct array (e.g., component: critical: [...])
    if (Array.isArray(categoryData)) {
      if (category === suite) {
        return categoryData;
      }
      continue;
    }

    // Handle nested object (e.g., component: functionalitySuites: { suite: [...] })
    if (typeof categoryData === 'object') {
      const suiteData = categoryData[suite];
      if (suiteData && Array.isArray(suiteData)) {
        return suiteData;
      }
    }
  }

  // Fallback: pattern matching for single specs
  return [`. /**/*${suite}*.spec.ts`];
}

/**
 * Normalize test pattern to match weight keys
 * @param pattern
 * @param componentSpecsPath
 */
export function normalizePattern(
  pattern: string,
  _componentSpecsPath: string,
): string {
  // Remove exclusion prefix
  const cleanPattern = pattern.replace(/^!/, '');

  // Extract spec path portion
  const specPathRegex = /\.\/src\/specs\/[^/]+\/(.+)/;
  const match = cleanPattern.match(specPathRegex);

  if (!match) {
    return cleanPattern;
  }

  let normalized = match[1];

  // Remove glob patterns
  normalized = normalized.replace(/\/\*\*\/\*\.spec\.ts$/, '');
  normalized = normalized.replace(/\.spec\.ts$/, '');
  normalized = normalized.replace(/\/$/, '');

  return normalized;
}

/**
 * Filter tests based on patterns
 * @param weights
 * @param patterns
 * @param specsPath
 */
export function filterTests(
  weights: Record<string, TestWeight>,
  patterns: string[],
  specsPath: string,
): Array<{ count: number; duration: number; key: string }> {
  const includes: string[] = [];
  const excludes: string[] = [];

  // Separate includes and excludes
  for (const pattern of patterns) {
    if (pattern.startsWith('!')) {
      excludes.push(normalizePattern(pattern, specsPath));
    } else {
      includes.push(normalizePattern(pattern, specsPath));
    }
  }

  // Filter weights
  const results: Array<{ count: number; duration: number; key: string }> = [];

  for (const [key, weight] of Object.entries(weights)) {
    // Check excludes first
    const isExcluded = excludes.some(exc => key.startsWith(exc));
    if (isExcluded) {
      continue;
    }

    // Check includes
    const isIncluded =
      includes.length === 0 ||
      includes.some(inc => {
        // Handle glob patterns
        if (inc.includes('**/*')) {
          return true; // Match all
        }
        return key.startsWith(inc);
      });

    if (isIncluded) {
      results.push({
        key,
        duration: weight.duration,
        count: weight.count,
      });
    }
  }

  return results;
}

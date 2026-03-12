/**
 * Configuration schema for time-balancer
 * Defines the structure for component, package, and distribution settings
 */

export interface TimeBalancerConfig {
  components: Record<string, ComponentConfig>;
  defaults?: DefaultConfig;
  description?: string;
  packages: Record<string, PackageConfig>;
  paths?: PathConfig;
  version: string;
}

export interface ComponentConfig {
  defaultEnv?: string;
  instanceRulesFile?: string;
  name: string;
  package: string;
  specsPath: string;
  suiteCategories: string[];
  suitesFile: string;
  wdioConfig?: string;
  weightsFile: string;
}

export interface PackageConfig {
  basePath: string;
  framework: string;
  runner: string;
  type: 'web' | 'mobile' | 'api';
}

export interface DefaultConfig {
  defaultTimeout?: number;
  maxInstances?: number;
  retryAttempts?: number;
  scenariosPerInstance?: number;
}

export interface PathConfig {
  shardOutput?: string;
  suites?: string;
  weights?: string;
}

/**
 * Test weight information
 */
export interface TestWeight {
  count: number;
  duration: number;
}

export interface WeightsFile {
  extends?: string;
  metadata?: WeightsMetadata;
  tests: Record<string, TestWeight>;
}

export interface WeightsMetadata {
  environment: string;
  lastUpdated: string;
  logFilesProcessed: number;
  notes: string;
  service: string;
  sourceLog: string;
  totalScenariosCount: number;
  totalTests: number;
  updateMethod: string;
  version: string;
}

/**
 * Instance distribution rules
 */
export interface InstanceRules {
  affinityGroups?: Record<string, string[]>;
  component: string;
  rules: InstanceRule[];
}

export interface InstanceRule {
  instances: number;
  maxCount: number;
}

/**
 * Test distribution result
 */
export interface ShardDistribution {
  instanceCount: number;
  instanceList: number[];
  shards: string[][];
  summary: ShardSummary[];
  triggeredSuite: string;
}

export interface ShardSummary {
  duration: number;
  instance: number;
  specCount: number;
  specs: string[];
}

/**
 * Test object for internal processing
 */
export interface TestObject {
  count: number;
  duration: number;
  fullPath?: string;
  key: string;
}

/**
 * Suite definition structure
 */
export type SuiteDefinition = Record<
  string,
  string[] | Record<string, string[]>
>;

/**
 * Distribution options
 */
export interface DistributionOptions {
  component: string;
  configPath?: string;
  debug?: boolean;
  env: string;
  suite: string;
}

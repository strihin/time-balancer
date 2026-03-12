import Ajv from 'ajv';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import type {
  TimeBalancerConfig,
  ComponentConfig,
  PackageConfig,
} from '../types/index.js';

/**
 * Configuration loader for time-balancer
 * Loads and validates component and package configuration from JSON
 */
export class ConfigLoader {
  private config: TimeBalancerConfig | null = null;

  private configPath: string;

  private repoRoot: string;

  constructor(configPath?: string) {
    this.configPath = configPath || this.getDefaultConfigPath();
    this.repoRoot = process.cwd();
  }

  private getDefaultConfigPath(): string {
    // Default to config in shared package
    return resolve(
      process.cwd(),
      'packages/shared/src/time-balancer/time-balancer.config.json',
    );
  }

  /**
   * Load and validate configuration file
   */
  async load(): Promise<TimeBalancerConfig> {
    if (this.config) {
      return this.config;
    }

    try {
      const configContent = await readFile(this.configPath, 'utf-8');
      const config = JSON.parse(configContent) as TimeBalancerConfig;

      // Validate configuration
      await this.validate(config);

      this.config = config;
      return config;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error(`Configuration file not found: ${this.configPath}`);
      }
      throw error;
    }
  }

  /**
   * Validate configuration against schema
   * @param config
   */
  private async validate(config: TimeBalancerConfig): Promise<void> {
    const schemaPath = resolve(
      dirname(this.configPath),
      'time-balancer.config.schema.json',
    );

    try {
      const schemaContent = await readFile(schemaPath, 'utf-8');
      const schema = JSON.parse(schemaContent);

      const ajv = new Ajv({ allErrors: true });
      const validate = ajv.compile(schema);
      const valid = validate(config);

      if (!valid) {
        const errors = validate.errors
          ?.map(err => `${err.instancePath} ${err.message}`)
          .join(', ');
        throw new Error(`Configuration validation failed: ${errors}`);
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        // Schema file not found, skip validation
        console.warn('Schema file not found, skipping validation');
      } else {
        throw error;
      }
    }
  }

  /**
   * Get list of all configured components
   */
  getComponents(): string[] {
    if (!this.config) {
      throw new Error('Configuration not loaded');
    }
    return Object.keys(this.config.components);
  }

  /**
   * Get component configuration
   * @param component
   */
  getComponent(component: string): ComponentConfig {
    if (!this.config) {
      throw new Error('Configuration not loaded');
    }

    const componentConfig = this.config.components[component];
    if (!componentConfig) {
      const available = this.getComponents().join(', ');
      throw new Error(
        `Unknown component: ${component}. Available: ${available}`,
      );
    }

    return componentConfig;
  }

  /**
   * Get package configuration
   * @param packageName
   */
  getPackage(packageName: string): PackageConfig {
    if (!this.config) {
      throw new Error('Configuration not loaded');
    }

    const packageConfig = this.config.packages[packageName];
    if (!packageConfig) {
      throw new Error(`Unknown package: ${packageName}`);
    }

    return packageConfig;
  }

  /**
   * Get component specs path
   * @param component
   */
  getComponentSpecsPath(component: string): string {
    const componentConfig = this.getComponent(component);
    const packageConfig = this.getPackage(componentConfig.package);

    return `${packageConfig.basePath}/${componentConfig.specsPath}`;
  }

  /**
   * Get suites file path
   * @param component
   */
  getSuitesFile(component: string): string {
    const componentConfig = this.getComponent(component);
    return resolve(this.repoRoot, componentConfig.suitesFile);
  }

  /**
   * Get weights file path
   * @param component
   * @param env
   */
  getWeightsFile(component: string, env: string): string {
    const componentConfig = this.getComponent(component);
    const template = componentConfig.weightsFile;
    const path = template.replace('{env}', env);
    return resolve(this.repoRoot, path);
  }

  /**
   * Get instance rules file path
   * @param component
   */
  getInstanceRulesFile(component: string): string | null {
    const componentConfig = this.getComponent(component);
    if (!componentConfig.instanceRulesFile) {
      return null;
    }
    return resolve(this.repoRoot, componentConfig.instanceRulesFile);
  }

  /**
   * Get suite categories for component
   * @param component
   */
  getSuiteCategories(component: string): string[] {
    const componentConfig = this.getComponent(component);
    return componentConfig.suiteCategories;
  }

  /**
   * Get WDIO config path
   * @param component
   */
  getWdioConfig(component: string): string | null {
    const componentConfig = this.getComponent(component);
    if (!componentConfig.wdioConfig) {
      return null;
    }
    return resolve(this.repoRoot, componentConfig.wdioConfig);
  }

  /**
   * Get default configuration values
   */
  getDefaults() {
    if (!this.config) {
      throw new Error('Configuration not loaded');
    }
    return this.config.defaults || {};
  }

  /**
   * Get path configuration
   */
  getPaths() {
    if (!this.config) {
      throw new Error('Configuration not loaded');
    }
    return this.config.paths || {};
  }

  /**
   * Get shard output directory
   */
  getShardOutputDir(): string {
    const paths = this.getPaths();
    const shardPath = paths.shardOutput || '.tmp/shard-specs';
    return resolve(this.repoRoot, shardPath);
  }

  /**
   * Validate component exists
   * @param component
   */
  validateComponent(component: string): boolean {
    if (!this.config) {
      throw new Error('Configuration not loaded');
    }
    return component in this.config.components;
  }

  /**
   * Print configuration summary
   */
  printSummary(): void {
    if (!this.config) {
      throw new Error('Configuration not loaded');
    }

    console.warn('Time Balancer Configuration Summary');
    console.warn('====================================');
    console.warn(`Config file: ${this.configPath}`);
    console.warn(`Version: ${this.config.version}`);
    console.warn('');
    console.warn('Components:');

    for (const [id, component] of Object.entries(this.config.components)) {
      const pkg = this.config.packages[component.package];
      console.warn(
        `  ${id} (${component.name}) - Package: ${component.package} (${pkg.type})`,
      );
    }
    console.warn('');
  }
}

/**
 * Create and load configuration
 * @param configPath
 */
export async function loadConfig(configPath?: string): Promise<ConfigLoader> {
  const loader = new ConfigLoader(configPath);
  await loader.load();
  return loader;
}

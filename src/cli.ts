#!/usr/bin/env node

import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';

import chalk from 'chalk';
import { Command } from 'commander';
import ora from 'ora';

import { runTimeBalancer } from './index.js';
import { WdioLogParser, type ParsedTestResult } from './parsers/index.js';
import type { DistributionOptions } from './types/index.js';

const program = new Command();

program
  .name('time-balancer')
  .description(
    'Universal test distribution system for WDIO multi-package projects',
  )
  .version('2.0.0');

program
  .command('distribute')
  .description('Distribute tests across parallel instances')
  .requiredOption('-s, --suite <suite>', 'Test suite name')
  .requiredOption('-c, --component <component>', 'Component identifier')
  .requiredOption('-e, --env <env>', 'Environment (dev, staging, prod)')
  .option('--config <path>', 'Path to configuration file')
  .option('--debug', 'Enable debug output')
  .action(async options => {
    const spinner = ora('Loading configuration...').start();

    try {
      const distributionOptions: DistributionOptions = {
        suite: options.suite,
        component: options.component,
        env: options.env,
        configPath: options.config,
        debug: options.debug,
      };

      spinner.text = 'Distributing tests...';

      await runTimeBalancer(distributionOptions);

      spinner.succeed(chalk.green('Distribution complete!'));
    } catch (error) {
      spinner.fail(chalk.red('Distribution failed'));
      console.error(chalk.red('Error:'), (error as Error).message);

      if (options.debug && error instanceof Error && error.stack) {
        console.error(chalk.gray(error.stack));
      }

      process.exit(1);
    }
  });

program
  .command('validate')
  .description('Validate configuration file')
  .option('--config <path>', 'Path to configuration file')
  .action(async options => {
    const spinner = ora('Validating configuration...').start();

    try {
      const { ConfigLoader } = await import('./config/loader.js');
      const loader = new ConfigLoader(options.config);
      await loader.load();

      spinner.succeed(chalk.green('Configuration is valid!'));

      console.warn('');
      loader.printSummary();
    } catch (error) {
      spinner.fail(chalk.red('Configuration validation failed'));
      console.error(chalk.red('Error:'), (error as Error).message);
      process.exit(1);
    }
  });

program
  .command('generate-weights')
  .description('Generate weights JSON from test execution logs')
  .argument('[input]', 'Path to a log file or directory of log files (positional shorthand for --input)')
  .option('-i, --input <path>', 'Path to a log file or directory of log files')
  .option('-c, --component <component>', 'Component identifier — auto-detected from path if omitted')
  .option('-e, --env <env>', 'Environment name — auto-detected from path if omitted')
  .option('-f, --folder <folder>', 'Folder name used as the spec-key boundary in log paths (strips everything up to and including this folder name)')
  .option('-o, --output <path>', 'Output weights JSON file path (default: .output/weights-<date>.json)')
  .option(
    '--framework <framework>',
    'Test framework whose logs are being parsed (default: wdio)',
    'wdio',
  )
  .option('--debug', 'Print parsed results to stderr before writing')
  .action(async (inputArg: string | undefined, options) => {
    const spinner = ora('Reading log files...').start();

    try {
      if (options.framework !== 'wdio') {
        throw new Error(
          `Framework "${options.framework}" is not yet supported. Only "wdio" is available in Phase 1.`,
        );
      }

      // Accept input from positional arg OR --input flag
      const rawInput = inputArg ?? options.input;
      if (!rawInput) {
        throw new Error(
          'Input path is required. Provide it as the first argument or via --input <path>.',
        );
      }

      const inputPath = resolve(rawInput);

      // Auto-detect component/env from path segments if not explicitly provided
      const detected = detectFromPath(inputPath);

      if (detected.component || detected.env) {
        const parts = [
          detected.component && `component=${chalk.cyan(detected.component)}`,
          detected.env && `env=${chalk.cyan(detected.env)}`,
        ].filter(Boolean).join(', ');
        spinner.text = `Auto-detected: ${parts}`;
      }

      // Collect log content from file or directory
      const logContents = await collectLogContents(inputPath, spinner);

      spinner.text = 'Parsing logs...';

      const folder: string = options.folder ?? '';
      const parser = new WdioLogParser({ folder });

      // Parse each log and merge results
      const merged = new Map<string, { duration: number; count: number; runs: number }>();

      for (const content of logContents) {
        const results = parser.parse(content);
        mergeResults(merged, results);
      }

      if (merged.size === 0) {
        throw new Error('No test executions found in the provided log(s).');
      }

      spinner.text = `Building weights file (${merged.size} specs)...`;

      if (options.debug) {
        console.error(chalk.gray('\n[DEBUG] Parsed specs:'));
        for (const [key, val] of merged.entries()) {
          console.error(chalk.gray(`  ${key}: duration=${val.duration}s, count=${val.count}`));
        }
      }

      // Build weights JSON
      const now = new Date();
      const tests: Record<string, { duration: number; count: number }> = {};
      for (const [key, val] of merged.entries()) {
        tests[key] = { duration: Math.round(val.duration), count: val.count };
      }

      const weightsJson = JSON.stringify(
        {
          metadata: {
            // Only include component/env when explicitly passed as flags
            ...(options.component && { component: options.component }),
            ...(options.env && { environment: options.env }),
            framework: options.framework,
            lastUpdated: now.toISOString(),
            totalTests: merged.size,
            updateMethod: 'generate-weights-cli',
          },
          tests,
        },
        null,
        2,
      );

      // Determine output path — default to .output/DD-MM-YYYY/weights[-env].json
      const dd = String(now.getDate()).padStart(2, '0');
      const mm = String(now.getMonth() + 1).padStart(2, '0');
      const dateStr = `${dd}-${mm}-${now.getFullYear()}`;
      const outputPath = options.output
        ? resolve(options.output)
        : resolve('.output', `weights-${dateStr}.json`);

      await mkdir(resolve(outputPath, '..'), { recursive: true });
      await writeFile(outputPath, weightsJson, 'utf-8');

      spinner.succeed(
        chalk.green(`Weights written to ${outputPath}`) +
          chalk.gray(` (${merged.size} specs)`),
      );
    } catch (error) {
      spinner.fail(chalk.red('Weight generation failed'));
      console.error(chalk.red('Error:'), (error as Error).message);
      if (options.debug && error instanceof Error && error.stack) {
        console.error(chalk.gray(error.stack));
      }
      process.exit(1);
    }
  });

program.parse();

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Collect raw log file contents from a file path or a directory.
 * Directory mode: recursively finds test_results.log in test-logs-*-N subfolders.
 */
async function collectLogContents(
  inputPath: string,
  spinner: ReturnType<typeof ora>,
): Promise<string[]> {
  const info = await stat(inputPath);

  if (info.isFile()) {
    spinner.text = `Reading ${inputPath}...`;
    return [await readFile(inputPath, 'utf-8')];
  }

  if (info.isDirectory()) {
    // 1. Check for .log files directly in the folder
    const entries = await readdir(inputPath, { withFileTypes: true });
    const directLogs = entries.filter(
      e => e.isFile() && e.name.endsWith('.log'),
    );

    if (directLogs.length > 0) {
      spinner.text = `Found ${directLogs.length} log file(s) in ${inputPath}`;
      return Promise.all(
        directLogs.map(e => readFile(join(inputPath, e.name), 'utf-8')),
      );
    }

    // 2. Look for test_results.log in test-logs-*-N / test-results-*-N subdirs
    const patterns = ['test-logs-', 'test-results-', 'test-'];
    const subdirs = entries
      .filter(e => e.isDirectory() && patterns.some(p => e.name.startsWith(p)))
      .map(e => join(inputPath, e.name, 'test_results.log'));

    const found: string[] = [];
    for (const logPath of subdirs) {
      try {
        await stat(logPath);
        found.push(logPath);
      } catch {
        // file doesn't exist, skip
      }
    }

    if (found.length === 0) {
      throw new Error(
        `No log files found in "${inputPath}". ` +
          'Expected either *.log files directly or test_results.log inside test-logs-*-N subdirectories.',
      );
    }

    spinner.text = `Found ${found.length} shard log(s) in ${inputPath}`;
    return Promise.all(found.map(p => readFile(p, 'utf-8')));
  }

  throw new Error(`Input path "${inputPath}" is neither a file nor a directory.`);
}

/**
 * Merge parsed results from multiple shard logs into a single map.
 * Duration is averaged across shards; count takes the maximum.
 */
function mergeResults(
  merged: Map<string, { duration: number; count: number; runs: number }>,
  results: ParsedTestResult[],
): void {
  for (const result of results) {
    const existing = merged.get(result.specKey);
    if (existing) {
      existing.duration = (existing.duration + result.duration) / 2;
      existing.count = Math.max(existing.count, result.count);
      existing.runs += 1;
    } else {
      merged.set(result.specKey, {
        duration: result.duration,
        count: result.count,
        runs: 1,
      });
    }
  }
}

/**
 * Try to detect component and env from path segments.
 * Matches patterns like: <component>-<env>[-extra], e.g. myapp-staging-100, service-dev
 * The first dash-separated token is the component, second is the env.
 */
function detectFromPath(inputPath: string): { component?: string; env?: string } {
  const segments = inputPath.replace(/\/$/, '').split('/').reverse();
  for (const segment of segments) {
    const match = segment.match(/^([A-Za-z][A-Za-z0-9]*)-([a-zA-Z]+)/);
    if (match) {
      return { component: match[1], env: match[2].toLowerCase() };
    }
  }
  return {};
}

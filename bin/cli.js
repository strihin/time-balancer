#!/usr/bin/env node

// Use tsx to execute TypeScript directly
import { spawn } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const cliPath = join(__dirname, '..', 'src', 'cli.ts');

const proc = spawn(
  'node',
  ['--import', 'tsx/esm', cliPath, ...process.argv.slice(2)],
  {
    stdio: 'inherit',
  },
);

proc.on('exit', code => process.exit(code ?? 0));

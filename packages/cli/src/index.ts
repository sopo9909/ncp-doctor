#!/usr/bin/env node
import { loadEnvFiles, safeErrorMessage } from '@ncp-doctor/core';
import { run } from './run.js';

loadEnvFiles();

const color = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
const progress = Boolean(process.stderr.isTTY) && !process.env.NO_COLOR;

run(process.argv.slice(2), {
  env: process.env,
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  color,
  progress,
}).then(
  (code) => process.exit(code),
  (error) => {
    process.stderr.write(`ncp-doctor: ${safeErrorMessage(error)}\n`);
    process.exit(2);
  },
);

#!/usr/bin/env node
import { run } from './run.js';

const color = Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;

run(process.argv.slice(2), {
  env: process.env,
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  color,
}).then((code) => {
  process.exitCode = code;
});

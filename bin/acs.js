#!/usr/bin/env node
const { runCli } = require("../src/cli");

const result = runCli(process.argv.slice(2));

if (result.stdout) {
  process.stdout.write(result.stdout);
}
if (result.stderr) {
  process.stderr.write(result.stderr);
}

process.exitCode = result.code;

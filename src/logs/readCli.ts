#!/usr/bin/env node
// The qc-read-log command (src/logs/read.ts).
import { main } from './read.ts';

main().catch((error: unknown) => {
  console.error(String(error));
  process.exit(1);
});

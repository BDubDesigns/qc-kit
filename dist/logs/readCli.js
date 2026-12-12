#!/usr/bin/env node
// The qc-read-log command (src/logs/read.ts).
import { main } from "./read.js";
main().catch((error) => {
    console.error(String(error));
    process.exit(1);
});

#!/usr/bin/env node
// From source under Bun, register the VibeLang loader before the CLI's module
// graph, which reaches alchemy's .vibe modules (alchemy/bin/alchemy.js does the
// same). The published build runs on Node from compiled JavaScript.
if (typeof globalThis.Bun !== "undefined") await import("vibelang/bun");
await import("./main.ts");

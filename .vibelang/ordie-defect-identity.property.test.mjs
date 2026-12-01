import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

// A throw inside an Effect.gen body dies with the thrown value itself. The
// migration replaced such throws with Effect.orDie(Effect.try({ try, catch:
// (e) => e })), which keeps that value. The thunk overload Effect.try(() => …)
// wraps it in an UnknownError, so a caller inspecting the defect sees another
// value; no migrated module may use it under orDie.
const root = fileURLToPath(new URL("../", import.meta.url));
const requireFromCore = createRequire(join(root, "packages/alchemy/package.json"));
const requireFromEffect = createRequire(requireFromCore.resolve("effect/package.json"));
const fc = requireFromEffect("fast-check");

const skipped = new Set(["node_modules", ".git", ".jj", "submodules", "dist", "lib", ".vibelang-toolchain"]);
function* vibeSources(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skipped.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) yield* vibeSources(path);
    else if (/\.vibex?$/.test(entry.name)) yield path;
  }
}

void test("no migrated module dies through the thunk overload of Effect.try", () => {
  const offenders = [];
  for (const top of ["packages", "examples", "stacks", "scripts", "benchmark"]) {
    for (const path of vibeSources(join(root, top))) {
      const text = readFileSync(path, "utf8");
      for (const match of text.matchAll(/Effect\.orDie\(\s*Effect\.try\(\s*(?!\{)/g)) {
        offenders.push(path.slice(root.length) + ":" + text.slice(0, match.index).split("\n").length);
      }
    }
  }
  assert.deepEqual(offenders, []);
});

void test("Effect.orDie(Effect.try({ try, catch: (e) => e })) dies with the thrown value itself", async () => {
  const Effect = await import(requireFromCore.resolve("effect/Effect"));
  const Exit = await import(requireFromCore.resolve("effect/Exit"));
  const Cause = await import(requireFromCore.resolve("effect/Cause"));
  const thrown = fc.oneof(
    fc.string().map((message) => new Error(message)),
    fc.anything().filter((value) => value !== undefined),
  );
  const defect = (effect) => {
    const exit = Effect.runSyncExit(effect);
    assert.ok(Exit.isFailure(exit));
    return Cause.squash(exit.cause);
  };
  fc.assert(
    fc.property(thrown, (value) => {
      const boom = () => {
        throw value;
      };
      assert.ok(Object.is(defect(Effect.orDie(Effect.try({ try: boom, catch: (e) => e }))), value));
      // The overload the guard above forbids loses the value's identity.
      assert.ok(!Object.is(defect(Effect.orDie(Effect.try(boom))), value));
    }),
    { seed: 20261201, numRuns: 200 },
  );
});

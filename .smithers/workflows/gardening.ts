import { Flow } from "@smthrs/flow"
import { Node } from "@smthrs/plan"
import { CiJob } from "@smthrs/sandbox"
import { Schema } from "effect"

const promptCheck = CiJob.make("gardening-prompt", {
  steps: [
    {
      name: "verify-prompt",
      run: "test -s .smithers/prompts/gardening.md && head -n 5 .smithers/prompts/gardening.md",
    },
  ],
})

const factoryAndHomeParity = CiJob.make("factory-and-home-parity", {
  steps: [
    {
      name: "validate-factory-and-home-json",
      run: [
        "PYTHONDONTWRITEBYTECODE=1 python3 -B -c '",
        "import json, os;",
        "f = json.load(open(\".smithers/factory.json\", encoding=\"utf-8\"));",
        "h = json.load(open(\".smithers/home.json\", encoding=\"utf-8\"));",
        "assert f.get(\"apiVersion\") == 1, \"apiVersion must be 1\";",
        "assert isinstance(f.get(\"on\"), list), \"on must be a list\";",
        "assert isinstance(f.get(\"github\"), dict), \"github policy required\";",
        "assert isinstance(f.get(\"flows\"), list) and len(f[\"flows\"]) > 0;",
        "for fl in f[\"flows\"]:",
        "  assert os.path.exists(fl[\"path\"]), f\"Missing flow path: {fl[\\\"path\\\"]}\";",
        "assert isinstance(h, dict) and h;",
        "print(f\"alchemy factory.json ({len(f[\\\"flows\\\"])} flows) and home.json OK\")'",
      ].join("\n"),
    },
    {
      name: "check-upstream-referenced-scripts",
      run: [
        "PYTHONDONTWRITEBYTECODE=1 python3 -B -c '",
        "import json, os;",
        "pkg = json.load(open(\"package.json\", encoding=\"utf-8\"));",
        "scripts = pkg.get(\"scripts\", {});",
        "for s in (\"exports:check\",):",
        "  assert s in scripts, f\"Missing expected script {s} in package.json\";",
        "assert os.path.isdir(\"packages/alchemy/test\"), \"Missing packages/alchemy/test\";",
        "print(\"Upstream referenced scripts and test dirs present\")'",
      ].join("\n"),
    },
  ],
})

export default Flow.make("gardening", {
  description: "Daily smithersai/alchemy Tier-2 fork gardening: validates .smithers/factory.json, home.json, flow paths, and upstream script alignment.",
  capabilities: ["sandbox:job"],
  modelInvocable: true,
  payload: {
    run: Schema.String,
    repo: Schema.String,
    sha: Schema.String,
    ref: Schema.String,
    event: Schema.String,
  },
  success: Schema.Struct({
    promptCheck: CiJob.Result,
    factoryAndHomeParity: CiJob.Result,
  }),
  body: (run) =>
    Node.all({
      promptCheck: promptCheck.call(run),
      factoryAndHomeParity: factoryAndHomeParity.call(run),
    }),
})

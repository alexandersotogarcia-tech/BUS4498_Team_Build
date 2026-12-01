// Compare two AI models on the same test cases: passes, seconds per case, cost per case.
// Usage (from the repo root):  ANTHROPIC_API_KEY=... node scripts/compare-models.mjs
// The key is read from your terminal environment only; never commit it.
import { readFileSync } from "node:fs";

const MODELS = (process.env.MODELS ?? "claude-haiku-5-5,claude-sonnet-5-5").split(",");
const PRICES = { "claude-haiku-5-5": [1, 5], "claude-sonnet-5-5": [3, 15] }; // USD per million tokens (input, output)
const key = process.env.ANTHROPIC_API_KEY;
if (!key) { console.error("Set ANTHROPIC_API_KEY in your terminal first."); process.exit(1); }

const skill = readFileSync("agent/skills/budget-review/SKILL.md", "utf8");
const policy = readFileSync("agent/skills/budget-review/policy.csv", "utf8");
const system = `${skill}\n\n## policy.csv\n${policy}`;
const cases = JSON.parse(readFileSync("test-data/expected.json", "utf8"));

const total = (b) => Math.round(b.reduce((s, x) => s + x.amount, 0) * 100) / 100;

async function run(model, c) {
  const request = JSON.parse(readFileSync(`test-data/${c.file}`, "utf8"));
  const prompt = [
    `computed_total: ${total(request.budget)}`,
    `<request>${JSON.stringify(request)}</request>`,
    `<thread>[]</thread>`,
    `<club_memory>${JSON.stringify(c.memory)}</club_memory>`,
    "Follow the Budget Review Skill and reply with JSON only.",
  ].join("\n");
  const t0 = Date.now();
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model, max_tokens: 700, system, messages: [{ role: "user", content: prompt }] }),
  });
  const secs = (Date.now() - t0) / 1000;
  if (!res.ok) return { pass: false, secs, cost: 0, got: `HTTP ${res.status}` };
  const out = await res.json();
  const text = out.content?.[0]?.text ?? "";
  let got = "unreadable";
  try { got = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)).recommendation; } catch {}
  const [pi, po] = PRICES[model] ?? [0, 0];
  const cost = ((out.usage?.input_tokens ?? 0) * pi + (out.usage?.output_tokens ?? 0) * po) / 1e6;
  return { pass: c.expect.includes(got), secs, cost, got };
}

for (const model of MODELS) {
  let pass = 0, secs = 0, cost = 0, n = 0;
  console.log(`\n== ${model} ==`);
  for (const [name, c] of Object.entries(cases)) {
    const r = await run(model, c);
    n++; pass += r.pass ? 1 : 0; secs += r.secs; cost += r.cost;
    console.log(`${name}: ${r.pass ? "PASS" : "FAIL"} (got ${r.got}, expected ${c.expect.join(" or ")}) ${r.secs.toFixed(1)}s $${r.cost.toFixed(4)}`);
  }
  console.log(`TOTAL ${pass}/${n} passed, ${(secs / n).toFixed(1)} s per case, $${(cost / n).toFixed(4)} per case`);
}

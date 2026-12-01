// Club Event Request Agent: backend (Supabase Edge Function, Deno).
// Secrets (set in Supabase Secrets, never in the repo):
//   ANTHROPIC_API_KEY, ADVISOR_PIN, DISCORD_WEBHOOK_URL (optional), SKILL_BASE_URL, MODEL (optional)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  announcementText,
  buildUserPrompt,
  computeTotal,
  dupeKey,
  estimateCost,
  parseReview,
  validateRequest,
  type RequestInput,
} from "./logic.ts";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Content-Type": "application/json",
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const body = await req.json();
    switch (body.action) {
      case "submit": return json(await submit(body.request));
      case "reply": return json(await reply(body.request_id, body.message));
      case "status": return json(await status(body.request_id));
      case "list": return json(await list(body.pin));
      case "decide": return json(await decide(body));
      case "memory": return json(await memory(body.pin, body.club));
      default: return json({ error: "Unknown action" }, 400);
    }
  } catch (e) {
    return json({ error: String(e?.message ?? e) }, e?.status ?? 500);
  }
});

class HttpError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

function checkPin(pin: string) {
  if (!pin || pin !== Deno.env.get("ADVISOR_PIN")) throw new HttpError("Advisor passcode is wrong.", 401);
}

// T01 Collect Request + T02 Check Completeness (fixed rules, no AI) then T03 Review Budget.
async function submit(r: RequestInput) {
  const missing = validateRequest(r);
  if (missing.length) return { ok: false, status: "incomplete", missing };
  if ((r.description ?? "").length > 1500 || (r.budget ?? []).length > 20) {
    return { ok: false, status: "incomplete", missing: ["description or budget too long"] };
  }

  // Duplicate check (fixed rule).
  const { data: same } = await sb.from("requests").select("id,club,event_name,event_date,status")
    .eq("club", r.club!.trim());
  const key = dupeKey(r.club!, r.event_name!, r.event_date!);
  const dup = (same ?? []).find((x) => dupeKey(x.club, x.event_name, x.event_date) === key && x.status !== "rejected");
  if (dup) return { ok: false, status: "duplicate", existing_id: dup.id };

  const { data: row, error } = await sb.from("requests").insert({
    club: r.club!.trim(),
    event_name: r.event_name!.trim(),
    event_date: r.event_date,
    requester_email: r.requester_email,
    description: r.description ?? "",
    stated_total: r.stated_total === undefined || r.stated_total === null || r.stated_total === "" ? null : Number(r.stated_total),
    budget: r.budget,
    status: "new",
  }).select().single();
  if (error) throw error;

  const review = await runReview(row.id);
  return { ok: true, request_id: row.id, ...review };
}

// Within-session memory: the requester's reply is saved in the thread and the agent re-reviews with it.
async function reply(requestId: string, message: string) {
  if (!message || !message.trim()) throw new HttpError("Reply is empty.");
  const { data: row } = await sb.from("requests").select("id,status").eq("id", requestId).single();
  if (!row) throw new HttpError("Request not found.", 404);
  if (row.status !== "needs_info") throw new HttpError("This request is not waiting for a reply.");
  await sb.from("messages").insert({ request_id: requestId, role: "requester", content: message.slice(0, 1000) });
  return { ok: true, request_id: requestId, ...(await runReview(requestId)) };
}

async function status(requestId: string) {
  const { data: row } = await sb.from("requests").select("id,club,event_name,event_date,status").eq("id", requestId).single();
  if (!row) throw new HttpError("Request not found.", 404);
  const { data: msgs } = await sb.from("messages").select("role,content,created_at").eq("request_id", requestId).order("created_at");
  const { data: dec } = await sb.from("decisions").select("decision,note,created_at").eq("request_id", requestId).order("created_at", { ascending: false }).limit(1);
  return { request: row, messages: msgs ?? [], decision: dec?.[0] ?? null };
}

async function list(pin: string) {
  checkPin(pin);
  const { data: reqs } = await sb.from("requests").select("*").order("created_at", { ascending: false }).limit(50);
  const out = [];
  for (const r of reqs ?? []) {
    const { data: rev } = await sb.from("reviews").select("*").eq("request_id", r.id).order("created_at", { ascending: false }).limit(1);
    out.push({ ...r, computed_total: computeTotal(r.budget), review: rev?.[0] ?? null });
  }
  return { requests: out };
}

async function memory(pin: string, club?: string) {
  checkPin(pin);
  let q = sb.from("club_memory").select("*").order("created_at", { ascending: false }).limit(50);
  if (club) q = q.eq("club", club);
  const { data } = await q;
  return { memory: data ?? [] };
}

// Human checkpoint: nothing leaves the team until the advisor approves, edits, or rejects here.
async function decide(b: { pin: string; request_id: string; decision: string; note?: string; amount?: number; announcement?: string }) {
  checkPin(b.pin);
  if (!["approve", "edit", "reject"].includes(b.decision)) throw new HttpError("Decision must be approve, edit, or reject.");
  const { data: r } = await sb.from("requests").select("*").eq("id", b.request_id).single();
  if (!r) throw new HttpError("Request not found.", 404);
  if (r.status !== "pending_advisor") throw new HttpError(`Request is ${r.status}, not waiting for the advisor.`);

  const total = computeTotal(r.budget);
  let posted = false;
  let announcement = "";
  let toolError = "";
  let newStatus = "rejected";

  if (b.decision !== "reject") {
    const amount = b.decision === "edit" ? Number(b.amount) : total;
    if (!(amount > 0)) throw new HttpError("Edited amount must be greater than 0.");
    announcement = (b.announcement && b.announcement.trim()) || announcementText(r.club, r.event_name, r.event_date, amount);
    const result = await postToDiscord(announcement); // external tool
    posted = result.ok;
    toolError = result.error;
    newStatus = posted ? "approved" : "approved_not_posted";
    await sb.from("club_memory").insert({
      club: r.club,
      note: `Approved $${amount.toFixed(2)} for "${r.event_name}" on ${r.event_date}.${b.note ? " Advisor note: " + b.note : ""}`,
      amount,
    });
  } else {
    await sb.from("club_memory").insert({
      club: r.club,
      note: `Rejected "${r.event_name}" on ${r.event_date}.${b.note ? " Reason: " + b.note : ""}`,
      amount: 0,
    });
  }

  await sb.from("decisions").insert({ request_id: r.id, decision: b.decision, note: b.note ?? "", announcement, posted });
  await sb.from("requests").update({ status: newStatus }).eq("id", r.id);
  return { ok: true, status: newStatus, posted, tool_error: toolError, announcement };
}

// External tool: post to the club's Discord channel (a group chat service).
async function postToDiscord(content: string): Promise<{ ok: boolean; error: string }> {
  const url = Deno.env.get("DISCORD_WEBHOOK_URL");
  if (!url) return { ok: false, error: "Discord webhook is not configured." };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: content.slice(0, 1800) }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { ok: false, error: `Discord returned ${res.status}.` };
    return { ok: true, error: "" };
  } catch (e) {
    return { ok: false, error: `Discord could not be reached: ${e?.message ?? e}` };
  }
}

async function loadSkill(): Promise<string> {
  const base = Deno.env.get("SKILL_BASE_URL");
  if (!base) throw new Error("SKILL_BASE_URL is not set.");
  const [skill, policy] = await Promise.all([
    fetch(`${base}/SKILL.md`).then((r) => { if (!r.ok) throw new Error("Could not read SKILL.md"); return r.text(); }),
    fetch(`${base}/policy.csv`).then((r) => { if (!r.ok) throw new Error("Could not read policy.csv"); return r.text(); }),
  ]);
  return `${skill}

## policy.csv
${policy}`;
}

// T03 Review Budget: the agent step. Reads the Skill every time, plus thread and club memory.
async function runReview(requestId: string) {
  const { data: r } = await sb.from("requests").select("*").eq("id", requestId).single();
  const { data: thread } = await sb.from("messages").select("role,content").eq("request_id", requestId).order("created_at");
  const { data: mem } = await sb.from("club_memory").select("note").eq("club", r.club).order("created_at", { ascending: false }).limit(10);
  const system = await loadSkill();
  const model = Deno.env.get("MODEL") ?? "claude-haiku-5-5";
  const computedTotal = computeTotal(r.budget);

  const prompt = buildUserPrompt({
    request: {
      club: r.club, event_name: r.event_name, event_date: r.event_date, description: r.description,
      stated_total: r.stated_total, budget: r.budget,
    },
    computedTotal,
    thread: thread ?? [],
    memory: (mem ?? []).map((m) => m.note),
  });

  const started = Date.now();
  let review;
  let inTok = 0, outTok = 0;
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!,
        "anthropic-version": "2023-06-01",
        "content-type": "application/json",
      },
      body: JSON.stringify({ model, max_tokens: 700, system, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!res.ok) throw new Error(`AI service returned ${res.status}`);
    const out = await res.json();
    inTok = out.usage?.input_tokens ?? 0;
    outTok = out.usage?.output_tokens ?? 0;
    review = parseReview(out.content?.[0]?.text ?? "");
  } catch (e) {
    // If the AI step fails, the advisor still sees the request, marked for manual review.
    review = parseReview("");
    review.flags = [{ rule: "SYSTEM", detail: `Automated review failed (${e?.message ?? e}). Manual review needed.` }];
  }
  const seconds = (Date.now() - started) / 1000;

  await sb.from("reviews").insert({
    request_id: requestId,
    recommendation: review.recommendation,
    flags: review.flags,
    reason: review.reason,
    question: review.question,
    model,
    seconds,
    cost_usd: estimateCost(model, inTok, outTok),
  });

  if (review.recommendation === "ask" && review.question) {
    await sb.from("messages").insert({ request_id: requestId, role: "agent", content: review.question });
    await sb.from("requests").update({ status: "needs_info" }).eq("id", requestId);
    return { status: "needs_info", question: review.question };
  }
  await sb.from("requests").update({ status: "pending_advisor" }).eq("id", requestId);
  return { status: "pending_advisor", recommendation: review.recommendation, flags: review.flags, reason: review.reason };
}

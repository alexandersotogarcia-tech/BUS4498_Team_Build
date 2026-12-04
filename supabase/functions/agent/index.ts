// AM·PM Hoops: backend (Supabase Edge Function, Deno).
// Secrets (set in Supabase Secrets, never in the repo):
//   ANTHROPIC_API_KEY, MODERATOR_PIN, MODERATOR_EMAILS (optional), DISCORD_WEBHOOK_URL (optional), RESEND_API_KEY (optional), EMAIL_FROM (optional), SKILL_BASE_URL, MODEL (optional)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  announcementText,
  buildUserPrompt,
  distanceMiles,
  dupeKey,
  endTime,
  estimateCost,
  parseMatch,
  parseReview,
  skillCompatible,
  SKILLS,
  spotsOpen,
  validateListing,
  type ListingInput,
  type ZipTable,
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
      case "submit": return json(await submit(body.listing));
      case "reply": return json(await reply(body.game_id, body.message));
      case "status": return json(await status(body.game_id));
      case "find": return json(await find(body));
      case "join": return json(await join(body));
      case "mygames": return json(await myGames(body.access_token));
      case "match": return json(await match(body));
      case "whoami": return json({ moderator: await isModerator(body.access_token) });
      case "list": return json(await list(body));
      case "decide": return json(await decide(body));
      case "memory": return json(await memory(body, body.host_email));
      default: return json({ error: "Unknown action" }, 400);
    }
  } catch (e) {
    return json({ error: String(e?.message ?? e) }, e?.status ?? 500);
  }
});

class HttpError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

// Moderators: a logged-in account whose email is in MODERATOR_EMAILS (comma separated), or the shared PIN as a fallback.
async function isModerator(token?: string): Promise<boolean> {
  if (!token) return false;
  const list = (Deno.env.get("MODERATOR_EMAILS") ?? "").toLowerCase().split(",").map((x) => x.trim()).filter(Boolean);
  if (!list.length) return false;
  try { const p = await playerFrom(token); return list.includes(p.email); } catch (_e) { return false; }
}
async function checkMod(b: { pin?: string; access_token?: string }) {
  const pin = Deno.env.get("MODERATOR_PIN");
  if (b.pin && pin && b.pin === pin) return;
  if (await isModerator(b.access_token)) return;
  throw new HttpError("Moderator passcode is wrong.", 401);
}

const LIVE = ["approved", "approved_not_posted"];

// All US ZIP codes (data/zips.json in the repo), read from the public repo and cached.
let ZIPS: ZipTable | null = null;
async function loadZips(): Promise<ZipTable> {
  if (ZIPS) return ZIPS;
  const base = Deno.env.get("SKILL_BASE_URL") ?? "";
  const url = Deno.env.get("ZIPS_URL") ?? base.replace("/agent/skills/game-review", "/data/zips.json");
  const res = await fetch(url);
  if (!res.ok) throw new Error("Could not read the ZIP code table.");
  ZIPS = await res.json();
  return ZIPS!;
}

// T01 Collect Listing + T02 Check Completeness (fixed rules, no AI) then T03 Review Listing.
async function submit(r: ListingInput) {
  const missing = validateListing(r);
  if (missing.length) return { ok: false, status: "incomplete", missing };
  if ((r.description ?? "").length > 1000) {
    return { ok: false, status: "incomplete", missing: ["description too long (1000 characters max)"] };
  }

  const zips = await loadZips();
  const zipRow = zips[String(r.zip).trim()];
  if (!zipRow) return { ok: false, status: "incomplete", missing: ["zip (not a US ZIP code)"] };

  // Duplicate check (fixed rule).
  const email = r.host_email!.trim().toLowerCase();
  const { data: same } = await sb.from("games").select("id,host_email,court_name,game_date,start_time,status").eq("host_email", email);
  const key = dupeKey(email, r.court_name!, r.game_date!, r.start_time!);
  const dup = (same ?? []).find((x) => dupeKey(x.host_email, x.court_name, x.game_date, x.start_time) === key && x.status !== "rejected");
  if (dup) return { ok: false, status: "duplicate", existing_id: dup.id };

  const { data: row, error } = await sb.from("games").insert({
    host_name: r.host_name!.trim(),
    host_email: email,
    court_name: r.court_name!.trim(),
    zip: String(r.zip).trim(),
    court_area: `${zipRow[2]}, ${zipRow[3]}`,
    lat: zipRow[0],
    lon: zipRow[1],
    game_date: r.game_date,
    start_time: r.start_time,
    duration_minutes: Number(r.duration_minutes),
    format: r.format,
    skill_level: r.skill_level,
    age_group: r.age_group,
    max_players: Number(r.max_players),
    players_committed: Number(r.players_committed ?? 1),
    fee: r.fee === undefined || r.fee === null || r.fee === "" ? 0 : Number(r.fee),
    description: r.description ?? "",
    status: "new",
  }).select().single();
  if (error) throw error;

  const review = await runReview(row.id);
  return { ok: true, game_id: row.id, ...review };
}

// Within-session memory: the host's reply is saved in the thread and the agent re-reviews with it.
async function reply(gameId: string, message: string) {
  if (!message || !message.trim()) throw new HttpError("Reply is empty.");
  const { data: row } = await sb.from("games").select("id,status").eq("id", gameId).single();
  if (!row) throw new HttpError("Listing not found.", 404);
  if (row.status !== "needs_info") throw new HttpError("This listing is not waiting for a reply.");
  await sb.from("messages").insert({ game_id: gameId, role: "host", content: message.slice(0, 1000) });
  return { ok: true, game_id: gameId, ...(await runReview(gameId)) };
}

async function status(gameId: string) {
  const { data: row } = await sb.from("games").select("id,court_name,game_date,start_time,status").eq("id", gameId).single();
  if (!row) throw new HttpError("Listing not found.", 404);
  const { data: msgs } = await sb.from("messages").select("role,content,created_at").eq("game_id", gameId).order("created_at");
  const { data: dec } = await sb.from("decisions").select("decision,note,created_at").eq("game_id", gameId).order("created_at", { ascending: false }).limit(1);
  return { game: row, messages: msgs ?? [], decision: dec?.[0] ?? null };
}

// Find a game (fixed rules, no AI): live games only, never shows host emails.
// Optional: zip + radius_miles (nearest first), state, game_date, skill_level. radius_miles 0 or missing = nationwide.
async function find(b: { skill_level?: string; game_date?: string; zip?: string; radius_miles?: number; state?: string }) {
  const today = new Date().toISOString().slice(0, 10);
  const zips = await loadZips();
  let origin: [number, number] | null = null;
  if (b.zip && String(b.zip).trim()) {
    const z = zips[String(b.zip).trim()];
    if (!z) throw new HttpError("That is not a US ZIP code.");
    origin = [z[0], z[1]];
  }
  let q = sb.from("games").select("id,host_name,court_name,court_area,zip,lat,lon,game_date,start_time,duration_minutes,format,skill_level,age_group,max_players,players_committed,description,status")
    .in("status", LIVE).gte("game_date", today).order("game_date").order("start_time").limit(500);
  if (b.game_date) q = q.eq("game_date", b.game_date);
  const { data: games } = await q;
  const radius = Number(b.radius_miles) || 0;
  const out = [];
  for (const g of games ?? []) {
    if (b.state && !String(g.court_area).endsWith(", " + b.state.toUpperCase())) continue;
    if (b.skill_level && !skillCompatible(g.skill_level, b.skill_level)) continue;
    let miles: number | null = null;
    if (origin) {
      miles = distanceMiles(origin[0], origin[1], Number(g.lat), Number(g.lon));
      if (radius > 0 && miles > radius) continue;
    }
    const { count } = await sb.from("signups").select("id", { count: "exact", head: true }).eq("game_id", g.id);
    const { lat: _a, lon: _b, ...pub } = g;
    out.push({ ...pub, miles: miles === null ? null : Math.round(miles), spots_open: spotsOpen(g.max_players, g.players_committed, count ?? 0) });
  }
  if (origin) out.sort((a, b) => (a.miles ?? 0) - (b.miles ?? 0));
  return { games: out.slice(0, 200) };
}

// Verify the player's login token (Supabase Auth) and return who they are.
async function playerFrom(token?: string) {
  if (!token) throw new HttpError("Log in to join a game.", 401);
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data?.user?.email) throw new HttpError("Your login expired. Please log in again.", 401);
  const u = data.user;
  const name = String((u.user_metadata as any)?.name ?? u.email!.split("@")[0]).trim().slice(0, 60);
  return { email: u.email!.toLowerCase(), name };
}

// Join a live game (fixed rules, no AI): logged in, live, not full, not already joined, skill fits.
async function join(b: { game_id: string; access_token?: string; skill_level: string }) {
  const player = await playerFrom(b.access_token);
  if (!SKILLS.includes(b.skill_level) || b.skill_level === "all") throw new HttpError("Choose beginner, intermediate, or advanced.");
  const { data: g } = await sb.from("games").select("*").eq("id", b.game_id).single();
  if (!g || !LIVE.includes(g.status)) throw new HttpError("That game is not open for signups.", 404);
  if (!skillCompatible(g.skill_level, b.skill_level)) {
    throw new HttpError(`This is a ${g.skill_level} game, so a ${b.skill_level} player is not a good fit.`);
  }
  const { count } = await sb.from("signups").select("id", { count: "exact", head: true }).eq("game_id", g.id);
  if (spotsOpen(g.max_players, g.players_committed, count ?? 0) <= 0) throw new HttpError("This game is full.");
  const { error } = await sb.from("signups").insert({ game_id: g.id, player_name: player.name, player_email: player.email, skill_level: b.skill_level });
  if (error) {
    if (String(error.message).includes("duplicate")) throw new HttpError("You already joined this game.");
    throw error;
  }
  const left = spotsOpen(g.max_players, g.players_committed, (count ?? 0) + 1);
  const where = `${g.court_name} (${g.court_area}) on ${g.game_date} at ${g.start_time}`;
  // External tool #2: email. A failed email never undoes the signup.
  const toPlayer = await sendEmail(player.email, "You're in: AM·PM Hoops game confirmed",
    `Hi ${player.name},\n\nYou're signed up for a ${g.format} ${g.skill_level} game at ${where}, hosted by ${g.host_name}.\n\nPlease arrive 10 minutes early. You can see all your games under "My games" on the site.\n\n- AM·PM Hoops`);
  const toHost = await sendEmail(g.host_email, `${player.name} joined your game`,
    `Hi ${g.host_name},\n\n${player.name} (${b.skill_level}) joined your game at ${where}. ${left} spot${left === 1 ? "" : "s"} left.\n\n- AM·PM Hoops`);
  return { ok: true, spots_open: left, email_sent: toPlayer.ok, email_error: toPlayer.error, host_emailed: toHost.ok };
}

// "My games": what this logged-in player has joined.
async function myGames(token?: string) {
  const player = await playerFrom(token);
  const { data } = await sb.from("signups").select("skill_level, created_at, games(*)").eq("player_email", player.email).order("created_at", { ascending: false });
  const games = (data ?? []).filter((r: any) => r.games).map((r: any) => ({
    id: r.games.id, court_name: r.games.court_name, court_area: r.games.court_area, zip: r.games.zip, game_date: r.games.game_date,
    start_time: r.games.start_time, duration_minutes: r.games.duration_minutes, format: r.games.format, skill_level: r.games.skill_level,
    host_name: r.games.host_name, status: r.games.status,
  }));
  return { name: player.name, email: player.email, games };
}

// Match me (agent step): the AI picks up to 3 open games for one player from a short, server-built candidate list.
async function match(b: { request?: string; zip?: string; skill_level?: string; radius_miles?: number }) {
  const request = String(b.request ?? "").slice(0, 400);
  if (!request.trim()) throw new HttpError("Tell us what you are looking for.");
  const { games } = await find({ zip: b.zip, radius_miles: b.radius_miles ?? 0, skill_level: b.skill_level });
  const open = games.filter((g) => g.spots_open > 0).slice(0, 25);
  if (!open.length) return { picks: [], note: "No open games match your ZIP, distance and skill filters yet." };

  const base = Deno.env.get("SKILL_BASE_URL") ?? "";
  const skillUrl = base.replace("/game-review", "/game-match");
  let system = "";
  try {
    const [sk] = await Promise.all([fetch(`${skillUrl}/SKILL.md`).then((r) => { if (!r.ok) throw new Error("Could not read match SKILL.md"); return r.text(); })]);
    system = sk;
  } catch (e) {
    return { picks: nearestPicks(open), note: "Smart matching is unavailable right now, so these are the nearest open games." };
  }
  const prompt = [
    `<player_request>${JSON.stringify(request)}</player_request>`,
    `player: ${JSON.stringify({ skill_level: b.skill_level || null, zip: b.zip || null })}`,
    `<candidates>${JSON.stringify(open.map((g) => ({ game_id: g.id, court: g.court_name, place: g.court_area, date: g.game_date, start_time: g.start_time, format: g.format, skill_level: g.skill_level, age_group: g.age_group, spots_open: g.spots_open, miles: g.miles })))}</candidates>`,
    "Follow the Game Match Skill and reply with JSON only.",
  ].join("\n");
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": Deno.env.get("ANTHROPIC_API_KEY")!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: Deno.env.get("MODEL") ?? "claude-haiku-5-5", max_tokens: 600, system, messages: [{ role: "user", content: prompt }] }),
      signal: AbortSignal.timeout(45_000),
    });
    if (!res.ok) throw new Error(`AI service returned ${res.status}`);
    const out = await res.json();
    const parsed = parseMatch((out.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join(""), open.map((g) => g.id));
    const picks = parsed.picks.map((p) => ({ game: open.find((g) => g.id === p.game_id)!, reason: p.reason }));
    return { picks, note: parsed.note || (picks.length ? "" : "Nothing fit that request. Try a bigger distance or another day.") };
  } catch {
    return { picks: nearestPicks(open), note: "Smart matching is unavailable right now, so these are the nearest open games." };
  }
}

function nearestPicks(open: any[]) {
  return [...open].sort((a, b) => (a.miles ?? 0) - (b.miles ?? 0)).slice(0, 3).map((g) => ({ game: g, reason: "Nearest open game." }));
}

async function list(b: { pin?: string; access_token?: string }) {
  await checkMod(b);
  const { data: games } = await sb.from("games").select("*").order("created_at", { ascending: false }).limit(50);
  const out = [];
  for (const g of games ?? []) {
    const { data: rev } = await sb.from("reviews").select("*").eq("game_id", g.id).order("created_at", { ascending: false }).limit(1);
    const { count } = await sb.from("signups").select("id", { count: "exact", head: true }).eq("game_id", g.id);
    const e = endTime(g.start_time, g.duration_minutes);
    const { count: prior } = await sb.from("games").select("id", { count: "exact", head: true }).eq("host_email", g.host_email).in("status", ["approved", "approved_not_posted"]).neq("id", g.id);
    out.push({ ...g, end_time: e.time, ends_next_day: e.nextDay, signups: count ?? 0, new_host: (prior ?? 0) === 0, review: rev?.[0] ?? null });
  }
  return { games: out };
}

async function memory(b: { pin?: string; access_token?: string }, hostEmail?: string) {
  await checkMod(b);
  let q = sb.from("host_memory").select("*").order("created_at", { ascending: false }).limit(50);
  if (hostEmail) q = q.eq("host_email", hostEmail.trim().toLowerCase());
  const { data } = await q;
  return { memory: data ?? [] };
}

// Human checkpoint: nothing is posted until the moderator approves, edits, or rejects here.
async function decide(b: { pin?: string; access_token?: string; game_id: string; decision: string; note?: string; max_players?: number; announcement?: string }) {
  await checkMod(b);
  if (!["approve", "edit", "reject"].includes(b.decision)) throw new HttpError("Decision must be approve, edit, or reject.");
  const { data: g } = await sb.from("games").select("*").eq("id", b.game_id).single();
  if (!g) throw new HttpError("Listing not found.", 404);
  const alreadyLive = g.status === "approved"; // moderators can act on a listing at any time

  let posted = false;
  let announcement = "";
  let toolError = "";
  let newStatus = "rejected";
  let emailSent = false;
  let emailError = "";

  if (b.decision !== "reject") {
    let maxPlayers = g.max_players;
    if (b.decision === "edit") {
      maxPlayers = Number(b.max_players);
      if (!Number.isInteger(maxPlayers) || maxPlayers < g.players_committed || maxPlayers > 20) {
        throw new HttpError("Edited max players must be a whole number from the players already committed up to 20.");
      }
      await sb.from("games").update({ max_players: maxPlayers, fee: 0 }).eq("id", g.id);
    }
    announcement = (b.announcement && b.announcement.trim()) || announcementText({
      court_name: g.court_name, court_area: g.court_area, game_date: g.game_date, start_time: g.start_time,
      format: g.format, skill_level: g.skill_level, age_group: g.age_group, host_name: g.host_name,
      spots: spotsOpen(maxPlayers, g.players_committed, 0),
    });
    if (alreadyLive) {
      newStatus = "approved"; // already announced: do not post a second time
    } else {
      const result = await postToDiscord(announcement); // external tool
      posted = result.ok;
      toolError = result.error;
      newStatus = posted ? "approved" : "approved_not_posted";
    }
    await sb.from("host_memory").insert({
      host_email: g.host_email,
      note: `Approved game at ${g.court_name} on ${g.game_date} at ${g.start_time}.${b.note ? " Moderator note: " + b.note : ""}`,
    });
  } else {
    await sb.from("host_memory").insert({
      host_email: g.host_email,
      note: `Rejected game at ${g.court_name} on ${g.game_date} at ${g.start_time}.${b.note ? " Reason: " + b.note : ""}`,
    });
  }

  await sb.from("decisions").insert({ game_id: g.id, decision: b.decision, note: b.note ?? "", announcement, posted });
  await sb.from("games").update({ status: newStatus }).eq("id", g.id);

  // Second external tool: email the host the outcome (only the host's own address is used; never posted publicly).
  if (!(alreadyLive && b.decision === "approve")) {
    const mail = await emailHost(g, b.decision, b.note ?? "", announcement);
    emailSent = mail.ok;
    emailError = mail.error;
  }
  return { ok: true, status: newStatus, posted, tool_error: toolError, announcement, email_sent: emailSent, email_error: emailError };
}

// External tool: post to the community's Discord channel (a group chat service). No emails are ever posted.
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

// External tool #2: email through Resend (needs RESEND_API_KEY; EMAIL_FROM optional). Never throws.
async function sendEmail(to: string, subject: string, text: string): Promise<{ ok: boolean; error: string }> {
  const key = Deno.env.get("RESEND_API_KEY");
  if (!key) return { ok: false, error: "Email is not configured." };
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: Deno.env.get("EMAIL_FROM") ?? "AM·PM Hoops <onboarding@resend.dev>", to: [to], subject, text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return { ok: false, error: `Email service returned ${res.status}.` };
    return { ok: true, error: "" };
  } catch (e) {
    return { ok: false, error: `Email could not be sent: ${e?.message ?? e}` };
  }
}

// Email the host the moderator's decision.
async function emailHost(g: any, decision: string, note: string, announcement: string) {
  const where = `${g.court_name} (${g.court_area}) on ${g.game_date} at ${g.start_time}`;
  const subject = decision === "reject" ? "Your AM·PM Hoops game was not approved"
    : decision === "edit" ? "Your AM·PM Hoops game is live (with a small change)" : "Your AM·PM Hoops game is live";
  const text = decision === "reject"
    ? `Hi ${g.host_name},\n\nYour game at ${where} was not approved.${note ? "\n\nReason: " + note : ""}\n\nYou can fix the listing and submit it again.\n\n- AM·PM Hoops`
    : `Hi ${g.host_name},\n\nA moderator approved your game at ${where}. It is now visible to players.${decision === "edit" ? "\n\nThe moderator changed the player limit." : ""}${note ? "\n\nModerator note: " + note : ""}\n\nWhat players see:\n${announcement}\n\n- AM·PM Hoops`;
  return await sendEmail(g.host_email, subject, text);
}

async function loadSkill(): Promise<string> {
  const base = Deno.env.get("SKILL_BASE_URL");
  if (!base) throw new Error("SKILL_BASE_URL is not set.");
  const [skill, policy] = await Promise.all([
    fetch(`${base}/SKILL.md`).then((r) => { if (!r.ok) throw new Error("Could not read SKILL.md"); return r.text(); }),
    fetch(`${base}/policy.csv`).then((r) => { if (!r.ok) throw new Error("Could not read policy.csv"); return r.text(); }),
  ]);
  return `${skill}\n\n## policy.csv\n${policy}`;
}

// T03 Review Listing: the agent step. Reads the Skill every time, plus thread and host memory.
async function runReview(gameId: string) {
  const { data: g } = await sb.from("games").select("*").eq("id", gameId).single();
  const { data: thread } = await sb.from("messages").select("role,content").eq("game_id", gameId).order("created_at");
  const { data: mem } = await sb.from("host_memory").select("note").eq("host_email", g.host_email).order("created_at", { ascending: false }).limit(10);
  const system = await loadSkill();
  const model = Deno.env.get("MODEL") ?? "claude-haiku-5-5";
  const e = endTime(g.start_time, g.duration_minutes);

  const prompt = buildUserPrompt({
    listing: {
      host_name: g.host_name, court_name: g.court_name, zip: g.zip, game_date: g.game_date,
      start_time: g.start_time, duration_minutes: g.duration_minutes, format: g.format, skill_level: g.skill_level,
      age_group: g.age_group, max_players: g.max_players, players_committed: g.players_committed, fee: g.fee,
      description: g.description,
    },
    computed: { end_time: e.time, ends_next_day: e.nextDay, spots_open: spotsOpen(g.max_players, g.players_committed, 0) },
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
    review = parseReview((out.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join(""));
  } catch (err) {
    // If the AI step fails, the moderator still sees the listing, marked for manual review.
    review = parseReview("");
    review.flags = [{ rule: "SYSTEM", detail: `Automated review failed (${err?.message ?? err}). Manual review needed.` }];
  }
  const seconds = (Date.now() - started) / 1000;

  await sb.from("reviews").insert({
    game_id: gameId,
    recommendation: review.recommendation,
    flags: review.flags,
    reason: review.reason,
    question: review.question,
    model,
    seconds,
    cost_usd: estimateCost(model, inTok, outTok),
  });

  if (review.recommendation === "ask" && review.question) {
    await sb.from("messages").insert({ game_id: gameId, role: "agent", content: review.question });
    await sb.from("games").update({ status: "needs_info" }).eq("id", gameId);
    return { status: "needs_info", question: review.question };
  }
  await sb.from("games").update({ status: "pending_moderator" }).eq("id", gameId);
  return { status: "pending_moderator", recommendation: review.recommendation, flags: review.flags, reason: review.reason };
}

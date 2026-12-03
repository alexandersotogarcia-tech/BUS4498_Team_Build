// Pure logic for the AM·PM Hoops (no network, no database).
// These are the fixed-rule tasks; the judgment call is made by the AI in index.ts.

export const FORMATS = ["half-court", "full-court"];
export const SKILLS = ["beginner", "intermediate", "advanced", "all"];
export const AGE_GROUPS = ["18+", "all ages"];
export const MIN_DAYS_NOTICE = 1;

export interface ListingInput {
  host_name?: string;
  host_email?: string;
  court_name?: string;
  zip?: string;
  game_date?: string;
  start_time?: string;
  duration_minutes?: number | string;
  format?: string;
  skill_level?: string;
  age_group?: string;
  max_players?: number | string;
  players_committed?: number | string;
  fee?: number | string | null;
  description?: string;
}

export function daysBetween(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000);
}

/** T02 Check Completeness: list the missing or malformed fields. */
export function validateListing(r: ListingInput, today = new Date()): string[] {
  const m: string[] = [];
  const has = (v?: string) => !!v && v.trim().length > 0;
  if (!has(r.host_name)) m.push("host_name");
  if (!r.host_email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.host_email)) m.push("host_email");
  if (!has(r.court_name)) m.push("court_name");
  if (!r.zip || !/^\d{5}$/.test(String(r.zip).trim())) m.push("zip (5 digits)");
  if (!r.game_date || Number.isNaN(Date.parse(r.game_date))) m.push("game_date");
  if (!r.start_time || !/^([01]\d|2[0-3]):[0-5]\d$/.test(r.start_time)) m.push("start_time (use HH:MM)");
  const dur = Number(r.duration_minutes);
  if (!Number.isFinite(dur) || dur < 30 || dur > 240) m.push("duration_minutes (30 to 240)");
  if (!r.format || !FORMATS.includes(r.format)) m.push("format");
  if (!r.skill_level || !SKILLS.includes(r.skill_level)) m.push("skill_level");
  if (!r.age_group || !AGE_GROUPS.includes(r.age_group)) m.push("age_group");
  const max = Number(r.max_players);
  if (!Number.isInteger(max) || max < 2 || max > 30) m.push("max_players (2 to 30)");
  const com = Number(r.players_committed ?? 1);
  if (!Number.isInteger(com) || com < 1 || (Number.isInteger(max) && com > max)) m.push("players_committed");
  const fee = r.fee === undefined || r.fee === null || r.fee === "" ? 0 : Number(r.fee);
  if (!Number.isFinite(fee) || fee < 0) m.push("fee");
  if (r.game_date && !Number.isNaN(Date.parse(r.game_date))) {
    if (daysBetween(today, new Date(r.game_date + "T23:59:59Z")) < MIN_DAYS_NOTICE) {
      m.push(`game_date (needs at least ${MIN_DAYS_NOTICE} day notice)`);
    }
  }
  return m;
}

/** Computed facts handed to the AI so it does not do clock arithmetic. */
export function endTime(start: string, durationMinutes: number): { time: string; nextDay: boolean } {
  const [h, m] = start.split(":").map(Number);
  const total = h * 60 + m + durationMinutes;
  const nextDay = total >= 24 * 60;
  const t = total % (24 * 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return { time: `${pad(Math.floor(t / 60))}:${pad(t % 60)}`, nextDay };
}

export function spotsOpen(maxPlayers: number, committed: number, signups = 0): number {
  return Math.max(0, maxPlayers - committed - signups);
}

export type ZipTable = Record<string, [number, number, string, string]>; // zip -> [lat, lon, city, state]

/** Distance in miles between two lat/lon points (haversine). */
export function distanceMiles(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 3958.8, rad = (d: number) => (d * Math.PI) / 180;
  const a = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lon2 - lon1) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function dupeKey(email: string, court: string, date: string, time: string): string {
  return [email, court, date, time].map((s) => s.trim().toLowerCase()).join("|");
}

const ORDER: Record<string, number> = { beginner: 0, intermediate: 1, advanced: 2 };

/** Fixed rule used by Join: "all" games take anyone; otherwise skill levels may differ by at most one step. */
export function skillCompatible(gameSkill: string, playerSkill: string): boolean {
  if (gameSkill === "all") return true;
  if (!(playerSkill in ORDER) || !(gameSkill in ORDER)) return false;
  return Math.abs(ORDER[gameSkill] - ORDER[playerSkill]) <= 1;
}

export interface Review {
  recommendation: "approve" | "approve_with_changes" | "reject" | "ask";
  flags: { rule: string; detail: string }[];
  reason: string;
  question: string;
}

const RECOMMENDATIONS = ["approve", "approve_with_changes", "reject", "ask"];

/** Parse the model's JSON reply. Anything unusable becomes a safe "reject" for human review. */
export function parseReview(text: string): Review {
  try {
    const start = text.indexOf("{");
    const end = text.lastIndexOf("}");
    const obj = JSON.parse(text.slice(start, end + 1));
    if (!RECOMMENDATIONS.includes(obj.recommendation)) throw new Error("bad recommendation");
    return {
      recommendation: obj.recommendation,
      flags: Array.isArray(obj.flags) ? obj.flags.map((f: any) => ({ rule: String(f.rule), detail: String(f.detail) })) : [],
      reason: String(obj.reason ?? ""),
      question: String(obj.question ?? ""),
    };
  } catch {
    return {
      recommendation: "reject",
      flags: [{ rule: "SYSTEM", detail: "The review could not be read. Moderator must review manually." }],
      reason: "The automated review failed, so this listing needs manual review.",
      question: "",
    };
  }
}

/** Price per million tokens in USD: [input, output]. Update if prices change. */
export const PRICES: Record<string, [number, number]> = {
  "claude-haiku-5-5": [1, 5],
  "claude-sonnet-5-5": [3, 15],
};

export function estimateCost(model: string, inputTokens: number, outputTokens: number): number {
  const p = PRICES[model];
  if (!p) return 0;
  return Math.round(((inputTokens * p[0] + outputTokens * p[1]) / 1_000_000) * 1_000_000) / 1_000_000;
}

export function buildUserPrompt(args: {
  listing: ListingInput;
  computed: { end_time: string; ends_next_day: boolean; spots_open: number };
  thread: { role: string; content: string }[];
  memory: string[];
}): string {
  const { listing, computed, thread, memory } = args;
  return [
    `computed: ${JSON.stringify(computed)}`,
    `<listing>${JSON.stringify(listing)}</listing>`,
    `<thread>${JSON.stringify(thread)}</thread>`,
    `<host_memory>${JSON.stringify(memory)}</host_memory>`,
    "Follow the Game Review Skill and reply with JSON only.",
  ].join("\n");
}

export function announcementText(g: {
  court_name: string; court_area?: string; game_date: string; start_time: string; format: string;
  skill_level: string; age_group: string; host_name: string; spots: number;
}): string {
  const where = g.court_area ? `${g.court_name} (${g.court_area})` : g.court_name;
  return `New pickup game: ${where} on ${g.game_date} at ${g.start_time}. ${g.format}, ${g.skill_level} level, ${g.age_group}. ${g.spots} spots open. Host: ${g.host_name}.`;
}

export interface MatchPick { game_id: string; reason: string }

/** Parse the match agent's JSON. Only ids that were really offered survive; at most 3. */
export function parseMatch(text: string, validIds: string[]): { picks: MatchPick[]; note: string } {
  try {
    const obj = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    const picks: MatchPick[] = [];
    for (const p of Array.isArray(obj.picks) ? obj.picks : []) {
      const id = String(p?.game_id ?? "");
      if (validIds.includes(id) && !picks.some((x) => x.game_id === id)) picks.push({ game_id: id, reason: String(p.reason ?? "").slice(0, 300) });
      if (picks.length === 3) break;
    }
    return { picks, note: String(obj.note ?? "").slice(0, 200) };
  } catch {
    return { picks: [], note: "" };
  }
}

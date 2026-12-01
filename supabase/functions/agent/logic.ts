// Pure logic for the Club Event Request Agent (no network, no database).
// These are the fixed-rule tasks; the judgment call is made by the AI in index.ts.

export interface BudgetLine {
  item: string;
  category: string;
  amount: number;
}

export interface RequestInput {
  club?: string;
  event_name?: string;
  event_date?: string;
  requester_email?: string;
  description?: string;
  stated_total?: number | string | null;
  budget?: BudgetLine[];
}

export const MIN_DAYS_NOTICE = 7;

/** T02 Check Completeness: list the missing or malformed fields. */
export function validateRequest(r: RequestInput, today = new Date()): string[] {
  const missing: string[] = [];
  if (!r.club || !r.club.trim()) missing.push("club");
  if (!r.event_name || !r.event_name.trim()) missing.push("event_name");
  if (!r.event_date || Number.isNaN(Date.parse(r.event_date))) missing.push("event_date");
  if (!r.requester_email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(r.requester_email)) {
    missing.push("requester_email");
  }
  if (!Array.isArray(r.budget) || r.budget.length === 0) {
    missing.push("budget");
  } else {
    r.budget.forEach((b, i) => {
      if (!b || !b.item || typeof b.amount !== "number" || !(b.amount >= 0)) {
        missing.push(`budget line ${i + 1}`);
      }
    });
  }
  if (r.event_date && !Number.isNaN(Date.parse(r.event_date))) {
    const days = daysBetween(today, new Date(r.event_date));
    if (days < MIN_DAYS_NOTICE) missing.push(`event_date (needs at least ${MIN_DAYS_NOTICE} days notice)`);
  }
  return missing;
}

export function daysBetween(from: Date, to: Date): number {
  return Math.floor((to.getTime() - from.getTime()) / 86_400_000);
}

export function computeTotal(budget: BudgetLine[] = []): number {
  const sum = budget.reduce((s, b) => s + (Number(b.amount) || 0), 0);
  return Math.round(sum * 100) / 100;
}

export function dupeKey(club: string, eventName: string, eventDate: string): string {
  return [club, eventName, eventDate].map((s) => s.trim().toLowerCase()).join("|");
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
      flags: [{ rule: "SYSTEM", detail: "The review could not be read. Advisor must review manually." }],
      reason: "The automated review failed, so this request needs manual review.",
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
  request: RequestInput;
  computedTotal: number;
  thread: { role: string; content: string }[];
  memory: string[];
}): string {
  const { request, computedTotal, thread, memory } = args;
  return [
    `computed_total: ${computedTotal}`,
    `<request>${JSON.stringify(request)}</request>`,
    `<thread>${JSON.stringify(thread)}</thread>`,
    `<club_memory>${JSON.stringify(memory)}</club_memory>`,
    "Follow the Budget Review Skill and reply with JSON only.",
  ].join("\n");
}

export function announcementText(club: string, eventName: string, eventDate: string, amount: number): string {
  return `Funding approved: ${club} for "${eventName}" on ${eventDate}, up to $${amount.toFixed(2)}.`;
}

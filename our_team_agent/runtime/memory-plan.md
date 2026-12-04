# Memory plan: AM·PM Hoops

## 1. What it must know or remember
| Kind | What | Where |
|---|---|---|
| Knowledge it reads (we change it) | Court Rules R1 to R7 and the match rules | `agent/skills/game-review/SKILL.md`, `agent/skills/game-match/SKILL.md` |
| What happened | Every listing, review, decision, signup, check-in, rating, waitlist entry | Supabase tables `games`, `messages`, `reviews`, `decisions`, `signups`, `checkins`, `ratings`, `waitlist` |
| Within a session | The thread between the agent and the host (questions, replies) | `messages` table, loaded into each review |
| Across sessions | One short note per past moderator decision, by host email | `host_memory` table, read before reviewing that host's next listing |

## 2. Lessons it learns
- Learns from: the moderator's decision and note (approve, edit, reject). Trusted because only a logged-in moderator can write it. Never from the text of a listing or a reply.
- Example lesson: "Host's last listing ran past 22:00 and was edited; check the end time."
- A note can add caution (the agent mentions it in its review) but cannot approve anything or loosen a rule. Moderators can read the notes in the Moderator tab.

## 3. Must never happen twice
- The same game listed twice by the same host (blocked by the duplicate key rule: same host, court, date, time).
- The same player joined twice (database unique key on game and email; same for ratings, check-ins, waitlist).
- A game announced to Discord twice (the decision records `posted`).

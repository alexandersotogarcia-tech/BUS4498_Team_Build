# BUS4498 Team Build: AM·PM Hoops (Cal Poly SLO)

AM·PM Hoops is a pickup basketball finder built by Cal Poly San Luis Obispo students. Go Mustangs! This is a class project, not an official Cal Poly site, and it uses no university logos.

## Team Charter (DRAFT - team to confirm wording)

**Problem:** Pickup basketball games are organized in scattered group chats and word of mouth. Players can't tell which games are open, what skill level they are, or whether they are safe and legitimate, and organizers spend time answering the same questions.

**Goal:** Nationwide: let a player anywhere in the US find and join a suitable open game in under 2 minutes, and let a host list a game that has been checked against basic court rules before it is announced.

**Users:** Players (find and join games), hosts (list games), and a moderator (approves listings).

**Trigger:** A host submits a new game listing.

**Completion condition:** The listing is approved and announced (visible in Find a game and posted to the group chat), or rejected with a reason.

**Organization:** games are listed as a schedule by date (next 14 days plus later) and can be browsed by NBA conference, division and nearest team city. This is only a way to organize locations; the project is not affiliated with the NBA.

**Out of scope:** Reserving courts, collecting payments, ratings and reviews, and live location tracking.

**Workflow:** See [our_team_agent/agent/workflow-of-tasks.md](our_team_agent/agent/workflow-of-tasks.md).

## The app

| Part | Where |
|---|---|
| Web page (frontend) | `frontend/` |
| US ZIP code table (42,341 ZIPs with city, state, coordinates) | `data/zips.json` |
| Database | `supabase/schema.sql` |
| Agent on the server (backend) | `supabase/functions/agent/` |
| Skill used every review | `agent/skills/game-review/` |
| Skill used by Match me | `agent/skills/game-match/` |
| Test cases and data | `HANDOFF.md`, `test-data/` |
| How to deploy | `DEPLOY.md` |

No keys or passwords are stored in this repository; they live in Supabase Secrets.

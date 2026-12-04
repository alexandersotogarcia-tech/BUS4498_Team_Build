# Hosting plan: AM·PM Hoops

## 1. Project
- Repository: https://github.com/alexandersotogarcia-tech/BUS4498_Team_Build
- Agent folder: `our_team_agent/` (specs) and `agent/skills/` (Skills used at run time); code in `supabase/functions/agent/` and `frontend/`
- Supabase project URL: https://fbeybdpyslpdkxauusqw.supabase.co (no keys in the repo; secrets live in Supabase Edge Function Secrets)
- Owner of repo and project: Alexander Soto Garcia (teammates Alex and Matthew are collaborators)
- Coordination: team group chat

## 2. What it does and its tasks
Hosts submit a pickup basketball game. An AI agent reviews it against the Court Rules (R1 to R7), a moderator approves, edits or rejects, and approved games are announced on Discord and open for signup. Players find games, join with a login, and get email confirmations.

| Task | Who does it |
|---|---|
| Collect listing and check required fields, duplicates, past dates | Fixed rule (code) |
| Review the listing against the Court Rules and recommend | AI (Skill `game-review`) |
| Ask the host for missing info, read the reply | AI, with the host in the same thread (memory within a session) |
| Approve, edit or reject; post to Discord; email the host | Person (moderator) |
| Match a player to up to 3 open games | AI (Skill `game-match`), player still clicks Join |
| Join, leave, waitlist, check-in, rate | Fixed rules (code) |
| Balance teams | AI with a fixed fallback; host only |

Deliberately does not: approve or post a game by itself, or show anyone's email address publicly.

## 3. Who sees what
- Anyone can browse approved games (court, time, skill, spots, host first name). No emails are shown.
- Logged-in players see their own games (My games) and can join, leave, check in and rate.
- Hosts see their own hosted games and roster, and can balance teams.
- Only moderators (login in `MODERATOR_EMAILS`, or the passcode) see every listing, the AI review and the memory notes, and can decide.

## 4. External tools
| Tool | What it does | Most sensitive data sent |
|---|---|---|
| Discord webhook | Posts the approved announcement | Public (no email addresses) |
| Resend (email) | Confirms joins, emails the host the decision, waitlist openings | Confidential (a person's own email and name, only to that person or the host) |
| Open-Meteo (browser) | Weather for the game hour | Public (a ZIP code's coordinates) |
| OpenStreetMap / Google Maps links | Map tiles and directions | Public |

The AI model (Anthropic) is not counted as an external tool. Files uploaded: none.

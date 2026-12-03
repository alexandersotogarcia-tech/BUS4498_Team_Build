# Deploying the AM·PM Hoops (pickup basketball finder)

You need free accounts at GitHub, Supabase, Anthropic (for an API key), and Discord. Never paste a key or password into the repo.

## 1. Database
1. Create a Supabase project.
2. Open SQL Editor and run `supabase/schema.sql`.

## 2. Discord channel (the external tool)
1. In a Discord server you own, open a channel, then Edit Channel, Integrations, Webhooks, New Webhook, Copy Webhook URL.

## 3. Backend
Install the Supabase CLI, then from the repo root:

```
supabase login
supabase link --project-ref YOUR-PROJECT-REF
supabase secrets set ANTHROPIC_API_KEY=your-key
supabase secrets set MODERATOR_PIN=hoops-moderator-demo
supabase secrets set DISCORD_WEBHOOK_URL=your-webhook-url
supabase secrets set SKILL_BASE_URL=https://raw.githubusercontent.com/YOUR-USER/YOUR-REPO/main/agent/skills/game-review
supabase functions deploy agent --no-verify-jwt
```

The backend also reads the US ZIP code table from `data/zips.json` in the same repo (the address is derived from `SKILL_BASE_URL`, so there is nothing extra to set).

The agent downloads `SKILL.md` and `policy.csv` from your public repo every time it reviews a listing, so a change to the Skill takes effect after you commit it.

## 4. Frontend
1. Edit `frontend/config.js`: set `FUNCTION_URL` to `https://YOUR-PROJECT-REF.supabase.co/functions/v1/agent` and `ANON_KEY` to your project's anon (public) key.
2. With GitHub Pages on the repo root, the page is at `https://YOUR-USER.github.io/YOUR-REPO/frontend/`.
3. Until you do step 1, the page runs in demo mode (no AI, no Discord). Once `config.js` has real values the demo banner disappears.
4. Put the final address into `HANDOFF.md` where it says `[PUBLIC LINK]`.

## 5. Check it
Run test case N1 from `HANDOFF.md`. Ask another team to follow `HANDOFF.md` before you submit.

## Model comparison for the demo
From the repo root: `ANTHROPIC_API_KEY=your-key node scripts/compare-models.mjs`. It runs the cases on two models and prints passes, seconds per case, and cost per case.

## Known limits
- Anyone with the link can submit listings and join games; there is no rate limit and no player accounts.
- The moderator passcode is one shared value, not individual accounts.
- Two people joining the last spot at the same moment could both get in; a real launch would enforce this in the database.
- If Discord is down the decision is still saved, with status `approved_not_posted`, and the game still appears in Find a game.

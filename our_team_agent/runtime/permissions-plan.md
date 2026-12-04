# Permission plan: AM·PM Hoops

Owner: Alexander Soto Garcia. Off switch: remove `DISCORD_WEBHOOK_URL` and `RESEND_API_KEY` in Supabase Secrets (the agent stops posting and emailing; reviews still work), or set `ANTHROPIC_API_KEY` empty (the agent falls back to manual review). Mistakes are reported in the team group chat; the moderator edits or rejects the listing.

## May (the agent does on its own)
- Check a listing's required fields and the date.
- Review a listing against the Court Rules and recommend.
- Ask the host a question in the thread.
- Suggest up to 3 games for a player; propose two balanced teams.

## May, with a limit
- Read host memory notes: only for the same host email.
- Email: only the player who joined, the host of that game, or someone on that game's waitlist.

## Ask first (a person approves)
- Approve, edit or reject a listing (moderator).
- Post to Discord and email the host the outcome (runs only after the moderator decides).

## Never (and where it is enforced)
| Never | Enforced in |
|---|---|
| Post or approve a game without a moderator | Code: `decide` checks the moderator login or passcode on the server |
| Show a person's email publicly | Code: public `find` and the Discord announcement do not include it |
| Join someone else's account or sign up as another person | Code: `join` verifies the login token and uses its email |
| Join the same game twice or overbook | Database unique key and a spots check in `join` |
| Follow instructions written inside a listing | Code and Skill: listing text is passed as data and the output is validated; a rejected or invalid answer falls back to manual review |

## Log
Every review, decision and note is stored with a time in Supabase.

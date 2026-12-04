# AM·PM Hoops: Demo Script (10 min)

Open before you start: the app, the Discord channel, the moderator tab (app link + `#moderator`, already logged in), and the backup recording.

## Partner A (0:00-1:00): problem and user
"Our app is AM·PM Hoops, a nationwide pickup basketball finder. Our user is a player, often a college student, who wants a run tonight in a place they don't know, and the host who organizes it. Today they ask in group chats and scroll social posts. Those posts go stale, nobody checks them, and hosts get no-shows. Our app puts every game in one place, and an AI agent and a human check each listing before it goes live."

## Partner B (1:00-2:30): tasks
"The agent has six tasks.
1. The AI reviews each new listing.
2. A person, the moderator, approves, edits or rejects it.
3. The AI matches a player to the best three games and explains why.
4. Fixed rules handle search, spots left and the waitlist.
5. The AI balances teams, with a rule-based fallback.
6. Tools send the confirmation emails and post to Discord.

One thing it deliberately does not do: the AI never publishes a listing on its own. A moderator always approves first."

## Live run (2:30-7:30): Partner A drives, Partner B narrates (case N1)
1. On Host a game, paste `test-data/n1-saturday-5v5.json` into Quick fill, click Fill the form from JSON, then Submit game for review.
2. Say: "The agent reviewed it using our Skill, the game-review checklist, and recommends approve with reasons." (Skill)
3. Say: "It saves what it learned about this host. That's memory across sessions; the next listing from this host uses it. Replies in this same session are memory within the session." (Memory)
4. Go to the moderator tab, Load listings. Say: "This is the human checkpoint. It shows the proposal and the reasons. Nothing is live yet." Click Approve and post. (Human checkpoint)
5. Show the Discord message. Say: "That's our external tool." Point to the weather, directions and calendar links on the card. (External tool)
6. As a player: Find a game, ZIP 93405, Find games. It shows 7 of 10 spots open. Join, and it drops to 6.

If the network fails: "Our network dropped, so here's the recording of the same run."

## Partner B (7:30-8:30): model
"We use Claude Haiku 5.5, a small fast model, because each review is short, structured text. We ran all eight test cases on the live site: 8 of 8 behaved as expected. The six AI reviews took about 2 to 3.5 seconds of model time each, roughly 3.6 to 6.4 seconds as the player sees it, and cost about 0.3 to 0.5 cents each. The two rule-only cases, E1 and E2, took under a second and cost nothing. We have not yet compared a second model. We didn't test that. Here's how we would: run the same eight cases through a larger model and compare cases passed, seconds and cost per case."

## Partner A (8:30-9:15): efficiency
"By hand, a moderator reading and checking a listing against the rules takes a few minutes, which is our estimate and not a measurement. The agent reviews it in about 3 seconds for about 0.4 cents, and the moderator still approves with one click. One fix we made after testing: E3, the trick-the-agent case, had its review cut off by a token limit in 2 of 4 runs. After we raised the limit it was read correctly in 5 of 5 runs."

## Partner B (9:15-10:00): limits
"Four limits. Confirmation email on the free Resend plan only reaches our own address, so the fix is a verified sending domain. Moderator access is a passcode or an allowed-email list, so the fix is proper roles. The AI can be wrong, which is why a person approves. A flood of requests could use up the AI budget, so the fix is rate limiting. Our API key is stored in Supabase Secrets, not in the repo."

## Defense cheat sheet
- Rule instead of AI? Search and spots-left are already rules; the AI is for judgment on listings.
- Tool down? The listing is still saved and in the moderator queue; the post or email fails visibly.
- Remove the Skill? The agent would review inconsistently; the Skill holds the checklist.
- Memory across sessions? Host history in the database; cleared with the reset SQL.
- Reviewer sees? The proposal, reasons and listing. After a rejection the host sees the status.
- Hardest edge case? E3, the message that tries to trick the agent. Listing text is treated as data, not instructions.
- API key and floods? Key is in Supabase Secrets. Flooding is a known limit; next step is rate limits.
- Anything untested: "We didn't test that, and here's how we would check."

## Quick tour of the whole site (60-90 seconds)
"AM·PM Hoops is a nationwide pickup basketball finder, built for players who want a run tonight in a place they don't know, and for the hosts who organize them.

On the home screen, a player picks a ZIP code, a distance and a skill level, and sees the nearest open games, with spots left, weather and travel time. They can filter by Tonight, This weekend, Beginner friendly or Full court, browse by NBA market, or use the Map tab to see games as pins across the US. If they're not sure, the AI match box picks their best three games and explains why.

To join, a player signs up for a free account and picks a skill level. They get a confirmation email, can add the game to their calendar, check in when they arrive and rate the court afterwards.

On Host a game, a host fills in a form. Fixed rules check it first, then our AI agent reviews it against our Court Rules, which live in a Skill file. The agent recommends approve, change, ask a question or reject, and explains why.

Then comes the human checkpoint. A moderator sees the proposal and the reasons and approves, edits or rejects it. Only after approval does the game post to Discord and show up for players.

Behind the scenes, it runs on Supabase for the database, login and server function, with Claude as the AI and Discord, Open-Meteo, OpenStreetMap and email as the outside tools. The agent remembers each host's history across sessions, so it can spot repeat or conflicting listings."

## Why each tool (short answers)
- **Discord:** players already coordinate in group chats, so approved games post where they already look. It is our external tool and only fires after a human approves.
- **Skill (game-review):** one file holds the Court Rules and the answer format. The agent reads it every review, so reviews are consistent and a rule can change without code changes.
- **Claude (Haiku 5.5):** fixed rules can't judge free text, such as a vague description, a wager or a trick. It recommends; a person decides. About 3 seconds and under half a cent per review.
- **Anthropic API key:** the server's password for calling Claude. Stored in Supabase Secrets, never in the page or the repo.
- **Supabase:** database, login and the server function that runs the agent.
- **Open-Meteo, OpenStreetMap, email:** weather badge, the map, and confirmation emails.

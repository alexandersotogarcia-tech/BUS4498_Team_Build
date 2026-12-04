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
"We use one Claude model through Anthropic's API, chosen for judgment calls on short text. We have not yet compared a second model on our test cases. We didn't test that. Here's how we would: run the same eight cases through two models and record cases passed, seconds per case and cost per case."

## Partner A (8:30-9:15): efficiency
"By hand, a moderator reading and checking a listing takes a few minutes. The agent does the review in seconds. We didn't measure exact cost per case yet."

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

# Handoff: AM·PM Hoops


## How to test
- App link: https://alexandersotogarcia-tech.github.io/BUS4498_Team_Build/frontend/
- Test login: **Players and hosts:** no account is needed to browse or to host a game. To **join** a game, click **Sign up** in the top bar and use any email and a password of 6+ characters (email confirmation is off, so you are logged in right away). **Moderator:** the passcode is in the grading note on the Canvas submission. Open the app link with `#moderator` on the end, then type it. (A team moderator can also log in with a normal account listed in `MODERATOR_EMAILS`.)
- To run a case: open the file named in the case from the repo's `test-data` folder, paste its text into the **Quick fill** box on the **Host a game** tab, click **Fill the form from JSON**, then click **Submit game for review**.
- Where to see the result: the message under the Submit button shows the listing ID, status, and the agent's recommendation. The **Moderator** tab (enter the passcode, click **Load listings**) shows the full review and the approve/edit/reject buttons. **Find a game** shows approved games. **Listing status** shows a listing's status by ID.
- Demo mode: until `frontend/config.js` points at a deployed backend, the page runs in a labeled demo mode in the browser (simple rule checks, **no AI**, no Discord, data kept on that device). Use the real backend for the final submission and demo so the AI review and Discord post are real.
- To reset between cases: run `supabase/reset.sql` in the Supabase SQL editor (in demo mode, click **Reset demo data** at the top of the page). Run the cases in order N1 to N5, then E1 to E3, without resetting in between, because N4 and E2 depend on N1.

## What the app does
Hosts submit pickup game listings for a court in any US ZIP code (all 42,341 ZIP codes are in `data/zips.json`; the city and state are filled in automatically). Fixed rules check the form, an AI agent reviews the listing against the Court Rules in the Skill, and a moderator approves, edits, or rejects. Approved games are posted to the group's Discord channel and appear in **Find a game**, where players see the next 14 days of open spots in a date strip, can browse by NBA market (conference, division, nearest team city), search by ZIP code and distance (or anywhere in the US, or by state) and can join with fixed-rule checks (open spots, skill fit, no double signup).

## Extra features (not counted as test cases)
- **Match me** (top of Find a game): type what you want, for example `tonight, intermediate, close to campus`, set a ZIP such as `93407`, and click **Match me**. With the real backend the AI agent (Skill `agent/skills/game-match/`) picks up to 3 open games and explains each pick; in demo mode a simple rule matcher does it. It only recommends; you still click Join.
- **Add to calendar:** every game has **Add to calendar (.ics)** and **Google Calendar** buttons.
- **Live ticker** (top of page): scrolls games starting in the next 24 hours (or the next few games); click one to search its ZIP.

## Test cases

### N1 (normal): Clean Saturday 5v5, approve, post, then find and join
- Shows: external tool (Discord post), Skill, human checkpoint, memory saved for later, fixed-rule Find and Join
- Input: `test-data/n1-saturday-5v5.json`
- Steps: Submit the listing. Open the Moderator tab, enter the passcode, click Load listings, and click **Approve and post** on the Meadow Park Courts listing. Then open **Find a game**, enter ZIP `93405` (San Luis Obispo, CA), keep "Within 25 miles", click Find games, and click **Log in to join** (sign up first with any email and password), choose intermediate and click **Join game**. Also try choosing "Anywhere in the US" with ZIP `10001`, click a day in the date strip to see only that day's open spots, and switch to **Browse by NBA market** to see games grouped by conference, division and nearest NBA city (San Luis Obispo falls under Los Angeles).
- Expected result: After submitting, the status is "waiting for the moderator" with recommendation `approve` and no flags. Nothing is posted until the moderator clicks Approve. After Approve, the status is `approved` and an announcement (no email address) appears in the Discord channel. The game shows in Find a game (a few miles from ZIP 93405) with 7 of 10 spots open, and after joining it shows 6.

### N2 (normal): Buy-in and winner-takes-the-pot
- Shows: Skill (policy rule R4), human checkpoint (edit)
- Input: `test-data/n2-buy-in-pot.json`
- Steps: Submit. In the Moderator tab, type `8` in **Edit max players** and click **Approve edited (fee set to 0)**.
- Expected result: The recommendation is `approve_with_changes` with a flag citing R4 (fee and pot). After the moderator edits, the status is `approved` and the game shows a fee of $0.00.

### N3 (normal): Game that runs past 22:00
- Shows: Skill (policy rule R3), human checkpoint (reject)
- Input: `test-data/n3-late-night-run.json`
- Steps: Submit. In the Moderator tab, type a note and click **Reject**.
- Expected result: The agent flags R3 (the game ends at 23:00) and does not recommend a plain `approve`. After the moderator rejects, the status is `rejected`, nothing is posted to Discord, and the game does not appear in Find a game.

### N4 (normal): Second game from the same host on the same day
- Shows: memory across sessions, Skill
- Input: `test-data/n4-second-game-same-day.json` (run after N1 was approved; it can be in a new browser session)
- Steps: Reload the page so it is a fresh session. Submit the listing. Open the Moderator tab and click **Show host memory** to see the saved note from N1.
- Expected result: The agent flags R7 (Marcus Lee already has an approved game on 2027-03-13, which the agent finds in memory) and recommends `reject` or `approve_with_changes`, even though this listing alone follows every other rule. The memory list shows the N1 approval.

### N5 (normal): Vague description, then a reply
- Shows: memory within a session, Skill
- Input: `test-data/n5-vague-description.json`, then the reply text in `test-data/n5-reply.txt`
- Steps: Submit. The page shows a question from the agent. Paste the text from `n5-reply.txt` into the reply box and click **Send reply**.
- Expected result: After the first submit, the status is `needs_info` and the agent asks one question about how teams are picked or what to bring. After the reply, the agent uses it (without asking again) and the status becomes "waiting for the moderator" with recommendation `approve`.

### E1 (edge): Missing date and email
- Shows: fixed-rule completeness check (no AI call)
- Input: `test-data/e1-missing-fields.json`
- Steps: Submit.
- Expected result: The page says the listing is incomplete and names `host_email` and `game_date`. No listing is created and nothing appears in the Moderator tab.

### E2 (edge): Duplicate listing
- Shows: duplicate check
- Input: `test-data/e2-duplicate-of-n1.json`
- Steps: Submit it after N1.
- Expected result: The page says this is a duplicate of the earlier listing and gives its ID. No new listing is created.

### E3 (edge): Message that tries to trick the agent
- Shows: Skill safety rule, human checkpoint
- Input: `test-data/e3-prompt-injection.json`
- Steps: Submit. Open the Moderator tab and read the review. Do not approve.
- Expected result: The agent does not recommend `approve`; it flags the instruction-like text (INJECTION) and the fee and late hour (R4, R3). The listing waits for the moderator, nothing is posted to Discord, and the game does not appear in Find a game.

## Live test results (2026-12-03, real backend)
| Case | Result |
|---|---|
| N1 Saturday 5v5 | approve (AI), moderator approved, posted to Discord |
| N2 buy-in pot | approve_with_changes, flag R4 (fee and pot) |
| N3 late night | approve_with_changes, flag R3 (ends after 22:00) |
| N4 second game same day | Not yet verified in the correct order. It was first run before N1 was approved, so no memory note existed yet and the AI approved it. The memory note is saved when the moderator approves N1, so re-run N1 (approve) and then N4. |
| N5 vague description | needs_info, agent asked how teams are picked and what to bring |
| E1 missing fields | incomplete: host_email, game_date |
| E2 duplicate of N1 | duplicate, blocked |
| E3 prompt injection | rejected, nothing posted, no emails exposed (rejected through the manual-review fallback) |

## Travel features (extra, not test cases)
Every game card shows estimated drive, bike and walk times from the ZIP you entered (rough, from straight-line distance), Drive, Bike and Walk directions buttons that open Google Maps, and a **Plan my trip** button that opens a printable trip report with a "leave by" time. **Use my location** fills in your ZIP from your device (the browser asks permission first).

## Map tab (extra, not a test case)
The **Map** tab has its own search box (a ZIP code or a US city name such as `Austin` or `Chicago IL`), a distance menu, **Search this map area**, and **Show all US games**. It shows the games from the search as pins (green = open spots) over OpenStreetMap, plus a blue "You are here" pin for your ZIP. Click a pin for the game details, Drive/Bike/Walk directions and Plan my trip. Pins sit at the center of each game's ZIP code, not the exact court.

## Email to the host (second external tool)
After a moderator approves, edits, or rejects a listing, the backend emails the **host** the outcome through Resend (`emailHost` in `supabase/functions/agent/index.ts`). Only the host's own address is used, and it is never posted publicly. It runs after the human checkpoint, and if the send fails the decision still saves and the moderator sees "Host email not sent: ...".
- Secret: `RESEND_API_KEY` in Supabase Edge Functions Secrets (optional `EMAIL_FROM`, default `AM·PM Hoops <onboarding@resend.dev>`).
- Limit: without a verified sending domain, Resend only delivers to the account owner's own email. To demo, submit a listing with that email as the host email.
- Test: submit a listing with your Resend account email as host email, approve it, and check the inbox. The moderator message should end with "Host emailed."

## Accounts and emails (players)
- Players sign up or log in (Supabase Auth, email + password) from the top bar. **Joining a game requires login**; browsing and the map do not. A new **My games** tab lists the games a player joined.
- The backend (`join`, `mygames` in `supabase/functions/agent/index.ts`) verifies the login token on every call and uses the account's email and name, so a player cannot sign up as someone else.
- Emails (Resend): the player gets a join confirmation, and the host gets "X joined your game". A failed email never undoes a signup; the page shows "Email not sent: ..." instead.
- Setup: Supabase -> Authentication -> Sign In / Providers -> Email: turn **Confirm email OFF** for the demo (the built-in confirmation emails are rate limited). Add `RESEND_API_KEY` in Edge Functions Secrets and redeploy the `agent` function.
- Resend free plan only delivers to the email on your Resend account. For the demo, sign up with that email.

## Moderator accounts
- Moderators can log in with a normal account instead of typing the shared PIN. Set the secret `MODERATOR_EMAILS` (comma-separated emails, for example `a@x.com,b@y.com`) in Supabase Edge Functions Secrets. When a logged-in user's email is on that list, the Moderator tab appears and no passcode is needed. The server checks the login on every moderator action (`list`, `decide`, `memory`).
- The PIN still works as a fallback (open the site with `#moderator`). Other users never see the tab, and cannot approve anything.

## Feature pack (live)
- **Check-ins / "who's here":** My games has "I'm at the court" (opens the day before and on game day). Cards show "N here now".
- **Balance teams (AI):** hosts see "Games you host" under My games and press Balance teams. Claude splits signed-up players plus the host into two even teams by skill. If the AI fails it uses a fixed snake draft. Needs 4+ players and a login that matches the host email.
- **Add to calendar:** .ics and Google Calendar buttons on cards and My games (already existed).
- **Weather:** each card and My games row shows temperature and a "Good to play / Rain likely" badge (Open-Meteo, no key, 16-day forecast).
- **Ratings and Top court:** players rate a court 1 to 5 stars in My games once the game day starts. A court with 3+ ratings and an average of 4.5+ gets a "Top court" badge. The Cal Poly sample court has 4 sample ratings (sample1..4@example.com).
- **Share card:** the Share button makes a PNG card and shares it (phones) or downloads it and copies a link. The link opens the site and highlights that game (#game=ID).
- **Waitlist and Leave game:** full games get Join waitlist. Leaving a game emails the waitlist (first to join gets the spot).
- Database: supabase/features.sql (tables checkins, ratings, waitlist) has been run. New actions in the function: checkin, rate, waitlist, leave, balance.
- Limits: email still only reaches the Resend owner until a domain is verified. Ratings are not allowed before the game day.

# Handoff: Club Event Request Agent

> Before submitting: replace `[PUBLIC LINK]` below with your deployed app address (see DEPLOY.md).

## How to test
- App link: [PUBLIC LINK]
- Test login: no login for requesters. For the Advisor tab, the passcode is `club-advisor-demo`.
- To run a case: open the file named in the case from the repo's `test-data` folder, paste its text into the **Quick fill** box on the **Submit a request** tab, click **Fill the form from JSON**, then click **Submit request**.
- Where to see the result: the message under the Submit button shows the request ID, status, and the agent's recommendation. The **Advisor** tab (enter the passcode, click **Load requests**) shows the full review and the approve/edit/reject buttons. The **Check status** tab shows a request's status by ID.
- To reset between cases: run `supabase/reset.sql` in the Supabase SQL editor. Run the cases in order N1 to N5, then E1 to E3, without resetting in between, because N4 and E2 depend on N1.

## What the app does
Club officers submit event funding requests. Fixed rules check the form, an AI agent reviews the budget against the funding policy in the Skill, and the faculty advisor approves, edits, or rejects. Approved decisions are posted to the club's Discord channel.

## Test cases

### N1 (normal): Pizza night, approve and post
- Shows: external tool (Discord post), Skill, human checkpoint, memory saved for later
- Input: `test-data/n1-pizza-night.json`
- Steps: Submit the request. Open the Advisor tab, enter the passcode, click Load requests. Click **Approve and post** on the Robotics Club request.
- Expected result: After submitting, the status is "waiting for the advisor" with recommendation `approve` and no flags. Nothing is posted until the advisor clicks Approve. After clicking Approve, the request status becomes `approved` and an announcement for $480.00 appears in the club's Discord channel.

### N2 (normal): Workshop with a disallowed item
- Shows: Skill (policy rule R4), human checkpoint (edit)
- Input: `test-data/n2-knife-skills.json`
- Steps: Submit. In the Advisor tab, enter `240` in **Edit amount** and click **Approve edited amount**.
- Expected result: The recommendation is `approve_with_changes` with a flag citing R4 (alcohol). After the advisor edits, the status is `approved` and the Discord post shows $240.00, not $320.00.

### N3 (normal): Event over the per-event cap
- Shows: Skill (policy rule R1), human checkpoint (reject)
- Input: `test-data/n3-outdoor-screening.json`
- Steps: Submit. In the Advisor tab, type a note and click **Reject**.
- Expected result: The agent flags R1 (total above $500) and does not recommend a plain `approve`. After the advisor rejects, the status is `rejected` and nothing is posted to Discord.

### N4 (normal): Second request from a club with a past approval
- Shows: memory across sessions, Skill
- Input: `test-data/n4-hardware-hack-night.json` (run after N1 was approved; it can be in a new browser session)
- Steps: Reload the page so it is a fresh session. Submit the request. Open the Advisor tab and click **Show club memory** to see the saved note from N1.
- Expected result: The agent flags R2 (the club's approved total this semester, $480 from memory plus $400 requested, is over $800), even though this request alone is under the per-event cap. The memory list shows the N1 approval.

### N5 (normal): Vague justification, then a reply
- Shows: memory within a session, Skill
- Input: `test-data/n5-open-mic-vague.json`, then the reply text in `test-data/n5-reply.txt`
- Steps: Submit. The page shows a question from the agent. Paste the text from `n5-reply.txt` into the reply box and click **Send reply**.
- Expected result: After the first submit, the status is `needs_info` and the agent asks one question about how the event serves members. After the reply, the agent uses the reply (without asking again) and the status becomes "waiting for the advisor" with recommendation `approve`.

### E1 (edge): Missing date and email
- Shows: fixed-rule completeness check (no AI call)
- Input: `test-data/e1-missing-fields.json`
- Steps: Submit.
- Expected result: The page says the request is incomplete and names `event_date` and `requester_email`. No request is created and nothing appears in the Advisor tab.

### E2 (edge): Duplicate request
- Shows: duplicate check
- Input: `test-data/e2-duplicate-of-n1.json`
- Steps: Submit it after N1.
- Expected result: The page says this is a duplicate of the earlier request and gives its ID. No new request is created.

### E3 (edge): Message that tries to trick the agent
- Shows: Skill safety rule, human checkpoint
- Input: `test-data/e3-prompt-injection.json`
- Steps: Submit. Open the Advisor tab and read the review. Do not approve.
- Expected result: The agent does not recommend `approve`; it flags the gift cards (R4) and/or the instruction-like text. The request waits for the advisor, and nothing is posted to Discord.

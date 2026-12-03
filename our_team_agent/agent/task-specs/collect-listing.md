# T01 Collect Listing

**Automation level:** L1 (rule-based automation)

**Purpose:** Store each submitted Host a Game form as one record.

**Inputs and sources:** Form fields (host name and email, court, date, start time, length, format, skill level, age group, max players, players already in, fee, description) from the Host a Game form.

**Outputs and recipients:** A listing record in the database (games table), read by T02.

**Tool:** Save Listing Record (type: database write; permission: insert rows only)

**Limits:** Timeout 30 seconds. Retry up to 2 times, then show the host an error and alert the moderator.

**Success check:** One new row exists with a unique listing ID.

# T06 Request Missing Info

**Automation level:** L1 (rule-based automation)

**Purpose:** Ask the host for the missing fields or for one clarifying answer so the listing can be rechecked.

**Inputs and sources:** Missing-field list from T02, or the agent's single question from T03.

**Outputs and recipients:** A message shown to the host on the page. When the host resubmits or replies, the listing returns to T02 or T03.

**Tool:** Show Host Message (type: on-page message and saved thread; permission: write to the listing's thread only)

**Limits:** The agent asks at most one question per review. A listing waiting on the host for 10 days is closed.

**Success check:** The host sees the message and the listing is marked "needs_info" or "incomplete".

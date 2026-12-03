# T02 Check Completeness

**Automation level:** L1 (rule-based automation)

**Purpose:** Confirm every required field is filled and valid before review, and that the listing is not a duplicate.

**Inputs and sources:** Listing form data (T01), or a resubmission (T06).

**Outputs and recipients:** Status "complete" or "incomplete" plus a list of missing fields. Complete goes to T03; incomplete goes to T06. Duplicates are stopped with a pointer to the earlier listing.

**Tool:** Validate Required Fields (type: script rule check; permission: read the games table)

**Limits:** Timeout 30 seconds. Retry up to 2 times, then route to the moderator manually.

**Success check:** Every listing has a status and, if incomplete, a missing-field list.

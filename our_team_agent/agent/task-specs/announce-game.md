# T05 Announce Game

**Automation level:** L1 (rule-based automation, triggered only by the moderator's approval)

**Purpose:** Make an approved game visible to players and tell the group chat.

**Inputs and sources:** Moderator decision (T04) and the listing record.

**Outputs and recipients:** One announcement message in the Discord channel (no email addresses), and the game appears in Find a game.

**Tool:** Post Announcement (type: Discord webhook; permission: post to one channel only)

**Limits:** Timeout 10 seconds. If Discord fails, the game still goes live with status "approved_not_posted" and the moderator is told.

**Success check:** The message appears in the channel and the listing status is "approved".

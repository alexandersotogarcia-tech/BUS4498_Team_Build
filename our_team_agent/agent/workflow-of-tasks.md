# Workflow of Tasks

**Charter:** [Team charter](../../README.md)

**Trigger:** A host submits a new pickup game listing.

**Completion condition:** The listing is approved and announced (visible in Find a game and posted to the group chat), or rejected with a reason.

## Description

The listing is stored (T01) and checked for required fields (T02). Complete listings go to the game review agent (T03), whose recommendation goes to the moderator for the decision (T04). Approved games are announced in the group chat and become visible to players (T05). If a listing is incomplete or the host's description is too vague, the host is asked for the missing items (T06) and resubmits, which restarts T02. If T03 cannot produce a readable review, the listing goes to the moderator for manual handling.

## Diagram

```mermaid
flowchart TD
A([Listing submitted]) --> T01[T01 Collect Listing]
T01 --> T02[T02 Check Completeness]
T02 -->|Complete| T03[T03 Review Listing]
T02 -->|Incomplete| T06[T06 Request Missing Info]
T06 -->|Host resubmits| T02
T03 -->|Recommendation ready| T04[T04 Approve Listing]
T03 -->|Description too vague| T06
T03 -.->|Review unreadable or tool fails| T04
T04 -->|Approved| T05[T05 Announce Game]
T04 -->|Rejected| Z2([Host sees reason - done])
T04 -.->|No response in 1 day| E1[Escalate to backup moderator]
E1 --> T04
T05 --> Z([Game is live - done])
```

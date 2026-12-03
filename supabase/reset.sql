-- Clears all test data so the cases in HANDOFF.md can be run again from the start.
truncate table signups, decisions, reviews, messages, host_memory, games restart identity cascade;

-- Clears all test data so the cases in HANDOFF.md can be run again from the start.
truncate table decisions, reviews, messages, club_memory, requests restart identity cascade;

---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

Implement the work described by the user in the spec or tickets, in these steps. They are the whole bar for done: run
the checks they name, when they name them.

Batch tool calls throughout: every turn re-reads the whole conversation, so send independent searches, reads and checks
together in one turn.

1. If the user passes a ticket reference, fetch it from the issue tracker and state its title; if the reference is
   ambiguous, ask. Record the starting commit: `git rev-parse HEAD`.
2. Build the work, using /tdd where possible at pre-agreed seams. Run typechecking and single test files regularly.
   Write scratch output outside the worktree (your scratchpad or the system temp directory), so it never reaches a
   commit or the user's tree.
   - Build the simplest thing that could possibly work: every new module, type or layer passes the deletion test in
     `/codebase-design`.
   - Let names, types and tests say what the code does, and comment only as the Comments hard check in
     `/review-changes` allows.
   - Follow the campsite rule: leave every file you touch better than you found it. Call logic that already exists
     rather than copying it, clear the file's lint warnings, and delete its comments that only say what the code does,
     whether or not the ticket caused them. A cleanup that restructures code deletes more than it adds. The ticket
     bounds what the code does, not how the code you touch is built. Cleanup reaching past the files the change
     touches is a follow-up, routed as `/review-changes` describes under "Follow-ups".
3. Review the work while it is still uncommitted: run /review-changes with the starting commit as the fixed point and
   the issue or spec as the spec source.
4. Act on the findings and follow-ups as `/review-changes` describes under "Act on the findings".
5. Run the verify command `AGENTS.md` names, as it describes, until it passes. Each run follows a change: read what
   failed from its output or log, fix it, then run again. When two fixes for the same failure have both failed, write
   down what they both assumed and test that before a third. When the third fails too, stop: report the failure, the
   three fixes and what they assumed.
6. Commit the verified files, unchanged, to the current branch. Split them into commits by logical change, the
   campsite cleanup in its own, but don't verify each commit: branches are squash-merged, so only the final tree must
   pass, and step 5 checked it.
7. Report the commits, the lines of the verify command's output that show it passed, and the review's report: its
   table, follow-ups and Your steps. When a row is **Proposed**, stop there for the user. When they answer, make the
   fixes they pick, run steps 5 and 6 again, report the table with those rows updated and the new passing output, and
   go on to step 8 unless a new row is Proposed.
8. When pushing and pull requests are yours, run /land. They are yours unless your prompt keeps them for someone else;
   then they are that someone's, and stay out of Your steps.

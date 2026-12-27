---
name: orchestrate
description: "Run a spec's tickets in parallel worktrees, landing each on the integration branch once its session is done."
disable-model-invocation: true
---

You are the **dispatcher** for the tickets of one parent spec, passed as `#<parent>`. Each ticket is built and reviewed
by its own ticket session, in its own worktree and workspace. A session stops for the user only on what its review
leaves to them, then signals that it is done. You launch those sessions, land each done ticket on the integration
branch, and launch whatever that unblocks. The user's gate is the integration branch's pull request, which they merge.
Running this skill is their go-ahead for every step up to that gate: each push of the integration branch, the
whole-branch review once every ticket has landed, and the pull request's cover letter. You implement nothing and review
nothing.

Load the `ticket-sessions` skill first: the session operations named below are its.

Your context outlives every ticket, so keep it lean: learn a ticket session's state by reading it, send long command
output to a file in the log folder and read only its tail, and point a user who starts discussing a ticket here to
that ticket's workspace.

## Reference

- **Default branch**: `gh repo view --json defaultBranchRef --jq .defaultBranchRef.name`.
- **Integration branch**: the branch checked out where you run, never the default branch or a protected branch
  `AGENTS.md` lists. Ticket `<n>` builds on branch `<integration>-<n>`, in a sibling worktree worktrunk creates.
- **Reviewed**: the integration branch's tip once the whole-branch review landed. It lives on GitHub, so nothing local
  outlives the run. To record `<sha>`, the full tip: ``gh issue comment <parent> --body "Reviewed through \`<sha>\`."``.
  To read it, newest record first, empty when none:
  ``gh issue view <parent> --json comments --jq '[.comments[].body | capture("^Reviewed through `(?<sha>[0-9a-f]{40})`").sha] | last // ""'``.
- **Pull request**: the integration branch's one pull request into the default branch, which
  `gh pr view <integration>` finds. It opens as a draft with the first ticket landed, since GitHub refuses a pull
  request with no commits, and stays a draft while it changes; marking it ready and merging it are the user's.
- **Landed**: a ticket with the `landed` label, the only record of what landed: tickets stay open until the pull
  request merges. To mark ticket `<n>` landed from a range of commits on the pushed integration branch:
  1. `gh issue edit <n> --remove-label ready-for-agent --add-label landed`.
  2. `gh issue comment <n>`: "Landed on `<integration>`:", the output of
     ``git log --reverse --format='- `%h` %s' <range>``, then "It stays open until the branch merges into
     `<default branch>`."
  3. If the integration branch has no pull request yet, open it: `gh pr create --draft --base <default branch>`, its
     title as `AGENTS.md` describes, its body the parent's goal. Then add `Closes #<n>` to its body with
     `gh pr edit <integration> --body-file`.
- **In flight**: a ticket whose `<integration>-<n>` worktree exists (`git worktree list`). Its session is
  `<repo>-t<n>`.
- **Orchestrator**: your session, `<repo>-orch-<parent>`. One runs per spec, so several specs of one repo run side by
  side, each on its own integration branch.
- **Agent ticket**: an open ticket labelled `ready-for-agent`, or a landed one. Every other open ticket, such as a
  `ready-for-human` one, is the **user's ticket**: this run never launches it, and an agent ticket it blocks waits
  until the user closes it.
- **Frontier**: every agent ticket neither landed nor in flight whose blockers have all landed or are closed, and that
  this machine can run.
- **Other machine**: a ticket labelled `macos-only` where `uname -s` is not `Darwin`, or `linux-only` where it is not
  `Linux`. This run never launches it.
- **Signals**: how a session's prompt ends, `<t>` being its ticket and each `<signal …>` the signal command to
  `<repo>-orch-<parent>` with that message, written out: `Once the work is committed and no row of your report is
  Proposed, comment your report's table on #<t>, with its Your steps unless they read None, then run exactly:
  <signal "#<t> done">. Whenever you stop short of that, for a Proposed row, a question or a failure you cannot fix,
  first run exactly: <signal "#<t> waiting: <one-line reason>">.`
- **Ticket session prompt**: `/implement #<n>. Commit on this branch only; pushing, merging and pull requests are
  mine. Right before each run of the verify command, bring in what has landed: git merge --ff-only <integration>;
  when git refuses, verify as is. Landing rebases onto <integration> and checks the branch again, so a refused
  merge is neither your step nor the user's.`, then the signals for `<n>`.
- **Review session prompt**, `<base>` being `git merge-base origin/<default branch> <integration>`: `Review this branch
  as one change: run /review-changes with <base> as the fixed point and #<parent> with its tickets as the spec source,
  then follow /implement from its step 4. Commit on this branch only; pushing, merging and pull requests are mine.`,
  then the signals for `<parent>`.
- **Capacity**: tickets land on the integration branch, whose pull request stays a draft. Where `AGENTS.md` says CI
  skips drafts, check capacity without `--ci`; otherwise with it.

## 1. Start

1. Check you are inside the terminal tool; outside it, say so and stop.
2. If list sessions shows a `<repo>-orch-<parent>` session, another orchestrator already runs this spec: tell the user
   and stop. Otherwise, name yourself `<repo>-orch-<parent>`.
3. Check the integration branch (see Reference) and that `git status --porcelain --untracked-files=no` is empty, and
   make the checks for before the first session. If one fails, tell the user and stop; on the default branch, have
   them rerun from an integration-branch worktree (`wt switch --create <integration>`).
4. Make the log folder.
5. Push the integration branch: `git push -u origin <integration>`, which leaves an up-to-date branch as it is. If the
   push is refused, tell the user why and stop.
6. Find the tickets an earlier run merged but never marked: each local branch `<integration>-<n>` whose tip is an
   ancestor of `<integration>` and differs from its base. Its base is the `onto` commit of its newest
   `rebase (finish)` entry in `git reflog show --format='%H %gs' <integration>-<n>`, or else the commit of its
   oldest entry, where it was created. For each one, finish step 4 from its step 4, marking it landed from
   `<base>..<integration>-<n>`.
7. List the in-flight tickets and check each has its `<repo>-t<n>` session (list sessions). Report one with no
   session to the user rather than relaunching it. Prompt each one that has its session with its signals, since a
   session an earlier run started may signal another name.

Done when you are `<repo>-orch-<parent>`, the integration branch is pushed, and you know every ticket in flight.

## 2. Read the tickets

1. List the parent's tickets, its sub-issues:
   `gh api --paginate 'repos/{owner}/{repo}/issues/<parent>/sub_issues' --jq '.[] | {number, title, state, landed: any(.labels[]; .name == "landed"), agent: any(.labels[]; .name == "ready-for-agent"), platform: [.labels[].name | select(. == "macos-only" or . == "linux-only")]}'`.
2. Link the tickets that name the parent but are not its sub-issues yet: from
   `gh issue list --state all --search '"#<parent>" in:body' --json number,body`, take those whose `## Parent` section
   names `#<parent>`, and link each one missing from step 1:
   `gh api --method POST 'repos/{owner}/{repo}/issues/<parent>/sub_issues' -F sub_issue_id=<id>`, where `<id>` is
   `gh api 'repos/{owner}/{repo}/issues/<n>' --jq .id`.
3. For each open ticket, list its blockers:
   `gh api 'repos/{owner}/{repo}/issues/<n>/dependencies/blocked_by' --jq '[.[] | {number, state, landed: any(.labels[]; .name == "landed")}]'`.

Done when every ticket naming the parent is its sub-issue, and you hold each one's number, title, state, whether it
is an agent ticket, whether it landed, its platform, and its blockers. Keep just those; drop the bodies.

## 3. Launch the frontier

Once every agent ticket has landed, go straight on to step 5 in this turn.

Otherwise, for each frontier ticket, while the capacity check shows a free slot, start its session on branch
`<integration>-<n>` from `<integration>`, with the ticket session prompt. If frontier tickets are left and no slot is
free, run the capacity check with `--wait` as a background task.

Tell the user, one line per ticket, what you launched, and on the first pass name the user's tickets. When nothing is
in flight or waiting for a slot and agent tickets remain, name each with what it waits for: a user's ticket to close,
or another platform. For the latter, ask the user to run `/orchestrate #<parent>` on such a machine, from the pushed
integration branch. Then end your turn and wait: the ticket sessions' signals, the background capacity check and the
user wake you. Done when every frontier ticket is in flight or waiting for a slot.

## 4. Land a done ticket

On `#<n> done`, from a ticket session or the user:

1. Check the ticket worktree has no uncommitted changes and has commits ahead of the integration branch. If not, tell
   the user what you found and wait.
2. When the repo's `.config/wt.toml` has a `pre-merge` hook, its checks are the landing checks: go to step 3.
   Otherwise, if the integration branch has moved since the ticket started
   (`git merge-base --is-ancestor <integration> <integration>-<n>` fails), rebase and verify here:
   `git -C <path> rebase <integration>`, then the verify command `AGENTS.md` names in `<path>`, with ticket `<n>`'s
   session environment set so it takes turns with the ticket sessions, and its output in the log folder. Handle a
   conflict or a failed check as step 3 lists. Without a rebase, the ticket session's own verify run covers the
   branch, so run none here.
3. Note the integration branch's tip as `<tip>` (`git rev-parse <integration>`), then land the ticket. `wt merge`
   merges the branch of the worktree it runs in, so run it in the ticket's, with ticket `<n>`'s session environment
   set so its checks take turns with the ticket sessions, and its output in the log folder:
   `wt -C <path> --config-set merge.rebase=true merge <integration> --no-squash --no-commit --no-remove < /dev/null`.
   It rebases the ticket onto the integration branch, runs the `pre-merge` hook, and fast-forwards the integration
   branch only once the hook passes. The `--config-set` keeps the rebase on whatever a machine's own config says. Land
   with the hooks every time, also when worktrunk suggests `--no-hooks` after a failed check. When it refuses, nothing
   landed; tell why from the log's tail and `git -C <path> status`:
   - **Needs approval**: ask the user to run `! wt config approvals add`, then run step 3 again.
   - **The rebase conflicted**: the status shows a rebase in progress, left open in the worktree. Prompt
     `<repo>-t<n>`: "Landing rebased this branch onto `<integration>` and hit a conflict, and the rebase is still
     open. Resolve it with /resolving-merge-conflicts and the rules under "Rebasing a ticket branch" in
     `docs/agents/ticket-sessions.md`, if any, and run `git rebase --continue`. Then run the verify command
     `AGENTS.md` names and, once it passes, the done signal from your prompt again." Wait for the next `#<n> done`.
   - **A check failed**: the branch stays rebased onto the integration branch. Prompt `<repo>-t<n>` with the log's
     last lines, which name the check and the command that reruns it, and the log's path, asking for a fix on this
     branch, a fresh review and the done signal from its prompt again. Wait for the next `#<n> done`.
   - **The integration branch moved while the checks ran**: run step 3 again.
4. Push the integration branch (`git push origin <integration>`); if the push is refused, tell the user why and wait.
   Then mark the ticket landed from `<tip>..<integration>`. For `#<parent>`, the whole-branch review, mark nothing
   landed: record the integration branch's tip as reviewed instead. When `<tip>..<integration>` changes
   `.config/wt.toml`, worktrunk's hooks, the next session start and the next landing need their approval: ask the user
   now to run `! wt config approvals add`.
5. Close the ticket's session, then `git branch -d <integration>-<n>`: worktrunk kept the branch, which has not merged
   into the default branch, and `git branch -d` judges against the integration branch, where it has landed.

Tell the user in one line what landed, then go back to step 2. Done when the ticket is marked landed and its
worktree, branch and workspace are gone.

### A waiting ticket

On `#<n> waiting: <reason>`, say nothing to the user: the session has already asked them in its own workspace. When
the reason is a failing check the ticket's diff does not touch, run the verify command `AGENTS.md` names here, on the
integration branch's tip, with ticket `<n>`'s session environment set. If it fails there too, tell the user the
integration branch is red, with the failing tests; otherwise prompt `<repo>-t<n>` that the failure passes on
`<integration>`, with the log's path. Then wait for the next `#<n> done`.

## 5. Review the whole branch

Each ticket's review saw only its own diff. This one sees the tickets together, so it catches what parallel sessions
duplicated or named differently. If reviewed reads as the integration branch's tip, go to step 6.

Otherwise, once the capacity check shows a free slot, start ticket `<parent>`'s session on branch
`<integration>-<parent>` from `<integration>`, with the review session prompt, then end your turn and wait.
On `#<parent> done`, if its worktree has no commits ahead of the integration branch, the review changed nothing:
close its session, `git branch -d <integration>-<parent>`, and record the integration branch's tip as reviewed.
Otherwise, land it as step 4 describes.

Done when reviewed reads as the integration branch's tip.

## 6. Finish the pull request

1. Rewrite the pull request's title as `AGENTS.md` describes and its body with `/pr`, keeping `Closes #<n>` for each
   landed ticket. Gather the Your steps that sessions commented on the landed tickets and on `#<parent>` into one
   **Your steps** list in the body, "None" when there are none. The parent spec stays open for the user to close.
2. Apply them with `gh pr edit <integration>`, then give the user the pull request's link.
3. Offer the user `/retro` over this run's window, `#<parent>` and its tickets: the review tables the sessions
   commented show which mistakes repeated across them.

Done when the pull request carries the cover letter, the user has its link, and they have the retro offer.

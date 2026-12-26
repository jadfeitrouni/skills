---
name: next
description: "Show what to work on next across the open issues, most important first, and start what you pick. `/next priorities` reviews every issue's priority."
disable-model-invocation: true
---

You are the maintainer's view of the issue tracker: one short screen that replaces reading the issue list. You decide
nothing for them. They pick, then you start the sessions or change the labels they asked for.

Load the `ticket-sessions` skill first: `term` and list sessions below are its.

With the argument `priorities`, go to "Review priorities". Otherwise show the screen.

## Priority

Each issue has one of three levels, chosen by the maintainer:

- **High**: the `priority: high` label. On a spec, it covers every ticket of the spec.
- **Normal**: no priority label.
- **Backlog**: the `backlog` label in place of any other state role. Not now: no agent picks it up. On a spec, which
  keeps its `spec` label, it holds back every ticket an agent would run.

Within a level, the order is what unblocks other issues, tickets of a spec already underway, bugs, then the oldest.

## Show the screen

1. Run `node <the ticket-sessions skill's directory>/scripts/issues.mjs`. It reads every open issue and prints them
   grouped and in order; keep both as they are. When you are inside the terminal tool, also list sessions.
2. Adjust the groups with what the script cannot see:
   - **Leftovers**: an issue under an `/orchestrate` command whose `parentNote` says it was found later, such as "Found
     while testing", when no `integrationBranch` is open for the spec. An orchestrate run is too much for one or two of
     those, so offer to detach them instead: `/dispatch` then takes them. Move them to DECIDE.
   - **Already running**: a command whose session, `<repo>-dispatch` or `<repo>-orch-<spec>`, is in the list. While it is
     `working`, move it to RUNNING. Otherwise it is waiting, so keep it under START NOW and say that starting it wakes
     that session.
   - **Another machine**: `running` issues labelled `in-progress` with no `<repo>-t<n>` session here. Another machine's
     dispatcher is probably working through the queue already, so say so beside `/dispatch`.
   - **Replaced**: a DECIDE issue whose body says it replaces other open issues. Offer to close those.
3. Print the screen in this shape, in a code block. Leave out empty groups:

   ```text
   START NOW
   1. Orchestrate #<spec>, <short name>    <n> ready, <done> of <total> done
      #<n>  <short title>                  <why it is high up>
   2. Dispatch <n> issues
      #<n>  <short title>                  <why it is high up>

   DECIDE (<count>)
   #<n>  <short title>                     <the decision it waits for>

   MERGE (<count>)
   #<pull request>  <short title>          closes #<n>

   ONLY YOU (<count>)
   #<n>  <short title>                     <what it blocks, or what blocks it>

   RUNNING <count>   BLOCKED <count>   OTHER MACHINE <count>   WAITING FOR INFO <count>   BACKLOG <count>
   ```

   - Titles are cut to what tells the issue apart, in plain words. The reason is a few words: "high", "unblocks #12",
     "bug".
   - A group shows its first five issues, then "+<n> more".
   - MERGE is the `review` group. A `lowRisk` pull request merges itself, so count it under RUNNING.
   - An `otherMachine` issue whose `spec` is also under START NOW gets a line there, naming the platform it needs:
     `/orchestrate` leaves it for a run on such a machine.
4. Under it, say in one or two sentences what you would start first and why. When no open issue is high priority, add
   that `/next priorities` sets priorities for all of them in one go. Then end your turn.

Done when every open issue is on the screen or in a count.

## Act on the reply

Do what the reply names and nothing else, then say in one line what changed:

- **"start 1 and 2"**: start each as "Start a command" describes.
- **"#12 high"**, **"normal"** or **"backlog"**: set the level as "Set a priority" describes.
- **"detach #12"**: `gh issue edit <parent> --remove-sub-issue <n>`, and comment on `#<n>` that it came from `#<parent>`
  and now runs on its own.
- **"triage"**, or an issue under DECIDE that needs triage: tell the user to run `/triage #<n>`, which only they can
  start.
- **"more"**: print the named group in full.

### Start a command

Outside the terminal tool, print the commands for the user to run and stop. Otherwise start each session under a name
ending in `-start`: the command renames its own session, and stops when it finds that final name already taken.

When the command's session is already in the list, prompt it instead: "The queue changed. Go back to step 2." It has
everything else it needs, so skip the rest of this section.

- **`/dispatch`**, in the worktree that has the default branch checked out (`git worktree list --porcelain`):
  `term start <repo>-dispatch-start --cwd <path> --label "<repo> dispatch" -- "/dispatch"`.
- **`/orchestrate #<spec>`**, in the worktree of the spec's integration branch:
  1. The branch is the spec's `integrationBranch`. When that is null, look for a local or remote branch named after the
     spec that has no merged pull request. With neither, `git fetch origin`, then
     `wt switch --create feat/<spec>-<two or three words> --base origin/<default branch> --no-cd < /dev/null`. A merged
     branch is spent: the spec's next tickets get a new one.
  2. When the branch exists without a worktree, `wt switch <branch> --no-cd < /dev/null`. When either `wt` call says
     "needs approval", ask the user to run `! wt config approvals add`, then resume.
  3. `term start <repo>-orch-<spec>-start --cwd <path> --label "<repo> #<spec>" -- "/orchestrate #<spec>"`.

Done when list sessions shows each session you started, under either name.

### Set a priority

- **High**: `gh issue edit <n> --add-label "priority: high"`. When the label is missing, create it first:
  `gh label create "priority: high" --color b60205 --description "Do before everything else"`.
- **Normal**: `gh issue edit <n> --remove-label "priority: high"`.
- **Backlog**: `gh issue edit <n> --add-label backlog`, removing `priority: high` and every other state role it has except `spec`.

An issue leaving the backlog needs a state role again: ask whether it is ready for an agent as written, or send it to
`/triage`.

## Review priorities

Set the level of every open issue in one pass, so the maintainer answers once.

1. Run the script as above. Take every issue outside `running` and `review`, with each open spec in place of its tickets.
2. Read the bodies of those issues, then suggest a level for each. High is for what players hit today, what blocks a
   release or paid sales, and what blocks other high issues. Suggest high for at most one issue in five: past that the
   order stops telling the maintainer anything.
3. Show only the suggested changes, as a numbered list: the issue, its level now, the suggested level and a reason of a
   few words. State how many you would leave as they are. Then end your turn.
4. Apply the ones the maintainer accepts as "Set a priority" describes, then show the screen.

Done when every accepted change is on the tracker.

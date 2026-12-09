---
name: review-changes
description: Review the changes since a fixed point (commit, branch, tag, or merge-base) along two axes — Standards (does the code follow this repo's documented coding standards?) and Spec (does the code match what the originating issue/spec asked for?). Runs both reviews in parallel sub-agents and reports them side by side. Use when the user wants to review a branch, a PR, work-in-progress changes, or asks to "review since X".
---

Two-axis review of the diff between the working tree and a fixed point the user supplies:

- **Standards**: does the code conform to this repo's documented coding standards?
- **Spec**: does the code faithfully implement the originating issue / spec?

Both axes run as **parallel sub-agents** so they don't pollute each other's context, then this skill aggregates their findings. Start every sub-agent with a fresh context window.

The issue tracker should have been provided to you — run `/setup-skills` if `docs/agents/issue-tracker.md` is missing.

## Process

### 1. Pin the fixed point

Whatever the user said is the fixed point (a commit SHA, branch name, tag, `main`, `HEAD~5`, etc.). If they didn't specify one, ask for it.

Capture the diff command once: `git diff $(git merge-base <fixed-point> HEAD)`, against the merge-base and through to
the working tree, so work not yet committed is reviewed alongside the commits. The diff cannot show new files: list
them with `git ls-files --others --exclude-standard` for the sub-agents to read whole. Also note the list of commits via
`git log <fixed-point>..HEAD --oneline`, empty when nothing is committed yet.

Before going further, confirm the fixed point resolves (`git rev-parse <fixed-point>`) and the diff or the new-file list
is non-empty. A bad ref or an empty change should fail here — not inside two parallel sub-agents.

### 2. Identify the spec source

Look for the originating spec, in this order:

1. An issue or path the user passed as an argument.
2. Issue references in the commit messages (`#123`, `Closes #45`, GitLab `!67`, etc.).
3. A spec file under `docs/`, `specs/`, or `.scratch/` matching the branch name or feature.
4. If nothing is found, ask the user where the spec is. If they say there isn't one, the **Spec** sub-agent will skip and report "no spec available".

Fetch an issue via the workflow in `docs/agents/issue-tracker.md`. When it names a parent (its `## Parent` section),
fetch the parent too: its decisions bind every ticket under it, so the spec source is both.

### 3. Identify the standards sources

Search the repo for every file that documents how code should be written. When `CODING_STANDARDS.md` or `CONTRIBUTING.md` exists, it must be on the list.

On top of whatever the repo documents, the Standards axis always carries the **smell baseline** below: a fixed set of Fowler code smells (_Refactoring_, ch.3) that applies even when a repo documents nothing. Two rules bind it:

- **The repo overrides.** A documented repo standard always wins; where it endorses something the baseline would flag, suppress the smell.
- **Always a judgement call.** Each smell is a labelled heuristic ("possible Feature Envy"), never a hard violation. Like any standard here, skip anything tooling already enforces.

Each smell reads *what it is* → *how to fix*; match it against the diff:

- **Mysterious Name** — a function, variable, or type whose name doesn't reveal what it does or holds. → rename it; if no honest name comes, the design's murky.
- **Duplicated Code** — the same logic shape appears in more than one hunk or file in the change. → extract the shared shape, call it from both.
- **Lazy Element** — a function, class or module that doesn't pull its weight: deleting it and inlining its body would leave the code simpler. → inline it.
- **Feature Envy** — a method that reaches into another object's data more than its own. → move the method onto the data it envies.
- **Data Clumps** — the same few fields or params keep travelling together (a type wanting to be born). → bundle them into one type, pass that.
- **Primitive Obsession** — a primitive or string standing in for a domain concept that deserves its own type. → give the concept its own small type.
- **Repeated Switches** — the same `switch`/`if`-cascade on the same type recurs across the change. → replace with polymorphism, or one map both sites share.
- **Shotgun Surgery** — one logical change forces scattered edits across many files in the diff. → gather what changes together into one module.
- **Divergent Change** — one file or module is edited for several unrelated reasons. → split so each module changes for one reason.
- **Speculative Generality** — abstraction, parameters, or hooks added for needs the spec doesn't have. → delete it; inline back until a real need shows.
- **Message Chains** — long `a.b().c().d()` navigation the caller shouldn't depend on. → hide the walk behind one method on the first object.
- **Middle Man** — a class or function that mostly just delegates onward. → cut it, call the real target direct.
- **Refused Bequest** — a subclass or implementer that ignores or overrides most of what it inherits. → drop the inheritance, use composition.

Beside the baseline, the Standards axis always runs four **hard checks**. Each is a fact the reviewer can show, so a
failure is a hard violation, whatever the repo documents:

- **Lint**: the repo's linter, as `AGENTS.md` or the package scripts name it, reports no warning in a file the change
  touches, whether or not the change caused it. Evidence: the linter's output.
- **Reuse**: the change adds no logic that already exists elsewhere in the codebase. Evidence: where it exists.
- **Used**: every parameter, option, hook or branch the change adds has a caller that uses it. Evidence: the search
  that finds none.
- **Comments**: every comment the change adds meets the Comments rule in `../../global/AGENTS.md` from this file,
  pasted in for the sub-agent; a comment rule the repo documents replaces it. A comment fails when it is unclear
  whether it meets the rule. One that explains a surprise in the repo's own code fails on that code: its evidence is
  the rename, type or test that would make the comment unnecessary. One that guards the repo's own code ("do not
  remove", "keep in sync with") fails too: its evidence is the type, test or lint that would enforce the constraint
  instead. Evidence for any other failing comment: the comment itself.

### 4. Spawn both sub-agents in parallel

Issue both sub-agent calls together, in the foreground, and aggregate the reports they return.

**Standards sub-agent prompt** should include:

- The full diff command, the new-file list and the commit list.
- The list of standards-source files you found in step 3, **plus the smell baseline and the hard checks from step 3, with the Comments rule they name,** pasted in full — the sub-agent has no other access to them.
- The brief: "Report — per file/hunk where relevant — (a) every place the diff violates a documented standard: cite the standard (file + the rule); (b) any baseline smell you spot: name it and quote the hunk; and (c) every hard check that fails, with its evidence, as a hard violation. Distinguish hard violations from judgement calls — documented-standard breaches can be hard, but baseline smells are always judgement calls, and a documented repo standard overrides the baseline. Apart from the hard checks, skip anything tooling enforces. Under 400 words."

**Spec sub-agent prompt** should include:

- The diff command, the new-file list and the commit list.
- The path or fetched contents of the spec.
- The brief: "Report: (a) requirements the spec asked for that are missing or partial; (b) behaviour in the diff that wasn't asked for (scope creep) — restructuring code the change touches, without changing what it does, is not scope creep, and neither is a product call the diff states in its docs or glossary unless it contradicts the spec; report an unstated one as 'state it', naming where; (c) requirements that look implemented but where the implementation looks wrong. Quote the spec line for each finding. Under 400 words."

If the spec is missing, skip the Spec sub-agent and note this in the final report.

### 5. Aggregate

Present the two reports under `## Standards` and `## Spec` headings, verbatim or lightly cleaned. Do **not** merge or rerank findings, because the two axes are deliberately separate (see _Why two axes_).

Number the findings S1, S2… under Standards and P1, P2… under Spec, and mark each one's **kind**: **Hard** for a Spec
finding or a Standards finding its sub-agent called a hard violation, **Judgement** for every judgement call.

End with a one-line summary: total findings per axis, and the worst issue _within each axis_ (if any). Don't pick a single winner across axes — that's the reranking the separation exists to prevent.

### 6. Act on the findings

When the findings are acted on, by you or by the skill that ran this review, each one gets exactly one outcome:

- **Fixed** is the default, for Hard and Judgement findings alike, however far the fix reaches. Fix it.
- **Proposed**, for a Judgement finding whose fix trips a **stop reason**. Leave the code as it is: the user decides.
  - The fix adds complexity: more concepts (types, files, layers, branches, config, migrations, dependencies) than it
    removes.
  - The fix leaves the code worse: a workaround, a leaky abstraction, new duplication.
  - The trade-off isn't worth it: the fix's risk (a behaviour change, a shared interface, a path the repo's risk rule
    in `docs/agents/triage-labels.md` names) plus its complexity outweighs what it fixes.
  - The fix is an action outside the code: a long run, rewritten history.

  Give the fix you would make, then one line on what fixing costs and one on what leaving it costs.
- **Disputed**, when the finding is wrong: the reviewer misread the code or the spec, or a documented repo standard
  endorses what it flags. Quote the code, spec or standard that contradicts it. A dispute stands on its own; the
  report shows it.

A finding that is right but reaches past the change is not a dispute: route it as a follow-up, below. When it concerns
security, a quota, an API contract or stored data, it is **Proposed** instead, offered as "fix now or file an issue".

#### Follow-ups

A follow-up is work the change surfaced beyond its findings: from the review, or met while building it. Route each one:

- **In the branch**, then **Fixed**: a small or medium defect or cleanup in the ticket's area, or something the change
  made stale, in any file. On work the risk rule calls low-risk, only where that rule still allows it. Name edits on
  the rule's excluded paths under Merge Danger when the pull request opens.
- **On the sibling ticket**, then **Filed**: an open ticket owns it. Comment there; this needs no one's leave.
- **A new issue**, then **Filed**: a flaky test outside the change, a large feature, new tooling or infrastructure, an
  API contract change, or work that must wait for a deploy or another merge. File it for triage, as
  `docs/agents/issue-tracker.md` and `docs/agents/triage-labels.md` describe.
- **Proposed**, defaulting to drop: you doubt it is a real problem. Ask in one line.

Steps only the user can take (a secret, a remote migration, a check on a device) are not follow-ups: they go under
**Your steps** in the report. A question the repo's docs settle, such as whether a check `AGENTS.md` names applies, is
yours: settle it from the docs, and run the check when it applies.

#### The report

Report every finding and follow-up as one table, a row each, findings in review order, then follow-ups as F1, F2…:

| # | Kind | Finding | Outcome |
|---|---|---|---|
| S1 | Hard | **CODING_STANDARDS.md**: `orders/api.ts` types the response as `any`, which the standards forbid. | Fixed: typed as `OrderResponse`. |
| S2 | Judgement | **Data Clumps**: `price`, `currency` and `taxRate` travel together through four functions in `checkout/`. | Proposed: a `Money` type across four signatures. Fixing: one type for three values used only here. Leaving: three parameters stay in step by hand. |
| S3 | Judgement | **Mysterious Name**: `checkout/cart.ts` names the discounted subtotal `tmp2`, which hides what it holds. | Fixed: renamed `discountedSubtotal`. |
| P1 | Hard | The spec rejects refunds after 30 days; `refunds.ts` accepts them. | Fixed: `refunds.ts` rejects them. |
| F1 | Follow-up | `invoices/pdf.ts` still formats prices by hand, which the change made stale. | Fixed: uses `formatPrice`. |

Write each row so someone who has seen neither the diff nor the review can decide on it: what is wrong, where (file
and function), and why it matters. Lead each Standards finding with the rule it breaks in bold: the hard check, the
standard's file or the smell, so findings can be counted by rule across reviews. Name the code rather than quoting it. Each outcome starts with **Fixed**, saying
what changed, **Proposed**, **Disputed** or **Filed**, with the link. Under the table, write "No follow-ups" when
there are none, then the **Your steps** list, "None" when it is empty.

## Why two axes

A change can pass one axis and fail the other:

- Code that follows every standard but implements the wrong thing → **Standards pass, Spec fail.**
- Code that does exactly what the issue asked but breaks the project's conventions → **Spec pass, Standards fail.**

Reporting them separately stops one axis from masking the other.

# AGENTS.md — operating this roadmap as an agent

A stable contract for any AI agent to **read and update** the roadmap with no
backend and no API keys. The truth is plain markdown in git; you read the
markdown/JSON and write through the CLI or by editing files. This file is the
agent-agnostic entry point; `CLAUDE.md` adds Claude-Code-specific notes.

> **In a repository with a `.shared/` folder**, read `.shared/AGENTS.md`
> first — its house rules apply to every change — and `CLAUDE.md` for the repository's own notes
> and local deviations. A copy of this file without `.shared/` beside it has neither.

## The one rule

> **Write through to git/markdown. Never introduce a second source of truth.**

If a change would need a separate database (comments, assignees, realtime state),
it's the wrong shape — use a GitHub primitive instead (see below).

## Where things live

- **Per-project roadmap** → `roadmap/*.md` in each source repo — the truth. One
  markdown file per item (a *puck*) with YAML frontmatter. Spec: `CONVENTION.md`.
- **This repo (aggregator)** → harvests those into `data/roadmap.json`
  (machine-readable) + `ROADMAP.md` (digest). **Generated — never hand-edit.**

## Reading

`data/roadmap.json` = `{ generatedAt, config, statuses, counts, total, sources[],
items[] }`. Each item: `{ id, repo, slug, title, status, tags[], updated, created,
target, issue, issueState, order, depends[], blockedBy[], blocks[], parent,
parentRef, children[], progress, signals[], sourceUrl, … }`.

- `signals[]` — drift flags (`stale` / `issue-closed` / `issue-open` /
  `target-passed` / `parent-missing` / `parent-cycle` / `depends-missing` /
  `dependency-cycle` / `slug-duplicate` / `rollup-open` / `rollup-done`): the declared
  status disagrees with reality. The last two compare a parent's own status against its
  parts — done with something still open, or every part settled and the parent not.
  `slug-duplicate` means `foo.md` and `foo/README.md` both exist: the flat file is read,
  the folder is ignored (`shadowed[]`), and one of them should go.
- `blockedBy[]` — everything from `depends` that isn't settled yet, as ids;
  a reference that resolves to nothing stays **as written**, because an unknown
  blocker is not a finished one. **Empty = unblocked**, and a settled puck's is
  always empty. `blocks[]` is the exact mirror (x blocks y ⇔ y is blocked by x),
  derived too; `missingDepends[]` lists the references that resolved to nothing.
- `parent` — the parent as *written* (`slug`, or `owner/repo#slug`); `parentRef` is
  it resolved to an id, or `null` when it doesn't resolve. `children[]` and
  `progress` (`{done,total}`) are derived from the children's `parent:` lines —
  a puck with children **is** the parent.

**"What should I work on?"** — unblocked active pucks:

```bash
node -e "const d=require('./data/roadmap.json'); \
console.log(d.items.filter(i=>['now','next'].includes(i.status) && !(i.blockedBy||[]).length && !(i.children||[]).length).map(i=>i.id).join('\n'))"
```

**"What needs attention?"** — items where `signals.length > 0`.

## Query grammar

The board reads the same query language, so you can answer with a **link** instead
of a list: `<board-url>/?q=<query>`. Terms are ANDed; values inside one term are
ORed; `-` negates.

```
status:now,next        field match — a value list means "or"
-status:done           negation
repo:pia-terminal      short name, owner/name or display name all work
tag:ui  label:ui       tags (aliases: label, labels, tags)
agent:backend          discipline routing (alias: discipline)
owner:tor2dbear        the owner field (owner:@tor2dbear works too)
priority:high          urgent | high | medium | low
issue:42               the linked issue number
target:<=2026-11-30    the horizon (updated/created take the same operators)
parent:auth            the parent — slug, id or owner/repo#slug (aliases: etapp, epic)
"grep context"         free text over title, body, tags and repo name — a quoted
                       token is always text, so "status: now" searches for those words
has:priority           the field is set at all; -has:priority is "no priority"
```

`has:<field>` asks only whether a puck carries the field, and takes any field name
above (aliases included). It is the one way to name an *absence* — `-has:priority` is
"no priority", `-has:agent` is the unrouted queue, `-has:target` is everything without
a horizon — because there is no value to write on the left of a `:` for something that
isn't there, and listing every real value instead breaks the moment a new one appears.
The board's column menu uses it to hide the "No …" bucket. One field per term, and it
negates like everything else.

`is:` is the namespace for states that are **derived**, not stored — giving each a
field of its own would invent a second truth:

| Term | True when |
|---|---|
| `is:ready` | `status` is `now`/`next`, `blockedBy` is empty, **and** it has no children — a parent is not work you pick up |
| `is:blocked` | `blockedBy` is non-empty |
| `is:blocking` | `blocks` is non-empty — something unfinished waits on this puck |
| `is:flagged` | the puck has any drift signal |
| `is:stale` | its signals include `stale` |
| `is:adapted` | the source isn't native pucks |
| `is:done` | `done` **or** `cancelled` (the archive) |
| `is:parent` | the puck has children — it *is* a parent (`is:etapp` is the old name, still accepted) |
| `is:member` | it has a resolved `parentRef` — it sits in a parent (this, not `has:parent`, is what the parent columns bucket on: a `parent:` that resolves to nothing is not membership) |
| `is:standalone` | neither a parent nor children: in no tree (`is:orphan` is the old name, still accepted) |

The board's own views are just queries — `Ready` is `is:ready`, `Needs attention`
is `is:flagged` — so anything a view shows, a query can name.

URL parameters: `?q=` is the filter, `?view=` names a built-in view (`all`/`ready`/
`inbox`/`parents`/`standalone`/`attention` — `etapps` still resolves), `?group=` the column field, `?layout=`
board or list, `?sort=` the ordering, `?done=1` shows the archive, `?empty=0` hides
empty columns, `?collapsed=` folds groups shut in the list layout (a comma-separated
list of group keys, URL-encoded, sorted; the keys belong to whatever `?group=` is
set to and are dropped when it changes), and `#<repo>/<slug>` opens one puck. They
compose:
`?q=agent:backend+repo:pia-terminal&view=ready&group=target`.

**Saved views** are the same parameters, named, in `board.config.json` — the board
lists them in its sidebar and can create, update, rename, duplicate and remove them,
every one of those a commit to that file. That file is configuration, not truth, so
this adds no second source; the pucks remain the only data. Editing it by hand is a
first-class path, not a fallback — reordering the list is only done that way:

```jsonc
{ "views": [
  { "name": "This month", "q": "target:<=2026-11-30 -status:done", "group": "target", "sort": "target" },
  { "name": "Ready for AI", "q": "is:ready agent:backend" }
] }
```

## Writing

**Before creating a puck, check that it is one.**

> **A puck is a promise about the future.** If nobody could ever pick it up —
> because it is already done — it is not a puck.

Fixed a bug in the session you are in? No puck: the commit message and a code
comment carry the reasoning to the readers who will actually meet it. Found
something you are *not* fixing now? That is a puck (`inbox` or `later`), and it is
the reason the roadmap exists. Full rule and the three cases: `CONVENTION.md`.

This is aimed at agents specifically, because the pull is strongest here: a puck
written straight to `done` documents work nobody has to plan, on the surface people
read to decide what to do next. Twelve of them accumulated on this board before the
rule was written down.

Do the writing **in the source repo**, via the CLI (it bumps `updated` for you) —
never in the generated files here:

```bash
roadmap new "Title" --tags area     # new puck (inbox)
roadmap start|next|later|done <slug> # move status
roadmap tag <slug> +a -b            # edit tags
roadmap issue <slug> 42             # link a working issue
roadmap owner <slug> <handle>       # set owner (--clear to remove)
roadmap priority <slug> <level>     # urgent|high|medium|low (--clear to remove)
roadmap target <slug> 2026-11       # horizon: a date, or a month = its last day
roadmap move <slug> --before <slug> # manual rank within the status column
roadmap renumber [--status now]     # tidy order back to 10, 20, 30 …
roadmap parent <slug> <parent-slug>  # put it in a parent (--clear to take it out)
roadmap depends <slug> +a -b        # edit blockers (--clear to remove all)
roadmap agent <slug> <discipline>   # route to a discipline agent (--clear to remove)
roadmap list [--status now]         # overview
```

Or edit `roadmap/<slug>.md` directly — the `install-hook` pre-commit hook bumps
`updated` on hand edits too. Then commit; the aggregator re-harvests on schedule.

## Dependencies

Declare `depends: [<ref>, …]` — a slug in the same repo, or `owner/repo#slug`
anywhere on the board. The harvester resolves it into `blockedBy[]` (the blockers
not yet settled — **empty = ready**) and the reverse edge `blocks[]`. Only
`depends:` is authored: a `blocks:` field could disagree with it.

```bash
roadmap depends <slug> +deploy-simplification +tor2dbear/pia-terminal#vfs
roadmap depends <slug> -deploy-simplification      # or --clear for all
```

`auth` and `you/repo#auth`, written from inside `you/repo`, are the **same
reference** and count as one blocker — not two. The same holds for `parent`. The board
and the harvester always know which repo a puck is in; the CLI knows it from `repo:` in
`roadmap/README.md` (or `--repo` / `ROADMAP_REPO`), and without it treats every
qualified reference as another repo's.

A reference that resolves to nothing is flagged `depends-missing` **and keeps
blocking** — otherwise the board would call the puck ready while its author thinks
it is blocked. A loop flags `dependency-cycle` on every puck in it: no single link
can be cut to fix it, so a human decides which edge is wrong. A puck that depends on
itself is that same error with one node, kept and flagged the same way.

## Parents (the level above)

`parent: <slug>` (or `owner/repo#slug`) puts a puck in a parent. Only the child
stores anything — the parent is just the puck being pointed at, and its
`children[]`/`progress` are derived at harvest. So there is no epic record to create,
nothing to keep in sync, and a whole parent of work is `?q=parent:<slug>`.

A `parent:` that names nothing, or that closes a loop, is flagged
(`parent-missing` / `parent-cycle`) and ignored — never silently repaired.

## Closing gaps the right way (GitHub primitives, not new stores)

- **Discussion** → the linked `issue:` (GitHub comments/notifications).
- **Ownership** → an `owner:` frontmatter field, not an assignee database.
- **Permissions** → git/PR review; a write is a commit.

## Invariants — don't break these

- Never hand-edit `data/roadmap.json`, `data/roadmap.js`, `ROADMAP.md`.
- Never add a second source of truth.
- The hierarchy points **up only**: a child names its `parent`. Never write a
  `children:` field — it's derived, and a stored copy could disagree. Same for
  dependencies: only the blocked puck writes `depends:`; `blocks` is derived.
- Four orthogonal axes, never conflated: `status` = which column (`inbox →
  now/next/later → done`), `order` = the place in it (manual rank, lower first,
  unset sinks to the bottom), `priority` = how much it matters (a label to filter
  and sort by, not the default ordering), `target` = roughly when in the calendar
  (a horizon, not a deadline). `CONVENTION.md` has the table.

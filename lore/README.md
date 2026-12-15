# lore/

How this project's knowledge is kept, for people and coding agents alike. Start at [INDEX.md](INDEX.md). [MAP.md](MAP.md) shows how the docs connect.

| Folder | One file per… | Holds |
|---|---|---|
| `components/` | module or system | what it's for, how it works, its boundaries, its key files |
| `decisions/` | decision | what we chose, why, and what we rejected |
| `concepts/` | domain term | what the word means here, and other names people use for it |
| `features/` | feature the team wants | why, what it includes, its stage (planned, building, shipped) and progress. [ROADMAP.md](ROADMAP.md) is generated from these |
| `log/` | task or session | dated working notes and plans: history, never a source of truth |

`config.json` (optional) can add more types, like runbooks, and leave paths out of coverage.

## Status

- `draft`: written but not reviewed. Check it against the code before relying on it.
- `canon`: reviewed and accepted by a person. Binding until something supersedes it.
- `superseded`: replaced or abandoned. Kept for history only.

Only a person promotes a doc to `canon` (`lore promote <ref>`). To change a canon decision, write a new one and run `lore supersede <old> --by <new>`.

## Staying current

Each doc lists the `code:` it describes. `lore lint` flags a doc as **stale** when that code changes in a commit that doesn't touch the doc. After checking a stale doc against the code, fix it if needed and run `lore verify <ref>`.

## Commands

```
lore find <words>            # look before you create
lore which <file>            # the docs that describe a file
lore new <type> <slug>       # component, decision, concept or log
lore lint                    # broken links, missing code, stale docs, coverage
lore verify <ref>            # "I checked this against the code just now"
lore review                  # drafts waiting for review, stale docs
lore promote <ref>           # accept a draft as canon
lore graph --html            # the map as a page, stale docs marked
lore index                   # regenerate INDEX.md and MAP.md
```

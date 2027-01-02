# Tidemark

A small Markdown linter, written from scratch in JavaScript. It checks a
handful of style rules, reports each problem with its file and line, and fixes
the ones it safely can.

> **Status: in development.** Basic linting and `--fix` work and are ready to
> try. This README describes the planned v1 from the
> [PRD](markdown-lint-prd.md), and [some of it](#not-working-yet) isn't built
> yet. Progress is tracked on the
> [project board](https://github.com/users/stephennmiller/projects/5) and in
> the [Tidemark v1 milestone](../../milestone/1).

## Usage

```sh
node bin/tidemark.js "docs/**/*.md"
node bin/tidemark.js --fix docs/
```

A directory argument means every `*.md` file under it, except hidden files and
anything in hidden folders such as `.github`. A file named twice, or through a
symlink, is linted once. Each problem prints as one line, sorted by file, then
line, then column:

```text
docs/guide.md:12:41 trailing-space Line ends in spaces or tabs
```

| Option            | What it does                                        |
| ----------------- | --------------------------------------------------- |
| `--fix`           | Fix what can be fixed, then report what remains     |
| `--format json`   | Print the problems as one JSON array                |
| `--rule <id>`     | Run only this rule; repeat it for more than one     |
| `--list-rules`    | List every rule and whether it can be fixed         |
| `--config <file>` | Read settings from this file, not `.tidemark.json`  |

Exit status is `0` when no problems remain, `1` when some do, and `2` for a
usage error such as an unknown option, an unknown rule, a bad config file or
an argument that matches no files. It is also `2` when a file or folder can't
be read: an unreadable file is skipped and the others are still linted, while a
folder that can't be listed stops the run. With `--fix`, a file that can't be
written, or that isn't valid UTF-8, is left as it was and also makes it `2`.

## Rules

| Rule                | Fixable | Checks that                                  |
| ------------------- | ------- | -------------------------------------------- |
| `heading-increment` |         | headings go down one level at a time         |
| `first-heading-h1`  |         | the first heading is level 1                 |
| `trailing-space`    | yes     | no line ends in spaces or tabs               |
| `line-length`       |         | no line is longer than `lineLength` (80)     |
| `list-marker`       | yes     | every bullet uses the same marker            |
| `fence-language`    |         | every code fence names its language          |
| `blank-lines`       | yes     | there are no double blank lines, and the     |
|                     |         | file ends with exactly one newline           |

Headings, code and lines whose only long word is a URL are exempt from
`line-length`.

## Configuration

Every rule is on by default. A `.tidemark.json` in the current directory
overrides the defaults:

```json
{ "rules": { "line-length": false }, "lineLength": 100 }
```

## Not working yet

- **Options:** `--fix` is the only one so far. The others in the table above
  stop with an "Unknown option" error.
- **Configuration:** `.tidemark.json` is ignored, so every rule runs and the
  line limit is always 80. Expect many `line-length` problems in files that
  don't wrap their lines.
- **Code fences that open on a list item's own line**, such as `` - ```sh ``,
  aren't recognized. `fence-language` reports their closing line as a fence
  with no language, and `--fix` can change list markers and remove blank lines
  in the code inside them.
- **HTML blocks and front matter**, such as a `<pre>` block, an HTML comment or
  YAML between `---` lines at the top of a file, are read as Markdown. A `- a`
  line in them counts as a list item, so it can set the marker for the whole
  file, and `--fix` can change its marker.
- **Windows:** the tests don't pass there yet.

`--fix` edits files in place, so try it on a copy or on files committed to Git.

## Development

Tidemark needs Node.js 22 and has no runtime dependencies.

```sh
npm test
```

Two more checks run on every pull request. Run `npm install` once to get their
tools:

```sh
npm run knip        # unused files, exports and dependencies
npm run complexity  # functions with more than 20 paths through them
```

`main` is protected: every change goes through a pull request with one
approving review.

The code is split into four layers, each depending only on the ones before it:

- `src/parse.js` reads a file into lines, each tagged with its kind.
- `src/engine.js` runs the enabled rules and sorts their problems.
- `src/rules/` holds one file per rule.
- `src/config.js`, `src/files.js`, `src/report.js` and `bin/tidemark.js` load
  settings, find the files to lint, format the output and run the CLI.

## Planning

The work is planned with [taskgraph](https://www.npmjs.com/package/taskgraph-ai)
(`npm install -g taskgraph-ai`). Tasks live in `.taskgraph/tasks/tasks.json`,
and each task is a GitHub issue.

After cloning, run this once so Git merges `tasks.json` task by task. Without
it, two branches that both change tasks conflict line by line:

```sh
taskgraph init --merge-driver
```

Day to day:

```sh
taskgraph next                          # what to work on now
taskgraph set-status 3 in-progress      # update a task
taskgraph github push --include-details # sync the issues
```

- Change task titles, descriptions, assignees and priorities with taskgraph,
  not on GitHub: a push overwrites them.
- Always push with `--include-details`. Without it the issues lose their
  implementation notes.
- Keep the `taskgraph:*` labels on the issues. taskgraph uses them to find and
  sync its issues.

## License

[MIT](LICENSE)

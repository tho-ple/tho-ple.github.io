# tho-ple.github.io

The page at [tho-ple.github.io](https://tho-ple.github.io/): everything I build, as a Game of Life world.
Every colony is a project drawn as a real Life pattern. The faster it beats, the more recently I worked on it.

| I want to | Do this |
|---|---|
| See it here, private projects included | double-click `open-site.bat` |
| Put a repo on the page | `node site.mjs add tho-ple/my-thing`, then check its text and kind in `projects.json` |
| Refresh a screenshot | `node site.mjs shot na-schau-ma`, then commit |
| Show something only on this PC | the same with `--local`, or edit `projects.local.json` (never committed) |
| Find public repos I forgot | `node site.mjs scan` |
| Note what comes next | add `"next": "…"` to a project |

A project needs `id`, `name`, `kind`, `pattern` (from `site/patterns.js`), `text` and either `repo` or `touched`
(a date). Optional: `open` (a link to try it), `openLabel`, `path` (a folder inside the repo), `shot` (a screenshot in `site/shots/`).

A GitHub Action looks up the commits every six hours and puts dates and weekly counts on the `activity` branch, where
the page reads them. Commit messages are shown only in the local view.

The other folders are separate small apps.

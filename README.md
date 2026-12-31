# Course evaluation form filler

A Playwright script that fills in the course evaluation forms on the UIT student portal.

> **Warning:** the `all` command really submits the forms. A submitted evaluation cannot be undone or changed from this script.
> Ratings are picked at random using the percentages in `ratings.mjs`, so check them before you use it.

## Install

You need Node.js 20 or newer and Google Chrome.

```
npm install
```

Copy `courses.example.json` to `courses.json` and `answers.example.json` to `answers.json`, then write your own answers.

- `courses.json` is used by `all`. Each key must be the course name exactly as the portal shows it. `type` is `normal`, `good` or `poor`.
- `answers.json` is used by `fill`.

## Run

```
node fill.mjs https://eduboard.uit.edu/StudentPortal/Survey/1
```

Chrome opens. Log in there yourself, then type a command in the terminal:

| Command | What it does |
| --- | --- |
| `check` | Describes the open form and changes nothing |
| `fill` | Fills the open form, mostly satisfied. Does not submit |
| `fill good` / `fill poor` | The same, for a good or a poor course |
| `all` | Opens, fills and **submits** every course not yet submitted |
| `quit` | Closes the browser and ends the script |

To stop it while `all` is running, press `Ctrl+C` in the terminal. Forms already submitted stay submitted.

## Private files

`chrome-profile/` holds your login session, and `results.json` holds the answers you submitted. Both are in `.gitignore`. Do not share them.

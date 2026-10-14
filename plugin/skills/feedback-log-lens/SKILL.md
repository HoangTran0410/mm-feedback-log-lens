---
name: feedback-log-lens
description: Investigate MoMo app feedback logs — the log file downloaded from adminapp.momocdn.net/utilities/feedback/detail (named like `<id>_<time>_log.yml` / .txt, lines like "2026-10-14 08:29:03:859 GMT+07:00 INFO [Module: …] …") — to find the cause of a bug that a dev / QC describes. Use when the user gives a feedback log file or a feedback detail link, or asks why a feature / screen / card did not show, failed or was slow in that log ("điều tra log feedback", "vì sao không hiển thị", "tìm lỗi trong log").
argument-hint: "[log-file] [bug description]"
allowed-tools: Bash(node ${CLAUDE_SKILL_DIR}/scripts/fll.js *)
---

# Feedback Log Lens — investigate one feedback

`scripts/fll.js` (next to this file) is the engine of the Feedback Log Lens browser extension, run with node on
the log file. It pairs HTTP requests with responses (even when the response is logged first), splits app
launches, labels noise error groups, produces ✓ / ✗ / ? check lines, and traces an appId / featureCode through
each layer. grep cannot redo those; plain text search works either way (`search` or grep).

## Inputs

- **The log file.** The user downloads it with the download button on the feedback detail page. If you only
  have a link, ask for the file — the page needs login + internal network; do NOT fetch the link (the HTML is empty).
- **The bug to find** (which screen, what action, what was seen, when). If missing, ask before digging.

## Run

Script path: `scripts/fll.js` inside this skill's folder — in Claude Code that is
`${CLAUDE_SKILL_DIR}/scripts/fll.js`; elsewhere (Codex…) use the folder this SKILL.md lives in. Needs only node.

```bash
node <skill-folder>/scripts/fll.js <log-file> '{"cmd":"snapshot"}' '{"cmd":"search","q":"timeout|B07"}'
```

One JSON line per command; several commands per call. `help` lists commands. Line numbers in and out = line
numbers in the file (same as `grep -n`).

| Command | Use |
| --- | --- |
| `snapshot` | first: device, app version, ✗ / ? checks with evidence lines, what this log cannot answer |
| `search {q, regex?, levels?, modules?, flows?, from?, to?, limit?, offset?, group?}` | search raw lines; many hits come with `patterns` (common / rare); `group:true` = every line shape, paged |
| `lines {at, before?, after?, full?}` \| `{from, to}` | read a range; `full:true` = untruncated |
| `flows {q?}` | `[Flow: …]` flows with line range, time, E / W counts |
| `trace {q}` | "why didn't X show": appId / featureCode through bundle → container → tracker → HTTP; a layer with 0 lines is where to look |
| `http {bad?: false, q?}` | paired HTTP calls (default: abnormal only) |
| `groups {level?, q?, noise?}` | identical ERROR / WARNING lines grouped |
| `timeline {kinds?, limit?}` | last milestones: launches, taps, screens, silent gaps, errors |
| `overview` | all of the above in one (long) — only when you have no lead |

Each reply is capped at 12,000 chars by default (`budget`, max 20,000). A reply starting with a `warning`
"⚠ CHƯA ĐỦ" (not complete) has hidden rows: do NOT conclude "not present" from it — narrow, use `offset`, or
`group:true`. The file is plain text: grep / rg / reading it directly also works. Tool output is in Vietnamese.

## Method

1. The bug description is the GOAL. Pull keywords (screen, button, feature, error code, API, appId, time) and
   `search` / `trace` right away. `snapshot` for device, app version, sessions.
2. Logs hold dozens of unrelated errors: only conclude on errors with evidence tied to the goal (same screen /
   action / API, near the send time); lump the rest into one "not seen related" line.
3. Pre-computed analysis (snapshot, trace, http, groups, timeline) comes from hand-written rules covering a few
   flows — it is a hypothesis until you read the line itself with `lines`. No ✗ ≠ no error; to say "the log has no
   X", a search for X must return 0 lines.
4. Line order is NOT time order (the logger writes in batches) — compare timestamps, not line numbers. Times are GMT+7.

## Report

Answer in the user's language (usually Vietnamese).

- **What the log shows** — each point with line numbers.
- **What is inferred** — separate, labelled as inference.
- **What the log cannot answer** — e.g. no BE response body, no render line.
- The log is real user data: quote only what is needed, never whole payloads / tokens / phone numbers; never copy
  the log file into a repo.

# Before and after screenshots

A **pair** is two captures of the same view of the running app: one at the merge base, one from the working tree, alike in everything but the change. A reviewer reads a pair as evidence, so both halves are real captures, taken with `scripts/screenshot.mjs` from this skill's folder. It needs Node 20+ and Chrome, and installs nothing.

## 1. Name the views

From the diff, list each view where the change is visible. For each, note its route, the state it has to be in (a tab selected, a dialog open), and a CSS selector for the smallest container that holds the whole change and exists on both sides. The two images share the width of a PR description, so a whole page shrinks to a thumbnail; the tight crop keeps the change readable.

Done when every visible change in the diff belongs to a listed view. If the list is empty, tell the user there is no UI change to show and skip the rest.

## 2. Serve both sides

- **After**: the app running from the working tree.
- **Before**: the app at the merge base, running on a second port. Check it out into a worktree outside the repo (`git worktree add <dir> $(git merge-base HEAD <base branch>)`), copy in the untracked env files the app needs, then install and start it. A deployment of the base branch also serves, when it shows the same data.

The working tree may hold uncommitted work, so the before always comes from the worktree and the working tree stays as it is.

Done when both URLs serve the view.

## 3. Capture each pair

```bash
node <skill-dir>/scripts/screenshot.mjs <before url> --select '<selector>' --out <dir>/<view>-before.png
node <skill-dir>/scripts/screenshot.mjs <after url> --select '<selector>' --out <dir>/<view>-after.png
```

Give both halves the same options and write them to a folder outside the repo, so the commit stays clean. `--eval` reaches a state that takes a click, `--dark` and `--width` set the theme and viewport; `--help` lists the rest.

Then open both PNGs. Done when they show the same view, state and data, and the change is the only difference. Two identical images mean the capture missed the change.

## 4. Add the table

The last section of the body, one row per pair:

```text
## Screenshots

| Before | After |
| --- | --- |
| <view>-before.png | <view>-after.png |
```

A PR body can't embed a local file, so each cell names its PNG as a placeholder. Tell the user the folder, so they can replace each name with its image by dragging the file into the description on GitHub.

## 5. Clean up

Stop the servers you started and remove the worktree (`git worktree remove <dir>`).

## When a side can't be captured

A login the script can't get past, a base that won't build, data that only exists in production: tell the user which side is blocked and why, and offer the description without the section. They can point you at a reachable URL or add their own screenshots.

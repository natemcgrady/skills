---
name: pull-request-description
description: >-
  Generate a pull request description, following the repo's pull request template when it has one. Use this whenever the user asks to write, generate, or fill in a PR description — even if they just say 'write the PR body' or 'summarize this branch for review.' Also covers adding a table of before and after screenshots for a UI change, which happens only when the user asks for one.
---

# Pull Request Description

## Check for a pull request template

Before writing anything, look for a pull request template in the repo:

```bash
git ls-files | grep -i pull_request_template
```

If there is one, the body follows it: keep its headings and order, and fill in each section. If there isn't, use the body template below.

Take the format from that file or from this guide, never from past pull requests or commit messages.

## Title

Write the title as a conventional commit: `type(scope): <short description of the changes>`, e.g. `feat(api): add retry logic to webhook deliveries`.

In a monorepo, the scope is the app or package name, e.g. `fix(web): stop duplicate form submissions`.

## Body template

```text
## Summary

<summary of the changes>

## Changes

- <change 1>
- <change 2>
- <change 3>
```

## What to include

The reader is a reviewer who wants to understand the PR in under a minute. Every sentence should earn its place:

- Be extremely concise and to the point — easy to skim, easy to understand.
- Only include changes that are high impact or important. Skip refactors, cleanups, and mechanical changes (renames, formatting, version bumps) unless they're the point of the PR.

## Full output example

Unless the repo has a pull request template (see above), the output should look exactly like this — same structure, same headings, nothing added. The Screenshots section is there only when the user asked for before and after screenshots (see below); without that request the output ends after Changes:

```text
fix(web): stop duplicate form submissions

## Summary

Prevent users from accidentally submitting a form twice by disabling the submit button while the request is in flight.

## Changes

- Disable submit button during submission
- Add debounce to form submit handler

## Screenshots

| Before | After |
| --- | --- |
| form-before.png | form-after.png |
```

## Before and after screenshots

Opt-in: only when the user specifically asks for before and after screenshots, and the PR changes UI. A UI change on its own gets the standard description — the captures take real work and most reviews don't need them.

When asked, follow [`references/screenshots.md`](references/screenshots.md): it captures the changed UI on the running app, at the merge base and on this branch, and adds each pair to the body as a table.

## After sharing the description

Immediately commit the changes unless the user explicitly tells you otherwise; do not ask for confirmation. Use the PR description as the commit message (title as the subject line, body below it, without the screenshots section). Only commit — never push. Pushing is the user's call to make separately.

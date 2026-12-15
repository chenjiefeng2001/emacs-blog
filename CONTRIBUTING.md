# Contributing

Thanks for stopping by. This repository is a personal knowledge-environment
prototype, but issues and suggestions are welcome.

## Setup

Requirements: Node.js 22 (see `.nvmrc`) and npm.

```bash
npm install
npm run dev
```

`npm run dev` serves the site at `http://localhost:5173/emacs-blog/` with
unpublished drafts included locally.

## Before opening a pull request

Run the same checks CI runs:

```bash
npm run typecheck
npm test
npm run build
```

## Content

- Articles and notes live under `content/` (Markdown and Org).
- `published: false` marks a draft; drafts are excluded from production
  builds.
- Keep commit messages imperative and explain the user-visible change.

## Reporting issues

Please include the browser and operating system, the exact key sequence or
command you ran, and what the echo area or `*Messages*` buffer showed. In this
project a silent failure is a bug: wrong-mode and missing-item commands are
expected to explain themselves.

## License

By contributing you agree that your contribution is licensed under the MIT
License (see `LICENSE`). Sample content is published by the author; please do
not add content you do not have the right to publish.

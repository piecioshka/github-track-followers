# github-track-followers

[![cli-available](https://badgen.net/static/cli/available/?icon=terminal)](#cli)
[![node version](https://img.shields.io/node/v/github-track-followers.svg)](https://www.npmjs.com/package/github-track-followers)
[![npm version](https://badge.fury.io/js/github-track-followers.svg)](https://badge.fury.io/js/github-track-followers)
[![downloads count](https://img.shields.io/npm/dt/github-track-followers.svg)](https://www.npmjs.com/package/github-track-followers)
[![size](https://packagephobia.com/badge?p=github-track-followers)](https://packagephobia.com/result?p=github-track-followers)
[![license](https://img.shields.io/npm/l/github-track-followers.svg)](https://piecioshka.mit-license.org)
[![github-ci](https://github.com/piecioshka/github-track-followers/actions/workflows/ci.yml/badge.svg)](https://github.com/piecioshka/github-track-followers/actions/workflows/ci.yml)
![typescript](https://img.shields.io/badge/built%20with-TypeScript-3178c6.svg)

🔨 CLI to display GitHub profile followers

![](demo/github-track-followers.gif)

## CLI

Installation:

```bash
npm install -g github-track-followers
```

```bash
github-track-followers -u <username> [-f <format>]
```

## Examples

### ➡️ Use case: Display whole list of followers

```bash
github-track-followers -u piecioshka
```

```plaintext
piecioshka's GitHub profile followers (268):

- a-dabrowski
- aarek
- adam-sokolowski
- ...
```

### ➡️ Use case: Use JSON format

```bash
github-track-followers -u piecioshka -f json
```

```json
[
    { "login": "a-dabrowski" },
    { "login": "aarek" },
    { "login": "adam-sokolowski" },
    // ...
]
```

### ➡️ Use case: Authenticate with a GitHub token

Without a token GitHub allows 60 requests per hour per IP address, and every
100 followers cost one request. Set `GITHUB_TOKEN` to send it as
`Authorization: Bearer <token>` and raise the limit to 5000 requests per hour.
The token is never printed in logs or error messages.

```bash
GITHUB_TOKEN=<token> github-track-followers -u piecioshka
```

With [GitHub CLI](https://cli.github.com) installed:

```bash
GITHUB_TOKEN=$(gh auth token) github-track-followers -u piecioshka
```

### ➡️ Use case: Enter to debug mode (eg. display requests)

```bash
DEBUG="*" github-track-followers -u piecioshka
```

## Troubleshooting

<details>
<summary>ERROR: Try to display followers of user who is not exists</summary>

```bash
github-track-followers -u not-found-username-iu1h23j

Not Found
```

_Solution_: maybe you have typo?

</details>

<details>
<summary>ERROR: Too many requests per hour from one IP address</summary>

```bash
github-track-followers -u piecioshka

GitHub API rate limit exceeded. Limit resets at 2026-12-01 18:45 UTC. Set GITHUB_TOKEN to raise the limit from 60 to 5000 requests per hour.
```

_Solution_: wait until the reset time or set `GITHUB_TOKEN` (see above).

</details>

## License

[The MIT License](https://piecioshka.mit-license.org) @ 2026

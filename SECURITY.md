# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 1.x     | Yes       |

## Reporting a vulnerability

Please do **not** open a public issue for security problems.

Report them privately through GitHub's
[private vulnerability reporting](https://github.com/hungpt99-dev/n8n-nodes-video-maker/security/advisories/new)
or by email to clackken.vni@gmail.com.

Include:

- A description of the issue and its impact.
- Steps to reproduce (a minimal workflow or command is ideal).
- The version of the node, n8n, Node.js, and FFmpeg you used.
- Any suggested fix.

You can expect an acknowledgement within 72 hours and a status update within
7 days. Once a fix is released we will credit you in the changelog unless you
ask to stay anonymous.

## Scope

In scope: the node source in `nodes/` and `lib/`, the shipped workflow
templates, and the locale files.

Out of scope: vulnerabilities in n8n itself, in FFmpeg, or in third-party
services the templates connect to. Please report those upstream.

## Handling secrets

Never paste real API keys, tokens or credentials into issues, workflow
templates or commits. The workflow templates use placeholder values on
purpose; replace them in the n8n credentials store, not in the JSON files.

# Security Policy

## Reporting a Vulnerability

Please do not open public issues for security vulnerabilities.

Send a report with:
1. Affected version/commit
2. Reproduction steps
3. Impact assessment
4. Suggested mitigation (if available)

to: `security@vibeverse.dev`

## Scope

Security reports are especially relevant for:
1. File/path traversal in server routes
2. Untrusted input handling in import/parsing code
3. Resource exhaustion vectors (CPU/memory/file growth)
4. Unsafe command execution paths

## Response Targets

1. Initial acknowledgement: within 5 business days
2. Triage/update: within 10 business days
3. Fix timeline: depends on severity and exploitability

# Engineering workflow

Read the relevant code, tests, local instructions and project notes before editing. Check the working tree and preserve unrelated changes. Confirm assumptions against current code.

- Define the observable outcome. For risky changes, identify failure modes and a rollback path.
- For a bug, reproduce it and add a failing regression check when feasible. Implement one behavior at a time through the public interface.
- Reuse existing patterns. Remove unnecessary abstractions, duplication and unrelated edits from your diff.
- Run focused checks first, then relevant build, lint and test commands. For UI changes, exercise the main flow and an error case at mobile and desktop widths when possible.
- Review the final diff for correctness, permissions, sensitive data and compatibility. Report checks actually run and any gaps.

## Project knowledge

Keep durable decisions near the code in existing project docs. If there is no suitable home, use docs/decisions.md when a significant tradeoff first arises. Record the date, decision, rationale, affected paths and verification. Mark superseded guidance and link related notes. Keep secrets, personal data and chat transcripts out of project files.

## Mishriki Cloud

Treat this repository as a public showcase. Read the relevant architecture and security notes in docs/ before changing portal/ or integrations/. Keep demo/ on loopback with synthetic fixtures and use no real household data or devices. Run node --test tests/unit.mjs from the root for logic changes. Check affected demo flows separately. Distinguish planned failover from implemented behavior.

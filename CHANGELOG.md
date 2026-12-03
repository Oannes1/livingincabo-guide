# Changelog

Newest first. Append an entry every session.

## 2026-12-03 | Spam filter fix

- `src/lib/spam-protection.ts`: `isGibberish` now checks one word at a time. The old version removed the spaces first and then looked for 5 consonants in a row across the glued text, so ordinary sentences were flagged as spam and the visitor still saw a thank you. Same fix as Mountain Builders commit 5ed5c26.
- Exposure on this site: none. /api/submit and /api/quiz-submit call checkForSpam without checkContent, so the gibberish check never ran.
- Checked with node: normal sentences pass, "HsqYdClynkrkba" is still flagged. Build passes.

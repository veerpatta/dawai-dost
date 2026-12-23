# Dawai Dost: notes for AI agents

This is a student's own project for LEAD Championship 2026. README.md explains it. Keep the code simple enough for the
student to explain, and keep their name and credit as they are.

- The Python version is the main project: `python/app.py` is the screen, `python/dawai_brain.py` is the thinking.
- The website is the same app. A change to a rule goes into both versions, so that they give the same answer.
- README.md links to exact line numbers. When lines move, correct the links.
- Checks: `npm run build` in `website/`, then try the changed step in both versions.
- It never guesses a medicine or a date: when it is not sure, it says so. A merge to `main` goes live.

<!-- BEGIN:dev-workflow -->
## Default development workflow (owner, 23 December 2026)

The default for work on this repository is **Discover → Build → Prove → Release and improve**. The full
method lives in one place, the repository owner's Notion page [AI Software Development Workflow](https://app.notion.com/p/43db9c8fd93181e9ae32dc5a7791b6fe)
(private). Read it when you can reach it; if you can't, say so in one line and follow this summary.
Where the two differ, the rules in this repository win.

- **Discover.** Find the real problem before the asked-for solution, and say so when there is a better one. For a
  meaningful feature compare a simple, a balanced and an ambitious option, recommend one, and write down what
  success and failure look like. Don't widen the approved scope silently.
- **Build.** Reproduce a bug before fixing its root cause. Make the smallest complete change, with its tests and its
  loading, empty, error and recovery states. Decide routine, reversible things yourself.
- **Prove.** Have a reviewer with fresh context check a meaningful change against the original request and the actual
  diff, then fix and recheck. Record each check as passed, failed, blocked or not run. Never call an unrun check
  passed, and say so when no independent review was possible.
- **Release and improve.** Follow this repository's release rules. Check the live result only where that is allowed.
  Turn a repeated mistake into a test or a rule.
- **Scale it to the risk.** Cosmetic: light. Normal: all four steps. Major: more research, a prototype, a separate
  evaluation. Money, personal data, sign-in, permissions and database migrations: the strictest checks here, and the
  owner's authorisation where these rules ask for it.
- **Report** meaningful work briefly: what changed and why this way, improvements noticed, what was independently
  reviewed, checks that passed, what is unverified, ready to merge or not, ready to roll out or not, live status, and
  the next best improvement.

**In this repository:** the checks and limits are the ones listed above.
<!-- END:dev-workflow -->

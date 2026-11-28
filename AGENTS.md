# Agent notes

## Ponytail is on

This repo uses [Ponytail](https://github.com/dietrichgebert/ponytail) to keep changes
small. **Load the `ponytail` skill before writing any code here**, and
`ponytail-review` before you call a change done. Level: `full`.

- "stop ponytail" / "normal mode" switches it off for the session.
- `/ponytail lite|full|ultra` changes the level.
- `/ponytail-audit`, `/ponytail-debt`, `/ponytail-help`, `/ponytail-gain` are the
  other commands (skills under `.agents/skills/`).

Reinstall or update them with:

```bash
npx skills add DietrichGebert/ponytail --skill ponytail --skill ponytail-review --yes
```

## Verifying a change

- Typecheck the app: `cd packages/mobile && npx tsc --noEmit` (CI runs this on every
  push, see `.github/workflows/typecheck.yml`).
- Nothing here has a test runner. Phone-only behaviour (playback, Wi-Fi import) can
  only be verified on a real device — say so instead of claiming it works.

## Things that break the app

- **Uninstalling** the app (or changing the signing key) wipes the user's library.
  Always install a new APK *over* the old one.
- `app.json` and native config changes need a fresh APK; JS-only changes can go out
  with `npm run push` (EAS Update).
- The library is local files only. No paid API, no account, no ads — that's the
  whole point of the project.

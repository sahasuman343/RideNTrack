# Android build lanes

Two GitHub workflows, one codebase. The EAS profile decides the app and the keys.

| Workflow | Runs | EAS profile | expo.dev environment | Approval gate | App |
|---|---|---|---|---|---|
| **Build RideNTrack Dev APK (any branch)** (`build-android-dev-apk.yml`) | manually, any branch | `development-apk` | `development` (dev Supabase) | none | "RideNTrack Dev", `com.ridentrack.app.dev` |
| **Build RideNTrack APK (main, live)** — Preview (`build-android-apk.yml`) | mobile PRs merged to `main` | `preview` | `preview` (live Supabase) | `apk-approval` | "RideNTrack", `com.ridentrack.app` |
| **Build RideNTrack APK (main, live)** — Production (`build-android-apk.yml`) | same `main` run after Preview | `production` | `production` (live Supabase) | `production-approval` | "RideNTrack", `com.ridentrack.app` |

Both workflows use the shared `.github/actions/eas-android-build` composite action, which builds on EAS, downloads the binary, and attaches it to the run's Artifacts.

On `main` (when `mobile/`, `shared/`, `package.json`, `package-lock.json`, or the Android build workflow/action changes):
1. `validate` runs `verify.yml`.
2. `preview` pauses on `apk-approval`, then builds and uploads the `preview` APK for device testing.
3. `production` pauses on `production-approval` in the same workflow run; once approved after testing, it builds the `production` APK (`RideNTrack-v<appVersion>-build.<versionCode>.apk`).
4. `release` tags `mobile-v<appVersion>-build.<versionCode>` and publishes a GitHub Release with the production APK attached.

`mobile/app.config.ts` reads `APP_VARIANT` from `mobile/eas.json`: `development` switches the name,
IDs and deep-link scheme (`ridentrack-dev`) so the dev app installs next to the live one. Supabase
keys are never in the repo; each build reads them from its expo.dev environment.

Other profile: `development` (dev client for `npx expo start`, development environment).

## Notes

- GitHub only shows "Run workflow" for a manual workflow once the file is on the default branch
  (`main`).
- `EXPO_TOKEN` must be set as a Repository secret (for the un-gated dev workflow) and/or in both
  `apk-approval` and `production-approval` GitHub environments.
- First dev build: EAS creates a signing key for `com.ridentrack.app.dev` (accept it). Push
  notifications in the dev app need FCM credentials for that package (`eas credentials`).
- Dev Supabase Auth: add `ridentrack-dev://**` to the redirect URLs.
- Dev database: `deploy-dev-supabase.yml` applies migrations to RideNTrack-dev on pushes that change `supabase/`.
- Play Store release is currently on hold (`build.production.android.buildType` is `"apk"` in `mobile/eas.json`). Switch it back to `"app-bundle"` when enabling Play Store `.aab` submissions.

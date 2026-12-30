@AGENTS.md

## Custom Release Workflow (`main`)

- When the user asks to push to `main`, push the branch normally to `origin main`. Do **not** commit binary installers into `release/` in git (`release/` is gitignored and GitHub rejects files > 100 MB).
- Pushing to `main` automatically triggers [.github/workflows/release-custom.yml](.github/workflows/release-custom.yml), which builds all 3 installers in parallel on GitHub Actions and **overwrites the single rolling `latest` GitHub Release** (updating the `latest` tag, replacing all previous assets with the new 3 files):
  - Windows installer (`.exe`, x64 NSIS)
  - Linux package (`.deb`, x64)
  - Android package (`.apk`, arm64-v8a)
- After pushing to `main`, remind/link the GitHub Actions run and Releases page so the user can download the 3 artifacts once the parallel build finishes.
- If the user explicitly asks to build a local Windows `.exe` on this machine (without Rust/MSVC installed), reuse the installed `t3-resource-monitor.exe` and run `node scripts/build-desktop-artifact.ts --platform win --target nsis --arch x64` with `T3CODE_DESKTOP_REUSE_RESOURCE_MONITOR=true` and `T3CODE_DESKTOP_UNTRUSTED_BUNDLE=true`.

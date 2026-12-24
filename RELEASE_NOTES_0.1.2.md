# BorderLens v0.1.2

Release date: 2026-12-24  
Target commit: `f03fec8` (base tag: `v0.1.1` / `91240b1`)

## Highlights

- **WORM Integrity & Test Isolation**: Expanded `apps/web/src/utils/wormSeq.test.ts` with single-entry chains, zero-based `seq` (`firstSeq !== 1`) checks, and overlapping `GAP_DETECTED` / `TAMPERED` scenarios (`cafce41`), running through the isolated `test:worm` runner (`987aefb`).
- **Release Gate in CI/CD**: Added the mandatory `worm-and-web-verify` job (`npm run test:worm` and `npx tsc --noEmit`) in `03_cicd_signing/github-actions-release.yml` before `build-windows-nsis` and `build-desktop-unix` run (`92021fd`, `f03fec8`).
- **Windows Authenticode & Manifests**: Split Windows NSIS builds into `build-windows-nsis` with RFC 3161 timestamped `signtool.exe` signing, `signtool verify /pa /v`, and `SHA256SUMS.txt` generation staged in `windows-nsis-signed-${{ github.ref_name }}` (`f03fec8`).
- **Repository Hygiene**: Enforced `LF` line endings across tracked text files via `.gitattributes` and renormalized the index (`dc1d41f`).

## Verification

- `npm --prefix apps/web run test:worm` passed on Windows / PowerShell 7.7.1 (`Node.js v26.15.1`).
- `git status -sb` clean on `master` at `f03fec8`.

## Notes for Operators

- Confirm `WINDOWS_PFX_BASE64`, `WINDOWS_PFX_PASSWORD`, and optional `TAURI_SIGNING_PRIVATE_KEY` / `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` secrets before pushing `v0.1.2`.
- Verify `SHA256SUMS.txt` against downloaded release artifacts and confirm `signtool verify /pa /v` on the NSIS installer.

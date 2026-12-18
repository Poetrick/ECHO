# ECHO 1.0 test report

## Passed on Windows x64

- TypeScript check, production esbuild bundle and Electron Builder targets for NSIS and portable. The installer payload passed the 7-Zip integrity test. 7-Zip also reported trailing data around the embedded archive in the NSIS executable.
- Playwright ran the packaged win-unpacked/ECHO.exe against a separate profile. File picker automation supplied a generated MP3 and MP4. Both imported, extracted audio and entered concurrent playback. Stop All cleared both. The MP3 edit saved a 1.250-second clip.
- Created and reordered two boards, favorited a pad, quit and launched again. Both sounds and board order persisted. Inspected screenshots at 1280 × 720 and 1920 × 1080. Fixed overlapping button targets and improved quiet waveform contrast. See [1280 × 720](1280.png) and [1920 × 1080](1920.png).
- Registered Ctrl+Shift+F9, minimized the window and sent the combination through Windows. ECHO showed one active voice while minimized.
- Selected two different synthetic outputs. Recorded, paused, resumed, stopped, trimmed via the editor defaults and saved a synthetic microphone input. Tested FFmpeg exports to MP3, WAV and OGG with altered pitch, speed, fades and reverse. Wrote and read an .echo backup with three sounds.
- A loopback link was rejected. Cancel stopped an active yt-dlp import job during startup. The bundled downloader independently returned HTTP 404 for unavailable example media. No verified cancellation during a sustained media transfer.
- After limiting rendered pads to 96 per page, a search for Clip 1199 among 1,200 generated entries returned exactly one result in 32 ms in the final test run. This is a single observation, not a performance guarantee.
- Launched ECHO-Portable-x64.exe with a temporary profile, confirmed a responsive ECHO window and saved SQLite settings, then closed the window. The installer was built and checked without installing over the Windows profile.

## Limits and remaining verification

- The YouTube metadata probe reported the test video unavailable and warned about limited formats without an external JS runtime. No successful YouTube or TikTok import was verified. No authorized TikTok example was supplied. Other public platforms, direct downloads and live transfer progress remain unverified. Link imports stage the complete public media before the metadata and trim screen.
- One USB audio output was detected in a normal run. Multi-device tests used simulated endpoints. No physical mic recording, cable driver, audible mix check, Discord, Roblox, game-specific shortcut behavior or measured audio latency was verified. No Windows audio defaults or drivers were changed.
- Global hold release, tray behavior, startup registration, large folder imports, all themes, backup merge into a populated library and installer upgrade/uninstall paths did not receive end-to-end coverage. Neither executable is signed.
- The suite checks playback state and export files, not acoustic quality. Test media is excluded from the installed library.


# ECHO

A free, ad-free Windows soundboard for gaming and voice chat. Add your own audio, extract sound from videos, record your microphone, or import a supported public link. Assign global hotkeys to play clips while another app has focus.

**[Download the installer](https://github.com/Poetrick/ECHO/releases/latest/download/ECHO-Setup-x64.exe)** · **[Download the portable app](https://github.com/Poetrick/ECHO/releases/latest/download/ECHO-Portable-x64.exe)** · [Release notes and checksums](https://github.com/Poetrick/ECHO/releases/latest)

Windows x64 only. Pick one download. Both builds are unsigned and include the audio tools. No separate Python or Node.js installation is needed to run ECHO.

![ECHO showing two generated test clips and their waveforms](1280.png)

## Use ECHO in Discord

Local playback works with headphones alone. To send sounds into voice chat, you need an existing virtual audio cable such as VB-CABLE. ECHO does not install audio drivers.

1. Open **Settings → Audio** in ECHO. Select your physical headphones as the local output and turn on monitoring.
2. Set **Secondary output** to **CABLE Input**. This sends your pads into the cable.
3. To include your voice, select your physical microphone and click **Start passthrough**.
4. In Discord, open **User Settings → Voice & Video**. Set **Input Device** to **CABLE Output** and keep **Output Device** on your headphones.
5. Play a quiet clip and check Discord’s input meter. Adjust **Send level** for your friends and **Monitor level** for yourself.

**Avoid feedback.** Keep Discord playback and your microphone passthrough input off the virtual cable. Stop All only stops clips. Use **End passthrough** to disconnect your microphone.

[Detailed audio guide](Audio-routing.md) · [Testing and known limitations](Testing.md)

Public media support depends on the site. Successful YouTube and TikTok downloads and physical Discord routing have not been verified. Only import media you have permission to use.

## Installation and storage

Run **ECHO-Setup-x64.exe** for a per-user installation, or **ECHO-Portable-x64.exe** to launch without installation. Use one at a time. The portable launcher extracts its runtime on startup and still saves your library in your Windows profile. The builds are unsigned. Compare the SHA-256 checksums on the release page if moving the files between machines.

## First session

- Choose **Browse files** or drop audio, videos or a folder on the window. Files are converted to 48 kHz stereo WAV in managed storage. The source file is untouched. Allow about 11.5 MB per minute for each retained render. Each source must fit within 10 minutes, with up to 2,000 supported local files per batch. Duplicate checks compare decoded managed audio.
- For a public link, use **Add Sound → From link**. ECHO downloads the source for local preview, then opens the editor. Only use trusted URLs for media you have permission to download. The download cap is 300 MB when size is known. A platform may refuse an import. There is no sign-in, browser cookie import, external JavaScript runtime or DRM support. The downloader may follow redirects.
- Choose **Add Sound → Record audio** for a mic recording. Stop before ten minutes. Recording and passthrough are separate controls. Stop passthrough first if you do not want to transmit while recording.
- Hover a pad and click the scissors to edit. Drag either edge of the waveform or type seconds in the In and Out fields. Clicking the waveform auditions the original from the cursor. **Preview edits** renders the selection and effects. The editor always uses the imported original. **Original** resets the effects and trim. **Save as new** keeps both versions. Export writes the current edit in the selected format.
- Right-click a pad for shortcuts, tags, playback mode, thumbnails, duplication, individual voice controls and trash. Ctrl-click to select multiple pads. Drag selected pads to a board. Hold-mode pads use pointer capture, so move those via Properties. Use the arrows on a board to reorder it. Removing a board keeps its audio in All Sounds.
- Search names and tags across the current view. Up to 96 pads render per page. Use Ctrl+K for commands, sounds or boards. Default global keys are Ctrl+Shift+Space for Stop All and Ctrl+Shift+M for soundboard mute. Keyboard profiles change pad shortcuts. The two global commands are shared. Shortcuts accept letters, digits, F1–F24, Space and numpad digits with modifiers. Some games and operating system shortcuts take precedence.
- Use the top-right panels button for an always-on-top mini board. Enable minimize-to-tray under General. Closing the window exits. Use startup launch only with the installed copy since the portable launcher extracts to temporary storage.
- Open **Settings → Storage** to see the exact library path and create an .echo backup. A board’s menu exports a single pack. Restore merges copies, so importing twice creates duplicates. Global shortcuts are disabled and devices cleared after a full restore. Check your assignments before re-enabling shortcuts. Only open trusted packs. Trash is recoverable. Cache cleanup removes unused renders while preserving the library and trash.

## Development

Clone this repository into a writable folder on Windows x64. Use Node.js 24 and npm for development. The installed and portable applications include their own runtime. The development setup uses Python 3 to fetch and verify the two pinned runtime dependencies and compile the helper. In PowerShell run

```powershell
python setup_runtime.py
npm ci
node -e "require('electron')"
npm run check
npm start
npm test
npm run dist
```

Close the development window before running the integration test. Electron Builder downloads packaging tools on the first build. The build produces dist\win-unpacked\ECHO.exe and the two standalone executables in dist. Run the suite against a packaged build with `$env:PACKAGED='dist/win-unpacked/ECHO.exe'` followed by `node full.cjs`. The test creates isolated test-* folders, sends Ctrl+Shift+F9 after confirming registration, uses Chromium synthetic audio devices, and requests an example.com test URL for cancellation.

The renderer is React and TypeScript bundled with esbuild. It uses custom CSS transitions, Inter, Lucide, Web Audio and MediaRecorder. main.cjs manages the window, SQLite state, hotkeys, trusted file dialogs, FFmpeg and yt-dlp. preload.cjs exposes the isolated bridge. release.cs reads only the assigned virtual key while a registered hold shortcut is active. To rebuild it use

```powershell
& "$env:windir\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /out:runtime/release.exe release.cs
```

## Runtime provenance

The runtime folder includes FFmpeg 9.0.2 from imageio-ffmpeg 0.8.2 (Gyan essentials build) and the standalone yt-dlp Windows release 2026.12.12. The npm FFmpeg installer package is not used for playback or conversion. The symbol was drawn with icon.py and is already rendered. See [FFmpeg source](https://ffmpeg.org/releases/), [Gyan builds](https://www.gyan.dev/ffmpeg/builds/), [yt-dlp source and licenses](https://github.com/yt-dlp/yt-dlp/tree/2026.12.12), [Electron](https://github.com/electron/electron) and the included Inter license. Review all bundled binaries and their source-distribution obligations before any redistribution. The Windows executables are unsigned.



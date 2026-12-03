# Comet Dash — YouTube Playables game

An original, dependency-free HTML5 canvas game ready for **YouTube Playables**.
Drag (or use arrow keys / WASD) to steer a comet, collect stars for combo points, and dodge asteroids that speed up over time.

## Files

| File | Purpose |
|---|---|
| `index.html` | Entry point. Loads the Playables SDK (`https://www.youtube.com/game_api/v1`) before the game. |
| `game.js` | All game logic, rendering, synthesized sound and SDK integration. |
| `style.css` | Full-screen canvas, no scrolling/zoom. |
| `build.ps1` | Creates `dist\comet-dash.zip` for upload. |

No images, fonts or audio files — the whole bundle is a few KB, far below Playables size limits.

## Playables SDK integration

| Requirement | Where |
|---|---|
| `ytgame.game.firstFrameReady()` | After the first frame is drawn |
| `ytgame.game.gameReady()` | After cloud save loads and the title screen is interactive |
| `ytgame.game.loadData()` / `saveData()` | Best score persisted as JSON |
| `ytgame.engagement.sendScore()` | Sent at the end of every run |
| `ytgame.system.onPause()` / `onResume()` | Freezes gameplay and suspends audio |
| `ytgame.system.isAudioEnabled()` / `onAudioEnabledChange()` | Respects YouTube's mute |

Outside YouTube (`ytgame.IN_PLAYABLES_ENV` is false) the game falls back to `localStorage` and tab visibility for pause, so you can test it in any browser.

## Run locally

Serve the folder over HTTP (opening the file directly also works, but a server is closer to production):

```powershell
npx http-server . -p 8080
```

Then open http://localhost:8080.

## Package

```powershell
.\build.ps1
```

## Publish to YouTube

1. Apply to the **YouTube Playables** program (developer access is by application — see the Playables page on developers.google.com/youtube/gaming/playables).
2. Run the official **Playables test suite** against your build and fix any reported issues.
3. Upload `dist\comet-dash.zip` and fill in the listing (title, description, icon, screenshots, age rating).
4. Wait for YouTube's review before it goes live.

Check the current Playables certification requirements before submitting — they change over time (e.g. bundle size, no external network calls except the SDK, localization via `ytgame.system.getLanguage()`).

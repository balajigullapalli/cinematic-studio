# Cinematic Studio

A beginner-friendly video editor that runs entirely in the browser — a single self-contained `index.html`, no build step and no server.

## Features

- Multi-track timeline with split, ripple delete, duplicate, group, freeze frame, detach audio, markers and snapping
- Transitions, colour grading (WebGL), text/titles and effects
- **Beginner / Professional** modes — beginner mode explains every control
- **Create Cinematic Edit** wizard — pick footage and music and get a proposed cut to review
- **Academy** — short lessons with practice exercises
- **AI Editing Assistant** for how-to questions
- Beat detection, autosave in the browser, undo/redo, keyboard shortcuts
- Imports video, photos (including Fujifilm RAF embedded JPEGs) and music; exports a finished video

Your media is only read locally — nothing is uploaded.

## Run it

Open `index.html` in a recent Chrome, Edge or Firefox.

Or serve it locally:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Host it on GitHub Pages

Settings → Pages → Source: *Deploy from a branch* → `main` / root. The editor will be live at `https://<your-username>.github.io/cinematic-studio/`.

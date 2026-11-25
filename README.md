# Sparkie ✦
> **"Made by an artist; for artists."**

A tactile, aesthetic visual note-taking & reference studio combining **PureRef**, **FigJam**, **Milanote**, and an **expressive sketchbook**.

## What's in v0.1 (Prototype)
- **Infinite Pan & Zoom Canvas** — `Space + Drag` or Middle-click to pan, scroll wheel to zoom toward cursor
- **Place & Transform Reference Images** — Drag & drop from your desktop, `Ctrl+V` paste from clipboard, resize, flip horizontally, and toggle **Grayscale Value Check (`G`)**
- **Color Palette Cards** — Edit swatches, click any `#HEX` to copy, and sample colors with the **Screen Eyedropper**
- **Sticky Studio Notes** — Editable notes with pastel tints
- **Expressive Pen Brushes** — Fountain pen (`perfect-freehand`), Chisel Highlighter, Dotted Line, Soft Pencil, and Stroke Eraser
- **4 Artist Themes** — **Soft Baby Pink** (default), Warm Sketchbook, Midnight Studio, and Lavender
- **Local-First Auto-Save** — Persists automatically to `IndexedDB` via Dexie.js
- **Standalone Desktop Ready (Tauri v2)** — Includes **Always-on-Top Pin (`Ctrl+Shift+A`)** so Sparkie floats over your painting app like PureRef

## Tech Stack
- **React 19 + TypeScript + Vite**
- **Tailwind CSS v4**
- **Zustand** (state) + **Dexie.js** (IndexedDB local storage)
- **perfect-freehand** (expressive pen strokes)
- **Lucide React** (icons)
- **Tauri v2** (standalone Windows/macOS desktop + future mobile)

## Getting Started

### Run in Browser (Instant Dev Mode)
```bash
npm install
npm run dev
```
Open `http://localhost:1420`.

### Run as Standalone Desktop App (with Always-on-Top)
1. Install [Rust](https://rustup.rs/) (one-time setup for Tauri).
2. Run:
```bash
npm run tauri dev
```

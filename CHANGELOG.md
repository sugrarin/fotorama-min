# Changelog

## 1.0.0 — 2026-11-17

The first release. fotorama-min is a minimal rewrite of [Fotorama 4.6.4](https://github.com/artpolikarpov/fotorama) by Artem Polikarpov.

- No dependencies: jQuery is gone, the gallery is a plain class `window.Fotorama`.
- Switching by click (the photo is split 50/50) and swipe, with the system `w-resize` / `e-resize` cursors showing where a click leads.
- Captions from `data-caption` or `<figcaption>`, shown under the photo on the left.
- Progress on the right: a `2 / 3` counter or dots.
- Transitions `none` (default), `slide`, `crossfade` and `dissolve`, 200 ms by default.
- Hover mode: the frame under the mouse or a sliding finger is shown.
- Keyboard ← → on the focused gallery, screen-reader announcements, `prefers-reduced-motion`.
- Theming through CSS custom properties; the footer inherits the page font.
- Supports evergreen browsers from 2022 on and Safari 15.4+.

Not carried over from Fotorama 4: arrows and other buttons, full screen, thumbnails, video, HTML frames, autoplay, hash navigation, trackpad scrolling, RTL, the loading spinner.

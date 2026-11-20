# fotorama-min

A small image gallery with no dependencies: click and swipe, captions, a counter or dots, and optional transitions. 22 KB of JavaScript (6 KB gzipped) and 3 KB of CSS.

fotorama-min is a minimal rewrite of [Fotorama](https://github.com/artpolikarpov/fotorama) by Artem Polikarpov: the same markup and options, without jQuery and without everything most sites never use.

**[Demo and sandbox](https://sugrarin.github.io/fotorama-min/)**: try every option and copy the markup.

## Install

Download [`fotorama-min.js`](fotorama-min.js) and [`fotorama-min.css`](fotorama-min.css) from the [latest release](https://github.com/sugrarin/fotorama-min/releases/latest), or load them from jsDelivr:

```html
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/sugrarin/fotorama-min@1.0.0/fotorama-min.css">
<script src="https://cdn.jsdelivr.net/gh/sugrarin/fotorama-min@1.0.0/fotorama-min.js" defer></script>
```

## Usage

Put images inside an element with the `fotorama` class. The galleries on the page start on their own.

```html
<div class="fotorama">
  <img src="1.jpg" width="1260" height="745" alt="" data-caption="Caption">
  <figure><img src="2.jpg" alt=""><figcaption>Caption</figcaption></figure>
  <a href="3-big.jpg"><img src="3-small.jpg" alt=""></a>
</div>
```

Out of the box there are no buttons and no animation, the frames loop, and nothing is shown under the photo. The cursor shows where a click leads: the left half goes back, the right half goes forward. The font and colour come from the page.

Before the script runs, only the first image is shown. Its `width` and `height` reserve the space, so the layout does not jump.

## Options

Set options as `data-*` attributes, in the second argument of `new Fotorama(element, options)`, or for every gallery in `window.fotoramaDefaults`. Data attributes win over JS options, and JS options win over the defaults.

| Option | Default | Description |
|---|---|---|
| `transition` | `'none'` | `'slide'`, `'crossfade'` or `'dissolve'`. In `slide` the frame follows the finger; otherwise a swipe only picks the direction and the frame changes on release. |
| `transitionduration` | `200` | Milliseconds, any number. |
| `loop` | `true` | Go back to the first frame after the last one. |
| `progress` | `false` | `'counter'` for `2 / 3` on the right, `'dots'` for bullets. |
| `captions` | `false` | Show the caption under the photo, on the left. |
| `click` | `true` | Switch frames by clicking the photo. |
| `swipe` | `true` | Switch frames by swiping or dragging. |
| `hover` | `false` | Scrub mode: the frame under the mouse or a sliding finger is shown (see below). |
| `startindex` | `0` | The frame shown first. |
| `ratio` | auto | Stage proportions, for example `'16/9'`. By default taken from the `width` and `height` of the first image. |
| `fit` | `'contain'` | Any `object-fit` value, also per frame with `data-fit`. |
| `labels` | `{ gallery, slide }` | Texts for screen readers: `'Gallery'` and `'{index} of {size}'`. |

```html
<div class="fotorama" data-transition="slide" data-progress="dots" data-captions="true">…</div>
```

### Hover mode

With `data-hover="true"` the photo is split into equal vertical strips, one per frame. Moving the mouse or sliding a finger across it shows the frame under the pointer. The frame stays when the pointer leaves, and clicks do nothing. Of the transitions, only `dissolve` is kept, any other one switches instantly. Dots become decorative.

## API

```js
const gallery = new Fotorama(element, { progress: 'counter' });
// or, for a gallery started automatically:
const gallery = Fotorama.get(element);

gallery.show(2);       // index, '<' or '>'
gallery.next();
gallery.prev();
gallery.destroy();

gallery.activeIndex;   // also: size, data, options

element.addEventListener('fotorama:show', (event) => {
  console.log(event.detail.index, event.detail.user);
});

Fotorama.init(container); // start galleries added to the page later
```

## Styling

Captions, the counter and the dots inherit the page font and are sized in `em`, so one `font-size` scales them all:

```css
.fotorama__footer { font-size: 14px; }
```

| Custom property | Default | What it sets |
|---|---|---|
| `--fotorama-gap` | `0.75em` | Space between the photo and the caption |
| `--fotorama-dot-size` | `0.35em` | Dot size |
| `--fotorama-background` | `transparent` | Stage background |
| `--fotorama-focus` | `currentColor` | Focus ring |

## Accessibility

The gallery is focusable and switches with the ← → keys. The new frame is announced to screen readers as “2 of 3: caption”. The `alt` of each image is kept, dots are buttons with `aria-current`, and `prefers-reduced-motion` turns the transitions off.

## Browser support

Evergreen browsers from 2022 on and Safari 15.4+. The script is a classic `<script>` that adds a global `Fotorama`.

## What is left out

Compared with Fotorama 4, fotorama-min has no jQuery, arrows or other buttons, full screen, thumbnails, video, HTML frames, autoplay, hash navigation, trackpad scrolling, RTL or loading spinner. Option names, `data-*` attributes and the `fotorama__*` classes are the same, but the jQuery API (`$('.x').fotorama()`) is replaced by `new Fotorama(element)`.

## Credits

fotorama-min is based on [Fotorama](https://github.com/artpolikarpov/fotorama) by [Artem Polikarpov](https://github.com/artpolikarpov), released under the MIT license. The idea, the markup and the options come from it; the code is rewritten.

## License

[MIT](LICENSE)

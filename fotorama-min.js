/*!
 * fotorama-min 1.0.0 | MIT | https://github.com/sugrarin/fotorama-min
 * Based on Fotorama by Artem Polikarpov, https://github.com/artpolikarpov/fotorama
 * Click and swipe, captions, progress, transitions. Nothing else.
 */
(function (root) {
  'use strict';

  const EASING = 'cubic-bezier(.1, 0, .25, 1)';

  const DEFAULTS = {
    transition: 'none',
    transitionduration: 200,
    loop: true,
    progress: false,
    captions: false,
    click: true,
    swipe: true,
    startindex: 0,
    ratio: null,
    fit: 'contain',
    hover: false,
    labels: {
      gallery: 'Gallery',
      slide: '{index} of {size}'
    }
  };

  const utils = {
    // Reads data-attributes the way jQuery.data() did, so v4 markup keeps its meaning.
    coerce(value) {
      if (typeof value !== 'string') return value;
      if (value === 'true') return true;
      if (value === 'false') return false;
      if (value === 'null') return null;
      if (value !== '' && String(+value) === value) return +value;
      if (/^[[{]/.test(value)) {
        try {
          return JSON.parse(value);
        } catch {
          return value;
        }
      }
      return value;
    },

    options(options, dataset) {
      const result = {};
      const labels = {};
      for (const source of [DEFAULTS, root.fotoramaDefaults, options, dataset]) {
        for (const [key, raw] of Object.entries(source || {})) {
          const name = key.toLowerCase();
          const value = source === dataset ? utils.coerce(raw) : raw;
          if (name === 'labels') Object.assign(labels, value);
          else result[name] = value;
        }
      }
      result.labels = labels;
      return result;
    },

    target(index, request, size, loop) {
      const next = request === '>' ? index + 1 : request === '<' ? index - 1 : +request;
      return loop ? ((next % size) + size) % size : Math.max(0, Math.min(size - 1, next));
    },

    canGo(index, forward, size, loop) {
      if (size < 2) return false;
      return loop || (forward ? index < size - 1 : index > 0);
    },

    isForward(offsetX, width) {
      return offsetX >= width / 2;
    },

    direction(from, to, request) {
      if (request === '>') return 1;
      if (request === '<') return -1;
      return Math.sign(to - from);
    },

    // A quarter of the width, or a quick flick, is a decision; anything less springs back.
    swipe({ dx, dt, width }) {
      const distance = Math.abs(dx);
      if (distance > width / 4 || (distance > 30 && distance / dt > 0.3)) return dx < 0 ? 1 : -1;
      return 0;
    },

    // Hover mode: the stage is cut into equal vertical strips, one per frame.
    // Which way a touch goes, once it has moved past the slop; the first answer sticks.
    axis(dx, dy, slop) {
      if (Math.hypot(dx, dy) < slop) return null;
      return Math.abs(dy) > Math.abs(dx) ? 'y' : 'x';
    },

    hoverIndex(offsetX, width, size) {
      return Math.max(0, Math.min(size - 1, Math.floor((offsetX / width) * size)));
    },

    // Frames change as fast as the pointer moves, so only an instant switch or a dissolve keeps up.
    transition(transition, hover) {
      if (!hover) return transition;
      return transition === 'dissolve' ? 'dissolve' : 'none';
    },

    // Never so short that the rest of the way looks like a jump.
    slideTime(duration, fraction) {
      return Math.max(duration * fraction, duration / 3);
    },

    counter(index, size) {
      return `${index + 1} / ${size}`;
    }
  };

  if (typeof module === 'object' && module.exports) {
    module.exports = { utils, DEFAULTS };
    return;
  }

  const registry = new WeakMap();
  const reducedMotion = root.matchMedia('(prefers-reduced-motion: reduce)');

  function el(tag, className, attributes) {
    const node = document.createElement(tag);
    node.className = className;
    for (const [name, value] of Object.entries(attributes || {})) node.setAttribute(name, value);
    return node;
  }

  function readFrames(container) {
    const frames = [];
    for (const child of container.children) {
      const data = {};
      for (const [key, value] of Object.entries(child.dataset)) data[key.toLowerCase()] = utils.coerce(value);

      const img = child.matches('img') ? child : child.querySelector('img');
      if (!img && !data.img) continue;
      const link = child.matches('a[href]') ? child : child.querySelector(':scope > a[href]');
      const figcaption = child.querySelector(':scope > figcaption');
      const caption = figcaption ? figcaption.innerHTML.trim() : '';
      const attr = (name) => (img && img.getAttribute(name)) || undefined;

      frames.push({
        img: data.img || (link && link.getAttribute('href')) || img.getAttribute('src'),
        // A link leads to the full image, so the thumbnail's srcset must not win.
        srcset: link ? undefined : attr('srcset'),
        sizes: attr('sizes'),
        alt: data.alt ?? attr('alt') ?? '',
        caption: String(data.caption ?? caption),
        width: +(data.width || attr('width')) || undefined,
        height: +(data.height || attr('height')) || undefined
      });
    }
    return frames;
  }

  class Fotorama {
    static version = '1.0.0';

    static get(element) {
      return registry.get(element);
    }

    static init(scope = document) {
      return [...scope.querySelectorAll('.fotorama:not([data-auto="false"])')].map(
        (element) => new Fotorama(element)
      );
    }

    activeIndex = 0;
    size = 0;
    data = [];

    #original = document.createDocumentFragment();
    #listeners = new AbortController();
    #stage;
    #frames = [];
    #footer;
    #caption;
    #progress;
    #dots = [];
    #live;
    #ownClasses = [];
    #ownAttributes = [];
    #animations = [];
    #cleanup = null;
    #gesture = null;
    #peek = null;
    #suppressClick = false;
    #pointerX = null;
    #mode;
    #preloaded = false;

    constructor(element, options = {}) {
      const existing = registry.get(element);
      if (existing) return existing;
      registry.set(element, this);

      this.element = element;
      this.options = utils.options(options, element.dataset);
      this.#mode = utils.transition(this.options.transition, this.options.hover);
      this.data = Array.isArray(this.options.data) ? this.options.data.map((frame) => ({ ...frame })) : readFrames(element);
      this.size = this.data.length;
      if (!this.size) return;

      this.activeIndex = utils.target(0, this.options.startindex || 0, this.size, false);
      this.#build();
      this.#bind();
      this.#frames[this.activeIndex].node.classList.add('fotorama__frame--active');
      this.#loadAround(this.activeIndex);
      this.#update(false);
    }

    show(request, { user = false, offset = 0, quiet = false } = {}) {
      const from = this.activeIndex;
      const to = utils.target(from, request, this.size, this.options.loop);
      if (to === from) {
        this.#springBack(offset);
        return this;
      }

      this.activeIndex = to;
      this.#loadAround(to);
      this.#transition(from, to, utils.direction(from, to, request), offset);
      this.#update(user && !quiet);
      this.element.dispatchEvent(
        new CustomEvent('fotorama:show', { bubbles: true, detail: { fotorama: this, index: to, user } })
      );
      return this;
    }

    next() {
      return this.show('>');
    }

    prev() {
      return this.show('<');
    }

    destroy() {
      registry.delete(this.element);
      // An empty gallery built nothing, and its children were never moved away.
      if (!this.size) return this;

      this.#finish();
      this.#listeners.abort();
      if (this.#gesture) this.#gesture.listeners.abort();
      this.#gesture = null;
      this.element.replaceChildren(this.#original);
      this.element.classList.remove(...this.#ownClasses);
      for (const name of this.#ownAttributes) this.element.removeAttribute(name);
      return this;
    }

    // ───────────── DOM ─────────────

    #build() {
      const o = this.options;
      const element = this.element;

      this.#original.append(...element.childNodes);
      const classes = ['fotorama', 'fotorama--ready', 'fotorama--' + this.#mode];
      if (o.hover) classes.push('fotorama--hover');
      this.#ownClasses = classes.filter((name) => !element.classList.contains(name));
      element.classList.add(...classes);

      element.setAttribute('role', 'region');
      element.setAttribute('aria-roledescription', 'carousel');
      this.#ownAttributes = ['role', 'aria-roledescription'];
      if (!element.hasAttribute('aria-label')) {
        element.setAttribute('aria-label', o.labels.gallery);
        this.#ownAttributes.push('aria-label');
      }
      if (!element.hasAttribute('tabindex')) {
        element.tabIndex = 0;
        this.#ownAttributes.push('tabindex');
      }

      this.#stage = el('div', 'fotorama__stage');
      const ratio = this.#ratio();
      if (ratio) this.#stage.style.aspectRatio = ratio;

      this.#frames = this.data.map((frame) => {
        const node = el('div', 'fotorama__frame');
        const img = el('img', 'fotorama__img', { alt: frame.alt || '', decoding: 'async', draggable: 'false' });
        img.style.objectFit = frame.fit || o.fit;
        node.append(img);
        this.#stage.append(node);
        return { node, img, frame };
      });

      this.#footer = el('div', 'fotorama__footer');
      this.#caption = el('div', 'fotorama__caption');
      this.#footer.append(this.#caption);
      this.#progress = this.#buildProgress();
      if (this.#progress) this.#footer.append(this.#progress);
      this.#footer.hidden = !o.captions && !this.#progress;

      this.#live = el('div', 'fotorama__live', { 'aria-live': 'polite', 'aria-atomic': 'true' });
      element.append(this.#stage, this.#footer, this.#live);
    }

    #ratio() {
      const { width, height } = this.data[0];
      const ratio = this.options.ratio || (width && height ? `${width} / ${height}` : '');
      return String(ratio).replace(/\s*\/\s*/, ' / ');
    }

    #buildProgress() {
      const o = this.options;
      if (!o.progress || this.size < 2) return;
      if (o.progress !== 'dots') return el('div', 'fotorama__progress', { 'aria-hidden': 'true' });

      const dots = el('div', 'fotorama__dots');
      // In hover mode the pointer position picks the frame, so dots only show where you are.
      if (o.hover) dots.setAttribute('aria-hidden', 'true');
      this.#dots = this.data.map((frame, index) => {
        if (o.hover) return el('span', 'fotorama__dot');
        const dot = el('button', 'fotorama__dot', { type: 'button', 'aria-label': this.#label(index) });
        dot.addEventListener('click', () => this.show(index, { user: true }));
        return dot;
      });
      dots.append(...this.#dots);
      return dots;
    }

    #label(index) {
      return this.options.labels.slide.replace('{index}', index + 1).replace('{size}', this.size);
    }

    #loadAround(index) {
      const indexes = [index, index - 1, index + 1].map((i) => (i + this.size) % this.size);
      for (const i of indexes) {
        const { img, frame } = this.#frames[i];
        if (img.getAttribute('src')) continue;
        if (frame.srcset) {
          img.sizes = frame.sizes || '100vw';
          img.srcset = frame.srcset;
        }
        img.src = frame.img;
        if (i === 0 && !this.#stage.style.aspectRatio) {
          img.decode().then(
            () => (this.#stage.style.aspectRatio = `${img.naturalWidth} / ${img.naturalHeight}`),
            () => {}
          );
        }
      }
    }

    #update(user) {
      const index = this.activeIndex;
      const frame = this.data[index];

      if (this.options.captions) this.#caption.innerHTML = frame.caption || '';
      if (this.#dots.length) {
        this.#dots.forEach((dot, i) => (i === index ? dot.setAttribute('aria-current', 'true') : dot.removeAttribute('aria-current')));
      } else if (this.#progress) {
        this.#progress.textContent = utils.counter(index, this.size);
      }

      if (user) {
        const caption = this.#caption.textContent.trim();
        this.#live.textContent = this.#label(index) + (caption ? ': ' + caption : '');
      }
      this.#updateCursor();
    }

    #updateCursor() {
      let side = '';
      if (this.#pointerX !== null && this.options.click && !this.options.hover) {
        const forward = utils.isForward(this.#pointerX, this.#stage.clientWidth);
        if (utils.canGo(this.activeIndex, forward, this.size, this.options.loop)) side = forward ? 'next' : 'prev';
      }
      this.#stage.classList.toggle('fotorama__stage--prev', side === 'prev');
      this.#stage.classList.toggle('fotorama__stage--next', side === 'next');
    }

    // ───────────── transitions ─────────────

    #duration() {
      if (this.#mode === 'none' || reducedMotion.matches) return 0;
      const value = Number(this.options.transitionduration);
      return Number.isFinite(value) && value > 0 ? value : 0;
    }

    #finish() {
      for (const animation of this.#animations) animation.cancel();
      this.#animations = [];
      if (this.#cleanup) this.#cleanup();
      this.#cleanup = null;
    }

    #animate(node, keyframes, duration) {
      const animation = node.animate(keyframes, { duration, easing: EASING });
      this.#animations.push(animation);
      return animation.finished;
    }

    #run(promises, cleanup) {
      this.#cleanup = cleanup;
      Promise.all(promises).then(
        () => {
          if (this.#cleanup !== cleanup) return;
          this.#animations = [];
          this.#cleanup = null;
          cleanup();
        },
        () => {}
      );
    }

    #transition(from, to, direction, offset) {
      this.#finish();
      const leaving = this.#frames[from].node;
      const coming = this.#frames[to].node;
      this.#setPeek(null);

      leaving.classList.remove('fotorama__frame--active');
      coming.classList.add('fotorama__frame--active');
      leaving.style.transform = coming.style.transform = '';

      const duration = this.#duration();
      if (!duration) return;

      leaving.classList.add('fotorama__frame--leaving');
      const cleanup = () => leaving.classList.remove('fotorama__frame--leaving');
      const transition = this.#mode;

      if (transition === 'slide') {
        const width = this.#stage.clientWidth;
        const time = utils.slideTime(duration, 1 - Math.min(Math.abs(offset) / width, 1));
        this.#run(
          [
            this.#animate(leaving, { transform: [`translateX(${offset}px)`, `translateX(${-direction * width}px)`] }, time),
            this.#animate(coming, { transform: [`translateX(${offset + direction * width}px)`, 'translateX(0)'] }, time)
          ],
          cleanup
        );
      } else if (transition === 'crossfade') {
        this.#run(
          [
            this.#animate(leaving, { opacity: [1, 0] }, duration),
            this.#animate(coming, { opacity: [0, 1] }, duration)
          ],
          cleanup
        );
      } else {
        this.#run([this.#animate(leaving, { opacity: [1, 0] }, duration)], cleanup);
      }
    }

    #springBack(offset) {
      const active = this.#frames[this.activeIndex].node;
      const peek = this.#peek;
      active.style.transform = '';
      if (peek) peek.style.transform = '';

      const duration = this.#duration();
      if (!offset || !duration || this.#mode !== 'slide') {
        this.#setPeek(null);
        return;
      }

      const width = this.#stage.clientWidth;
      const side = offset < 0 ? 1 : -1;
      const time = utils.slideTime(duration, Math.min(Math.abs(offset) / width, 1));
      const promises = [this.#animate(active, { transform: [`translateX(${offset}px)`, 'translateX(0)'] }, time)];
      if (peek) {
        promises.push(
          this.#animate(peek, { transform: [`translateX(${offset + side * width}px)`, `translateX(${side * width}px)`] }, time)
        );
      }
      this.#run(promises, () => this.#setPeek(null));
    }

    #setPeek(node) {
      if (this.#peek) this.#peek.classList.remove('fotorama__frame--peek');
      this.#peek = node;
      if (node) node.classList.add('fotorama__frame--peek');
    }

    // While dragging in slide mode the active frame follows the finger and its neighbour peeks in.
    #drag(dx) {
      const width = this.#stage.clientWidth;
      const forward = dx < 0;
      const canGo = utils.canGo(this.activeIndex, forward, this.size, this.options.loop);
      const offset = canGo ? dx : dx / 3;
      const neighbour = canGo ? this.#frames[utils.target(this.activeIndex, forward ? '>' : '<', this.size, true)].node : null;
      const active = this.#frames[this.activeIndex].node;

      this.#setPeek(neighbour);
      active.style.transform = `translateX(${offset}px)`;
      if (neighbour) neighbour.style.transform = `translateX(${offset + (forward ? width : -width)}px)`;
      return offset;
    }

    // ───────────── input ─────────────

    #bind() {
      const signal = this.#listeners.signal;
      const stage = this.#stage;

      this.element.addEventListener(
        'keydown',
        (e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault();
            this.show(e.key === 'ArrowRight' ? '>' : '<', { user: true });
          }
        },
        { signal }
      );

      stage.addEventListener(
        'pointermove',
        (e) => {
          if (e.pointerType !== 'mouse' || this.#gesture) return;
          this.#pointerX = e.clientX - stage.getBoundingClientRect().left;
          this.#updateCursor();
        },
        { signal }
      );
      stage.addEventListener(
        'pointerleave',
        () => {
          this.#pointerX = null;
          this.#updateCursor();
        },
        { signal }
      );

      stage.addEventListener(
        'click',
        (e) => {
          if (!this.#suppressClick) return;
          this.#suppressClick = false;
          e.preventDefault();
          e.stopPropagation();
        },
        { capture: true, signal }
      );

      if (this.options.hover) this.#bindHover(signal);
      else this.#bindSwipe(signal);
    }

    #bindSwipe(signal) {
      const stage = this.#stage;
      stage.addEventListener('pointerdown', (e) => this.#onPointerDown(e), { signal });
      // `touch-action: pan-y` alone is not enough: Safari starts a page scroll on a slightly
      // diagonal swipe and cancels the pointer. Holding touchmove keeps a horizontal swipe ours.
      stage.addEventListener(
        'touchmove',
        (e) => {
          if (e.cancelable && e.touches.length === 1 && this.#decide(e.touches[0])) e.preventDefault();
        },
        { passive: false, signal }
      );
    }

    // Mouse hover and a finger sliding across the stage both pick the frame under the pointer.
    // A finger that starts vertically scrolls the page; one that starts horizontally keeps scrubbing.
    #bindHover(signal) {
      const stage = this.#stage;
      let touch = null;
      const pick = (e) => {
        if (!e.isPrimary || this.size < 2) return;
        this.#preloadAll();
        const rect = stage.getBoundingClientRect();
        const index = utils.hoverIndex(e.clientX - rect.left, rect.width, this.size);
        if (index !== this.activeIndex) this.show(index, { user: true, quiet: true });
      };
      stage.addEventListener('pointermove', pick, { signal });
      stage.addEventListener(
        'pointerdown',
        (e) => {
          if (e.pointerType === 'mouse') return;
          touch = e.isPrimary ? { x: e.clientX, y: e.clientY, axis: null } : null;
          pick(e);
        },
        { signal }
      );
      stage.addEventListener(
        'touchmove',
        (e) => {
          if (!touch || e.touches.length !== 1) return;
          const t = e.touches[0];
          touch.axis ||= utils.axis(t.clientX - touch.x, t.clientY - touch.y, 8);
          if (touch.axis === 'x' && e.cancelable) e.preventDefault();
        },
        { passive: false, signal }
      );
      stage.addEventListener('pointerenter', () => this.#preloadAll(), { signal });
    }

    // Scrubbing needs every frame ready; loading starts on the first approach, not on page load.
    #preloadAll() {
      if (this.#preloaded) return;
      this.#preloaded = true;
      for (let i = 0; i < this.size; i++) this.#loadAround(i);
    }

    #onPointerDown(e) {
      if (!e.isPrimary || e.button > 0) return;
      if (this.#gesture) this.#endGesture(e, true);

      const id = e.pointerId;
      const listeners = new AbortController();
      const signal = listeners.signal;
      this.#gesture = { id, type: e.pointerType, x: e.clientX, y: e.clientY, time: e.timeStamp, dx: 0, offset: 0, decided: false, dragging: false, listeners };
      if (e.pointerType === 'mouse') e.preventDefault();

      root.addEventListener('pointermove', (event) => event.pointerId === id && this.#onGestureMove(event), { signal });
      root.addEventListener('pointerup', (event) => event.pointerId === id && this.#endGesture(event, false), { signal });
      root.addEventListener('pointercancel', (event) => event.pointerId === id && this.#endGesture(event, true), { signal });
    }

    #onGestureMove(event) {
      if (!this.#decide(event)) return;
      const gesture = this.#gesture;
      gesture.dx = event.clientX - gesture.x;
      if (this.#mode === 'slide') gesture.offset = this.#drag(gesture.dx);
    }

    // Called from both pointermove and touchmove, whichever comes first; returns whether we drag.
    #decide(point) {
      const gesture = this.#gesture;
      if (!gesture) return false;
      if (gesture.decided) return gesture.dragging;

      const dx = point.clientX - gesture.x;
      const dy = point.clientY - gesture.y;
      const axis = utils.axis(dx, dy, gesture.type === 'mouse' ? 4 : 8);
      if (!axis) return false;
      gesture.decided = true;
      // A vertical move belongs to the page scroll.
      if (gesture.type !== 'mouse' && axis === 'y') {
        this.#endGesture(point, true);
        return false;
      }
      if (!this.options.swipe || this.size < 2) return false;
      gesture.dragging = true;
      this.#finish();
      try {
        this.#stage.setPointerCapture(gesture.id);
      } catch {}
      return true;
    }

    #endGesture(event, aborted) {
      const gesture = this.#gesture;
      const stage = this.#stage;
      gesture.listeners.abort();
      this.#gesture = null;
      try {
        if (stage.hasPointerCapture(gesture.id)) stage.releasePointerCapture(gesture.id);
      } catch {}

      if (gesture.dragging) {
        this.#suppressClick = true;
        setTimeout(() => (this.#suppressClick = false), 0);
        const direction = aborted ? 0 : utils.swipe({ dx: gesture.dx, dt: event.timeStamp - gesture.time, width: stage.clientWidth });
        const moved = direction !== 0 && this.#step(direction > 0, { user: true, offset: gesture.offset });
        if (!moved) this.#springBack(gesture.offset);
      } else if (!aborted && !gesture.decided && this.options.click) {
        const rect = stage.getBoundingClientRect();
        this.#step(utils.isForward(event.clientX - rect.left, rect.width), { user: true });
      }
    }

    #step(forward, options) {
      if (!utils.canGo(this.activeIndex, forward, this.size, this.options.loop)) return false;
      this.show(forward ? '>' : '<', options);
      return true;
    }
  }

  root.Fotorama = Fotorama;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => Fotorama.init());
  else Fotorama.init();
})(typeof window !== 'undefined' ? window : globalThis);

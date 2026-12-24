// Elastic type: text set in a variable-width font that always fills its
// container. When one part grows, its siblings give way, like flex-grow.

const MIN = 50; // width axis limits of the display font
const MAX = 150;
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const springStep = (s, target, dt) => {
  // semi-implicit Euler, slightly under-damped so type settles with some give
  s.v += ((target - s.x) * 150 - s.v * 19) * dt;
  s.x += s.v * dt;
  return Math.abs(target - s.x) > 0.05 || Math.abs(s.v) > 0.5;
};

/** Advance width in em as a linear function of the width axis. */
function measure(host, text) {
  const probe = document.createElement("span");
  probe.setAttribute("aria-hidden", "true");
  probe.style.cssText =
    "position:absolute;visibility:hidden;white-space:pre;font-size:500px;left:0;top:0";
  probe.textContent = text;
  host.append(probe);
  const at = (w) => {
    probe.style.fontStretch = `${w}%`;
    return probe.getBoundingClientRect().width / 500;
  };
  const lo = at(MIN);
  const hi = at(MAX);
  probe.remove();
  return { lo, slope: (hi - lo) / (MAX - MIN) };
}

const widthAt = (m, axis) => m.lo + m.slope * (axis - MIN);
const axisFor = (m, em) => clamp(MIN + (em - m.lo) / m.slope, MIN, MAX);

/** Axis value per letter: each keeps its own push, and a shared base is solved
 *  so that together they fill `widthEm` exactly. */
function fill(metrics, springs, widthEm) {
  const axis = (i, base) => clamp(base + springs[i].x, MIN, MAX);
  let lo = MIN - 130;
  let hi = MAX;
  for (let k = 0; k < 16; k++) {
    const mid = (lo + hi) / 2;
    const sum = metrics.reduce((w, m, i) => w + widthAt(m, axis(i, mid)), 0);
    if (sum < widthEm) lo = mid;
    else hi = mid;
  }
  return metrics.map((_, i) => axis(i, lo));
}

function paintLetter(el, axis, push) {
  el.style.fontStretch = `${axis.toFixed(2)}%`;
  // the accent follows attention: the wider the push, the stronger it is
  const heat = clamp(push * 1.1, 0, 100);
  el.style.color =
    heat > 1
      ? `color-mix(in oklab, var(--color-accent) ${heat.toFixed(0)}%, currentColor)`
      : "";
}

const canHover = () =>
  window.matchMedia("(hover: hover) and (pointer: fine)").matches;

/** Runs `frame(dt)` until it returns false; `wake` restarts it. */
function loop(frame, signal) {
  let id = 0;
  let last = 0;
  const tick = (now) => {
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    id = frame(dt, now) && !signal.aborted ? requestAnimationFrame(tick) : 0;
  };
  signal.addEventListener("abort", () => cancelAnimationFrame(id));
  return () => {
    if (id) return;
    last = performance.now();
    id = requestAnimationFrame(tick);
  };
}

/* ---------------------------------------------------------------- one word */
export function elasticWord(root, { signal, still }) {
  const letters = [...root.querySelectorAll("[data-letter]")];
  const n = letters.length;
  const metrics = letters.map((l) => measure(root, l.textContent));
  const springs = letters.map(() => ({ x: 0, v: 0 }));
  const touch = !canHover();

  // the hero prints the values this script is setting, as it sets them
  const readout = root.parentElement.querySelector("[data-elastic-readout]");

  let widthEm = 0;
  let focus = null; // position along the word, in letters
  let sweepStart = 0;
  let visible = false;

  const resize = () => {
    widthEm = root.clientWidth / parseFloat(getComputedStyle(root).fontSize);
  };

  const paint = () => {
    const axes = fill(metrics, springs, widthEm);
    const widths = metrics.map((m, i) => widthAt(m, axes[i]));
    // whatever the axis limits leave over is shared out between the letters
    const spare = widthEm - widths.reduce((a, b) => a + b, 0);
    let x = 0;
    letters.forEach((l, i) => {
      paintLetter(l, axes[i], springs[i].x);
      l.style.translate = `${x.toFixed(4)}em 0`;
      x += widths[i] + spare / (n - 1);
    });
    if (readout) {
      const widths = letters.map((l) =>
        `"${Math.round(parseFloat(l.style.fontStretch))}%"`.padStart(7),
      );
      readout.textContent = `[${widths.join(",").trimStart()}]`;
    }
  };

  const wake = loop((dt, now) => {
    let at = focus;
    const sweep = sweepStart ? (now - sweepStart) / 1500 : 1;
    if (sweep < 1) {
      at = -1 + (n + 2) * (1 - Math.pow(1 - sweep, 2));
    } else if (touch && visible) {
      // no hover on touch: scrolling moves the emphasis along the word
      const r = root.getBoundingClientRect();
      at = n * clamp(1 - (r.top + r.height / 2) / window.innerHeight, 0, 1);
    }
    let moving = sweep < 1 || (touch && visible);
    springs.forEach((s, i) => {
      const d = at === null ? 9 : i + 0.5 - at;
      if (springStep(s, 115 * Math.exp((-d * d) / 1.1), dt)) moving = true;
    });
    paint();
    return moving;
  }, signal);

  resize();
  // placed by transform, not by flow: letters pushing each other along would
  // count as layout shift on every frame
  root.style.position = "relative";
  letters.forEach((l) => {
    l.style.position = "absolute";
    l.style.left = "0";
  });
  paint();
  new ResizeObserver(() => {
    resize();
    paint();
  }).observe(root);
  if (still) return;

  const io = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (!visible) return;
      if (!sweepStart) sweepStart = performance.now();
      wake();
    },
    { threshold: 0.2 },
  );
  io.observe(root);
  signal.addEventListener("abort", () => io.disconnect());

  if (touch) return;
  root.addEventListener(
    "pointermove",
    (e) => {
      const r = root.getBoundingClientRect();
      focus = ((e.clientX - r.left) / r.width) * n;
      wake();
    },
    { signal },
  );
  root.addEventListener(
    "pointerleave",
    () => {
      focus = null;
      wake();
    },
    { signal },
  );
}

/* ----------------------------------------------------------- row of words */
// Every word keeps the exact width it was set in, so its letters can trade
// space under the pointer without moving a neighbour or rewrapping the line.
export function elasticRow(root, { signal, still }) {
  if (still) return;
  const touch = !canHover();
  const cache = new Map();
  let count = 0;

  const names = [...root.querySelectorAll("[data-elastic-name]")];
  const widths = names.map((el) => {
    const size = parseFloat(getComputedStyle(el).fontSize);
    return el.getBoundingClientRect().width / size;
  });
  const words = names.map((el, w) => {
    const text = el.textContent.trim();
    const metrics = [...text].map((char) => {
      if (!cache.has(char)) cache.set(char, measure(el, char));
      return cache.get(char);
    });
    // screen readers keep the plain word; the split letters are for the eye
    const plain = document.createElement("span");
    plain.className = "sr-only";
    plain.textContent = text;
    const line = document.createElement("span");
    line.setAttribute("aria-hidden", "true");
    line.style.cssText = `display:flex;justify-content:space-between;white-space:pre;width:${widths[w]}em`;
    const letters = [...text].map((char) => {
      const letter = document.createElement("span");
      letter.textContent = char;
      line.append(letter);
      return letter;
    });
    el.replaceChildren(plain, line);
    const start = count;
    count += letters.length;
    const springs = letters.map(() => ({ x: 0, v: 0 }));
    return { line, letters, metrics, springs, start, width: widths[w] };
  });

  let hover = null; // { word, at } while a pointer is on one of the words
  let sweepStart = 0;
  let visible = false;

  const paint = ({ letters, metrics, springs, width }) => {
    const axes = fill(metrics, springs, width);
    letters.forEach((l, i) => paintLetter(l, axes[i], springs[i].x));
  };

  const wake = loop((dt, now) => {
    const sweep = sweepStart ? (now - sweepStart) / 2400 : 1;
    let at = null; // position along the whole row, in letters
    if (sweep < 1) {
      at = -3 + (count + 6) * sweep;
    } else if (touch && visible) {
      // no hover on touch: scrolling moves the emphasis along the row
      const r = root.getBoundingClientRect();
      const y = 1 - (r.top + r.height / 2) / window.innerHeight;
      at = -3 + (count + 6) * clamp((y - 0.15) / 0.7, 0, 1);
    }
    let moving = sweep < 1;
    words.forEach((word) => {
      const own = hover?.word === word;
      let changed = false;
      word.springs.forEach((s, i) => {
        const pos = own ? hover.at : at === null ? null : at - word.start;
        const d = pos === null ? 9 : i + 0.5 - pos;
        const push = 90 * Math.exp((-d * d) / (own ? 1.1 : 3));
        // a stretched space would split the name in two
        const space = word.letters[i].textContent === " ";
        const target = space || push < 0.1 ? 0 : push;
        if (springStep(s, target, dt)) changed = true;
        else Object.assign(s, { x: target, v: 0 });
      });
      if (changed || word.live) paint(word);
      word.live = changed;
      if (changed) moving = true;
    });
    return moving;
  }, signal);

  words.forEach(paint);

  const io = new IntersectionObserver(
    ([entry]) => {
      visible = entry.isIntersecting;
      if (visible && !sweepStart) sweepStart = performance.now();
      wake();
    },
    { rootMargin: "0px 0px -15% 0px" },
  );
  io.observe(root);
  signal.addEventListener("abort", () => io.disconnect());

  if (touch) {
    const onScroll = () => visible && wake();
    window.addEventListener("scroll", onScroll, { signal, passive: true });
    return;
  }
  root.addEventListener(
    "pointermove",
    (e) => {
      const index = names.findIndex((el) =>
        el.parentElement.contains(e.target),
      );
      const word = words[index];
      if (word) {
        const r = word.line.getBoundingClientRect();
        const n = word.letters.length;
        // the icon counts as the first letter
        const at = clamp(((e.clientX - r.left) / r.width) * n, 0.5, n - 0.5);
        hover = { word, at };
      } else hover = null;
      wake();
    },
    { signal },
  );
  root.addEventListener(
    "pointerleave",
    () => {
      hover = null;
      wake();
    },
    { signal },
  );
}

/* ------------------------------------------------- stack of weighted names */
// Sizes never change on hover: a row that grows under the pointer pushes its
// own edge past it, which hovers the next row and makes the list shake.
export function elasticStack(root, { signal, still }) {
  const names = [...root.querySelectorAll("[data-stack-name]")];
  const metrics = names.map((el) => measure(el, el.textContent.trim()));
  const authored = names.map((el) => el.style.fontSize); // from star counts

  let width = 0;
  let base = []; // resting font sizes in px
  let equal = 0; // the size they all share before their stars pull them apart
  let progress = still ? 1 : 0;

  const resize = () => {
    names.forEach((el, i) => (el.style.fontSize = authored[i]));
    width = root.clientWidth;
    base = names.map((el) => parseFloat(getComputedStyle(el).fontSize));
    equal = base.reduce((a, b) => a + b, 0) / base.length;
  };

  const paint = () => {
    const eased = 1 - Math.pow(1 - progress, 4);
    names.forEach((el, i) => {
      const size = equal + (base[i] - equal) * eased;
      el.style.fontSize = `${size.toFixed(2)}px`;
      el.style.fontStretch = `${axisFor(metrics[i], width / size).toFixed(2)}%`;
    });
  };

  const wake = loop((dt) => {
    progress = Math.min(1, progress + dt / 1.1);
    paint();
    return progress < 1;
  }, signal);

  resize();
  paint();
  let seen = width;
  const ro = new ResizeObserver(() => {
    if (root.clientWidth === seen) return;
    seen = root.clientWidth;
    resize();
    paint();
  });
  ro.observe(root);
  signal.addEventListener("abort", () => ro.disconnect());
  if (still) return;

  const io = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      wake();
      io.disconnect();
    },
    { rootMargin: "0px 0px -35% 0px" },
  );
  io.observe(root);
  signal.addEventListener("abort", () => io.disconnect());
}

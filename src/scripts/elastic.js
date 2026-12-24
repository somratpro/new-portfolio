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
  const touch = !window.matchMedia("(hover: hover) and (pointer: fine)")
    .matches;

  // the hero prints the values this script is setting, as it sets them
  const readout = root.parentElement.querySelector("[data-elastic-readout]");

  let widthEm = 0;
  let focus = null; // position along the word, in letters
  let sweepStart = 0;
  let visible = false;

  const resize = () => {
    widthEm = root.clientWidth / parseFloat(getComputedStyle(root).fontSize);
  };

  // find the shared axis value that makes the letters fill the line exactly
  const paint = () => {
    const axis = (i, base) => clamp(base + springs[i].x, MIN, MAX);
    let lo = MIN - 130;
    let hi = MAX;
    for (let k = 0; k < 16; k++) {
      const mid = (lo + hi) / 2;
      let sum = 0;
      for (let i = 0; i < n; i++) sum += widthAt(metrics[i], axis(i, mid));
      if (sum < widthEm) lo = mid;
      else hi = mid;
    }
    letters.forEach((l, i) => {
      l.style.fontStretch = `${axis(i, lo).toFixed(2)}%`;
      // the accent follows attention: the wider the push, the stronger it is
      const heat = clamp(springs[i].x * 1.1, 0, 100);
      l.style.color =
        heat > 1
          ? `color-mix(in oklab, var(--color-accent) ${heat.toFixed(0)}%, currentColor)`
          : "";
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

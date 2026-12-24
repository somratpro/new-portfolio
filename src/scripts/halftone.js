// Prints a photo as halftone dots in the theme's ink colour. The pointer opens
// a lens onto the real photo; activating the button opens it all the way.

export function halftone(button, { signal, still }) {
  const img = button.querySelector("img");
  const canvas = button.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const root = document.documentElement;

  let tone = []; // light theme: dark dots, null where the backdrop was
  let glow = []; // dark theme: light dots
  let cols = 0;
  let rows = 0;
  let cell = 0;
  let w = 0;
  let h = 0;
  let grow = still ? 1 : 0; // 0..1 dots swelling in
  let lens = 0;
  let lensTarget = 0;
  let open = false;
  let started = still;
  let px = 0;
  let py = 0;
  let ink = "";
  let paper = "";
  let raf = 0;
  let last = 0;

  const sample = () => {
    w = button.clientWidth;
    h = button.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cell = Math.max(4.5, w / 96);
    cols = Math.ceil(w / cell);
    rows = Math.ceil(h / cell);
    const small = document.createElement("canvas");
    small.width = cols;
    small.height = rows;
    const s = small.getContext("2d", { willReadFrequently: true });
    // same crop as object-fit: cover
    const k = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const sw = w / k;
    const sh = h / k;
    s.drawImage(
      img,
      (img.naturalWidth - sw) / 2,
      (img.naturalHeight - sh) / 2,
      sw,
      sh,
      0,
      0,
      cols,
      rows,
    );
    const data = s.getImageData(0, 0, cols, rows).data;
    const light = Array.from(
      { length: cols * rows },
      (_, i) =>
        (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) /
        255,
    );
    // lift contrast: features keep their detail, highlights drop out
    tone = light.map((l) => Math.min(1, Math.max(0, (l - 0.08) / 0.68)));

    // Cut the studio backdrop out: spread in from the edges over pale, cool
    // pixels. Skin is warm and the shirt is enclosed, so both survive.
    const backdrop = (i) => {
      const [r, g, b] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
      return tone[i] !== null && r + g + b > 510 && b >= r - 2;
    };
    const queue = [];
    for (let y = 0; y < rows; y++) queue.push(y * cols, y * cols + cols - 1);
    for (let x = 0; x < cols; x++) queue.push(x);
    while (queue.length) {
      const i = queue.pop();
      if (!backdrop(i)) continue;
      tone[i] = null;
      const x = i % cols;
      if (x > 0) queue.push(i - 1);
      if (x < cols - 1) queue.push(i + 1);
      if (i >= cols) queue.push(i - cols);
      if (i < cols * (rows - 1)) queue.push(i + cols);
    }

    // Light dots on a dark page need the full range, or skin burns out to
    // white. Cells on the outline have backdrop mixed in, so they take the
    // darkest value next to them instead of drawing a bright rim.
    glow = light.map((l, i) => {
      if (tone[i] === null) return null;
      const x = i % cols;
      const around = [
        x > 0 ? i - 1 : i,
        x < cols - 1 ? i + 1 : i,
        i >= cols ? i - cols : i,
        i < cols * (rows - 1) ? i + cols : i,
      ];
      const rim = around.some((n) => tone[n] === null);
      const value = rim
        ? Math.min(
            l,
            ...around.filter((n) => tone[n] !== null).map((n) => light[n]),
          )
        : l;
      // never fully off: dark hair and cloth keep a fine dot, so the figure
      // holds its outline against the dark page
      return 0.05 + 0.95 * Math.max(0, (value - 0.06) / 0.94) ** 1.6;
    });
  };

  const draw = () => {
    const styles = getComputedStyle(button);
    ink = styles.color;
    paper = styles.backgroundColor;
    const dark = root.classList.contains("dark");
    ctx.globalCompositeOperation = "source-over";
    ctx.fillStyle = paper;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = ink;
    ctx.beginPath();
    const spread = grow * 2;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const t = (dark ? glow : tone)[y * cols + x];
        if (t === null) continue;
        const local = Math.min(
          1,
          Math.max(0, spread - (x / cols + y / rows) / 2),
        );
        const r =
          cell * (dark ? 0.52 : 0.72) * Math.sqrt(dark ? t : 1 - t) * local;
        if (r < 0.35) continue;
        const cx = (x + 0.5) * cell;
        const cy = (y + 0.5) * cell;
        ctx.moveTo(cx + r, cy);
        ctx.arc(cx, cy, r, 0, 6.283);
      }
    }
    ctx.fill();
    // Show the photo only inside the lens. At fractional sizes the canvas can
    // stop a hair short of the box, and the photo would edge it with a line.
    img.style.clipPath = `circle(${lens > 0.5 ? lens + 1 : 0}px at ${px}px ${py}px)`;
    if (lens > 0.5) {
      ctx.globalCompositeOperation = "destination-out";
      ctx.beginPath();
      ctx.arc(px, py, lens, 0, 6.283);
      ctx.fill();
    }
  };

  const tick = (now) => {
    raf = 0;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    if (started && grow < 1) grow = Math.min(1, grow + dt / 1.3);
    lens += (lensTarget - lens) * (still ? 1 : 1 - Math.exp(-dt * 11));
    draw();
    if ((started && grow < 1) || Math.abs(lensTarget - lens) > 0.5) wake();
  };
  const wake = () => {
    if (raf || signal.aborted) return;
    raf = requestAnimationFrame(tick);
  };

  const setLens = () => {
    lensTarget = open ? Math.hypot(w, h) : 0;
  };
  const locate = (e) => {
    const r = button.getBoundingClientRect();
    px = e.clientX - r.left;
    py = e.clientY - r.top;
  };

  const start = () => {
    sample();
    draw();
    canvas.classList.remove("hidden");

    const ro = new ResizeObserver(() => {
      if (button.clientWidth === w && button.clientHeight === h) return;
      sample();
      setLens();
      wake();
    });
    ro.observe(button);
    const theme = new MutationObserver(wake);
    theme.observe(root, { attributes: true, attributeFilter: ["class"] });
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        started = true;
        wake();
        io.disconnect();
      },
      { threshold: 0.08 },
    );
    io.observe(button);
    signal.addEventListener("abort", () => {
      ro.disconnect();
      theme.disconnect();
      io.disconnect();
      cancelAnimationFrame(raf);
    });

    button.addEventListener(
      "pointermove",
      (e) => {
        if (open || still || e.pointerType !== "mouse") return;
        locate(e);
        lensTarget = w * 0.2;
        wake();
      },
      { signal },
    );
    button.addEventListener(
      "pointerleave",
      () => {
        setLens();
        wake();
      },
      { signal },
    );
    button.addEventListener(
      "click",
      (e) => {
        if (e.detail) locate(e);
        else [px, py] = [w / 2, h / 2]; // keyboard
        open = !open;
        button.setAttribute("aria-pressed", String(open));
        setLens();
        wake();
      },
      { signal },
    );
  };

  if (img.complete && img.naturalWidth) start();
  else img.addEventListener("load", start, { once: true, signal });
}

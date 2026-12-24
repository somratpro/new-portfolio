// Portfolio interactions. Everything registers against one AbortController per
// page view, so client-side navigation never leaves stale listeners behind.
import { elasticRow, elasticStack, elasticWord } from "@/scripts/elastic";
import { halftone } from "@/scripts/halftone";

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

/* -------------------------------------------------- one-off reveals */
function initReveal({ signal }) {
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        io.unobserve(entry.target);
      }),
    { rootMargin: "0px 0px -25% 0px" },
  );
  document.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));
  signal.addEventListener("abort", () => io.disconnect());
}

/* -------------------------------------------------- one prefix, many names */
// "Hugging" stands beside one name at a time and steps to the next as the list
// scrolls by, or to whichever name the pointer or keyboard is on.
function initSeries({ signal }) {
  const prefix = document.querySelector("[data-series-prefix]");
  const items = [...document.querySelectorAll("[data-series-item]")];
  if (!prefix || !items.length) return;
  const passed = new Set();
  let picked = null;

  const update = () => {
    const active = picked ?? items.findLast((el) => passed.has(el)) ?? items[0];
    items.forEach((el) => el.toggleAttribute("data-active", el === active));
    const from = prefix.parentElement.getBoundingClientRect().top;
    const to = active.querySelector("h3").getBoundingClientRect().top;
    prefix.style.translate = `0 ${to - from}px`;
  };

  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach(({ target, isIntersecting }) =>
        isIntersecting ? passed.add(target) : passed.delete(target),
      );
      update();
    },
    // counts every name above the middle of the screen
    { rootMargin: "9999px 0px -50% 0px" },
  );
  items.forEach((el) => {
    io.observe(el);
    const pick = (value) => () => {
      picked = value;
      update();
    };
    el.addEventListener("pointerenter", pick(el), { signal });
    el.addEventListener("pointerleave", pick(null), { signal });
    el.addEventListener("focusin", pick(el), { signal });
    el.addEventListener("focusout", pick(null), { signal });
  });
  const ro = new ResizeObserver(update);
  ro.observe(prefix.parentElement);
  signal.addEventListener("abort", () => {
    io.disconnect();
    ro.disconnect();
  });
}

/* -------------------------------------------------- copy email */
function initCopyButtons({ signal }) {
  document.querySelectorAll("[data-copy-text]").forEach((btn) => {
    const status = btn.querySelector("[data-copy-status]");
    btn.addEventListener(
      "click",
      async () => {
        try {
          await navigator.clipboard.writeText(btn.dataset.copyText);
          status.textContent = "Copied";
        } catch {
          status.textContent = "Press Cmd or Ctrl + C";
          window.getSelection()?.selectAllChildren(btn.firstElementChild);
        }
        setTimeout(() => (status.textContent = "Copy"), 2200);
      },
      { signal },
    );
  });
}

/* -------------------------------------------------- contact form */
function initContactForm({ signal }) {
  const form = document.querySelector("[data-contact-form]");
  if (!form) return;
  const button = form.querySelector("button[type=submit]");
  const label = button.querySelector(".stretch-label");
  const status = form.querySelector("[data-form-status]");

  form.addEventListener(
    "submit",
    async (e) => {
      e.preventDefault();
      button.disabled = true;
      label.textContent = "Sending";
      status.textContent = "";
      try {
        const res = await fetch(form.action, {
          method: "POST",
          body: new FormData(form),
          headers: { Accept: "application/json" },
        });
        if (!res.ok) throw new Error(String(res.status));
        form.reset();
        label.textContent = "Message sent";
        status.textContent = "Thanks, I'll reply by email.";
      } catch {
        label.textContent = "Try again";
        status.textContent =
          "Your message didn't go through. Try again, or email me directly.";
      } finally {
        button.disabled = false;
      }
    },
    { signal },
  );
}

/* --------------------- google calendar booking & modal */
function initCalendarBooking() {
  const modal = document.getElementById("calendar-modal");
  const iframe = document.getElementById("calendar-modal-iframe");
  const loader = document.getElementById("calendar-modal-loader");
  const closeBtn = document.getElementById("calendar-modal-close");

  const openModal = () => {
    if (!modal) return false;

    // Lazy load the iframe only upon opening
    if (
      iframe &&
      (!iframe.getAttribute("src") ||
        iframe.getAttribute("src") === "about:blank")
    ) {
      const targetSrc = iframe.dataset.src;
      if (targetSrc) {
        iframe.src = targetSrc;
        iframe.onload = () => {
          if (loader) {
            loader.classList.add("opacity-0", "pointer-events-none");
            setTimeout(() => loader.classList.add("hidden"), 300);
          }
          iframe.classList.remove("opacity-0");
          iframe.classList.add("opacity-100");
        };
      }
    }

    if (typeof modal.showModal === "function") {
      modal.showModal();
    } else {
      modal.setAttribute("open", "");
    }
    document.documentElement.classList.add("overflow-hidden");
    return true;
  };

  const closeModal = () => {
    if (!modal) return;
    if (typeof modal.close === "function") {
      modal.close();
    } else {
      modal.removeAttribute("open");
    }
    document.documentElement.classList.remove("overflow-hidden");
  };

  if (modal && !modal.dataset.modalBound) {
    modal.dataset.modalBound = "true";

    if (closeBtn) {
      closeBtn.addEventListener("click", closeModal);
    }

    // Dismiss when clicking outside modal box (backdrop)
    modal.addEventListener("click", (e) => {
      const rect = modal.getBoundingClientRect();
      const isInside =
        rect.top <= e.clientY &&
        e.clientY <= rect.top + rect.height &&
        rect.left <= e.clientX &&
        e.clientX <= rect.left + rect.width;
      if (!isInside) {
        closeModal();
      }
    });

    modal.addEventListener("close", () => {
      document.documentElement.classList.remove("overflow-hidden");
    });
    modal.addEventListener("cancel", () => {
      document.documentElement.classList.remove("overflow-hidden");
    });
  }

  const links = document.querySelectorAll("[data-calendar-booking]");
  links.forEach((link) => {
    if (link.dataset.calendarBound) return;
    link.dataset.calendarBound = "true";

    link.addEventListener("click", (e) => {
      if (modal) {
        e.preventDefault();
        openModal();
      }
    });
  });
}

/* -------------------------------------------------- scrollspy */
function initScrollspy({ signal }) {
  const links = new Map();
  document.querySelectorAll("[data-spy]").forEach((link) => {
    const section = document.getElementById(link.dataset.spy);
    if (section) links.set(section, link);
  });
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        const link = links.get(entry.target);
        if (entry.isIntersecting) link.setAttribute("aria-current", "true");
        else link.removeAttribute("aria-current");
      }),
    { rootMargin: "-35% 0px -64% 0px" },
  );
  links.forEach((_, section) => io.observe(section));
  signal.addEventListener("abort", () => io.disconnect());
}

/* -------------------------------------------------- mobile menu */
function initMobileMenu({ signal }) {
  const toggle = document.getElementById("menu-toggle");
  const panel = document.getElementById("mobile-menu");
  if (!toggle || !panel) return;

  const setOpen = (open) => {
    panel.classList.toggle("is-open", open);
    panel.toggleAttribute("inert", !open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "Close" : "Menu";
    document.body.classList.toggle("overflow-hidden", open);
  };

  toggle.addEventListener(
    "click",
    () => setOpen(!panel.classList.contains("is-open")),
    { signal },
  );
  panel.addEventListener(
    "click",
    (e) => e.target.closest("a") && setOpen(false),
    {
      signal,
    },
  );
  document.addEventListener(
    "keydown",
    (e) => {
      if (e.key !== "Escape" || !panel.classList.contains("is-open")) return;
      setOpen(false);
      toggle.focus();
    },
    { signal },
  );
  window
    .matchMedia("(min-width: 1024px)")
    .addEventListener("change", (e) => e.matches && setOpen(false), { signal });
}

/* -------------------------------------------------- elastic type */
async function initElastic(options) {
  const words = document.querySelectorAll("[data-elastic-word]");
  const stacks = document.querySelectorAll("[data-elastic-stack]");
  const rows = document.querySelectorAll("[data-elastic-row]");
  const first = words[0] ?? stacks[0] ?? rows[0];
  if (!first) return;
  // widths can only be measured once the variable font is in
  const { fontWeight, fontFamily } = getComputedStyle(first);
  await document.fonts.load(`${fontWeight} 100px ${fontFamily}`);
  if (options.signal.aborted) return;
  words.forEach((el) => elasticWord(el, options));
  stacks.forEach((el) => elasticStack(el, options));
  rows.forEach((el) => elasticRow(el, options));
}

/* -------------------------------------------------- boot */
let page;
document.addEventListener("astro:page-load", () => {
  page?.abort();
  page = new AbortController();
  const options = { signal: page.signal, still: reducedMotion.matches };

  initElastic(options);
  document
    .querySelectorAll("[data-halftone]")
    .forEach((el) => halftone(el, options));
  initReveal(options);
  initSeries(options);
  initCopyButtons(options);
  initContactForm(options);
  initCalendarBooking();
  initMobileMenu(options);
  initScrollspy(options);
});

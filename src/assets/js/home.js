/* Home: full-page panels that snap one screen at a time, a dot index on the side, and the rotating role word. */
(() => {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const panels = [...document.querySelectorAll(".panel")];
  const dots = document.querySelector(".panel-dots");

  /* side index: one dot per panel; the current one is marked as you scroll */
  if (dots && panels.length) {
    panels.forEach((p) => {
      const a = document.createElement("a");
      a.href = `#${p.id}`;
      a.innerHTML = `<span class="pd-label">${p.dataset.panel}</span><i aria-hidden="true"></i>`;
      a.addEventListener("click", (e) => { e.preventDefault(); p.scrollIntoView({ behavior: reduce ? "auto" : "smooth" }); history.replaceState(null, "", `#${p.id}`); });
      dots.append(a);
    });
    const links = [...dots.children];
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      const i = panels.indexOf(e.target);
      links.forEach((l, j) => l.toggleAttribute("aria-current", i === j));
      panels.forEach((p, j) => p.classList.toggle("is-current", i === j));
      document.body.classList.toggle("on-hero", i === 0);
    }), { threshold: 0.55 });
    panels.forEach((p) => io.observe(p));
  }

  /* PageUp / PageDown and arrow keys step a whole panel (scroll-snap already does this for the wheel and touch) */
  addEventListener("keydown", (e) => {
    if (e.target.closest("input, textarea, select, [contenteditable]") || e.altKey || e.metaKey || e.ctrlKey) return;
    const dir = { PageDown: 1, ArrowDown: 1, " ": e.shiftKey ? -1 : 1, PageUp: -1, ArrowUp: -1 }[e.key];
    if (!dir) return;
    const i = panels.findIndex((p) => p.classList.contains("is-current"));
    const next = panels[i + dir];
    if (!next) return;
    e.preventDefault();
    next.scrollIntoView({ behavior: reduce ? "auto" : "smooth" });
  });

  /* rotating role word */
  const role = document.querySelector(".role-word");
  if (role && !reduce) {
    const words = role.dataset.roles.split("|");
    let i = 0;
    setInterval(() => {
      role.classList.add("out");
      setTimeout(() => { i = (i + 1) % words.length; role.textContent = words[i]; role.classList.remove("out"); }, 250);
    }, 2400);
  }
})();

/* ==========================================================
   Sofora — main
   ========================================================== */
(() => {
  "use strict";

  gsap.registerPlugin(ScrollTrigger);

  /* ---------- helpers ---------- */
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];
  const byId = (id) => PRODUCTS.find((p) => p.id === id);
  const pad2 = (n) => String(n).padStart(2, "0");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mqMobile = window.matchMedia("(max-width: 820px)");

  const store = {
    get(k) {
      try {
        return localStorage.getItem(k);
      } catch (e) {
        return null;
      }
    },
    set(k, v) {
      try {
        localStorage.setItem(k, v);
      } catch (e) {
        /* storage blocked */
      }
    },
  };

  let lang = store.get("sofora-lang") || "fa";
  if (!I18N[lang]) lang = "fa";
  let list = [];
  try {
    list = JSON.parse(store.get("sofora-list") || "[]").filter(byId);
  } catch (e) {
    list = [];
  }

  const state = { filter: "all", q: "", sort: "default", expanded: false };

  const D = (s) =>
    lang === "fa"
      ? String(s).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d])
      : String(s);
  const nf = (n) => D(n);
  const L = (o) => o[lang] || o.en;
  // normalise Arabic/Persian letter variants, digits, ZWNJ and spaces so search matches however it is typed
  const norm = (s) =>
    String(s)
      .toLowerCase()
      .replace(/ي/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/ۀ/g, "ه")
      .replace(/[أإآ]/g, "ا")
      .replace(/[٠-٩]/g, (d) => d.charCodeAt(0) - 0x660)
      .replace(/[۰-۹]/g, (d) => d.charCodeAt(0) - 0x6f0)
      .replace(/[\u200c\u200d\s]+/g, "");
  const t = (key, vars) => {
    let s = I18N[lang] && I18N[lang][key];
    if (s === undefined) s = I18N.en[key];
    if (s === undefined) s = key;
    if (vars && typeof s === "string")
      for (const k in vars) s = s.replace("{" + k + "}", vars[k]);
    return s;
  };

  const fmtMoney = (usd, irt, long) => {
    if (lang === "fa") {
      const v = new Intl.NumberFormat("fa-IR", {
        maximumFractionDigits: 1,
      }).format(irt);
      return v + " میلیون" + (long ? " تومان" : "");
    }
    return "$" + Math.round(usd).toLocaleString("en-US");
  };
  const price = (p, long) => fmtMoney(p.price.usd, p.price.irt, long);

  /* ---------- icons ---------- */
  const svg = (d) =>
    `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    heart: svg(
      '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.3l7.8-7.8 1-1.1a5.5 5.5 0 0 0 0-7.8z"/>',
    ),
    arrow: svg('<path d="M7 17L17 7"/><path d="M8 7h9v9"/>'),
    down: svg('<path d="M12 5v14"/><path d="M6 13l6 6 6-6"/>'),
    grid: svg(
      '<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><rect x="14" y="14" width="6" height="6" rx="1.5"/>',
    ),
    expand: svg(
      '<path d="M15 4h5v5"/><path d="M9 20H4v-5"/><path d="M20 4l-6 6"/><path d="M4 20l6-6"/>',
    ),
    prev: svg('<path d="M19 12H5"/><path d="M11 6l-6 6 6 6"/>'),
    next: svg('<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>'),
    close: svg('<path d="M6 6l12 12"/><path d="M18 6L6 18"/>'),
  };
  $$("[data-icon]").forEach((el) =>
    el.insertAdjacentHTML("afterbegin", ICON[el.dataset.icon] || ""),
  );

  /* ---------- shaped (notched) cards ---------- */
  function roundedPath(pts, r) {
    const n = pts.length;
    let d = "";
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n],
        p1 = pts[i],
        p2 = pts[(i + 1) % n];
      const v1 = [p0[0] - p1[0], p0[1] - p1[1]];
      const v2 = [p2[0] - p1[0], p2[1] - p1[1]];
      const l1 = Math.hypot(v1[0], v1[1]);
      const l2 = Math.hypot(v2[0], v2[1]);
      const rr = Math.min(r, l1 / 2, l2 / 2);
      const a = [p1[0] + (v1[0] / l1) * rr, p1[1] + (v1[1] / l1) * rr];
      const b = [p1[0] + (v2[0] / l2) * rr, p1[1] + (v2[1] / l2) * rr];
      d +=
        (i === 0 ? "M" : "L") +
        a[0].toFixed(1) +
        " " +
        a[1].toFixed(1) +
        " Q" +
        p1[0].toFixed(1) +
        " " +
        p1[1].toFixed(1) +
        " " +
        b[0].toFixed(1) +
        " " +
        b[1].toFixed(1) +
        " ";
    }
    return d + "Z";
  }
  const clip = (el, pts, r) => {
    const v = `path('${roundedPath(pts, r)}')`;
    el.style.clipPath = v;
    el.style.webkitClipPath = v;
  };

  function shapeNotch(el) {
    const w = el.offsetWidth,
      h = el.offsetHeight;
    if (!w || !h) return;
    const n = +el.dataset.notch;
    const r = +(el.dataset.r || 22);
    clip(
      el,
      [
        [0, 0],
        [w - n, 0],
        [w - n, n],
        [w, n],
        [w, h],
        [0, h],
      ],
      r,
    );
  }
  const shapeRO = new ResizeObserver((entries) =>
    entries.forEach((e) => shapeNotch(e.target)),
  );
  const watched = new WeakSet();
  function watchShapes(root = document) {
    $$("[data-notch]", root).forEach((el) => {
      if (!watched.has(el)) {
        watched.add(el);
        shapeRO.observe(el);
      }
      shapeNotch(el);
    });
  }

  const heroCard = $("#heroCard");
  function shapeHero() {
    if (mqMobile.matches) {
      heroCard.style.clipPath = "";
      heroCard.style.webkitClipPath = "";
      return;
    }
    const W = heroCard.offsetWidth,
      H = heroCard.offsetHeight,
      g = 10;
    const tl = $("#nTL"),
      tab = $("#nTab"),
      tr = $("#nTR"),
      br = $("#nBR");
    const tlW = tl.offsetLeft + tl.offsetWidth + g;
    const tlH = tl.offsetTop + tl.offsetHeight + g;
    const tabR = tab.offsetLeft + tab.offsetWidth + g;
    const tabH = tab.offsetTop + tab.offsetHeight + g;
    const trL = tr.offsetLeft - g;
    const trH = tr.offsetTop + tr.offsetHeight + g;
    const brL = br.offsetLeft - g;
    const brT = br.offsetTop - g;
    clip(
      heroCard,
      [
        [0, tlH],
        [tlW, tlH],
        [tlW, tabH],
        [tabR, tabH],
        [tabR, 0],
        [trL, 0],
        [trL, trH],
        [W, trH],
        [W, brT],
        [brL, brT],
        [brL, H],
        [0, H],
      ],
      26,
    );
  }

  /* ---------- sliders ---------- */
  const heroSlides = HERO_IDS.map((id) => ({
    id,
    img: byId(id).img,
    focus: byId(id).focus,
  }));
  const bannerSlides = BANNER_IDS.map((id) => ({ id, img: byId(id).img }));
  const heroGL = new GLSlider($("#heroGL"), heroSlides, {
    type: 0,
    mode: 0,
    duration: 1.7,
  });
  const bannerGL = new GLSlider($("#bannerGL"), bannerSlides, {
    type: 1,
    mode: 1,
    duration: 1.5,
  });

  /* ---------- hero ---------- */
  let heroTimer = null;

  function heroFill(i) {
    const p = byId(HERO_IDS[i]);
    const nx = byId(HERO_IDS[(i + 1) % HERO_IDS.length]);
    $("#heroName").textContent = L(p.name);
    $("#heroSub").textContent = t("hero.from", { p: price(p, true) });
    $("#heroDesc").textContent = L(p.desc);
    $("#hiNum").textContent = D(pad2(i + 1));
    $("#hiTotal").textContent = D(pad2(HERO_IDS.length));
    $("#hiCat").textContent = t("cat." + p.cat);
    $("#heroCat").textContent = t("cat." + p.cat);
    $("#nextThumb").style.backgroundImage = `url(${nx.img})`;
  }

  function heroChange(i) {
    if (reduce) {
      heroFill(i);
      return;
    }
    const lines = ["#heroName", "#heroSub"];
    gsap
      .timeline()
      .to(lines, {
        yPercent: -120,
        duration: 0.45,
        stagger: 0.06,
        ease: "power3.in",
      })
      .add(() => heroFill(i))
      .fromTo(
        lines,
        { yPercent: 120 },
        { yPercent: 0, duration: 0.8, stagger: 0.08, ease: "power3.out" },
      );
    gsap.fromTo(
      ["#heroDesc", "#hiNum", "#hiCat"],
      { opacity: 0, y: 14 },
      {
        opacity: 1,
        y: 0,
        duration: 0.8,
        delay: 0.55,
        stagger: 0.06,
        ease: "power3.out",
      },
    );
  }

  function heroAuto() {
    if (heroTimer) heroTimer.kill();
    gsap.set("#heroProg", { scaleX: 0 });
    if (reduce) return;
    heroTimer = gsap.to("#heroProg", {
      scaleX: 1,
      duration: 6.5,
      ease: "none",
      onComplete: () => {
        if (!heroGL.next()) heroAuto();
      },
    });
  }

  heroGL.onChange = (i) => {
    heroChange(i);
    heroAuto();
  };
  $("#nBR").addEventListener("click", () => heroGL.next());

  // pointer parallax on hero text
  (() => {
    const stage = $("#heroStage");
    const tx = gsap.quickTo(".hero-title", "x", {
      duration: 0.9,
      ease: "power3",
    });
    const ty = gsap.quickTo(".hero-title", "y", {
      duration: 0.9,
      ease: "power3",
    });
    const dx = gsap.quickTo(".hero-desc", "x", {
      duration: 1.1,
      ease: "power3",
    });
    stage.addEventListener("pointermove", (e) => {
      if (mqMobile.matches) return;
      const r = stage.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      tx(nx * 16);
      ty(ny * 10);
      dx(nx * -10);
    });
  })();

  ScrollTrigger.create({
    trigger: "#heroStage",
    start: "top bottom",
    end: "bottom top",
    onToggle: (s) => {
      if (heroTimer) s.isActive ? heroTimer.play() : heroTimer.pause();
    },
  });

  /* ---------- products grid ---------- */
  const grid = $("#grid");
  let cardTween = null;

  function filtered() {
    let arr = PRODUCTS.filter((p) => {
      if (state.filter !== "all" && p.cat !== state.filter) return false;
      if (!state.q) return true;
      const hay = norm(
        p.name.en +
          " " +
          p.name.fa +
          " " +
          I18N.en["cat." + p.cat] +
          " " +
          I18N.fa["cat." + p.cat],
      );
      return hay.includes(state.q);
    });
    if (state.sort === "low")
      arr = [...arr].sort((a, b) => a.price.usd - b.price.usd);
    if (state.sort === "high")
      arr = [...arr].sort((a, b) => b.price.usd - a.price.usd);
    return arr;
  }

  function cardHTML(p) {
    const on = list.includes(p.id);
    return `
      <li class="pcell">
        <article class="pcard" data-id="${p.id}" tabindex="0" aria-label="${L(p.name)}">
          <div class="pcard-body" data-notch="60" data-r="22">
            <div class="pcard-img">
              <img src="${p.img}" alt="${L(p.name)}" loading="lazy" style="object-position:${p.pos}">
              <span class="ptag" dir="auto">${t("cat." + p.cat)}</span>
            </div>
            <div class="pcard-bar">
              <h3 class="bar-name" dir="auto">${L(p.name)}</h3>
              <span class="bar-price" dir="auto">${price(p)}</span>
            </div>
          </div>
          <button class="fav${on ? " on" : ""}" type="button" data-fav="${p.id}" aria-label="Quote list">${ICON.heart}</button>
        </article>
      </li>`;
  }

  function renderCards(animate) {
    const arr = filtered();
    const show = state.expanded ? arr : arr.slice(0, 4);
    grid.innerHTML = show.length
      ? show.map(cardHTML).join("")
      : `<li class="empty" dir="auto">${t("sec.empty")}</li>`;

    const more = $("#more");
    if (arr.length > 4) {
      more.parentElement.style.display = "";
      more.textContent = state.expanded
        ? t("sec.less")
        : t("sec.more", { n: nf(arr.length) });
    } else {
      more.parentElement.style.display = "none";
    }

    watchShapes(grid);
    bindCardFX();

    if (cardTween && cardTween.scrollTrigger) cardTween.scrollTrigger.kill();
    if (cardTween) cardTween.kill();
    cardTween = null;
    if (animate && show.length && !reduce) {
      cardTween = gsap.from($$(".pcard", grid), {
        y: 90,
        opacity: 0,
        duration: 1,
        stagger: 0.1,
        ease: "power3.out",
        scrollTrigger: { trigger: grid, start: "top 88%", once: true },
      });
    }
  }

  function bindCardFX() {
    $$(".pcard", grid).forEach((card) => {
      const img = $(".pcard-img img", card);
      gsap.set(img, { scale: 1.1 });
      const xTo = gsap.quickTo(img, "x", { duration: 0.6, ease: "power3" });
      const yTo = gsap.quickTo(img, "y", { duration: 0.6, ease: "power3" });
      card.addEventListener("pointerenter", () =>
        gsap.to(img, { scale: 1.18, duration: 0.9, ease: "power3.out" }),
      );
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        xTo(((e.clientX - r.left) / r.width - 0.5) * -16);
        yTo(((e.clientY - r.top) / r.height - 0.5) * -16);
      });
      card.addEventListener("pointerleave", () => {
        gsap.to(img, { scale: 1.1, duration: 0.9, ease: "power3.out" });
        xTo(0);
        yTo(0);
      });
    });
  }

  let renderTimer = null;
  const refreshSoon = () => {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(() => ScrollTrigger.refresh(), 250);
  };

  grid.addEventListener("click", (e) => {
    const fav = e.target.closest("[data-fav]");
    if (fav) {
      e.stopPropagation();
      toggleFav(fav.dataset.fav);
      return;
    }
    const card = e.target.closest(".pcard");
    if (card) openModal(card.dataset.id);
  });
  grid.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target.classList.contains("pcard"))
      openModal(e.target.dataset.id);
  });

  $("#chips").addEventListener("click", (e) => {
    const b = e.target.closest(".chip");
    if (!b) return;
    setFilter(b.dataset.f);
  });
  function setFilter(f) {
    state.filter = f;
    $$("#chips .chip").forEach((c) => {
      c.classList.toggle("on", c.dataset.f === f);
      c.setAttribute("aria-pressed", String(c.dataset.f === f));
    });
    renderCards(true);
    refreshSoon();
  }
  $("#sort").addEventListener("change", (e) => {
    state.sort = e.target.value;
    renderCards(true);
    refreshSoon();
  });
  let searchTimer = null;
  $("#q").addEventListener("input", (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.q = norm(e.target.value);
      renderCards(true);
      refreshSoon();
    }, 180);
  });
  $("#more").addEventListener("click", () => {
    state.expanded = !state.expanded;
    renderCards(true);
    refreshSoon();
  });

  // footer category links
  $$("[data-cat]").forEach((a) =>
    a.addEventListener("click", () => setFilter(a.dataset.cat)),
  );

  /* ---------- bento ---------- */
  function fillBento() {
    const big = byId("lounge"),
      small = byId("dune");
    const bi = $("#bigImg");
    bi.src = big.img;
    bi.alt = L(big.name);
    bi.style.objectPosition = big.pos;
    $("#bigSpecs").innerHTML = [
      `${big.size} cm`,
      L(big.fabric),
      `${t("m.warranty")}: ${t("m.years", { n: nf(big.warranty) })}`,
    ]
      .map((s) => `<span dir="auto">${D(s)}</span>`)
      .join("");
    const si = $("#smallImg");
    si.src = small.img;
    si.alt = L(small.name);
    si.style.objectPosition = small.pos;
    $("#smallName").textContent = L(small.name);
  }
  $$("[data-open]").forEach((b) =>
    b.addEventListener("click", () => openModal(b.dataset.open)),
  );

  /* ---------- voices ---------- */
  let vIdx = 0,
    vTimer = null;
  function quoteFill(i) {
    const q = QUOTES[i];
    $("#vQuote").textContent = L(q.q);
    $("#vName").textContent = L(q.n);
    $("#vRole").textContent = L(q.r);
    $("#vAvatar").textContent = [...L(q.n)][0];
    $$("#vDots button").forEach((b, k) => b.classList.toggle("on", k === i));
  }
  function renderDots() {
    $("#vDots").innerHTML = QUOTES.map(
      (_, i) =>
        `<button type="button" data-v="${i}" aria-label="${i + 1}"></button>`,
    ).join("");
    quoteFill(vIdx);
  }
  function quoteGo(i) {
    if (i === vIdx) return;
    vIdx = i;
    const els = ["#vQuote", ".v-by", "#vAvatar"];
    gsap
      .timeline()
      .to(els, {
        opacity: 0,
        y: -14,
        duration: 0.35,
        stagger: 0.04,
        ease: "power2.in",
      })
      .add(() => quoteFill(i))
      .fromTo(
        els,
        { opacity: 0, y: 18 },
        { opacity: 1, y: 0, duration: 0.7, stagger: 0.07, ease: "power3.out" },
      );
  }
  function quoteAuto() {
    clearInterval(vTimer);
    if (!reduce)
      vTimer = setInterval(() => quoteGo((vIdx + 1) % QUOTES.length), 8000);
  }
  $("#vDots").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    quoteGo(+b.dataset.v);
    quoteAuto();
  });

  /* ---------- band ---------- */
  function renderBand() {
    const items = t("band");
    const set = [...items, ...items, ...items]
      .map((s) => `<span dir="auto">${s}</span><i></i>`)
      .join("");
    $("#bandTrack").innerHTML = set + set;
  }
  function startMarquee() {
    if (reduce) return;
    const mq = gsap.to("#bandTrack", {
      xPercent: -50,
      duration: 45,
      ease: "none",
      repeat: -1,
    });
    ScrollTrigger.create({
      onUpdate(self) {
        const v = Math.min(Math.abs(self.getVelocity()) / 350, 7);
        mq.timeScale(1 + v);
        gsap.to(mq, {
          timeScale: 1,
          duration: 1,
          ease: "power2.out",
          overwrite: true,
        });
      },
    });
  }

  /* ---------- banner (showroom) ---------- */
  let bAuto = true,
    bTimer = null;

  function bannerFill(i) {
    const p = byId(BANNER_IDS[i]);
    $("#bName").textContent = L(p.name);
    $("#bDesc").textContent = L(p.desc);
    $("#bCount").textContent =
      D(pad2(i + 1)) + " / " + D(pad2(BANNER_IDS.length));
    $("#bCat").textContent = t("cat." + p.cat);
    $$("#thumbs .thumb").forEach((th, k) => th.classList.toggle("on", k === i));
  }
  function renderThumbs() {
    $("#thumbs").innerHTML = BANNER_IDS.map((id, i) => {
      const p = byId(id);
      return `<button class="thumb${i === 0 ? " on" : ""}" type="button" data-i="${i}" aria-label="${p.name.en}"><img src="${p.img}" alt="" loading="lazy"></button>`;
    }).join("");
  }
  function bannerAuto() {
    if (bTimer) bTimer.kill();
    gsap.set("#bProg", { scaleX: 0 });
    if (!bAuto || reduce) return;
    bTimer = gsap.to("#bProg", {
      scaleX: 1,
      duration: 5.5,
      ease: "none",
      onComplete: () => {
        if (!bannerGL.next()) bannerAuto();
      },
    });
  }
  bannerGL.onChange = (i) => {
    const els = ["#bName", "#bDesc"];
    if (reduce) bannerFill(i);
    else {
      gsap
        .timeline()
        .to(els, {
          opacity: 0,
          y: -10,
          duration: 0.35,
          stagger: 0.05,
          ease: "power2.in",
        })
        .add(() => bannerFill(i))
        .fromTo(
          els,
          { opacity: 0, y: 16 },
          {
            opacity: 1,
            y: 0,
            duration: 0.7,
            stagger: 0.08,
            ease: "power3.out",
          },
        );
    }
    const th = $(`#thumbs .thumb[data-i="${i}"]`);
    if (th) {
      const box = $("#thumbs");
      box.scrollTo({
        left: th.offsetLeft - box.clientWidth / 2 + th.clientWidth / 2,
        behavior: "smooth",
      });
    }
    bannerAuto();
  };
  $("#thumbs").addEventListener("click", (e) => {
    const b = e.target.closest(".thumb");
    if (b) bannerGL.goTo(+b.dataset.i);
  });
  $("#bNext").addEventListener("click", () => bannerGL.next());
  $("#bPrev").addEventListener("click", () => bannerGL.prev());
  $("#bDetails").addEventListener("click", () =>
    openModal(BANNER_IDS[bannerGL.index]),
  );
  $("#autoSwitch").addEventListener("click", (e) => {
    bAuto = !bAuto;
    e.currentTarget.classList.toggle("on", bAuto);
    e.currentTarget.setAttribute("aria-checked", String(bAuto));
    bannerAuto();
  });
  ScrollTrigger.create({
    trigger: "#showroom",
    start: "top bottom",
    end: "bottom top",
    onToggle: (s) => {
      if (bTimer) s.isActive ? bTimer.play() : bTimer.pause();
    },
  });

  /* ---------- quote list ---------- */
  function toggleFav(id) {
    const i = list.indexOf(id);
    if (i > -1) list.splice(i, 1);
    else list.push(id);
    store.set("sofora-list", JSON.stringify(list));
    syncList(true);
  }
  function syncList(bump) {
    $("#listCount").textContent = nf(list.length);
    $$("[data-fav]").forEach((b) =>
      b.classList.toggle("on", list.includes(b.dataset.fav)),
    );
    renderDrawer();
    updateModalBtn();
    if (bump && !reduce)
      gsap.fromTo(
        "#openDrawer",
        { scale: 1.18 },
        { scale: 1, duration: 0.5, ease: "back.out(3)" },
      );
  }

  const totals = () =>
    list
      .map(byId)
      .reduce(
        (a, p) => ({ usd: a.usd + p.price.usd, irt: a.irt + p.price.irt }),
        { usd: 0, irt: 0 },
      );

  function renderDrawer() {
    const items = list.map(byId);
    $("#dList").innerHTML = items.length
      ? items
          .map(
            (p) => `
          <li data-id="${p.id}">
            <img src="${p.img}" alt="" style="object-position:${p.pos}">
            <div><b dir="auto">${L(p.name)}</b><span dir="auto">${price(p, true)}</span></div>
            <button type="button" data-rm="${p.id}" aria-label="Remove">${ICON.close}</button>
          </li>`,
          )
          .join("")
      : `<li class="empty" dir="auto">${t("d.empty")}</li>`;
    const tt = totals();
    $("#dTotal").textContent = items.length
      ? fmtMoney(tt.usd, tt.irt, true)
      : "—";
  }
  $("#dList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-rm]");
    if (b) toggleFav(b.dataset.rm);
  });

  function buildMessage() {
    const items = list.map(byId);
    const lines = items.map(
      (p) => `- ${L(p.name)} (${p.size} cm): ${price(p, true)}`,
    );
    const tt = totals();
    let msg =
      t("wa.hello") +
      "\n" +
      lines.join("\n") +
      "\n\n" +
      t("d.total") +
      ": " +
      fmtMoney(tt.usd, tt.irt, true);
    const name = $("#dName").value.trim(),
      phone = $("#dPhone").value.trim(),
      note = $("#dNote").value.trim();
    if (name) msg += "\n\n" + t("d.name") + ": " + name;
    if (phone) msg += "\n" + t("d.phone") + ": " + phone;
    if (note) msg += "\n" + note;
    return msg;
  }
  $("#dForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (!list.length) {
      gsap.fromTo(
        "#dList",
        { x: -8 },
        { x: 0, duration: 0.6, ease: "elastic.out(1,0.3)" },
      );
      return;
    }
    window.open(
      "https://wa.me/" +
        CONFIG.whatsapp +
        "?text=" +
        encodeURIComponent(buildMessage()),
      "_blank",
      "noopener",
    );
  });
  $("#dCopy").addEventListener("click", async () => {
    if (!list.length) return;
    const btn = $("#dCopy");
    try {
      await navigator.clipboard.writeText(buildMessage());
    } catch (e) {
      /* clipboard blocked */
    }
    btn.textContent = t("d.copied");
    setTimeout(() => {
      btn.textContent = t("d.copy");
    }, 1600);
  });

  /* ---------- modal & drawer ---------- */
  const modal = $("#modal"),
    drawer = $("#drawer"),
    drawerBg = $("#drawerBg");
  let modalId = null,
    lastFocus = null;

  const syncLock = () => {
    const locked =
      modal.classList.contains("open") || drawer.classList.contains("open");
    document.body.style.overflow = locked ? "hidden" : "";
  };

  function fillModal(id) {
    const p = byId(id);
    const img = $("#mImg");
    img.src = p.img;
    img.alt = L(p.name);
    img.style.objectPosition = p.pos;
    $("#mCat").textContent = t("cat." + p.cat);
    $("#mName").textContent = L(p.name);
    $("#mPrice").textContent = price(p, true);
    $("#mDesc").textContent = L(p.desc);
    const rows = [
      [t("m.size"), D(p.size)],
      [t("m.seats"), nf(p.seats)],
      [t("m.fabric"), L(p.fabric)],
      [t("m.warranty"), t("m.years", { n: nf(p.warranty) })],
    ];
    $("#mSpecs").innerHTML = rows
      .map(
        ([k, v]) =>
          `<div><dt dir="auto">${k}</dt><dd dir="auto">${v}</dd></div>`,
      )
      .join("");
    $("#mAsk").href =
      "https://wa.me/" +
      CONFIG.whatsapp +
      "?text=" +
      encodeURIComponent(t("wa.ask") + " " + L(p.name));
    $("#mAsk").textContent = t("m.ask");
    updateModalBtn();
  }
  function updateModalBtn() {
    if (!modalId) return;
    const on = list.includes(modalId);
    const b = $("#mAdd");
    b.textContent = on ? t("m.added") : t("m.add");
    b.classList.toggle("done", on);
  }
  function openModal(id) {
    lastFocus = document.activeElement;
    modalId = id;
    fillModal(id);
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");
    modal.inert = false;
    syncLock();
    $(".x-btn", modal).focus({ preventScroll: true });
  }
  function closeModal() {
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
    modal.inert = true;
    modalId = null;
    syncLock();
    if (lastFocus && lastFocus.focus) {
      lastFocus.focus({ preventScroll: true });
      lastFocus = null;
    }
  }
  $("#mAdd").addEventListener("click", () => {
    if (modalId) toggleFav(modalId);
  });

  function openDrawer() {
    lastFocus = lastFocus || document.activeElement;
    drawer.classList.add("open");
    drawerBg.classList.add("open");
    drawer.setAttribute("aria-hidden", "false");
    drawer.inert = false;
    syncLock();
    const dx = $(".x-btn", drawer);
    if (dx) dx.focus({ preventScroll: true });
  }
  function closeDrawer() {
    drawer.classList.remove("open");
    drawerBg.classList.remove("open");
    drawer.setAttribute("aria-hidden", "true");
    drawer.inert = true;
    syncLock();
    if (lastFocus && lastFocus.focus && !modal.classList.contains("open")) {
      lastFocus.focus({ preventScroll: true });
      lastFocus = null;
    }
  }
  document.addEventListener("click", (e) => {
    const c = e.target.closest("[data-close]");
    if (!c) return;
    if (c.dataset.close === "modal") closeModal();
    if (c.dataset.close === "drawer") closeDrawer();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeModal();
      closeDrawer();
    }
  });
  ["#openDrawer", "#heroQuote", "#footerQuote"].forEach((s) =>
    $(s).addEventListener("click", () => {
      closeModal();
      openDrawer();
    }),
  );

  /* ---------- language ---------- */
  function applyLang() {
    document.documentElement.lang = lang;
    document.body.classList.toggle("fa", lang === "fa");
    store.set("sofora-lang", lang);

    $$("[data-i18n]").forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    $$("[data-i18n-ph]").forEach((el) => {
      el.placeholder = t(el.dataset.i18nPh);
    });
    $$("[data-i18n-aria]").forEach((el) => {
      el.setAttribute("aria-label", t(el.dataset.i18nAria));
    });
    $("#langSwitch").dataset.lang = lang;
    $$(".lang-l").forEach((l) =>
      l.classList.toggle("on", l.dataset.l === lang),
    );
    $("#heroCount").textContent = t("hero.count", { n: nf(PRODUCTS.length) });
    $("#fPhone").textContent = D(CONFIG.phoneLabel);
    $("#fPhone").href = CONFIG.phoneHref;
    $("#dCopy").textContent = t("d.copy");

    heroFill(heroGL.index);
    bannerFill(bannerGL.index);
    fillBento();
    renderDots();
    renderBand();
    syncList(false);
    if (modalId) fillModal(modalId);
  }
  $("#langSwitch").addEventListener("click", () => {
    lang = lang === "fa" ? "en" : "fa";
    applyLang();
    renderCards(false);
    requestAnimationFrame(() => {
      shapeHero();
      watchShapes();
    });
  });

  /* ---------- reveals, parallax, nav ---------- */
  function setupReveals() {
    if (reduce) return;
    $$("[data-reveal]").forEach((el) => {
      gsap.from(el, {
        y: 56,
        opacity: 0,
        duration: 1.1,
        ease: "power3.out",
        delay: parseFloat(el.dataset.reveal) || 0,
        scrollTrigger: { trigger: el, start: "top 90%", once: true },
      });
    });
    // the one scroll moment: the bento cards grow into place
    $$(".bcard, .gray-card, .v-img, .v-card").forEach((el) => {
      gsap.from(el, {
        scale: 0.94,
        duration: 1.2,
        ease: "power3.out",
        scrollTrigger: { trigger: el, start: "top 92%", once: true },
      });
    });
  }
  function setupParallax() {
    if (reduce) return;
    $$(".par").forEach((el) => {
      const img = $("img", el);
      if (!img) return;
      gsap.fromTo(
        img,
        { yPercent: -6 },
        {
          yPercent: 6,
          ease: "none",
          scrollTrigger: {
            trigger: el,
            start: "top bottom",
            end: "bottom top",
            scrub: true,
          },
        },
      );
    });
  }
  window.addEventListener(
    "scroll",
    () => {
      $("#nav").classList.toggle("scrolled", window.scrollY > 30);
    },
    { passive: true },
  );

  /* ---------- intro ---------- */
  function intro() {
    document.body.classList.remove("is-loading");
    shapeHero();
    heroFill(0);
    if (reduce) {
      $(".loader").remove();
      return;
    }
    const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
    tl.to(".loader", { yPercent: -100, duration: 1.1, ease: "power4.inOut" })
      .from(".nav", { yPercent: -130, opacity: 0, duration: 0.9 }, "-=0.5")
      .from(
        "#heroCard",
        { scale: 0.94, opacity: 0, y: 70, duration: 1.3 },
        "<0.05",
      )
      .from(
        ".notch",
        { scale: 0.7, opacity: 0, duration: 0.9, stagger: 0.09 },
        "-=0.9",
      )
      .from(
        ".hero-title .pill-line > span",
        { yPercent: 125, duration: 1, stagger: 0.12 },
        "-=0.7",
      )
      .from(
        [".hero-desc", ".hero-index"],
        { opacity: 0, y: 24, duration: 0.9, stagger: 0.12 },
        "-=0.7",
      )
      .add(() => {
        $(".loader").remove();
        heroAuto();
        bannerAuto();
        quoteAuto();
        startMarquee();
      });
  }

  /* ---------- boot ---------- */
  function boot() {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    window.scrollTo(0, 0);

    renderThumbs();
    applyLang();
    renderCards(true);
    watchShapes();
    shapeHero();
    new ResizeObserver(shapeHero).observe(heroCard);
    mqMobile.addEventListener("change", shapeHero);

    setupReveals();
    setupParallax();

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => {
        shapeHero();
        watchShapes();
        ScrollTrigger.refresh();
      });
    }
    window.addEventListener("load", () => ScrollTrigger.refresh());

    gsap.to(".loader-bar i", {
      scaleX: 0.8,
      duration: 2.4,
      ease: "power2.out",
    });
    const timeout = new Promise((r) => setTimeout(r, 6000));
    Promise.race([Promise.all([heroGL.ready, bannerGL.ready]), timeout]).then(
      () => {
        gsap.to(".loader-bar i", {
          scaleX: 1,
          duration: 0.3,
          overwrite: true,
          onComplete: intro,
        });
      },
    );
  }

  boot();
})();

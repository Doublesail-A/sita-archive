(() => {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.querySelectorAll("img[data-original]").forEach((img) => {
    const fallback = () => {
      if (img.src !== img.dataset.original) img.src = img.dataset.original;
    };
    if (img.complete && !img.naturalWidth) fallback();
    else img.addEventListener("error", fallback, { once: true });
  });
  const isHome = document.body.classList.contains("home-page");
  let panelWidth = 0;
  let panelMetricFrame = 0;
  const syncPanelMetrics = (force = false) => {
    if (!isHome) return;
    window.cancelAnimationFrame(panelMetricFrame);
    panelMetricFrame = window.requestAnimationFrame(() => {
      const viewport = window.visualViewport;
      const width = Math.round(viewport?.width || window.innerWidth);
      const height = Math.round(viewport?.height || window.innerHeight);
      const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
      if (!force && coarsePointer && panelWidth && Math.abs(width - panelWidth) < 32) return;
      panelWidth = width;
      document.documentElement.style.setProperty("--panel-height", `${height}px`);
      document.documentElement.style.setProperty("--panel-width", `${width}px`);
    });
  };
  syncPanelMetrics(true);
  window.addEventListener("resize", () => syncPanelMetrics(false), { passive: true });
  window.addEventListener("orientationchange", () => window.setTimeout(() => syncPanelMetrics(true), 180), { passive: true });
  const loader = document.querySelector("[data-page-loader]");
  if (loader) {
    const hero = document.querySelector("[data-hero-media] img");
    const finish = () => loader.classList.add("is-done");
    if (reducedMotion || location.hash || !hero || hero.complete) finish();
    else {
      hero.addEventListener("load", finish, { once: true });
      hero.addEventListener("error", finish, { once: true });
      window.setTimeout(finish, 1100);
    }
  }

  const revealItems = Array.from(document.querySelectorAll("[data-reveal]"));
  if (reducedMotion || !("IntersectionObserver" in window)) {
    revealItems.forEach((item) => item.classList.add("is-visible"));
  } else {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -9%", threshold: 0.08 },
    );
    revealItems.forEach((item) => observer.observe(item));
  }

  const header = document.querySelector("[data-site-header]");
  const heroMedia = document.querySelector("[data-hero-media]");
  const parallaxItems = Array.from(document.querySelectorAll("[data-parallax]"));
  let ticking = false;
  let previousY = window.scrollY;

  const updateScrollEffects = () => {
    const y = window.scrollY;
    header?.classList.toggle("is-scrolled", y > 38);
    if (header?.classList.contains("site-header--overlay")) {
      const menuOpen = Boolean(document.querySelector("[data-mobile-menu][open]"));
      const movingDown = y > previousY + 3;
      const movingUp = y < previousY - 3;
      if (y < 28 || menuOpen || movingUp) header.classList.remove("is-hidden");
      else if (movingDown && y > 92) header.classList.add("is-hidden");
    }
    if (!reducedMotion && heroMedia instanceof HTMLElement) {
      heroMedia.style.setProperty("--hero-shift", `${Math.min(y * 0.075, 72)}px`);
    }
    if (!reducedMotion) {
      parallaxItems.forEach((item) => {
        if (!(item instanceof HTMLElement)) return;
        const rect = item.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight) return;
        const offset = (window.innerHeight / 2 - (rect.top + rect.height / 2)) * 0.045;
        item.style.setProperty("--parallax-y", `${Math.max(-28, Math.min(28, offset))}px`);
      });
    }
    previousY = y;
    ticking = false;
  };

  const requestScrollUpdate = () => {
    if (ticking) return;
    ticking = true;
    window.requestAnimationFrame(updateScrollEffects);
  };
  updateScrollEffects();
  window.addEventListener("scroll", requestScrollUpdate, { passive: true });

  const snapSections = isHome ? Array.from(document.querySelectorAll("[data-snap-section]")) : [];
  const setActivePanel = (activePanel) => {
    snapSections.forEach((panel) => panel.classList.toggle("is-panel-active", panel === activePanel));
  };

  if (snapSections.length) {
    if (reducedMotion || !("IntersectionObserver" in window)) {
      snapSections.forEach((panel) => panel.classList.add("is-panel-active"));
    } else {
      const panelRatios = new Map();
      const panelObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => panelRatios.set(entry.target, entry.intersectionRatio));
          const activePanel = snapSections.reduce((best, panel) => {
            if (!best) return panel;
            return (panelRatios.get(panel) || 0) > (panelRatios.get(best) || 0) ? panel : best;
          }, null);
          if (activePanel && (panelRatios.get(activePanel) || 0) > 0) setActivePanel(activePanel);
        },
        { rootMargin: "-8% 0px -8%", threshold: [0, 0.12, 0.25, 0.4, 0.58, 0.75] },
      );
      snapSections.forEach((panel) => panelObserver.observe(panel));
    }

  }

  document.querySelectorAll("[data-film-carousel]").forEach((carousel) => {
    const cards = Array.from(carousel.querySelectorAll("[data-film-card]"));
    const filmSection = carousel.closest(".film-section");
    const filmGrid = carousel.querySelector(".film-grid");
    const touchSurface = filmSection || carousel;
    if (cards.length < 2) return;

    let activeIndex = 0;
    let mobilePage = 0;
    let mobilePageCount = 1;
    let mobileVisibleCount = 1;
    let touchStartX = 0;
    let touchStartY = 0;
    let touchConsumed = false;
    let wheelDelta = 0;
    let lastWheel = 0;
    let lastStep = -Infinity;
    const isMobileFilms = () => window.matchMedia("(max-width: 760px)").matches;

    const isFilmPanelAligned = () => {
      if (!(filmSection instanceof HTMLElement)) return false;
      const rect = filmSection.getBoundingClientRect();
      const viewportHeight = window.visualViewport?.height || window.innerHeight;
      const visibleHeight = Math.max(0, Math.min(rect.bottom, viewportHeight) - Math.max(rect.top, 0));
      const visibleRatio = visibleHeight / Math.max(1, Math.min(rect.height, viewportHeight));
      return visibleRatio >= 0.82 && Math.abs(rect.top) <= viewportHeight * 0.2;
    };

    const getFilmDirectionBounds = () => {
      if (isMobileFilms()) {
        return { canMoveBack: mobilePage > 0, canMoveForward: mobilePage < mobilePageCount - 1 };
      }
      return { canMoveBack: activeIndex > 0, canMoveForward: activeIndex < cards.length - 1 };
    };

    const renderFilmTrack = () => {
      if (isMobileFilms() && filmGrid instanceof HTMLElement) {
        const gap = 11;
        const availableHeight = Math.max(120, filmGrid.clientHeight);
        const preferredHeight = window.innerHeight <= 700 ? 126 : 142;
        mobileVisibleCount = Math.max(1, Math.min(3, cards.length, Math.floor((availableHeight + gap) / (preferredHeight + gap))));
        mobilePageCount = Math.ceil(cards.length / mobileVisibleCount);
        mobilePage = Math.min(mobilePage, mobilePageCount - 1);
        const cardHeight = Math.min(188, Math.floor((availableHeight - gap * (mobileVisibleCount - 1)) / mobileVisibleCount));
        cards.forEach((card, index) => {
          const column = Math.floor(index / mobileVisibleCount);
          const row = index % mobileVisibleCount;
          const mobileState = column === mobilePage ? "visible" : column < mobilePage ? "before" : "after";
          card.setAttribute("data-film-mobile-state", mobileState);
          card.style.setProperty("--film-mobile-x", `${(column - mobilePage) * 106}%`);
          card.style.setProperty("--film-mobile-y", `${row * (cardHeight + gap)}px`);
          card.style.setProperty("--film-mobile-h", `${cardHeight}px`);
          card.setAttribute("aria-hidden", mobileState === "visible" ? "false" : "true");
          card.tabIndex = mobileState === "visible" ? 0 : -1;
        });
        return;
      }

      cards.forEach((card) => {
        card.removeAttribute("data-film-mobile-state");
        card.style.removeProperty("--film-mobile-x");
        card.style.removeProperty("--film-mobile-y");
        card.style.removeProperty("--film-mobile-h");
      });
      cards.forEach((card, index) => {
        const state = index === activeIndex ? "main" : index === activeIndex + 1 ? "next" : index < activeIndex ? "before" : "after";
        card.setAttribute("data-film-state", state);
        card.setAttribute("aria-hidden", state === "main" || state === "next" ? "false" : "true");
        card.tabIndex = state === "main" || state === "next" ? 0 : -1;
      });
    };

    const moveFilmTrack = (direction) => {
      if (isMobileFilms()) {
        mobilePage = Math.max(0, Math.min(mobilePageCount - 1, mobilePage + direction));
      } else {
        activeIndex = Math.max(0, Math.min(cards.length - 1, activeIndex + direction));
      }
      renderFilmTrack();
    };

    const canStep = (direction) => {
      const bounds = getFilmDirectionBounds();
      return direction > 0 ? bounds.canMoveForward : bounds.canMoveBack;
    };

    carousel.addEventListener("keydown", (event) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      const direction = event.key === "ArrowRight" ? 1 : -1;
      const bounds = getFilmDirectionBounds();
      if ((direction > 0 && !bounds.canMoveForward) || (direction < 0 && !bounds.canMoveBack)) return;
      event.preventDefault();
      moveFilmTrack(direction);
    });

    window.addEventListener("wheel", (event) => {
      if (event.ctrlKey || event.defaultPrevented || !event.cancelable ||
          document.querySelector("dialog[open], [data-mobile-menu][open]") || !isFilmPanelAligned()) return;
      const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
      if (!delta) return;
      const now = performance.now();
      const gap = now - lastWheel;
      lastWheel = now;
      const direction = Math.sign(delta);
      // Ignore the tail of a trackpad flick, but never extend the lock on each event.
      if (gap < 105 && now - lastStep < 390 && Math.abs(delta) < 55) {
        event.preventDefault();
        return;
      }
      if (!canStep(direction)) return;
      event.preventDefault();
      if (gap > 150 || Math.sign(wheelDelta) !== direction) wheelDelta = 0;
      wheelDelta += delta * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? innerHeight : 1);
      if (Math.abs(wheelDelta) < 32 || now - lastStep < 110) return;
      lastStep = now;
      wheelDelta = 0;
      moveFilmTrack(direction);
    }, { passive: false });

    touchSurface.addEventListener("touchstart", (event) => {
      const touch = event.touches[0];
      if (!touch) return;
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      touchConsumed = false;
    }, { passive: true });

    touchSurface.addEventListener("touchmove", (event) => {
      const touch = event.touches[0];
      if (!touch) return;
      if (event.touches.length !== 1 || !event.cancelable || !isFilmPanelAligned()) return;
      const deltaX = touch.clientX - touchStartX;
      const deltaY = touch.clientY - touchStartY;
      const distance = Math.abs(deltaX) > Math.abs(deltaY) ? deltaX : deltaY;
      if (Math.abs(distance) < 6) return;
      const direction = distance < 0 ? 1 : -1;
      if (!touchConsumed && !canStep(direction)) return;
      event.preventDefault();
      if (touchConsumed || Math.abs(distance) < 36) return;
      touchConsumed = true;
      moveFilmTrack(direction);
    }, { passive: false });

    touchSurface.addEventListener("touchend", () => {
      touchConsumed = false;
    }, { passive: true });

    let filmResizeFrame = 0;
    window.addEventListener("resize", () => {
      window.cancelAnimationFrame(filmResizeFrame);
      filmResizeFrame = window.requestAnimationFrame(renderFilmTrack);
    }, { passive: true });

    if (filmGrid && "ResizeObserver" in window) new ResizeObserver(renderFilmTrack).observe(filmGrid);
    renderFilmTrack();
  });

  const dialog = document.querySelector("[data-video-dialog]");
  const frame = dialog?.querySelector("[data-video-frame]");
  const title = dialog?.querySelector("#video-modal-title");
  const closeButton = dialog?.querySelector("[data-video-close]");

  const closeVideo = () => {
    if (!(dialog instanceof HTMLDialogElement)) return;
    dialog.close();
    if (frame instanceof HTMLIFrameElement) frame.removeAttribute("src");
  };

  const article = document.querySelector("[data-news-video]");
  const poster = article?.querySelector("img");
  if (poster && !poster.closest("a")) {
    const play = document.createElement("button");
    play.type = "button";
    play.className = "news-play";
    play.dataset.videoOpen = "";
    play.dataset.videoId = article.dataset.newsVideo;
    play.dataset.videoTitle = article.dataset.title;
    play.setAttribute("aria-label", "播放 " + article.dataset.title);
    poster.replaceWith(play);
    play.append(poster);
  }

  document.querySelectorAll("[data-video-open]").forEach((button) => {
    button.addEventListener("click", () => {
      if (!(dialog instanceof HTMLDialogElement) || !(frame instanceof HTMLIFrameElement)) return;
      const bvid = button.getAttribute("data-video-id");
      if (!bvid) return;
      const videoTitle = button.getAttribute("data-video-title") || "MOVIE";
      if (title) title.textContent = videoTitle;
      frame.src = `https://player.bilibili.com/player.html?isOutside=true&bvid=${encodeURIComponent(bvid)}&p=1&high_quality=1&danmaku=0&autoplay=0`;
      dialog.showModal();
    });
  });

  closeButton?.addEventListener("click", closeVideo);
  dialog?.addEventListener("click", (event) => {
    if (event.target === dialog) closeVideo();
  });
  dialog?.addEventListener("close", () => {
    if (frame instanceof HTMLIFrameElement) frame.removeAttribute("src");
  });
})();

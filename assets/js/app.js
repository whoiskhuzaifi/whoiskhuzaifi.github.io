// ============================================================================
// MAIN APPLICATION CONTROLLER — APPLE HIG INTERACTIONS, 15-COL DOWNLOADER & MODAL
// ============================================================================

import {
  PROFILE_DATA,
  FALLBACK_PROJECTS,
  DOWNLOADER_PLATFORMS,
} from "./data.js";
import {
  getSupabaseClient,
  fetchPortfolioProjects,
  fetchGuestbookMessages,
  submitGuestbookMessage,
  fetchDownloadStatsMap,
  requestMediaDownload,
} from "./supabase-service.js";

// State Aplikasi
const state = {
  projects: [...FALLBACK_PROJECTS],
  projectSource: "loading",
  activeProjectFilter: "all",
  activePlatformCategory: "all",
  platformSearchQuery: "",
  downloadStats: {},
  activeControllers: new Map(), // platformId -> AbortController
  lastFocusedElement: null,
  modalPrimaryAction: null,
};

// Utilitas Escape HTML untuk mencegah XSS pada data dinamis
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatRelativeDate(isoString) {
  if (!isoString) return "Baru saja";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Baru saja";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

// ============================================================================
// 1. MICRO-INTERACTION RIPPLE & TOAST FEEDBACK (`feedback.md` & `motion.md`)
// ============================================================================
function attachRippleDelegation() {
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  if (prefersReducedMotion) return;

  document.addEventListener("pointerdown", (event) => {
    const target = event.target.closest(".hig-btn, .hig-segment-btn");
    if (!target || target.disabled) return;

    const rect = target.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const ripple = document.createElement("span");
    ripple.className = "click-ripple";
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${event.clientY - rect.top - size / 2}px`;

    target.appendChild(ripple);
    ripple.addEventListener("animationend", () => ripple.remove(), {
      once: true,
    });
  });
}

let toastTimer = null;
function showToast(message) {
  const toastEl = document.getElementById("hig-toast");
  const toastTextEl = document.getElementById("hig-toast-text");
  if (!toastEl || !toastTextEl) return;

  toastTextEl.textContent = message;
  toastEl.classList.add("is-visible");

  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("is-visible");
  }, 3200);
}

// ============================================================================
// 2. APPLE HIG ERROR / ACTION POP-UP MODAL (`alerts.md` & `modality.md`)
// ============================================================================
export function openHigModal({
  badge = "Diagnostik Sistem",
  title = "Tindakan Tidak Dapat Diselesaikan",
  message = "Terjadi kendala saat memproses permintaan Anda.",
  suggestion = "Periksa masukan Anda lalu coba kembali.",
  technicalDetail = "",
  primaryLabel = "Coba Lagi",
  cancelLabel = "Tutup",
  onPrimary = null,
}) {
  const backdrop = document.getElementById("hig-error-modal");
  if (!backdrop) return;

  state.lastFocusedElement = document.activeElement;
  state.modalPrimaryAction = typeof onPrimary === "function" ? onPrimary : null;

  const badgeEl = document.getElementById("modal-badge");
  const titleEl = document.getElementById("modal-title");
  const msgEl = document.getElementById("modal-message");
  const sugEl = document.getElementById("modal-suggestion");
  const techWrapEl = document.getElementById("modal-tech-wrap");
  const techCodeEl = document.getElementById("modal-tech-code");
  const primaryBtn = document.getElementById("modal-primary-btn");
  const cancelBtn = document.getElementById("modal-cancel-btn");

  if (badgeEl) badgeEl.textContent = badge;
  if (titleEl) titleEl.textContent = title;
  if (msgEl) msgEl.textContent = message;
  if (sugEl) sugEl.textContent = suggestion;

  if (techWrapEl && techCodeEl) {
    if (technicalDetail) {
      techWrapEl.hidden = false;
      techCodeEl.textContent = technicalDetail;
    } else {
      techWrapEl.hidden = true;
      techCodeEl.textContent = "";
    }
  }

  if (cancelBtn) {
    cancelBtn.textContent = cancelLabel;
  }

  if (primaryBtn) {
    if (state.modalPrimaryAction) {
      primaryBtn.hidden = false;
      primaryBtn.textContent = primaryLabel;
    } else {
      primaryBtn.hidden = true;
    }
  }

  backdrop.classList.add("is-open");
  backdrop.setAttribute("aria-hidden", "false");
  document.body.style.overflow = "hidden";

  requestAnimationFrame(() => {
    if (state.modalPrimaryAction && primaryBtn) {
      primaryBtn.focus();
    } else if (cancelBtn) {
      cancelBtn.focus();
    }
  });
}

export function closeHigModal() {
  const backdrop = document.getElementById("hig-error-modal");
  if (!backdrop || !backdrop.classList.contains("is-open")) return;

  backdrop.classList.remove("is-open");
  backdrop.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
  state.modalPrimaryAction = null;

  if (
    state.lastFocusedElement &&
    typeof state.lastFocusedElement.focus === "function"
  ) {
    state.lastFocusedElement.focus();
  }
}

function setupModalEvents() {
  const backdrop = document.getElementById("hig-error-modal");
  const cancelBtn = document.getElementById("modal-cancel-btn");
  const primaryBtn = document.getElementById("modal-primary-btn");
  const closeIconBtn = document.getElementById("modal-close-icon");
  const demoModalBtn = document.getElementById("test-error-modal-btn");

  if (cancelBtn) cancelBtn.addEventListener("click", closeHigModal);
  if (closeIconBtn) closeIconBtn.addEventListener("click", closeHigModal);

  if (primaryBtn) {
    primaryBtn.addEventListener("click", () => {
      const action = state.modalPrimaryAction;
      closeHigModal();
      if (typeof action === "function") action();
    });
  }

  if (backdrop) {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeHigModal();
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      closeHigModal();
      closeMobileMenu();
      return;
    }

    // Focus trap saat modal terbuka (`accessibility.md › Full Keyboard Access`)
    if (e.key === "Tab" && backdrop?.classList.contains("is-open")) {
      const focusable = Array.from(
        backdrop.querySelectorAll(
          'button:not([hidden]):not(:disabled), summary, [href], [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  if (demoModalBtn) {
    demoModalBtn.addEventListener("click", () => {
      openHigModal({
        badge: "Simulasi Alert Apple HIG",
        title: "Contoh Pop-Up Diagnostik Sistem",
        message:
          "Modal ini otomatis tampil apabila tautan downloader tidak valid, API freeapi.pro/alldl sibuk, atau terjadi pemblokiran CORS di jaringan.",
        suggestion:
          "Anda dapat menekan tombol Tutup, klik area luar, atau tekan tombol Esc pada papan ketik.",
        technicalDetail:
          "Status: DEMO_MODE · Endpoint: supabase/functions/v1/alldl-proxy -> freeapi.pro/api/alldl",
        primaryLabel: "Fokus ke Downloader",
        cancelLabel: "Tutup",
        onPrimary: () => {
          const firstInput = document.querySelector("#input-tiktok");
          if (firstInput) firstInput.focus();
        },
      });
    });
  }
}

// ============================================================================
// 3. RENDER BIODATA, CERITA LATAR BELAKANG, KONTAK & UCAPAN TERIMA KASIH
// ============================================================================
function renderBiodataAndStory() {
  const bioContainer = document.getElementById("biodata-list");
  if (bioContainer) {
    bioContainer.innerHTML = PROFILE_DATA.biodata
      .map(
        (item) => `
        <div class="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 py-3 border-b border-white/[0.07] last:border-b-0">
          <dt class="text-[0.84rem] font-medium text-[#90909E] shrink-0 sm:w-44">${escapeHtml(
            item.label,
          )}</dt>
          <dd class="text-[0.96rem] font-semibold text-[#F4F4F6] sm:text-right ${
            item.mono ? "font-mono tracking-tight text-[#60A5FA]" : ""
          }">${escapeHtml(item.value)}</dd>
        </div>
      `,
      )
      .join("");
  }

  const storyContainer = document.getElementById("story-paragraphs");
  if (storyContainer) {
    storyContainer.innerHTML = PROFILE_DATA.storyParagraphs
      .map(
        (p) =>
          `<p class="text-[#B8B8C3] leading-relaxed text-[1rem]">${escapeHtml(p)}</p>`,
      )
      .join("");
  }

  const timelineContainer = document.getElementById("story-timeline");
  if (timelineContainer) {
    timelineContainer.innerHTML = PROFILE_DATA.timeline
      .map(
        (step, idx) => `
        <div class="relative pl-7 pb-6 last:pb-0">
          ${
            idx < PROFILE_DATA.timeline.length - 1
              ? `<span class="absolute left-[9px] top-5 bottom-0 w-px bg-gradient-to-b from-[#E11D48] to-[#2563EB]/40" aria-hidden="true"></span>`
              : ""
          }
          <span class="absolute left-0 top-1.5 w-[19px] h-[19px] rounded-full bg-[#121216] border-2 ${
            idx === PROFILE_DATA.timeline.length - 1
              ? "border-[#60A5FA] shadow-[0_0_12px_rgba(59,130,246,0.6)]"
              : "border-[#E11D48]"
          }" aria-hidden="true"></span>
          <span class="inline-block font-mono text-[0.78rem] font-semibold uppercase tracking-wider text-[#FB7185] mb-1">
            ${escapeHtml(step.year)}
          </span>
          <h4 class="text-[1.02rem] font-bold text-[#F4F4F6] mb-1">${escapeHtml(
            step.title,
          )}</h4>
          <p class="text-[0.92rem] text-[#B8B8C3] leading-relaxed">${escapeHtml(
            step.detail,
          )}</p>
        </div>
      `,
      )
      .join("");
  }
}

function renderContacts() {
  const grid = document.getElementById("contacts-grid");
  if (!grid) return;

  grid.innerHTML = PROFILE_DATA.contacts
    .map(
      (c) => `
      <article class="hig-card hig-card-interactive p-4 sm:p-5 flex flex-col justify-between gap-4">
        <div class="flex items-start gap-3.5">
          <div class="w-11 h-11 rounded-2xl bg-[#191920] border border-white/10 flex items-center justify-center text-[#FB7185] shrink-0">
            <div class="w-5 h-5">${c.icon}</div>
          </div>
          <div class="min-w-0 flex-1">
            <h3 class="text-[0.98rem] font-bold text-[#F4F4F6] leading-snug">${escapeHtml(
              c.name,
            )}</h3>
            <p class="text-[0.84rem] font-mono text-[#B8B8C3] break-all mt-0.5">${escapeHtml(
              c.handle,
            )}</p>
          </div>
        </div>
        <div class="flex items-center gap-2.5 pt-1">
          <a
            href="${escapeHtml(c.url)}"
            target="_blank"
            rel="noopener noreferrer"
            class="hig-btn hig-btn-secondary flex-1 text-[0.86rem]"
            aria-label="${escapeHtml(c.actionLabel)} ${escapeHtml(c.name)}"
          >
            <span>${escapeHtml(c.actionLabel)}</span>
            <svg class="w-4 h-4 text-[#60A5FA]" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>
          </a>
          ${
            c.copyValue
              ? `
            <button
              type="button"
              class="hig-btn hig-btn-ghost px-3"
              data-copy="${escapeHtml(c.copyValue)}"
              data-copy-label="${escapeHtml(c.name)}"
              aria-label="Salin ${escapeHtml(c.name)}"
              title="Salin ${escapeHtml(c.name)}"
            >
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            </button>
          `
              : ""
          }
        </div>
      </article>
    `,
    )
    .join("");

  grid.addEventListener("click", async (e) => {
    const copyBtn = e.target.closest("[data-copy]");
    if (!copyBtn) return;
    const text = copyBtn.getAttribute("data-copy");
    const label = copyBtn.getAttribute("data-copy-label") || "Kontak";
    try {
      await navigator.clipboard.writeText(text);
      showToast(`${label} berhasil disalin ke papan klip.`);
    } catch {
      showToast(`${label}: ${text}`);
    }
  });
}

function renderGratitudeSection() {
  const listEl = document.getElementById("gratitude-grid");
  if (!listEl) return;

  listEl.innerHTML = PROFILE_DATA.gratitudeItems
    .map(
      (item, index) => `
      <article class="hig-card ${
        item.featured ? "hig-card-crimson" : ""
      } p-5 sm:p-6 flex flex-col justify-between gap-3">
        <div class="flex items-center justify-between gap-2">
          <span class="inline-flex items-center gap-2 text-[0.78rem] font-mono font-semibold uppercase tracking-wider ${
            item.featured ? "text-[#FB7185]" : "text-[#60A5FA]"
          }">
            <span class="w-1.5 h-1.5 rounded-full ${
              item.featured ? "bg-[#FB7185]" : "bg-[#60A5FA]"
            }" aria-hidden="true"></span>
            ${escapeHtml(item.recipient)}
          </span>
          <span class="font-mono text-[0.76rem] text-[#90909E]">0${index + 1}</span>
        </div>
        <p class="text-[0.98rem] sm:text-[1.02rem] text-[#F4F4F6] leading-relaxed font-medium">
          “${escapeHtml(item.text)}”
        </p>
      </article>
    `,
    )
    .join("");
}

// ============================================================================
// 4. SHOWCASE 5 PROYEK TUGAS (SINKRON DENGAN TABEL `projects` SUPABASE)
// ============================================================================
function renderProjectsSkeleton() {
  const grid = document.getElementById("projects-grid");
  if (!grid) return;

  grid.innerHTML = Array.from({ length: 5 })
    .map(
      () => `
      <div class="hig-card p-5 flex flex-col gap-4" aria-hidden="true">
        <div class="hig-skeleton h-44 w-full"></div>
        <div class="hig-skeleton h-4 w-1/3"></div>
        <div class="hig-skeleton h-6 w-4/5"></div>
        <div class="hig-skeleton h-12 w-full"></div>
        <div class="hig-skeleton h-11 w-full mt-auto"></div>
      </div>
    `,
    )
    .join("");
}

function renderProjectsGrid() {
  const grid = document.getElementById("projects-grid");
  const syncBadge = document.getElementById("projects-sync-badge");
  if (!grid) return;

  if (syncBadge) {
    if (state.projectSource === "supabase") {
      syncBadge.innerHTML = `<span class="status-dot status-dot-success"></span><span>Tersinkron · Supabase Live</span>`;
    } else {
      syncBadge.innerHTML = `<span class="status-dot status-dot-loading"></span><span>Data Resmi · Profile.md</span>`;
    }
  }

  const filtered =
    state.activeProjectFilter === "all"
      ? state.projects
      : state.projects.filter(
          (p) => p.category_slug === state.activeProjectFilter,
        );

  grid.innerHTML = filtered
    .map((proj, index) => {
      const isYouTube = /youtube/i.test(proj.platform);
      const badgeColor = isYouTube
        ? "bg-[#E11D48]/18 text-[#FB7185] border-[#FB7185]/35"
        : "bg-[#2563EB]/18 text-[#60A5FA] border-[#60A5FA]/35";

      const visualPreview = proj.thumbnail_url
        ? `
          <div class="relative h-44 rounded-2xl overflow-hidden bg-[#191920] border border-white/10 group">
            <img
              src="${escapeHtml(proj.thumbnail_url)}"
              alt="Pratinjau ${escapeHtml(proj.title)}"
              loading="lazy"
              decoding="async"
              class="w-full h-full object-cover brightness-90 transition-transform duration-500 group-hover:scale-105"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-[#09090B]/85 via-[#09090B]/20 to-transparent"></div>
            <span class="absolute top-3 left-3 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[0.76rem] font-semibold border bg-[#09090B]/90 text-[#FB7185] border-[#FB7185]/45">
              ${escapeHtml(proj.platform)}
            </span>
            <span class="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-[#E11D48] text-white flex items-center justify-center shadow-lg" aria-hidden="true">
              <svg class="w-4 h-4 ml-0.5" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg>
            </span>
          </div>
        `
        : `
          <div class="relative h-44 rounded-2xl overflow-hidden bg-gradient-to-br from-[#1B131C] via-[#131624] to-[#0D1017] border border-white/10 p-5 flex flex-col justify-between">
            <div class="flex items-center justify-between">
              <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[0.76rem] font-semibold border ${badgeColor}">
                ${escapeHtml(proj.platform)}
              </span>
              <span class="font-mono text-[0.76rem] text-[#90909E]">HCDT · 0${
                proj.display_order || index + 1
              }</span>
            </div>
            <div class="flex items-end justify-between gap-3">
              <div>
                <p class="font-mono text-[0.76rem] uppercase tracking-wider text-[#FB7185]">Educational Reels</p>
                <p class="text-[0.92rem] font-semibold text-[#F4F4F6] mt-0.5">${escapeHtml(
                  proj.course,
                )}</p>
              </div>
              <span class="w-10 h-10 rounded-2xl bg-[#2563EB]/25 border border-[#60A5FA]/40 text-[#60A5FA] flex items-center justify-center shrink-0" aria-hidden="true">
                <svg class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><polygon points="10 8.5 16 12 10 15.5 10 8.5" fill="currentColor" stroke="none"/></svg>
              </span>
            </div>
          </div>
        `;

      return `
        <article class="hig-card hig-card-interactive p-5 flex flex-col justify-between gap-4">
          <div class="flex flex-col gap-3.5">
            ${visualPreview}
            <div>
              <p class="text-[0.8rem] font-semibold text-[#60A5FA] mb-1">${escapeHtml(
                proj.course,
              )}</p>
              <h3 class="text-[1.08rem] font-bold text-[#F4F4F6] leading-snug">${escapeHtml(
                proj.title,
              )}</h3>
              <p class="text-[0.92rem] text-[#B8B8C3] leading-relaxed mt-2">${escapeHtml(
                proj.description,
              )}</p>
            </div>
          </div>
          <div class="pt-2 flex items-center gap-2.5">
            <a
              href="${escapeHtml(proj.url)}"
              target="_blank"
              rel="noopener noreferrer"
              class="hig-btn ${
                isYouTube ? "hig-btn-primary" : "hig-btn-blue"
              } w-full"
              aria-label="Buka proyek ${escapeHtml(proj.title)} di ${escapeHtml(
        proj.platform,
      )}"
            >
              <span>${
                isYouTube ? "Tonton di YouTube" : "Buka Instagram Reels"
              }</span>
              <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>
            </a>
          </div>
        </article>
      `;
    })
    .join("");
}

function setupProjectFilterControls() {
  const container = document.getElementById("project-filter-tabs");
  if (!container) return;

  container.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-project-filter]");
    if (!btn) return;
    const filter = btn.getAttribute("data-project-filter") || "all";
    state.activeProjectFilter = filter;

    container.querySelectorAll("[data-project-filter]").forEach((el) => {
      const active = el.getAttribute("data-project-filter") === filter;
      el.setAttribute("aria-selected", active ? "true" : "false");
      el.classList.toggle("is-active", active);
    });

    renderProjectsGrid();
  });
}

// ============================================================================
// 5. FITUR DOWNLOADER 15 PLATFORMS (1 PLATFORM = 1 KOLOM MANDIRI)
// ============================================================================
function detectMatchingPlatform(rawUrl) {
  try {
    const hostname = new URL(rawUrl).hostname.toLowerCase();
    return (
      DOWNLOADER_PLATFORMS.find((p) =>
        p.domains.some((d) => hostname === d || hostname.endsWith(`.${d}`)),
      ) || null
    );
  } catch {
    return null;
  }
}

function renderDownloaderColumns() {
  const grid = document.getElementById("downloader-grid");
  const counterEl = document.getElementById("downloader-visible-count");
  if (!grid) return;

  const query = state.platformSearchQuery.trim().toLowerCase();

  const visiblePlatforms = DOWNLOADER_PLATFORMS.filter((p) => {
    const matchCategory =
      state.activePlatformCategory === "all" ||
      p.category === state.activePlatformCategory;
    const matchQuery =
      !query ||
      p.name.toLowerCase().includes(query) ||
      p.badge.toLowerCase().includes(query) ||
      p.domains.some((d) => d.includes(query));
    return matchCategory && matchQuery;
  });

  if (counterEl) {
    counterEl.textContent = `Menampilkan ${visiblePlatforms.length} dari 15 kolom platform`;
  }

  if (visiblePlatforms.length === 0) {
    grid.innerHTML = `
      <div class="hig-card p-8 col-span-full text-center flex flex-col items-center gap-3">
        <p class="text-[1.05rem] font-bold text-[#F4F4F6]">Platform Tidak Ditemukan</p>
        <p class="text-[0.92rem] text-[#B8B8C3] max-w-md">
          Tidak ada kolom platform yang cocok dengan kata kunci pencarian Anda. Kosongkan filter untuk melihat ke-15 kolom downloader.
        </p>
        <button type="button" id="reset-platform-filter-btn" class="hig-btn hig-btn-secondary mt-1">
          Tampilkan Semua 15 Platform
        </button>
      </div>
    `;
    const resetBtn = document.getElementById("reset-platform-filter-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        state.activePlatformCategory = "all";
        state.platformSearchQuery = "";
        const searchInput = document.getElementById("platform-search-input");
        if (searchInput) searchInput.value = "";
        document
          .querySelectorAll("[data-platform-cat]")
          .forEach((el) =>
            el.setAttribute(
              "aria-selected",
              el.getAttribute("data-platform-cat") === "all" ? "true" : "false",
            ),
          );
        renderDownloaderColumns();
      });
    }
    return;
  }

  grid.innerHTML = visiblePlatforms
    .map((p) => {
      const usedCount = state.downloadStats[p.id] || 0;
      return `
      <section
        class="hig-card hig-card-interactive platform-column gap-4"
        id="col-${escapeHtml(p.id)}"
        data-platform-id="${escapeHtml(p.id)}"
        data-state="ready"
        aria-labelledby="title-${escapeHtml(p.id)}"
      >
        <!-- Header Kolom Platform -->
        <div class="flex flex-col gap-3">
          <div class="flex items-start justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-11 h-11 rounded-2xl bg-[#191920] border border-white/10 flex items-center justify-center text-[#FB7185] shrink-0">
                <div class="w-5 h-5">${p.icon}</div>
              </div>
              <div class="min-w-0">
                <div class="flex items-center gap-2">
                  <span class="font-mono text-[0.75rem] font-semibold text-[#90909E]">#${escapeHtml(
                    p.number,
                  )}</span>
                  <h3 id="title-${escapeHtml(
                    p.id,
                  )}" class="text-[1.04rem] font-bold text-[#F4F4F6] truncate">
                    ${escapeHtml(p.name)}
                  </h3>
                </div>
                <p class="text-[0.78rem] font-medium text-[#60A5FA] mt-0.5">${escapeHtml(
                  p.badge,
                )}</p>
              </div>
            </div>

            <!-- Indikator Status Kolom (Warna + Ikon Titik + Teks agar aksesibel) -->
            <div
              id="status-pill-${escapeHtml(p.id)}"
              class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[0.76rem] font-semibold text-[#B8B8C3] shrink-0"
              aria-live="polite"
            >
              <span class="status-dot status-dot-ready" id="status-dot-${escapeHtml(
                p.id,
              )}"></span>
              <span id="status-text-${escapeHtml(p.id)}">${
        usedCount > 0 ? `Siap · ${usedCount}x` : "Siap"
      }</span>
            </div>
          </div>

          <!-- Form Input URL & Tombol Ekstraksi -->
          <form class="dl-form flex flex-col gap-2.5" data-platform-id="${escapeHtml(
            p.id,
          )}" novalidate>
            <label for="input-${escapeHtml(
              p.id,
            )}" class="text-[0.8rem] font-medium text-[#B8B8C3]">
              Tautan ${escapeHtml(p.name)}
            </label>
            <div class="flex items-center gap-2">
              <input
                id="input-${escapeHtml(p.id)}"
                name="url"
                type="url"
                inputmode="url"
                autocomplete="off"
                spellcheck="false"
                placeholder="${escapeHtml(p.placeholder)}"
                class="hig-input flex-1 text-[0.88rem]"
              />
              <button
                type="button"
                class="hig-btn hig-btn-ghost px-3 shrink-0"
                data-paste-for="${escapeHtml(p.id)}"
                aria-label="Tempel tautan dari papan klip untuk ${escapeHtml(
                  p.name,
                )}"
                title="Tempel dari Clipboard"
              >
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><rect x="8" y="2" width="8" height="4" rx="1"/></svg>
                <span class="text-[0.8rem]">Tempel</span>
              </button>
            </div>

            <div class="flex items-center gap-2 pt-0.5">
              <button
                type="submit"
                id="btn-${escapeHtml(p.id)}"
                class="hig-btn hig-btn-primary flex-1"
              >
                <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                <span>Unduh ${escapeHtml(p.name)}</span>
              </button>
              <button
                type="button"
                id="cancel-${escapeHtml(p.id)}"
                data-cancel-for="${escapeHtml(p.id)}"
                class="hig-btn hig-btn-secondary px-3.5"
                hidden
                aria-label="Batalkan proses ekstraksi ${escapeHtml(p.name)}"
              >
                Batal
              </button>
            </div>
          </form>
        </div>

        <!-- Area Output Dinamis (Skeleton Loading / Lag Banner / Hasil Unduhan) -->
        <div id="output-${escapeHtml(p.id)}" class="empty:hidden" aria-live="polite"></div>
      </section>
    `;
    })
    .join("");
}

function setColumnStatus(platformId, mode, label) {
  const col = document.getElementById(`col-${platformId}`);
  const dot = document.getElementById(`status-dot-${platformId}`);
  const text = document.getElementById(`status-text-${platformId}`);

  if (col) col.setAttribute("data-state", mode === "lag" ? "loading" : mode);
  if (dot) {
    dot.className = `status-dot status-dot-${mode}`;
  }
  if (text) {
    text.textContent = label;
  }
}

async function executeColumnDownload(platform, rawUrl, bypassDomainCheck = false) {
  const inputEl = document.getElementById(`input-${platform.id}`);
  const submitBtn = document.getElementById(`btn-${platform.id}`);
  const cancelBtn = document.getElementById(`cancel-${platform.id}`);
  const outputEl = document.getElementById(`output-${platform.id}`);

  const cleanUrl = String(rawUrl || "").trim();

  // Validasi URL Kosong atau Bukan HTTP/HTTPS
  let parsedUrl = null;
  try {
    parsedUrl = new URL(cleanUrl);
  } catch {
    parsedUrl = null;
  }

  if (
    !cleanUrl ||
    !parsedUrl ||
    (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:")
  ) {
    if (inputEl) inputEl.classList.add("is-invalid");
    setColumnStatus(platform.id, "error", "URL Tidak Valid");
    openHigModal({
      badge: `Validasi Kolom · ${platform.name}`,
      title: `Masukkan Tautan ${platform.name} yang Valid`,
      message:
        "Kolom tautan masih kosong atau belum diawali dengan protokol https:// yang lengkap.",
      suggestion: `Contoh format yang benar: ${platform.placeholder}`,
      primaryLabel: "Perbaiki Tautan",
      cancelLabel: "Tutup",
      onPrimary: () => {
        if (inputEl) inputEl.focus();
      },
    });
    return;
  }

  if (inputEl) inputEl.classList.remove("is-invalid");

  // Deteksi cerdas bila pengguna menempel tautan platform lain (Agency & Forgiveness Apple HIG)
  if (!bypassDomainCheck) {
    const matchedOther = detectMatchingPlatform(cleanUrl);
    if (matchedOther && matchedOther.id !== platform.id) {
      openHigModal({
        badge: "Deteksi Platform Otomatis",
        title: `Tautan Terdeteksi Milik ${matchedOther.name}`,
        message: `Anda menempelkan tautan ${matchedOther.name} pada kolom ${platform.name}. Apakah Anda ingin memindahkannya langsung ke kolom ${matchedOther.name}?`,
        suggestion:
          "Pilih Pindah & Unduh agar ekstraksi berjalan di kolom platform yang tepat.",
        primaryLabel: `Pindah ke ${matchedOther.name}`,
        cancelLabel: "Tetap di Sini",
        onPrimary: () => {
          // Pastikan semua platform tampil jika sedang terfilter
          if (state.activePlatformCategory !== "all" || state.platformSearchQuery) {
            state.activePlatformCategory = "all";
            state.platformSearchQuery = "";
            renderDownloaderColumns();
          }
          const targetInput = document.getElementById(`input-${matchedOther.id}`);
          const targetCol = document.getElementById(`col-${matchedOther.id}`);
          if (targetInput) targetInput.value = cleanUrl;
          if (targetCol) {
            targetCol.scrollIntoView({ behavior: "smooth", block: "center" });
          }
          executeColumnDownload(matchedOther, cleanUrl, true);
        },
      });
      return;
    }
  }

  // Batalkan request sebelumnya di kolom ini jika ada
  if (state.activeControllers.has(platform.id)) {
    state.activeControllers.get(platform.id).abort();
  }
  const abortController = new AbortController();
  state.activeControllers.set(platform.id, abortController);

  // State Loading Awal (`buttons.md` + `loading.md`)
  setColumnStatus(platform.id, "loading", "Mengekstrak…");
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="hig-spinner" aria-hidden="true"></span><span>Memproses…</span>`;
  }
  if (cancelBtn) cancelBtn.hidden = false;

  if (outputEl) {
    outputEl.innerHTML = `
      <div class="pt-2 border-t border-white/10 flex flex-col gap-2.5" id="loading-box-${escapeHtml(
        platform.id,
      )}">
        <div class="flex items-center gap-3">
          <div class="hig-skeleton w-14 h-14 rounded-xl shrink-0"></div>
          <div class="flex-1 flex flex-col gap-2">
            <div class="hig-skeleton h-4 w-4/5"></div>
            <div class="hig-skeleton h-3.5 w-1/2"></div>
          </div>
        </div>
        <div id="lag-slot-${escapeHtml(platform.id)}"></div>
      </div>
    `;
  }

  const result = await requestMediaDownload({
    targetUrl: cleanUrl,
    platform,
    externalSignal: abortController.signal,
    onLagDetected: () => {
      setColumnStatus(platform.id, "lag", "Koneksi Lambat…");
      const lagSlot = document.getElementById(`lag-slot-${platform.id}`);
      if (lagSlot) {
        lagSlot.innerHTML = `
          <div class="lag-banner flex items-start gap-2.5">
            <span class="hig-spinner border-amber-400/30 border-t-amber-300 mt-0.5" aria-hidden="true"></span>
            <div>
              <p class="font-semibold text-[#FDE68A] leading-snug">Respon server sedikit lambat</p>
              <p class="text-[0.78rem] text-[#FCD34D]/90 mt-0.5">Sistem masih mengekstrak kualitas media terbaik. Anda tetap dapat menggulir halaman atau menekan Batal.</p>
            </div>
          </div>
        `;
      }
    },
  });

  state.activeControllers.delete(platform.id);

  // Kembalikan kondisi tombol
  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.innerHTML = `
      <svg class="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
      <span>Unduh ${escapeHtml(platform.name)}</span>
    `;
  }
  if (cancelBtn) cancelBtn.hidden = true;

  if (result.cancelled) {
    setColumnStatus(platform.id, "ready", "Dibatalkan");
    if (outputEl) outputEl.innerHTML = "";
    showToast(`Ekstraksi ${platform.name} dibatalkan.`);
    return;
  }

  if (!result.ok) {
    setColumnStatus(platform.id, "error", "Gagal Ekstrak");
    if (outputEl) {
      outputEl.innerHTML = `
        <div class="pt-2 border-t border-white/10">
          <p class="text-[0.82rem] text-[#FB7185] font-medium">
            ${escapeHtml(result.error?.title || "Gagal memproses tautan.")}
          </p>
        </div>
      `;
    }
    openHigModal({
      badge: `Downloader · ${platform.name}`,
      title: result.error?.title || `Gagal Mengekstrak ${platform.name}`,
      message:
        result.error?.message ||
        "Layanan downloader belum berhasil mengambil media dari tautan tersebut.",
      suggestion:
        result.error?.suggestion ||
        "Pastikan tautan publik dan coba tekan tombol Coba Lagi.",
      technicalDetail: result.error?.technicalDetail || "",
      primaryLabel: "Coba Lagi",
      cancelLabel: "Tutup",
      onPrimary: () => executeColumnDownload(platform, cleanUrl, true),
    });
    return;
  }

  // Sukses! Tampilkan kartu unduhan di dalam kolom platform
  state.downloadStats[platform.id] = (state.downloadStats[platform.id] || 0) + 1;
  setColumnStatus(
    platform.id,
    "success",
    `Siap Unduh · ${result.latencyMs}ms`,
  );

  const media = result.media;
  if (outputEl) {
    outputEl.innerHTML = `
      <div class="pt-3 border-t border-white/10 flex flex-col gap-3">
        <div class="flex items-start gap-3">
          ${
            media.thumbnail
              ? `<img src="${escapeHtml(
                  media.thumbnail,
                )}" alt="Thumbnail media" loading="lazy" class="w-16 h-16 rounded-xl object-cover bg-[#191920] border border-white/10 shrink-0" />`
              : `<div class="w-14 h-14 rounded-xl bg-[#2563EB]/20 border border-[#60A5FA]/35 flex items-center justify-center text-[#60A5FA] shrink-0 font-mono text-xs font-bold">READY</div>`
          }
          <div class="min-w-0 flex-1">
            <p class="text-[0.9rem] font-bold text-[#F4F4F6] line-clamp-2 leading-snug">${escapeHtml(
              media.title,
            )}</p>
            <p class="text-[0.76rem] font-mono text-[#90909E] mt-1">
              ${escapeHtml(
                [media.author, media.duration, result.via]
                  .filter(Boolean)
                  .join(" · "),
              )}
            </p>
          </div>
        </div>

        <div class="flex flex-wrap gap-2">
          ${media.qualities
            .map(
              (q, idx) => `
              <a
                href="${escapeHtml(q.url)}"
                target="_blank"
                rel="noopener noreferrer"
                download
                class="hig-btn ${
                  idx === 0
                    ? "hig-btn-blue flex-1"
                    : "hig-btn-secondary text-[0.82rem] py-2 px-3"
                }"
              >
                <span>${escapeHtml(q.label)}</span>
              </a>
            `,
            )
            .join("")}
        </div>
      </div>
    `;
  }
}

function setupDownloaderEvents() {
  const grid = document.getElementById("downloader-grid");
  const filterTabs = document.getElementById("platform-filter-tabs");
  const searchInput = document.getElementById("platform-search-input");

  if (grid) {
    // Submit per kolom platform
    grid.addEventListener("submit", (e) => {
      const form = e.target.closest(".dl-form");
      if (!form) return;
      e.preventDefault();
      const platformId = form.getAttribute("data-platform-id");
      const platform = DOWNLOADER_PLATFORMS.find((p) => p.id === platformId);
      const inputEl = document.getElementById(`input-${platformId}`);
      if (!platform || !inputEl) return;
      executeColumnDownload(platform, inputEl.value);
    });

    // Hapus state error merah secara dinamis saat mengetik (`entering-data.md`)
    grid.addEventListener("input", (e) => {
      if (e.target.matches(".hig-input")) {
        e.target.classList.remove("is-invalid");
      }
    });

    // Tombol Tempel Clipboard & Batal
    grid.addEventListener("click", async (e) => {
      const pasteBtn = e.target.closest("[data-paste-for]");
      if (pasteBtn) {
        const platformId = pasteBtn.getAttribute("data-paste-for");
        const inputEl = document.getElementById(`input-${platformId}`);
        if (!inputEl) return;

        try {
          const text = await navigator.clipboard.readText();
          if (text && text.trim()) {
            inputEl.value = text.trim();
            inputEl.classList.remove("is-invalid");
            inputEl.focus();
            showToast("Tautan ditempel dari papan klip.");
          } else {
            inputEl.focus();
            showToast("Papan klip kosong. Tempel secara manual (Ctrl+V).");
          }
        } catch {
          inputEl.focus();
          showToast("Izinkan akses clipboard atau tekan tahan lalu pilih Tempel.");
        }
        return;
      }

      const cancelBtn = e.target.closest("[data-cancel-for]");
      if (cancelBtn) {
        const platformId = cancelBtn.getAttribute("data-cancel-for");
        if (state.activeControllers.has(platformId)) {
          state.activeControllers.get(platformId).abort();
        }
      }
    });
  }

  if (filterTabs) {
    filterTabs.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-platform-cat]");
      if (!btn) return;
      const cat = btn.getAttribute("data-platform-cat") || "all";
      state.activePlatformCategory = cat;

      filterTabs.querySelectorAll("[data-platform-cat]").forEach((el) => {
        const active = el.getAttribute("data-platform-cat") === cat;
        el.setAttribute("aria-selected", active ? "true" : "false");
        el.classList.toggle("is-active", active);
      });

      renderDownloaderColumns();
    });
  }

  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      state.platformSearchQuery = e.target.value || "";
      renderDownloaderColumns();
    });
  }
}

// ============================================================================
// 6. GUESTBOOK / FORM PESAN PENGUNJUNG SUPABASE (`messages`)
// ============================================================================
function renderGuestbookList(messages, ready = true) {
  const container = document.getElementById("guestbook-messages-list");
  if (!container) return;

  if (!ready || !Array.isArray(messages) || messages.length === 0) {
    container.innerHTML = `
      <div class="rounded-2xl bg-[#191920]/75 border border-white/[0.08] p-5 text-center">
        <p class="text-[0.95rem] font-semibold text-[#F4F4F6]">Belum Ada Pesan Publik</p>
        <p class="text-[0.85rem] text-[#B8B8C3] mt-1">
          Jadilah pengunjung pertama yang meninggalkan sapaan, dukungan, atau ajakan diskusi untuk Utsman!
        </p>
      </div>
    `;
    return;
  }

  container.innerHTML = messages
    .map(
      (msg) => `
      <article class="rounded-2xl bg-[#191920]/85 border border-white/[0.08] p-4 flex flex-col gap-2">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="font-bold text-[0.92rem] text-[#F4F4F6] truncate">${escapeHtml(
              msg.sender_name,
            )}</span>
            <span class="px-2 py-0.5 rounded-full text-[0.75rem] font-semibold bg-[#2563EB]/20 text-[#60A5FA] border border-[#60A5FA]/30">
              ${escapeHtml(msg.topic || "Dukungan")}
            </span>
          </div>
          <time class="font-mono text-[0.75rem] text-[#90909E] shrink-0">${escapeHtml(
            formatRelativeDate(msg.created_at),
          )}</time>
        </div>
        <p class="text-[0.9rem] text-[#B8B8C3] leading-relaxed">${escapeHtml(
          msg.message,
        )}</p>
      </article>
    `,
    )
    .join("");
}

function setupGuestbookForm() {
  const form = document.getElementById("guestbook-form");
  const msgInput = document.getElementById("gb-message");
  const charCount = document.getElementById("gb-char-count");
  const submitBtn = document.getElementById("gb-submit-btn");

  if (msgInput && charCount) {
    msgInput.addEventListener("input", () => {
      charCount.textContent = `${msgInput.value.length} / 600`;
    });
  }

  if (!form) return;

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const nameEl = document.getElementById("gb-name");
    const contactEl = document.getElementById("gb-contact");
    const topicEl = document.getElementById("gb-topic");
    const messageEl = document.getElementById("gb-message");

    const payload = {
      senderName: nameEl?.value || "",
      senderContact: contactEl?.value || "",
      topic: topicEl?.value || "Dukungan",
      message: messageEl?.value || "",
    };

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = `<span class="hig-spinner" aria-hidden="true"></span><span>Mengirim Pesan…</span>`;
    }

    const res = await submitGuestbookMessage(payload);

    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.innerHTML = `<span>Kirim Pesan ke Buku Tamu</span>`;
    }

    if (!res.ok) {
      openHigModal({
        badge: "Buku Tamu Supabase",
        title: res.error.title,
        message: res.error.message,
        suggestion: res.error.suggestion,
        technicalDetail: res.error.technicalDetail || "",
        primaryLabel: "Chat via WhatsApp",
        cancelLabel: "Tutup",
        onPrimary: () => {
          const waText = encodeURIComponent(
            `Halo Utsman! Saya ${payload.senderName || "Pengunjung"}: ${payload.message}`,
          );
          window.open(`https://wa.me/6285151608300?text=${waText}`, "_blank", "noopener");
        },
      });
      return;
    }

    form.reset();
    if (charCount) charCount.textContent = "0 / 600";
    showToast("Terima kasih! Pesan Anda telah tersimpan di Supabase.");

    const refreshed = await fetchGuestbookMessages();
    if (refreshed.ready && refreshed.messages.length > 0) {
      renderGuestbookList(refreshed.messages, true);
    } else if (res.entry) {
      renderGuestbookList([res.entry], true);
    }
  });
}

// ============================================================================
// 7. SCROLL ANIMATION, NAVBAR LIQUID GLASS & NETWORK LAG MONITOR
// ============================================================================
function openMobileMenu() {
  const menu = document.getElementById("mobile-nav-drawer");
  const toggleBtn = document.getElementById("mobile-menu-toggle");
  if (!menu) return;
  menu.hidden = false;
  if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "true");
}

function closeMobileMenu() {
  const menu = document.getElementById("mobile-nav-drawer");
  const toggleBtn = document.getElementById("mobile-menu-toggle");
  if (!menu || menu.hidden) return;
  menu.hidden = true;
  if (toggleBtn) toggleBtn.setAttribute("aria-expanded", "false");
}

function setupScrollAndNavigation() {
  const navbar = document.getElementById("main-navbar");
  const mobileToggle = document.getElementById("mobile-menu-toggle");
  const mobileDrawer = document.getElementById("mobile-nav-drawer");

  if (mobileToggle) {
    mobileToggle.addEventListener("click", () => {
      if (mobileDrawer?.hidden) openMobileMenu();
      else closeMobileMenu();
    });
  }

  if (mobileDrawer) {
    mobileDrawer.addEventListener("click", (e) => {
      if (e.target.closest("a")) closeMobileMenu();
    });
  }

  // Scroll-edge Liquid Glass elevation (`liquid-glass.md` Rule 6)
  let ticking = false;
  window.addEventListener(
    "scroll",
    () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        if (navbar) {
          navbar.classList.toggle("is-scrolled", window.scrollY > 24);
        }
        ticking = false;
      });
    },
    { passive: true },
  );

  // Reveal on scroll (`IntersectionObserver` ringan 60fps)
  const revealItems = document.querySelectorAll(".reveal-on-scroll");
  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries, obs) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            obs.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.08, rootMargin: "0px 0px -36px 0px" },
    );
    revealItems.forEach((el) => revealObserver.observe(el));
  } else {
    revealItems.forEach((el) => el.classList.add("is-visible"));
  }

  // Highlight active section in navbar
  const sections = document.querySelectorAll("main section[id], footer[id]");
  const navLinks = document.querySelectorAll(".nav-link[data-section]");
  if ("IntersectionObserver" in window && sections.length > 0) {
    const navObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = entry.target.getAttribute("id");
          navLinks.forEach((link) => {
            link.classList.toggle(
              "is-active",
              link.getAttribute("data-section") === id,
            );
          });
        }
      },
      { rootMargin: "-28% 0px -58% 0px", threshold: 0 },
    );
    sections.forEach((sec) => navObserver.observe(sec));
  }
}

function setupNetworkLagTelemetry() {
  const badgeDot = document.getElementById("telemetry-dot");
  const badgeText = document.getElementById("telemetry-text");

  const updateNetworkState = () => {
    if (!badgeDot || !badgeText) return;
    if (navigator.onLine === false) {
      badgeDot.className = "status-dot status-dot-error";
      badgeText.textContent = "Mode Offline · Data Lokal Aktif";
      return;
    }

    const conn =
      navigator.connection ||
      navigator.mozConnection ||
      navigator.webkitConnection;
    if (conn && (conn.saveData || /2g/i.test(conn.effectiveType || ""))) {
      badgeDot.className = "status-dot status-dot-lag";
      badgeText.textContent = "Koneksi Hemat/Lambat · Mode Ringan Aktif";
      return;
    }

    badgeDot.className = "status-dot status-dot-success";
    badgeText.textContent = "Supabase & 15-Downloader Siap";
  };

  window.addEventListener("online", updateNetworkState);
  window.addEventListener("offline", updateNetworkState);
  updateNetworkState();
}

// ============================================================================
// 8. BOOTSTRAP APLIKASI UTAMA
// ============================================================================
async function bootstrapApp() {
  const bootBar = document.getElementById("top-boot-bar");
  if (bootBar) bootBar.classList.add("is-loading");

  // Render komponen statis seketika tanpa menunggu jaringan (`loading.md`: Show something ASAP)
  renderBiodataAndStory();
  renderProjectsSkeleton();
  renderDownloaderColumns();
  renderContacts();
  renderGratitudeSection();

  attachRippleDelegation();
  setupModalEvents();
  setupProjectFilterControls();
  setupDownloaderEvents();
  setupGuestbookForm();
  setupScrollAndNavigation();
  setupNetworkLagTelemetry();

  // Sinkronisasi asinkron dengan Supabase di latar belakang
  try {
    await getSupabaseClient();
    const [projectsResult, guestbookResult, statsMap] = await Promise.all([
      fetchPortfolioProjects(),
      fetchGuestbookMessages(8),
      fetchDownloadStatsMap(),
    ]);

    state.projects = projectsResult.projects;
    state.projectSource = projectsResult.source;
    state.downloadStats = statsMap || {};

    renderProjectsGrid();
    renderGuestbookList(guestbookResult.messages, guestbookResult.ready);

    // Perbarui badge jumlah pemakaian platform bila ada log di Supabase
    for (const [platformId, count] of Object.entries(state.downloadStats)) {
      if (count > 0) {
        const textEl = document.getElementById(`status-text-${platformId}`);
        if (textEl && textEl.textContent === "Siap") {
          textEl.textContent = `Siap · ${count}x`;
        }
      }
    }
  } catch {
    state.projectSource = "local-seed";
    renderProjectsGrid();
    renderGuestbookList([], false);
  } finally {
    if (bootBar) {
      bootBar.classList.remove("is-loading");
    }
  }
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", bootstrapApp);
} else {
  bootstrapApp();
}

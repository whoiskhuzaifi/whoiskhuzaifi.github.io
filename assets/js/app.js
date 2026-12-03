// Pengendali antarmuka portofolio, 15 kolom downloader, buku tamu, dan navigasi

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

const state = {
  projects: [...FALLBACK_PROJECTS],
  projectSource: "loading",
  activeProjectFilter: "all",
  activePlatformCategory: "all",
  platformSearchQuery: "",
  downloadStats: {},
  activeControllers: new Map(),
  lastFocusedElement: null,
  modalPrimaryAction: null,
};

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

// Efek tekan tombol (ripple) dan notifikasi toast
function attachRippleDelegation() {
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)",
  ).matches;
  if (prefersReducedMotion) return;

  document.addEventListener("pointerdown", (event) => {
    const target = event.target.closest(".btn, .segment-btn");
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
  const toastEl = document.getElementById("site-toast");
  const toastTextEl = document.getElementById("site-toast-text");
  if (!toastEl || !toastTextEl) return;

  toastTextEl.textContent = message;
  toastEl.classList.add("is-visible");

  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.remove("is-visible");
  }, 3200);
}

// Modal diagnostik error
export function openErrorModal({
  badge = "Diagnostik Sistem",
  title = "Tindakan Tidak Dapat Diselesaikan",
  message = "Terjadi kendala saat memproses permintaan Anda.",
  suggestion = "Periksa masukan Anda lalu coba kembali.",
  technicalDetail = "",
  primaryLabel = "Coba Lagi",
  cancelLabel = "Tutup",
  onPrimary = null,
}) {
  const backdrop = document.getElementById("site-error-modal");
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

export function closeErrorModal() {
  const backdrop = document.getElementById("site-error-modal");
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
  const backdrop = document.getElementById("site-error-modal");
  const cancelBtn = document.getElementById("modal-cancel-btn");
  const primaryBtn = document.getElementById("modal-primary-btn");
  const closeIconBtn = document.getElementById("modal-close-icon");
  const demoModalBtn = document.getElementById("test-error-modal-btn");

  if (cancelBtn) cancelBtn.addEventListener("click", closeErrorModal);
  if (closeIconBtn) closeIconBtn.addEventListener("click", closeErrorModal);

  if (primaryBtn) {
    primaryBtn.addEventListener("click", () => {
      const action = state.modalPrimaryAction;
      closeErrorModal();
      if (typeof action === "function") action();
    });
  }

  if (backdrop) {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeErrorModal();
    });
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (backdrop?.classList.contains("is-open")) {
        closeErrorModal();
        return;
      }
      const mobileDrawer = document.getElementById("mobile-nav-drawer");
      if (mobileDrawer && !mobileDrawer.hidden) {
        closeMobileMenu(true);
      }
      return;
    }

    // Pertahankan fokus di dalam dialog saat modal terbuka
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
      openErrorModal({
        badge: "Simulasi Pop-Up Error",
        title: "Contoh Dialog Diagnostik Sistem",
        message:
          "Pop-up ini tampil otomatis apabila tautan downloader tidak valid, API freeapi.pro/alldl sedang sibuk, atau terjadi pemblokiran CORS di jaringan.",
        suggestion:
          "Tekan tombol Tutup, klik area di luar dialog, atau tekan tombol Esc pada papan ketik.",
        technicalDetail:
          "Status: SIMULASI · Endpoint: supabase/functions/v1/alldl-proxy -> freeapi.pro/api/alldl",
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

// Render biodata, latar belakang, kontak, dan ucapan terima kasih
function renderBiodataAndStory() {
  const bioContainer = document.getElementById("biodata-list");
  if (bioContainer) {
    bioContainer.innerHTML = PROFILE_DATA.biodata
      .map(
        (item) => `
        <div class="biodata-row">
          <dt class="biodata-term">${escapeHtml(item.label)}</dt>
          <dd class="biodata-val ${item.mono ? "biodata-val--mono" : ""}">
            ${escapeHtml(item.value)}
          </dd>
        </div>
      `,
      )
      .join("");
  }

  const storyContainer = document.getElementById("story-paragraphs");
  if (storyContainer) {
    storyContainer.innerHTML = PROFILE_DATA.storyParagraphs
      .map((p) => `<p>${escapeHtml(p)}</p>`)
      .join("");
  }

  const timelineContainer = document.getElementById("story-timeline");
  if (timelineContainer) {
    timelineContainer.innerHTML = PROFILE_DATA.timeline
      .map(
        (step) => `
        <div class="timeline-item">
          <span class="timeline-marker" aria-hidden="true"></span>
          <span class="timeline-year">${escapeHtml(step.year)}</span>
          <h4 class="timeline-title">${escapeHtml(step.title)}</h4>
          <p class="timeline-detail">${escapeHtml(step.detail)}</p>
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
      <article class="contact-row">
        <div class="contact-row-top">
          <div class="contact-icon-box">${c.icon}</div>
          <div class="contact-info">
            <h3 class="contact-name">${escapeHtml(c.name)}</h3>
            <p class="contact-handle">${escapeHtml(c.handle)}</p>
          </div>
        </div>
        <div class="contact-actions">
          <a
            href="${escapeHtml(c.url)}"
            target="_blank"
            rel="noopener noreferrer"
            class="btn btn-secondary btn-sm"
            aria-label="${escapeHtml(c.actionLabel)} ${escapeHtml(c.name)}"
          >
            ${escapeHtml(c.actionLabel)}
          </a>
          ${
            c.copyValue
              ? `
            <button
              type="button"
              class="btn btn-ghost btn-sm"
              data-copy="${escapeHtml(c.copyValue)}"
              data-copy-label="${escapeHtml(c.name)}"
              aria-label="Salin ${escapeHtml(c.name)}"
              title="Salin ${escapeHtml(c.name)}"
            >
              Salin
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
      showToast(`${label} disalin ke papan klip.`);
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
      <article class="gratitude-item ${item.featured ? "gratitude-item--featured" : ""}">
        <div class="gratitude-head">
          <span class="gratitude-recipient">${escapeHtml(item.recipient)}</span>
          <span class="gratitude-num">0${index + 1}</span>
        </div>
        <p class="gratitude-quote">"${escapeHtml(item.text)}"</p>
      </article>
    `,
    )
    .join("");
}

// Showcase 5 proyek tugas (sinkron dengan Supabase atau seed lokal)
function renderProjectsSkeleton() {
  const grid = document.getElementById("projects-grid");
  if (!grid) return;

  grid.innerHTML = Array.from({ length: 4 })
    .map(
      () => `
      <div class="project-card" aria-hidden="true">
        <div class="skeleton skeleton-h-44"></div>
        <div class="skeleton skeleton-h-4 skeleton-w-50"></div>
        <div class="skeleton skeleton-h-6 skeleton-w-80"></div>
        <div class="skeleton skeleton-h-12"></div>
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
      syncBadge.innerHTML = `<span class="status-dot status-dot-success" aria-hidden="true"></span><span>Tersinkron · Supabase</span>`;
    } else {
      syncBadge.innerHTML = `<span class="status-dot status-dot-ready" aria-hidden="true"></span><span>Data Profil Lokal</span>`;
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
      const isFeatured =
        state.activeProjectFilter === "all" && Boolean(proj.thumbnail_url);
      const badgeClass = isYouTube ? "project-badge--yt" : "project-badge--ig";
      const orderNum = String(proj.display_order || index + 1).padStart(2, "0");

      const thumbHtml = proj.thumbnail_url
        ? `
          <div class="project-thumb-wrap">
            <img
              src="${escapeHtml(proj.thumbnail_url)}"
              alt="Pratinjau ${escapeHtml(proj.title)}"
              width="480"
              height="270"
              loading="lazy"
              decoding="async"
              class="project-thumb"
            />
          </div>
        `
        : "";

      return `
        <article class="project-card ${isFeatured ? "project-card--featured" : ""}">
          ${thumbHtml}
          <div class="project-body">
            <div class="project-meta-row">
              <span class="project-badge ${badgeClass}">${escapeHtml(proj.platform)}</span>
              <span class="project-order">HCDT · ${escapeHtml(orderNum)}</span>
            </div>
            <p class="project-course">${escapeHtml(proj.course)}</p>
            <h3 class="project-title">${escapeHtml(proj.title)}</h3>
            <p class="project-desc">${escapeHtml(proj.description)}</p>
            <div class="project-actions">
              <a
                href="${escapeHtml(proj.url)}"
                target="_blank"
                rel="noopener noreferrer"
                class="btn ${isYouTube ? "btn-primary" : "btn-blue"} btn-full"
                aria-label="Buka ${escapeHtml(proj.title)} di ${escapeHtml(proj.platform)}"
              >
                ${isYouTube ? "Tonton di YouTube" : "Buka Instagram Reels"}
              </a>
            </div>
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

// Fitur downloader 15 platform (1 platform = 1 kolom)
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
      <div class="dl-empty-card">
        <p class="panel-title">Platform Tidak Ditemukan</p>
        <p class="section-desc">
          Tidak ada kolom platform yang cocok dengan kata kunci pencarian Anda. Atur ulang filter untuk melihat ke-15 kolom downloader.
        </p>
        <button type="button" id="reset-platform-filter-btn" class="btn btn-secondary">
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
        document.querySelectorAll("[data-platform-cat]").forEach((el) => {
          const isAll = el.getAttribute("data-platform-cat") === "all";
          el.setAttribute("aria-selected", isAll ? "true" : "false");
          el.classList.toggle("is-active", isAll);
        });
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
        class="platform-col"
        id="col-${escapeHtml(p.id)}"
        data-platform-id="${escapeHtml(p.id)}"
        data-state="ready"
        aria-labelledby="title-${escapeHtml(p.id)}"
      >
        <div>
          <div class="platform-head">
            <div class="platform-id-wrap">
              <div class="platform-icon-box">${p.icon}</div>
              <div style="min-width: 0;">
                <div class="platform-title-row">
                  <span class="platform-num">#${escapeHtml(p.number)}</span>
                  <h3 id="title-${escapeHtml(p.id)}" class="platform-name">
                    ${escapeHtml(p.name)}
                  </h3>
                </div>
                <p class="platform-badge">${escapeHtml(p.badge)}</p>
              </div>
            </div>

            <div id="status-pill-${escapeHtml(p.id)}" class="status-pill" aria-live="polite">
              <span class="status-dot status-dot-ready" id="status-dot-${escapeHtml(p.id)}" aria-hidden="true"></span>
              <span id="status-text-${escapeHtml(p.id)}">${usedCount > 0 ? `Siap · ${usedCount}x` : "Siap"}</span>
            </div>
          </div>

          <form class="dl-form" style="margin-top: 14px;" data-platform-id="${escapeHtml(p.id)}" novalidate>
            <label for="input-${escapeHtml(p.id)}" class="field-label">
              Tautan ${escapeHtml(p.name)}
            </label>
            <div class="dl-input-row">
              <input
                id="input-${escapeHtml(p.id)}"
                name="url"
                type="url"
                inputmode="url"
                autocomplete="off"
                spellcheck="false"
                placeholder="${escapeHtml(p.placeholder)}"
                class="field-input"
              />
              <button
                type="button"
                class="btn btn-ghost btn-sm"
                data-paste-for="${escapeHtml(p.id)}"
                aria-label="Tempel tautan dari papan klip untuk ${escapeHtml(p.name)}"
                title="Tempel dari Clipboard"
              >
                Tempel
              </button>
            </div>

            <div class="dl-btn-row">
              <button type="submit" id="btn-${escapeHtml(p.id)}" class="btn btn-primary">
                Unduh ${escapeHtml(p.name)}
              </button>
              <button
                type="button"
                id="cancel-${escapeHtml(p.id)}"
                data-cancel-for="${escapeHtml(p.id)}"
                class="btn btn-secondary"
                hidden
                aria-label="Batalkan proses ekstraksi ${escapeHtml(p.name)}"
              >
                Batal
              </button>
            </div>
          </form>
        </div>

        <div id="output-${escapeHtml(p.id)}" class="dl-output" aria-live="polite"></div>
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
  if (dot) dot.className = `status-dot status-dot-${mode}`;
  if (text) text.textContent = label;
}

async function executeColumnDownload(platform, rawUrl, bypassDomainCheck = false) {
  const inputEl = document.getElementById(`input-${platform.id}`);
  const submitBtn = document.getElementById(`btn-${platform.id}`);
  const cancelBtn = document.getElementById(`cancel-${platform.id}`);
  const outputEl = document.getElementById(`output-${platform.id}`);

  const cleanUrl = String(rawUrl || "").trim();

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
    openErrorModal({
      badge: `Validasi · ${platform.name}`,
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

  if (!bypassDomainCheck) {
    const matchedOther = detectMatchingPlatform(cleanUrl);
    if (matchedOther && matchedOther.id !== platform.id) {
      openErrorModal({
        badge: "Deteksi Platform Otomatis",
        title: `Tautan Terdeteksi Milik ${matchedOther.name}`,
        message: `Anda menempelkan tautan ${matchedOther.name} di kolom ${platform.name}. Pindahkan ke kolom ${matchedOther.name} dan mulai unduhan?`,
        suggestion:
          "Pilih Pindah ke Platform agar ekstraksi berjalan di kolom yang sesuai.",
        primaryLabel: `Pindah ke ${matchedOther.name}`,
        cancelLabel: "Tetap di Sini",
        onPrimary: () => {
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

  if (state.activeControllers.has(platform.id)) {
    state.activeControllers.get(platform.id).abort();
  }
  const abortController = new AbortController();
  state.activeControllers.set(platform.id, abortController);

  setColumnStatus(platform.id, "loading", "Mengekstrak...");
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>Memproses...</span>`;
  }
  if (cancelBtn) cancelBtn.hidden = false;

  if (outputEl) {
    outputEl.innerHTML = `
      <div class="dl-loading-box" id="loading-box-${escapeHtml(platform.id)}">
        <div class="dl-loading-row">
          <div class="skeleton skeleton-thumb"></div>
          <div class="skeleton-stack">
            <div class="skeleton skeleton-h-4 skeleton-w-80"></div>
            <div class="skeleton skeleton-h-4 skeleton-w-50"></div>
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
      setColumnStatus(platform.id, "lag", "Koneksi Lambat...");
      const lagSlot = document.getElementById(`lag-slot-${platform.id}`);
      if (lagSlot) {
        lagSlot.innerHTML = `
          <div class="lag-banner">
            <span class="spinner spinner-warn" aria-hidden="true"></span>
            <div>
              <p><strong>Respon server sedang lambat</strong></p>
              <p class="lag-banner-sub">Sistem masih menunggu hasil ekstraksi. Anda dapat menggulir halaman atau menekan Batal.</p>
            </div>
          </div>
        `;
      }
    },
  });

  state.activeControllers.delete(platform.id);

  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.textContent = `Unduh ${platform.name}`;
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
        <div class="dl-error-box">
          <p class="dl-error-text">
            ${escapeHtml(result.error?.title || "Gagal memproses tautan.")}
          </p>
        </div>
      `;
    }
    openErrorModal({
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

  state.downloadStats[platform.id] = (state.downloadStats[platform.id] || 0) + 1;
  setColumnStatus(platform.id, "success", `Siap Unduh · ${result.latencyMs}ms`);

  const media = result.media;
  if (outputEl) {
    outputEl.innerHTML = `
      <div class="dl-result-box">
        <div class="dl-result-head">
          ${
            media.thumbnail
              ? `<img src="${escapeHtml(media.thumbnail)}" alt="Thumbnail ${escapeHtml(media.title)}" width="64" height="64" loading="lazy" class="dl-result-thumb" />`
              : `<div class="dl-result-fallback">MEDIA</div>`
          }
          <div style="min-width: 0; flex: 1;">
            <p class="dl-result-title">${escapeHtml(media.title)}</p>
            <p class="dl-result-meta">
              ${escapeHtml([media.author, media.duration, result.via].filter(Boolean).join(" · "))}
            </p>
          </div>
        </div>

        <div class="dl-qualities">
          ${media.qualities
            .map(
              (q, idx) => `
              <a
                href="${escapeHtml(q.url)}"
                target="_blank"
                rel="noopener noreferrer"
                download
                class="btn ${idx === 0 ? "btn-blue" : "btn-secondary btn-sm"}"
              >
                ${escapeHtml(q.label)}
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

    grid.addEventListener("input", (e) => {
      if (e.target.matches(".field-input")) {
        e.target.classList.remove("is-invalid");
      }
    });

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
            showToast("Papan klip kosong. Tempel manual (Ctrl+V).");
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

// Buku tamu Supabase (loading, empty, dan error state terpisah)
function renderGuestbookList(messages, ready = true, reason = "") {
  const container = document.getElementById("guestbook-messages-list");
  if (!container) return;

  if (!ready) {
    container.innerHTML = `
      <div class="guestbook-state-box">
        <p class="panel-title">Buku Tamu Belum Terhubung</p>
        <p class="section-desc">
          ${escapeHtml(reason || "Koneksi ke tabel messages Supabase belum tersedia saat ini.")}
        </p>
        <a
          href="https://wa.me/6285151608300"
          target="_blank"
          rel="noopener noreferrer"
          class="btn btn-secondary btn-sm"
        >
          Hubungi via WhatsApp
        </a>
      </div>
    `;
    return;
  }

  if (!Array.isArray(messages) || messages.length === 0) {
    container.innerHTML = `
      <div class="guestbook-state-box">
        <p class="panel-title">Belum Ada Pesan Publik</p>
        <p class="section-desc">
          Jadilah pengunjung pertama yang mengirim pesan melalui formulir di samping.
        </p>
      </div>
    `;
    return;
  }

  container.innerHTML = messages
    .map(
      (msg) => `
      <article class="guestbook-msg">
        <div class="guestbook-msg-head">
          <div class="guestbook-sender-wrap">
            <span class="guestbook-sender">${escapeHtml(msg.sender_name)}</span>
            <span class="guestbook-topic">${escapeHtml(msg.topic || "Dukungan")}</span>
          </div>
          <time class="guestbook-time">${escapeHtml(formatRelativeDate(msg.created_at))}</time>
        </div>
        <p class="guestbook-text">${escapeHtml(msg.message)}</p>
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
      submitBtn.innerHTML = `<span class="spinner" aria-hidden="true"></span><span>Mengirim Pesan...</span>`;
    }

    const res = await submitGuestbookMessage(payload);

    if (submitBtn) {
      submitBtn.disabled = false;
      submitBtn.textContent = "Kirim Pesan ke Buku Tamu";
    }

    if (!res.ok) {
      openErrorModal({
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
    showToast("Pesan Anda tersimpan di buku tamu.");

    const refreshed = await fetchGuestbookMessages();
    if (refreshed.ready && refreshed.messages.length > 0) {
      renderGuestbookList(refreshed.messages, true);
    } else if (res.entry) {
      renderGuestbookList([res.entry], true);
    }
  });
}

// Menu toggle mobile, active nav link, scroll reveal, dan telemetri jaringan
function setMobileMenuState(open, returnFocus = false) {
  const menu = document.getElementById("mobile-nav-drawer");
  const toggleBtn = document.getElementById("mobile-menu-toggle");
  const labelEl = document.getElementById("mobile-menu-label");
  const openIcon = document.getElementById("icon-menu-open");
  const closeIcon = document.getElementById("icon-menu-close");
  if (!menu || !toggleBtn) return;

  menu.hidden = !open;
  menu.classList.toggle("is-open", open);
  toggleBtn.setAttribute("aria-expanded", open ? "true" : "false");
  toggleBtn.setAttribute(
    "aria-label",
    open ? "Tutup menu navigasi" : "Buka menu navigasi",
  );

  if (labelEl) labelEl.textContent = open ? "Tutup" : "Menu";
  if (openIcon) openIcon.hidden = open;
  if (closeIcon) closeIcon.hidden = !open;

  if (!open && returnFocus) {
    toggleBtn.focus();
  }
}

function openMobileMenu() {
  setMobileMenuState(true, false);
}

function closeMobileMenu(returnFocus = false) {
  const menu = document.getElementById("mobile-nav-drawer");
  if (!menu || menu.hidden) return;
  setMobileMenuState(false, returnFocus);
}

function setupScrollAndNavigation() {
  const siteHeader = document.getElementById("site-header");
  const navbar = document.getElementById("main-navbar");
  const mobileToggle = document.getElementById("mobile-menu-toggle");
  const mobileDrawer = document.getElementById("mobile-nav-drawer");

  if (mobileToggle && mobileDrawer) {
    mobileToggle.addEventListener("click", () => {
      if (mobileDrawer.hidden) openMobileMenu();
      else closeMobileMenu(false);
    });

    mobileDrawer.addEventListener("click", (e) => {
      if (e.target.closest("a")) closeMobileMenu(false);
    });

    // Tutup drawer saat klik di luar navbar
    document.addEventListener("click", (e) => {
      if (mobileDrawer.hidden) return;
      if (navbar && !navbar.contains(e.target)) {
        closeMobileMenu(false);
      }
    });

    // Tutup drawer otomatis saat layar membesar ke breakpoint desktop
    const desktopMq = window.matchMedia("(min-width: 960px)");
    const onBreakpointChange = (e) => {
      if (e.matches) closeMobileMenu(false);
    };
    if (typeof desktopMq.addEventListener === "function") {
      desktopMq.addEventListener("change", onBreakpointChange);
    }
  }

  let ticking = false;
  window.addEventListener(
    "scroll",
    () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        if (siteHeader) {
          siteHeader.classList.toggle("is-scrolled", window.scrollY > 24);
        }
        ticking = false;
      });
    },
    { passive: true },
  );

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
      { threshold: 0.08, rootMargin: "0px 0px -30px 0px" },
    );
    revealItems.forEach((el) => revealObserver.observe(el));
  } else {
    revealItems.forEach((el) => el.classList.add("is-visible"));
  }

  const sections = document.querySelectorAll("main section[id], footer[id]");
  const navLinks = document.querySelectorAll(".nav-link[data-section]");
  if ("IntersectionObserver" in window && sections.length > 0) {
    const navObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const id = entry.target.getAttribute("id");
          navLinks.forEach((link) => {
            const active = link.getAttribute("data-section") === id;
            link.classList.toggle("is-active", active);
            if (active) link.setAttribute("aria-current", "location");
            else link.removeAttribute("aria-current");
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

async function bootstrapApp() {
  const bootBar = document.getElementById("top-boot-bar");
  if (bootBar) bootBar.classList.add("is-loading");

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
    renderGuestbookList(
      guestbookResult.messages,
      guestbookResult.ready,
      guestbookResult.reason,
    );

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
    renderGuestbookList([], false, "Gagal memuat data awal Supabase.");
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

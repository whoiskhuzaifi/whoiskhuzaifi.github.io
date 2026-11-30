// ============================================================================
// INTEGRASI BACKEND SUPABASE (`@supabase/supabase-js`) & PROXY `alldl`
// ============================================================================

import { APP_CONFIG } from "./config.js";
import { FALLBACK_PROJECTS } from "./data.js";

let supabaseClient = null;
let supabaseInitPromise = null;
let connectionMode = "connecting"; // 'live' | 'degraded' | 'offline'

/**
 * Memuat `@supabase/supabase-js` secara dinamis dengan fallback CDN ganda
 * agar tetap tangguh di GitHub Pages pada koneksi lambat sekalipun.
 */
export async function getSupabaseClient() {
  if (supabaseClient) return supabaseClient;
  if (supabaseInitPromise) return supabaseInitPromise;

  supabaseInitPromise = (async () => {
    const cdnCandidates = [
      "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm",
      "https://esm.sh/@supabase/supabase-js@2",
    ];

    for (const cdnUrl of cdnCandidates) {
      try {
        const mod = await import(cdnUrl);
        if (mod && typeof mod.createClient === "function") {
          supabaseClient = mod.createClient(
            APP_CONFIG.supabaseUrl,
            APP_CONFIG.supabaseAnonKey,
            {
              auth: {
                persistSession: false,
                autoRefreshToken: false,
              },
              global: {
                headers: {
                  "x-application-name": "utsman-portfolio-hig",
                },
              },
            },
          );
          connectionMode = "live";
          return supabaseClient;
        }
      } catch {
        // Lanjut ke kandidat CDN berikutnya
      }
    }

    connectionMode = "degraded";
    supabaseInitPromise = null;
    return null;
  })();

  return supabaseInitPromise;
}

export function getConnectionMode() {
  return connectionMode;
}

/**
 * Mengambil daftar proyek dari tabel `public.projects` di Supabase.
 * Jika tabel belum dimigrasikan atau kosong, otomatis menampilkan 5 proyek resmi `Profile.md`.
 */
export async function fetchPortfolioProjects() {
  try {
    const client = await getSupabaseClient();
    if (!client) {
      return { projects: [...FALLBACK_PROJECTS], source: "local-seed" };
    }

    const { data, error } = await client
      .from("projects")
      .select("id, title, course, platform, category_slug, description, url, thumbnail_url, display_order")
      .eq("is_published", true)
      .order("display_order", { ascending: true });

    if (error || !Array.isArray(data) || data.length === 0) {
      return {
        projects: [...FALLBACK_PROJECTS],
        source: "local-seed",
        note: error ? error.message : "Tabel projects kosong, menampilkan data Profile.md",
      };
    }

    connectionMode = "live";
    return { projects: data, source: "supabase" };
  } catch {
    return { projects: [...FALLBACK_PROJECTS], source: "local-seed" };
  }
}

/**
 * Mengambil pesan terbaru dari tabel `public.messages` (Guestbook).
 */
export async function fetchGuestbookMessages(limit = 8) {
  try {
    const client = await getSupabaseClient();
    if (!client) {
      return { messages: [], ready: false, reason: "SDK Supabase belum termuat." };
    }

    const { data, error } = await client
      .from("messages")
      .select("id, sender_name, topic, message, created_at")
      .eq("is_public", true)
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      return {
        messages: [],
        ready: false,
        reason: error.message,
      };
    }

    return { messages: data || [], ready: true };
  } catch (err) {
    return {
      messages: [],
      ready: false,
      reason: err instanceof Error ? err.message : "Kendala jaringan.",
    };
  }
}

/**
 * Mengirim pesan pengunjung ke tabel `public.messages` di Supabase.
 */
export async function submitGuestbookMessage({
  senderName,
  senderContact,
  topic,
  message,
}) {
  const cleanName = String(senderName || "").trim();
  const cleanContact = String(senderContact || "").trim();
  const cleanTopic = String(topic || "Dukungan").trim();
  const cleanMessage = String(message || "").trim();

  if (cleanName.length < 2) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_NAME",
        title: "Nama Pengirim Terlalu Pendek",
        message: "Masukkan nama Anda minimal 2 karakter sebelum mengirim pesan.",
        suggestion: "Periksa kolom Nama Lengkap pada formulir pesan.",
      },
    };
  }

  if (cleanMessage.length < 3) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_MESSAGE",
        title: "Isi Pesan Belum Lengkap",
        message: "Tuliskan pesan minimal 3 karakter agar dapat disimpan ke buku tamu.",
        suggestion: "Lengkapi kolom Pesan lalu tekan tombol Kirim Pesan.",
      },
    };
  }

  const client = await getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      error: {
        code: "SUPABASE_CLIENT_UNAVAILABLE",
        title: "Koneksi Database Belum Siap",
        message: "Pustaka @supabase/supabase-js tidak dapat dimuat pada koneksi saat ini.",
        suggestion: "Periksa jaringan internet Anda atau hubungi langsung melalui WhatsApp/Gmail.",
      },
    };
  }

  try {
    const payload = {
      sender_name: cleanName.slice(0, 80),
      sender_contact: cleanContact ? cleanContact.slice(0, 120) : null,
      topic: cleanTopic,
      message: cleanMessage.slice(0, 600),
      is_public: true,
    };

    const { data, error } = await client
      .from("messages")
      .insert([payload])
      .select("id, sender_name, topic, message, created_at")
      .single();

    if (error) {
      const isMissingTable =
        /relation .* does not exist|schema cache|42P01|PGRST205/i.test(
          `${error.message} ${error.code || ""} ${error.details || ""}`,
        );

      return {
        ok: false,
        error: {
          code: error.code || "SUPABASE_INSERT_ERROR",
          title: isMissingTable
            ? "Tabel Buku Tamu Belum Diaktifkan"
            : "Pesan Tidak Dapat Disimpan",
          message: isMissingTable
            ? "Skema tabel `messages` belum dijalankan pada proyek Supabase ini."
            : error.message || "Terjadi kendala saat menyimpan pesan ke Supabase.",
          suggestion: isMissingTable
            ? "Jalankan file `supabase_schema.sql` di Supabase SQL Editor, atau kirim pesan via WhatsApp."
            : "Silakan coba lagi beberapa saat atau gunakan tombol kontak WhatsApp/Email.",
          technicalDetail: `Supabase [${error.code || "ERR"}]: ${error.message}`,
        },
      };
    }

    return { ok: true, entry: data };
  } catch (err) {
    return {
      ok: false,
      error: {
        code: "NETWORK_EXCEPTION",
        title: "Gagal Menghubungi Server Supabase",
        message: "Permintaan pengiriman pesan terputus karena kendala jaringan.",
        suggestion: "Pastikan perangkat terhubung ke internet lalu tekan Coba Lagi.",
        technicalDetail: err instanceof Error ? err.message : String(err),
      },
    };
  }
}

/**
 * Mengambil statistik penggunaan per platform dari view `platform_download_stats`.
 */
export async function fetchDownloadStatsMap() {
  try {
    const client = await getSupabaseClient();
    if (!client) return {};

    const { data, error } = await client
      .from("platform_download_stats")
      .select("platform_id, success_count, total_requests");

    if (error || !Array.isArray(data)) return {};

    const map = {};
    for (const row of data) {
      if (row?.platform_id) {
        map[row.platform_id] = Number(row.total_requests || row.success_count || 0);
      }
    }
    return map;
  } catch {
    return {};
  }
}

/**
 * Mencatat penggunaan downloader ke tabel `public.download_logs` secara asinkron (non-blocking).
 */
export async function recordDownloadLog({
  platformId,
  platformName,
  status,
  sourceUrl,
  latencyMs,
  errorReason = null,
}) {
  try {
    const client = await getSupabaseClient();
    if (!client) return;

    let sourceDomain = null;
    try {
      sourceDomain = new URL(sourceUrl).hostname.replace(/^www\./, "");
    } catch {
      sourceDomain = null;
    }

    await client.from("download_logs").insert([
      {
        platform_id: platformId,
        platform_name: platformName,
        status,
        source_domain: sourceDomain,
        latency_ms: typeof latencyMs === "number" ? Math.round(latencyMs) : null,
        error_reason: errorReason ? String(errorReason).slice(0, 200) : null,
      },
    ]);
  } catch {
    // Pencatatan statistik bersifat opsional; jangan ganggu alur pengguna
  }
}

/**
 * Menormalisasi berbagai kemungkinan struktur JSON dari `freeapi.pro/api/alldl`
 * agar UI selalu menampilkan tombol download kualitas video/audio dengan rapi.
 */
export function normalizeAllDlPayload(raw, fallbackPlatformName = "Media") {
  if (!raw || typeof raw !== "object") return null;

  const root = raw.mediaInfo || raw.data || raw.result || raw;
  if (!root || typeof root !== "object") return null;

  const title =
    root.title ||
    root.caption ||
    root.description ||
    root.filename ||
    raw.title ||
    `Hasil Ekstraksi ${fallbackPlatformName}`;

  const thumbnail =
    root.thumbnail ||
    root.cover ||
    root.image ||
    root.picture ||
    raw.thumbnail ||
    null;

  const duration =
    root.duration ||
    root.durationFormatted ||
    (typeof root.durationSeconds === "number" ? `${root.durationSeconds} dtk` : null);

  const author =
    (typeof root.author === "string" ? root.author : root.author?.name || root.author?.nickname) ||
    root.uploader ||
    root.owner ||
    null;

  const directVideo =
    root.videoUrl ||
    root.video_url ||
    root.hd ||
    root.sd ||
    root.nowm ||
    (typeof root.url === "string" && !/\.mp3(\?|$)/i.test(root.url) ? root.url : null) ||
    (typeof root.downloadUrl === "string" ? root.downloadUrl : null);

  const directAudio =
    root.audioUrl ||
    root.audio_url ||
    root.music ||
    root.mp3 ||
    (typeof root.url === "string" && /\.mp3(\?|$)/i.test(root.url) ? root.url : null);

  const rawLists = [
    ...(Array.isArray(root.qualities) ? root.qualities : []),
    ...(Array.isArray(root.medias) ? root.medias : []),
    ...(Array.isArray(root.formats) ? root.formats : []),
    ...(Array.isArray(root.links) ? root.links : []),
    ...(Array.isArray(root.downloads) ? root.downloads : []),
  ];

  const qualities = [];
  const seenUrls = new Set();

  for (const item of rawLists) {
    if (!item || typeof item !== "object") continue;
    const itemUrl = item.url || item.downloadUrl || item.link || item.src;
    if (typeof itemUrl !== "string" || !/^https?:\/\//i.test(itemUrl)) continue;
    if (seenUrls.has(itemUrl)) continue;
    seenUrls.add(itemUrl);

    const qualityLabel =
      item.quality || item.resolution || item.label || item.type || "Unduhan";
    const ext = (item.format || item.extension || item.ext || "").toUpperCase();
    const size = item.size || item.formattedSize || "";

    qualities.push({
      label: [qualityLabel, ext, size].filter(Boolean).join(" · "),
      url: itemUrl,
      isAudio: /audio|mp3|m4a|opus/i.test(`${qualityLabel} ${ext}`),
    });
  }

  // Jika hanya ada directVideo/directAudio tanpa array qualities, tambahkan ke opsi utama
  if (typeof directVideo === "string" && /^https?:\/\//i.test(directVideo) && !seenUrls.has(directVideo)) {
    qualities.unshift({
      label: "Video Utama · MP4",
      url: directVideo,
      isAudio: false,
    });
    seenUrls.add(directVideo);
  }

  if (typeof directAudio === "string" && /^https?:\/\//i.test(directAudio) && !seenUrls.has(directAudio)) {
    qualities.push({
      label: "Audio Saja · MP3",
      url: directAudio,
      isAudio: true,
    });
    seenUrls.add(directAudio);
  }

  if (qualities.length === 0) {
    return null;
  }

  return {
    title: String(title).trim(),
    thumbnail: typeof thumbnail === "string" && /^https?:\/\//i.test(thumbnail) ? thumbnail : null,
    duration: duration ? String(duration) : null,
    author: author ? String(author) : null,
    videoUrl: typeof directVideo === "string" ? directVideo : qualities.find((q) => !q.isAudio)?.url || qualities[0].url,
    audioUrl: typeof directAudio === "string" ? directAudio : qualities.find((q) => q.isAudio)?.url || null,
    qualities: qualities.slice(0, 8),
  };
}

/**
 * Mengekstrak media melalui Supabase Edge Function `alldl-proxy` (bebas CORS),
 * dengan fallback cerdas ke endpoint `freeapi.pro/api/alldl` jika Edge Function belum di-deploy.
 */
export async function requestMediaDownload({
  targetUrl,
  platform,
  externalSignal,
  onLagDetected,
}) {
  const startedAt = performance.now();
  const controller = new AbortController();

  const abortFromExternal = () => controller.abort(new DOMException("Dibatalkan oleh pengguna", "AbortError"));
  if (externalSignal) {
    if (externalSignal.aborted) abortFromExternal();
    else externalSignal.addEventListener("abort", abortFromExternal, { once: true });
  }

  const timeoutTimer = setTimeout(() => {
    controller.abort(new DOMException("Timeout batas waktu 24 detik", "TimeoutError"));
  }, APP_CONFIG.requestTimeoutMs);

  const lagTimer = setTimeout(() => {
    if (typeof onLagDetected === "function") {
      onLagDetected();
    }
  }, APP_CONFIG.lagThresholdMs);

  const cleanup = () => {
    clearTimeout(timeoutTimer);
    clearTimeout(lagTimer);
    if (externalSignal) {
      externalSignal.removeEventListener("abort", abortFromExternal);
    }
  };

  const edgeFunctionUrl = `${APP_CONFIG.supabaseUrl}/functions/v1/${APP_CONFIG.edgeFunctionName}?url=${encodeURIComponent(
    targetUrl,
  )}&platform=${encodeURIComponent(platform.id)}`;

  let proxyAttemptError = null;

  // 1. Prioritas Utama: Panggil Supabase Edge Function `alldl-proxy`
  try {
    const proxyRes = await fetch(edgeFunctionUrl, {
      method: "GET",
      signal: controller.signal,
      headers: {
        apikey: APP_CONFIG.supabaseAnonKey,
        Accept: "application/json",
      },
    });

    const proxyJson = await proxyRes.json().catch(() => null);

    if (proxyRes.ok && proxyJson && proxyJson.success !== false) {
      const normalized = normalizeAllDlPayload(proxyJson, platform.name);
      if (normalized) {
        cleanup();
        const latencyMs = Math.round(performance.now() - startedAt);
        recordDownloadLog({
          platformId: platform.id,
          platformName: platform.name,
          status: "success",
          sourceUrl: targetUrl,
          latencyMs,
        });
        return {
          ok: true,
          via: "Supabase Edge Function (alldl-proxy)",
          latencyMs,
          media: normalized,
        };
      }
    }

    // Jika Edge Function sudah aktif dan mengembalikan error spesifik dari API upstream (400/422/502/504)
    if (proxyRes.status !== 404 && proxyRes.status !== 401 && proxyJson?.title) {
      cleanup();
      const latencyMs = Math.round(performance.now() - startedAt);
      recordDownloadLog({
        platformId: platform.id,
        platformName: platform.name,
        status: "error",
        sourceUrl: targetUrl,
        latencyMs,
        errorReason: proxyJson.code || proxyJson.message,
      });
      return {
        ok: false,
        error: {
          code: proxyJson.code || `EDGE_${proxyRes.status}`,
          title: proxyJson.title,
          message: proxyJson.message,
          suggestion:
            proxyJson.suggestion ||
            "Pastikan tautan berasal dari postingan publik lalu tekan Coba Lagi.",
          technicalDetail: `Edge Function [${proxyRes.status}]: ${proxyJson.code || "UPSTREAM_ERROR"}`,
        },
      };
    }

    proxyAttemptError = `Edge Function HTTP ${proxyRes.status}`;
  } catch (err) {
    if (controller.signal.aborted) {
      cleanup();
      const reason = controller.signal.reason;
      const isUserCancel =
        externalSignal?.aborted || (reason && /pengguna/i.test(String(reason.message || "")));

      if (isUserCancel) {
        return { ok: false, cancelled: true };
      }

      return {
        ok: false,
        error: {
          code: "REQUEST_TIMEOUT",
          title: "Koneksi Terlalu Lambat (Timeout)",
          message: `Permintaan ekstraksi ${platform.name} melebihi batas waktu tunggu 24 detik.`,
          suggestion: "Periksa kestabilan jaringan internet Anda lalu tekan Coba Lagi.",
          technicalDetail: "AbortController Timeout (24000ms)",
        },
      };
    }
    proxyAttemptError = err instanceof Error ? err.message : "Edge Function tidak terjangkau";
  }

  // 2. Fallback Otomatis: Panggil langsung `https://freeapi.pro/api/alldl` jika Edge Function belum di-deploy
  try {
    const directUrl = `${APP_CONFIG.upstreamAllDlEndpoint}?url=${encodeURIComponent(targetUrl)}`;
    const directRes = await fetch(directUrl, {
      method: "GET",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
      },
    });

    const directJson = await directRes.json().catch(() => null);
    cleanup();
    const latencyMs = Math.round(performance.now() - startedAt);

    if (directRes.ok && directJson && directJson.success !== false) {
      const normalized = normalizeAllDlPayload(directJson, platform.name);
      if (normalized) {
        recordDownloadLog({
          platformId: platform.id,
          platformName: platform.name,
          status: "success",
          sourceUrl: targetUrl,
          latencyMs,
        });
        return {
          ok: true,
          via: "Direct API (freeapi.pro/alldl)",
          latencyMs,
          media: normalized,
        };
      }
    }

    const upstreamMsg =
      directJson?.message ||
      directJson?.error ||
      `API mengembalikan respons status ${directRes.status} tanpa tautan unduhan yang valid.`;

    recordDownloadLog({
      platformId: platform.id,
      platformName: platform.name,
      status: "error",
      sourceUrl: targetUrl,
      latencyMs,
      errorReason: upstreamMsg,
    });

    return {
      ok: false,
      error: {
        code: "EXTRACTION_UNAVAILABLE",
        title: `Gagal Mengekstrak Media ${platform.name}`,
        message: upstreamMsg,
        suggestion:
          "Pastikan tautan berasal dari postingan publik yang valid dan didukung oleh freeapi.pro/alldl.",
        technicalDetail: `Direct API HTTP ${directRes.status} · Proxy note: ${proxyAttemptError || "none"}`,
      },
    };
  } catch (directErr) {
    cleanup();
    const latencyMs = Math.round(performance.now() - startedAt);

    if (externalSignal?.aborted) {
      return { ok: false, cancelled: true };
    }

    const isOffline = typeof navigator !== "undefined" && navigator.onLine === false;

    recordDownloadLog({
      platformId: platform.id,
      platformName: platform.name,
      status: "error",
      sourceUrl: targetUrl,
      latencyMs,
      errorReason: isOffline ? "OFFLINE" : "CORS_OR_EDGE_NOT_DEPLOYED",
    });

    if (isOffline) {
      return {
        ok: false,
        error: {
          code: "NETWORK_OFFLINE",
          title: "Tidak Ada Koneksi Internet",
          message: "Perangkat Anda saat ini terdeteksi sedang offline sehingga ekstraksi tidak dapat dijalankan.",
          suggestion: "Aktifkan Wi-Fi atau data seluler Anda, kemudian tekan tombol Coba Lagi.",
          technicalDetail: "navigator.onLine === false",
        },
      };
    }

    return {
      ok: false,
      error: {
        code: "CORS_OR_EDGE_UNDEPLOYED",
        title: "Kendala Jaringan / Proxy CORS Belum Aktif",
        message:
          "Browser memblokir pemanggilan langsung ke freeapi.pro/alldl (kebijakan CORS), dan Supabase Edge Function `alldl-proxy` belum terdeteksi aktif.",
        suggestion:
          "Deploy fungsi `supabase/functions/alldl-proxy` dengan perintah `supabase functions deploy alldl-proxy --no-verify-jwt`, lalu coba kembali.",
        technicalDetail: `Proxy: ${proxyAttemptError || "N/A"} | Direct: ${
          directErr instanceof Error ? directErr.message : String(directErr)
        }`,
      },
    };
  }
}

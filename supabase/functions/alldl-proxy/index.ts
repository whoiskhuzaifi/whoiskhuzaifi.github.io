// ============================================================================
// Supabase Edge Function: `alldl-proxy`
// Perantara bebas CORS untuk memanggil `https://freeapi.pro/api/alldl`
// Deploy: `supabase functions deploy alldl-proxy --no-verify-jwt`
// ============================================================================

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-requested-with",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json; charset=utf-8",
};

const UPSTREAM_ENDPOINT = "https://freeapi.pro/api/alldl";
const UPSTREAM_TIMEOUT_MS = 22_000;

interface ProxyErrorPayload {
  success: false;
  code: string;
  title: string;
  message: string;
  suggestion: string;
  upstreamStatus?: number;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: CORS_HEADERS,
  });
}

function errorResponse(
  status: number,
  payload: Omit<ProxyErrorPayload, "success">,
): Response {
  return jsonResponse({ success: false, ...payload }, status);
}

function isValidHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

Deno.serve(async (req: Request): Promise<Response> => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }

  if (req.method !== "GET" && req.method !== "POST") {
    return errorResponse(405, {
      code: "METHOD_NOT_ALLOWED",
      title: "Metode Permintaan Tidak Didukung",
      message: "Gunakan metode GET atau POST untuk memproses tautan media.",
      suggestion: "Muat ulang halaman dan coba tekan tombol Unduh kembali.",
    });
  }

  let targetUrl = "";
  let platform = "universal";

  try {
    const reqUrl = new URL(req.url);
    targetUrl = (reqUrl.searchParams.get("url") ?? "").trim();
    platform = (reqUrl.searchParams.get("platform") ?? "universal").trim();

    if (!targetUrl && req.method === "POST") {
      const body = await req.json().catch(() => ({}));
      if (typeof body?.url === "string") targetUrl = body.url.trim();
      if (typeof body?.platform === "string") platform = body.platform.trim();
    }
  } catch {
    return errorResponse(400, {
      code: "INVALID_REQUEST_BODY",
      title: "Format Permintaan Tidak Valid",
      message: "Data tautan yang dikirim tidak dapat dibaca oleh server proxy.",
      suggestion: "Pastikan tautan ditempel dengan benar lalu coba lagi.",
    });
  }

  if (!targetUrl || !isValidHttpUrl(targetUrl)) {
    return errorResponse(400, {
      code: "INVALID_URL",
      title: "Tautan Tidak Valid",
      message: "Masukkan tautan lengkap yang diawali dengan https:// atau http://.",
      suggestion: "Salin tautan langsung dari tombol Bagikan (Share) di aplikasi sumber.",
    });
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  const startedAt = performance.now();

  try {
    const upstreamUrl = `${UPSTREAM_ENDPOINT}?url=${encodeURIComponent(targetUrl)}`;

    const upstreamRes = await fetch(upstreamUrl, {
      method: "GET",
      signal: controller.signal,
      headers: {
        Accept: "application/json, text/plain, */*",
        "User-Agent":
          "Mozilla/5.0 (compatible; UtsmanPortfolioDownloader/1.0; +https://freeapi.pro)",
      },
    });

    clearTimeout(timeoutId);
    const latencyMs = Math.round(performance.now() - startedAt);

    const rawText = await upstreamRes.text();
    let parsed: Record<string, unknown> | null = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }

    if (!upstreamRes.ok) {
      return errorResponse(upstreamRes.status >= 500 ? 502 : upstreamRes.status, {
        code: "UPSTREAM_HTTP_ERROR",
        title: "Layanan Ekstraksi Sedang Sibuk",
        message:
          (typeof parsed?.message === "string" && parsed.message) ||
          (typeof parsed?.error === "string" && parsed.error) ||
          `Server ekstraktor merespons dengan kode status ${upstreamRes.status}.`,
        suggestion:
          "Pastikan konten bersifat publik (bukan akun privat), lalu coba lagi beberapa saat.",
        upstreamStatus: upstreamRes.status,
      });
    }

    if (!parsed) {
      return errorResponse(502, {
        code: "UPSTREAM_NON_JSON",
        title: "Respons Server Tidak Dikenali",
        message: "API ekstraktor mengembalikan format data yang tidak dapat diproses.",
        suggestion: "Coba gunakan tautan publik lain atau ulangi beberapa detik lagi.",
      });
    }

    if (parsed.success === false || parsed.status === "error") {
      return errorResponse(422, {
        code: "EXTRACTION_FAILED",
        title: "Media Tidak Dapat Diekstrak",
        message:
          (typeof parsed.message === "string" && parsed.message) ||
          (typeof parsed.error === "string" && parsed.error) ||
          "Tautan ini belum didukung atau video diatur sebagai privat.",
        suggestion:
          "Periksa apakah postingan bersifat publik dan tautan berasal dari platform yang sesuai.",
      });
    }

    return jsonResponse({
      success: true,
      proxiedBy: "supabase-edge-alldl-proxy",
      requestedPlatform: platform,
      latencyMs,
      ...parsed,
    });
  } catch (err) {
    clearTimeout(timeoutId);
    const isTimeout = err instanceof DOMException && err.name === "AbortError";

    if (isTimeout) {
      return errorResponse(504, {
        code: "UPSTREAM_TIMEOUT",
        title: "Waktu Tunggu Server Habis",
        message:
          "Proses ekstraksi memakan waktu lebih dari 22 detik karena server sumber sedang lambat.",
        suggestion: "Periksa koneksi internet Anda lalu tekan tombol Coba Lagi.",
      });
    }

    return errorResponse(502, {
      code: "UPSTREAM_NETWORK_ERROR",
      title: "Gagal Terhubung ke Layanan Downloader",
      message:
        err instanceof Error
          ? `Kendala jaringan ke API ekstraktor: ${err.message}`
          : "Terjadi gangguan jaringan saat menghubungi freeapi.pro/api/alldl.",
      suggestion: "Tunggu beberapa saat dan tekan tombol Coba Lagi.",
    });
  }
});

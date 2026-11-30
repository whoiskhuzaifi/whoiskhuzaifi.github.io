// ============================================================================
// KONFIGURASI FRONTEND SUPABASE & API DOWNLOADER
// ============================================================================
// Catatan Keamanan:
// Kunci `sb_publishable_...` dirancang khusus oleh Supabase untuk digunakan di
// sisi browser (GitHub Pages). Keamanan tabel tetap dijaga ketat oleh kebijakan
// Row Level Security (RLS) di `supabase_schema.sql`.
// ============================================================================

const metaEnv = (typeof import.meta !== "undefined" && import.meta.env) || {};

export const APP_CONFIG = Object.freeze({
  supabaseUrl:
    metaEnv.VITE_SUPABASE_URL || "https://wigkngmxnmqfkvaattff.supabase.co",
  supabaseAnonKey:
    metaEnv.VITE_SUPABASE_ANON_KEY ||
    "sb_publishable_oYRIAKGBb7_CYn9Z8Q9aTQ_IctSQquD",
  edgeFunctionName: metaEnv.VITE_SUPABASE_EDGE_FUNCTION || "alldl-proxy",
  upstreamAllDlEndpoint: "https://freeapi.pro/api/alldl",
  lagThresholdMs: 2400,
  requestTimeoutMs: 24000,
});

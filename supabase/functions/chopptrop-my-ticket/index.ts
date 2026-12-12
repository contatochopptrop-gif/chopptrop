// CHOPPTROP — "Meu ingresso": o comprador informa CPF + data de nascimento
// e recebe o QR Code dos seus ingressos pagos. Tentativas limitadas no banco.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
const publishableKeys = JSON.parse(Deno.env.get("SUPABASE_PUBLISHABLE_KEYS") ?? "{}");
const SERVICE_KEY = secretKeys.default ?? Deno.env.get("CHOPPTROP_SUPABASE_SECRET_KEY") ??
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const PUBLISHABLE_KEY = publishableKeys.default ?? Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const TICKET_SECRET = Deno.env.get("CHOPPTROP_TICKET_SECRET") ?? "";

const ALLOWED_ORIGINS = new Set([
  "https://contatochopptrop-gif.github.io",
  "https://chopptrop.com.br",
  "https://www.chopptrop.com.br",
  "http://localhost:5500",
  "http://127.0.0.1:5500",
]);

function headers(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ALLOWED_ORIGINS.has(origin)
      ? origin
      : "https://contatochopptrop-gif.github.io",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
  };
}

function reply(status: number, body: unknown, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: headers(origin) });
}

function base64url(bytes: Uint8Array) {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

async function ticketToken(orderId: string, participantId: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(TICKET_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signed = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(`CHOPPTROP-2027|${orderId}|${participantId}`),
  );
  return `CH27-${base64url(new Uint8Array(signed))}`;
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const origin = req.headers.get("origin");

  if (req.method === "OPTIONS") return new Response("ok", { headers: headers(origin) });
  if (req.method !== "POST") return reply(405, { error: "Método não permitido." }, origin);
  if (origin && !ALLOWED_ORIGINS.has(origin)) {
    return reply(403, { error: "Origem não autorizada." }, origin);
  }
  if (!PUBLISHABLE_KEY || (req.headers.get("apikey") ?? "") !== PUBLISHABLE_KEY) {
    return reply(401, { error: "Requisição não autorizada." }, origin);
  }
  if (!SUPABASE_URL || !SERVICE_KEY || TICKET_SECRET.length < 32) {
    console.error("Configuração incompleta do chopptrop-my-ticket.");
    return reply(503, { error: "Serviço temporariamente indisponível." }, origin);
  }

  let body: any;
  try {
    body = await req.json();
  } catch {
    return reply(400, { error: "Dados inválidos." }, origin);
  }

  const cpf = String(body?.cpf ?? "").replace(/\D/g, "");
  const birth = String(body?.birth_date ?? "").trim();
  if (cpf.length !== 11 || !/^\d{4}-\d{2}-\d{2}$/.test(birth)) {
    return reply(400, { result: "invalid", error: "Informe o CPF e a data de nascimento." }, origin);
  }

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || null;

  const db = createClient(SUPABASE_URL, SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await db.rpc("lookup_my_ticket", {
    p_cpf: cpf,
    p_birth: birth,
    p_ip: ip,
  });

  if (error) {
    console.error("lookup_my_ticket:", error.message);
    return reply(500, { error: "Não foi possível consultar agora. Tente novamente." }, origin);
  }

  if (data?.result === "locked") {
    return reply(429, {
      result: "locked",
      error: "Muitas tentativas. Aguarde 15 minutos e tente de novo.",
    }, origin);
  }

  if (data?.result !== "ok") {
    return reply(200, {
      result: "not_found",
      error: "Não encontramos ingresso com esse CPF e data de nascimento.",
    }, origin);
  }

  const tickets = [];
  for (const t of data.tickets ?? []) {
    let qr: string | null = null;
    if (t.order_status === "paid" && t.token_hash && t.ticket_status !== "canceled") {
      const token = await ticketToken(t.order_id, t.participant_id);
      if (await sha256(token) === t.token_hash) qr = token;
      else console.error("Hash do ingresso não confere:", t.order_code);
    }
    tickets.push({
      is_self: t.is_self === true,
      name: t.name,
      shirt_size: t.shirt_size,
      order_code: t.order_code,
      modality: t.modality,
      ticket_lot: t.ticket_lot,
      total_cents: t.total_cents,
      order_status: t.order_status,
      ticket_status: t.ticket_status,
      redeemed_at: t.redeemed_at,
      expires_at: t.order_status === "awaiting_payment" ? t.expires_at : null,
      checkout_url: t.order_status === "awaiting_payment" &&
          typeof t.checkout_url === "string" && t.checkout_url.startsWith("https://")
        ? t.checkout_url
        : null,
      qr,
    });
  }

  return reply(200, { result: "ok", tickets }, origin);
});

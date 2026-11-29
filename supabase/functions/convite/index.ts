// Edge Function "convite" — cadastrar pessoa pelo próprio sistema (pedido da sócia, 29/11/2026).
// POST /convite  { email, nome?, redirect? }  com o login de quem está no sistema (Authorization: Bearer <JWT>).
//   Só administradoras (rpc sou_admin com o JWT da própria pessoa).
//   Envia o e-mail de convite do Supabase Auth. A pessoa clica no link, entra no sistema e cria a própria senha:
//   ninguém do escritório define, recebe ou vê a senha.
//   Reenviar: chamar de novo para quem ainda não aceitou (o Supabase manda um novo e-mail).
//   Quem já tem login confirmado: 409 (para isso existe "Enviar link para nova senha", feito no próprio painel).
// O perfil nasce na hora do convite, pelo gatilho criar_perfil, com o pré-cadastro (perfis_previstos) que a tela grava antes.
// Deploy com "Verify JWT" DESLIGADO (a chamada vem do navegador, com CORS); a função confere o login e o papel.
// SUPABASE_URL e as chaves do projeto são injetadas pelo Supabase. Nenhum segredo próprio.

type Dict = Record<string, unknown>;
const env = (n: string) => Deno.env.get(n) ?? "";
function achaChave(v: unknown): string {
  if (typeof v === "string") return /^(sb_|eyJ)/.test(v) ? v : "";
  if (Array.isArray(v)) { for (const x of v) { const r = achaChave(x); if (r) return r; } return ""; }
  if (v && typeof v === "object") { for (const k of ["api_key", "key", "secret", "default"]) { const r = achaChave((v as Dict)[k]); if (r) return r; } for (const x of Object.values(v as Dict)) { const r = achaChave(x); if (r) return r; } }
  return "";
}
function chaveDe(nomeLegado: string, nomeDict: string): string {
  try { const nova = achaChave(JSON.parse(env(nomeDict) || "{}")); if (nova) return nova; } catch { /* sem dicionário */ }
  return env(nomeLegado);
}
const ANON = chaveDe("SUPABASE_ANON_KEY", "SUPABASE_PUBLISHABLE_KEYS");
const SERVICE = chaveDe("SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SECRET_KEYS");
const PAINEIS = ["https://sistema.nevespaduaadvocacia.com.br", "https://nevespaduaadv.github.io"];
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const json = (status: number, body: Dict) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...CORS } });
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function cab(auth: string): Record<string, string> {
  if (auth.startsWith("sb_")) return { apikey: auth };
  return { apikey: ANON || auth, Authorization: `Bearer ${auth}` };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  if (req.method !== "POST") return json(405, { ok: false, erro: "Use POST." });
  const base = env("SUPABASE_URL");
  if (!base || !ANON || !SERVICE) return json(503, { ok: false, erro: "Função sem configuração do projeto." });
  const jwt = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!jwt) return json(401, { ok: false, erro: "Entre no sistema para enviar convites." });

  // 1) quem chama: login válido e administradora
  const u = await fetch(`${base}/auth/v1/user`, { headers: { apikey: ANON, Authorization: `Bearer ${jwt}` } });
  if (!u.ok) return json(401, { ok: false, erro: "Sessão expirada. Entre de novo." });
  const adm = await fetch(`${base}/rest/v1/rpc/sou_admin`, { method: "POST", headers: { apikey: ANON, Authorization: `Bearer ${jwt}`, "Content-Type": "application/json" }, body: "{}" });
  if (!adm.ok || (await adm.json().catch(() => null)) !== true) return json(403, { ok: false, erro: "Só administradoras enviam convites." });

  // 2) dados
  let corpo: Dict = {};
  try { corpo = await req.json(); } catch { return json(400, { ok: false, erro: "Pedido inválido." }); }
  const email = String(corpo.email ?? "").trim().toLowerCase();
  if (!EMAIL.test(email) || email.length > 200) return json(400, { ok: false, erro: "E-mail inválido." });
  const nome = String(corpo.nome ?? "").trim().slice(0, 120);
  const pedido = String(corpo.redirect ?? "");
  const redirect = PAINEIS.some((p) => pedido === p || pedido.startsWith(p + "/")) ? pedido : PAINEIS[0] + "/";

  // 3) convite (Supabase Auth, chave de serviço só aqui dentro)
  const r = await fetch(`${base}/auth/v1/invite?redirect_to=${encodeURIComponent(redirect)}`, {
    method: "POST", headers: { ...cab(SERVICE), "Content-Type": "application/json" },
    body: JSON.stringify({ email, data: nome ? { nome } : {} }),
  });
  if (r.ok) return json(200, { ok: true, email });
  const t = await r.text().catch(() => "");
  let e: Dict = {}; try { e = JSON.parse(t); } catch { /* texto */ }
  const cod = String(e.error_code ?? e.code ?? ""); const msg = String(e.msg ?? e.message ?? e.error_description ?? t).slice(0, 300);
  if (cod === "email_exists" || /already been registered|already registered|exists/i.test(msg))
    return json(409, { ok: false, codigo: "ja_tem_login", erro: "Este e-mail já tem login no sistema. Para quem esqueceu a senha, use “Enviar link para nova senha”." });
  if (r.status === 429 || /rate limit/i.test(cod + " " + msg))
    return json(429, { ok: false, codigo: "limite", erro: "O limite de e-mails do sistema foi atingido. Tente de novo em alguns minutos." });
  return json(502, { ok: false, erro: "O Supabase recusou o convite: " + (msg || "HTTP " + r.status) });
});

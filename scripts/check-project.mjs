import { readFileSync } from "node:fs";
import { Script } from "node:vm";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const failures = [];
const pass = (label) => console.log("✓ " + label);
const fail = (label) => failures.push(label);

for (const path of ["../supabase-auth.js", "../vytron-data.js", "../supabase-config.js"]) {
  try {
    new Script(read(path), { filename: path });
    pass("JavaScript válido: " + path);
  } catch (error) {
    fail("JavaScript inválido em " + path + ": " + error.message);
  }
}

try {
  const html = read("../index.html");
  const inlineScripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
    .map((match) => match[1])
    .filter((source) => source.trim());
  for (const [index, source] of inlineScripts.entries()) {
    new Script(source, { filename: "index.html:inline-" + (index + 1) });
  }
  pass("Scripts inline do index.html válidos (" + inlineScripts.length + ")");
} catch (error) {
  fail("Script inline inválido em index.html: " + error.message);
}

const auth = read("../supabase-auth.js");
const data = read("../vytron-data.js");
const ai = read("../supabase/functions/vytron-ai/index.ts");
const schema = read("../supabase/migrations/0001_initial_schema.sql");
const hardening = read("../supabase/migrations/0002_security_hardening.sql");
const subscriptions = read("../supabase/migrations/0003_saas_subscription_foundation.sql");
const quota = read("../supabase/migrations/0004_monthly_ai_quota.sql");
const seats = read("../supabase/migrations/0005_company_member_limits.sql");

for (const [label, ok] of [
  ["Auth usa Supabase signInWithPassword", auth.includes("signInWithPassword")],
  ["Auth informa a confirmação de e-mail", auth.includes("Verifique seu e-mail para confirmar")],
  ["Auth explica limite de e-mail em português", auth.includes("limite temporário de envios")],
  ["Dados filtrados pelo company_id", data.includes('.eq("company_id", companyId)')],
  ["Cache isolado por workspace", data.includes("prepareWorkspaceCache(companyId)")],
  ["IA exige JWT válido", ai.includes("supabase.auth.getUser(jwt)")],
  ["IA verifica associação ao workspace", ai.includes('.eq("user_id", authData.user.id)')],
  ["IA detecta limite de registros antes de calcular", ai.includes("finance.length > 1000") && ai.includes(".limit(1001)")],
  ["IA não contém chave service_role", !ai.includes("SERVICE_ROLE") && !ai.includes("service_role")],
  ["Tabelas principais ativam RLS", ["companies", "company_members", "customers", "opportunities", "financial_transactions", "tasks"].every((name) => schema.includes("alter table public." + name + " enable row level security"))],
  ["Helpers privados de segurança existem", hardening.includes("private.is_company_member") && hardening.includes("private.has_company_role")],
  ["SaaS catalog contains all three plans", ["'start'", "'business'", "'enterprise'"].every((code) => subscriptions.includes(code))],
  ["New workspaces receive a START trial", subscriptions.includes("assign_default_company_subscription") && subscriptions.includes("values (new.id, 'start', 'trialing')")],
  ["Browser cannot write subscription records", subscriptions.includes("revoke insert, update, delete on public.company_subscriptions from anon, authenticated")],
  ["Feature checks require workspace membership", subscriptions.includes("private.is_company_member(target_company)")],
  ["AI requests consume a monthly server-side quota", ai.includes("supabase.rpc(\"consume_ai_request\"") && quota.includes("used_count < v_limit")],
  ["AI quota RPC checks workspace membership", quota.includes("private.is_company_member(target_company)")],
  ["AI usage table is not directly accessible", quota.includes("revoke all on public.ai_usage_monthly from public, anon, authenticated")],
  ["Seat limits are enforced by a database trigger", seats.includes("before insert on public.company_members") && seats.includes("v_member_count >= v_max_users")],
  ["Seat limit checks serialize concurrent additions", seats.includes("for update")],
  ["Expired trials cannot add members", seats.includes("v_trial_ends_at <= now()")],
  ["Workspace export generates CSV with finance, CRM and task records", read("../index.html").includes("text/csv;charset=utf-8") && read("../index.html").includes("vytron-workspace-")],
  ["Refresh action requests cloud data reload", read("../index.html").includes("window.vytronData?.reload")],
  ["Keyboard shortcuts are discoverable in the interface", read("../index.html").includes("Mostrar atalhos de teclado")],
]) {
  if (ok) pass(label);
  else fail(label);
}

if (failures.length) {
  console.error("\nFalhas encontradas:");
  for (const item of failures) console.error("✗ " + item);
  process.exitCode = 1;
} else {
  console.log("\nVerificações estáticas concluídas.");
}

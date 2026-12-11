// v3.9.205 · AVISO DIARIO DE PRENDAS TRABADAS
// Cada mañana manda a cada gestor un mail con sus prendas trabadas, y un resumen a la administración.
// Usa la misma regla que Reportes → Trabadas del sistema:
//   - operaciones en AVANZA, sin cancelar ni reversar, cuya prenda todavía no figura entregada
//   - "sin movimiento" = días desde el último paso cargado en Estado de trámite
//     (si no hay pasos, desde que pasó a AVANZA; si no hay registro de eso, desde la fecha de la solicitud)
//   - rojo: más de 20 días (o prenda rechazada) · amarillo: de 8 a 20 días
// El mail de cada gestor sale de la pantalla Gestores (campo Email).
//
// Variables (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY  clave de Resend (la misma que usa el aviso del Datero)
//   AVISO_FROM      remitente verificado en Resend, ej: "Sistema Grupo Olyar <avisos@tudominio.com>"
//   AVISO_ADMIN     mail (o varios separados por coma) que recibe el resumen del equipo
//   AVISO_SECRET    una clave inventada; la tarea programada la manda para que nadie más pueda disparar el aviso
//   APP_URL         (opcional) dirección del sistema para el botón del mail
// SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY ya los pone Supabase solo.
//
// Probar sin mandar nada: llamar con ?prueba=1 → devuelve qué mails mandaría.
// Publicar: supabase functions deploy aviso-trabadas --no-verify-jwt

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ROJO = 20, AMARILLO = 8;
const PASOS = ["pendiente_firma", "firmado", "escribania", "presentado", "retirado", "subida", "envio_poliza", "pendiente_fisica", "enviada_casa_central", "prenda_entregada"];
const PASO_N: Record<string, string> = { pendiente_firma: "Pendiente firma", firmado: "Firmado", escribania: "Escribanía", presentado: "Presentado", retirado: "Retirado", subida: "Subida", envio_poliza: "Envío póliza", pendiente_fisica: "Pendiente física", enviada_casa_central: "Prenda enviada a casa central", prenda_entregada: "Prenda entregada" };

const esc = (v: unknown) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const norm = (v: unknown) => String(v ?? "").trim().toUpperCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
// hoy en hora Argentina (UTC-3)
const hoyAR = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);
const dias = (f: string, hoy: string) => {
  if (!/^\d{4}-\d{2}-\d{2}/.test(f || "")) return null;
  return Math.max(0, Math.round((Date.parse(hoy + "T00:00:00Z") - Date.parse(f.slice(0, 10) + "T00:00:00Z")) / 864e5));
};
const fd = (f: string) => (f ? f.slice(8, 10) + "/" + f.slice(5, 7) + "/" + f.slice(0, 4) : "—");

// mismo criterio que bancoRepresentativo() del sistema
function estadoRep(r: any): { estado: string; banco: string } {
  const bs = Array.isArray(r.bancos) ? r.bancos.filter((b: any) => b && typeof b === "object") : [];
  if (!bs.length) return { estado: r.estado || "", banco: r.banco || "" };
  const up = (b: any) => String(b.estado || "").toUpperCase();
  const b = bs.find((x: any) => up(x) === "AVANZA") || bs.find((x: any) => up(x) === "APROBADO") || bs.find((x: any) => up(x) === "CARGADO") || bs.find((x: any) => up(x) === "RECHAZADO") || bs[0];
  return { estado: b.estado || r.estado || "", banco: b.banco || r.banco || "" };
}
function pasos(r: any): Record<string, any> {
  try { return r.et_pasos ? JSON.parse(r.et_pasos) : {}; } catch { return {}; }
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const prueba = url.searchParams.get("prueba") === "1";
  const secreto = Deno.env.get("AVISO_SECRET") || "";
  if (!secreto || req.headers.get("x-aviso-secret") !== secreto) return new Response(JSON.stringify({ ok: false, error: "no autorizado" }), { status: 401 });

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const hoy = hoyAR();

  // 1. solicitudes (de a 1000)
  const cols = "id,fecha,estado,banco,bancos,nombrecliente,concesionaria,gestor_asignado,gestor_id,et_pasos,credito_estado,prenda_rechazada";
  let sol: any[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from("solicitudes").select(cols).order("id").range(from, from + 999);
    if (error) return new Response(JSON.stringify({ ok: false, error: error.message }), { status: 500 });
    sol = sol.concat(data || []);
    if (!data || data.length < 1000) break;
  }
  // 2. cuándo pasó cada una a AVANZA (la última vez)
  const avanza: Record<string, string> = {};
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from("historial_cambios").select("entidad_id,valor_nuevo,created_at")
      .eq("entidad", "solicitud").eq("campo", "estado").ilike("valor_nuevo", "avanza").order("created_at").order("entidad_id").range(from, from + 999);
    if (error) break;
    (data || []).forEach((x: any) => {
      if (norm(x.valor_nuevo) !== "AVANZA" || !x.created_at) return;
      const k = String(x.entidad_id), f = new Date(new Date(x.created_at).getTime() - 3 * 3600e3).toISOString().slice(0, 10);
      if (!avanza[k] || f > avanza[k]) avanza[k] = f;
    });
    if (!data || data.length < 1000) break;
  }
  // 3. gestores con mail
  const { data: gest } = await sb.from("gestores").select("id,nombre,email");
  const gPorId = new Map((gest || []).map((g: any) => [String(g.id), g]));
  const gPorNom = new Map((gest || []).map((g: any) => [norm(g.nombre), g]));

  // 4. trabadas
  type Fila = { cliente: string; banco: string; conc: string; paso: string; desde: string; quieta: number; color: "rojo" | "amarillo" | "verde"; gestor: string };
  const porGestor = new Map<string, { g: any; nombre: string; filas: Fila[] }>();
  for (const r of sol) {
    const rep = estadoRep(r);
    if (norm(rep.estado) !== "AVANZA") continue;
    if (r.credito_estado === "Cancelado" || r.credito_estado === "Reversado") continue;
    const p = pasos(r);
    const hecho = (k: string) => (p[k] && p[k].tilde && p[k].fecha ? String(p[k].fecha) : "");
    if (hecho("prenda_entregada")) continue;
    let ult = -1; PASOS.forEach((k, i) => { if (hecho(k)) ult = i; });
    const fp = ult >= 0 ? hecho(PASOS[ult]) : "";
    const fa = avanza[String(r.id)] || String(r.fecha || "").slice(0, 10);
    const quieta = dias(fp || fa, hoy) ?? 0;
    const color = r.prenda_rechazada || quieta > ROJO ? "rojo" : quieta >= AMARILLO ? "amarillo" : "verde";
    const nombreG = String(r.gestor_asignado || "").trim() || "Sin gestor";
    const g = (r.gestor_id && gPorId.get(String(r.gestor_id))) || gPorNom.get(norm(nombreG)) || null;
    const key = g ? "g" + g.id : "n" + norm(nombreG);
    if (!porGestor.has(key)) porGestor.set(key, { g, nombre: g ? g.nombre : nombreG, filas: [] });
    porGestor.get(key)!.filas.push({ cliente: r.nombrecliente || "—", banco: rep.banco || "—", conc: r.concesionaria || "—", paso: ult >= 0 ? PASO_N[PASOS[ult]] : "Sin iniciar", desde: fp || fa, quieta, color, gestor: nombreG });
  }

  const appUrl = Deno.env.get("APP_URL") || "https://tolcese.github.io/grupo-olyar-v3/";
  const dot = (c: string) => `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${c === "rojo" ? "#dc2626" : "#d97706"};margin-right:6px"></span>`;
  const kpi = (n: number, txt: string, fg: string, bg: string) => `<td style="background:${bg};color:${fg};border-radius:10px;padding:10px 12px;width:33%"><div style="font-size:24px;font-weight:800">${n}</div><div style="font-size:12px">${txt}</div></td>`;
  const marco = (titulo: string, sub: string, cuerpo: string, boton: string) => `<div style="font-family:Inter,Arial,sans-serif;max-width:640px;margin:0 auto;color:#0f172a">
    <div style="background:#0d1e3c;color:#fff;padding:14px 18px;border-radius:12px 12px 0 0;font-weight:700">Grupo Olyar · Sistema de Solicitudes</div>
    <div style="border:1.5px solid #e2e8f0;border-top:0;border-radius:0 0 12px 12px;padding:18px">
      <h2 style="margin:0 0 4px;font-size:19px">${titulo}</h2><p style="margin:0 0 12px;color:#64748b;font-size:13px">${sub}</p>${cuerpo}
      <p style="margin:16px 0 0"><a href="${esc(appUrl)}" style="background:#2563eb;color:#fff;text-decoration:none;padding:10px 16px;border-radius:9px;font-weight:600;display:inline-block">${boton}</a></p>
    </div></div>`;

  const mails: { to: string[]; subject: string; html: string }[] = [];
  const sinMail: string[] = [];
  let totR = 0, totA = 0;
  const resumen: { nombre: string; r: number; a: number; mail: boolean }[] = [];
  for (const { g, nombre, filas } of porGestor.values()) {
    const rojas = filas.filter((f) => f.color === "rojo"), amarillas = filas.filter((f) => f.color === "amarillo"), verdes = filas.length - rojas.length - amarillas.length;
    totR += rojas.length; totA += amarillas.length;
    const email = g && String(g.email || "").trim();
    resumen.push({ nombre, r: rojas.length, a: amarillas.length, mail: !!email });
    if (!rojas.length && !amarillas.length) continue;
    if (!email) { sinMail.push(nombre); continue; }
    const lista = rojas.concat(amarillas).sort((a, b) => b.quieta - a.quieta);
    const tabla = `<table style="width:100%;border-collapse:collapse;font-size:13px"><tr style="color:#64748b;text-align:left"><th style="padding:6px">Cliente</th><th style="padding:6px">Banco</th><th style="padding:6px">Último paso</th><th style="padding:6px">Desde</th><th style="padding:6px">Días</th></tr>
      ${lista.map((f) => `<tr style="border-top:1px solid #e2e8f0"><td style="padding:7px 6px">${dot(f.color)}${esc(f.cliente)}</td><td style="padding:7px 6px">${esc(f.banco)}</td><td style="padding:7px 6px">${esc(f.paso)}</td><td style="padding:7px 6px">${fd(f.desde)}</td><td style="padding:7px 6px"><b>${f.quieta}</b></td></tr>`).join("")}</table>`;
    const html = marco(`Buen día, ${esc(String(nombre).split(" ")[0])}`, "Estas prendas no tienen movimiento hace varios días.",
      `<table style="width:100%;border-spacing:8px 0;margin:0 -8px 14px"><tr>${kpi(rojas.length, "más de 20 días", "#dc2626", "#fef2f2")}${kpi(amarillas.length, "entre 8 y 20 días", "#b45309", "#fef9c3")}${kpi(verdes, "al día", "#059669", "#ecfdf5")}</tr></table>${tabla}`,
      "Abrir el sistema");
    mails.push({ to: [email], subject: `Tenés ${rojas.length ? rojas.length + " prenda" + (rojas.length !== 1 ? "s" : "") + " trabada" + (rojas.length !== 1 ? "s" : "") : amarillas.length + " prenda" + (amarillas.length !== 1 ? "s" : "") + " para mirar"} hoy`, html });
  }
  const admin = (Deno.env.get("AVISO_ADMIN") || "").split(",").map((x) => x.trim()).filter(Boolean);
  if (admin.length) {
    resumen.sort((a, b) => b.r - a.r || b.a - a.a);
    const tabla = `<table style="width:100%;border-collapse:collapse;font-size:13px"><tr style="color:#64748b;text-align:left"><th style="padding:6px">Gestor</th><th style="padding:6px">En rojo</th><th style="padding:6px">En amarillo</th><th style="padding:6px">Aviso</th></tr>
      ${resumen.filter((x) => x.r || x.a).map((x) => `<tr style="border-top:1px solid #e2e8f0"><td style="padding:7px 6px">${esc(x.nombre)}</td><td style="padding:7px 6px">${dot("rojo")}<b>${x.r}</b></td><td style="padding:7px 6px">${dot("amarillo")}${x.a}</td><td style="padding:7px 6px">${x.mail ? "Enviado" : "Sin mail cargado"}</td></tr>`).join("")}</table>`;
    mails.push({ to: admin, subject: `Resumen de trabadas: ${totR} en rojo`, html: marco("Resumen del equipo", "Cuántas tiene cada gestor esta mañana.",
      `<table style="width:100%;border-spacing:8px 0;margin:0 -8px 14px"><tr>${kpi(totR, "más de 20 días", "#dc2626", "#fef2f2")}${kpi(totA, "entre 8 y 20 días", "#b45309", "#fef9c3")}${kpi(mails.length, "gestores avisados", "#059669", "#ecfdf5")}</tr></table>${tabla}`,
      "Abrir el reporte Trabadas") });
  }

  if (prueba) return new Response(JSON.stringify({ ok: true, prueba: true, hoy, mails: mails.map((m) => ({ to: m.to, subject: m.subject })), gestoresSinMail: sinMail }, null, 2), { headers: { "Content-Type": "application/json" } });

  const key = Deno.env.get("RESEND_API_KEY"), from = Deno.env.get("AVISO_FROM");
  if (!key || !from) return new Response(JSON.stringify({ ok: false, error: "faltan RESEND_API_KEY o AVISO_FROM" }), { status: 500 });
  const enviados: string[] = [], errores: string[] = [];
  for (const m of mails) {
    const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify({ from, to: m.to, subject: m.subject, html: m.html }) });
    (r.ok ? enviados : errores).push(m.to.join(", ") + (r.ok ? "" : " → " + r.status));
  }
  return new Response(JSON.stringify({ ok: errores.length === 0, hoy, enviados, errores, gestoresSinMail: sinMail }), { headers: { "Content-Type": "application/json" } });
});

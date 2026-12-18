/* ══════════════════════════════════════════════════════════════
   v3.9.296: 🔑 TOKEN GALICIA — Apps Script de grupoolyar@gmail.com
   Lee los mails de bancogalicia@bancogalicia.com.ar ("Ingreso a Financiaciones Galicia"),
   saca el token (6 números) y lo guarda en Supabase con galicia_token_guardar().
   - Se ejecuta solo cada 1 minuto (activador) como respaldo.
   - Además se publica como "Aplicación web": mientras alguien tiene abierta la sección
     Token Galicia, el sistema lo llama cada 15 segundos para que el token aparezca enseguida.
   La CLAVE va en Propiedades del script (no en el código): la da el SQL token_galicia.sql.
   ══════════════════════════════════════════════════════════════ */
const SUPABASE_URL  = 'https://zohniclbfhvqmurtrhka.supabase.co';
const SUPABASE_ANON = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InpvaG5pY2xiZmh2cW11cnRyaGthIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQ4MjIzNjIsImV4cCI6MjA5MDM5ODM2Mn0.1RTJAiwftxFFGrOFr3hV9W8DIjkESHBdV_PZnwKxOjQ';   // clave pública (la misma que usa la app)
const REMITENTE = 'bancogalicia@bancogalicia.com.ar';

// Revisa los mails del Galicia de los últimos 10 minutos y guarda los tokens nuevos
function revisarTokens() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return 0;   // ya hay otra revisión en curso
  try {
    const clave = PropertiesService.getScriptProperties().getProperty('CLAVE');
    if (!clave) throw new Error('Falta la propiedad CLAVE (ver token_galicia.sql)');
    const desde = Math.floor(Date.now() / 1000) - 600;
    const hilos = GmailApp.search('from:' + REMITENTE + ' after:' + desde, 0, 10);
    const cache = CacheService.getScriptCache();
    let n = 0;
    hilos.forEach(h => h.getMessages().forEach(m => {
      const id = m.getId();
      if (cache.get('tg_' + id)) return;                       // ya guardado
      if (m.getDate().getTime() < desde * 1000) return;
      const token = extraerToken(m.getPlainBody() || m.getBody());
      if (!token) return;
      guardar(clave, id, token, m.getDate());
      cache.put('tg_' + id, '1', 21600);
      n++;
    }));
    return n;
  } finally {
    lock.releaseLock();
  }
}

// Saca el token del texto: el primer grupo de 6 números (pueden venir separados por espacios)
// que aparece después de "token". Ej: "Te enviamos el token ... 3 5 4 9 9 8" → "354998"
function extraerToken(texto) {
  let t = String(texto || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ');
  const i = t.search(/token/i);
  if (i >= 0) t = t.slice(i);
  const m = t.match(/(?:\d[\s\u00a0]*){5}\d/);
  if (!m) return null;
  const tok = m[0].replace(/\D/g, '');
  return /^\d{6}$/.test(tok) ? tok : null;
}

function guardar(clave, gmailId, token, fecha) {
  const r = UrlFetchApp.fetch(SUPABASE_URL + '/rest/v1/rpc/galicia_token_guardar', {
    method: 'post',
    contentType: 'application/json',
    headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + SUPABASE_ANON },
    payload: JSON.stringify({ p_clave: clave, p_gmail_id: gmailId, p_token: token, p_recibido: fecha.toISOString() }),
    muteHttpExceptions: true
  });
  if (r.getResponseCode() >= 300) throw new Error('Supabase ' + r.getResponseCode() + ': ' + r.getContentText());
}

// Aplicación web: el sistema la llama para revisar "ya". No devuelve el token (solo cuántos guardó).
function doGet() {
  let n = 0, ok = true;
  try { n = revisarTokens(); } catch (e) { ok = false; console.error(e); }
  return ContentService.createTextOutput(JSON.stringify({ ok: ok, nuevos: n })).setMimeType(ContentService.MimeType.JSON);
}

// Correr UNA vez a mano para crear el activador de cada 1 minuto
function instalarActivador() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'revisarTokens') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('revisarTokens').timeBased().everyMinutes(1).create();
}

// Para probar a mano: muestra qué token sacaría del último mail del Galicia (no guarda nada)
function probarUltimoMail() {
  const h = GmailApp.search('from:' + REMITENTE, 0, 1);
  if (!h.length) { console.log('No hay mails del Galicia'); return; }
  const m = h[0].getMessages().pop();
  console.log(m.getDate() + ' → token: ' + extraerToken(m.getPlainBody() || m.getBody()));
}

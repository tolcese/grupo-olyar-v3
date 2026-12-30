// ══ v3.9.260: 🎆 FECHAS ESPECIALES (se carga aparte, después de entrar) ══
// Pedido del dueño (16/12/2026). Cinco cosas, todas en el Panel principal:
//  1. ¡Feliz año! con el resumen del año que terminó: el propio ("tu año") y el de las áreas donde trabaja cada uno.
//     Sale solo la primera vez que entra cada persona entre el 1 y el 6 de enero; hasta el 15/1 queda una franja para volver a verlo.
//  2. Cuentas regresivas: Año Nuevo (del 15 al 31/12) y las vacaciones propias (30 días antes, de Empleados).
//  3. Avisos de feriado (3 días antes, solo días de semana) y, para el administrador, los últimos 3 días hábiles del mes.
//  4. Hitos del año: cada 250 solicitudes cargadas y cada 100 prendas entregadas, el día que se llega.
//  5. Aniversarios en la empresa (fecha de ingreso de la ficha de Empleados).
// Para probar otra fecha (solo admin): agregar ?fe_fecha=2027-01-01 a la dirección. En modo prueba se muestra todo de nuevo.
(function () {
  'use strict';
  const FE = window.FE = window.FE || {};
  if (FE.version) return;
  FE.version = '3.9.289';

  // Feriados nacionales y días no laborables (bancos y registros cerrados).
  // 2027: calendario oficial publicado; los trasladables ya van en el lunes al que se mueven. Los días puente se agregan acá cuando salga el decreto.
  const FERIADOS = {
    '2026-12-08': 'Inmaculada Concepción', '2026-12-25': 'Navidad',
    '2027-01-01': 'Año Nuevo', '2027-02-08': 'Carnaval', '2027-02-09': 'Carnaval', '2027-03-24': 'Día de la Memoria',
    '2027-03-25': 'Jueves Santo (no laborable)', '2027-03-26': 'Viernes Santo', '2027-04-02': 'Día de Malvinas', '2027-05-01': 'Día del Trabajador',
    '2027-05-25': 'Revolución de Mayo', '2027-06-20': 'Día de la Bandera', '2027-06-21': 'Paso a la Inmortalidad de Güemes', '2027-07-09': 'Día de la Independencia',
    '2027-08-16': 'Paso a la Inmortalidad de San Martín', '2027-10-11': 'Día de la Diversidad Cultural', '2027-11-20': 'Día de la Soberanía Nacional',
    '2027-12-08': 'Inmaculada Concepción', '2027-12-25': 'Navidad'
  };
  FE.FERIADOS = FERIADOS;
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const HITO_SOL = 250, HITO_PREN = 100;

  // ── utilidades ──
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const nf = n => Number(n || 0).toLocaleString('es-AR');
  const dm = s => s.slice(8, 10) + '/' + s.slice(5, 7);
  // fecha de cualquier formato del sistema (yyyy-mm-dd..., dd/mm/yyyy) → yyyy-mm-dd
  const nF = f => { if (!f) return ''; const s = String(f).trim(); const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? m[3] + '-' + pad(m[2]) + '-' + pad(m[1]) : (/^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : ''); };
  const diaD = s => new Date(s + 'T12:00:00');
  const difDias = (a, b) => Math.round((diaD(b) - diaD(a)) / 86400000);
  const sumar = (s, n) => { const d = diaD(s); d.setDate(d.getDate() + n); return ymd(d); };
  const habil = s => { const w = diaD(s).getDay(); return w !== 0 && w !== 6 && !FERIADOS[s]; };
  const esAdmin = () => !!(typeof ME !== 'undefined' && ME && ME.rol === 'admin');
  const yo = () => (typeof ME !== 'undefined' && ME) ? ME : null;
  const veArea = a => { try { return typeof _eaVe === 'function' ? _eaVe(a) : esAdmin(); } catch (e) { return false; } };

  // fecha de hoy (o la de prueba)
  FE.prueba = null;
  try { const q = new URLSearchParams(location.search).get('fe_fecha'); if (q && /^\d{4}-\d{2}-\d{2}$/.test(q)) FE._pruebaPedida = q; } catch (e) {}
  const hoy = () => FE.prueba || ymd(new Date());
  // "ya lo vio": en prueba no se guarda nada
  const visto = k => { if (FE.prueba) return false; try { return !!localStorage.getItem(k); } catch (e) { return false; } };
  const marcar = k => { if (FE.prueba) return; try { localStorage.setItem(k, '1'); } catch (e) {} };

  // ── estilos ──
  function css() {
    if (document.getElementById('fe-css')) return;
    const st = document.createElement('style'); st.id = 'fe-css';
    st.textContent = `
#v-panel-principal.fe-con-col > div:first-child{margin-left:max(286px,calc(50% - 440px)) !important}
#fe-col{position:absolute;z-index:2;top:40px;left:max(16px,calc(50% - 710px));width:250px;display:flex;flex-direction:column;gap:10px}
#fe-col:empty{display:none}
.fe-colt{display:flex;align-items:center;font-size:11.5px;font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:rgba(255,255,255,.88);margin:0 2px 2px}
.fe-colt .fe-cerrar{display:none;margin-inline-start:auto;background:transparent;border:0;color:#fff;font-size:18px;cursor:pointer}
.fe-fr,.fe-rot{border-radius:14px;padding:10px 12px;font-size:13px;line-height:1.35;background:rgba(255,255,255,.13);border:1px solid rgba(255,255,255,.26);color:#fff}
.fe-fr{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.fe-fr .e{font-size:21px;flex:none}
.fe-fr .t{flex:1 1 150px;min-width:0}
.fe-fr b{display:block;font-size:13.5px}
.fe-fr button{flex:none;border:0;border-radius:10px;padding:6px 11px;font-weight:800;font-size:12.5px;cursor:pointer;background:#fff;color:#1e3a8a}
.fe-fr .x{background:transparent;color:inherit;opacity:.7;padding:2px 4px;font-size:14px;align-self:flex-start}
.fe-fr.am{background:#fef3c7;border-color:#fde68a;color:#78350f}
.fe-fr.ro{background:#fee2e2;border-color:#fecaca;color:#7f1d1d}
.fe-fr.vd{background:#dcfce7;border-color:#bbf7d0;color:#14532d}
.fe-fr.am button,.fe-fr.ro button,.fe-fr.vd button{background:#0f172a;color:#fff}
.fe-rot{display:block;width:100%;box-sizing:border-box;text-align:left;font-family:inherit;cursor:pointer}
.fe-rot:hover{background:rgba(255,255,255,.2)}
.fe-rot .h,.fe-eq .h{display:flex;align-items:center;gap:6px;font-size:11px;font-weight:800;letter-spacing:.05em;text-transform:uppercase;opacity:.88}
.fe-rot .mas{margin-inline-start:auto;letter-spacing:0;text-transform:none;font-weight:700}
.fe-rot .cu{display:flex;gap:9px;align-items:flex-start;margin-top:7px;min-height:56px;transition:opacity .35s}
.fe-rot .cu .e{font-size:21px;line-height:1.1;flex:none}
.fe-rot .cu b{display:block;font-size:13.5px}
.fe-rot .pie{display:flex;align-items:center;gap:8px;margin-top:7px}.fe-rot .fl{border:0;background:rgba(255,255,255,.16);color:#fff;border-radius:8px;width:26px;height:24px;font-size:16px;line-height:1;cursor:pointer;flex:none;font-family:inherit}.fe-rot .fl:hover{background:rgba(255,255,255,.3)}.fe-rot .fl:last-child{margin-inline-start:auto}.fe-rot .nro{font-size:11px;opacity:.75}
.fe-rot .dots{display:flex;gap:5px;flex-wrap:wrap}.fe-rot .dots i{width:6px;height:6px;border-radius:50%;background:rgba(255,255,255,.3)}.fe-rot .dots i.on{background:#fde68a}
.fe-eq{border-radius:14px;padding:10px 12px;background:#fff;color:#0f172a;font-size:13px}
.fe-eq .h{color:#78350f;opacity:1}
.fe-eq .cols{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:7px}
.fe-eq .q{font-size:11px;font-weight:800;color:#64748b;margin-bottom:2px}
.fe-eq ol{margin:0;padding:0;list-style:none}.fe-eq li{display:flex;gap:4px;padding:2px 0}.fe-eq li b{margin-inline-start:auto;font-variant-numeric:tabular-nums}
.fe-eq p{margin:0;color:#64748b}
.fe-eq .nota{margin-top:6px;font-size:11px;color:#64748b;line-height:1.3}
#fe-hoy-bt{display:none} #fe-col-bg{display:none}
#fe-dia-ab{position:fixed;inset:0;z-index:9995;background:rgba(15,23,42,.55);display:flex;align-items:center;justify-content:center;padding:16px}
#fe-dia-ab .fe-ab{background:#fff;color:#0f172a;border-radius:16px;padding:16px 18px;width:min(420px,100%);max-height:86vh;overflow:auto;box-shadow:0 14px 40px rgba(0,0,0,.35)}
#fe-dia-ab .hd{display:flex;align-items:center;font-weight:800;font-size:16px}
#fe-dia-ab .hd button{margin-inline-start:auto;background:transparent;border:0;font-size:18px;color:#64748b;cursor:pointer}
#fe-dia-ab ul{margin:10px 0 0;padding:0;list-style:none}
#fe-dia-ab li{display:flex;gap:10px;padding:9px 0;border-top:1px solid #eef2f7;font-size:14px;line-height:1.4}#fe-dia-ab li:first-child{border-top:0}
#fe-dia-ab li .e{font-size:20px;flex:none}#fe-dia-ab li b{display:block}
@media (max-width:1199px){
#v-panel-principal.fe-con-col > div:first-child{margin-left:auto !important}
#fe-col{position:fixed;top:0;bottom:0;left:0;width:280px;max-width:86vw;overflow:auto;padding:calc(18px + env(safe-area-inset-top,0px)) 14px calc(18px + env(safe-area-inset-bottom,0px));background:linear-gradient(160deg,#0f172a,#1e3a8a);box-shadow:4px 0 24px rgba(0,0,0,.35);transform:translateX(-105%);transition:transform .25s;z-index:9990}
#fe-col.open{transform:none}
#fe-col-bg.on{display:block;position:fixed;inset:0;z-index:9988;background:rgba(15,23,42,.35)}
.fe-colt .fe-cerrar{display:block;padding:6px 10px;margin-top:-6px;margin-inline-end:-8px;font-size:20px}
#fe-hoy-bt{display:block;position:fixed;left:0;top:42%;z-index:9989;border:0;border-radius:0 12px 12px 0;padding:12px 7px;background:#fde68a;color:#1e1b4b;font-weight:800;font-size:13px;writing-mode:vertical-rl;cursor:pointer;box-shadow:2px 2px 10px rgba(0,0,0,.25)}
}
@media (prefers-reduced-motion:reduce){.fe-rot .cu,#fe-col{transition:none}}
.fe-num{font-variant-numeric:tabular-nums;font-weight:900}
#fe-ov{position:fixed;inset:0;z-index:9999;background:radial-gradient(circle at 50% 28%,#1e1b4b 0%,#020617 78%);display:flex;align-items:center;justify-content:center;overflow:hidden;color:#fff}
#fe-card{position:relative;z-index:3;width:min(460px,92vw);max-height:92vh;overflow:auto;text-align:center;padding:26px 22px}
#fe-card h2{margin:0;font-size:clamp(34px,9vw,48px);line-height:1.05;background:linear-gradient(90deg,#fde68a,#f9a8d4,#93c5fd);-webkit-background-clip:text;background-clip:text;color:transparent}
#fe-card h3{margin:0 0 6px;font-size:24px;color:#fde68a}
#fe-card p{margin:10px 0 0;color:#e0e7ff;font-size:15px;line-height:1.45}
#fe-card .big{font-size:56px;font-weight:900;color:#fde68a;line-height:1;margin-top:14px;font-variant-numeric:tabular-nums}
#fe-card .grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:16px;text-align:left}
#fe-card .grid>div{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);border-radius:14px;padding:10px 12px}
#fe-card .grid b{display:block;font-size:20px;color:#fde68a;font-variant-numeric:tabular-nums}
#fe-card .grid span{font-size:12px;color:#c7d2fe}
#fe-card .area{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);border-radius:14px;padding:10px 12px;margin-top:10px;text-align:left}
#fe-card .area .n{font-weight:800;font-size:14px;margin-bottom:6px}
#fe-card .area .v{display:flex;gap:16px;flex-wrap:wrap;font-size:12.5px;color:#c7d2fe}
#fe-card .area .v b{font-size:19px;color:#fde68a;margin-right:4px;font-variant-numeric:tabular-nums}
#fe-card .bts{display:flex;gap:10px;justify-content:center;margin-top:20px}
#fe-card button{border:0;border-radius:12px;padding:12px 20px;font-weight:800;font-size:15px;cursor:pointer;background:#fde68a;color:#1e1b4b}
#fe-card button.sec{background:rgba(255,255,255,.12);color:#fff}
#fe-card .pts{display:flex;gap:6px;justify-content:center;margin-top:16px}
#fe-card .pts i{width:7px;height:7px;border-radius:50%;background:rgba(255,255,255,.3)}
#fe-card .pts i.on{background:#fde68a}
#fe-card .carg{opacity:.75;font-size:14px;margin-top:18px}
.fe-fw{position:absolute;border-radius:50%;width:6px;height:6px;opacity:0;z-index:1;animation:feBoom 2.4s ease-out infinite}
@keyframes feBoom{0%{transform:scale(.2);opacity:1;box-shadow:0 0 0 0 currentColor}60%{opacity:1}100%{transform:scale(1.6);opacity:0;box-shadow:0 -40px 0 0 currentColor,28px -28px 0 0 currentColor,40px 0 0 0 currentColor,28px 28px 0 0 currentColor,0 40px 0 0 currentColor,-28px 28px 0 0 currentColor,-40px 0 0 0 currentColor,-28px -28px 0 0 currentColor}}
.fe-pp{position:fixed;top:-16px;width:8px;height:13px;border-radius:2px;z-index:10000;pointer-events:none;animation:feCae linear forwards}
@keyframes feCae{to{transform:translateY(110vh) rotate(720deg)}}
#fe-hito{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:9998;width:min(440px,92vw);background:#0f172a;color:#fff;border-radius:16px;padding:14px 16px;display:flex;gap:12px;align-items:center;box-shadow:0 12px 30px rgba(0,0,0,.35);font-size:14px;line-height:1.35;cursor:pointer}
#fe-hito .e{font-size:30px}
#fe-hito b{display:block;font-size:15px}
#fe-aniv{position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,.45);display:flex;align-items:center;justify-content:center}
#fe-aniv>div{background:#fff;color:#0f172a;border-radius:22px;padding:30px 32px;text-align:center;max-width:420px;margin:20px;box-shadow:0 20px 60px rgba(0,0,0,.3)}
#fe-aniv .t{font-size:26px;font-weight:900;color:#1d4ed8;margin:8px 0 6px}
#fe-aniv button{margin-top:16px;border:0;border-radius:12px;padding:10px 22px;font-weight:800;font-size:15px;color:#fff;background:linear-gradient(90deg,#1d4ed8,#7c3aed);cursor:pointer}
@media (prefers-reduced-motion:reduce){.fe-fw,.fe-pp{display:none}}`;
    document.head.appendChild(st);
  }

  // papelitos que caen por toda la pantalla
  function papelitos(n) {
    const cols = ['#fde68a', '#f9a8d4', '#93c5fd', '#86efac', '#fca5a5', '#c4b5fd'];
    for (let i = 0; i < (n || 80); i++) {
      const p = document.createElement('i'); p.className = 'fe-pp';
      p.style.left = Math.random() * 100 + 'vw'; p.style.background = cols[i % cols.length];
      p.style.animationDuration = (2.6 + Math.random() * 2.4) + 's'; p.style.animationDelay = (Math.random() * 1.4) + 's';
      p.addEventListener('animationend', () => p.remove());
      document.body.appendChild(p);
    }
  }

  // ── datos de Empleados (cumpleaños de ingreso y vacaciones). Si la base no deja leerlos, no se muestra nada de esto ──
  let EMP = null;
  async function empleados() {
    if (EMP) return EMP;
    EMP = [];
    try {   // v3.9.376: sale de empleados_fechas() (la ficha completa queda solo para Contabilidad)
      let r = await SB.rpc('empleados_fechas');
      if (r.error) r = await SB.from('c2_empleados').select('id,nombre,usr,fecha_ingreso,fecha_egreso,activo');
      if (!r.error) EMP = (r.data || []).filter(e => e.activo !== false && !e.fecha_egreso);
    } catch (e) {}
    return EMP;
  }
  const nom1 = e => String((e && e.nombre) || '').trim().split(/\s+/)[0] || '';
  const miFicha = () => { const u = yo(); return u && EMP ? EMP.find(e => e.usr && String(e.usr).toLowerCase() === String(u.usr).toLowerCase()) : null; };
  const miNombre = () => { const f = miFicha(); if (f) return nom1(f); const u = yo(); return String((u && (u.nom || u.usr)) || '').trim().split(/\s+/)[0]; };
  // años que cumple en la empresa en la fecha f (aniversario el mismo día y mes; el 29/2 se festeja el 28/2)
  function aniosHoy(ing, f) {
    const s = nF(ing); if (!s) return 0;
    const [y, m, d] = s.split('-').map(Number), [yf, mf, df] = f.split('-').map(Number);
    const ult = new Date(yf, m, 0).getDate();
    return (m === mf && Math.min(d, ult) === df && yf > y) ? yf - y : 0;
  }

  // ── columna del día, a la izquierda del Panel principal (v3.9.287) ──
  const FR = [];
  function franja(o) { FR.push(o); }
  const SET = { hoy: [], tuyo: [] };   // tarjetas que rotan: { e, t, s } (t y s ya escapados)
  let EQ = null;                         // tarjeta del equipo (solo admins), html armado
  const SETS = [['hoy', '📅 Un día como hoy'], ['tuyo', '🔥 Lo tuyo']];   // v3.9.289: los datos del día van dentro de Un día como hoy
  const sinMov = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  function abrir(titulo, L) {
    const v = document.getElementById('fe-dia-ab'); if (v) v.remove();
    const ov = document.createElement('div'); ov.id = 'fe-dia-ab';
    ov.innerHTML = `<div class="fe-ab" role="dialog" aria-label="${h(titulo)}"><div class="hd">${h(titulo)}<button type="button" aria-label="Cerrar">✕</button></div><ul>${L.map(x => `<li><span class="e">${x.e}</span><div><b>${x.t}</b>${x.s || ''}</div></li>`).join('')}</ul></div>`;
    const cerrar = () => { ov.remove(); document.removeEventListener('keydown', esc); };
    const esc = ev => { if (ev.key === 'Escape') cerrar(); };
    ov.onclick = ev => { if (ev.target === ov) cerrar(); };
    ov.querySelector('.hd button').onclick = cerrar;
    document.addEventListener('keydown', esc);
    document.body.appendChild(ov);
  }
  function pintar() {
    const pp = document.getElementById('v-panel-principal'); if (!pp) return;
    const viejo = document.getElementById('fe-franjas'); if (viejo) viejo.remove();
    let col = document.getElementById('fe-col');
    if (!col) { col = document.createElement('aside'); col.id = 'fe-col'; col.setAttribute('aria-label', 'El día'); pp.appendChild(col); }
    let bt = document.getElementById('fe-hoy-bt');
    // v3.9.374: en el celular la columna se cierra con la ✕ o tocando afuera (fondo oscuro); antes solo con la ✕, que en modo app quedaba bajo la hora
    let bg = document.getElementById('fe-col-bg');
    if (!bg) { bg = document.createElement('div'); bg.id = 'fe-col-bg'; pp.appendChild(bg); }
    const abrirCol = on => { col.classList.toggle('open', on); bg.classList.toggle('on', on); };
    bg.onclick = () => abrirCol(false);
    if (!bt) { bt = document.createElement('button'); bt.type = 'button'; bt.id = 'fe-hoy-bt'; bt.textContent = '☀️ Hoy'; pp.appendChild(bt); }
    bt.onclick = () => abrirCol(!col.classList.contains('open'));
    (FE._rot || []).forEach(clearInterval); FE._rot = [];
    const dia = hoy();
    const L = FR.filter(f => !visto('olyar_fe_x_' + f.k + '_' + dia)).sort((a, b) => (a.orden || 9) - (b.orden || 9));
    const partes = [];
    SETS.forEach(([k, t]) => { if (SET[k].length) partes.push(`<div class="fe-rot" role="button" tabindex="0" data-set="${k}" data-t="${h(t)}"></div>`); });
    if (EQ) partes.push(EQ);
    L.forEach((f, i) => partes.push(`<div class="fe-fr ${f.tono || ''}" data-i="${i}"><span class="e">${f.e}</span><div class="t"><b>${f.t}</b>${f.s || ''}</div>${f.bt ? `<button type="button" data-a="bt">${h(f.bt)}</button>` : ''}<button type="button" class="x" data-a="x" title="Ocultar por hoy" aria-label="Ocultar por hoy">✕</button></div>`));
    if (!partes.length) { col.innerHTML = ''; abrirCol(false); pp.classList.remove('fe-con-col'); bt.style.display = 'none'; return; }
    pp.classList.add('fe-con-col'); bt.style.display = '';
    const d = diaD(dia);
    col.innerHTML = `<div class="fe-colt">☀️ ${DIAS[d.getDay()]} ${d.getDate()}<button type="button" class="fe-cerrar" aria-label="Cerrar">✕</button></div>` + partes.join('');
    col.querySelector('.fe-cerrar').onclick = () => abrirCol(false);
    col.querySelectorAll('.fe-fr').forEach(el => {
      const f = L[Number(el.dataset.i)];
      el.querySelector('[data-a="x"]').onclick = () => { try { localStorage.setItem('olyar_fe_x_' + f.k + '_' + dia, '1'); } catch (e) {} el.remove(); };
      const b = el.querySelector('[data-a="bt"]'); if (b && f.fn) b.onclick = f.fn;
    });
    col.querySelectorAll('.fe-rot').forEach((b, n) => {
      // v3.9.289: arranca en un dato al azar, flechas para pasar a mano y rota aunque la compu tenga "reducir movimiento" (sin fundido)
      const S = SET[b.dataset.set], t = b.dataset.t, N = S.length; let i = N > 1 ? Math.floor(Math.random() * N) : 0, quieto = false, mano = 0;
      const ver = () => { const x = S[i]; b.innerHTML = `<div class="h">${h(t)}<span class="mas">Ver todo ›</span></div><div class="cu"><span class="e">${x.e}</span><div><b>${x.t}</b>${x.s || ''}</div></div>${N > 1 ? `<div class="pie"><button type="button" class="fl" data-d="-1" aria-label="Anterior">‹</button><span class="dots">${S.map((_, j) => `<i class="${j === i ? 'on' : ''}"></i>`).join('')}</span><span class="nro">${i + 1} de ${N}</span><button type="button" class="fl" data-d="1" aria-label="Siguiente">›</button></div>` : ''}`; };
      const paso = d => { i = (i + d + N) % N; ver(); };
      ver();
      b.onclick = ev => { const f = ev.target.closest('.fl'); if (f) { ev.stopPropagation(); mano = Date.now(); paso(Number(f.dataset.d)); return; } abrir(t, S); };
      b.onkeydown = ev => { if (ev.target !== b) return; if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); abrir(t, S); } else if (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') { ev.preventDefault(); mano = Date.now(); paso(ev.key === 'ArrowRight' ? 1 : -1); } };
      b.onmouseenter = () => { quieto = true; }; b.onmouseleave = () => { quieto = false; };
      if (false && N > 1) FE._rot.push(setInterval(() => {   // v3.9.320: ya no rota solo (en Windows parpadeaba); se pasa con las flechas
        if (quieto || document.hidden || Date.now() - mano < 8000) return;
        if (sinMov()) { paso(1); return; }
        const cu = b.querySelector('.cu'); if (cu) cu.style.opacity = '0';
        setTimeout(() => paso(1), 350);
      }, 8000 + n * 900));
    });
  }

  // 2 · cuentas regresivas
  async function cuentas() {
    const d = hoy(), y = Number(d.slice(0, 4)), m = d.slice(5, 7), dd = Number(d.slice(8, 10));
    if (m === '12' && dd >= 15) {
      const n = difDias(d, (y + 1) + '-01-01');
      franja(n === 1
        ? { k: 'anio', orden: 5, e: '🎆', t: 'Hoy es el último día de ' + y, s: 'Mañana arranca ' + (y + 1) + '.' }
        : { k: 'anio', orden: 5, e: '🎆', t: `Faltan <span class="fe-num">${n}</span> días para ${y + 1}`, s: 'El ' + (y + 1) + ' arranca un ' + DIAS[diaD((y + 1) + '-01-01').getDay()] + '.' });
    }
    // vacaciones propias
    await empleados();
    const mia = miFicha(); if (!mia) return;
    try {
      const r = await SB.from('c2_vacaciones').select('desde,hasta,dias').eq('empleado_id', mia.id).gte('desde', sumar(d, 1)).lte('desde', sumar(d, 30)).order('desde').limit(1);
      const v = !r.error && r.data && r.data[0];
      const n = v ? difDias(d, nF(v.desde)) : 0;
      if (v && n >= 1) {
        const rango = 'Del ' + dm(nF(v.desde)) + ' al ' + dm(nF(v.hasta)) + '.';
        franja({ k: 'vac', orden: 6, tono: 'vd', e: '🏖️', t: n === 1 ? 'Mañana empiezan tus vacaciones' : `Faltan <span class="fe-num">${n}</span> días para tus vacaciones`, s: rango + ' Dejá tus trámites al día.' });
      }
    } catch (e) {}
  }

  // 3 · feriados y cierre de mes
  function feriados() {
    const d = hoy();
    for (let i = 1; i <= 3; i++) {
      const f = sumar(d, i), w = diaD(f).getDay();
      if (!FERIADOS[f] || w === 0 || w === 6) continue;
      const cuando = i === 1 ? 'Mañana' : 'El ' + DIAS[w] + ' ' + dm(f);
      // último día hábil antes del feriado
      let u = sumar(f, -1); while (!habil(u)) u = sumar(u, -1);
      const ult = u === d ? 'hoy' : (u === sumar(d, 1) ? 'mañana' : 'el ' + DIAS[diaD(u).getDay()] + ' ' + dm(u));
      franja({ k: 'fer' + f, orden: 3, tono: 'am', e: '📅', t: cuando + ' es feriado: ' + h(FERIADOS[f]), s: 'Los bancos y registros no abren. Lo que haya que presentar, a más tardar ' + ult + '.' });
      break;
    }
    if (!esAdmin()) return;
    if (!habil(d)) return;
    const mes = d.slice(0, 7); let n = 0;
    for (let x = d; x.slice(0, 7) === mes; x = sumar(x, 1)) if (habil(x)) n++;
    if (n > 3) return;
    franja({ k: 'cierre' + mes, orden: 4, tono: 'ro', e: '🧾', t: n === 1 ? 'Hoy es el último día hábil de ' + MESES[Number(d.slice(5, 7)) - 1] : `Quedan <span class="fe-num">${n}</span> días hábiles para cerrar ${MESES[Number(d.slice(5, 7)) - 1]}`, s: 'Revisá cobros, pagos y facturas pendientes antes del cierre.', bt: 'Ir a Contabilidad', fn: () => { try { irAModoPrincipal('contabilidad2'); } catch (e) {} } });
  }

  // 5 · aniversarios en la empresa
  async function aniversarios() {
    const d = hoy(); await empleados();
    const L = EMP.map(e => ({ e, n: aniosHoy(e.fecha_ingreso, d) })).filter(x => x.n > 0);
    if (!L.length) return;
    const mia = miFicha(), mio = mia && L.find(x => x.e.id === mia.id);
    const otros = L.filter(x => x !== mio);
    if (otros.length) {
      const txt = otros.map(x => h(nom1(x.e)) + ' cumple ' + x.n + ' año' + (x.n === 1 ? '' : 's')).join(' y ');
      franja({ k: 'aniv', orden: 1, e: '🎈', t: 'Hoy ' + txt + ' en la empresa', s: '¡Mandale un saludo!' });
    }
    if (mio) {
      franja({ k: 'anivmio', orden: 1, tono: 'vd', e: '🎉', t: `Hoy cumplís ${mio.n} año${mio.n === 1 ? '' : 's'} en la empresa`, s: '¡Gracias por todo este tiempo!' });
      const k = 'olyar_fe_aniv_' + d + '_' + (yo() || {}).usr;
      if (!visto(k)) (async () => {
        marcar(k);
        await libre();
        const ov = document.createElement('div'); ov.id = 'fe-aniv';
        ov.innerHTML = `<div><div style="font-size:52px">🎉</div><div class="t">¡Feliz aniversario, ${h(nom1(mio.e))}!</div><div style="font-size:15px;color:#334155">Hoy cumplís ${mio.n} año${mio.n === 1 ? '' : 's'} en la empresa. Gracias por todo lo que hacés. Te saluda todo el equipo.</div><button type="button">¡Gracias! 🥳</button></div>`;
        const cerrar = () => ov.remove();
        ov.querySelector('button').onclick = cerrar; ov.addEventListener('click', ev => { if (ev.target === ov) cerrar(); });
        document.body.appendChild(ov); papelitos(70);
      })();
    }
  }

  // espera a que no haya otro cartel grande abierto (cumpleaños, año nuevo)
  async function libre() { for (let i = 0; i < 120 && (document.getElementById('cumple-ov') || document.getElementById('fe-ov') || document.getElementById('fe-aniv')); i++) await new Promise(r => setTimeout(r, 1000)); }

  // 4 · hitos del año (solo quien ve Comercial: usa las solicitudes ya cargadas)
  function hitos() {
    if (typeof RECORDS === 'undefined' || !RECORDS.length || !veArea('comercial')) return;
    const d = hoy(), y = d.slice(0, 4), u = (yo() || {}).usr;
    const sol = RECORDS.map(r => ({ f: nF(r.fechaReg) || nF(r.fecha), r })).filter(x => x.f && x.f.slice(0, 4) === y && x.f <= d).sort((a, b) => a.f < b.f ? -1 : a.f > b.f ? 1 : String(a.r.id).localeCompare(String(b.r.id)));
    const pren = RECORDS.map(r => ({ f: nF(typeof etFechaPaso === 'function' ? etFechaPaso(r, 'prenda_entregada') : ''), r })).filter(x => x.f && x.f.slice(0, 4) === y && x.f <= d).sort((a, b) => a.f < b.f ? -1 : a.f > b.f ? 1 : 0);
    const L = [];
    const ver = (A, paso, cual, quien) => {
      const m = Math.floor(A.length / paso) * paso; if (!m) return;
      const x = A[m - 1]; if (x.f !== d) return;   // el número redondo se alcanzó hoy
      const k = 'olyar_fe_hito_' + cual + '_' + y + '_' + m + '_' + u; if (visto(k)) return;
      L.push({ k, txt: `¡Llegamos a ${nf(m)} ${cual === 'sol' ? 'solicitudes cargadas' : 'prendas entregadas'} en ${y}!`, s: quien(x) });
    };
    ver(sol, HITO_SOL, 'sol', x => x.r.usuario ? 'La número ' + nf(Math.floor(sol.length / HITO_SOL) * HITO_SOL) + ' la cargó ' + String(x.r.usuario).trim().split(/\s+/)[0] + ' hoy.' : 'Se llegó hoy.');
    ver(pren, HITO_PREN, 'pren', () => 'La número ' + nf(Math.floor(pren.length / HITO_PREN) * HITO_PREN) + ' se entregó hoy. ¡Gracias, equipo!');
    if (!L.length) return;
    const it = L[0]; marcar(it.k);
    (async () => {
      await libre();
      const v = document.getElementById('fe-hito'); if (v) v.remove();
      const el = document.createElement('div'); el.id = 'fe-hito'; el.title = 'Cerrar';
      el.innerHTML = `<span class="e">🎉</span><div><b>${h(it.txt)}</b>${h(it.s)}</div>`;
      el.onclick = () => el.remove();
      document.body.appendChild(el); papelitos(60);
      setTimeout(() => { try { el.remove(); } catch (e) {} }, 20000);
    })();
  }

  // 1 · ¡Feliz año! con el resumen del año anterior
  const ENT_AREA = e => {
    e = String(e || '');
    if (/^(solicitud|prenda|liquidacion|concesionaria|gestor|mails_recibidos|credito|cuota)/.test(e)) return 'Comercializadora';
    if (/^presup/.test(e)) return 'Presupuestos';
    if (/^sociedad/.test(e)) return 'Sociedades';
    if (/^cba_/.test(e)) return 'Córdoba';
    if (/^copas/.test(e)) return 'Copias y trámites de banco';
    if (/^(emp_|c2_empleados|c2_vacaciones|c2_ausencias|c2_sueldo)/.test(e)) return 'Empleados y sueldos';
    if (/^(c2_|contabilidad)/.test(e)) return 'Contabilidad';
    if (/^form_/.test(e)) return 'Formularios';
    if (/^(usuarios|perfiles)/.test(e)) return 'Usuarios';
    return 'Otras secciones';
  };
  async function miAnio(Y) {
    const u = yo(); const R = { cambios: 0, dias: 0, mes: null, dia: null, areas: [], sols: 0 };
    try {
      const quienes = [...new Set([u.nom, u.usr].filter(Boolean))];
      const q = () => SB.from('historial_cambios').select('entidad,created_at').in('usuario', quienes).gte('created_at', Y + '-01-01T03:00:00Z').lt('created_at', (Y + 1) + '-01-01T03:00:00Z').order('created_at');
      const { data } = typeof _sbAll === 'function' ? await _sbAll(q) : await q();
      const D = new Set(), M = {}, W = {}, A = {};
      (data || []).forEach(x => {
        const t = new Date(x.created_at); if (isNaN(t)) return;
        D.add(ymd(t)); M[t.getMonth()] = (M[t.getMonth()] || 0) + 1; W[t.getDay()] = (W[t.getDay()] || 0) + 1;
        const a = ENT_AREA(x.entidad); A[a] = (A[a] || 0) + 1;
      });
      const top = o => { const e = Object.entries(o).sort((a, b) => b[1] - a[1])[0]; return e ? Number(e[0]) : null; };
      R.cambios = (data || []).length; R.dias = D.size;
      const mm = top(M), ww = top(W); R.mes = mm === null ? null : MESES[mm]; R.dia = ww === null ? null : DIAS[ww];
      R.areas = Object.entries(A).filter(a => a[0] !== 'Otras secciones').sort((a, b) => b[1] - a[1]).slice(0, 3).map(a => a[0]);
    } catch (e) { console.warn('fechas · tu año:', e); }
    try { if (typeof RECORDS !== 'undefined') R.sols = RECORDS.filter(r => r.usuario && r.usuario === u.nom && (nF(r.fechaReg) || nF(r.fecha)).slice(0, 4) === String(Y)).length; } catch (e) {}
    return R;
  }
  async function areasAnio(Y) {
    const y = String(Y), en = f => nF(f).slice(0, 4) === y, out = [];
    try {
      if (veArea('comercial') && typeof RECORDS !== 'undefined' && RECORDS.length)
        out.push({ n: '🚗 Comercial', v: [[RECORDS.filter(r => en(r.fechaReg || r.fecha)).length, 'solicitudes cargadas'], [RECORDS.filter(r => typeof etFechaPaso === 'function' && en(etFechaPaso(r, 'prenda_entregada'))).length, 'prendas entregadas']] });
    } catch (e) {}
    try {
      if (veArea('sociedades') || veArea('johndeere')) {
        if (typeof SOC_TODAS !== 'undefined' && !SOC_TODAS.length && typeof loadSociedades === 'function') { const m = typeof SOC_MODO !== 'undefined' ? SOC_MODO : null; await loadSociedades(); try { if (m && typeof socModo === 'function') socModo(m); } catch (e) {} }
        [['sociedades', '🏛️ Sociedades'], ['johndeere', '🚜 John Deere']].forEach(([t, n]) => {
          if (!veArea(t)) return;
          const S = SOC_TODAS.filter(r => (r.tipo === 'johndeere') === (t === 'johndeere') && en(r.fecha));
          out.push({ n, v: [[S.length, 'trámites iniciados'], [S.filter(r => typeof _socFin === 'function' && _socFin(r)).length, 'ya finalizados']] });
        });
      }
    } catch (e) {}
    try {
      if (veArea('cordoba') && typeof _eaScript === 'function' && await _eaScript('cba-script', 'cordoba.js', () => window.CBA && typeof CBA.cargar === 'function', 'v-cordoba')) {
        if (!CBA.ok) { if (CBA.cargando && typeof _eaEspera === 'function') await _eaEspera(() => !CBA.cargando); else await CBA.cargar(true); }
        if (CBA.ok) out.push({ n: '📍 Córdoba', v: [[CBA.rows.filter(r => en(r.ingreso_oficina)).length, 'trámites ingresados'], [CBA.rows.filter(r => en(r.terminado)).length, 'terminados']] });
      }
    } catch (e) {}
    try {
      const COP = [['copia', '📋 Copias Registrales'], ['empleado', '🏦 Empleado de Banco'], ['informe', '🧾 Informes de Banco'], ['cancelacion', '🔓 Cancelación de Prendas'], ['restopais', '🗺️ Resto del País']].filter(c => veArea(c[0]));
      if (COP.length && typeof COPAS_CACHE !== 'undefined') {
        if (!COPAS_CACHE.length && typeof loadCopas === 'function') await loadCopas();
        COP.forEach(([t, n]) => { const C = COPAS_CACHE.filter(c => (c.tipo || 'copia') === t); out.push({ n, v: [[C.filter(c => en(c.fechaPedido)).length, 'pedidos'], [C.filter(c => en(c.fechaEntregada)).length, 'entregados']] }); });
      }
    } catch (e) {}
    return out.filter(a => a.v.some(x => x[0] > 0));
  }

  FE.anioNuevo = async function (forzar) {
    const d = hoy(), Y = Number(d.slice(0, 4)) - 1, u = yo(); if (!u) return;
    const k = 'olyar_fe_anio_' + (Y + 1) + '_' + u.usr;
    if (!forzar && visto(k)) return;
    marcar(k);
    await libre(); css();
    const datos = Promise.all([miAnio(Y), areasAnio(Y)]);
    const ov = document.createElement('div'); ov.id = 'fe-ov';
    ov.innerHTML = '<div id="fe-card"></div>';
    const cols = ['#fde68a', '#f9a8d4', '#93c5fd', '#86efac', '#fca5a5'];
    for (let i = 0; i < 9; i++) { const f = document.createElement('i'); f.className = 'fe-fw'; f.style.cssText = `left:${8 + Math.random() * 84}%;top:${6 + Math.random() * 38}%;color:${cols[i % 5]};animation-delay:${(i * 0.3).toFixed(2)}s`; ov.appendChild(f); }
    document.body.appendChild(ov); papelitos(90);
    const card = ov.querySelector('#fe-card');
    let paso = 0, D = null, pasos = 4;
    const cerrar = () => ov.remove();
    const puntos = () => `<div class="pts">${Array.from({ length: pasos }, (_, i) => `<i class="${i === paso ? 'on' : ''}"></i>`).join('')}</div>`;
    const bts = (sig, txt) => `<div class="bts">${paso > 0 ? '<button type="button" class="sec" data-a="ant">←</button>' : ''}<button type="button" data-a="${sig}">${txt}</button></div>`;
    function ver() {
      const nom = h(miNombre());
      if (paso === 0) card.innerHTML = `<h2>¡Feliz ${Y + 1}${nom ? ',<br>' + nom : ''}!</h2><p>Gracias por todo lo que hiciste en ${Y}. Antes de arrancar, mirá cómo fue tu año en el sistema.</p>${bts('sig', 'Ver mi ' + Y + ' →')}${puntos()}`;
      else if (!D) card.innerHTML = `<h3>Tu ${Y}</h3><div class="carg">Juntando tus números…</div>${bts('nada', '…')}${puntos()}`;
      else if (paso === 1) {
        const m = D[0];
        card.innerHTML = m.cambios
          ? `<h3>Tu ${Y}</h3><div class="big">${nf(m.cambios)}</div><p>movimientos que guardaste en el sistema</p>
             <div class="grid"><div><b>${nf(m.dias)}</b><span>días con trabajo cargado</span></div>${m.mes ? `<div><b>${h(m.mes[0].toUpperCase() + m.mes.slice(1))}</b><span>tu mes con más trabajo</span></div>` : ''}${m.dia ? `<div><b>${h(m.dia[0].toUpperCase() + m.dia.slice(1))}</b><span>el día que más trabajaste</span></div>` : ''}${m.sols ? `<div><b>${nf(m.sols)}</b><span>solicitudes que cargaste</span></div>` : ''}</div>
             ${m.areas.length ? `<p>Donde más trabajaste: <b>${m.areas.map(h).join(', ')}</b>.</p>` : ''}${bts('sig', 'Seguir →')}${puntos()}`
          : `<h3>Tu ${Y}</h3><p>Este año no encontramos movimientos tuyos guardados en el sistema. ¡El ${Y + 1} es tuyo!</p>${bts('sig', 'Seguir →')}${puntos()}`;
      } else if (paso === 2 && D[1].length) {
        card.innerHTML = `<h3>Tu área en ${Y}</h3><p>Lo que hizo el equipo en las áreas donde trabajás:</p>${D[1].map(a => `<div class="area"><div class="n">${h(a.n)}</div><div class="v">${a.v.map(x => `<span><b>${nf(x[0])}</b>${h(x[1])}</span>`).join('')}</div></div>`).join('')}${bts('sig', 'Seguir →')}${puntos()}`;
      } else {
        card.innerHTML = `<h2>¡Vamos por el ${Y + 1}!</h2><p>Que sea un gran año para vos y para todo el equipo.</p>${bts('fin', 'Empezar ' + (Y + 1) + ' 🎉')}${puntos()}`;
      }
      card.querySelectorAll('button').forEach(b => b.onclick = () => {
        const a = b.dataset.a;
        if (a === 'fin') return cerrar();
        if (a === 'nada') return;
        if (a === 'ant') paso = Math.max(0, paso - 1 - (paso === 3 && D && !D[1].length ? 1 : 0));
        else { paso++; if (paso === 2 && D && !D[1].length) paso = 3; }
        ver();
      });
    }
    ver();
    D = await datos.catch(() => [{ cambios: 0, dias: 0, areas: [] }, []]);
    if (!D[1].length) pasos = 3;
    if (document.body.contains(ov)) ver();
  };

  function anioNuevo() {
    const d = hoy(), mmdd = d.slice(5);
    if (mmdd >= '01-01' && mmdd <= '01-06') FE.anioNuevo(false);
    if (mmdd >= '01-01' && mmdd <= '01-15') {
      const Y = Number(d.slice(0, 4)) - 1;
      franja({ k: 'wrapped', orden: 2, e: '✨', t: 'Tu ' + Y + ' en el sistema', s: 'Tus números y los de tu área en el año que terminó.', bt: 'Ver', fn: () => FE.anioNuevo(true) });
    }
  }

  // 6 · el día (v3.9.284): un día como hoy, hace un año, lo propio del último día hábil y el ranking del equipo (solo admins)
  // Efemérides: una lista fija, solo hechos con fecha segura. Los días sin dato no muestran la franja.
  const EFEM = {
    '01-01': [2002, '💶', 'Empezaron a circular los billetes y monedas de euro.'],
    '01-04': [1643, '🍎', 'Nació Isaac Newton.'],
    '01-07': [1610, '🔭', 'Galileo vio por primera vez lunas de Júpiter con su telescopio.'],
    '01-08': [1942, '🌌', 'Nació Stephen Hawking.'],
    '01-09': [2007, '📱', 'Apple presentó el primer iPhone.'],
    '01-10': [1863, '🚇', 'Se inauguró en Londres el primer subte del mundo.'],
    '01-15': [2001, '📚', 'Nació Wikipedia.'],
    '01-17': [1706, '⚡', 'Nació Benjamin Franklin, el del pararrayos.'],
    '01-18': [1535, '🏛️', 'Francisco Pizarro fundó Lima.'],
    '01-21': [1976, '✈️', 'El Concorde hizo sus primeros vuelos comerciales.'],
    '01-22': [1970, '✈️', 'El Boeing 747 hizo su primer vuelo comercial, de Nueva York a Londres.'],
    '01-24': [1984, '💻', 'Salió a la venta la primera Macintosh.'],
    '01-27': [1756, '🎼', 'Nació Wolfgang Amadeus Mozart.'],
    '01-28': [1986, '🚀', 'Explotó el transbordador Challenger poco después de despegar.'],
    '01-29': [1886, '🚗', 'Karl Benz patentó su automóvil, considerado el primero de la historia.'],
    '02-03': [1813, '⚔️', 'San Martín ganó el combate de San Lorenzo.'],
    '02-04': [2004, '👥', 'Nació Facebook.'],
    '02-07': [1964, '🎸', 'Los Beatles llegaron por primera vez a Estados Unidos.'],
    '02-11': [1847, '💡', 'Nació Thomas Edison.'],
    '02-12': [1809, '🐢', 'Nació Charles Darwin.'],
    '02-15': [1811, '🏫', 'Nació Domingo Faustino Sarmiento.'],
    '02-19': [1878, '🎙️', 'Edison patentó el fonógrafo, la primera máquina que grababa y reproducía sonido.'],
    '02-24': [1955, '🍏', 'Nació Steve Jobs.'],
    '02-25': [1778, '🇦🇷', 'Nació José de San Martín, en Yapeyú.'],
    '02-27': [1812, '🇦🇷', 'Belgrano izó por primera vez la bandera, a orillas del Paraná, en Rosario.'],
    '03-02': [1969, '✈️', 'El Concorde hizo su primer vuelo de prueba.'],
    '03-06': [1899, '💊', 'Bayer registró la marca Aspirina.'],
    '03-10': [1876, '☎️', 'Alexander Graham Bell hizo la primera llamada por teléfono.'],
    '03-12': [1989, '🌐', 'Tim Berners-Lee presentó la propuesta que dio origen a la web.'],
    '03-14': [1879, '🧠', 'Nació Albert Einstein.'],
    '03-17': [1834, '🚗', 'Nació Gottlieb Daimler, pionero del motor a nafta.'],
    '03-18': [1858, '⛽', 'Nació Rudolf Diesel, el del motor diésel.'],
    '03-21': [2006, '🐦', 'Se publicó el primer tuit.'],
    '03-26': [1991, '🤝', 'Argentina, Brasil, Paraguay y Uruguay firmaron el tratado que creó el Mercosur.'],
    '03-30': [1853, '🎨', 'Nació Vincent van Gogh.'],
    '03-31': [1889, '🗼', 'Se inauguró la Torre Eiffel.'],
    '04-01': [1991, '💵', 'Empezó a regir la Convertibilidad: un peso, un dólar.'],
    '04-02': [1982, '🇦🇷', 'Comenzó la guerra de Malvinas.'],
    '04-03': [1973, '📞', 'Se hizo la primera llamada desde un teléfono celular.'],
    '04-04': [1975, '💾', 'Se fundó Microsoft.'],
    '04-12': [1961, '🚀', 'Yuri Gagarin fue la primera persona en viajar al espacio.'],
    '04-15': [1912, '🚢', 'Se hundió el Titanic.'],
    '04-17': [1964, '🐎', 'Ford presentó el primer Mustang.'],
    '04-18': [1955, '🧠', 'Murió Albert Einstein.'],
    '04-22': [1970, '🌍', 'Se celebró el primer Día de la Tierra.'],
    '04-23': [2005, '▶️', 'Se subió el primer video a YouTube.'],
    '04-24': [1990, '🔭', 'Se lanzó al espacio el telescopio Hubble.'],
    '04-26': [1986, '☢️', 'Ocurrió el accidente nuclear de Chernóbil.'],
    '05-01': [1994, '🏎️', 'Murió Ayrton Senna en el circuito de Imola.'],
    '05-06': [1994, '🚆', 'Se inauguró el túnel bajo el Canal de la Mancha.'],
    '05-07': [1824, '🎼', 'Se estrenó la Novena Sinfonía de Beethoven.'],
    '05-08': [1886, '🥤', 'Se vendió la primera Coca-Cola, en una farmacia de Atlanta.'],
    '05-09': [1967, '❤️', 'René Favaloro hizo el primer bypass coronario con su técnica.'],
    '05-11': [1997, '♟️', 'La computadora Deep Blue le ganó un match de ajedrez a Kaspárov.'],
    '05-13': [1950, '🏁', 'Se corrió la primera carrera del Mundial de Fórmula 1, en Silverstone.'],
    '05-20': [1927, '✈️', 'Charles Lindbergh despegó para cruzar solo el Atlántico sin escalas.'],
    '05-22': [1810, '🇦🇷', 'Se hizo el Cabildo Abierto en Buenos Aires.'],
    '05-23': [1936, '🏛️', 'Se inauguró el Obelisco de Buenos Aires.'],
    '05-24': [1883, '🌉', 'Se inauguró el puente de Brooklyn.'],
    '05-25': [1810, '🇦🇷', 'Se formó la Primera Junta.'],
    '05-27': [1937, '🌉', 'Se inauguró el puente Golden Gate.'],
    '05-29': [1953, '🏔️', 'Hillary y Tenzing llegaron por primera vez a la cima del Everest.'],
    '06-04': [1943, '🎶', 'Nació el cuarteto cordobés: tocó por primera vez el Cuarteto Característico Leo.'],
    '06-06': [1944, '⚓', 'Desembarco de Normandía, en la Segunda Guerra Mundial.'],
    '06-10': [1945, '🚗', 'Argentina empezó a manejar por la derecha. Hasta ese día se iba por la izquierda.'],
    '06-11': [1904, '🚗', 'Se fundó el Automóvil Club Argentino.'],
    '06-15': [1844, '🛞', 'Charles Goodyear patentó el caucho vulcanizado, base de las cubiertas.'],
    '06-16': [1903, '🚗', 'Se fundó Ford Motor Company.'],
    '06-17': [1821, '🐎', 'Murió Martín Miguel de Güemes.'],
    '06-20': [1820, '🇦🇷', 'Murió Manuel Belgrano.'],
    '06-24': [1911, '🏎️', 'Nació Juan Manuel Fangio, en Balcarce.'],
    '06-25': [1978, '⚽', 'Argentina ganó su primer Mundial.'],
    '06-27': [1967, '🏧', 'Se instaló el primer cajero automático, en Londres.'],
    '06-29': [1986, '⚽', 'Argentina ganó el Mundial de México.'],
    '07-01': [2003, '🔋', 'Se fundó Tesla.'],
    '07-04': [1776, '🇺🇸', 'Estados Unidos declaró su independencia.'],
    '07-05': [1996, '🐑', 'Nació la oveja Dolly, el primer mamífero clonado de un adulto.'],
    '07-06': [1573, '⛪', 'Jerónimo Luis de Cabrera fundó Córdoba.'],
    '07-09': [1816, '🇦🇷', 'Se declaró la Independencia en Tucumán.'],
    '07-11': [1899, '🚗', 'Se fundó Fiat, en Turín.'],
    '07-13': [1985, '🎤', 'Se hizo el recital Live Aid, en Londres y Filadelfia.'],
    '07-17': [1995, '🏎️', 'Murió Juan Manuel Fangio.'],
    '07-20': [1969, '🌕', 'El Apolo 11 llegó a la Luna.'],
    '07-24': [1911, '🏔️', 'Hiram Bingham dio a conocer Machu Picchu al mundo.'],
    '07-30': [1863, '🚗', 'Nació Henry Ford.'],
    '08-04': [1957, '🏆', 'Fangio ganó en Nürburgring y se aseguró su quinto título de Fórmula 1.'],
    '08-05': [1888, '🚗', 'Bertha Benz hizo el primer viaje largo en auto: unos 100 km.'],
    '08-06': [1991, '🌐', 'Se publicó la primera página web.'],
    '08-12': [1981, '💻', 'IBM presentó su primera computadora personal, la IBM PC.'],
    '08-15': [1914, '🚢', 'Se inauguró el Canal de Panamá.'],
    '08-17': [1850, '🇦🇷', 'Murió José de San Martín.'],
    '08-24': [1899, '📖', 'Nació Jorge Luis Borges.'],
    '08-25': [1991, '🐧', 'Linus Torvalds anunció Linux.'],
    '08-26': [1914, '📖', 'Nació Julio Cortázar.'],
    '08-27': [1920, '📻', 'Los "locos de la azotea" hicieron la primera transmisión de radio del país.'],
    '09-03': [1875, '🚗', 'Nació Ferdinand Porsche.'],
    '09-04': [1998, '🔎', 'Se fundó Google.'],
    '09-05': [1977, '🛰️', 'Se lanzó la sonda Voyager 1, hoy la nave más lejana de la Tierra.'],
    '09-11': [1888, '🍎', 'Murió Sarmiento. Por eso es el Día del Maestro.'],
    '09-24': [1928, '🚌', 'Salió el primer colectivo, en Buenos Aires.'],
    '09-27': [1825, '🚂', 'Se inauguró en Inglaterra el primer tren público a vapor.'],
    '09-28': [1928, '🧪', 'Alexander Fleming descubrió la penicilina.'],
    '09-29': [1899, '🖊️', 'Nació Ladislao Biro, inventor de la birome. Por eso es el Día del Inventor.'],
    '10-01': [1908, '🚗', 'Salió el Ford T, el auto que se fabricó en serie.'],
    '10-02': [1869, '🕊️', 'Nació Mahatma Gandhi.'],
    '10-04': [1957, '🛰️', 'Se lanzó el Sputnik, el primer satélite artificial.'],
    '10-12': [1492, '⛵', 'Colón llegó a América.'],
    '10-17': [1951, '📺', 'Se hizo la primera transmisión de televisión del país.'],
    '10-23': [2001, '🎧', 'Apple presentó el iPod.'],
    '10-24': [2003, '✈️', 'El Concorde hizo su último vuelo comercial.'],
    '10-26': [1891, '🏦', 'Se fundó el Banco de la Nación Argentina.'],
    '10-28': [1886, '🗽', 'Se inauguró la Estatua de la Libertad.'],
    '10-29': [1969, '💻', 'Se mandó el primer mensaje por ARPANET, la red que dio origen a internet.'],
    '10-30': [1983, '🗳️', 'Argentina volvió a votar presidente.'],
    '11-03': [1957, '🐕', 'La perra Laika viajó al espacio en el Sputnik 2.'],
    '11-04': [1922, '🏺', 'Howard Carter encontró la tumba de Tutankamón.'],
    '11-08': [1895, '🩻', 'Wilhelm Röntgen descubrió los rayos X.'],
    '11-09': [1989, '🧱', 'Cayó el Muro de Berlín.'],
    '11-10': [1834, '📜', 'Nació José Hernández, autor del Martín Fierro. Por eso es el Día de la Tradición.'],
    '11-11': [1926, '🛣️', 'Nació la Ruta 66, en Estados Unidos.'],
    '11-17': [1869, '🚢', 'Se inauguró el Canal de Suez.'],
    '11-20': [1845, '🇦🇷', 'Se libró el combate de la Vuelta de Obligado.'],
    '11-24': [1859, '🐢', 'Darwin publicó "El origen de las especies".'],
    '11-25': [1844, '🚗', 'Nació Karl Benz.'],
    '12-01': [1913, '🚇', 'Se inauguró la línea A del subte de Buenos Aires, la primera de América Latina.'],
    '12-03': [1992, '💬', 'Se mandó el primer mensaje de texto (SMS).'],
    '12-10': [1868, '🚦', 'Se instaló el primer semáforo, a gas, en Londres.'],
    '12-14': [1911, '🧊', 'Roald Amundsen llegó por primera vez al Polo Sur.'],
    '12-17': [1903, '✈️', 'Los hermanos Wright hicieron el primer vuelo con motor. Duró 12 segundos.'],
    '12-18': [2022, '⚽', 'Argentina ganó el Mundial de Qatar.'],
    '12-23': [1947, '📻', 'Se presentó el transistor, la base de toda la electrónica.'],
    '12-28': [1895, '🎬', 'Los hermanos Lumière hicieron la primera función de cine pagada, en París.']
  };
  // días con un segundo hecho (v3.9.289)
  const EFEM2 = {
    '06-15': [1918, '🎓', 'Estudiantes tomaron la Universidad de Córdoba: empezó la Reforma Universitaria.']
  };
  FE.EFEM = EFEM;
  const QUIETO = 15;   // días sin cambios para contar un caso como destrabado
  // qué cambios cuentan como "avanzar" una operación
  const AVANCE = {
    solicitud: /^estado$/,
    prenda: /^(enProceso|presentada|finalizada|entregada)$/,
    copas_registrales: /^estado$/,
    sociedades: /^Terminada$/,
    cba_tramites: /^(Terminado|Control|Entrega|Fecha ingreso registro|Retiro prenda|Retiro doc|Entrega de prenda agencia|Entrega doc a cliente)$/
  };
  const TIPO = { solicitud: ['solicitud', 'solicitudes'], prenda: ['prenda', 'prendas'], copas_registrales: ['copia', 'copias'], sociedades: ['sociedad', 'sociedades'], cba_tramites: ['trámite de Córdoba', 'trámites de Córdoba'] };
  const esAvance = x => { const re = AVANCE[x.entidad]; const v = String(x.valor_nuevo == null ? '' : x.valor_nuevo).trim(); return !!(re && re.test(String(x.campo || '')) && v && !/^(false|0|null|no)$/i.test(v) && !/reabiert/i.test(v)); };
  const isoDia = s => new Date(s + 'T00:00:00').toISOString();   // medianoche local → hora del servidor
  const diaDe = t => { const d = new Date(t); return isNaN(d) ? '' : ymd(d); };
  const ultimoHabil = d => { let x = sumar(d, -1); for (let i = 0; i < 12 && !habil(x); i++) x = sumar(x, -1); return x; };
  const lista = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1];
  const cuantos = (n, t) => nf(n) + ' ' + t[n === 1 ? 0 : 1];
  const primerNom = s => String(s || "").trim().split(/\s+/)[0];
  const traer = async q => { const r = typeof _sbAll === 'function' ? await _sbAll(q) : await q(); return (r && r.data) || []; };

  const it = (e, t, s) => ({ e, t, s });
  function efemeride() {
    [EFEM[hoy().slice(5)], EFEM2[hoy().slice(5)]].forEach(e => { if (e) SET.hoy.push(it(e[1], 'En ' + e[0], h(e[2]))); });
  }
  // datos del sistema para "Un día como hoy" (solo quien ve Comercial: usa las solicitudes ya cargadas)
  function delSistema() {
    if (typeof RECORDS === 'undefined' || !RECORDS.length || !veArea('comercial')) return;
    const d = hoy(), Y = d.slice(0, 4), a = (Number(Y) - 1) + d.slice(4);
    const fSol = r => nF(r.fechaReg) || nF(r.fecha);
    // hace un año
    const sol = RECORDS.filter(r => fSol(r) === a).length;
    const pren = RECORDS.filter(r => typeof etFechaPaso === 'function' && nF(etFechaPaso(r, 'prenda_entregada')) === a).length;
    if (sol || pren) {
      const p = [];
      if (sol) p.push((sol === 1 ? 'se cargó ' : 'se cargaron ') + cuantos(sol, TIPO.solicitud));
      if (pren) p.push((pren === 1 ? 'se entregó ' : 'se entregaron ') + cuantos(pren, TIPO.prenda));
      SET.hoy.push(it('🕰️', 'Hace un año', 'El ' + dm(a) + '/' + a.slice(0, 4) + ' ' + lista(p) + '.'));
    }
    // el día de la semana que más se carga en el año
    const W = [0, 0, 0, 0, 0, 0, 0]; let tot = 0;
    RECORDS.forEach(r => { const f = fSol(r); if (f.slice(0, 4) !== Y || f > d) return; W[diaD(f).getDay()]++; tot++; });
    if (tot >= 20) {
      const w = W.indexOf(Math.max(...W)), pc = Math.round(W[w] * 100 / tot);
      const plural = { lunes: 'lunes', martes: 'martes', 'miércoles': 'miércoles', jueves: 'jueves', viernes: 'viernes', 'sábado': 'sábados', domingo: 'domingos' }[DIAS[w]];
      SET.hoy.push(it('🗓️', 'El día que más se carga', 'Los ' + plural + ': el ' + pc + '% de las solicitudes de ' + Y + '.'));
    }
    // v3.9.289: récord del año (día con más solicitudes cargadas, sin contar hoy que está en curso)
    const P = {}; RECORDS.forEach(r => { const f = fSol(r); if (f.slice(0, 4) === Y && f < d) P[f] = (P[f] || 0) + 1; });
    const dr = Object.keys(P).sort().reduce((m, f) => (m === null || P[f] > P[m] ? f : m), null);
    if (dr && tot >= 20 && P[dr] >= 3) SET.hoy.push(it('🏆', 'Récord de ' + Y, 'El ' + DIAS[diaD(dr).getDay()] + ' ' + Number(dr.slice(8)) + ' de ' + MESES[Number(dr.slice(5, 7)) - 1] + ' se cargaron ' + cuantos(P[dr], TIPO.solicitud) + ', el día con más del año.'));
    // marca y banco más cargados del mes (si el mes recién empieza y hay pocas, se usa el mes anterior)
    const mesDe = m => RECORDS.filter(r => fSol(r).slice(0, 7) === m && fSol(r) <= d);
    let m = d.slice(0, 7), R = mesDe(m);
    if (R.length < 10) { const x = diaD(m + '-01'); x.setDate(0); m = ymd(x).slice(0, 7); R = mesDe(m); }
    const nomM = MESES[Number(m.slice(5)) - 1], esteMes = m === d.slice(0, 7);
    const topDe = vals => { const C = {}, N = {}; vals.forEach(v => { const k = String(v || '').trim().toUpperCase(); if (!k || k === '-') return; C[k] = (C[k] || 0) + 1; N[k] = N[k] || String(v).trim(); }); const k = Object.keys(C).sort((a, b) => C[b] - C[a] || a.localeCompare(b))[0]; return k ? [N[k], C[k], Object.keys(C).length] : null; };
    const lindo = v => v === v.toUpperCase() && v.length > 3 ? v.toLowerCase().replace(/(^|[\s-])(\S)/g, (a, b, c) => b + c.toUpperCase()) : v;
    const mk = topDe(R.map(r => r.marca));
    if (mk && mk[1] >= 3 && mk[2] >= 2) SET.hoy.push(it('🚗', 'La marca ' + (esteMes ? 'del mes' : 'de ' + nomM), h(lindo(mk[0])) + ' es la más cargada' + (esteMes ? ' en ' + nomM : '') + ': ' + cuantos(mk[1], TIPO.solicitud) + '.'));
    const bancosDe = r => { try { if (typeof getBancos === 'function') return [...new Set(getBancos(r).map(b => String(b.banco || '').trim()).filter(Boolean))]; } catch (e) {} return r.banco ? [r.banco] : []; };
    const bk = topDe([].concat(...R.map(bancosDe)));
    if (bk && bk[1] >= 3 && bk[2] >= 2) SET.hoy.push(it('🏦', 'El banco ' + (esteMes ? 'del mes' : 'de ' + nomM), h(lindo(bk[0])) + ' es el más pedido' + (esteMes ? ' en ' + nomM : '') + ': ' + cuantos(bk[1], ['vez', 'veces']) + '.'));
  }
  // datos del día: uno por categoría, cambian cada día (lista fija, revisada a mano)
  const DATOS = [
    ['🌎', 'En el mundo', [
      'El Everest mide 8.849 metros: es la medición que hicieron juntos China y Nepal en 2020.',
      'El océano Pacífico es más grande que toda la tierra firme del planeta junta.',
      'Rusia tiene 11 husos horarios: cuando en un extremo es de noche, en el otro ya amaneció.',
      'La Antártida es el desierto más grande del mundo: casi no llueve ni nieva.',
      'El lago Baikal, en Rusia, es el más profundo del mundo: pasa los 1.600 metros.',
      'El Vaticano es el país más chico del mundo: mide menos de medio kilómetro cuadrado.',
      'En Venus un día dura más que un año: tarda más en girar sobre sí mismo que en dar la vuelta al Sol.',
      'La luz del Sol tarda unos 8 minutos en llegar a la Tierra.',
      'Para la botánica, la banana es una baya y la frutilla no.',
      'Los pulpos tienen tres corazones.',
      'La fosa de las Marianas, en el Pacífico, tiene casi 11.000 metros de profundidad.',
      'Australia es más ancha que la Luna: unos 4.000 km de punta a punta, contra 3.474 km.',
      'Los tiburones existen desde antes que los árboles.',
      'La guerra más corta de la historia fue entre Gran Bretaña y Zanzíbar en 1896: duró menos de una hora.',
      'Cleopatra vivió más cerca de la llegada a la Luna que de la construcción de la Gran Pirámide.',
      'El 15 de noviembre de 2022 la población mundial llegó a 8.000 millones, según la ONU.'
    ]],
    ['🇦🇷', 'En Argentina', [
      'El Aconcagua es la montaña más alta fuera de Asia: casi 7.000 metros.',
      'Argentina es el octavo país más grande del mundo.',
      'Las Cataratas del Iguazú tienen unos 275 saltos.',
      'La Avenida 9 de Julio, en Buenos Aires, es una de las más anchas del mundo.',
      'En 1892, en Necochea, se resolvió el primer crimen del mundo con una huella digital, con el sistema de Juan Vucetich.',
      'La birome la patentó en Argentina Ladislao Biro, en 1943.',
      'El primer colectivo salió en Buenos Aires el 24 de septiembre de 1928: eran taxis que llevaban a varios pasajeros.',
      'El subte de Buenos Aires, inaugurado en 1913, fue el primero de Latinoamérica.',
      'Argentina ganó tres Mundiales: 1978, 1986 y 2022.',
      'Cinco argentinos ganaron el Nobel: Saavedra Lamas, Houssay, Leloir, Pérez Esquivel y Milstein.',
      'La Ruta 40 recorre más de 5.000 km y cruza 11 provincias.',
      'Belgrano izó la bandera por primera vez el 27 de febrero de 1812, en Rosario.',
      'El primer largometraje animado del mundo es argentino: "El Apóstol", de Quirino Cristiani, de 1917.',
      'En Neuquén se encontró el Argentinosaurus, uno de los dinosaurios más grandes que se conocen.',
      'Argentina es el principal productor y exportador de yerba mate del mundo.',
      'René Favaloro desarrolló la técnica del bypass coronario en 1967.'
    ]],
    ['🏔️', 'En Córdoba', [
      'La Universidad Nacional de Córdoba se fundó en 1613: es la más antigua del país.',
      'La Manzana Jesuítica y las Estancias Jesuíticas son Patrimonio de la Humanidad desde el año 2000.',
      'A Córdoba le dicen "La Docta" por su universidad.',
      'El cuarteto nació el 4 de junio de 1943 con el Cuarteto Leo, y en 2025 la Unesco lo declaró Patrimonio de la Humanidad.',
      'Mar Chiquita, o Ansenuza, es el lago salado más grande de Sudamérica, y desde 2022 es Parque Nacional.',
      'El Champaquí es el cerro más alto de Córdoba: pasa los 2.700 metros.',
      'La Fábrica Militar de Aviones abrió en Córdoba en 1927. Ahí se hizo el Pulqui I, el primer avión a reacción fabricado en Argentina.',
      'IKA fabricó en Córdoba el Torino, desde 1966.',
      'El Observatorio Astronómico de Córdoba se fundó en 1871, impulsado por Sarmiento.',
      'El Che Guevara pasó parte de su infancia en Alta Gracia.',
      'El cerro Uritorco, en Capilla del Monte, es famoso por las historias de ovnis.',
      'La Reforma Universitaria de 1918 empezó en Córdoba y se extendió por Latinoamérica.',
      'El Estadio Mario Kempes fue sede del Mundial 78.',
      'Desde 1984 el Rally Argentina del Mundial se corrió en las sierras de Córdoba.',
      'Villa General Belgrano hace cada octubre la Fiesta Nacional de la Cerveza.'
    ]],
    ['🚗', 'Autos', [
      'El primer auto patentado fue el de Karl Benz, el 29 de enero de 1886.',
      'En 1888 Bertha Benz hizo el primer viaje largo en auto: unos 100 km, sin avisarle a su marido.',
      'El Toyota Corolla es el auto más vendido de la historia: pasó los 50 millones en 2021.',
      'Del Volkswagen Escarabajo se fabricaron más de 21 millones.',
      'Del Ford T se fabricaron más de 15 millones entre 1908 y 1927.',
      'La primera multa por exceso de velocidad fue en Inglaterra en 1896: el auto iba a unos 13 km/h, donde se permitían 3.',
      'El cinturón de seguridad de tres puntos lo inventó Nils Bohlin en Volvo, en 1959, y Volvo dejó la patente libre.',
      'El limpiaparabrisas lo inventó Mary Anderson, en 1903.',
      'El primer semáforo eléctrico se instaló en Cleveland, Estados Unidos, en 1914.',
      'En Argentina se manejó por la izquierda hasta el 10 de junio de 1945: por eso ese día es el Día de la Seguridad Vial.',
      'Fangio ganó cinco campeonatos de Fórmula 1: 1951, 1954, 1955, 1956 y 1957.',
      'En 1969 tres Torino corrieron las 84 horas de Nürburgring: uno dio más vueltas que nadie y terminó cuarto por una sanción.',
      'Las patentes del Mercosur empezaron a usarse en Argentina en 2016.',
      'Lamborghini empezó fabricando tractores.',
      'Peugeot hacía molinillos de pimienta antes que autos, y todavía los fabrica.',
      'El caballito de Ferrari venía del avión de Francesco Baracca, un piloto italiano de la Primera Guerra Mundial.',
      'La primera carrera de Fórmula 1 se corrió en Silverstone, Inglaterra, el 13 de mayo de 1950.'
    ]],
    ['😄', 'Para reírse', [
      'Los wombats hacen caca en forma de cubitos.',
      'Las nutrias marinas duermen de la mano para que la corriente no las separe.',
      'En inglés, a un grupo de flamencos se le dice "flamboyance".',
      'El animal nacional de Escocia es el unicornio.',
      'Un gato llamado Stubbs fue alcalde honorario de un pueblo de Alaska durante unos 20 años.',
      'En Suiza está prohibido tener un solo cobayo: la ley dice que necesitan compañía.',
      'Hacia 1830 el ketchup se vendía como remedio, en pastillas.',
      'Los cuervos reconocen caras humanas y se acuerdan de quién los molestó.',
      'El plástico de burbujas se inventó para ser papel de pared.',
      'La masa Play-Doh nació como limpiador de papel tapiz.',
      'Las ratas se ríen cuando les hacen cosquillas, con un sonido que no escuchamos.',
      'Los koalas duermen hasta 20 horas por día.',
      'Los delfines duermen con medio cerebro por vez.',
      'El nombre Bluetooth viene de un rey vikingo, Harald "Diente Azul".',
      'Algunos pingüinos le regalan piedritas a su pareja para armar el nido.',
      'Napoleón no era petiso: medía cerca de 1,69 m, normal para su época.'
    ]]
  ];
  FE.DATOS = DATOS;
  function datosDelDia() {
    const d = hoy(), n = difDias(d.slice(0, 4) + '-01-01', d);
    DATOS.forEach(([e, t, L], i) => SET.hoy.push(it(e, h(t), h(L[(n + i * 5) % L.length]))));
  }
  // fecha en que se dio de alta el caso, si el sistema la tiene a mano (para casos sin cambios anteriores)
  function alta(ent, id) {
    try {
      if ((ent === 'solicitud' || ent === 'prenda') && typeof RECORDS !== 'undefined') { const r = RECORDS.find(x => String(x.id) === String(id)); return r ? (nF(r.fechaReg) || nF(r.fecha)) : ''; }
      if (ent === 'copas_registrales' && typeof COPAS_CACHE !== 'undefined') { const r = (COPAS_CACHE || []).find(x => String(x.id) === String(id)); return r ? nF(r.fechaPedido) : ''; }
      if (ent === 'sociedades' && typeof SOC_TODAS !== 'undefined') { const r = (SOC_TODAS || []).find(x => String(x.id) === String(id)); return r ? nF(r.fecha) : ''; }
      if (ent === 'cba_tramites' && typeof CBA !== 'undefined' && CBA && CBA.rows) { const r = CBA.rows.find(x => String(x.id) === String(id)); return r ? nF(r.ingreso_oficina) : ''; }
    } catch (e) {}
    return '';
  }
  // quién cargó cada operación. Las copias y sociedades no guardan quién las cargó, así que no cuentan
  const DUENO = { solicitud: 1, prenda: 1, cba_tramites: 1 };
  const norm = q => String(q || '').trim().toLowerCase();
  async function duenos(L) {
    const out = {};
    const cba = L.filter(x => x.entidad === 'cba_tramites').map(x => String(x.entidad_id));
    let filas = [];
    if (cba.length) {
      if (typeof CBA !== 'undefined' && CBA && Array.isArray(CBA.rows) && cba.every(id => CBA.rows.some(r => String(r.id) === id))) filas = CBA.rows;
      else { try { filas = await traer(() => SB.from('cba_tramites').select('id,creado_por').in('id', [...new Set(cba)]).order('id')); } catch (e) { filas = []; } }
    }
    L.forEach(x => {
      const k = x.entidad + '|' + x.entidad_id; let q = '';
      if ((x.entidad === 'solicitud' || x.entidad === 'prenda') && typeof RECORDS !== 'undefined') { const r = RECORDS.find(y => String(y.id) === String(x.entidad_id)); q = r ? r.usuario : ''; }
      else if (x.entidad === 'cba_tramites') { const r = filas.find(y => String(y.id) === String(x.entidad_id)); q = r ? r.creado_por : ''; }
      if (q && q !== '—') out[k] = q;
    });
    return out;
  }
  async function elDia() {
    const u = yo(); if (!u || u.rol === 'invitado') return;
    const d = hoy(), Y = d.slice(0, 4), prev = ultimoHabil(d);
    const ini = [sumar(prev, -45), Y + '-01-01'].sort()[0];
    const cuando = prev === sumar(d, -1) ? 'Ayer' : 'El ' + DIAS[diaD(prev).getDay()];
    const quienes = [...new Set([u.nom, u.usr].filter(Boolean))];
    const mios = await traer(() => SB.from('historial_cambios').select('entidad,entidad_id,campo,valor_nuevo,created_at').in('usuario', quienes).gte('created_at', isoDia(ini)).lt('created_at', isoDia(d)).order('created_at'));
    const activos = new Set(), porDia = {}, ops = new Map();
    mios.forEach(x => {
      const f = diaDe(x.created_at); if (!f) return; activos.add(f);
      if (!esAvance(x)) return;
      const k = x.entidad + '|' + x.entidad_id;
      (porDia[f] = porDia[f] || new Set()).add(k);
      if (f === prev && !ops.has(k)) ops.set(k, x);
    });
    // racha de días hábiles seguidos con algún cambio
    let n = 0, desde = prev;
    for (let x = prev, i = 0; i < 400 && x >= ini; i++, x = sumar(x, -1)) { if (!habil(x)) continue; if (!activos.has(x)) break; n++; desde = x; }
    if (n >= 3) SET.tuyo.push(it('🔥', nf(n) + ' días hábiles seguidos', 'Moviste algo todos los días hábiles desde el ' + DIAS[diaD(desde).getDay()] + ' ' + dm(desde) + '.'));
    // casos que movió y llevaban más de 15 días sin cambios
    if (ops.size) {
      try {
        const ids = [...new Set([...ops.values()].map(x => String(x.entidad_id)))];
        const ents = [...new Set([...ops.values()].map(x => x.entidad))];
        const antes = await traer(() => SB.from('historial_cambios').select('entidad,entidad_id,created_at').in('entidad', ents).in('entidad_id', ids).gte('created_at', isoDia(sumar(prev, -400))).lt('created_at', isoDia(prev)).order('created_at'));
        const ult = {}; antes.forEach(x => { ult[x.entidad + '|' + x.entidad_id] = diaDe(x.created_at); });
        const dest = [];
        ops.forEach((x, k) => { const f = ult[k] || alta(x.entidad, x.entidad_id); if (f && f < prev && difDias(f, prev) > QUIETO) dest.push({ e: x.entidad, dias: difDias(f, prev) }); });
        if (dest.length) {
          const s = dest.length === 1 ? (TIPO[dest[0].e][0].charAt(0).toUpperCase() + TIPO[dest[0].e][0].slice(1)) + ' que llevaba ' + nf(dest[0].dias) + ' días sin cambios.' : 'Llevaban más de ' + QUIETO + ' días sin cambios.';
          SET.tuyo.push(it('🔓', 'Destrabaste ' + cuantos(dest.length, ['caso', 'casos']), s));
        }
      } catch (e) { console.warn('fechas · destrabados:', e); }
    }
    // mejor día del mes
    const mes = prev.slice(0, 7), delMes = Object.keys(porDia).filter(f => f.slice(0, 7) === mes).sort();
    if (delMes.length >= 2) {
      const m = delMes.reduce((a, f) => porDia[f].size > porDia[a].size ? f : a, delMes[0]);
      if (porDia[m].size >= 2) SET.tuyo.push(it('⭐', 'Tu mejor día de ' + MESES[Number(mes.slice(5)) - 1], 'El ' + DIAS[diaD(m).getDay()] + ' ' + Number(m.slice(8)) + ' moviste ' + cuantos(porDia[m].size, ['operación', 'operaciones']) + '.'));
    }
    // días con movimiento en el año
    const enAnio = [...activos].filter(f => f.slice(0, 4) === Y).length;
    if (enAnio >= 5) SET.tuyo.push(it('📆', 'En ' + Y, 'Moviste algo en ' + nf(enAnio) + ' días.'));
    // lo que avanzó el último día hábil, contado para quien cargó la operación (no para quien la cambió)
    try {
      const todos = await traer(() => SB.from('historial_cambios').select('entidad,entidad_id,campo,valor_nuevo,created_at').in('entidad', Object.keys(DUENO)).gte('created_at', isoDia(prev)).lt('created_at', isoDia(sumar(prev, 1))).order('created_at'));
      const esAvz = x => x.entidad === 'solicitud' && String(x.valor_nuevo == null ? '' : x.valor_nuevo).toUpperCase().trim() === 'AVANZA';   // v3.9.319: avanzar = pasar a AVANZA (prendas en curso)
      const av = new Map(); todos.forEach(x => { if (esAvance(x) && (x.entidad !== 'solicitud' || esAvz(x))) av.set(x.entidad + '|' + x.entidad_id, x); });
      const dueno = await duenos([...av.values()]);
      const yoSoy = new Set(quienes.map(norm));
      const R = {}, mias = {}; let nMias = 0;
      av.forEach((x, k) => {
        const q = dueno[k]; if (!q) return;
        if (esAvz(x)) { (R[q] = R[q] || 0); R[q]++; }   // v3.9.319: el equipo cuenta solo solicitudes que pasaron a AVANZA
        if (yoSoy.has(norm(q))) { mias[x.entidad] = (mias[x.entidad] || 0) + 1; nMias++; }
      });
      if (nMias) {
        const det = Object.keys(TIPO).filter(e => mias[e]).map(e => cuantos(mias[e], TIPO[e]));
        SET.tuyo.unshift(it('✅', cuando + (nMias === 1 ? ' avanzó 1 de tus operaciones' : ' avanzaron ' + nf(nMias) + ' de tus operaciones'), lista(det) + ' que cargaste vos.'));
      }
      // el equipo: solo admins. Operaciones que avanzaron por quien las cargó, y quién cargó más solicitudes nuevas
      if (esAdmin()) {
        const ranking = Object.entries(R).sort((a, b) => b[1] - a[1]).slice(0, 3);
        const C = {};
        if (typeof RECORDS !== 'undefined') RECORDS.forEach(r => { if (r.usuario && r.usuario !== '—' && nF(r.fechaReg) === prev) C[r.usuario] = (C[r.usuario] || 0) + 1; });
        const ca = Object.entries(C).sort((a, b) => b[1] - a[1]).slice(0, 3);
        if (ranking.length || ca.length) {
          const med = ['🥇', '🥈', '🥉'];
          const ol = L => L.length ? '<ol>' + L.map((x, i) => `<li>${med[i]} ${h(primerNom(x[0]))}<b>${nf(x[1])}</b></li>`).join('') + '</ol>' : '<p>Nadie</p>';
          EQ = `<div class="fe-eq"><div class="h">🏆 ${cuando} en el equipo</div><div class="cols"><div><div class="q">Avanzaron</div>${ol(ranking)}</div><div><div class="q">Cargaron</div>${ol(ca)}</div></div><div class="nota">Avanzaron: solicitudes que pasaron a AVANZA (prendas en curso), contadas para quien las cargó. Cargaron: solicitudes cargadas en Comercializadora.</div></div>`;
        }
      }
    } catch (e) { console.warn('fechas · avanzaron:', e); }
  }

  // ── arranque (lo llama sistema.js después de entrar) ──
  FE.iniciar = async function () {
    if (!yo() || typeof SB === 'undefined') return;
    if (FE._pruebaPedida && esAdmin()) { FE.prueba = FE._pruebaPedida; try { toast('🧪 Fechas especiales en modo prueba: ' + FE.prueba.split('-').reverse().join('/'), 'warn'); } catch (e) {} }
    css(); FR.length = 0; SET.hoy = []; SET.tuyo = []; EQ = null;
    try { feriados(); } catch (e) { console.warn('fechas · feriados:', e); }
    try { anioNuevo(); } catch (e) { console.warn('fechas · año nuevo:', e); }
    pintar();
    try { await cuentas(); } catch (e) { console.warn('fechas · cuentas:', e); }
    pintar();
    try { await aniversarios(); } catch (e) { console.warn('fechas · aniversarios:', e); }
    pintar();
    try { hitos(); } catch (e) { console.warn('fechas · hitos:', e); }
    try { efemeride(); delSistema(); datosDelDia(); } catch (e) { console.warn('fechas · el día:', e); }
    pintar();
    try { await elDia(); } catch (e) { console.warn('fechas · el día:', e); }
    pintar();
    // los hitos se revisan cada 15 minutos (alguien puede llegar al número mientras el sistema está abierto)
    if (!FE._int) FE._int = setInterval(() => { try { hitos(); } catch (e) {} }, 15 * 60000);
  };
  // para probar desde la consola (solo admin): FE.probar('2027-01-01')
  FE.probar = function (f) { if (!esAdmin() || !/^\d{4}-\d{2}-\d{2}$/.test(f || '')) return; FE._pruebaPedida = f; FE.iniciar(); };
})();

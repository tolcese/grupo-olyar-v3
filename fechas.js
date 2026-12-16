// ══ v3.9.259: 🎆 FECHAS ESPECIALES (se carga aparte, después de entrar) ══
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
  FE.version = '3.9.259';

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
#fe-franjas{display:flex;flex-direction:column;gap:10px;margin:-22px 0 22px}
#fe-franjas:empty{display:none}
.fe-fr{display:flex;align-items:center;gap:12px;border-radius:14px;padding:11px 14px;font-size:13.5px;line-height:1.35;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.28);color:#fff}
.fe-fr .e{font-size:24px;flex:none}
.fe-fr .t{flex:1;min-width:0}
.fe-fr b{display:block;font-size:14.5px}
.fe-fr button{flex:none;border:0;border-radius:10px;padding:7px 12px;font-weight:800;font-size:13px;cursor:pointer;background:#fff;color:#1e3a8a}
.fe-fr .x{background:transparent;color:inherit;opacity:.7;padding:4px 6px;font-size:15px}
.fe-fr.am{background:#fef3c7;border-color:#fde68a;color:#78350f}
.fe-fr.ro{background:#fee2e2;border-color:#fecaca;color:#7f1d1d}
.fe-fr.vd{background:#dcfce7;border-color:#bbf7d0;color:#14532d}
.fe-fr.am button,.fe-fr.ro button,.fe-fr.vd button{background:#0f172a;color:#fff}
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
    try { const r = await SB.from('c2_empleados').select('id,nombre,usr,fecha_ingreso,fecha_egreso,activo'); if (!r.error) EMP = (r.data || []).filter(e => e.activo !== false && !e.fecha_egreso); } catch (e) {}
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

  // ── franjas del Panel principal ──
  const FR = [];
  function franja(o) { FR.push(o); }
  function pintar() {
    const pp = document.getElementById('v-panel-principal'); if (!pp) return;
    let box = document.getElementById('fe-franjas');
    if (!box) {
      box = document.createElement('div'); box.id = 'fe-franjas';
      const ref = document.getElementById('pp-borrados') || document.getElementById('pp-grid');
      if (!ref) return; ref.parentNode.insertBefore(box, ref);
    }
    const dia = hoy();
    const L = FR.filter(f => !visto('olyar_fe_x_' + f.k + '_' + dia)).sort((a, b) => (a.orden || 9) - (b.orden || 9));
    box.innerHTML = L.map((f, i) => `<div class="fe-fr ${f.tono || ''}" data-i="${i}"><span class="e">${f.e}</span><div class="t"><b>${f.t}</b>${f.s || ''}</div>${f.bt ? `<button type="button" data-a="bt">${h(f.bt)}</button>` : ''}<button type="button" class="x" data-a="x" title="Ocultar por hoy" aria-label="Ocultar por hoy">✕</button></div>`).join('');
    box.querySelectorAll('.fe-fr').forEach(el => {
      const f = L[Number(el.dataset.i)];
      el.querySelector('[data-a="x"]').onclick = () => { try { localStorage.setItem('olyar_fe_x_' + f.k + '_' + dia, '1'); } catch (e) {} el.remove(); };
      const b = el.querySelector('[data-a="bt"]'); if (b && f.fn) b.onclick = f.fn;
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

  // ── arranque (lo llama sistema.js después de entrar) ──
  FE.iniciar = async function () {
    if (!yo() || typeof SB === 'undefined') return;
    if (FE._pruebaPedida && esAdmin()) { FE.prueba = FE._pruebaPedida; try { toast('🧪 Fechas especiales en modo prueba: ' + FE.prueba.split('-').reverse().join('/'), 'warn'); } catch (e) {} }
    css(); FR.length = 0;
    try { feriados(); } catch (e) { console.warn('fechas · feriados:', e); }
    try { anioNuevo(); } catch (e) { console.warn('fechas · año nuevo:', e); }
    pintar();
    try { await cuentas(); } catch (e) { console.warn('fechas · cuentas:', e); }
    pintar();
    try { await aniversarios(); } catch (e) { console.warn('fechas · aniversarios:', e); }
    pintar();
    try { hitos(); } catch (e) { console.warn('fechas · hitos:', e); }
    // los hitos se revisan cada 15 minutos (alguien puede llegar al número mientras el sistema está abierto)
    if (!FE._int) FE._int = setInterval(() => { try { hitos(); } catch (e) {} }, 15 * 60000);
  };
  // para probar desde la consola (solo admin): FE.probar('2027-01-01')
  FE.probar = function (f) { if (!esAdmin() || !/^\d{4}-\d{2}-\d{2}$/.test(f || '')) return; FE._pruebaPedida = f; FE.iniciar(); };
})();

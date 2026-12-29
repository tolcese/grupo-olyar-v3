// ══════════════════════════════════════════════════════════════
// v3.9.132: lista con pestañas (En curso / Para entregar / Trabados / Terminados), barra de pasos, días sin moverse, indicadores,
//          🧹 Poner al día (terminar viejos, EF sin caja, fechas mal), control de fechas, formulario con resumen, 📲 WhatsApp,
//          sugerencia de presupuesto al cargar, Excel. SQL: cba_mejoras.sql (terminado, terminado_por, ef_cerrado, telefono).
// CÓRDOBA — seguimiento de trámites de registro (v3.9.56 / v3.9.57)
// v3.9.112: Agencia con la lista de Concesionarias (sugerencias + filtro). La columna Resultado de la v3.9.111 se sacó (la plata se define después).
// v3.9.102: el trámite queda VINCULADO al presupuesto elegido (cba_tramites.presupuesto_id; SQL cba_presupuesto.sql).
// v3.9.101: el botón de presupuesto busca por DNI, dominio o nombre (si el presupuesto no tiene DNI).
// v3.9.100: botón "📄 Ver presupuesto del trámite" (arriba de Plata del trámite): abre el presupuesto con el mismo dominio y vuelve al trámite.
// v3.9.96: permisos Ver/Editar por sección (tramites / plata) desde Usuarios → Permisos.
// v3.9.62: plata de cada trámite (ingresos/egresos → Caja y bancos y Contabilidad 2 → Trámites). SQL cba_caja.sql.
// v3.9.59: vista general paginada de a 20 (como Comercializadora).
// v3.9.58: sin la línea vertical entre Dominio y Agencia.
// v3.9.57: Nuevo ingreso y edición en pantalla propia (no ventana); sin botón actualizar: se refresca al instante
//          (aviso Broadcast 'cba' en el canal olyar-sync, ver _olyarFetch en index).
// Tablas: cba_tramites, cba_listas (SQL cba_tramites.sql)
// Ven, cargan y editan: admin, claudionieva y yohanavarro (_puedeCordoba en index). Borra solo admin.
// Usa globales de index.html: SB, ME, toast, showV, registrarHistorial, _sbAll, _puedeCordoba
// ══════════════════════════════════════════════════════════════
(function () {
  'use strict';

  const CBA = window.CBA = {
    rows: [], listas: [], ok: false, err: null, cargando: false, cargado: false,
    modo: 'lista', formId: null, pag: 1, tab: 'curso', selViejos: {},   // v3.9.58: página actual de la vista general (20 por página)   // v3.9.57: 'lista' = vista general, 'form' = pantalla de ingreso / edición
    f: { q: '', tramite: '', registro: '', desde: '', hasta: '', agencia: '' },
    orden: { k: 'ingreso_oficina', dir: 'desc' }
  };

  // ── utilidades ──
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fD = v => { if (!v) return ''; const p = String(v).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0].slice(2) : v; };
  const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const quien = () => ME?.nom || ME?.usr || '—';
  const num = v => { if (v === null || v === undefined || v === '') return null; const n = Number(v); return isFinite(n) ? n : null; };
  const $ = v => '$' + Math.round(v || 0).toLocaleString('es-AR');
  const numIn = v => {
    let s = String(v ?? '').replace(/[$\s]/g, '');
    if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = parseFloat(s);
    return isFinite(n) ? Math.round(n * 100) / 100 : null;
  };
  const puede = () => typeof _puedeCordoba === 'function' ? _puedeCordoba() : !!ME;
  // v3.9.96: Ver / Editar por sección (Usuarios → 🔐 Permisos): 'tramites' | 'plata'
  const puedeEd = sec => puede() && (typeof _puedeCordobaEditar !== 'function' || _puedeCordobaEditar(sec));
  const puedeBorrar = () => ME?.rol === 'admin';
  // agencia normalizada para comparar ("AUTOCITY", "Auto City" → "AUTOCITY")
  const agNorm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  // si lo escrito coincide con una concesionaria, se guarda con el nombre de la lista
  const agCanon = s => { const t = String(s || '').trim().replace(/\s+/g, ' '); if (!t) return null; const k = agNorm(t); const c = (CBA.conc || []).find(x => agNorm(x) === k); return c || t; };


  // Columnas de la vista general (mismo orden que el Excel, sin Número de trámite)
  const COLS = [
    ['ingreso_oficina', 'Ingreso oficina', 'fecha'],
    ['dominio', 'Dominio', 'txt'],
    ['agencia', 'Agencia', 'txt'],
    ['comprador', 'Comprador', 'txt'],
    ['dni', 'DNI', 'txt'],
    ['vehiculo', 'Vehículo', 'txt'],
    ['ef', 'EF entregado', 'ef'],
    ['tramite', 'Trámite', 'txt'],
    ['registro', 'Registro', 'txt'],
    ['escribania', 'Escribanía', 'esc'],
    ['control', 'Control', 'fecha'],
    ['entrega', 'Entrega', 'fecha'],
    ['a_quien', 'A quién', 'txt'],
    ['ingreso_registro', 'Fecha ingreso registro', 'fecha'],
    ['retiro_prenda', 'Retiro prenda', 'fecha'],
    ['retiro_doc', 'Retiro doc', 'fecha'],
    ['entrega_prenda_agencia', 'Entrega de prenda agencia', 'fecha'],
    ['entrega_doc_cliente', 'Entrega doc a cliente', 'fecha'],
    ['obs', 'Obs', 'obs']
  ];
  const NOMBRE = Object.fromEntries(COLS.map(c => [c[0], c[1]])); NOMBRE.gastos_detalle = 'Gastos · detalle'; NOMBRE.gastos_importe = 'Gastos · importe';   // v3.9.285
  NOMBRE.ef_monto = 'EF entregado'; NOMBRE.telefono = 'WhatsApp'; NOMBRE.presupuesto_id = 'Presupuesto vinculado'; NOMBRE.ef_no = 'EF entregado (NO)'; NOMBRE.escribania_txt = 'Escribanía (texto)';
  // v3.9.124: ESTADO DEL TRÁMITE — las fechas de seguimiento de siempre, en orden, como pasos con tilde + fecha (igual que Copias Registrales).
  // No cambia la base: el tilde es "tiene fecha". Estado actual = último paso con fecha.
  const PASOS = [['escribania', 'Escribanía'], ['control', 'Control'], ['entrega', 'Entrega'], ['ingreso_registro', 'Ingreso registro'], ['retiro_prenda', 'Retiro prenda'],
    ['retiro_doc', 'Retiro doc'], ['entrega_prenda_agencia', 'Entrega de prenda agencia'], ['entrega_doc_cliente', 'Entrega doc a cliente']];
  const estadoDe = r => { let u = null; PASOS.forEach(([k, t]) => { if (r && r[k]) u = { estado: t, fecha: r[k] }; }); return u; };
  CBA.estadoDe = estadoDe;
  CBA.etTilde = function (k) {
    const c = document.getElementById('cba-t-' + k), d = document.getElementById('cba-' + k); if (!c || !d) return;
    if (c.checked && !d.value) d.value = hoy();   // al tildar sin fecha, pone la de hoy
    if (c.checked) {   // v3.9.132: pasos anteriores vacíos → ofrece marcarlos con la misma fecha
      const i = PASOS.findIndex(x => x[0] === k);
      const vac = PASOS.slice(0, i).filter(([kk]) => { const e = document.getElementById('cba-' + kk); return e && !e.value && !(kk === 'escribania' && String(v('cba-escribania_txt') || '').trim()); });
      if (vac.length && confirm('Quedan pasos anteriores sin fecha: ' + vac.map(x => x[1]).join(', ') + '.\n\n¿Los marco también con la fecha ' + fD(d.value) + '?\n(Cancelar = dejarlos vacíos)')) vac.forEach(([kk]) => { const e = document.getElementById('cba-' + kk); if (e) e.value = d.value; });
    }
    if (!c.checked) d.value = '';                  // destildar = sin fecha
    CBA.etRecompute();
  };
  CBA.etRecompute = function () {
    let u = null;
    PASOS.forEach(([k, t]) => { const d = document.getElementById('cba-' + k), c = document.getElementById('cba-t-' + k); if (!d) return; if (c) c.checked = !!d.value; if (d.value) u = { estado: t, fecha: d.value }; });
    const e = document.getElementById('cba-estado-txt'); if (e) e.innerHTML = u ? `<b>${esc(u.estado)}</b> · ${fD(u.fecha)}` : '<b>Ingresado</b> (sin pasos completos)';
    const fm = document.getElementById('cba-fmal');   // v3.9.132: aviso de fechas que no cierran, en vivo
    if (fm) { const x = { ingreso_oficina: v('cba-ingreso_oficina') }; PASOS.forEach(([k]) => { x[k] = v('cba-' + k) || null; }); const l = CBA.fechasMal ? CBA.fechasMal(x) : []; fm.innerHTML = l.length ? `<div class="cba-nota" style="background:#fef3c7;margin-top:8px">⚠️ ${l.map(esc).join('<br>⚠️ ')}</div>` : ''; }
  };
  const efTxt = r => r.ef_no ? 'NO' : (num(r.ef_monto) !== null ? $(num(r.ef_monto)) : '');
  const escTxt = r => [fD(r.escribania), r.escribania_txt || ''].filter(Boolean).join(' · ');

  // ── carga ──
  CBA.cargar = async function (silencioso) {
    CBA.cargando = true; if (!silencioso) CBA.render();
    try {
      const all = typeof _sbAll === 'function' ? _sbAll : (f => f());
      const [a, b] = await Promise.all([
        all(() => SB.from('cba_tramites').select('*').order('ingreso_oficina', { ascending: false }).order('id', { ascending: false })),
        SB.from('cba_listas').select('*').order('orden').order('valor')
      ]);
      const e = a.error || b.error; if (e) throw e;
      CBA.rows = a.data || []; CBA.listas = b.data || [];
      CBA.ok = true; CBA.err = null;
      // v3.9.111: nombres de Concesionarias (para el campo Agencia)
      try { const rc = await SB.from('concesionarias').select('nombre').order('nombre'); CBA.conc = (rc.data || []).map(x => String(x.nombre || '').trim()).filter(Boolean); } catch (e) { CBA.conc = CBA.conc || []; }
      await cargarCaja();
    } catch (e) {
      const m = String(e.message || e);
      CBA.ok = false; CBA.err = /does not exist|relation|schema cache|Could not find/i.test(m) ? 'faltaSQL' : m;
      console.warn('Córdoba:', m);
    }
    CBA.cargando = false; CBA.cargado = true;
    // con el formulario abierto no se redibuja (no se pierde lo que se está escribiendo)
    if (!(silencioso && CBA.modo === 'form')) CBA.render();
    else if (!CBA.movForm) pintarMovs();
  };
  // v3.9.57: aviso de otro usuario (Broadcast 'cba'): recarga al instante si la sección está abierta
  CBA.alAviso = function () {
    const v = document.getElementById('v-cordoba');
    if (!v || v.style.display === 'none' || !CBA.ok) { CBA.cargado = false; return; }
    clearTimeout(CBA._av); CBA._av = setTimeout(() => CBA.cargar(true), 300);
  };

  // ── estilos ──
  function css() {
    if (document.getElementById('cba-css')) return;
    const s = document.createElement('style'); s.id = 'cba-css';
    s.textContent = `
#v-cordoba .cba-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin:14px 0}
#v-cordoba .cba-kpi{background:#fff;border:1.5px solid var(--line);border-radius:12px;padding:12px 14px}
#v-cordoba .cba-kpi .l{font-size:11.5px;color:var(--muted);font-weight:600}
#v-cordoba .cba-kpi .v{font-size:20px;font-weight:900;margin-top:2px}
#v-cordoba .cba-card{background:#fff;border:1.5px solid var(--line);border-radius:14px;padding:14px 16px}
#v-cordoba .cba-fil{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px}
#v-cordoba .cba-fil input,#v-cordoba .cba-fil select{border:1.5px solid var(--line);border-radius:8px;padding:7px 10px;font-size:13px;background:#fff}
#v-cordoba .cba-k{font-size:12px;color:var(--muted);font-weight:600}
#v-cordoba .cba-wrap{overflow-x:auto;border:1px solid var(--line);border-radius:10px 10px 0 0}
#v-cordoba .cba-wrap.solo{border-radius:10px}
#v-cordoba .pagination{border:1px solid var(--line);border-top:none;border-radius:0 0 10px 10px}
#v-cordoba table.cba-t{border-collapse:separate;border-spacing:0;font-size:12.5px;width:max-content;min-width:100%}
#v-cordoba table.cba-t th{position:sticky;top:0;z-index:2;background:#f8fafc;text-align:left;font-size:10.5px;letter-spacing:.03em;text-transform:uppercase;color:var(--muted);padding:8px 9px;border-bottom:1.5px solid var(--line);white-space:nowrap;cursor:pointer;user-select:none}
#v-cordoba table.cba-t th.on{color:#1d6fce}
#v-cordoba table.cba-t td{padding:7px 9px;border-bottom:1px solid var(--line);white-space:nowrap;background:#fff}
#v-cordoba table.cba-t tr:hover td{background:#f5f9ff;cursor:pointer}
#v-cordoba table.cba-t td.obs{max-width:260px;overflow:hidden;text-overflow:ellipsis}
#v-cordoba table.cba-t td.dom{font-weight:800;letter-spacing:.03em}
#v-cordoba table.cba-t th:nth-child(2),#v-cordoba table.cba-t td:nth-child(2){position:sticky;left:0;z-index:1}
#v-cordoba table.cba-t th:nth-child(2){z-index:3}
#v-cordoba .cba-est{display:inline-block;padding:2px 9px;border-radius:20px;font-size:11.5px;font-weight:700;background:#fef3c7;color:#92400e}#v-cordoba .cba-est.fin{background:#dcfce7;color:#15803d}#v-cordoba .cba-est.cero{background:#f1f5f9;color:#475569}
#v-cordoba .cba-no{display:inline-block;padding:1px 7px;border-radius:6px;background:#f1f5f9;color:#475569;font-weight:700;font-size:11px}
#v-cordoba .cba-empty{text-align:center;color:var(--muted);padding:40px 10px}
#v-cordoba .cba-form{background:#fff;border:1.5px solid var(--line);border-radius:14px;padding:18px 20px;max-width:1000px;margin-top:14px}
#v-cordoba .cba-form .ft{display:flex;gap:10px;align-items:center;margin-top:18px;padding-top:14px;border-top:1px solid var(--line)}
#v-cordoba .cba-form .err{margin:12px 0 0}
#v-cordoba .cba-form h3{font-size:15px;font-weight:800;margin:0 0 2px}
#v-cordoba .cba-tot{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:12px 0}
#v-cordoba .cba-tot>div{border:1.5px solid var(--line);border-radius:10px;padding:8px 12px;display:flex;flex-direction:column}
#v-cordoba .cba-tot span{font-size:11.5px;color:var(--muted);font-weight:600}
#v-cordoba .cba-tot b{font-size:18px;font-weight:900}
#v-cordoba .pos{color:#15803d}#v-cordoba .neg{color:#b91c1c}
#v-cordoba .cba-mini{font-size:11.5px;color:var(--muted)}
#v-cordoba .cba-nota{background:#f5f5f4;border-radius:10px;padding:10px 12px;font-size:12.5px;margin:8px 0}
#v-cordoba table.cba-mt{width:100%;min-width:0;border-collapse:collapse;font-size:13px}
#v-cordoba table.cba-mt th:first-child,#v-cordoba table.cba-mt td:first-child{position:static;box-shadow:none}
#v-cordoba table.cba-mt th{text-align:left;font-size:10.5px;text-transform:uppercase;letter-spacing:.03em;color:var(--muted);padding:7px 8px;border-bottom:1.5px solid var(--line)}
#v-cordoba table.cba-mt td{padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top}
#v-cordoba table.cba-mt .n{text-align:right;white-space:nowrap}
#v-cordoba .cba-movf{border:1.5px solid #bfdbfe;background:#f8fbff;border-radius:12px;padding:12px 14px;margin-top:12px}
#v-cordoba .cba-movf-t{font-weight:800;font-size:13.5px;margin-bottom:8px}
#cba-modal{position:fixed;inset:0;background:rgba(15,15,15,.45);z-index:99999;display:flex;align-items:center;justify-content:center;padding:14px}
#cba-modal .b{background:#fff;border-radius:14px;width:100%;max-width:760px;max-height:94vh;display:flex;flex-direction:column;box-shadow:0 20px 50px rgba(0,0,0,.25)}
#cba-modal .h{display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid #e7e5e4;font-size:15.5px}
#cba-modal .x{border:none;background:none;font-size:16px;cursor:pointer;color:#78716c}
#cba-modal .c{padding:14px 18px;overflow:auto;font-size:13.5px}
#cba-modal .ft{display:flex;gap:10px;align-items:center;padding:12px 18px;border-top:1px solid #e7e5e4}
/*f*/.cba-f .sec{font-size:10.5px;font-weight:800;color:#78716c;text-transform:uppercase;letter-spacing:.07em;margin:14px 0 8px;padding-bottom:5px;border-bottom:1px solid #e7e5e4}
/*f*/.cba-f .sec:first-child{margin-top:0}
.cba-f .g{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px 12px}
.cba-f label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:#57534e}
.cba-f input,.cba-f select,.cba-f textarea{border:1.5px solid #e7e5e4;border-radius:8px;padding:7px 9px;font-size:13.5px;font-weight:400;color:#1c1917;background:#fff;font-family:inherit;min-width:0}
.cba-f input:disabled{background:#f5f5f4;color:#a8a29e}
.cba-f .chk{flex-direction:row;align-items:center;gap:6px;font-weight:600;white-space:nowrap}
.cba-f .row2{display:flex;gap:6px;align-items:center}
.cba-f .row2>*{flex:1}
.cba-f .row2>.chk{flex:none}
.cba-f .err{display:none;margin:0 18px 6px;padding:8px 10px;border-radius:8px;background:#fee2e2;color:#991b1b;font-size:12.5px;font-weight:600}
.cba-f .meta{font-size:11.5px;color:#78716c;margin-right:auto}
.cba-f .btn2{border:1.5px solid #e7e5e4;background:#fff;border-radius:9px;padding:8px 14px;font-size:13px;font-weight:600;cursor:pointer}
.cba-f .btn2.pri{background:#1d6fce;border-color:#1d6fce;color:#fff}
.cba-f .btn2.del{color:#b91c1c;border-color:#fca5a5}
.cba-f .btn2[disabled]{opacity:.45;cursor:not-allowed}
@media (max-width:700px){.cba-f .g{grid-template-columns:repeat(2,minmax(0,1fr))}}
/* v3.9.132 */
#v-cordoba .cba-kpi.click{cursor:pointer;transition:border-color .15s}#v-cordoba .cba-kpi.click:hover{border-color:#1d6fce}
#v-cordoba .cba-kpi .v.neg{color:#b91c1c}
#v-cordoba .cba-aviso{display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:#fffbeb;border:1.5px solid #fde68a;border-radius:12px;padding:10px 14px;margin:0 0 12px;font-size:13px}
#v-cordoba .cba-tabs{display:flex;gap:4px;flex-wrap:wrap;margin:-4px 0 12px;border-bottom:1.5px solid var(--line)}
#v-cordoba .cba-tabs button{border:none;background:none;padding:9px 12px;font-size:13px;font-weight:700;color:var(--muted);cursor:pointer;border-bottom:2.5px solid transparent;margin-bottom:-1.5px;font-family:inherit}
#v-cordoba .cba-tabs button.on{color:#1d6fce;border-bottom-color:#1d6fce}
#v-cordoba .cba-tabs button span{display:inline-block;min-width:20px;padding:1px 6px;border-radius:10px;background:#f1f5f9;color:#475569;font-size:11px;margin-left:3px}
#v-cordoba .cba-tabs button.on span{background:#dbeafe;color:#1d4ed8}
#v-cordoba table.cba-t td.cut{max-width:210px;overflow:hidden;text-overflow:ellipsis}
#v-cordoba table.cba-t td{vertical-align:middle}
#v-cordoba .cba-est.ent{background:#dbeafe;color:#1d4ed8}#v-cordoba .cba-est.canc{background:#fee2e2;color:#b91c1c}#v-cordoba .btn2.canc{color:#b91c1c;border-color:#fecaca}
#v-cordoba .cba-bar{display:inline-flex;gap:3px;margin-top:4px}
#v-cordoba .cba-bar i{width:9px;height:9px;border-radius:50%;background:#e2e8f0;display:inline-block}
#v-cordoba .cba-bar i.on{background:#22c55e}#v-cordoba .cba-bar i.skip{background:#cbd5e1}
#v-cordoba .cba-dias{font-size:12px;font-weight:700;color:#475569}#v-cordoba .cba-dias.trab{color:#b45309}#v-cordoba .cba-dias.viejo{color:#b91c1c}
#v-cordoba .cba-h3{font-size:15px;font-weight:800;margin:0 0 4px}
#v-cordoba .cba-malrow{display:flex;gap:12px;align-items:center;flex-wrap:wrap;padding:8px 0;border-bottom:1px solid var(--line);font-size:13px}#v-cordoba .cba-malrow a{margin-left:auto}
#v-cordoba .cba-lay{display:grid;grid-template-columns:minmax(0,1fr) 290px;gap:16px;align-items:start;max-width:1320px}
#v-cordoba .cba-lay.solo{grid-template-columns:minmax(0,1fr);max-width:1000px}
#v-cordoba .cba-lay .cba-form{max-width:none}
#v-cordoba .cba-aside{position:sticky;top:12px;margin-top:14px;background:#fff;border:1.5px solid var(--line);border-radius:14px;padding:14px;font-size:13px}
#v-cordoba .cba-asb{background:#0f172a;color:#fff;border-radius:11px;padding:12px 14px;margin:-2px -2px 12px}
#v-cordoba .cba-asb .cba-bar i{width:12px;height:12px;background:#334155}#v-cordoba .cba-asb .cba-bar i.on{background:#22c55e}
#v-cordoba .cba-asr{display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid #f1f5f9}
#v-cordoba .cba-asr span{color:var(--muted);font-weight:600;font-size:12px}#v-cordoba .cba-asr.tot b{font-size:16px}
#v-cordoba .cba-asw{background:#fef3c7;color:#92400e;border-radius:8px;padding:6px 9px;font-size:12px;font-weight:600;margin:4px 0 8px}
#v-cordoba .cba-acc{display:flex;flex-direction:column;gap:8px;margin-top:12px}
#v-cordoba .cba-acc .btn2{width:100%}
.cba-f .btn2.wa{border-color:#25d366;color:#128c7e}
.cba-f .cba-sh{display:flex;align-items:center;gap:10px;margin:18px 0 10px;padding-bottom:6px;border-bottom:1px solid #e7e5e4}
.cba-f .cba-sh:first-child{margin-top:0}
.cba-f .cba-sh .n{width:24px;height:24px;border-radius:50%;background:#0f172a;color:#fff;font-size:12px;font-weight:800;display:inline-flex;align-items:center;justify-content:center}
.cba-f .cba-sh .t{font-size:14.5px;font-weight:800;color:#1c1917}.cba-f .cba-sh .s{margin-left:auto;font-size:11.5px;color:#78716c}
.cba-f .cba-psug{border:1.5px solid #bfdbfe;background:#f8fbff;border-radius:12px;padding:10px 12px;margin-top:12px;font-size:13px}
.cba-f .cba-psr{flex-direction:row;align-items:flex-start;gap:8px;font-weight:400;color:#1c1917;padding:4px 0;cursor:pointer}
@media (max-width:980px){#v-cordoba .cba-lay{grid-template-columns:minmax(0,1fr)}#v-cordoba .cba-aside{position:static;margin-top:0}}
`;
    document.head.appendChild(s);
  }

  // ── vista general ──
  CBA.render = function () {
    const root = document.getElementById('v-cordoba'); if (!root) return;
    css();
    if (CBA.modo === 'form' && CBA.ok) { root.innerHTML = vistaForm(); return; }
    if (CBA.modo === 'aldia' && CBA.ok) { root.innerHTML = vistaAlDia(); return; }   // v3.9.132
    const head = `<div class="ph">
        <div style="display:flex;align-items:center;gap:12px">
          <button class="btn btn-s" onclick="showV('panel-principal')" style="padding:6px 12px">← Volver</button>
          <div><div class="ph-t">📍 Córdoba</div><div class="ph-s">Seguimiento de trámites de registro</div></div>
        </div>
        <div style="display:flex;gap:8px">
          ${CBA.ok && puedeEd('tramites') ? '<button class="btn btn-p" onclick="CBA.abrir()">➕ Nuevo ingreso</button>' : ''}
        </div>
      </div>`;
    let body;
    if (!CBA.cargado || CBA.cargando && !CBA.ok) body = '<div class="cba-card cba-empty">⏳ Cargando trámites…</div>';
    else if (CBA.err === 'faltaSQL') body = '<div class="cba-card cba-empty">⚠️ Todavía no están creadas las tablas de Córdoba.<br><small>Hay que correr <b>cba_tramites.sql</b> en el SQL Editor de Supabase y volver a entrar a Córdoba.</small></div>';
    else if (CBA.err) body = `<div class="cba-card cba-empty">Error al cargar: ${esc(CBA.err)}</div>`;
    else body = vistaGeneral();
    root.innerHTML = head + body;
  };

  // ══ v3.9.132: VISTA GENERAL nueva — pestañas por estado, barra de pasos, días sin moverse, indicadores útiles ══
  // Terminado = tiene "Entrega doc a cliente" o se marcó terminado (cba_tramites.terminado). SQL: cba_mejoras.sql.
  // Para entregar = ya se retiró la documentación (o se entregó la prenda a la agencia) pero falta entregar al cliente.
  // Trabado = no terminado y sin moverse hace más de DIAS_TRABADO días (cuenta desde el último paso con fecha o el ingreso).
  const DIAS_TRABADO = 15, DIAS_VIEJO = 60;
  const diasDesde = f => f ? Math.max(0, Math.round((new Date(hoy() + 'T12:00:00') - new Date(String(f).slice(0, 10) + 'T12:00:00')) / 86400000)) : null;
  const finDe = r => r.entrega_doc_cliente || r.terminado || null;
  const ultMov = r => { let u = r.ingreso_oficina || null; PASOS.forEach(([k]) => { if (r[k] && (!u || String(r[k]) > String(u))) u = r[k]; }); return u; };
  // v3.9.136: Cancelado / No avanzado (cba_tramites.cancelado + motivo). Sale de En curso, Trabados y Poner al día; tiene su pestaña.
  const canc = r => !!r.cancelado;
  const abierto = r => !finDe(r) && !canc(r);
  // v3.9.168: terminado = Pendiente de pago hasta que en Contabilidad → Trámites Córdoba se marca ✓ Cobrado (cba_tramites.pagado) → Finalizado
  const tabDe = r => canc(r) ? 'canc' : finDe(r) ? (r.pagado ? 'pag' : 'term') : (r.retiro_doc || r.entrega_prenda_agencia) ? 'entregar' : 'curso';
  const trabado = r => abierto(r) && (diasDesde(ultMov(r)) || 0) > DIAS_TRABADO;
  // v3.9.221: resumen para Reportes → 🗂️ Por área (trabados y terminados sin cobrar)
  CBA.resumen = () => ({ abiertos: CBA.rows.filter(abierto).length, trab: CBA.rows.filter(trabado).map(r => ({ txt: [r.comprador, r.dominio].filter(Boolean).join(' · ') || ('Trámite ' + (r.nro_tramite || r.id)), sub: r.agencia || '', dias: diasDesde(ultMov(r)) })), term: CBA.rows.filter(r => tabDe(r) === 'term').length,
    ab: CBA.rows.filter(abierto).map(r => ({ id: r.id, txt: [r.comprador, r.dominio].filter(Boolean).join(' · ') || ('Trámite ' + (r.nro_tramite || r.id)), sub: r.agencia || '', dias: diasDesde(ultMov(r)) })) });   // v3.9.228: abiertos con id (el Reporte por área usa su propio plazo y tildes)
  const nPasos = r => PASOS.filter(([k]) => r[k]).length;
  const efPend = r => !r.ef_no && !r.ef_cerrado && (num(r.ef_monto) || 0) > 0 && !(CBA.caja.ok && movsDe(r.id).some(m => !m.anulado && esEF(m)));
  // fechas que no cierran: un paso antes del ingreso (error) o pasos desordenados (aviso)
  function fechasMal(r) {
    const out = [], ing = r.ingreso_oficina ? String(r.ingreso_oficina).slice(0, 10) : null;
    PASOS.forEach(([k, t]) => { if (r[k] && ing && String(r[k]).slice(0, 10) < ing) out.push(`"${t}" (${fD(r[k])}) es anterior al ingreso (${fD(ing)})`); });
    let prev = null;
    PASOS.forEach(([k, t]) => { if (!r[k]) return; const f = String(r[k]).slice(0, 10); if (prev && f < prev.f) out.push(`"${t}" (${fD(f)}) quedó antes que "${prev.t}" (${fD(prev.f)})`); if (!prev || f >= prev.f) prev = { f, t }; });
    return out;
  }
  CBA.fechasMal = fechasMal;
  const estChip = r => {
    if (canc(r)) return `<span class="cba-est canc" title="${esc(r.cancelado_motivo || '')}">🚫 Cancelado / No avanzado</span>`;
    const f = finDe(r), u = estadoDe(r);
    if (f) return r.pagado ? `<span class="cba-est fin" title="Cobrado el ${fD(r.pagado)}">✅ Finalizado</span>` : `<span class="cba-est ent" title="${r.entrega_doc_cliente ? 'Entregado' : 'Terminado'} · falta marcarlo cobrado en Contabilidad">⏳ Pendiente de pago</span>`;
    if (!u) return '<span class="cba-est cero">Ingresado</span>';
    return `<span class="cba-est${tabDe(r) === 'entregar' ? ' ent' : ''}">${esc(u.estado)}</span>`;
  };
  const barra = r => `<span class="cba-bar" title="${PASOS.map(([k, t]) => (r[k] ? '✓ ' : '· ') + t + (r[k] ? ' ' + fD(r[k]) : '')).join('&#10;')}">${PASOS.map(([k]) => `<i class="${r[k] ? 'on' : finDe(r) ? 'skip' : ''}"></i>`).join('')}</span>`;
  const diasTxt = r => { if (canc(r)) return `<span class="cba-mini">cancelado ${fD(r.cancelado)}</span>`; if (finDe(r)) return `<span class="cba-mini">terminó ${fD(finDe(r))}</span>`; const d = diasDesde(ultMov(r)); return `<span class="cba-dias${d > DIAS_VIEJO ? ' viejo' : d > DIAS_TRABADO ? ' trab' : ''}">${d === 0 ? 'hoy' : 'hace ' + d + ' día' + (d === 1 ? '' : 's')}</span>`; };

  const TABS = [['curso', '🔄 En curso'], ['entregar', '📦 Para entregar'], ['trab', '⏰ Trabados'], ['term', '⏳ Pendiente de pago'], ['pag', '✅ Finalizados'], ['canc', '🚫 Cancelados'], ['todos', 'Todos']];
  const enTab = (r, t) => t === 'todos' ? true : t === 'trab' ? trabado(r) : tabDe(r) === t;

  function filtrados() {
    const f = CBA.f, q = f.q.trim().toLowerCase(), tab = CBA.tab || 'curso';
    let l = CBA.rows.filter(r => {
      if (!enTab(r, tab)) return false;
      if (f.tramite && r.tramite !== f.tramite) return false;
      if (f.registro && r.registro !== f.registro) return false;
      if (f.agencia && agNorm(r.agencia) !== f.agencia) return false;   // v3.9.111
      if (f.desde && String(r.ingreso_oficina) < f.desde) return false;
      if (f.hasta && String(r.ingreso_oficina) > f.hasta) return false;
      if (q && ![r.nro_tramite, r.dominio, r.agencia, r.comprador, r.dni, r.vehiculo, r.tramite, r.registro, r.a_quien, r.obs, r.escribania_txt, r.telefono].join(' ').toLowerCase().includes(q)) return false;
      return true;
    });
    const k = CBA.orden.k, sg = CBA.orden.dir === 'asc' ? 1 : -1;
    const val = r => k === 'ef' ? (r.ef_no ? -1 : num(r.ef_monto)) : k === 'estado' ? (canc(r) ? 100 : finDe(r) ? 99 : nPasos(r)) : k === 'dias' ? (finDe(r) ? -1 : diasDesde(ultMov(r))) : r[k];
    const vacio = v => v === null || v === undefined || v === '';
    l.sort((a, b) => {
      const va = val(a), vb = val(b);
      if (vacio(va) !== vacio(vb)) return vacio(va) ? 1 : -1;
      if (!vacio(va)) { const c = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb), 'es'); if (c) return c * sg; }
      return b.id - a.id;
    });
    return l;
  }

  CBA.ordenar = function (k) {
    const o = CBA.orden;
    if (o.k === k) o.dir = o.dir === 'asc' ? 'desc' : 'asc'; else { o.k = k; o.dir = k === 'dias' || k === 'ingreso_oficina' ? 'desc' : 'asc'; }
    CBA.pag = 1;
    CBA.render();
  };
  CBA.filtrar = function (k, v) { CBA.f[k] = v; CBA.pag = 1; CBA.render(); };
  CBA.irTab = function (t) { CBA.tab = t; CBA.pag = 1; if (t === 'trab' && CBA.orden.k !== 'dias') CBA.orden = { k: 'dias', dir: 'desc' }; CBA.render(); };
  const POR_PAG = 20;
  CBA.irPag = function (d) { CBA.pag += d; CBA.render(); try { document.getElementById('v-cordoba').scrollIntoView({ block: 'start' }); } catch (e) {} };

  function vistaGeneral() {
    const f = CBA.f, l = filtrados(), tab = CBA.tab || 'curso';
    const total = l.length, maxPag = Math.max(1, Math.ceil(total / POR_PAG));
    CBA.pag = Math.min(Math.max(CBA.pag || 1, 1), maxPag);
    const ini = (CBA.pag - 1) * POR_PAG, fin = Math.min(ini + POR_PAG, total);
    const pagina = l.slice(ini, fin);
    const mes = hoy().slice(0, 7);
    const R = CBA.rows;
    const nCurso = R.filter(abierto).length, nTrab = R.filter(trabado).length, efP = R.filter(efPend);
    const nTermMes = R.filter(r => String(finDe(r) || '').slice(0, 7) === mes).length;
    const viejos = R.filter(r => abierto(r) && (diasDesde(ultMov(r)) || 0) > DIAS_VIEJO).length;
    const nMal = R.filter(r => fechasMal(r).length).length;
    const ops = tipo => CBA.listas.filter(x => x.tipo === tipo && (x.activo || CBA.rows.some(r => r[tipo] === x.valor)))
      .map(x => `<option${f[tipo] === x.valor ? ' selected' : ''}>${esc(x.valor)}</option>`).join('');
    const th = CBA_th;
    const agMap = {}; CBA.rows.forEach(r => { const k = agNorm(r.agencia); if (k && !agMap[k]) agMap[k] = agCanon(r.agencia); });
    const agOps = Object.keys(agMap).sort((a, b) => agMap[a].localeCompare(agMap[b], 'es')).map(k => `<option value="${esc(k)}"${f.agencia === k ? ' selected' : ''}>${esc(agMap[k])}</option>`).join('');
    const filas = pagina.map(r => {
      const mal = fechasMal(r), ep = efPend(r);
      return `<tr onclick="CBA.abrir(${r.id})" title="Tocá para abrir">
        <td>${fD(r.ingreso_oficina)}</td>
        <td class="dom">${esc(r.dominio)}${r.presupuesto_id ? ' <span title="Vinculado a un presupuesto">📄</span>' : ''}${mal.length ? ` <span title="${esc(mal.join('\n'))}">⚠️</span>` : ''}${r.nro_tramite ? `<div style="font-family:ui-monospace,monospace;font-size:11px;font-weight:700;color:#1d4ed8;white-space:nowrap;margin-top:2px">${esc(r.nro_tramite)}</div>` : ''}</td>
        <td>${estChip(r)}<div>${barra(r)}</div></td>
        <td>${diasTxt(r)}</td>
        <td class="cut">${esc(r.comprador || '')}${r.dni ? `<div class="cba-mini">${esc(r.dni)}</div>` : ''}</td>
        <td class="cut">${esc(r.tramite || '')}<div class="cba-mini">${esc(r.registro || '')}</div></td>
        <td class="cut">${esc(r.agencia || '')}</td>
        <td style="text-align:right">${r.ef_no ? '<span class="cba-no">NO</span>' : num(r.ef_monto) ? `${$c(num(r.ef_monto))}${ep ? '<div class="cba-mini" style="color:#b45309">⚠️ sin caja</div>' : r.ef_cerrado ? '<div class="cba-mini">no corresponde</div>' : ''}` : ''}</td>
      </tr>`; }).join('');
    const filtrando = f.q || f.tramite || f.registro || f.desde || f.hasta || f.agencia;
    const cnt = t => R.filter(r => enTab(r, t)).length;
    const kpi = (l, v, sub, on, cls) => `<div class="cba-kpi${on ? ' click' : ''}"${on ? ` onclick="${on}"` : ''}><div class="l">${l}</div><div class="v ${cls || ''}">${v}</div>${sub ? `<div class="cba-mini">${sub}</div>` : ''}</div>`;
    return `
      <div class="cba-kpis">
        ${kpi('Sin terminar', nCurso, 'en curso + para entregar', "CBA.irTab('curso')")}
        ${kpi('⏰ Trabados', nTrab, `sin moverse hace +${DIAS_TRABADO} días`, "CBA.irTab('trab')", nTrab ? 'neg' : '')}
        ${kpi('💵 EF sin ingresar a caja', efP.length, efP.length ? $c(efP.reduce((a, r) => a + (num(r.ef_monto) || 0), 0)) : 'todo al día', puedeEd('tramites') && efP.length ? 'CBA.irAlDia()' : '', efP.length ? 'neg' : '')}
        ${kpi('✅ Terminados este mes', nTermMes, '')}
      </div>
      ${(viejos || efP.length || nMal) && puedeEd('tramites') ? `<div class="cba-aviso">🧹 ${[viejos ? `<b>${viejos}</b> trámite${viejos === 1 ? '' : 's'} sin moverse hace más de ${DIAS_VIEJO} días` : '', efP.length ? `<b>${efP.length}</b> EF sin ingresar a caja` : '', nMal ? `<b>${nMal}</b> con fechas que no cierran (⚠️)` : ''].filter(Boolean).join(' · ')}
        <button class="btn2 pri" style="margin-left:auto" onclick="CBA.irAlDia()">Poner al día ›</button></div>` : ''}
      <div class="cba-card">
        <div class="cba-tabs">${TABS.map(([t, n]) => `<button class="${tab === t ? 'on' : ''}" onclick="CBA.irTab('${t}')">${n} <span>${cnt(t)}</span></button>`).join('')}</div>
        <div class="cba-fil">
          <input id="cba-q" placeholder="🔍 Dominio, comprador, DNI, agencia, obs…" value="${esc(f.q)}" style="min-width:250px"
            oninput="CBA.f.q=this.value;CBA.pag=1;clearTimeout(CBA._t);CBA._t=setTimeout(()=>{CBA.render();const i=document.getElementById('cba-q');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)">
          <select onchange="CBA.filtrar('tramite',this.value)"><option value="">Todos los trámites</option>${ops('tramite')}</select>
          <select onchange="CBA.filtrar('registro',this.value)"><option value="">Todos los registros</option>${ops('registro')}</select>
          <select onchange="CBA.filtrar('agencia',this.value)"><option value="">Todas las agencias</option>${agOps}</select>
          <span class="cba-k">Ingreso desde</span><input type="date" value="${f.desde}" onchange="CBA.filtrar('desde',this.value)">
          <span class="cba-k">hasta</span><input type="date" value="${f.hasta}" onchange="CBA.filtrar('hasta',this.value)">
          ${filtrando ? `<button class="btn btn-s" onclick="CBA.f={q:'',tramite:'',registro:'',desde:'',hasta:'',agencia:''};CBA.pag=1;CBA.render()">✕ Limpiar</button>` : ''}
          <span class="cba-k" style="margin-left:auto">${l.length} trámite${l.length === 1 ? '' : 's'}</span>
          <button data-dl="1" class="btn btn-s" onclick="CBA.excel()" title="Todas las columnas, con los filtros de arriba">📊 Excel</button>
        </div>
        ${l.length ? `<div class="cba-wrap${total > POR_PAG ? '' : ' solo'}"><table class="cba-t"><thead><tr>${th('ingreso_oficina', 'Ingreso')}${th('dominio', 'Dominio')}${th('estado', 'Estado')}${th('dias', 'Último movimiento')}${th('comprador', 'Comprador')}${th('tramite', 'Trámite · Registro')}${th('agencia', 'Agencia')}${th('ef', 'EF')}</tr></thead><tbody>${filas}</tbody></table></div>
        ${total > POR_PAG ? `<div class="pagination">
          <div class="pag-info">Mostrando ${ini + 1}–${fin} de ${total}</div>
          <div class="pag-btns">
            <button class="pag-btn" onclick="CBA.irPag(-1)"${CBA.pag <= 1 ? ' disabled' : ''}>← Anterior</button>
            <span class="pag-num">Página ${CBA.pag} de ${maxPag}</span>
            <button class="pag-btn" onclick="CBA.irPag(1)"${CBA.pag >= maxPag ? ' disabled' : ''}>Siguiente →</button>
          </div>
        </div>` : ''}`
        : `<div class="cba-empty">${CBA.rows.length ? (tab === 'trab' && !filtrando ? '🎉 No hay trámites trabados.' : 'No hay trámites acá' + (filtrando ? ' con estos filtros.' : '.')) : 'Todavía no hay trámites cargados.' + (puedeEd('tramites') ? '<br><br><button class="btn btn-p" onclick="CBA.abrir()">➕ Nuevo ingreso</button>' : '')}</div>`}
      </div>`;
  }
  function CBA_th(k, t) {
    const on = CBA.orden.k === k;
    return `<th class="${on ? 'on' : ''}" onclick="CBA.ordenar('${k}')">${t}${on ? (CBA.orden.dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>`;
  }
  // 📊 Excel con TODAS las columnas (las de siempre) de lo filtrado
  CBA.excel = async function () {
  if (typeof soloAdminDescarga === 'function' && !soloAdminDescarga()) return;   // v3.9.253: solo el administrador descarga
    try {
      if (!window.XLSX) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      const l = filtrados();
      const head = ['N° seguimiento', 'Ingreso oficina', 'Dominio', 'Estado', 'Agencia', 'Comprador', 'DNI', 'WhatsApp', 'Vehículo', 'EF entregado', 'Trámite', 'Registro', 'Escribanía', 'Control', 'Entrega', 'A quién', 'Fecha ingreso registro', 'Retiro prenda', 'Retiro doc', 'Entrega de prenda agencia', 'Entrega doc a cliente', 'Terminado', 'Obs'];
      const d = x => x ? String(x).slice(0, 10).split('-').reverse().join('/') : '';
      const rows = l.map(r => [r.nro_tramite || '', d(r.ingreso_oficina), r.dominio, canc(r) ? 'Cancelado / No avanzado' + (r.cancelado_motivo ? ' (' + r.cancelado_motivo + ')' : '') : finDe(r) ? (r.entrega_doc_cliente ? 'Entregado' : 'Terminado') : (estadoDe(r) || { estado: 'Ingresado' }).estado, r.agencia || '', r.comprador || '', r.dni || '', r.telefono || '', r.vehiculo || '',
        r.ef_no ? 'NO' : (num(r.ef_monto) || ''), r.tramite || '', r.registro || '', escTxt(r), d(r.control), d(r.entrega), r.a_quien || '', d(r.ingreso_registro), d(r.retiro_prenda), d(r.retiro_doc), d(r.entrega_prenda_agencia), d(r.entrega_doc_cliente), d(r.terminado), r.obs || '']);
      const ws = XLSX.utils.aoa_to_sheet([head].concat(rows)); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Córdoba');
      XLSX.writeFile(wb, 'Cordoba_tramites_' + hoy() + '.xlsx');
    } catch (e) { toast('No se pudo armar el Excel: ' + (e.message || e), 'er'); }
  };

  // ══ v3.9.132: 🧹 PONER AL DÍA — trámites viejos sin terminar, EF sin ingresar a caja y fechas que no cierran ══
  CBA.irAlDia = function () { if (!puedeEd('tramites')) return; CBA.modo = 'aldia'; CBA.selViejos = {}; CBA.render(); try { document.getElementById('v-cordoba').scrollIntoView({ block: 'start' }); } catch (e) {} };
  function vistaAlDia() {
    const R = CBA.rows;
    const viejos = R.filter(r => abierto(r) && (diasDesde(ultMov(r)) || 0) > DIAS_VIEJO).sort((a, b) => String(a.ingreso_oficina).localeCompare(String(b.ingreso_oficina)));
    const efP = R.filter(efPend).sort((a, b) => String(a.ingreso_oficina).localeCompare(String(b.ingreso_oficina)));
    const mal = R.filter(r => fechasMal(r).length);
    const sel = CBA.selViejos || {}, nSel = viejos.filter(r => sel[r.id]).length;
    const pm = puedeEd('plata');
    return `<div class="ph"><div style="display:flex;align-items:center;gap:12px">
        <button class="btn btn-s" onclick="CBA.volver()" style="padding:6px 12px">← Volver</button>
        <div><div class="ph-t">🧹 Poner al día</div><div class="ph-s">📍 Córdoba · lo que quedó colgado de antes</div></div></div></div>
      <div class="cba-card" style="margin-top:14px">
        <h3 class="cba-h3">1 · Trámites sin moverse hace más de ${DIAS_VIEJO} días (${viejos.length})</h3>
        <div class="cba-mini" style="margin-bottom:10px">Si ya se terminaron y no se cargó la entrega, tildalos y marcalos como terminados (queda anotado quién y cuándo; no inventa la fecha de entrega). Si no avanzaron (se cayó la operación), marcalos como cancelados con el motivo. Si alguno sigue en curso, abrilo y cargá el paso.</div>
        ${viejos.length ? `<div style="display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap">
            <label class="cba-mini" style="display:flex;gap:6px;align-items:center;font-weight:700"><input type="checkbox"${nSel === viejos.length ? ' checked' : ''} onchange="CBA.selTodos(this.checked)"> Tildar todos</label>
            <button class="btn2" style="margin-left:auto"${nSel ? '' : ' disabled'} onclick="CBA.cancelar(null)">🚫 Cancelado / No avanzado</button>
            <button class="btn2 pri"${nSel ? '' : ' disabled'} onclick="CBA.terminarSel()">✔ Marcar ${nSel || ''} como terminado${nSel === 1 ? '' : 's'}</button></div>
          <div class="cba-wrap solo"><table class="cba-t"><thead><tr><th></th><th>Ingreso</th><th>Dominio</th><th>Estado</th><th>Último movimiento</th><th>Comprador</th><th>Trámite</th><th></th></tr></thead><tbody>
          ${viejos.map(r => `<tr><td onclick="event.stopPropagation()"><input type="checkbox"${sel[r.id] ? ' checked' : ''} onchange="CBA.selViejos[${r.id}]=this.checked;CBA.render()"></td><td>${fD(r.ingreso_oficina)}</td><td class="dom">${esc(r.dominio)}</td><td>${estChip(r)} ${barra(r)}</td><td>${diasTxt(r)}</td><td class="cut">${esc(r.comprador || '')}</td><td class="cut">${esc(r.tramite || '')}</td><td><a href="#" onclick="CBA.abrir(${r.id});return false">abrir ›</a></td></tr>`).join('')}
          </tbody></table></div>` : '<div class="cba-empty" style="padding:16px">✅ Nada viejo colgado.</div>'}
      </div>
      <div class="cba-card" style="margin-top:14px">
        <h3 class="cba-h3">2 · EF entregado que no entró a caja (${efP.length})</h3>
        <div class="cba-mini" style="margin-bottom:10px">Si la plata entró, cargala en caja. Si no corresponde (no se recibió, se devolvió, se cargó por error), marcalo con el motivo: deja de aparecer como pendiente acá y en el Cierre de mes.</div>
        ${efP.length ? `<div class="cba-wrap solo"><table class="cba-t"><thead><tr><th>Ingreso</th><th>Dominio</th><th>Comprador</th><th>Trámite</th><th style="text-align:right">EF</th><th></th></tr></thead><tbody>
          ${efP.map(r => `<tr><td>${fD(r.ingreso_oficina)}</td><td class="dom">${esc(r.dominio)}</td><td class="cut">${esc(r.comprador || '')}</td><td class="cut">${esc(r.tramite || '')}</td><td style="text-align:right;font-weight:800">${$c(num(r.ef_monto))}</td>
            <td style="text-align:right;white-space:nowrap">${pm ? `<button class="btn2 pri" style="padding:4px 10px;font-size:12px" onclick="CBA.efACaja(${r.id})">💵 Ingresar a caja</button> <button class="btn2" style="padding:4px 10px;font-size:12px" onclick="CBA.efNoCorresponde(${r.id})">No corresponde</button>` : '<span class="cba-mini">sin permiso de plata</span>'}</td></tr>`).join('')}
          </tbody></table></div>` : '<div class="cba-empty" style="padding:16px">✅ Todo el EF entró a caja.</div>'}
      </div>
      <div class="cba-card" style="margin-top:14px">
        <h3 class="cba-h3">3 · Fechas que no cierran (${mal.length})</h3>
        <div class="cba-mini" style="margin-bottom:10px">Abrí cada uno y corregí la fecha que está mal (suele ser un error de tipeo en el mes o el año).</div>
        ${mal.length ? mal.map(r => `<div class="cba-malrow"><b class="dom">${esc(r.dominio)}</b> · ${esc(r.comprador || '')}<div class="cba-mini">${fechasMal(r).map(esc).join('<br>')}</div><a href="#" onclick="CBA.abrir(${r.id});return false">corregir ›</a></div>`).join('') : '<div class="cba-empty" style="padding:16px">✅ Todas las fechas en orden.</div>'}
      </div>`;
  }
  CBA.selTodos = function (b) {
    CBA.selViejos = {};
    if (b) CBA.rows.filter(r => abierto(r) && (diasDesde(ultMov(r)) || 0) > DIAS_VIEJO).forEach(r => { CBA.selViejos[r.id] = true; });
    CBA.render();
  };
  CBA.terminarSel = function () {
    const ids = Object.keys(CBA.selViejos || {}).filter(k => CBA.selViejos[k]).map(Number);
    if (!ids.length) return;
    modal('✔ Marcar como terminados', `<div>Vas a marcar <b>${ids.length}</b> trámite${ids.length === 1 ? '' : 's'} como <b>terminado${ids.length === 1 ? '' : 's'}</b> con fecha de hoy (${fD(hoy())}).</div>
      <div class="cba-mini" style="margin-top:8px">No se cambia ninguna fecha de los pasos. Se puede deshacer desde cada trámite (↩ Reabrir).</div>`,
      `<span class="meta"></span><button class="btn2" onclick="CBA.cerrar()">Volver</button><button class="btn2 pri" onclick="CBA.confirmarTerminar()">Marcar ${ids.length}</button>`);
  };
  CBA.confirmarTerminar = async function () {
    const ids = Object.keys(CBA.selViejos || {}).filter(k => CBA.selViejos[k]).map(Number);
    if (!ids.length) return;
    bloquear(true); err('');
    const res = await SB.from('cba_tramites').update({ terminado: hoy(), terminado_por: quien(), actualizado_por: quien(), updated_at: new Date().toISOString() }).in('id', ids).select('id');
    if (res.error) { bloquear(false); return err(/terminado/i.test(res.error.message) ? 'Falta correr cba_mejoras.sql en Supabase' : 'Error: ' + res.error.message); }
    if (typeof registrarHistorial === 'function') ids.forEach(id => registrarHistorial('cba_tramites', id, [{ campo: 'Terminado', ant: null, nuevo: hoy() + ' (poner al día)' }]));
    try { if (typeof _olyarNotify === 'function') _olyarNotify('cba'); } catch (e) {}
    cerrar(); toast(ids.length + ' trámite' + (ids.length === 1 ? '' : 's') + ' marcado' + (ids.length === 1 ? '' : 's') + ' como terminado ✓', 'ok');
    CBA.selViejos = {};
    await CBA.cargar(true); CBA.render();
  };
  // terminado / reabrir desde el trámite
  CBA.setTerminado = async function (id, si) {
    if (!puedeEd('tramites')) return;
    if (CBA._sucio) { toast('Tenés cambios sin guardar: tocá Guardar primero', 'warn'); return; }
    const r = CBA.rows.find(x => String(x.id) === String(id)); if (!r) return;
    const res = await SB.from('cba_tramites').update({ terminado: si ? hoy() : null, terminado_por: si ? quien() : null, actualizado_por: quien(), updated_at: new Date().toISOString() }).eq('id', id);
    if (res.error) { toast(/terminado/i.test(res.error.message) ? 'Falta correr cba_mejoras.sql en Supabase' : 'Error: ' + res.error.message, 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('cba_tramites', id, [{ campo: 'Terminado', ant: r.terminado || null, nuevo: si ? hoy() : null }]);
    try { if (typeof _olyarNotify === 'function') _olyarNotify('cba'); } catch (e) {}
    toast(si ? 'Marcado como terminado ✓' : 'Trámite reabierto', 'ok');
    await CBA.cargar(true); CBA.render();
  };
  // v3.9.136: 🚫 Cancelado / No avanzado — de un trámite (id) o de los tildados en Poner al día (id null). Motivo obligatorio.
  CBA.cancelar = function (id) {
    if (!puedeEd('tramites')) return;
    if (id && CBA._sucio) { toast('Tenés cambios sin guardar: tocá Guardar primero', 'warn'); return; }
    const ids = id ? [id] : Object.keys(CBA.selViejos || {}).filter(k => CBA.selViejos[k]).map(Number); if (!ids.length) return;
    const r = id ? CBA.rows.find(x => String(x.id) === String(id)) : null;
    CBA._cancIds = ids;
    modal('🚫 Cancelado / No avanzado', `<div style="margin-bottom:10px">${r ? `<b>${esc(r.dominio)}</b> · ${esc(r.comprador || '')}` : `<b>${ids.length}</b> trámite${ids.length === 1 ? '' : 's'} tildado${ids.length === 1 ? '' : 's'}`}</div>
      <label>Motivo (obligatorio)<input type="text" id="cba-canc-mot" placeholder="Ej.: el cliente desistió / se cayó el crédito / se hizo en otro lado"></label>
      <div style="margin-top:12px;font-weight:700;font-size:12.5px">¿Se le cobran los gastos que ya se hicieron? (obligatorio)</div>
      <label style="display:flex;flex-direction:row;gap:8px;align-items:flex-start;margin-top:6px;cursor:pointer;font-weight:400"><input type="radio" name="cba-canc-cob" value="si" style="width:auto;margin-top:3px"><span><b>Sí, se le cobran</b> · sin honorario, solo lo que se llegó a gastar, a lo que se le cobra</span></label>
      <label style="display:flex;flex-direction:row;gap:8px;align-items:flex-start;margin-top:4px;cursor:pointer;font-weight:400"><input type="radio" name="cba-canc-cob" value="no" style="width:auto;margin-top:3px"><span><b>No, los absorbemos</b> · quedan como costo nuestro (se ven en Contabilidad → Resumen del mes)</span></label>
      <div id="cba-canc-fe"></div>
      <div class="cba-mini" style="margin-top:8px">Pasa a la pestaña 🚫 Cancelados y deja de figurar en curso, trabado y en Poner al día. No se borra nada (los pasos y la plata quedan) y se puede reactivar. Lo de los gastos se puede cambiar después en la ficha de Contabilidad.</div>`,
      `<span class="meta"></span><button class="btn2" onclick="CBA.cerrar()">Volver</button><button class="btn2 pri" onclick="CBA.confirmarCancelar()">Confirmar</button>`);
    setTimeout(() => { const i = document.getElementById('cba-canc-mot'); if (i) i.focus(); }, 30);
    FEP.canc = null; FEP.cancMontar('cba-canc-fe', ['cordoba'], ids);   // v3.9.355: ¿qué hacemos con sus formularios?
  };
  CBA.confirmarCancelar = async function () {
    const ids = CBA._cancIds || [], mot = String(v('cba-canc-mot') || '').trim();
    if (!ids.length) return; if (mot.length < 3) return err('Escribí el motivo');
    const rc = document.querySelector('input[name="cba-canc-cob"]:checked');   // v3.9.275: ¿se le cobran los gastos?
    if (!rc) return err('Elegí si se le cobran los gastos o los absorbemos');
    const cobra = rc.value === 'si', ff = FEP.cancFalta(); if (ff) return err(ff);
    bloquear(true); err('');
    const res = await SB.from('cba_tramites').update({ cancelado: hoy(), cancelado_motivo: mot, cancelado_por: quien(), cancelado_cobra: cobra, actualizado_por: quien(), updated_at: new Date().toISOString() }).in('id', ids).select('id');
    if (res.error) { bloquear(false); return err(/cancelado_cobra/i.test(res.error.message) ? 'Falta correr cancelados_gastos.sql en Supabase' : /cancelado/i.test(res.error.message) ? 'Falta correr cancelado.sql en Supabase' : 'Error: ' + res.error.message); }
    if (typeof registrarHistorial === 'function') ids.forEach(i => registrarHistorial('cba_tramites', i, [{ campo: 'Cancelado / No avanzado', ant: null, nuevo: hoy() + ' · ' + mot + (cobra ? ' · gastos: se le cobran' : ' · gastos: los absorbemos') }]));
    try { if (typeof _olyarNotify === 'function') _olyarNotify('cba'); } catch (e) {}
    const fx = FEP.cancTomar(); cerrar(); await FEP.cancAplicar(fx);
    CBA.selViejos = {}; toast(ids.length === 1 ? 'Trámite marcado como cancelado' : ids.length + ' trámites marcados como cancelados', 'ok');
    await CBA.cargar(true); CBA.render();
  };
  CBA.reactivar = async function (id) {
    if (!puedeEd('tramites')) return;
    const r = CBA.rows.find(x => String(x.id) === String(id)); if (!r || !confirm('¿Reactivar el trámite ' + (r.dominio || '') + '? Vuelve a En curso.')) return;
    const res = await SB.from('cba_tramites').update({ cancelado: null, cancelado_motivo: null, cancelado_por: null, cancelado_cobra: null, actualizado_por: quien(), updated_at: new Date().toISOString() }).eq('id', id);
    if (res.error) { toast('Error: ' + res.error.message, 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('cba_tramites', id, [{ campo: 'Cancelado / No avanzado', ant: r.cancelado + ' · ' + (r.cancelado_motivo || ''), nuevo: 'reactivado' }]);
    toast('Trámite reactivado ✓', 'ok');
    await CBA.cargar(true); CBA.render();
  };
  // EF: ingresar a caja (abre el trámite con el ingreso listo) o "no corresponde" (con motivo)
  CBA.efACaja = function (id) { CBA.abrir(id); setTimeout(() => { CBA.nuevoMov('ingreso', true); try { document.getElementById('cba-movs').scrollIntoView({ block: 'center' }); } catch (e) {} }, 60); };
  CBA.efNoCorresponde = function (id) {
    const r = CBA.rows.find(x => String(x.id) === String(id)); if (!r || !puedeEd('plata')) return;
    modal('EF que no corresponde ingresar', `<div style="margin-bottom:10px"><b>${esc(r.dominio)}</b> · ${esc(r.comprador || '')} · EF ${$c(num(r.ef_monto))}</div>
      <label>Motivo (obligatorio)<input type="text" id="cba-ef-mot" placeholder="Ej.: no se recibió / se devolvió al cliente / cargado por error"></label>
      <div class="cba-mini" style="margin-top:8px">El monto queda en el trámite como dato, pero deja de figurar como pendiente de caja.</div>`,
      `<span class="meta"></span><button class="btn2" onclick="CBA.cerrar()">Volver</button><button class="btn2 pri" onclick="CBA.confirmarEfNo(${r.id})">Confirmar</button>`);
    setTimeout(() => { const i = document.getElementById('cba-ef-mot'); if (i) i.focus(); }, 30);
  };
  CBA.confirmarEfNo = async function (id) {
    const mot = String(v('cba-ef-mot') || '').trim();
    if (mot.length < 3) return err('Escribí el motivo');
    bloquear(true); err('');
    const res = await SB.from('cba_tramites').update({ ef_cerrado: mot, actualizado_por: quien(), updated_at: new Date().toISOString() }).eq('id', id);
    if (res.error) { bloquear(false); return err(/ef_cerrado/i.test(res.error.message) ? 'Falta correr cba_mejoras.sql en Supabase' : 'Error: ' + res.error.message); }
    if (typeof registrarHistorial === 'function') registrarHistorial('cba_tramites', id, [{ campo: 'EF no corresponde', ant: null, nuevo: mot }]);
    try { if (typeof _olyarNotify === 'function') _olyarNotify('cba'); } catch (e) {}
    cerrar(); toast('Listo: el EF ya no figura como pendiente', 'ok');
    await CBA.cargar(true); if (CBA.modo === 'form') { CBA.render(); } else CBA.render();
  };

  // ── modal ──
  function modal(titulo, html, pie) {
    cerrar();
    const ov = document.createElement('div'); ov.id = 'cba-modal'; ov.className = 'cba-f';
    ov.innerHTML = `<div class="b"><div class="h"><b>${titulo}</b><button class="x" onclick="CBA.cerrar()">✕</button></div>
      <div class="c">${html}</div><div class="err" id="cba-err"></div><div class="ft">${pie}</div></div>`;
    ov.addEventListener('mousedown', e => { if (e.target === ov) cerrar(); });
    document.body.appendChild(ov);
  }
  function cerrar() { const m = document.getElementById('cba-modal'); if (m) m.remove(); }
  CBA.cerrar = cerrar;
  const err = t => { const e = document.querySelector('#cba-modal #cba-err') || document.getElementById('cba-err'); if (e) { e.textContent = t; e.style.display = t ? 'block' : 'none'; } };
  const v = id => { const e = document.getElementById(id); return e ? (e.type === 'checkbox' ? e.checked : e.value) : null; };
  const bloquear = b => document.querySelectorAll('#cba-modal .ft button, #v-cordoba .cba-form .ft button').forEach(x => { x.disabled = b; });

  // desplegable con opción "➕ Agregar nuevo…"
  function lista(tipo, actual) {
    const vals = CBA.listas.filter(x => x.tipo === tipo && x.activo).map(x => x.valor);
    if (actual && !vals.includes(actual)) vals.unshift(actual);
    return `<select id="cba-${tipo}" onchange="var w=document.getElementById('cba-${tipo}-nw');w.style.display=this.value==='__nuevo'?'':'none';if(this.value==='__nuevo')document.getElementById('cba-${tipo}-nv').focus()">
        <option value="">—</option>${vals.map(x => `<option${x === actual ? ' selected' : ''}>${esc(x)}</option>`).join('')}<option value="__nuevo">➕ Agregar nuevo…</option></select>
      <span id="cba-${tipo}-nw" style="display:none"><input id="cba-${tipo}-nv" placeholder="Nuevo ${tipo === 'tramite' ? 'trámite' : 'registro'}" style="margin-top:4px;width:100%"></span>`;
  }

  CBA.abrir = function (id) {
    if (!puede()) { toast('No tenés permisos para esta sección', 'warn'); return; }
    if (!id && !puedeEd('tramites')) { toast('Solo lectura: no tenés permiso para cargar trámites', 'warn'); return; }
    if (id && !CBA.rows.find(x => String(x.id) === String(id))) { toast('No se encontró el trámite', 'warn'); return; }
    cerrar();
    CBA._deAlDia = CBA.modo === 'aldia'; CBA.modo = 'form'; CBA.formId = id || null; CBA.movForm = null; CBA._verAnul = false; CBA._sucio = false;
    CBA.render();
    try { document.getElementById('v-cordoba').scrollIntoView({ block: 'start' }); } catch (e) {}
    setTimeout(() => { const i = document.getElementById('cba-dominio'); if (i && !id) i.focus(); }, 30);
  };
  CBA.duplicar = function (id) {   // v3.9.285
    const r = CBA.rows.find(x => String(x.id) === String(id)); if (!r) return;
    if (CBA._sucio && !confirm('Hay cambios sin guardar en este trámite. ¿Duplicar igual (se pierden)?')) return;
    CBA._dup = r; CBA.formId = null; CBA.movForm = null; CBA._sucio = false; CBA.render(); CBA._dup = null;
    try { document.getElementById('v-cordoba').scrollIntoView({ block: 'start' }); } catch (e) {}
    setTimeout(() => { const i = document.getElementById('cba-dominio'); if (i) i.focus(); }, 30);
    toast('Duplicado: poné el dominio y guardá', 'ok');
  };
  CBA.irSeguimiento = function () { const e = document.querySelector('#v-cordoba .pe-et-steps'); if (e) e.scrollIntoView({ block: 'center', behavior: 'smooth' }); setTimeout(() => { const o = document.getElementById('cba-obs'); if (o) o.focus({ preventScroll: true }); }, 400); };
  CBA.volver = function () { cerrar(); const deAlDia = CBA._deAlDia && CBA.modo === 'form'; CBA.modo = deAlDia ? 'aldia' : 'lista'; CBA._deAlDia = false; CBA.formId = null; CBA.movForm = null; CBA.render(); };

  function vistaForm() {
    const id = CBA.formId;
    const r = id ? CBA.rows.find(x => String(x.id) === String(id)) : null;
    const dup = !r && CBA._dup ? CBA._dup : null;   // v3.9.285: 📋 Duplicar (como Sociedad): copia los datos del cliente, no el dominio ni los pasos ni la plata
    const d = r || (dup ? { ingreso_oficina: hoy(), agencia: dup.agencia, comprador: dup.comprador, dni: dup.dni, telefono: dup.telefono, vehiculo: dup.vehiculo, tramite: dup.tramite, registro: dup.registro, ef_no: dup.ef_no } : { ingreso_oficina: hoy() });
    const fe = (k, t) => `<label>${t}<input type="date" id="cba-${k}" value="${d[k] ? String(d[k]).slice(0, 10) : ''}" max="${hoy()}"></label>`;
    const tx = (k, t, extra) => `<label>${t}<input type="text" id="cba-${k}" value="${esc(d[k] || '')}" ${extra || ''}></label>`;
    const sh = (n, t, sub) => `<div class="cba-sh"><span class="n">${n}</span><span class="t">${t}</span>${sub ? `<span class="s">${sub}</span>` : ''}</div>`;
    const html = `
      ${sh(1, '📥 Ingreso', r && r.nro_tramite ? 'N° de seguimiento <b style="color:#1d4ed8">' + esc(r.nro_tramite) + '</b>' : '')}
      <div class="g">
        ${fe('ingreso_oficina', 'Ingreso oficina *')}
        ${tx('dominio', 'Dominio *', 'style="text-transform:uppercase" autocomplete="off"' + (r ? '' : ' onblur="CBA.buscarPresup()"'))}
        ${tx('agencia', 'Agencia', 'list="cba-agencias" autocomplete="off" placeholder="Elegí de la lista o escribí"')}
        <datalist id="cba-agencias">${Object.values((CBA.conc || []).concat(CBA.rows.map(x => agCanon(x.agencia)).filter(Boolean)).reduce((m, n) => { const k = agNorm(n); if (k && !m[k]) m[k] = n; return m; }, {})).sort((a, b) => a.localeCompare(b, 'es')).map(n => `<option value="${esc(n)}">`).join('')}</datalist>
        <label>Trámite${lista('tramite', d.tramite)}</label>
        <label>Registro${lista('registro', d.registro)}</label>
      </div>
      ${sh(2, '👤 Comprador y vehículo')}
      <div class="g">
        ${tx('comprador', 'Comprador', r ? '' : 'onblur="CBA.buscarPresup()"')}
        ${tx('dni', 'DNI / CUIT', 'inputmode="numeric"' + (r ? '' : ' onblur="CBA.buscarPresup()"'))}
        ${tx('telefono', 'WhatsApp', 'type="tel" placeholder="Ej.: 351 1234567"')}
        ${tx('vehiculo', 'Vehículo')}
        <label>EF entregado<span class="row2"><input type="text" inputmode="decimal" id="cba-ef_monto" placeholder="$ 0" value="${!d.ef_no && num(d.ef_monto) !== null ? Math.round(num(d.ef_monto)).toLocaleString('es-AR') : ''}"${d.ef_no ? ' disabled' : ''}>
          <label class="chk"><input type="checkbox" id="cba-ef_no"${d.ef_no ? ' checked' : ''} onchange="var m=document.getElementById('cba-ef_monto');m.disabled=this.checked;if(this.checked)m.value=''"> NO</label></span></label>
      </div>
      ${r ? '' : '<div id="cba-psug"></div><input type="hidden" id="cba-presupuesto_id" value="">'}
      ${sh(3, '🧭 Pasos del trámite', 'tildá cada paso cuando se hace')}
      <div class="pe-et-steps">
        ${PASOS.map(([k, t]) => {
          const val = d[k] ? String(d[k]).slice(0, 10) : '';
          const extra = k === 'escribania' ? `<input type="text" id="cba-escribania_txt" list="cba-esc-ops" placeholder="o texto (NO, CERT…)" value="${esc(d.escribania_txt || '')}" style="max-width:150px"><datalist id="cba-esc-ops"><option value="NO"><option value="CERT"><option value="REGISTRO"></datalist>`
            : k === 'entrega' ? `<input type="text" id="cba-a_quien" placeholder="A quién" value="${esc(d.a_quien || '')}" style="max-width:170px">` : '';
          return `<div class="pe-et-row" style="max-width:720px"><span class="pe-et-label">${esc(t)}</span>${extra}<input class="pe-et-date" type="date" id="cba-${k}" value="${val}" max="${hoy()}" onchange="CBA.etRecompute()"><input type="checkbox" id="cba-t-${k}"${val ? ' checked' : ''} onchange="CBA.etTilde('${k}')"></div>`;
        }).join('')}
      </div>
      <div class="cba-mini" style="margin-top:8px">Estado actual: <span id="cba-estado-txt">${(u => u ? `<b>${esc(u.estado)}</b> · ${fD(u.fecha)}` : '<b>Ingresado</b> (sin pasos completos)')(estadoDe(d))}</span></div>
      <div id="cba-fmal"></div>
      ${sh(4, '💸 Gastos', 'como en Sociedad')}
      <div class="g">
        ${tx('gastos_detalle', 'Detalle', 'placeholder="Detalle del gasto"')}
        <label>Importe ($)<input type="text" inputmode="decimal" id="cba-gastos_importe" placeholder="0" value="${num(d.gastos_importe) ? Math.round(num(d.gastos_importe)).toLocaleString('es-AR') : ''}"></label>
      </div>
      ${sh(5, '📝 Observaciones')}
      <textarea id="cba-obs" rows="3" style="width:100%;box-sizing:border-box">${esc(d.obs || '')}</textarea>`;
    const meta = r ? `<span class="meta">Cargó ${esc(r.creado_por || '—')} el ${fD(String(r.created_at).slice(0, 10))}${r.actualizado_por ? ` · última edición: ${esc(r.actualizado_por)} ${fD(String(r.updated_at).slice(0, 10))}` : ''}</span>` : '<span class="meta">* obligatorio</span>';
    const titulo = r ? `✏️ ${esc(r.dominio)} · ${esc(r.tramite || 'Trámite')}` : '➕ Nuevo ingreso';
    setTimeout(() => { try { CBA.etRecompute(); } catch (e) {} }, 0);   // v3.9.124
    // resumen al costado (v3.9.132)
    let aside = '';
    if (r) {
      const act = CBA.caja.ok ? movsDe(r.id).filter(m => !m.anulado) : [];
      const ing = act.filter(m => m.tipo === 'ingreso').reduce((s, m) => s + (num(m.monto) || 0), 0), egr = act.filter(m => m.tipo === 'egreso').reduce((s, m) => s + (num(m.monto) || 0), 0);
      const f = finDe(r), dd = diasDesde(ultMov(r));
      aside = `<aside class="cba-aside">
        <div class="cba-asb">
          <div class="cba-mini" style="color:#cbd5e1">Estado</div>
          <div style="margin:4px 0 8px">${estChip(r)}</div>
          ${barra(r)}
          ${canc(r) ? `<div class="cba-mini" style="color:#fecaca;margin-top:8px">Cancelado el ${fD(r.cancelado)}${r.cancelado_por ? ' por ' + esc(r.cancelado_por) : ''}${r.cancelado_motivo ? '<br>Motivo: ' + esc(r.cancelado_motivo) : ''}</div>` : ''}
          <div class="cba-mini" style="color:#cbd5e1;margin-top:8px">${f ? (r.entrega_doc_cliente ? 'Entregado el ' + fD(r.entrega_doc_cliente) : `Terminado el ${fD(r.terminado)}${r.terminado_por ? ' por ' + esc(r.terminado_por) : ''}`) : `${nPasos(r)} de ${PASOS.length} pasos · último movimiento ${dd === 0 ? 'hoy' : 'hace ' + dd + ' día' + (dd === 1 ? '' : 's')}${dd > DIAS_TRABADO ? ' ⏰' : ''}`}</div>
        </div>
        <div class="cba-asr"><span>EF entregado</span><b>${r.ef_no ? 'NO' : num(r.ef_monto) ? $c(num(r.ef_monto)) : '—'}</b></div>
        ${efPend(r) ? '<div class="cba-asw">⚠️ El EF todavía no entró a caja</div>' : r.ef_cerrado ? `<div class="cba-mini" style="margin:-4px 0 8px">EF no corresponde: ${esc(r.ef_cerrado)}</div>` : ''}
        <div class="cba-asr"><span>Ingresos</span><b class="pos">${$c(ing)}</b></div>
        <div class="cba-asr"><span>Egresos</span><b class="neg">${$c(egr)}</b></div>
        <div class="cba-asr tot"><span>Resultado</span><b class="${ing - egr < 0 ? 'neg' : 'pos'}">${$c(ing - egr)}</b></div>
        <div class="cba-asr"><span>Presupuesto</span><b>${r.presupuesto_id ? '🔗 vinculado' : '<span class="cba-mini">sin vincular</span>'}</b></div>
        <div class="cba-acc">
          <button class="btn2 pri" onclick="CBA.guardar(${r.id})">💾 Guardar</button>
          <button class="btn2" onclick="CBA.verPresupuesto(${r.id})">📄 ${r.presupuesto_id ? 'Ver presupuesto' : 'Buscar presupuesto'}</button>
          ${r.presupuesto_id ? `<a href="#" class="cba-mini" style="text-align:center" onclick="CBA.verPresupuesto(${r.id},true);return false">cambiar el presupuesto vinculado</a>` : ''}
          ${r.presupuesto_id && CBA.caja.ok && !act.some(m => m.tipo === 'ingreso') && typeof presupReingresar === 'function' && puedeEd('tramites') ? `<button class="btn2 pri" onclick="presupReingresar('${esc(r.presupuesto_id)}')" title="La transferencia del presupuesto no está en Caja (o se anuló)">💰 Ingresar la transferencia del presupuesto en Caja</button>` : ''}
          <button class="btn2 wa" onclick="CBA.whatsapp(${r.id})">📲 Avisar por WhatsApp</button>
          ${finDe(r) && !canc(r) ? `<button class="btn2" onclick="CBA.liqImagen(${r.id})" title="Se habilita cuando está liquidado y, si había que devolverle plata, ya se le devolvió">🖼️ Liquidación para el cliente</button>` : ''}
          ${typeof abrirFormEscOp === 'function' && typeof _puedeFormularios === 'function' && (_puedeFormularios() || (typeof _puedeEscribania === 'function' && _puedeEscribania())) ? `<button class="btn2" onclick="CBA.formEsc(${r.id})">📄 Formularios y escribanía</button>` : ''}
          ${puedeEd('tramites') ? (canc(r) ? `<button class="btn2" onclick="CBA.reactivar(${r.id})">↩ Reactivar trámite</button>` : (r.terminado ? `<button class="btn2" onclick="CBA.setTerminado(${r.id},false)">↩ Reabrir trámite</button>` : !r.entrega_doc_cliente ? `<button class="btn2" onclick="CBA.setTerminado(${r.id},true)">✔ Marcar como terminado</button>` : '') + (!finDe(r) ? `<button class="btn2 canc" onclick="CBA.cancelar(${r.id})">🚫 Cancelado / No avanzado</button>` : '')) : ''}
        </div>
      </aside>`;
    } else {   // v3.9.285: resumen al costado también al cargar uno nuevo (como Sociedad)
      aside = `<aside class="cba-aside">
        <div class="cba-asb">
          <div class="cba-mini" style="color:#cbd5e1">Estado</div>
          <div style="margin:4px 0 8px"><span class="cba-est">🆕 Nuevo ingreso</span></div>
          <div class="cba-mini" style="color:#cbd5e1">${dup ? 'Duplicado de ' + esc(dup.dominio || 'otro trámite') + ': revisá los datos y poné el dominio.' : 'Completá los datos y tocá 💾 Guardar.'}</div>
        </div>
        <div class="cba-asr"><span>Ingreso oficina</span><b>${fD(d.ingreso_oficina)}</b></div>
        <div class="cba-asr"><span>Presupuesto</span><b><span class="cba-mini">se busca al poner dominio, comprador o DNI</span></b></div>
        <div class="cba-mini" style="margin-top:8px">La plata (ingresos y egresos a Caja) se carga después de guardar.</div>
        <div class="cba-acc"><button class="btn2 pri" onclick="CBA.guardar()">💾 Guardar</button></div>
      </aside>`;
    }
    const fEsc = r && typeof abrirFormEscOp === 'function' && typeof _puedeFormularios === 'function' && (_puedeFormularios() || (typeof _puedeEscribania === 'function' && _puedeEscribania()));
    const acc = puedeEd('tramites') ? `<div style="display:flex;gap:8px;flex-wrap:wrap">
          ${r ? `<button class="btn btn-s" onclick="CBA.duplicar(${r.id})">📋 Duplicar</button>
          <button class="btn btn-s" onclick="CBA.irSeguimiento()">📝 Seguimiento</button>
          ${fEsc ? `<button class="btn btn-s" onclick="CBA.formEsc(${r.id})">📄 Formularios y escribanía</button>` : ''}
          ${puedeBorrar() ? `<button class="btn btn-s" onclick="CBA.borrar(${r.id})" style="color:var(--red)">🗑️ Eliminar</button>` : ''}` : ''}
          <button class="btn btn-p" onclick="CBA.guardar(${r ? r.id : ''})">💾 Guardar</button>
        </div>` : '';
    return `<div class="ph">
        <div style="display:flex;align-items:center;gap:12px">
          <button class="btn btn-s" onclick="CBA.volver()" style="padding:6px 12px">← Volver</button>
          <div><div class="ph-t">${titulo}</div><div class="ph-s">📍 Córdoba · ${r ? 'completá o corregí los datos del trámite' : 'cargá los datos del nuevo trámite'}</div></div>
        </div>
        ${acc}
      </div>
      <div class="cba-lay">
        <div class="cba-main">
          <div class="cba-form cba-f" id="cba-datos">${html}
            <div class="err" id="cba-err"></div>
            <div class="ft">${meta}${r && puedeBorrar() ? `<button class="btn2 del" onclick="CBA.borrar(${r.id})">🗑 Borrar</button>` : ''}<button class="btn2" onclick="CBA.volver()">Cancelar</button><button class="btn2 pri" onclick="CBA.guardar(${r ? r.id : 'null'})">Guardar</button></div>
          </div>
          <div class="cba-form cba-f">
            <div class="cba-sh"><span class="n">6</span><span class="t">💰 Plata del trámite</span></div>
            <div class="cba-mini">Ingresos (efectivo entregado, honorarios) y egresos (presentación de prenda, sellado…). Se guardan al instante en Caja y bancos, aparte del botón Guardar.</div>
            ${r ? `<div id="cba-movs">${movsHTML(r)}</div>` : '<div class="cba-nota">Guardá el trámite primero; después vas a poder cargar la plata.</div>'}
          </div>
        </div>
        ${aside}
      </div>`;
  }

  // valor de un desplegable (crea el ítem en cba_listas si es nuevo)
  async function valorLista(tipo) {
    const s = v('cba-' + tipo);
    if (s !== '__nuevo') return s || null;
    const nuevo = String(v('cba-' + tipo + '-nv') || '').trim().replace(/\s+/g, ' ');
    if (nuevo.length < 2) throw new Error('Escribí el nuevo ' + (tipo === 'tramite' ? 'trámite' : 'registro'));
    const ex = CBA.listas.find(x => x.tipo === tipo && x.valor.trim().toLowerCase() === nuevo.toLowerCase());
    if (ex) {
      if (!ex.activo) { await SB.from('cba_listas').update({ activo: true }).eq('id', ex.id); ex.activo = true; }
      return ex.valor;
    }
    const orden = CBA.listas.filter(x => x.tipo === tipo).reduce((m, x) => Math.max(m, x.orden || 0), 0) + 1;
    const res = await SB.from('cba_listas').insert({ tipo, valor: nuevo, orden, creado_por: quien() }).select().single();
    if (res.error) throw res.error;
    CBA.listas.push(res.data);
    return res.data.valor;
  }

  CBA.guardar = async function (id) {
    if (!puedeEd('tramites')) return err('Solo lectura: no tenés permiso para modificar trámites');   // v3.9.96
    const t = k => { const x = String(v('cba-' + k) || '').trim().replace(/\s+/g, ' '); return x || null; };
    const fe = k => v('cba-' + k) || null;
    const row = {
      ingreso_oficina: fe('ingreso_oficina'), dominio: (t('dominio') || '').toUpperCase().replace(/\s/g, '') || null,
      agencia: agCanon(t('agencia')), comprador: t('comprador'), dni: (t('dni') || '').replace(/[.\-\s]/g, '') || null, vehiculo: t('vehiculo'), telefono: t('telefono'),
      ef_no: !!v('cba-ef_no'), ef_monto: null,
      escribania: fe('escribania'), escribania_txt: t('escribania_txt'), control: fe('control'), entrega: fe('entrega'), a_quien: t('a_quien'),
      ingreso_registro: fe('ingreso_registro'), retiro_prenda: fe('retiro_prenda'), retiro_doc: fe('retiro_doc'),
      entrega_prenda_agencia: fe('entrega_prenda_agencia'), entrega_doc_cliente: fe('entrega_doc_cliente'),
      obs: String(v('cba-obs') || '').trim() || null,
      gastos_detalle: t('gastos_detalle'), gastos_importe: null   // v3.9.285
    };
    { const gi = String(v('cba-gastos_importe') || '').trim(); if (gi) { row.gastos_importe = numIn(gi); if (row.gastos_importe === null || row.gastos_importe < 0) return err('El importe de gastos no es válido'); } }
    if (!row.ingreso_oficina) return err('Poné la fecha de ingreso a la oficina');
    if (!row.dominio) return err('Poné el dominio');
    if (!row.ef_no) {
      const txt = String(v('cba-ef_monto') || '').trim();
      if (txt) { row.ef_monto = numIn(txt); if (row.ef_monto === null || row.ef_monto < 0) return err('El monto de EF entregado no es válido'); }
    }
    const fechas = COLS.filter(c => c[2] === 'fecha').map(c => c[0]).concat(['escribania']);
    const fut = fechas.find(k => row[k] && row[k] > hoy());
    if (fut) return err('La fecha de "' + NOMBRE[fut] + '" no puede ser futura');
    // v3.9.132: control de fechas — ningún paso antes del ingreso; pasos desordenados: avisa y pregunta
    const antes = PASOS.find(([k]) => row[k] && row[k] < row.ingreso_oficina);
    if (antes) return err('"' + antes[1] + '" (' + fD(row[antes[0]]) + ') no puede ser anterior al ingreso a la oficina (' + fD(row.ingreso_oficina) + ')');
    const mal = fechasMal(row);
    if (mal.length && !confirm('Ojo, los pasos quedan desordenados:\n\n' + mal.join('\n') + '\n\n¿Guardar igual?')) return;
    if (!id) { const ps = v('cba-presupuesto_id'); if (ps) row.presupuesto_id = ps; }   // v3.9.132: presupuesto sugerido al cargar
    bloquear(true); err('');
    let nuevoConPre = null;   // v3.9.367: cargado ya con presupuesto → la ficha de Contabilidad toma los montos y pregunta si pagó
    try {
      row.tramite = await valorLista('tramite');
      row.registro = await valorLista('registro');
      if (id) {
        const ant = CBA.rows.find(x => String(x.id) === String(id)) || {};
        const norm = (k, x) => x === null || x === undefined || x === '' ? '' : (k === 'ef_monto' || k === 'gastos_importe' ? String(num(x)) : String(x).slice(0, k === 'obs' ? 99999 : 500));
        const cambios = Object.keys(row).filter(k => norm(k, ant[k]) !== norm(k, row[k]) && !(k === 'ef_no' && !!ant[k] === row[k]))
          .map(k => ({ campo: NOMBRE[k] || k, ant: ant[k] ?? null, nuevo: row[k] }));
        if (!cambios.length) { CBA.volver(); return; }
        const res = await SB.from('cba_tramites').update({ ...row, actualizado_por: quien(), updated_at: new Date().toISOString() }).eq('id', id).select();
        if (res.error) throw res.error;
        if (!(res.data || []).length) throw new Error('el trámite ya no existe (puede que lo hayan borrado)');
        if (typeof registrarHistorial === 'function') registrarHistorial('cba_tramites', id, cambios);
        toast('Trámite actualizado ✓', 'ok');
      } else {
        const res = await SB.from('cba_tramites').insert({ ...row, creado_por: quien() }).select().single();
        if (res.error) throw res.error;
        if (typeof registrarHistorial === 'function') registrarHistorial('cba_tramites', res.data.id, [{ campo: 'alta', ant: null, nuevo: row.dominio + ' · ' + (row.tramite || '') }]);
        toast('Ingreso cargado ✓', 'ok');
        if (row.presupuesto_id) nuevoConPre = res.data;
      }
      CBA.modo = 'lista'; CBA.formId = null;
      await CBA.cargar(true);
      if (nuevoConPre && typeof presupTrasAsociar === 'function') await presupTrasAsociar(nuevoConPre, nuevoConPre.presupuesto_id, null);
    } catch (e) { bloquear(false); const m = String(e.message || e); err(/gastos_detalle|gastos_importe/i.test(m) && /column|schema/i.test(m) ? 'Falta correr cba_gastos.sql en Supabase. No se guardó.' : /telefono|terminado|ef_cerrado/i.test(m) && /column|schema/i.test(m) ? 'Falta correr cba_mejoras.sql en Supabase. No se guardó.' : 'Error: ' + m); }
  };

  CBA.borrar = function (id) {
    if (!puedeBorrar()) return;
    const r = CBA.rows.find(x => String(x.id) === String(id)); if (!r) return;
    const activos = CBA.caja.movs.filter(m => !m.anulado && String(m.cba_tramite_id) === String(id)).length;
    if (activos) { toast('El trámite tiene ' + activos + ' movimiento(s) de plata activos: anulalos primero', 'warn'); return; }
    modal('🗑 Borrar trámite', `<div>Vas a borrar el trámite <b>${esc(r.dominio)}</b> · ${esc(r.tramite || '—')} · ${esc(r.comprador || '')} (ingreso ${fD(r.ingreso_oficina)}).<br><br>No se puede deshacer.</div>`,
      `<span class="meta"></span><button class="btn2" onclick="CBA.cerrar()">Volver</button><button class="btn2 pri" style="background:#b91c1c;border-color:#b91c1c" onclick="CBA.confirmarBorrar(${r.id})">Borrar</button>`);
  };
  CBA.confirmarBorrar = async function (id) {
    if (!puedeBorrar()) return;
    const r = CBA.rows.find(x => String(x.id) === String(id)); if (!r) return;
    bloquear(true); err('');
    const res = await SB.from('cba_tramites').delete().eq('id', id);
    if (res.error) { bloquear(false); return err('Error: ' + res.error.message); }
    if (typeof registrarHistorial === 'function') registrarHistorial('cba_tramites', id, [{ campo: 'borrado', ant: JSON.stringify(r), nuevo: null }]);
    cerrar(); toast('Trámite borrado', 'ok');
    CBA.modo = 'lista'; CBA.formId = null;
    await CBA.cargar(true);
  };

  // ══════════════════════════════════════════════════════════════
  // v3.9.62 — PLATA DE CADA TRÁMITE (SQL cba_caja.sql)
  // Cada ingreso / egreso es un movimiento de Caja y bancos (c2_movimientos) con cba_tramite_id y cba_concepto_id.
  // Lo cargan los usuarios de Córdoba. Los de Córdoba solo usan cuentas de efectivo; admin y claudionieva, cualquiera.
  // Los movimientos no se borran: se anulan con motivo (igual que en Caja). Aparecen en Contabilidad 2 → Trámites.
  // ══════════════════════════════════════════════════════════════
  CBA.caja = { ok: false, err: null, movs: [], conceptos: [], cuentas: [] };
  CBA.movForm = null;   // { tipo, concepto, monto } mientras se carga un movimiento
  const EF_NOMBRE = 'efectivo entregado';
  const escribeC2 = () => ME?.rol === 'admin' || ['admin', 'claudionieva'].includes(String(ME?.usr || '').toLowerCase());
  const cuentasMov = () => CBA.caja.cuentas.filter(c => c.activa && (escribeC2() || c.tipo === 'efectivo'));
  const ctaDef = () => { const l = cuentasMov(); const e = l.find(c => /c[oó]rdoba/i.test(c.nombre) && c.tipo === 'efectivo') || l.find(c => c.tipo === 'efectivo') || l[0]; return e ? e.id : ''; };
  const conc = id => CBA.caja.conceptos.find(c => String(c.id) === String(id));
  const cta = id => CBA.caja.cuentas.find(c => String(c.id) === String(id));
  const $c = v => { v = Math.round((v || 0) * 100) / 100; const d = Math.abs(v % 1) > 0.004 ? 2 : 0; return (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d }); };
  const movsDe = id => CBA.caja.movs.filter(m => String(m.cba_tramite_id) === String(id));
  const esEF = m => { const c = conc(m.cba_concepto_id); return !!c && c.tipo === 'ingreso' && c.nombre.trim().toLowerCase() === EF_NOMBRE; };

  async function cargarCaja() {
    const k = CBA.caja;
    try {
      const all = typeof _sbAll === 'function' ? _sbAll : (f => f());
      const [m, c, a] = await Promise.all([
        all(() => SB.from('c2_movimientos').select('id,fecha,tipo,cuenta_id,monto,detalle,creado_por,anulado,anulado_por,motivo_anulacion,cba_tramite_id,cba_concepto_id').not('cba_tramite_id', 'is', null).order('id')),
        SB.from('cba_conceptos').select('*').order('orden').order('nombre'),
        SB.from('c2_cuentas').select('id,nombre,tipo,fecha_inicio,activa').order('orden').order('id')
      ]);
      const e = m.error || c.error || a.error; if (e) throw e;
      k.movs = m.data || []; k.conceptos = c.data || []; k.cuentas = a.data || [];
      k.ok = true; k.err = null;
    } catch (e) {
      const t = String(e.message || e);
      k.ok = false; k.err = /does not exist|relation|schema cache|Could not find|cba_tramite_id|cba_concepto_id/i.test(t) ? 'faltaSQL' : t;
      console.warn('Córdoba caja:', t);
    }
  }
  CBA.cargarCaja = cargarCaja;
  // v3.9.125: presupuesto vinculado → "Contra el presupuesto" (arancel y sellados presupuestados vs. gastados)
  CBA.presup = CBA.presup || {};
  const PRES_CAMPOS = [['arancel_registro', 'Arancel de registro'], ['sellado_base', 'Sellado de base imponible'], ['sellado_prenda', 'Sellado de prenda']];
  function presupDe(r) {
    const id = r && r.presupuesto_id; if (!id) return null;
    const c = CBA.presup[id];
    if (c === undefined) {
      CBA.presup[id] = 'cargando';
      SB.from('presupuestos').select('id,fecha,total,arancel_registro,sellado_base,sellado_prenda,costos').eq('id', id).maybeSingle()
        .then(res => { CBA.presup[id] = res.error ? null : (res.data || null); pintarMovs(); }, () => { CBA.presup[id] = null; });
      return null;
    }
    return c && c !== 'cargando' ? c : null;
  }
  function presupHTML(r, act) {
    const P = presupDe(r); if (!P) return '';
    const campo = m => { const c = conc(m.cba_concepto_id); return c ? c.presup_campo || null : null; };
    const sumC = (tipo, k) => act.filter(m => m.tipo === tipo && campo(m) === k).reduce((s, m) => s + (num(m.monto) || 0), 0);
    let C = P.costos; try { if (typeof C === 'string') C = JSON.parse(C); } catch (e) { C = null; } C = C && typeof C === 'object' ? C : {};   // v3.9.130: ganancia guardada en el presupuesto
    const filas = PRES_CAMPOS.map(([k, n]) => {
      const pr = num(P[k]) || 0, g = sumC('egreso', k), q = pr - g;
      return `<tr><td>${n}</td><td class="n">${$c(pr)}</td><td class="n neg">${g ? $c(g) : '—'}</td><td class="n ${q < -0.5 ? 'neg' : 'pos'}" style="font-weight:800">${q < -0.5 ? 'te pasaste ' + $c(-q) : $c(q)}</td></tr>`;
    }).join('');
    const sinMarca = !CBA.caja.conceptos.some(c => c.presup_campo);
    return `<div class="cba-movf" style="margin:0 0 12px">
      <div class="cba-movf-t">📄 Contra el presupuesto del ${fD(P.fecha)}</div>
      ${sinMarca ? '<div class="cba-nota" style="background:#fef3c7">Para descontar los gastos de lo presupuestado hay que correr <b>presup_avance.sql</b> en Supabase.</div>' : ''}
      <table class="cba-mt"><thead><tr><th>Concepto</th><th class="n">Presupuestado</th><th class="n">Gastado</th><th class="n">Queda</th></tr></thead><tbody>${filas}
        <tr><td>Transferido por el cliente</td><td class="n">${$c(num(P.total) || 0)}</td><td class="n pos">${$c(sumC('ingreso', 'transferencia'))}</td><td></td></tr></tbody></table>
      ${C.ganancia != null ? `<div class="cba-nota" style="background:#ecfdf5;margin-top:8px">💰 <b>Ganancia según el presupuesto: ${$c(num(C.ganancia) || 0)}</b> <span class="cba-mini">(honorarios ${$c(num(C.honorarios) || 0)} + diferencia en formularios, certificaciones y legalizaciones)</span><br><span class="cba-mini">La ganancia real es el Resultado de abajo (lo que entró menos lo que pagaste) y es la que cuenta en Contabilidad.</span></div>` : ''}
      <div class="cba-mini" style="margin-top:6px">Cargá los pagos con el concepto <b>Aranceles del registro</b>, <b>Sellado de base imponible</b> o <b>Sellado de prenda</b> y se descuentan solos.</div>
    </div>`;
  }
  // redibuja solo el bloque de plata (no toca lo que se está escribiendo en el trámite)
  function pintarMovs() { const b = document.getElementById('cba-movs'); const r = CBA.rows.find(x => String(x.id) === String(CBA.formId)); if (b && r) b.innerHTML = movsHTML(r); }
  CBA.pintarMovs = pintarMovs;

  function movsHTML(r) {
    const k = CBA.caja;
    if (k.err === 'faltaSQL') return '<div class="cba-nota">⚠️ Para cargar la plata del trámite hay que correr <b>cba_caja.sql</b> en Supabase.</div>';
    if (!k.ok) return `<div class="cba-nota">No se pudieron cargar los movimientos: ${esc(k.err || '—')}</div>`;
    const ms = movsDe(r.id).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || a.id - b.id);
    const act = ms.filter(m => !m.anulado), anul = ms.length - act.length;
    const ing = act.filter(m => m.tipo === 'ingreso').reduce((s, m) => s + (num(m.monto) || 0), 0);
    const egr = act.filter(m => m.tipo === 'egreso').reduce((s, m) => s + (num(m.monto) || 0), 0);
    const efPend = !r.ef_no && !r.ef_cerrado && num(r.ef_monto) > 0 && !act.some(esEF);
    const pm = puedeEd('plata');   // v3.9.96
    const filas = ms.filter(m => !m.anulado || CBA._verAnul).map(m => {
      const c = conc(m.cba_concepto_id), a = cta(m.cuenta_id);
      const st = m.anulado ? ' style="opacity:.5;text-decoration:line-through"' : '';
      return `<tr${m.anulado ? ` title="Anulado por ${esc(m.anulado_por || '—')}: ${esc(m.motivo_anulacion || '')}"` : ''}>
        <td${st}>${fD(m.fecha)}</td><td${st}><b>${esc(c ? c.nombre : '—')}</b>${m.detalle ? `<div class="cba-mini">${esc(m.detalle)}</div>` : ''}${m.anulado ? `<div class="cba-mini">Anulado: ${esc(m.motivo_anulacion || '—')}</div>` : ''}</td>
        <td${st}>${esc(a ? a.nombre : '—')}</td>
        <td class="n pos"${st}>${m.tipo === 'ingreso' ? $c(num(m.monto)) : ''}</td><td class="n neg"${st}>${m.tipo === 'egreso' ? $c(num(m.monto)) : ''}</td>
        <td class="cba-mini">${esc(m.creado_por || '')}</td>
        <td style="text-align:right">${pm && !m.anulado ? `<button class="btn2" style="padding:3px 9px;font-size:12px" onclick="CBA.anularMov(${m.id})">Anular</button>` : ''}</td></tr>`;
    }).join('');
    const f = CBA.movForm;
    let form = '';
    if (f) {
      const cons = CBA.caja.conceptos.filter(c => c.tipo === f.tipo && c.activo);
      form = `<div class="cba-movf">
        <div class="cba-movf-t">${f.tipo === 'ingreso' ? '➕ Nuevo ingreso de plata' : '➖ Nuevo egreso de plata'}</div>
        <div class="g">
          <label>Concepto<select id="cba-m-con" onchange="CBA.sugerirMonto(this.value);var w=document.getElementById('cba-m-nw');w.style.display=this.value==='__nuevo'?'':'none';if(this.value==='__nuevo')document.getElementById('cba-m-nv').focus()">
            <option value="">— elegí —</option>${cons.map(c => `<option value="${c.id}"${String(f.concepto) === String(c.id) ? ' selected' : ''}>${esc(c.nombre)}</option>`).join('')}<option value="__nuevo">➕ Agregar nuevo…</option></select>
            <span id="cba-m-nw" style="display:none"><input id="cba-m-nv" placeholder="Nuevo concepto" style="margin-top:4px;width:100%"></span></label>
          <label>Monto<input type="text" inputmode="decimal" id="cba-m-monto" value="${f.monto ? Math.round(f.monto).toLocaleString('es-AR') : ''}" placeholder="$ 0"></label>
          <label>Fecha<input type="date" id="cba-m-fecha" value="${hoy()}" max="${hoy()}"></label>
          <label>Cuenta<select id="cba-m-cta">${cuentasMov().map(c => `<option value="${c.id}"${String(c.id) === String(ctaDef()) ? ' selected' : ''}>${esc(c.nombre)}</option>`).join('') || '<option value="">(no hay cuenta de efectivo)</option>'}</select></label>
          <label style="grid-column:span 2">Detalle (opcional)<input type="text" id="cba-m-det" placeholder="N° de recibo, observación…"></label>
        </div>
        <div class="err" id="cba-m-err"></div>
        <div class="ft" style="margin-top:10px;padding-top:0;border:none"><span class="meta">Queda como movimiento en Caja y bancos</span><button class="btn2" onclick="CBA.movForm=null;CBA.pintarMovs()">Cancelar</button><button class="btn2 pri" id="cba-m-ok" onclick="CBA.guardarMov(${r.id})">Guardar</button></div>
      </div>`;
    }
    return `${presupHTML(r, act)}
      <div class="cba-tot">
        <div><span>Ingresos</span><b class="pos">${$c(ing)}</b></div>
        <div><span>Egresos</span><b class="neg">${$c(egr)}</b></div>
        <div><span>Resultado</span><b class="${ing - egr < 0 ? 'neg' : 'pos'}">${$c(ing - egr)}</b></div>
      </div>
      ${efPend && pm && !f ? `<div class="cba-nota" style="background:#fef3c7">El trámite tiene <b>EF entregado ${$c(num(r.ef_monto))}</b> que todavía no entró en caja. <button class="btn2 pri" style="padding:4px 10px;font-size:12px;margin-left:6px" onclick="CBA.nuevoMov('ingreso',true)">Ingresar a caja</button> <button class="btn2" style="padding:4px 10px;font-size:12px;margin-left:4px" onclick="CBA.efNoCorresponde(${r.id})">No corresponde</button></div>` : ''}
      ${ms.length ? `<div style="overflow-x:auto"><table class="cba-mt"><thead><tr><th>Fecha</th><th>Concepto</th><th>Cuenta</th><th class="n">Ingreso</th><th class="n">Egreso</th><th>Cargó</th><th></th></tr></thead><tbody>${filas || '<tr><td colspan="7" class="cba-mini" style="text-align:center;padding:12px">Sin movimientos activos</td></tr>'}</tbody></table></div>` : '<div class="cba-mini" style="padding:6px 0 10px">Todavía no hay movimientos de plata en este trámite.</div>'}
      ${anul ? `<label class="cba-mini" style="display:flex;gap:6px;align-items:center;margin-top:6px;font-weight:600"><input type="checkbox"${CBA._verAnul ? ' checked' : ''} onchange="CBA._verAnul=this.checked;CBA.pintarMovs()"> ver anulados (${anul})</label>` : ''}
      ${form || (pm ? `<div style="display:flex;gap:8px;margin-top:12px"><button class="btn2 pri" onclick="CBA.nuevoMov('ingreso')">➕ Ingreso</button><button class="btn2" onclick="CBA.nuevoMov('egreso')">➖ Egreso</button></div>` : '')}`;
  }

  CBA.sugerirMonto = function (conId) {   // v3.9.125
    const r = CBA.rows.find(x => String(x.id) === String(CBA.formId)), P = presupDe(r), c = conc(conId), mi = document.getElementById('cba-m-monto');
    if (!P || !c || !c.presup_campo || !mi || mi.value || !PRES_CAMPOS.some(x => x[0] === c.presup_campo)) return;
    const g = movsDe(r.id).filter(m => !m.anulado && m.tipo === 'egreso' && (conc(m.cba_concepto_id) || {}).presup_campo === c.presup_campo).reduce((s, m) => s + (num(m.monto) || 0), 0);
    const q = (num(P[c.presup_campo]) || 0) - g; if (q > 0.5) mi.value = Math.round(q).toLocaleString('es-AR');
  };
  CBA.nuevoMov = function (tipo, ef) {
    if (!puedeEd('plata') || !CBA.caja.ok) return;
    if (!cuentasMov().length) { toast('No hay ninguna cuenta de efectivo activa en Caja y bancos', 'warn'); return; }
    const r = CBA.rows.find(x => String(x.id) === String(CBA.formId)); if (!r) return;
    const efc = CBA.caja.conceptos.find(c => c.tipo === 'ingreso' && c.nombre.trim().toLowerCase() === EF_NOMBRE);
    CBA.movForm = ef ? { tipo: 'ingreso', concepto: efc ? efc.id : '', monto: num(r.ef_monto) } : { tipo };
    pintarMovs();
    setTimeout(() => { const i = document.getElementById(ef ? 'cba-m-ok' : 'cba-m-con'); if (i) i.focus(); }, 30);
  };

  CBA.guardarMov = async function (tramiteId) {
    const f = CBA.movForm; if (!f) return;
    if (!puedeEd('plata')) { toast('Solo lectura: no tenés permiso para cargar plata', 'warn'); return; }   // v3.9.96
    const e2 = t => { const x = document.getElementById('cba-m-err'); if (x) { x.textContent = t; x.style.display = t ? 'block' : 'none'; } };
    const conV = v('cba-m-con'), nuevo = String(v('cba-m-nv') || '').trim().replace(/\s+/g, ' ');
    const monto = numIn(v('cba-m-monto')), fecha = v('cba-m-fecha'), ctaId = v('cba-m-cta'), det = String(v('cba-m-det') || '').trim();
    if (!conV) return e2('Elegí el concepto');
    if (conV === '__nuevo' && nuevo.length < 2) return e2('Escribí el nuevo concepto');
    if (!monto || monto <= 0) return e2('El monto tiene que ser mayor a cero');
    if (!fecha) return e2('Poné la fecha');
    if (fecha > hoy()) return e2('La fecha no puede ser futura');
    const c = cta(ctaId); if (!c) return e2('Elegí la cuenta');
    if (c.fecha_inicio && fecha < String(c.fecha_inicio).slice(0, 10)) return e2(`La cuenta ${c.nombre} arranca el ${fD(c.fecha_inicio)}: la fecha no puede ser anterior`);
    const btn = document.getElementById('cba-m-ok'); if (btn) btn.disabled = true; e2('');
    try {
      let con = conc(conV);
      if (conV === '__nuevo') {
        con = CBA.caja.conceptos.find(x => x.tipo === f.tipo && x.nombre.trim().toLowerCase() === nuevo.toLowerCase());
        if (con && !con.activo) { await SB.from('cba_conceptos').update({ activo: true }).eq('id', con.id); con.activo = true; }
        if (!con) {
          const orden = CBA.caja.conceptos.filter(x => x.tipo === f.tipo).reduce((m, x) => Math.max(m, x.orden || 0), 0) + 1;
          const rc = await SB.from('cba_conceptos').insert({ tipo: f.tipo, nombre: nuevo, orden, creado_por: quien() }).select().single();
          if (rc.error) throw rc.error;
          con = rc.data; CBA.caja.conceptos.push(con);
        }
      }
      const res = await SB.from('c2_movimientos').insert({ fecha, tipo: f.tipo, cuenta_id: Number(ctaId), monto, detalle: det || null, creado_por: quien(), cba_tramite_id: Number(tramiteId), cba_concepto_id: con.id }).select().single();
      if (res.error) throw res.error;
      const r = CBA.rows.find(x => String(x.id) === String(tramiteId));
      if (typeof registrarHistorial === 'function') registrarHistorial('cba_tramites', tramiteId, [{ campo: 'plata · ' + f.tipo, ant: null, nuevo: con.nombre + ' ' + monto + ' · ' + c.nombre }]);
      try { if (typeof _olyarNotify === 'function') _olyarNotify('cba'); } catch (e) {}
      CBA.movForm = null;
      toast((f.tipo === 'ingreso' ? 'Ingreso' : 'Egreso') + ' registrado en ' + c.nombre + ' ✓', 'ok');
      await cargarCaja(); pintarMovs();
    } catch (err) { if (btn) btn.disabled = false; e2('Error: ' + (err.message || err)); }
  };

  CBA.anularMov = function (id) {
    const m = CBA.caja.movs.find(x => String(x.id) === String(id)); if (!m || !puedeEd('plata')) return;
    const c = conc(m.cba_concepto_id);
    modal('Anular movimiento', `<div style="margin-bottom:10px">${fD(m.fecha)} · <b>${esc(c ? c.nombre : '—')}</b> · ${$c(num(m.monto))} (${m.tipo})</div>
      <label>Motivo (obligatorio)<input type="text" id="cba-a-mot" placeholder="Ej.: monto mal cargado"></label>
      <div class="cba-mini" style="margin-top:8px">El movimiento no se borra: deja de contar en el trámite y en el saldo de la cuenta.</div>`,
      `<span class="meta"></span><button class="btn2" onclick="CBA.cerrar()">Volver</button><button class="btn2 pri" style="background:#b91c1c;border-color:#b91c1c" onclick="CBA.confirmarAnularMov(${m.id})">Anular</button>`);
    setTimeout(() => { const i = document.getElementById('cba-a-mot'); if (i) i.focus(); }, 30);
  };
  CBA.confirmarAnularMov = async function (id) {
    const mot = String(v('cba-a-mot') || '').trim();
    if (mot.length < 3) return err('Escribí el motivo');
    const m = CBA.caja.movs.find(x => String(x.id) === String(id)); if (!m) return;
    const bm = b => document.querySelectorAll('#cba-modal .ft button').forEach(x => { x.disabled = b; });   // solo los de la ventanita
    bm(true); err('');
    const res = await SB.from('c2_movimientos').update({ anulado: true, anulado_por: quien(), anulado_at: new Date().toISOString(), motivo_anulacion: mot }).eq('id', id).eq('anulado', false);
    if (res.error) { bm(false); return err('Error: ' + res.error.message); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_movimientos', id, [{ campo: 'anulado', ant: 'false', nuevo: 'true · ' + mot }]);
    try { if (typeof _olyarNotify === 'function') _olyarNotify('cba'); } catch (e) {}
    cerrar(); toast('Movimiento anulado', 'ok');
    await cargarCaja(); pintarMovs();
  };

  // ══ v3.9.132: al cargar un NUEVO ingreso, ofrece el presupuesto que coincide (DNI, dominio o nombre) para dejarlo vinculado ══
  CBA.buscarPresup = async function () {
    const box = document.getElementById('cba-psug'); if (!box || CBA.formId) return;
    const dni = typeof _dniNorm === 'function' ? _dniNorm(v('cba-dni')) : '', dom = typeof _domSin0km === 'function' ? _domSin0km(v('cba-dominio')) : '';
    const pal = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().split(/[^A-Z]+/).filter(w => w.length > 1);
    const nom = pal(v('cba-comprador'));
    if (!dni && !dom && nom.length < 2) { box.innerHTML = ''; return; }
    try {
      if (!CBA._presLista || Date.now() - CBA._presLista.t > 60000) {
        const rs = await SB.from('presupuestos').select('id,numero,fecha,cliente,dni,dominio,total,estado,telefono').order('created_at', { ascending: false }).limit(400);
        if (rs.error) throw rs.error;
        const ru = await SB.from('cba_tramites').select('presupuesto_id').not('presupuesto_id', 'is', null);
        CBA._presLista = { t: Date.now(), l: rs.data || [], usados: new Set((ru.data || []).map(x => String(x.presupuesto_id))) };
      }
    } catch (e) { box.innerHTML = ''; return; }
    const P = CBA._presLista;
    const coinc = P.l.filter(p => !P.usados.has(String(p.id)) && p.estado !== 'Rechazado').map(p => {
      const why = [];
      if (dni && typeof _dniNorm === 'function' && _dniNorm(p.dni) === dni) why.push('mismo DNI');
      if (dom && typeof _domSin0km === 'function' && _domSin0km(p.dominio) === dom) why.push('mismo dominio');
      const c = pal(p.cliente); if (nom.length >= 2 && c.length >= 2 && (nom.every(w => c.includes(w)) || c.every(w => nom.includes(w)))) why.push('mismo nombre');
      return { p, why };
    }).filter(x => x.why.length).slice(0, 3);
    const sel = v('cba-presupuesto_id');
    box.innerHTML = coinc.length ? `<div class="cba-psug"><div style="font-weight:800;margin-bottom:6px">📄 Hay ${coinc.length === 1 ? 'un presupuesto' : coinc.length + ' presupuestos'} que coincide${coinc.length === 1 ? '' : 'n'}</div>
      ${coinc.map(({ p, why }) => `<label class="cba-psr"><input type="radio" name="cba-psel" value="${esc(p.id)}"${String(sel) === String(p.id) ? ' checked' : ''} onchange="CBA.elegirPresup('${esc(p.id)}')">
        <span><b>${esc(p.cliente || '—')}</b> · ${esc(p.dominio || 'sin dominio')} · ${$c(num(p.total) || 0)} <span class="cba-mini">${p.numero ? esc(p.numero) + ' · ' : ''}${fD(p.fecha)} · ${esc(p.estado || 'Pendiente')} · ${why.join(' y ')}</span></span></label>`).join('')}
      <label class="cba-psr"><input type="radio" name="cba-psel" value=""${sel ? '' : ' checked'} onchange="CBA.elegirPresup('')"><span>No vincular</span></label>
      <div class="cba-mini">Al guardar queda vinculado al trámite (sirve para ver lo presupuestado contra lo gastado).</div></div>` : '';
  };
  CBA.elegirPresup = function (id) {
    const h = document.getElementById('cba-presupuesto_id'); if (h) h.value = id || '';
    const p = id && CBA._presLista ? CBA._presLista.l.find(x => String(x.id) === String(id)) : null;
    if (p) {   // completa lo que esté vacío
      const set = (k, val) => { const e = document.getElementById('cba-' + k); if (e && !String(e.value).trim() && val) e.value = val; };
      set('comprador', p.cliente); set('dni', p.dni); set('telefono', p.telefono); set('dominio', p.dominio ? String(p.dominio).toUpperCase() : '');
    }
  };

  // ══ v3.9.132: 📲 AVISAR POR WHATSAPP — al cliente con el estado del trámite (mensaje editable) ══
  CBA.whatsapp = async function (id) {
    const r = CBA.rows.find(x => String(x.id) === String(id)); if (!r) return;
    let tel = r.telefono || '';
    if (!tel && r.presupuesto_id) { try { const rp = await SB.from('presupuestos').select('telefono').eq('id', r.presupuesto_id).maybeSingle(); tel = (rp.data && rp.data.telefono) || ''; } catch (e) {} }
    const nombre = String(r.comprador || '').trim().split(/\s+/).slice(-1)[0] || '';
    const nomP = nombre ? nombre.charAt(0) + nombre.slice(1).toLowerCase() : '';
    const qu = `el trámite de ${r.tramite ? r.tramite.toLowerCase() : 'registro'} del dominio ${r.dominio}`;
    const u = estadoDe(r);
    const cuerpo = r.entrega_doc_cliente || r.terminado ? `${qu} ya está terminado.`
      : r.retiro_doc ? `ya tenemos lista la documentación de ${qu}. Coordinamos para que la retires.`
      : r.ingreso_registro ? `${qu} ya ingresó al registro${r.registro ? ' (' + r.registro + ')' : ''}. Te avisamos cuando esté listo.`
      : u ? `${qu} está en marcha (último paso: ${u.estado.toLowerCase()}). Te avisamos cuando avance.`
      : `recibimos la documentación de ${qu}. Te avisamos cuando avance.`;
    const texto = `Hola${nomP ? ' ' + nomP : ''}! Te escribimos de LUKAYA!: ${cuerpo}`;
    CBA._waTel = tel;
    modal('📲 Avisar por WhatsApp', `<label>Mensaje<textarea id="cba-wa-txt" rows="5" style="width:100%;box-sizing:border-box">${esc(texto)}</textarea></label>
      <label style="margin-top:10px">WhatsApp del cliente<input type="tel" id="cba-wa-tel" value="${esc(tel)}" placeholder="Ej.: 351 1234567 (vacío = elegís el contacto en WhatsApp)"></label>
      ${!r.telefono && tel ? '<div class="cba-mini" style="margin-top:6px">El número viene del presupuesto vinculado.</div>' : ''}
      <label class="chk" style="margin-top:8px"><input type="checkbox" id="cba-wa-save"${r.telefono || !tel ? '' : ' checked'}> Guardar este número en el trámite</label>`,
      `<span class="meta"></span><button class="btn2" onclick="CBA.cerrar()">Cancelar</button><button class="btn2 pri" style="background:#25d366;border-color:#25d366" onclick="CBA.whatsappOk(${r.id})">Abrir WhatsApp</button>`);
  };
  CBA.whatsappOk = async function (id) {
    const txt = String(v('cba-wa-txt') || '').trim(), tel = String(v('cba-wa-tel') || '').trim();
    if (!txt) return err('Escribí el mensaje');
    const nro = tel ? (typeof presupTelWa === 'function' ? presupTelWa(tel) : tel.replace(/\D/g, '')) : '';
    window.open('https://wa.me/' + nro + '?text=' + encodeURIComponent(txt), '_blank');
    const r = CBA.rows.find(x => String(x.id) === String(id));
    if (tel && v('cba-wa-save') && r && r.telefono !== tel && puedeEd('tramites')) {
      const res = await SB.from('cba_tramites').update({ telefono: tel }).eq('id', id);
      if (!res.error) { r.telefono = tel; const i = document.getElementById('cba-telefono'); if (i && !i.value) i.value = tel; }
    }
    if (typeof registrarHistorial === 'function') registrarHistorial('cba_tramites', id, [{ campo: 'WhatsApp', ant: null, nuevo: (tel || 'contacto elegido') + ' · ' + txt.slice(0, 120) }]);
    cerrar();
  };

  // v3.9.100: botón "Ver presupuesto del trámite" (busca en Presupuestos por dominio; ver abrirPresupDesdeCba en index)
  const _marcarSucio = e => { if (e.target && e.target.closest && e.target.closest('#cba-datos')) CBA._sucio = true; };
  document.addEventListener('input', _marcarSucio); document.addEventListener('change', _marcarSucio);
  // v3.9.157: formularios usados y envíos a escribanía de este trámite
  CBA.formEsc = function (id) { const r = CBA.rows.find(x => String(x.id) === String(id)); if (!r) return; abrirFormEscOp('cordoba', r.id, [r.dominio, r.comprador, r.tramite].filter(Boolean).join(' · ')); };
  // v3.9.312: imagen de la liquidación para el cliente (la arma Contabilidad; acá solo se ve y se descarga)
  CBA.liqImagen = async function (id) {
    if (typeof cargarC2Script !== 'function') { toast('Actualizá la página (falta la versión nueva del sistema)', 'warn'); return; }
    toast('Armando la liquidación…', 'ok');
    let R; try { await cargarC2Script(); R = await window.C2.cbaLiqParaCba(id); } catch (e) { toast('No se pudo armar: ' + (e.message || e), 'er'); return; }
    if (!R.ok) { toast(R.motivo, 'warn'); return; }
    CBA._liqImg = R;
    modal('🖼️ Liquidación para el cliente', `<img src="${R.url}" alt="Liquidación" style="width:100%;max-width:560px;display:block;margin:0 auto;border:1px solid #e2e8f0;border-radius:6px">`,
      `<button class="btn2" onclick="CBA.cerrar()">Cerrar</button><button class="btn2 pri" onclick="CBA.liqBajar()">⬇️ Descargar imagen</button>`);
  };
  CBA.liqBajar = function () { const o = CBA._liqImg; if (!o) return; const a = document.createElement('a'); a.href = o.url; a.download = o.nom; document.body.appendChild(a); a.click(); a.remove(); };
  CBA.verPresupuesto = function (id, elegir) {
    const r = CBA.rows.find(x => String(x.id) === String(id)); if (!r) return;
    if (CBA._sucio) { toast('Tenés cambios sin guardar en el trámite: tocá Guardar primero (o Cancelar si no querés guardarlos).', 'warn'); return; }
    if (typeof abrirPresupDesdeCba !== 'function') { toast('Actualizá la página (falta la versión nueva del sistema)', 'warn'); return; }
    abrirPresupDesdeCba(r, !!elegir);
  };
  CBA.init = function () {
    if (!puede()) { toast('No tenés permisos para acceder a esta sección', 'warn'); return; }
    cerrar(); CBA.modo = 'lista'; CBA.formId = null; CBA.movForm = null; CBA.pag = 1;
    const pend = window._cbaAbrir; window._cbaAbrir = null;   // v3.9.62: trámite pedido desde Contabilidad 2 → Trámites
    CBA.render();
    CBA.cargar(CBA.cargado && CBA.ok).then(() => { if (pend && CBA.rows.some(x => String(x.id) === String(pend))) CBA.abrir(pend); });
  };
})();

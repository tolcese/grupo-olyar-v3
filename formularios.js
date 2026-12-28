// ════════════════════════════════════════════════════════════════════════════
// FORMULARIOS (v3.9.156) — stock de formularios registrales por producto (02 Auto, 08 Moto, TP…)
//  · Pedidos y llegadas: al llegar se carga el primer número y la cantidad → se crean los números correlativos.
//  · Usar: se eligen el producto y la cantidad (toma los próximos números disponibles) y para qué se usaron:
//    solicitud, sociedad, copia registral, empleado de banco, informe banco, trámite de Córdoba u otro.
//  · Historial con búsqueda por número, dominio o nombre; Excel.
//  · Los COSTOS no están acá: se cargan en Contabilidad → Formularios (solo contables; la base los protege).
// Tablas: form_productos, form_pedidos, form_unidades (SQL formularios.sql). Funciones: form_recibir, form_usar.
// Usa globales de index.html: SB, ME, toast, showV, _sbAll, hoyLocal, permNivel, canEdit
// ════════════════════════════════════════════════════════════════════════════
(function () {
  'use strict';
  const FRM = window.FRM = { ok: false, err: null, cargando: false, prod: [], ped: [], uni: [], tab: 'stock', modal: null,
    h: { q: '', prod: '', tipo: '', mes: '' }, pedVer: 'pend' };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hoy = () => (typeof hoyLocal === 'function' ? hoyLocal() : new Date().toISOString().slice(0, 10));
  const fD = v => { if (!v) return '—'; const p = String(v).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : v; };
  const nF = n => n === null || n === undefined || n === '' ? '—' : Number(n).toLocaleString('es-AR');
  const quien = () => ME?.nom || ME?.usr || '—';
  const TIPOS = [
    ['solicitud', '🚗', 'Solicitud'], ['sociedad', '🏢', 'Sociedad'], ['johndeere', '🚜', 'John Deere'], ['copia', '📄', 'Copia registral'],
    ['empleado', '🏦', 'Empleado de banco'], ['informe', '🧾', 'Informe banco'], ['cancelacion', '🔓', 'Cancelación de prenda'], ['restopais', '🗺️', 'Resto del País'], ['cordoba', '📍', 'Trámite Córdoba'], ['otro', '✏️', 'Otro'], ['venta', '🛒', 'Venta a un cliente']
  ];
  const tipoNom = t => (TIPOS.find(x => x[0] === t) || [, '', t || '—'])[2];
  const tipoMin = t => t === 'johndeere' ? 'John Deere' : tipoNom(t).toLowerCase();   // v3.9.180
  const tipoIc = t => (TIPOS.find(x => x[0] === t) || [, '•'])[1];
  FRM.puedeEditar = () => {
    if (!ME) return false;
    const n = typeof permNivel === 'function' ? permNivel('form.formularios') : null;
    return n === null ? (typeof canEdit !== 'function' || canEdit()) : n === 'editar';
  };

  // ── datos ──
  FRM.cargar = async function (silencio) {
    if (FRM.cargando) return; FRM.cargando = true;
    if (!silencio && !FRM.ok) FRM.render();
    try {
      const [p, d, u] = await Promise.all([
        SB.from('form_productos').select('*').order('orden'),
        _sbAll(() => SB.from('form_pedidos').select('*').order('id', { ascending: false })),
        _sbAll(() => SB.from('form_unidades').select('id,producto,numero,pedido_id,estado,uso_tipo,uso_ref,uso_desc,uso_fecha,uso_por,obs').order('producto').order('numero'))
      ]);
      const e = p.error || d.error || u.error;
      if (e) throw e;
      FRM.prod = p.data || []; FRM.ped = d.data || []; FRM.uni = u.data || []; FRM.ok = true; FRM.err = null;
      // v3.9.157: escribanías (si falta el SQL, la pestaña avisa y lo demás sigue andando)
      const [es, ac, en] = await Promise.all([SB.from('esc_escribanias').select('*').order('orden'), SB.from('esc_actos').select('*').order('escribania').order('orden').order('acto'),
        _sbAll(() => SB.from('esc_envios').select('*').order('fecha', { ascending: false }).order('id', { ascending: false }))]);
      const ee = es.error || ac.error || en.error;
      FRM.esc = ee ? { err: /esc_|schema cache|does not exist/i.test(ee.message || '') ? 'Falta correr escribania_formularios.sql en la base.' : ee.message } : { escs: es.data || [], actos: ac.data || [], env: en.data || [] };
    } catch (e) {
      FRM.err = /form_|relation|schema cache/i.test(e.message || '') ? 'Falta correr formularios.sql en la base.' : (e.message || String(e));
    }
    FRM.cargando = false; FRM.render();
  };
  FRM.init = function () { FRM.render(); FRM.cargar(); };

  // ── cálculos ──
  function resumen() {
    const mes = hoy().slice(0, 7), R = {};
    FRM.prod.forEach(p => R[p.codigo] = { p, disp: 0, usadoMes: 0, camino: 0, prox: null, rangos: [] });
    FRM.uni.forEach(u => {
      const r = R[u.producto]; if (!r) return;
      if (u.estado === 'disponible') { r.disp++; if (r.prox === null || u.numero < r.prox) r.prox = u.numero; }
      if (u.estado === 'usado' && String(u.uso_fecha || '').slice(0, 7) === mes) r.usadoMes++;
    });
    FRM.ped.forEach(x => { if (x.estado === 'pedido' && R[x.producto]) R[x.producto].camino += x.cantidad; });
    return R;
  }
  // disponibles de un producto, agrupados en rangos (12.345.601 – 12.345.650)
  function rangos(prod) {
    const ns = FRM.uni.filter(u => u.producto === prod && u.estado === 'disponible').map(u => Number(u.numero)).sort((a, b) => a - b);
    const out = []; let a = null, b = null;
    ns.forEach(n => { if (a === null) { a = b = n; } else if (n === b + 1) b = n; else { out.push([a, b]); a = b = n; } });
    if (a !== null) out.push([a, b]);
    return out;
  }
  const rangoTxt = (a, b) => a === b ? nF(a) : nF(a) + ' – ' + nF(b) + ' (' + (b - a + 1) + ')';

  // ── vistas ──
  FRM.ir = function (t) { FRM.tab = t; FRM.render(); };
  FRM.render = function () {
    FRM.renderEsc();   // v3.9.160: Escribanía es su propia pantalla
    const root = document.getElementById('v-formularios'); if (!root) { FRM.renderModal(); return; }
    const ed = FRM.puedeEditar();
    let body;
    if (FRM.err) body = `<div class="frm-card frm-err">⚠️ ${esc(FRM.err)}</div>`;
    else if (!FRM.ok) body = `<div class="frm-card" style="text-align:center;color:var(--muted);padding:50px">⏳ Cargando formularios…</div>`;
    else body = FRM.tab === 'pedidos' ? vPedidos(ed) : FRM.tab === 'hist' ? vHist(ed) : vStock(ed);
    const tab = (k, t) => `<button class="${FRM.tab === k ? 'on' : ''}" onclick="FRM.ir('${k}')">${t}</button>`;
    if (!document.getElementById('frm-css')) { const st = document.createElement('style'); st.id = 'frm-css'; st.textContent = CSS; document.head.appendChild(st); }
    root.innerHTML = `<div class="frm frmS">
      <div class="frm-head"><div><button class="frm-b chico" style="margin:0 0 8px" onclick="volverAlPanelPrincipal()">← Panel</button><div class="frm-tt">📄 Formularios</div><div class="frm-s">Stock, pedidos y para qué se usa cada número</div></div>
        <div class="frm-acc">${ed && FRM.ok ? `<button class="frm-b pri" onclick="FRM.abrirUsar()">✍️ Usar formularios</button><button class="frm-b" onclick="FRM.abrirPedido()">📦 Nuevo pedido</button>` : ''}<button class="frm-b" onclick="FRM.cargar()">🔄</button></div></div>
      <div class="frm-tabs">${tab('stock', '📊 Stock')}${tab('pedidos', '📦 Pedidos y llegadas')}${tab('hist', '🗂 Uso e historial')}</div>
      ${body}</div>`;
    FRM.renderModal();
  };
  // la ventana va aparte (se puede abrir desde Córdoba, Copias, Sociedades o una solicitud sin estar en Formularios)
  FRM.renderModal = function () {
    if (!document.getElementById('frm-css')) { const st = document.createElement('style'); st.id = 'frm-css'; st.textContent = CSS; document.head.appendChild(st); }
    let m = document.getElementById('frm-mod-root');
    if (!m) { m = document.createElement('div'); m.id = 'frm-mod-root'; m.className = 'frmS'; document.body.appendChild(m); }
    m.innerHTML = FRM.modal ? `<div class="frm-ov" onclick="if(event.target===this)FRM.cerrar()"><div class="frm-mod">${FRM.modal}</div></div>` : '';
  };

  // v3.9.276: stock con numeraciones en la primera hoja (antes estaban en las hojas 2 y 3) + PDF para imprimir
  const rgTxt = (a, b) => a === b ? String(a) : a + ' al ' + b;
  function filasStock() {
    const R = resumen();
    return FRM.prod.filter(p => p.activo !== false).map(p => { const r = R[p.codigo], rg = rangos(p.codigo); return { cod: p.codigo, disp: r.disp, camino: r.camino, min: p.minimo || 0, rg, txt: rg.map(([a, b]) => rgTxt(a, b) + (b > a ? ' (' + (b - a + 1) + ')' : '')).join(' · ') }; });
  }
  FRM.excelStock = async function () {
    try {
      if (!window.XLSX) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      const wb = XLSX.utils.book_new(), F = filasStock();
      const stock = [['Producto', 'Quedan', 'Numeraciones que quedan', 'En camino', 'Mínimo']];
      F.forEach(f => stock.push([f.cod, f.disp, f.txt || '—', f.camino, f.min]));
      const tramos = [['Producto', 'Desde', 'Hasta', 'Cantidad']];
      F.forEach(f => f.rg.forEach(([a, b]) => tramos.push([f.cod, a, b, b - a + 1])));
      const detalle = [['Producto', 'Número disponible']];
      F.forEach(f => libresDe(f.cod).forEach(n => detalle.push([f.cod, n])));
      function hoja(nombre, filas, cols) {
        const ws = XLSX.utils.aoa_to_sheet(filas);
        ws['!cols'] = cols.map(w => ({ wch: w }));
        if (filas.length > 1) ws['!autofilter'] = { ref: ws['!ref'] };
        XLSX.utils.book_append_sheet(wb, ws, nombre);
      }
      hoja('Stock', stock, [16, 9, 70, 11, 9]);
      hoja('Rangos', tramos, [16, 14, 14, 10]);
      hoja('Uno por uno', detalle, [16, 18]);
      XLSX.writeFile(wb, 'Formularios_Stock_' + hoy() + '.xlsx');
    } catch (e) { toast('No se pudo armar el Excel: ' + (e.message || e), 'er'); }
  };
  FRM.pdfStock = function () {
    const F = filasStock(), e = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
    const tot = F.reduce((s, f) => s + f.disp, 0);
    const css = `body{font-family:Arial,sans-serif;color:#1c1917;padding:18px;font-size:12px}h1{font-size:20px;margin:0}.sub{color:#57534e;margin:3px 0 14px}
      table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #e7e5e4;padding:6px;text-align:left;vertical-align:top}th{font-size:10px;text-transform:uppercase;color:#78716c}.n{text-align:right;white-space:nowrap}.rg{line-height:1.6}.cero{color:#b91c1c;font-weight:700}
      @media print{@page{size:A4;margin:1.4cm}body{padding:0}tr{page-break-inside:avoid}}`;
    const html = `<html><head><title>Stock de formularios ${fD(hoy())}</title><style>${css}</style></head><body>
      <h1>📄 Stock de formularios</h1><div class="sub">Al ${fD(hoy())} · ${tot} disponibles en total</div>
      <table><thead><tr><th>Producto</th><th class="n">Quedan</th><th>Numeraciones que quedan</th><th class="n">En camino</th></tr></thead><tbody>
      ${F.map(f => `<tr><td><b>${e(f.cod)}</b></td><td class="n${f.disp ? '' : ' cero'}">${f.disp}</td><td class="rg">${f.rg.length ? f.rg.map(([a, b]) => e(rgTxt(nF(a), nF(b))) + (b > a ? ' <span style="color:#78716c">(' + (b - a + 1) + ')</span>' : '')).join('<br>') : '<span class="cero">Sin stock</span>'}</td><td class="n">${f.camino || ''}</td></tr>`).join('')}
      </tbody></table></body></html>`;
    const win = window.open('', '_blank', 'width=900,height=1000');
    if (!win) return toast('El navegador bloqueó la ventana: permití ventanas emergentes', 'er');
    win.document.write(html); win.document.close(); win.focus(); setTimeout(() => win.print(), 300);
  };

  function vStock(ed) {
    const R = resumen(), L = FRM.prod.filter(p => p.activo !== false).map(p => R[p.codigo]);
    const tot = L.reduce((t, r) => ({ disp: t.disp + r.disp, usadoMes: t.usadoMes + r.usadoMes, camino: t.camino + r.camino }), { disp: 0, usadoMes: 0, camino: 0 });
    const sin = L.filter(r => !r.disp).length, bajos = L.filter(r => r.disp && r.p.minimo && r.disp <= r.p.minimo).length;
    const estado = r => !r.disp ? `<span class="frm-chip rojo">Sin stock</span>` : r.p.minimo && r.disp <= r.p.minimo ? `<span class="frm-chip amar">Bajo</span>` : `<span class="frm-chip verde">OK</span>`;
    return `<div class="frm-kpis">
        <div class="frm-kpi"><span>Disponibles</span><b>${nF(tot.disp)}</b></div>
        <div class="frm-kpi"><span>Pedidos en camino</span><b>${nF(tot.camino)}</b></div>
        <div class="frm-kpi"><span>Usados este mes</span><b>${nF(tot.usadoMes)}</b></div>
        <div class="frm-kpi ${sin ? 'mal' : ''}"><span>Productos sin stock</span><b>${sin}</b>${bajos ? `<small>${bajos} con stock bajo</small>` : ''}</div>
      </div>
      <div class="frm-card"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><div class="frm-ct">Stock por producto</div><div style="display:flex;gap:8px;flex-wrap:wrap"><button data-dl="1" class="frm-b chico pri" onclick="FRM.excelStock()">↓ Descargar stock con números (.xlsx)</button><button data-dl="1" class="frm-b chico" onclick="FRM.pdfStock()">🖨️ PDF con números</button>${ed ? '<button class="frm-b chico" onclick="FRM.abrirProductos()">🗂 Productos: agregar o quitar</button>' : ''}</div></div><div class="frm-sub">Tocá un producto para ver qué números quedan. “Mín.”: cuando el stock llega a ese número, se marca como bajo.</div>
      <table class="frm-t frm-st"><thead><tr><th>Producto</th><th class="n">Quedan</th><th class="n">En camino</th><th class="n">Usados<br>(mes)</th><th class="n">Mín.</th><th>Estado</th>${ed ? '<th></th>' : ''}</tr></thead><tbody>
      ${L.map(r => `<tr class="frm-clic" onclick="FRM.verProd('${esc(r.p.codigo)}')" title="Ver qué números quedan"><td><b style="color:var(--blue)">${esc(r.p.codigo)}</b>${r.prox === null ? '' : `<div class="frm-mini">próx. ${nF(r.prox)}</div>`}</td><td class="n"><b>${nF(r.disp)}</b></td><td class="n">${r.camino ? nF(r.camino) : '—'}</td><td class="n">${r.usadoMes || '—'}</td>
        <td class="n" onclick="event.stopPropagation()">${ed ? `<input class="frm-min" type="number" min="0" value="${r.p.minimo || 0}" onchange="FRM.minimo('${esc(r.p.codigo)}',this.value)">` : (r.p.minimo || '—')}</td><td>${estado(r)}</td>
        ${ed ? `<td class="n frm-acc2" onclick="event.stopPropagation()">${r.disp ? `<button class="frm-b chico" onclick="FRM.abrirUsar('${esc(r.p.codigo)}')">Usar</button>` : ''}<button class="frm-b chico" onclick="FRM.abrirPedido('${esc(r.p.codigo)}')">Pedir</button>${r.disp ? `<button class="frm-b chico" title="Sacar números del stock (cargados por error, perdidos…)" onclick="FRM.abrirQuitar('${esc(r.p.codigo)}')">Quitar</button>` : ''}</td>` : ''}</tr>`).join('')}
      <tr class="tot"><td>Total</td><td class="n">${nF(tot.disp)}</td><td class="n">${nF(tot.camino)}</td><td class="n">${nF(tot.usadoMes)}</td><td colspan="${ed ? 3 : 2}"></td></tr>
      </tbody></table><div class="frm-pie"><button data-dl="1" class="frm-b" onclick="FRM.pdfStock()">🖨️ PDF con números</button><button data-dl="1" class="frm-b" onclick="FRM.excelStock()">↓ Descargar stock con números (.xlsx)</button></div></div>`;
  }
  FRM.verProd = function (cod) {
    const rs = rangos(cod), us = FRM.uni.filter(u => u.producto === cod && u.estado !== 'disponible').sort((a, b) => String(b.uso_fecha || '').localeCompare(String(a.uso_fecha || '')) || b.numero - a.numero).slice(0, 15);
    const nq = rs.reduce((t, [a, b]) => t + (b - a + 1), 0);
    FRM.modal = `<div class="frm-mt">📄 ${esc(cod)} · ${nq ? 'quedan <b>' + nF(nq) + '</b>' : 'no queda ninguno'}</div>
      <div class="frm-ct" style="margin-top:6px">Números que quedan</div>
      ${rs.length ? `<div class="frm-rangos">${rs.map(([a, b]) => `<span>${rangoTxt(a, b)}</span>`).join('')}</div>` : '<div class="frm-sub">No queda ninguno.</div>'}
      ${FRM.puedeEditar() && FRM.uni.some(u => u.producto === cod) ? `<button class="frm-b chico" style="margin-top:8px" onclick="FRM.abrirMover('${esc(cod)}')">✏️ Pasar números a otro producto</button>` : ''}${FRM.puedeEditar() && nq ? `<button class="frm-b chico" style="margin-top:8px" onclick="FRM.abrirQuitar('${esc(cod)}')">🗑 Quitar del stock</button>` : ''}
      <div class="frm-ct" style="margin-top:14px">Últimos usados</div>
      ${us.length ? `<table class="frm-t"><tbody>${us.map(u => `<tr><td class="n">${nF(u.numero)}</td><td>${fD(u.uso_fecha)}</td><td>${u.estado === 'anulado' ? '<span class="frm-chip rojo">Anulado</span>' : tipoIc(u.uso_tipo) + ' ' + esc(tipoNom(u.uso_tipo))}</td><td>${esc(u.uso_desc || u.obs || '')}</td></tr>`).join('')}</tbody></table>` : '<div class="frm-sub">Todavía no se usó ninguno.</div>'}
      <div class="frm-pie"><button class="frm-b" onclick="FRM.cerrar()">Cerrar</button></div>`;
    FRM.render();
  };
  // ── v3.9.171: pasar formularios cargados en el producto equivocado (ej.: se cargaron como 02 Moto y eran 02 Auto) ──
  FRM.abrirMover = function (cod, pedId) {
    const ped = pedId ? FRM.ped.find(x => x.id === pedId) : null;
    const us = FRM.uni.filter(u => u.producto === cod && (!ped || u.pedido_id === ped.id)).map(u => Number(u.numero)).sort((a, b) => a - b);
    FRM.mv = { cod, pedId: ped ? ped.id : null };
    const otros = FRM.prod.filter(p => p.codigo !== cod && p.activo !== false);
    FRM.modal = `<div class="frm-mt">✏️ Pasar formularios de <b>${esc(cod)}</b> a otro producto</div>
      <div class="frm-sub">${ped ? (ped.estado === 'pedido' ? 'Pedido en camino de ' + nF(ped.cantidad) + ': se cambia el producto del pedido.' : 'Llegada del ' + fD(ped.fecha_recibido) + ' · números ' + rangoTxt(Number(ped.nro_desde), Number(ped.nro_hasta)) + '. Se pasan todos los números de esta llegada.') : 'Elegí desde qué número hasta cuál. Se pasan con lo que tengan cargado (disponibles, usados o anulados).'}</div>
      <div class="frm-grid">
        <label>Pasar a<select id="fm-dest">${otros.map(p => `<option>${esc(p.codigo)}</option>`).join('')}</select></label>
        ${ped ? '' : `<label>Desde el número<input id="fm-d" inputmode="numeric" value="${us.length ? us[0] : ''}"></label><label>Hasta el número<input id="fm-h" inputmode="numeric" value="${us.length ? us[us.length - 1] : ''}"></label>`}
      </div>
      <div class="frm-pie"><button class="frm-b" onclick="FRM.cerrar()">Cancelar</button><button class="frm-b pri" onclick="FRM.mover()">Pasar</button></div>`;
    FRM.render();
  };
  FRM.mover = async function () {
    const mv = FRM.mv; if (!mv) return;
    const dest = document.getElementById('fm-dest')?.value; if (!dest) { toast('Elegí el producto', 'warn'); return; }
    const ped = mv.pedId ? FRM.ped.find(x => x.id === mv.pedId) : null;
    let us;
    if (ped) us = FRM.uni.filter(u => u.pedido_id === ped.id && u.producto === mv.cod);
    else {
      const d = parseInt(String(document.getElementById('fm-d')?.value || '').replace(/\D/g, ''), 10), h = parseInt(String(document.getElementById('fm-h')?.value || '').replace(/\D/g, ''), 10);
      if (!(d >= 0) || !(h >= d)) { toast('Revisá desde y hasta', 'warn'); return; }
      us = FRM.uni.filter(u => u.producto === mv.cod && Number(u.numero) >= d && Number(u.numero) <= h);
    }
    if (!us.length && !(ped && ped.estado === 'pedido')) { toast('No hay números de ' + mv.cod + ' en ese rango', 'warn'); return; }
    const choca = us.filter(u => FRM.uni.some(o => o.producto === dest && Number(o.numero) === Number(u.numero)));
    if (choca.length) { toast(`Ya existe${choca.length > 1 ? 'n' : ''} en ${dest}: ${choca.slice(0, 5).map(u => nF(u.numero)).join(', ')}${choca.length > 5 ? '…' : ''}`, 'er'); return; }
    if (!confirm(`¿Pasar ${us.length ? us.length + ' formulario' + (us.length !== 1 ? 's' : '') : 'el pedido'} de ${mv.cod} a ${dest}?`)) return;
    if (us.length) {
      const r = await SB.from('form_unidades').update({ producto: dest, updated_at: new Date().toISOString() }).in('id', us.map(u => u.id));
      if (r.error) { toast('Error: ' + r.error.message, 'er'); return; }
    }
    // los pedidos que quedaron enteros en el producto nuevo también pasan
    const peds = ped ? [ped.id] : [...new Set(us.map(u => u.pedido_id).filter(Boolean))].filter(id => FRM.uni.filter(u => u.pedido_id === id).every(u => us.includes(u) || u.producto === dest));
    if (peds.length) {
      const r = await SB.from('form_pedidos').update({ producto: dest, updated_at: new Date().toISOString() }).in('id', peds);
      if (r.error) toast('Los números pasaron, pero el pedido no: ' + r.error.message, 'warn');
    }
    if (typeof registrarHistorial === 'function') registrarHistorial('form_unidades', us.length ? us[0].id : mv.pedId, [{ campo: 'Formularios · cambio de producto', ant: mv.cod, nuevo: dest + ' · ' + (us.length ? us.length + ' número(s): ' + rangoTxt(Math.min(...us.map(u => Number(u.numero))), Math.max(...us.map(u => Number(u.numero)))) : 'pedido en camino') }]);
    toast(`Pasado${us.length !== 1 ? 's' : ''} a ${dest} ✓`, 'ok'); FRM.mv = null; FRM.modal = null; await FRM.cargar(true);
  };

  // ── v3.9.173: QUITAR DEL STOCK (números cargados por error, perdidos, devueltos…). Solo los disponibles: los usados y anulados quedan. ──
  FRM.abrirQuitar = function (cod, pedId) {
    const ped = pedId ? FRM.ped.find(x => x.id === pedId) : null;
    const ns = FRM.uni.filter(u => u.producto === cod && u.estado === 'disponible' && (!ped || u.pedido_id === ped.id)).map(u => Number(u.numero)).sort((a, b) => a - b);
    if (!ns.length) { toast('No hay números disponibles para quitar', 'warn'); return; }
    FRM.qt = { cod, pedId: ped ? ped.id : null };
    FRM.modal = `<div class="frm-mt">🗑 Quitar del stock · <b>${esc(cod)}</b></div>
      <div class="frm-sub">Se borran del stock los números <b>disponibles</b> del rango${ped ? ' de la llegada del ' + fD(ped.fecha_recibido) : ''}. Los usados o anulados no se tocan. Quedan en el historial de cambios con el motivo.</div>
      <div class="frm-rangos" style="margin:8px 0">${rangos(cod).filter(([a, b]) => !ped || ns.some(n => n >= a && n <= b)).map(([a, b]) => `<span>${rangoTxt(a, b)}</span>`).join('')}</div>
      <div class="frm-grid">
        <label>Desde el número<input id="fq-d" inputmode="numeric" value="${ns[0]}" oninput="FRM.qtPrev()"></label>
        <label>Hasta el número<input id="fq-h" inputmode="numeric" value="${ns[ns.length - 1]}" oninput="FRM.qtPrev()"></label>
      </div>
      <div id="fq-prev" class="frm-prev">Se quitan ${ns.length} formulario${ns.length !== 1 ? 's' : ''}</div>
      <label class="frm-full">Motivo *<input id="fq-mot" placeholder="Ej: cargados por error, perdidos, devueltos al registro"></label>
      <div class="frm-pie"><button class="frm-b" onclick="FRM.cerrar()">Cancelar</button><button class="frm-b" style="background:#b91c1c;border-color:#b91c1c;color:#fff" onclick="FRM.quitar()">Quitar del stock</button></div>`;
    FRM.render();
  };
  const qtSel = () => {
    const q = FRM.qt; if (!q) return [];
    const d = parseInt(String(document.getElementById('fq-d')?.value || '').replace(/\D/g, ''), 10), h = parseInt(String(document.getElementById('fq-h')?.value || '').replace(/\D/g, ''), 10);
    if (!(d >= 0) || !(h >= d)) return null;
    return FRM.uni.filter(u => u.producto === q.cod && u.estado === 'disponible' && (!q.pedId || u.pedido_id === q.pedId) && Number(u.numero) >= d && Number(u.numero) <= h);
  };
  FRM.qtPrev = function () { const L = qtSel(), e = document.getElementById('fq-prev'); if (e) e.innerHTML = L === null ? '<span style="color:#b91c1c">Revisá desde y hasta</span>' : `Se quitan ${L.length} formulario${L.length !== 1 ? 's' : ''}`; };
  FRM.quitar = async function () {
    const q = FRM.qt; if (!q) return;
    const L = qtSel(), mot = String(document.getElementById('fq-mot')?.value || '').trim();
    if (L === null) { toast('Revisá desde y hasta', 'warn'); return; }
    if (!L.length) { toast('No hay números disponibles en ese rango', 'warn'); return; }
    if (mot.length < 3) { toast('Escribí el motivo', 'warn'); return; }
    const nums = L.map(u => Number(u.numero)).sort((a, b) => a - b), rg = rangoTxt(nums[0], nums[nums.length - 1]);
    if (!confirm(`¿Quitar del stock ${L.length} formulario${L.length !== 1 ? 's' : ''} de ${q.cod} (${rg})? No se puede deshacer.`)) return;
    const r = await SB.from('form_unidades').delete().in('id', L.map(u => u.id)).eq('estado', 'disponible');
    if (r.error) { toast('Error: ' + r.error.message, 'er'); return; }
    // las llegadas quedan con la cantidad que de verdad les queda
    const peds = [...new Set(L.map(u => u.pedido_id).filter(Boolean))];
    for (const id of peds) {
      const quedan = FRM.uni.filter(u => u.pedido_id === id && !L.includes(u)).length;
      await SB.from('form_pedidos').update({ cant_recibida: quedan, obs: [FRM.ped.find(x => x.id === id)?.obs, `Quitados ${L.filter(u => u.pedido_id === id).length} del stock (${mot})`].filter(Boolean).join(' · '), updated_at: new Date().toISOString() }).eq('id', id);
    }
    if (typeof registrarHistorial === 'function') registrarHistorial('form_unidades', L[0].id, [{ campo: 'Formularios · quitados del stock', ant: q.cod + ' ' + rg + ' (' + L.length + ')', nuevo: 'motivo: ' + mot }]);
    toast(`Quitado${L.length !== 1 ? 's' : ''} ${L.length} de ${q.cod} ✓`, 'ok'); FRM.qt = null; FRM.modal = null; await FRM.cargar(true);
  };

  // ── v3.9.171: lista de productos (agregar, renombrar, ocultar o quitar) ──
  FRM.abrirProductos = function () {
    const n = cod => FRM.uni.filter(u => u.producto === cod).length + FRM.ped.filter(x => x.producto === cod).length;
    const L = FRM.prod.slice().sort((a, b) => (a.orden || 0) - (b.orden || 0));
    FRM.modal = `<div class="frm-mt">🗂 Productos de formularios</div>
      <div class="frm-sub">Los que se muestran en Stock y para usar. Podés agregar, cambiarle el nombre, ocultar o quitar. Si un producto ya tiene formularios o pedidos, no se borra: se oculta y queda en el historial.</div>
      <div class="frm-fil" style="margin:8px 0"><input id="fpr-n" placeholder="Nuevo producto. Ej: 59U Mica" onkeydown="if(event.key==='Enter')FRM.prodAgregar()"><button class="frm-b pri" onclick="FRM.prodAgregar()">＋ Agregar</button></div>
      <div style="max-height:52vh;overflow:auto"><table class="frm-t"><thead><tr><th>Producto</th><th class="n">Cargados</th><th>Se muestra</th><th></th></tr></thead><tbody>
      ${L.map(p => `<tr${p.activo === false ? ' style="opacity:.55"' : ''}><td><input class="frm-min" style="width:130px;text-align:left" value="${esc(p.codigo)}" onchange="FRM.prodRenombrar('${esc(p.codigo)}',this.value)" title="Cambiar el nombre"></td>
        <td class="n">${n(p.codigo) || '—'}</td>
        <td><label style="display:flex;gap:6px;align-items:center"><input type="checkbox"${p.activo !== false ? ' checked' : ''} onchange="FRM.prodActivo('${esc(p.codigo)}',this.checked)"> ${p.activo !== false ? 'Sí' : 'Oculto'}</label></td>
        <td class="n">${n(p.codigo) ? '' : `<button class="frm-b chico" title="Borrar de la lista" onclick="FRM.prodQuitar('${esc(p.codigo)}')">🗑 Quitar</button>`}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="frm-pie"><button class="frm-b" onclick="FRM.cerrar()">Cerrar</button></div>`;
    FRM.render();
  };
  FRM.prodAgregar = async function () {
    const cod = String(document.getElementById('fpr-n')?.value || '').trim().replace(/\s+/g, ' ');
    if (!cod) { toast('Escribí el nombre del producto', 'warn'); return; }
    if (FRM.prod.some(p => p.codigo.toLowerCase() === cod.toLowerCase())) { toast('Ya existe ' + cod, 'warn'); return; }
    const orden = Math.max(0, ...FRM.prod.map(p => p.orden || 0)) + 1;
    const { error } = await SB.from('form_productos').insert({ codigo: cod, orden, activo: true, minimo: 0 });
    if (error) { toast('Error: ' + error.message, 'er'); return; }
    toast('Agregado ' + cod + ' ✓', 'ok'); await FRM.cargar(true); FRM.abrirProductos();
  };
  FRM.prodRenombrar = async function (cod, v) {
    const nuevo = String(v || '').trim().replace(/\s+/g, ' ');
    if (!nuevo || nuevo === cod) return FRM.abrirProductos();
    if (FRM.prod.some(p => p.codigo !== cod && p.codigo.toLowerCase() === nuevo.toLowerCase())) { toast('Ya existe ' + nuevo, 'warn'); return FRM.abrirProductos(); }
    if (!confirm(`¿Cambiar el nombre de ${cod} a ${nuevo}? Se cambia también en su stock, pedidos y precios.`)) return FRM.abrirProductos();
    const { error } = await SB.from('form_productos').update({ codigo: nuevo }).eq('codigo', cod);
    if (error) { toast('Error: ' + error.message, 'er'); return FRM.abrirProductos(); }
    toast('Ahora se llama ' + nuevo + ' ✓', 'ok'); await FRM.cargar(true); FRM.abrirProductos();
  };
  FRM.prodActivo = async function (cod, si) {
    const { error } = await SB.from('form_productos').update({ activo: !!si }).eq('codigo', cod);
    if (error) { toast('Error: ' + error.message, 'er'); return; }
    const p = FRM.prod.find(x => x.codigo === cod); if (p) p.activo = !!si; FRM.abrirProductos();
  };
  FRM.prodQuitar = async function (cod) {
    if (FRM.uni.some(u => u.producto === cod) || FRM.ped.some(x => x.producto === cod)) { toast('Tiene formularios o pedidos: ocultalo en vez de quitarlo', 'warn'); return; }
    if (!confirm('¿Quitar ' + cod + ' de la lista?')) return;
    const { error } = await SB.from('form_productos').delete().eq('codigo', cod);
    if (error) { toast(/foreign key|violates/i.test(error.message) ? 'Tiene datos cargados (precios o historial): ocultalo en vez de quitarlo' : 'Error: ' + error.message, 'er'); return; }
    toast('Quitado ' + cod, 'ok'); await FRM.cargar(true); FRM.abrirProductos();
  };
  FRM.minimo = async function (cod, v) {
    const n = Math.max(0, parseInt(v, 10) || 0);
    const { error } = await SB.from('form_productos').update({ minimo: n }).eq('codigo', cod);
    if (error) { toast('Error: ' + error.message, 'er'); return; }
    const p = FRM.prod.find(x => x.codigo === cod); if (p) p.minimo = n; FRM.render();
  };

  function vPedidos(ed) {
    let L = FRM.ped; if (FRM.pedVer === 'pend') L = L.filter(x => x.estado === 'pedido'); else if (FRM.pedVer === 'rec') L = L.filter(x => x.estado === 'recibido');
    const est = x => x.estado === 'pedido' ? '<span class="frm-chip amar">Pedido · en camino</span>' : x.estado === 'recibido' ? '<span class="frm-chip verde">Recibido</span>' : '<span class="frm-chip gris">Cancelado</span>';
    const f = (k, t) => `<button class="${FRM.pedVer === k ? 'on' : ''}" onclick="FRM.pedVer='${k}';FRM.render()">${t}</button>`;
    const pend = FRM.ped.filter(x => x.estado === 'pedido').length;
    return `<div class="frm-card"><div class="frm-ct">Pedidos</div><div class="frm-sub">Cuando llega un pedido tocá <b>📦 Llegó</b> y cargá el primer número: el sistema arma todos los números correlativos. Si llegaron formularios sin pedido, usá “Cargar llegada sin pedido”.</div>
      <div class="frm-fil"><div class="frm-seg">${f('pend', 'En camino (' + pend + ')')}${f('rec', 'Recibidos')}${f('todos', 'Todos')}</div>${ed ? '<button class="frm-b" onclick="FRM.abrirPedido(null,true)">＋ Cargar llegada sin pedido</button>' : ''}</div>
      <div style="overflow-x:auto"><table class="frm-t"><thead><tr><th>Pedido</th><th>Producto</th><th class="n">Cantidad</th><th>Estado</th><th>Llegó</th><th>Números</th><th>Nota</th><th></th></tr></thead><tbody>
      ${L.map(x => `<tr><td>${fD(x.fecha_pedido)}<div class="frm-gr">${esc(x.creado_por || '')}</div></td><td><b>${esc(x.producto)}</b></td><td class="n">${nF(x.estado === 'recibido' ? x.cant_recibida : x.cantidad)}${x.estado === 'recibido' && x.cant_recibida !== x.cantidad ? `<div class="frm-gr">pedidos ${x.cantidad}</div>` : ''}</td><td>${est(x)}</td>
        <td>${x.fecha_recibido ? fD(x.fecha_recibido) + `<div class="frm-gr">${esc(x.recibido_por || '')}</div>` : '—'}</td><td>${x.nro_desde ? rangoTxt(Number(x.nro_desde), Number(x.nro_hasta)) : '—'}</td><td>${esc(x.obs || '')}</td>
        <td class="n" style="white-space:nowrap">${ed && x.estado === 'pedido' ? `<button class="frm-b chico pri" onclick="FRM.abrirLlego(${x.id})">📦 Llegó</button><button class="frm-b chico" onclick="FRM.cancelarPedido(${x.id})">Cancelar</button>` : ''}${ed && x.estado !== 'cancelado' ? `<button class="frm-b chico" title="Se cargó en el producto equivocado: pasarlo a otro" onclick="FRM.abrirMover('${esc(x.producto)}',${x.id})">✏️ Producto</button>` : ''}${ed && x.estado === 'recibido' && FRM.uni.some(u => u.pedido_id === x.id && u.estado === 'disponible') ? `<button class="frm-b chico" title="Sacar del stock los números de esta llegada que no se usaron" onclick="FRM.abrirQuitar('${esc(x.producto)}',${x.id})">🗑 Quitar</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="frm-vacio">No hay pedidos acá</td></tr>'}
      </tbody></table></div><div class="frm-pie"><button data-dl="1" class="frm-b" onclick="FRM.excel(this.closest('.frm-card').querySelector('table'),'Pedidos')">📊 Excel</button></div></div>`;
  }

  function vHist(ed) {
    const h = FRM.h, q = h.q.trim().toLowerCase();
    let L = FRM.uni.filter(u => u.estado !== 'disponible');
    if (h.prod) L = L.filter(u => u.producto === h.prod);
    if (h.tipo) L = L.filter(u => h.tipo === 'anulado' ? u.estado === 'anulado' : u.uso_tipo === h.tipo && u.estado === 'usado');
    if (h.mes) L = L.filter(u => String(u.uso_fecha || '').slice(0, 7) === h.mes);
    if (q) L = L.filter(u => String(u.numero).includes(q.replace(/\D/g, '') || '~') || [u.uso_desc, u.obs, u.uso_por, u.producto].some(v => String(v || '').toLowerCase().includes(q)));
    L = L.slice().sort((a, b) => String(b.uso_fecha || '').localeCompare(String(a.uso_fecha || '')) || b.id - a.id);
    const meses = [...new Set(FRM.uni.filter(u => u.uso_fecha).map(u => String(u.uso_fecha).slice(0, 7)))].sort().reverse();
    const porTipo = {}; L.filter(u => u.estado === 'usado').forEach(u => porTipo[u.uso_tipo] = (porTipo[u.uso_tipo] || 0) + 1);
    const total = L.length; const ver = L.slice(0, 300);
    return `<div class="frm-card"><div class="frm-ct">Uso e historial</div><div class="frm-sub">Cada número usado o anulado, para qué y quién lo cargó. Buscá por número, dominio, nombre o CUIT.</div>
      <div class="frm-fil">
        <input id="frm-q" placeholder="🔍 Número, dominio, nombre…" value="${esc(h.q)}" oninput="FRM.h.q=this.value;clearTimeout(FRM._t);FRM._t=setTimeout(()=>{FRM.render();const i=document.getElementById('frm-q');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}},250)">
        <select onchange="FRM.h.prod=this.value;FRM.render()"><option value="">Todos los productos</option>${FRM.prod.map(p => `<option${h.prod === p.codigo ? ' selected' : ''}>${esc(p.codigo)}</option>`).join('')}</select>
        <select onchange="FRM.h.tipo=this.value;FRM.render()"><option value="">Todos los usos</option>${TIPOS.map(t => `<option value="${t[0]}"${h.tipo === t[0] ? ' selected' : ''}>${t[1]} ${t[2]}</option>`).join('')}<option value="anulado"${h.tipo === 'anulado' ? ' selected' : ''}>❌ Anulados</option></select>
        <select onchange="FRM.h.mes=this.value;FRM.render()"><option value="">Todos los meses</option>${meses.map(m => `<option value="${m}"${h.mes === m ? ' selected' : ''}>${fD(m + '-01').slice(3)}</option>`).join('')}</select>
      </div>
      ${Object.keys(porTipo).length ? `<div class="frm-rangos" style="margin-bottom:10px">${Object.keys(porTipo).sort((a, b) => porTipo[b] - porTipo[a]).map(t => `<span>${tipoIc(t)} ${esc(tipoNom(t))}: <b>${porTipo[t]}</b></span>`).join('')}</div>` : ''}
      <div style="overflow-x:auto"><table class="frm-t"><thead><tr><th>Fecha</th><th>Producto</th><th class="n">Número</th><th>Para</th><th>Detalle</th><th>Nota</th><th>Cargó</th><th></th></tr></thead><tbody>
      ${ver.map(u => `<tr${u.estado === 'anulado' ? ' class="anul"' : ''}><td>${fD(u.uso_fecha)}</td><td><b>${esc(u.producto)}</b></td><td class="n">${nF(u.numero)}</td><td>${u.estado === 'anulado' ? '<span class="frm-chip rojo">Anulado</span>' : tipoIc(u.uso_tipo) + ' ' + esc(tipoNom(u.uso_tipo))}</td><td>${esc(u.uso_desc || '')}</td><td>${esc(u.obs || '')}</td><td>${esc(u.uso_por || '')}</td>
        <td class="n" style="white-space:nowrap">${ed ? `<button class="frm-b chico" title="Volver a dejarlo disponible (si se cargó por error)" onclick="FRM.liberar(${u.id})">↩</button>${u.estado === 'usado' && u.uso_tipo !== 'venta' ? `<button class="frm-b chico" title="Pasarlo a otro trámite" onclick="FRM.pasar(${u.id})">➡️</button>` : ''}${u.estado === 'usado' ? `<button class="frm-b chico" title="Anular (roto, mal llenado…)" onclick="FRM.anular(${u.id})">❌</button>` : ''}` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="frm-vacio">Sin resultados</td></tr>'}
      </tbody></table></div>
      <div class="frm-pie">${total > 300 ? `<span class="frm-gr">Se muestran 300 de ${nF(total)}: usá los filtros.</span>` : `<span class="frm-gr">${nF(total)} número${total === 1 ? '' : 's'}</span>`}<button data-dl="1" class="frm-b" onclick="FRM.excel(this.closest('.frm-card').querySelector('table'),'Uso')">📊 Excel</button></div></div>`;
  }

  // ── ventanas ──
  FRM.cerrar = function () { FRM.modal = null; FRM.render(); };
  const opcProd = sel => FRM.prod.filter(p => p.activo !== false).map(p => `<option${p.codigo === sel ? ' selected' : ''}>${esc(p.codigo)}</option>`).join('');

  FRM.abrirPedido = function (prod, llegada) {
    FRM.modal = `<div class="frm-mt">${llegada ? '📦 Cargar llegada sin pedido' : '📦 Nuevo pedido'}</div>
      <div class="frm-grid">
        <label>Producto<select id="fp-prod">${opcProd(prod)}</select></label>
        <label>Cantidad<input id="fp-cant" type="number" min="1" placeholder="Ej: 50"></label>
        <label>${llegada ? 'Fecha de llegada' : 'Fecha del pedido'}<input id="fp-fecha" type="date" value="${hoy()}"></label>
        ${llegada ? '<label>Primer número<input id="fp-desde" inputmode="numeric" placeholder="Ej: 12345601" oninput="FRM.previa()"></label>' : ''}
      </div>
      ${llegada ? '<div id="fp-prev" class="frm-prev"></div>' : ''}
      <label class="frm-full">Nota (opcional)<input id="fp-obs" placeholder="${llegada ? 'Ej: retirados en el registro' : 'Ej: pedido al proveedor por mail'}"></label>
      <div class="frm-pie"><button class="frm-b" onclick="FRM.cerrar()">Cancelar</button><button class="frm-b pri" onclick="FRM.guardarPedido(${llegada ? 'true' : 'false'})">Guardar</button></div>`;
    FRM.render();
    setTimeout(() => { const c = document.getElementById('fp-cant'); if (c) { c.focus(); c.oninput = FRM.previa; } }, 30);
  };
  FRM.previa = function () {
    const el = document.getElementById('fp-prev'); if (!el) return;
    const d = parseInt(String(document.getElementById('fp-desde')?.value || '').replace(/\D/g, ''), 10);
    const c = parseInt(document.getElementById('fp-cant')?.value || document.getElementById('fl-cant')?.value || '', 10);
    el.innerHTML = d >= 0 && c > 0 ? `Se van a cargar <b>${c}</b> formularios: del <b>${nF(d)}</b> al <b>${nF(d + c - 1)}</b>.` : '';
  };
  FRM.guardarPedido = async function (llegada) {
    const prod = document.getElementById('fp-prod').value, cant = parseInt(document.getElementById('fp-cant').value, 10);
    const fecha = document.getElementById('fp-fecha').value || hoy(), obs = document.getElementById('fp-obs').value.trim();
    if (!(cant > 0)) { toast('Poné la cantidad', 'warn'); return; }
    let desde = null;
    if (llegada) { desde = parseInt(String(document.getElementById('fp-desde').value || '').replace(/\D/g, ''), 10); if (!(desde >= 0)) { toast('Poné el primer número', 'warn'); return; } }
    const { data, error } = await SB.from('form_pedidos').insert({ producto: prod, cantidad: cant, fecha_pedido: fecha, obs: obs || null, creado_por: quien() }).select('id').single();
    if (error) { toast('Error: ' + error.message, 'er'); return; }
    if (llegada) {
      const r = await SB.rpc('form_recibir', { p_pedido: data.id, p_desde: desde, p_cantidad: cant, p_fecha: fecha, p_quien: quien() });
      if (r.error) { await SB.from('form_pedidos').delete().eq('id', data.id); toast(r.error.message, 'er'); return; }
      toast(`Cargados ${cant} formularios ${prod} ✓`, 'ok');
    } else toast('Pedido cargado ✓', 'ok');
    FRM.modal = null; FRM.tab = llegada ? 'stock' : 'pedidos'; FRM.pedVer = 'pend'; await FRM.cargar(true);
  };
  FRM.abrirLlego = function (id) {
    const x = FRM.ped.find(p => p.id === id); if (!x) return;
    const ult = FRM.uni.filter(u => u.producto === x.producto).reduce((m, u) => Math.max(m, Number(u.numero)), -1);
    FRM.modal = `<div class="frm-mt">📦 Llegó el pedido de ${esc(x.producto)}</div><div class="frm-sub">Pedido el ${fD(x.fecha_pedido)}: ${x.cantidad} formularios.${ult >= 0 ? ` El último número cargado de este producto es el ${nF(ult)}.` : ''}</div>
      <div class="frm-grid">
        <label>Cantidad que llegó<input id="fl-cant" type="number" min="1" value="${x.cantidad}" oninput="FRM.previa2()"></label>
        <label>Primer número<input id="fl-desde" inputmode="numeric" placeholder="Ej: 12345601" oninput="FRM.previa2()"></label>
        <label>Fecha de llegada<input id="fl-fecha" type="date" value="${hoy()}"></label>
      </div><div id="fl-prev" class="frm-prev"></div>
      <div class="frm-pie"><button class="frm-b" onclick="FRM.cerrar()">Cancelar</button><button class="frm-b pri" onclick="FRM.guardarLlego(${id})">Cargar números</button></div>`;
    FRM.render(); setTimeout(() => document.getElementById('fl-desde')?.focus(), 30);
  };
  FRM.previa2 = function () {
    const el = document.getElementById('fl-prev'); if (!el) return;
    const d = parseInt(String(document.getElementById('fl-desde').value || '').replace(/\D/g, ''), 10), c = parseInt(document.getElementById('fl-cant').value, 10);
    el.innerHTML = d >= 0 && c > 0 ? `Se van a cargar <b>${c}</b> formularios: del <b>${nF(d)}</b> al <b>${nF(d + c - 1)}</b>.` : '';
  };
  FRM.guardarLlego = async function (id) {
    const c = parseInt(document.getElementById('fl-cant').value, 10), d = parseInt(String(document.getElementById('fl-desde').value || '').replace(/\D/g, ''), 10);
    if (!(c > 0) || !(d >= 0)) { toast('Poné la cantidad y el primer número', 'warn'); return; }
    const r = await SB.rpc('form_recibir', { p_pedido: id, p_desde: d, p_cantidad: c, p_fecha: document.getElementById('fl-fecha').value || hoy(), p_quien: quien() });
    if (r.error) { toast(r.error.message, 'er'); return; }
    toast(`Cargados ${c} formularios: ${nF(d)} a ${nF(d + c - 1)} ✓`, 'ok');
    FRM.modal = null; await FRM.cargar(true);
  };
  FRM.cancelarPedido = async function (id) {
    if (!confirm('¿Cancelar este pedido? (queda en la lista como cancelado)')) return;
    const { error } = await SB.from('form_pedidos').update({ estado: 'cancelado', updated_at: new Date().toISOString() }).eq('id', id);
    if (error) { toast('Error: ' + error.message, 'er'); return; }
    await FRM.cargar(true);
  };

  // USAR
  FRM.u = null;
  FRM.abrirUsar = function (prod, pre) {
    const R = resumen(), conStock = FRM.prod.filter(p => p.activo !== false && R[p.codigo].disp);
    if (!conStock.length) { toast('No hay formularios disponibles: primero cargá una llegada', 'warn'); return; }
    if (!prod || !R[prod]?.disp) prod = conStock[0].codigo;
    FRM.opsC = {}; FRM.opsQ = '';
    FRM.u = { modo: 'form', prod, cant: 1, desde: '', sel: null, nq: '', tipo: 'solicitud', ref: null, desc: '', q: '', res: [] };
    if (pre) Object.assign(FRM.u, { tipo: pre.tipo, ref: pre.ref, desc: pre.desc, fijo: true, volverOp: pre.volver });
    usarModal();
  };
  function usarModal() {
    const u = FRM.u, R = resumen(), r = R[u.prod];
    // v3.9.170: se eligen los números que hay en stock (tocando cada uno); "Cantidad" marca los primeros N
    const libres = FRM.uni.filter(x => x.producto === u.prod && x.estado === 'disponible').map(x => Number(x.numero)).sort((a, b) => a - b);
    if (!u.sel) u.sel = libres.slice(0, u.cant);
    u.sel = u.sel.filter((n, i) => libres.includes(n) && u.sel.indexOf(n) === i); u.cant = u.sel.length;
    const disp = u.sel;
    FRM.modal = `<div class="frm-mt">✍️ Usar formularios</div>
      <div class="frm-grid">
        <label>Producto<select onchange="FRM.u.prod=this.value;FRM.u.desde='';FRM.u.sel=null;FRM.u.cant=1;FRM.u.nq='';FRM.uRender()">${FRM.prod.filter(p => p.activo !== false && R[p.codigo].disp).map(p => `<option${p.codigo === u.prod ? ' selected' : ''}>${esc(p.codigo)}</option>`).join('')}</select><small>${nF(r.disp)} disponibles</small></label>
        <label>Cantidad<input type="number" min="1" max="${r.disp}" value="${u.cant || ''}" onchange="FRM.uCant(this.value)"></label>
      </div>
      <div class="frm-ct" style="margin-top:10px">Número${u.sel.length !== 1 ? 's' : ''} del stock de ${esc(u.prod)} <span class="frm-gr" style="font-weight:400">· ${libres.length} disponible${libres.length !== 1 ? 's' : ''}</span></div>
      <div class="frm-nums">${u.sel.map((n, i) => `<label class="frm-numsel">${u.sel.length > 1 ? `<span>${i + 1}</span>` : ''}<select onchange="FRM.uSet(${i},this.value)">${libres.filter(m => m === n || !u.sel.includes(m)).map(m => `<option value="${m}"${m === n ? ' selected' : ''}>${nF(m)}</option>`).join('')}</select>${u.sel.length > 1 ? `<button class="frm-b chico" title="Sacar este" onclick="FRM.uQuitar(${i})">✕</button>` : ''}</label>`).join('')}
        ${u.sel.length < libres.length ? '<button class="frm-b chico" onclick="FRM.uMas()">＋ Otro número</button>' : ''}</div>
      <div class="frm-prev">${disp.length ? `Se usan: <b>${disp.slice().sort((a, b) => a - b).map(nF).join(', ')}</b>` : '<span style="color:#b91c1c">Elegí al menos un número</span>'}</div>
      <div class="frm-ct" style="margin-top:12px">¿Para qué?</div>
      ${u.fijo ? `<div class="frm-elegido">${tipoIc(u.tipo)} <b>${esc(u.desc)}</b></div>` : `<div class="frm-tipos">${TIPOS.map(t => `<button class="${u.tipo === t[0] ? 'on' : ''}" onclick="FRM.u.tipo='${t[0]}';FRM.u.ref=null;FRM.u.desc='';FRM.u.res=[];FRM.u.q='';FRM.opsQ='';FRM.uRender()">${t[1]} ${t[2]}</button>`).join('')}</div>`}
      ${u.fijo ? '' : u.tipo === 'venta' ? ventaSel(u) : u.tipo === 'otro' ? `<label class="frm-full">Detalle<input id="fu-desc" value="${esc(u.desc)}" placeholder="Ej: dominio y nombre, o para qué se usó" oninput="FRM.u.desc=this.value"></label>`
        : u.ref ? `<div class="frm-elegido">${tipoIc(u.tipo)} <b>${esc(u.desc)}</b> <button class="frm-b chico" onclick="FRM.u.ref=null;FRM.u.desc='';FRM.uRender()">Cambiar</button></div>`
        : OPS_NRO.includes(u.tipo) ? opsSel(u)
        : `<label class="frm-full">Buscar ${esc(tipoMin(u.tipo))}<input id="fu-q" value="${esc(u.q)}" placeholder="Dominio, nombre${u.tipo === 'sociedad' ? ', CUIT' : ''}${['copia', 'empleado', 'informe', 'cancelacion', 'restopais'].includes(u.tipo) ? ', N° de trámite' : ''}…" oninput="FRM.u.q=this.value;clearTimeout(FRM._t);FRM._t=setTimeout(FRM.buscar,300)"></label>
           <div class="frm-res">${u.res.map((x, i) => `<button onclick="FRM.elegir(${i})">${esc(x.txt)}</button>`).join('') || (u.q.trim().length >= 2 ? '<div class="frm-gr">Sin resultados</div>' : '<div class="frm-gr">Escribí al menos 2 letras</div>')}</div>`}
      <label class="frm-full">Nota (opcional)<input id="fu-obs" placeholder="Ej: va con el 08 del mismo trámite"></label>
      <div class="frm-pie"><button class="frm-b" onclick="FRM.cerrar()">Cancelar</button><button class="frm-b pri" onclick="FRM.guardarUso()">Guardar</button></div>`;
    FRM.render();
  }
  // v3.9.347: 🛒 venta a un cliente (c2_form_ventas): va a su cuenta en Contabilidad
  const vNorm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  FRM.cargarVenta = async function () {
    const V = FRM.vd = { cargando: true, cli: [], pre: [] };
    try {
      const [c, p] = await Promise.all([SB.from('c2_clientes').select('id,nombre').eq('activo', true).order('nombre'), _sbAll(() => SB.from('form_precios').select('producto,uso_tipo,desde,cobro'))]);
      if (c.error) throw c.error; V.cli = c.data || []; V.pre = p.error ? [] : (p.data || []);
    } catch (e) { V.err = e.message || String(e); }
    V.cargando = false; if (FRM.u && FRM.u.tipo === 'venta') FRM.uRender();
  };
  // precio de lista: columna Venta; si no hay, el que más se repite en los demás trámites
  function vPrecio(prod) {
    const L = (FRM.vd.pre || []).filter(r => r.producto === prod && String(r.desde) <= hoy() && Number(r.cobro) > 0), vig = {};
    L.forEach(r => { if (!vig[r.uso_tipo] || String(r.desde) > String(vig[r.uso_tipo].desde)) vig[r.uso_tipo] = r; });
    if (vig.venta) return Number(vig.venta.cobro);
    const n = {}; Object.values(vig).forEach(r => { n[Number(r.cobro)] = (n[Number(r.cobro)] || 0) + 1; }); const o = Object.entries(n).sort((a, b) => b[1] - a[1])[0]; return o ? Number(o[0]) : null;
  }
  const vNum = t => { t = String(t || '').replace(/[$\s]/g, ''); if (!t) return null; t = t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t; const n = Number(t); return isFinite(n) ? n : NaN; };
  function ventaSel(u) {
    if (!FRM.vd || FRM.vd.err) { const er = FRM.vd && FRM.vd.err; if (!er) setTimeout(FRM.cargarVenta, 0); return `<div class="frm-gr" style="margin-top:8px">${er ? 'No se pudieron traer los clientes: ' + esc(er) + ' <button class="frm-b chico" onclick="FRM.vd=null;FRM.uRender()">Reintentar</button>' : '⏳ Cargando clientes…'}</div>`; }
    if (FRM.vd.cargando) return '<div class="frm-gr" style="margin-top:8px">⏳ Cargando clientes…</div>';
    if (u.vProd !== u.prod) { u.vProd = u.prod; const p = vPrecio(u.prod); u.precio = p ? p.toLocaleString('es-AR') : ''; }
    return `<div class="frm-grid" style="margin-top:8px">
        <label>Cliente *<input id="fu-cli" list="fu-cl" value="${esc(u.cli || '')}" placeholder="Ej: Camioneros" autocomplete="off" oninput="FRM.u.cli=this.value;FRM.vTot()"><datalist id="fu-cl">${FRM.vd.cli.map(c => `<option value="${esc(c.nombre)}">`).join('')}</datalist></label>
        <label>Precio de cada uno (sin IVA)<input id="fu-pre" inputmode="decimal" value="${esc(u.precio || '')}" placeholder="$ 0" oninput="FRM.u.precio=this.value;FRM.vTot()"></label>
      </div><div class="frm-prev" id="fu-tot">${vTxt(u)}</div>`;
  }
  const vCli = u => FRM.vd.cli.find(c => vNorm(c.nombre) === vNorm(u.cli));
  const vTxt = u => { const p = vNum(u.precio), n = (u.sel || []).length; return `${p > 0 ? `${n} × $${nF(p)} = <b>$${nF(p * n)}</b>` : 'Sin precio: lo completa Contabilidad'}${vNorm(u.cli) ? vCli(u) ? ` · a la cuenta de <b>${esc(vCli(u).nombre)}</b>` : ` · <b>cliente nuevo</b>: se crea «${esc(u.cli.trim())}»` : ''}`; };
  FRM.vTot = function () { const e = document.getElementById('fu-tot'); if (e && FRM.u) e.innerHTML = vTxt(FRM.u); };
  FRM.uRender = function () { const o = document.getElementById('fu-obs')?.value; if (FRM.u && FRM.u.modo === 'esc') envioModal(); else usarModal(); if (o) { const e = document.getElementById('fu-obs'); if (e) e.value = o; } const q = document.getElementById('fu-q'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } };
  const libresDe = prod => FRM.uni.filter(x => x.producto === prod && x.estado === 'disponible').map(x => Number(x.numero)).sort((a, b) => a - b);
  FRM.uSet = function (i, v) { const u = FRM.u; if (!u) return; u.sel[i] = Number(v); FRM.uRender(); };
  FRM.uQuitar = function (i) { const u = FRM.u; if (!u || u.sel.length <= 1) return; u.sel.splice(i, 1); FRM.uRender(); };
  FRM.uMas = function () { const u = FRM.u; if (!u) return; const L = libresDe(u.prod).filter(n => !u.sel.includes(n)); if (!L.length) return; const ult = u.sel.length ? u.sel[u.sel.length - 1] : -1; u.sel.push(L.find(n => n > ult) ?? L[0]); FRM.uRender(); };
  FRM.uTog = function (n) { const u = FRM.u; if (!u) return; u.sel = u.sel.includes(n) ? u.sel.filter(x => x !== n) : u.sel.concat(n); FRM.uRender(); };
  FRM.uCant = function (v) {
    const u = FRM.u; if (!u) return; const c = Math.max(1, parseInt(v, 10) || 1);
    const libres = FRM.uni.filter(x => x.producto === u.prod && x.estado === 'disponible').map(x => Number(x.numero)).sort((a, b) => a - b);
    if (c <= u.sel.length) u.sel = u.sel.slice(0, c);
    else { while (u.sel.length < c) { const L = libres.filter(n => !u.sel.includes(n)); if (!L.length) break; const ult = u.sel.length ? u.sel[u.sel.length - 1] : -1; u.sel.push(L.find(n => n > ult) ?? L[0]); } }
    FRM.uRender();
  };
  // v3.9.285: el desplegable muestra solo los trámites EN CURSO (sin cancelados ni finalizados), pedido del dueño 17/12
  // v3.9.173: para Sociedad, Copia, Empleado, Informe, Cancelación y Córdoba se elige un trámite existente por su número (desplegable)
  const OPS_NRO = ['sociedad', 'johndeere', 'copia', 'empleado', 'informe', 'cancelacion', 'restopais', 'cordoba'];
  FRM.opsC = {}; FRM.opsQ = '';
  FRM.cargarOps = async function (tipo) {
    if (FRM.opsC[tipo] && FRM.opsC[tipo].cargando) return;
    FRM.opsC[tipo] = { cargando: true, L: [] };
    let r, L = [];
    try {
      if (tipo === 'sociedad' || tipo === 'johndeere') {   // v3.9.180: John Deere aparte (están en la misma tabla)
        r = await _sbAll(() => SB.from('sociedades').select('id,nro_tramite,nombre_sociedad,cuit,tipo,cancelado,terminado,prenda_fecha_envio,prenda_fecha_entrega').order('id', { ascending: false }));
        L = (r.data || []).filter(x => !x.cancelado && !x.terminado && !(x.prenda_fecha_envio && x.prenda_fecha_entrega) && (tipo === 'johndeere') === (x.tipo === 'johndeere')).map(x => ({ id: x.id, txt: [x.nro_tramite || 'sin N°', x.nombre_sociedad, x.cuit].filter(Boolean).join(' · ') }));
      } else if (tipo === 'cordoba') {
        r = await _sbAll(() => SB.from('cba_tramites').select('id,nro_tramite,dominio,comprador,tramite,cancelado,terminado,entrega_doc_cliente').order('id', { ascending: false }));
        L = (r.data || []).filter(x => !x.cancelado && !x.terminado && !x.entrega_doc_cliente).map(x => ({ id: x.id, txt: [x.nro_tramite || 'sin N°', x.dominio, x.comprador, x.tramite].filter(Boolean).join(' · ') }));
      } else {
        r = await _sbAll(() => SB.from('copas_registrales').select('id,nro_tramite,nombre,dominio,cancelado,fecha_entregada').eq('tipo', tipo).order('id', { ascending: false }));
        L = (r.data || []).filter(x => !x.cancelado && !x.fecha_entregada).map(x => ({ id: x.id, txt: [x.nro_tramite || 'sin N°', x.dominio, x.nombre].filter(Boolean).join(' · ') }));
      }
      if (r && r.error) throw r.error;
      FRM.opsC[tipo] = { L };
    } catch (e) { FRM.opsC[tipo] = { err: e.message || String(e), L: [] }; }
    if (FRM.u && FRM.u.tipo === tipo) FRM.uRender();
  };
  function opsSel(u) {
    const C = FRM.opsC[u.tipo];
    if (!C) { setTimeout(() => FRM.cargarOps(u.tipo), 0); return '<div class="frm-gr" style="margin-top:8px">⏳ Cargando trámites…</div>'; }
    if (C.cargando) return '<div class="frm-gr" style="margin-top:8px">⏳ Cargando trámites…</div>';
    if (C.err) return `<div class="frm-gr" style="color:#b91c1c;margin-top:8px">No se pudieron traer los trámites: ${esc(C.err)}</div>`;
    const q = FRM.opsQ.trim().toLowerCase(), L = C.L.filter(x => !q || x.txt.toLowerCase().includes(q));
    return `<div class="frm-grid" style="grid-template-columns:1fr 2fr">
        <label>Filtrar<input id="fu-oq" value="${esc(FRM.opsQ)}" placeholder="N°, dominio, nombre…" oninput="FRM.opsQ=this.value;clearTimeout(FRM._t);FRM._t=setTimeout(()=>{FRM.uRender();const i=document.getElementById('fu-oq');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)"></label>
        <label>N° de trámite de ${esc(tipoMin(u.tipo))} *<select id="fu-op" onchange="FRM.elegirOp(this.value)"><option value="">— elegí el trámite en curso (${L.length}) —</option>${L.map(x => `<option value="${esc(x.id)}">${esc(x.txt)}</option>`).join('')}</select></label>
      </div>${!C.L.length ? `<div class="frm-gr">No hay trámites de ${esc(tipoMin(u.tipo))} en curso.</div>` : ''}`;
  }
  FRM.elegirOp = function (id) {
    const u = FRM.u; if (!u || !id) return;
    const x = (FRM.opsC[u.tipo] || { L: [] }).L.find(o => String(o.id) === String(id)); if (!x) return;
    u.ref = String(x.id); u.desc = x.txt; FRM.opsQ = ''; FRM.uRender();
  };
  FRM.buscar = async function () {
    const u = FRM.u; if (!u) return;
    const q = u.q.trim().replace(/[,()%*]/g, ' ').trim();
    if (q.length < 2) { u.res = []; FRM.uRender(); return; }
    const like = '%' + q + '%';
    let r;
    try {
      if (u.tipo === 'solicitud') {
        r = await SB.from('solicitudes').select('id,dominio,nombrecliente,fecha').or(`dominio.ilike.${like},nombrecliente.ilike.${like},dni.ilike.${like}`).order('fecha', { ascending: false }).limit(8);
        u.res = (r.data || []).map(x => ({ id: x.id, txt: [x.dominio, x.nombrecliente, fD(x.fecha)].filter(Boolean).join(' · ') }));
      } else if (u.tipo === 'sociedad') {
        r = await SB.from('sociedades').select('id,nombre_sociedad,cuit,descripcion_bien').or(`nombre_sociedad.ilike.${like},cuit.ilike.${like},descripcion_bien.ilike.${like}`).limit(8);
        u.res = (r.data || []).map(x => ({ id: x.id, txt: [x.nombre_sociedad, x.cuit, x.descripcion_bien].filter(Boolean).join(' · ') }));
      } else if (u.tipo === 'cordoba') {
        r = await SB.from('cba_tramites').select('id,dominio,comprador,tramite,ingreso_oficina').or(`dominio.ilike.${like},comprador.ilike.${like}`).order('ingreso_oficina', { ascending: false }).limit(8);
        u.res = (r.data || []).map(x => ({ id: x.id, txt: [x.dominio, x.comprador, x.tramite].filter(Boolean).join(' · ') }));
      } else {
        r = await SB.from('copas_registrales').select('id,nombre,dominio,nro_tramite,fecha_pedido').eq('tipo', u.tipo).or(`nombre.ilike.${like},dominio.ilike.${like},nro_tramite.ilike.${like}`).order('fecha_pedido', { ascending: false }).limit(8);
        u.res = (r.data || []).map(x => ({ id: x.id, txt: [x.nro_tramite, x.dominio, x.nombre].filter(Boolean).join(' · ') }));
      }
      if (r.error) throw r.error;
    } catch (e) { u.res = []; toast('Error al buscar: ' + (e.message || e), 'er'); }
    FRM.uRender();
  };
  FRM.elegir = function (i) { const u = FRM.u, x = u.res[i]; if (!x) return; u.ref = String(x.id); u.desc = x.txt; FRM.uRender(); };
  FRM.guardarUso = async function () {
    const u = FRM.u; if (!u) return;
    if (u.tipo === 'otro') u.desc = (document.getElementById('fu-desc')?.value || '').trim();
    let venta = null;
    if (u.tipo === 'venta') {
      if (!FRM.vd || FRM.vd.cargando || FRM.vd.err) { toast('Esperá a que carguen los clientes', 'warn'); return; }
      if (!vNorm(u.cli)) { toast('Poné a qué cliente se le vende', 'warn'); return; }
      const p = vNum(u.precio); if (Number.isNaN(p) || p < 0) { toast('El precio no es válido', 'warn'); return; }
      venta = { precio: p > 0 ? p : null }; if (!u.sel || !u.sel.length) { toast('Elegí al menos un número', 'warn'); return; }
    }
    if (!venta && (u.tipo === 'otro' ? !u.desc : !u.ref)) { toast(u.tipo === 'otro' ? 'Escribí para qué se usó' : 'Elegí a qué corresponde', 'warn'); return; }
    const obs = (document.getElementById('fu-obs')?.value || '').trim();
    if (!u.sel || !u.sel.length) { toast('Elegí al menos un número', 'warn'); return; }
    const ids = FRM.uni.filter(x => x.producto === u.prod && x.estado === 'disponible' && u.sel.includes(Number(x.numero))).map(x => x.id);
    if (venta) {   // v3.9.347
      if (FRM.guardando) return; FRM.guardando = true;
      try {
        let c = vCli(u);
        if (!c) { const n = await SB.from('c2_clientes').insert({ nombre: u.cli.trim(), creado_por: quien() }).select('id,nombre').single(); if (n.error) throw n.error; c = n.data; FRM.vd.cli.push(c); }
        const v = await SB.from('c2_form_ventas').insert({ cliente_id: c.id, fecha: hoy(), producto: u.prod, cantidad: ids.length, precio_unit: venta.precio, obs: obs || null, creado_por: quien() }).select('id').single();
        if (v.error) throw v.error; venta.id = v.data.id; u.ref = String(v.data.id); u.desc = c.nombre;
      } catch (e) { toast(/c2_form_ventas/.test(e.message || '') ? 'Falta correr form_ventas.sql en la base' : 'No se guardó: ' + (e.message || e), 'er'); return; } finally { FRM.guardando = false; }
    }
    const vAtras = async () => { if (venta) { u.ref = null; await SB.from('c2_form_ventas').update({ anulada: true, anulada_por: quien(), anulada_at: new Date().toISOString() }).eq('id', venta.id); } };
    const r = await SB.from('form_unidades').update({ estado: 'usado', uso_tipo: u.tipo, uso_ref: u.ref, uso_desc: u.desc, uso_fecha: hoy(), uso_por: quien(), obs: obs || null, updated_at: new Date().toISOString() })
      .in('id', ids).eq('estado', 'disponible').select('id,numero');
    if (r.error) { await vAtras(); toast(r.error.message, 'er'); return; }
    const hechos = r.data || [];
    if (hechos.length < u.sel.length) {   // alguien usó alguno recién: se devuelven los que sí se marcaron y se avisa
      if (hechos.length) await SB.from('form_unidades').update({ estado: 'disponible', uso_tipo: null, uso_ref: null, uso_desc: null, uso_fecha: null, uso_por: null, obs: null }).in('id', hechos.map(x => x.id));
      await vAtras();
      toast('Alguno de esos números ya se usó recién. Elegí de nuevo.', 'warn'); await FRM.cargar(true); FRM.u.sel = null; usarModal(); return;
    }
    toast(`Usado${hechos.length > 1 ? 's' : ''}: ${u.prod} N° ${hechos.map(x => Number(x.numero)).sort((a, b) => a - b).map(nF).join(', ')} ✓`, 'ok');
    const vo = u.volverOp; FRM.modal = null; FRM.u = null; await FRM.cargar(true); if (vo) FRM.abrirOp(vo.tipo, vo.ref, vo.desc);
  };
  // v3.9.355: ➡️ pasar formularios usados a otro trámite
  FRM.pasar = function (ids, vo, solo) {   // solo = el que viene tildado
    if (!FRM.puedeEditar()) return;
    const us = FRM.uni.filter(u => [].concat(ids).includes(u.id) && u.estado === 'usado' && u.uso_tipo !== 'venta'); if (!us.length) return;
    FRM._pas = { us, vo: vo || null };
    FRM.modal = `<div class="frm-mt">➡️ Pasar a otro trámite</div>
      <div class="frm-sub">Hoy está en: ${tipoIc(us[0].uso_tipo)} ${esc(tipoNom(us[0].uso_tipo))} · <b>${esc(us[0].uso_desc || '')}</b></div>
      <div style="margin:8px 0">${us.map(u => `<label style="display:flex;flex-direction:row;gap:8px;align-items:center;font-size:13px;margin-top:4px;color:var(--ink)"><input type="checkbox" class="fep-u" value="${u.id}"${!solo || solo === u.id ? ' checked' : ''} style="width:auto"${us.length === 1 ? ' disabled' : ''}> <b>${esc(u.producto)}</b> N° ${nF(u.numero)}</label>`).join('')}</div>
      <div class="frm-ct" style="margin-top:10px">¿A qué trámite?</div><div id="frm-pas"></div>
      <div class="frm-gr" style="margin-top:8px">El gasto pasa al trámite nuevo. La fecha de uso y quién lo cargó no cambian.</div>
      <div class="frm-pie"><button class="frm-b" onclick="${vo ? 'FRM.abrirOp(FRM._pas.vo.tipo,FRM._pas.vo.ref,FRM._pas.vo.desc)' : 'FRM.cerrar()'}">Volver</button><button class="frm-b pri" id="frm-pas-ok" onclick="FRM.pasarOk()">Pasar</button></div>`;
    FRM.renderModal();
    FEP.pick(document.getElementById('frm-pas'), { tipo: us[0].uso_tipo, us });
  };
  FRM.pasarOk = async function () {
    const P = FRM._pas, d = FEP.st && FEP.st.dest, b = document.getElementById('frm-pas-ok'); if (!P || (b && b.disabled)) return;
    const sel = [...document.querySelectorAll('.fep-u:checked')].map(c => Number(c.value)), us = P.us.filter(u => sel.includes(Number(u.id)));
    if (!us.length) { toast('Tildá al menos un formulario', 'warn'); return; }
    if (!d) { toast('Elegí a qué trámite pasan', 'warn'); return; }
    if (b) b.disabled = true;
    try {
      const n = await FEP.pasar(us, d);
      if (n < us.length) toast('Alguno ya había cambiado: revisá la lista', 'warn'); if (n) toast(`${n === 1 ? 'Formulario pasado' : n + ' formularios pasados'} a ${d.txt.split(' · ')[0]} ✓`, 'ok');
    } catch (e) { toast('Error: ' + (e.message || e), 'er'); if (b) b.disabled = false; return; }
    FRM.modal = null; await FRM.cargar(true); if (P.vo) FRM.abrirOp(P.vo.tipo, P.vo.ref, P.vo.desc);
  };
  FRM.liberar = async function (id) {
    const x = FRM.uni.find(u => u.id === id); if (!x) return;
    if (x.uso_tipo === 'venta' && x.estado === 'usado') return FRM.deshacerVenta(x);
    if (!confirm(`¿Volver a dejar disponible el ${x.producto} N° ${nF(x.numero)}? Se borra para qué se había usado.`)) return;
    const { error } = await SB.from('form_unidades').update({ estado: 'disponible', uso_tipo: null, uso_ref: null, uso_desc: null, uso_fecha: null, uso_por: null, obs: null, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) { toast('Error: ' + error.message, 'er'); return; }
    await FRM.cargar(true);
  };
  // v3.9.347: una venta se deshace entera (si no está facturada ni cobrada)
  FRM.deshacerVenta = async function (x) {
    const L = FRM.uni.filter(u => u.uso_tipo === 'venta' && String(u.uso_ref) === String(x.uso_ref) && u.estado === 'usado');
    const m = await SB.from('c2_movimientos').select('id').eq('form_venta_id', Number(x.uso_ref)).eq('anulado', false).limit(1);
    if (m.error) { toast('No se pudo revisar si está cobrada: hacelo desde Contabilidad → Formularios', 'warn'); return; }
    if ((m.data || []).length) { toast('Esa venta ya está cobrada: primero hay que anular el cobro en Contabilidad', 'warn'); return; }
    if (!confirm(`Es parte de la venta de ${L.length} × ${x.producto} a ${x.uso_desc}. ¿Deshacer la venta entera? Los ${L.length} vuelven al stock.`)) return;
    const r = await SB.from('c2_form_ventas').update({ anulada: true, anulada_por: quien(), anulada_at: new Date().toISOString() }).eq('id', Number(x.uso_ref)).is('factura_id', null).select('id');
    if (r.error || !(r.data || []).length) { toast(r.error ? 'Error: ' + r.error.message : 'Esa venta ya está facturada: primero hay que anular la factura en Contabilidad', 'er'); return; }
    const u = await SB.from('form_unidades').update({ estado: 'disponible', uso_tipo: null, uso_ref: null, uso_desc: null, uso_fecha: null, uso_por: null, obs: null, updated_at: new Date().toISOString() }).in('id', L.map(o => o.id));
    if (u.error) toast('Error: ' + u.error.message, 'er'); else toast('Venta deshecha ✓', 'ok');
    await FRM.cargar(true);
  };
  FRM.anular = async function (id) {
    const x = FRM.uni.find(u => u.id === id); if (!x) return;
    if (x.uso_tipo === 'venta' && x.estado === 'usado') { toast('Es parte de una venta: primero deshacela con ↩ y después anulalo', 'warn'); return; }
    const m = prompt(`Anular el ${x.producto} N° ${nF(x.numero)}. ¿Motivo? (roto, mal llenado…)`); if (m === null) return;
    const { error } = await SB.from('form_unidades').update({ estado: 'anulado', obs: (m.trim() || 'Anulado') + (x.uso_desc ? ' · era: ' + x.uso_desc : ''), uso_fecha: hoy(), uso_por: quien(), updated_at: new Date().toISOString() }).eq('id', id);
    if (error) { toast('Error: ' + error.message, 'er'); return; }
    await FRM.cargar(true);
  };


  // ══ v3.9.160: pantalla propia de ESCRIBANÍA (tarjeta ✍️ Escribanía del Panel) ══
  FRM.puedeEditarEsc = () => {
    if (!ME) return false;
    const n = typeof permNivel === 'function' ? permNivel('esc.escribania') : null;
    return n === null ? (typeof canEdit !== 'function' || canEdit()) : n === 'editar';
  };
  FRM.initEsc = function () { FRM.renderEsc(); FRM.cargar(); };
  FRM.renderEsc = function () {
    const root = document.getElementById('v-escribania'); if (!root) return;
    if (!document.getElementById('frm-css')) { const st = document.createElement('style'); st.id = 'frm-css'; st.textContent = CSS; document.head.appendChild(st); }
    const ed = FRM.puedeEditarEsc();
    const body = FRM.err ? `<div class="frm-card frm-err">⚠️ ${esc(FRM.err)}</div>` : !FRM.ok ? `<div class="frm-card" style="text-align:center;color:var(--muted);padding:50px">⏳ Cargando escribanía…</div>` : vEsc(ed);
    root.innerHTML = `<div class="frm frmS">
      <div class="frm-head"><div><button class="frm-b chico" style="margin:0 0 8px" onclick="volverAlPanelPrincipal()">← Panel</button><div class="frm-tt">✍️ Escribanía</div><div class="frm-s">Envíos a Carnero y a Gonzalo, y los actos de cada una</div></div>
        <div class="frm-acc">${ed && FRM.ok && !(FRM.esc || {}).err ? `<button class="frm-b pri" onclick="FRM.abrirEnvio()">＋ Nuevo envío</button>` : ''}<button class="frm-b" onclick="FRM.cargar()">🔄</button></div></div>
      ${body}</div>`;
  };

  // ══ v3.9.157: ESCRIBANÍA — envíos a Carnero / Gonzalo, cargados desde la operación (los precios están en Contabilidad) ══
  const actoDe = id => ((FRM.esc && FRM.esc.actos) || []).find(a => String(a.id) === String(id));
  function vEsc(ed) {
    const E = FRM.esc || {};
    if (E.err) return `<div class="frm-card frm-err">⚠️ ${esc(E.err)}</div>`;
    if (!E.escs) return `<div class="frm-card" style="text-align:center;color:var(--muted);padding:50px">⏳ Cargando escribanía…</div>`;
    const f = FRM.ef = FRM.ef || { esc: '', mes: '' };
    let L = E.env || [];
    if (f.esc) L = L.filter(x => (actoDe(x.acto_id) || {}).escribania === f.esc);
    if (f.mes) L = L.filter(x => String(x.fecha).slice(0, 7) === f.mes);
    const meses = [...new Set((E.env || []).map(x => String(x.fecha).slice(0, 7)))].sort().reverse();
    const porEsc = {}; L.forEach(x => { const a = actoDe(x.acto_id) || {}; porEsc[a.escribania] = (porEsc[a.escribania] || 0) + (x.cantidad || 1); });
    const actos = E.escs.map(e => `<div class="frm-escb"><b>${esc(e.nombre)}</b><div class="frm-rangos" style="margin-top:6px">${E.actos.filter(a => a.escribania === e.nombre && a.activo !== false).map(a => `<span>${esc(a.acto)}${ed ? ` <a href="#" title="Sacar de la lista" onclick="FRM.actoBaja(${a.id});return false">✕</a>` : ''}</span>`).join('') || '<span class="frm-gr">Sin actos cargados</span>'}</div>
      ${ed ? `<div class="frm-fil" style="margin:8px 0 0"><input id="fa-${esc(e.nombre)}" placeholder="Nuevo acto (ej: Certificación de firma)"><button class="frm-b chico" onclick="FRM.actoAlta('${esc(e.nombre)}')">＋ Agregar</button></div>` : ''}</div>`).join('');
    return `<div class="frm-card"><div class="frm-ct">Envíos a escribanía</div><div class="frm-sub">Se cargan desde cada operación (trámite de Córdoba, copia, sociedad, solicitud) con el botón <b>📄 Formularios y escribanía</b>, o acá con “＋ Nuevo envío”. Costos y cobros: en Contabilidad → Escribanía.</div>
      <div class="frm-fil"><select onchange="FRM.ef.esc=this.value;FRM.render()"><option value="">Todas las escribanías</option>${E.escs.map(e => `<option${f.esc === e.nombre ? ' selected' : ''}>${esc(e.nombre)}</option>`).join('')}</select>
        <select onchange="FRM.ef.mes=this.value;FRM.render()"><option value="">Todos los meses</option>${meses.map(m => `<option value="${m}"${f.mes === m ? ' selected' : ''}>${fD(m + '-01').slice(3)}</option>`).join('')}</select>
</div>
      ${Object.keys(porEsc).length ? `<div class="frm-rangos" style="margin-bottom:10px">${Object.keys(porEsc).map(k => `<span>✍️ ${esc(k)}: <b>${porEsc[k]}</b></span>`).join('')}</div>` : ''}
      <div style="overflow-x:auto"><table class="frm-t"><thead><tr><th>Fecha</th><th>Escribanía</th><th>Acto</th><th class="n">Cant.</th><th>Para</th><th>Detalle</th><th>Nota</th><th>Cargó</th><th></th></tr></thead><tbody>
      ${L.slice(0, 300).map(x => { const a = actoDe(x.acto_id) || {}; return `<tr><td>${fD(x.fecha)}</td><td><b>${esc(a.escribania || '')}</b></td><td>${esc(a.acto || '')}</td><td class="n">${x.cantidad || 1}</td><td>${tipoIc(x.op_tipo)} ${esc(tipoNom(x.op_tipo))}</td><td>${esc(x.op_desc || '')}</td><td>${esc(x.obs || '')}</td><td>${esc(x.creado_por || '')}</td><td class="n">${ed ? `<button class="frm-b chico" title="Borrar el envío" onclick="FRM.envioBorrar(${x.id})">✕</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="9" class="frm-vacio">No hay envíos</td></tr>'}
      </tbody></table></div><div class="frm-pie"><button data-dl="1" class="frm-b" onclick="FRM.excel(this.closest('.frm-card').querySelector('table'),'Escribania')">📊 Excel</button></div></div>
      <div class="frm-card"><div class="frm-ct">Actos de cada escribanía</div><div class="frm-sub">La lista para elegir al cargar un envío.</div><div class="frm-escs">${actos}</div></div>`;
  }
  FRM.actoAlta = async function (e) {
    const i = document.getElementById('fa-' + e), t = (i && i.value || '').trim(); if (!t) return;
    const { error } = await SB.from('esc_actos').upsert({ escribania: e, acto: t, activo: true }, { onConflict: 'escribania,acto' });
    if (error) { toast('Error: ' + error.message, 'er'); return; }
    await FRM.cargar(true);
  };
  FRM.actoBaja = async function (id) {
    const a = actoDe(id); if (!a || !confirm(`¿Sacar “${a.acto}” de la lista de ${a.escribania}? (los envíos ya cargados no se tocan)`)) return;
    const { error } = await SB.from('esc_actos').update({ activo: false }).eq('id', id);
    if (error) { toast('Error: ' + error.message, 'er'); return; }
    await FRM.cargar(true);
  };
  FRM.envioBorrar = async function (id, vo) {
    if (typeof borrarOPedir === 'function') { const e = (FRM.esc && FRM.esc.env || []).find(x => x.id === id); if (!borrarOPedir('esc_envio', id, e ? (e.op_desc || '') + (e.fecha ? ' · ' + String(e.fecha).split('-').reverse().join('/') : '') : '')) return; }   // v3.9.165: solo admin borra
    if (!confirm('¿Borrar este envío a escribanía?')) return;
    const { error } = await SB.from('esc_envios').delete().eq('id', id);
    if (error) { toast('Error: ' + error.message, 'er'); return; }
    await FRM.cargar(true); if (vo) FRM.abrirOp(vo.tipo, vo.ref, vo.desc);
  };
  // pre = { tipo, ref, desc, volver } cuando se abre desde una operación
  FRM.abrirEnvio = function (pre) {
    const E = FRM.esc || {};
    if (E.err) { toast(E.err, 'warn'); return; }
    if (!E.actos || !E.actos.some(a => a.activo !== false)) { toast('Primero cargá los actos de cada escribanía (tarjeta ✍️ Escribanía)', 'warn'); FRM.modal = null; FRM.renderModal(); if (typeof abrirEscribania === 'function') abrirEscribania(); return; }
    FRM.opsC = {}; FRM.opsQ = '';
    FRM.u = { modo: 'esc', esc: (E.escs[0] || {}).nombre, acto: '', cant: 1, fecha: hoy(), tipo: 'cordoba', ref: null, desc: '', q: '', res: [] };
    if (pre) Object.assign(FRM.u, { tipo: pre.tipo, ref: pre.ref, desc: pre.desc, fijo: true, volverOp: pre.volver });
    envioModal();
  };
  function envioModal() {
    const u = FRM.u, E = FRM.esc, acts = E.actos.filter(a => a.escribania === u.esc && a.activo !== false);
    if (!acts.some(a => String(a.id) === String(u.acto))) u.acto = acts[0] ? String(acts[0].id) : '';
    FRM.modal = `<div class="frm-mt">✍️ Envío a escribanía</div>
      <div class="frm-tipos">${E.escs.map(e => `<button class="${u.esc === e.nombre ? 'on' : ''}" onclick="FRM.u.esc='${esc(e.nombre)}';FRM.uRender()">${esc(e.nombre)}</button>`).join('')}</div>
      <div class="frm-grid">
        <label>Acto<select onchange="FRM.u.acto=this.value">${acts.map(a => `<option value="${a.id}"${String(a.id) === String(u.acto) ? ' selected' : ''}>${esc(a.acto)}</option>`).join('') || '<option value="">(sin actos: cargalos en la tarjeta ✍️ Escribanía)</option>'}</select></label>
        <label>Cantidad<input type="number" min="1" value="${u.cant}" onchange="FRM.u.cant=Math.max(1,parseInt(this.value,10)||1)"></label>
        <label>Fecha<input type="date" value="${u.fecha}" onchange="FRM.u.fecha=this.value"></label>
      </div>
      <div class="frm-ct" style="margin-top:12px">¿Para qué operación?</div>
      ${u.fijo ? `<div class="frm-elegido">${tipoIc(u.tipo)} <b>${esc(u.desc)}</b></div>` : `<div class="frm-tipos">${TIPOS.filter(t => t[0] !== 'venta').map(t => `<button class="${u.tipo === t[0] ? 'on' : ''}" onclick="FRM.u.tipo='${t[0]}';FRM.u.ref=null;FRM.u.desc='';FRM.u.res=[];FRM.u.q='';FRM.opsQ='';FRM.uRender()">${t[1]} ${t[2]}</button>`).join('')}</div>`}
      ${u.fijo ? '' : u.tipo === 'otro' ? `<label class="frm-full">Detalle<input id="fu-desc" value="${esc(u.desc)}" placeholder="Para qué fue" oninput="FRM.u.desc=this.value"></label>`
        : u.ref ? `<div class="frm-elegido">${tipoIc(u.tipo)} <b>${esc(u.desc)}</b> <button class="frm-b chico" onclick="FRM.u.ref=null;FRM.u.desc='';FRM.uRender()">Cambiar</button></div>`
        : OPS_NRO.includes(u.tipo) ? opsSel(u)
        : `<label class="frm-full">Buscar ${esc(tipoMin(u.tipo))}<input id="fu-q" value="${esc(u.q)}" placeholder="Dominio, nombre…" oninput="FRM.u.q=this.value;clearTimeout(FRM._t);FRM._t=setTimeout(FRM.buscar,300)"></label>
           <div class="frm-res">${u.res.map((x, i) => `<button onclick="FRM.elegir(${i})">${esc(x.txt)}</button>`).join('') || (u.q.trim().length >= 2 ? '<div class="frm-gr">Sin resultados</div>' : '<div class="frm-gr">Escribí al menos 2 letras</div>')}</div>`}
      <label class="frm-full">Nota (opcional)<input id="fu-obs" placeholder="Ej: firma del comprador"></label>
      <div class="frm-pie"><button class="frm-b" onclick="FRM.cerrar()">Cancelar</button><button class="frm-b pri" onclick="FRM.guardarEnvio()">Guardar</button></div>`;
    FRM.renderModal();
  }
  FRM.guardarEnvio = async function () {
    const u = FRM.u; if (!u) return;
    if (u.tipo === 'otro' && !u.fijo) u.desc = (document.getElementById('fu-desc')?.value || '').trim();
    if (!u.acto) { toast('Elegí el acto', 'warn'); return; }
    if (u.tipo === 'otro' ? !u.desc : !u.ref) { toast('Elegí a qué operación corresponde', 'warn'); return; }
    const { error } = await SB.from('esc_envios').insert({ acto_id: Number(u.acto), fecha: u.fecha || hoy(), op_tipo: u.tipo, op_ref: u.ref, op_desc: u.desc, cantidad: u.cant, obs: (document.getElementById('fu-obs')?.value || '').trim() || null, creado_por: quien() });
    if (error) { toast('Error: ' + error.message, 'er'); return; }
    toast('Envío a ' + u.esc + ' cargado ✓', 'ok');
    const vo = u.volverOp; FRM.modal = null; FRM.u = null; await FRM.cargar(true); if (vo) FRM.abrirOp(vo.tipo, vo.ref, vo.desc);
  };
  // Ventana de UNA operación: sus formularios y sus envíos a escribanía (se abre con abrirFormEscOp desde index)
  FRM.abrirOp = function (tipo, ref, desc) {
    ref = String(ref); const vo = { tipo, ref, desc }, ed = FRM.puedeEditar(), edE = FRM.puedeEditarEsc(), E = FRM.esc || {};
    const us = FRM.uni.filter(u => u.uso_tipo === tipo && String(u.uso_ref) === ref && u.estado !== 'disponible').sort((a, b) => a.producto.localeCompare(b.producto) || a.numero - b.numero);
    const en = (E.env || []).filter(x => x.op_tipo === tipo && String(x.op_ref) === ref);
    FRM._vo = vo;
    FRM.modal = `<div class="frm-mt">📄 Formularios y escribanía</div><div class="frm-sub">${tipoIc(tipo)} ${esc(tipoNom(tipo))} · <b>${esc(desc || '')}</b></div>
      <div class="frm-ct" style="margin-top:10px">Formularios usados</div>
      ${us.length ? `<table class="frm-t"><tbody>${us.map(u => `<tr><td><b>${esc(u.producto)}</b></td><td class="n">N° ${nF(u.numero)}</td><td>${fD(u.uso_fecha)}</td><td>${u.estado === 'anulado' ? '<span class="frm-chip rojo">Anulado</span>' : ed && u.uso_tipo !== 'venta' ? `<button class="frm-b chico" title="Pasarlo a otro trámite" onclick="FRM.pasar(FRM.uni.filter(x=>x.uso_tipo===FRM._vo.tipo&&String(x.uso_ref)===FRM._vo.ref&&x.estado==='usado').map(x=>x.id),FRM._vo,${u.id})">➡️ Pasar</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="frm-gr">Ninguno todavía.</div>'}
      ${ed ? '<div style="margin-top:8px"><button class="frm-b chico" style="margin:0" onclick="FRM.abrirUsar(null,{tipo:FRM._vo.tipo,ref:FRM._vo.ref,desc:FRM._vo.desc,volver:FRM._vo})">✍️ Usar formularios</button></div>' : ''}
      <div class="frm-ct" style="margin-top:16px">Envíos a escribanía</div>
      ${E.err ? `<div class="frm-gr">${esc(E.err)}</div>` : en.length ? `<table class="frm-t"><tbody>${en.map(x => { const a = actoDe(x.acto_id) || {}; return `<tr><td><b>${esc(a.escribania || '')}</b></td><td>${esc(a.acto || '')}${x.cantidad > 1 ? ' × ' + x.cantidad : ''}</td><td>${fD(x.fecha)}</td><td>${esc(x.obs || '')}</td><td class="n">${edE ? `<button class="frm-b chico" onclick="FRM.envioBorrar(${x.id},FRM._vo)">✕</button>` : ''}</td></tr>`; }).join('')}</tbody></table>` : '<div class="frm-gr">Ninguno todavía.</div>'}
      ${edE && !E.err ? '<div style="margin-top:8px"><button class="frm-b chico" style="margin:0" onclick="FRM.abrirEnvio({tipo:FRM._vo.tipo,ref:FRM._vo.ref,desc:FRM._vo.desc,volver:FRM._vo})">✍️ Cargar envío a escribanía</button></div>' : ''}
      <div class="frm-pie"><button class="frm-b" onclick="FRM.cerrar()">Cerrar</button></div>`;
    FRM.renderModal();
  };
  FRM.excel = async function (t, nombre) {
  if (typeof soloAdminDescarga === 'function' && !soloAdminDescarga()) return;   // v3.9.253: solo el administrador descarga
    try {
      if (!window.XLSX) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      const tx = c => { const i = c.querySelector('input'); return (i ? i.value : String(c.textContent || '')).replace(/\s+/g, ' ').trim(); };
      const aoa = [...t.rows].map(r => [...r.cells].map(c => { const v = tx(c); return /^\d{1,3}(\.\d{3})*$/.test(v) ? Number(v.replace(/\./g, '')) : v; }));
      const ws = XLSX.utils.aoa_to_sheet(aoa); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, nombre);
      XLSX.writeFile(wb, 'Formularios_' + nombre + '_' + hoy() + '.xlsx');
    } catch (e) { toast('No se pudo armar el Excel: ' + (e.message || e), 'er'); }
  };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && FRM.modal) FRM.cerrar(); });

  const CSS = `
  .frmS.frm{max-width:1200px;margin:0 auto;padding:4px 0 40px}
  .frmS .frm-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:12px}
  .frmS .frm-tt{font-size:24px;font-weight:800;color:var(--ink)}.frmS .frm-s{font-size:13px;color:var(--muted)}
  .frmS .frm-acc{display:flex;gap:8px;flex-wrap:wrap}
  .frmS .frm-b{border:1.5px solid var(--line);background:#fff;border-radius:9px;padding:8px 14px;font-size:13px;font-weight:700;cursor:pointer;color:var(--ink)}
  .frmS .frm-b:hover{border-color:var(--blue)}.frmS .frm-b.pri{background:var(--blue);border-color:var(--blue);color:#fff}
  .frmS .frm-b.chico{padding:4px 9px;font-size:12px;margin-left:4px}
  .frmS .frm-tabs{display:flex;gap:4px;border-bottom:2px solid var(--line);margin-bottom:14px;overflow-x:auto}
  .frmS .frm-tabs button{border:none;background:none;padding:10px 16px;font-size:13px;font-weight:600;color:var(--muted);cursor:pointer;border-bottom:3px solid transparent;margin-bottom:-2px;white-space:nowrap}
  .frmS .frm-tabs button.on{color:var(--blue);border-bottom-color:var(--blue);font-weight:800}
  .frmS .frm-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px}
  .frmS .frm-kpi{background:#fff;border:1.5px solid var(--line);border-radius:14px;padding:12px 16px}
  .frmS .frm-kpi span{display:block;font-size:11px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
  .frmS .frm-kpi b{font-size:24px;font-weight:800;color:var(--ink)}.frmS .frm-kpi small{display:block;font-size:12px;color:#b45309}
  .frmS .frm-kpi.mal b{color:#dc2626}
  .frmS .frm-card{background:#fff;border:1.5px solid var(--line);border-radius:16px;padding:16px 18px;margin-bottom:14px}
  .frmS .frm-err{color:#b91c1c;background:#fef2f2;border-color:#fecaca}
  .frmS .frm-ct{font-size:15px;font-weight:800;color:var(--ink)}.frmS .frm-sub{font-size:12px;color:var(--muted);margin:3px 0 10px}
  .frmS .frm-t{width:100%;border-collapse:collapse;font-size:13px;min-width:0}
  .frmS .frm-t th{text-align:left;font-size:11px;font-weight:700;color:var(--muted);text-transform:uppercase;padding:7px 8px;border-bottom:1.5px solid var(--line);white-space:nowrap}
  .frmS .frm-t td{padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:middle}
  .frmS .frm-t .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  .frmS .frm-t tr.tot td{font-weight:800;background:#f8fafc}.frmS .frm-t tr.anul td{color:#94a3b8}
  .frmS .frm-t a{color:var(--blue);text-decoration:none}
  .frmS .frm-st{table-layout:auto}
.frmS .frm-st th{white-space:normal;font-size:10.5px;line-height:1.2}
.frmS .frm-st td{padding:6px 6px}
.frmS .frm-st th{padding:6px 6px}
.frmS .frm-clic{cursor:pointer}
.frmS .frm-clic:hover td{background:#f5f9ff}
.frmS .frm-mini{font-size:11px;color:var(--muted);font-weight:400;white-space:nowrap}
.frmS .frm-acc2{white-space:nowrap}
.frmS .frm-acc2 .frm-b.chico{margin:2px 0 2px 4px}
.frmS .frm-st .frm-min{width:52px}
@media (max-width:700px){.frmS .frm-st td,.frmS .frm-st th{padding:5px 4px;font-size:12px}.frmS .frm-acc2 .frm-b.chico{display:block;margin:2px 0 2px auto}}
.frmS .frm-min{width:64px;padding:4px 6px;border:1.5px solid var(--line);border-radius:7px;text-align:right}
  .frmS .frm-chip{display:inline-block;font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px}
  .frmS .frm-chip.verde{background:#dcfce7;color:#15803d}.frmS .frm-chip.amar{background:#fef3c7;color:#b45309}
  .frmS .frm-chip.rojo{background:#fee2e2;color:#b91c1c}.frmS .frm-chip.gris{background:#f1f5f9;color:#64748b}
  .frmS .frm-gr{font-size:11px;color:var(--muted)}.frmS .frm-vacio{color:var(--muted);text-align:center;padding:20px}
  .frmS .frm-pie{display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:12px}
  .frmS .frm-fil{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}
  .frmS .frm-fil input,.frmS .frm-fil select{padding:8px 10px;border:1.5px solid var(--line);border-radius:9px;font-size:13px}
  .frmS .frm-fil input{flex:1;min-width:200px}
  .frmS .frm-seg{display:flex;border:1.5px solid var(--line);border-radius:9px;overflow:hidden}
  .frmS .frm-seg button{border:none;background:#fff;padding:7px 12px;font-size:12px;font-weight:600;cursor:pointer;color:var(--muted)}
  .frmS .frm-seg button.on{background:var(--blue);color:#fff}
  .frmS .frm-rangos{display:flex;flex-wrap:wrap;gap:6px}
  .frmS .frm-rangos span{background:#f1f5f9;border-radius:8px;padding:4px 10px;font-size:12px;font-variant-numeric:tabular-nums}
  .frmS .frm-ov{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:9500;display:flex;align-items:flex-start;justify-content:center;padding:6vh 14px;overflow:auto}
  .frmS .frm-mod{background:#fff;border-radius:16px;padding:20px 22px;width:100%;max-width:640px;box-shadow:0 24px 60px rgba(0,0,0,.25)}
  .frmS .frm-mt{font-size:18px;font-weight:800;color:var(--ink);margin-bottom:8px}
  .frmS .frm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:8px 0}
  .frmS label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:var(--muted)}
  .frmS label small{font-weight:600}.frmS .frm-full{margin-top:10px}
  .frmS .frm-mod input,.frmS .frm-mod select{padding:9px 10px;border:1.5px solid var(--line);border-radius:9px;font-size:14px;color:var(--ink);font-weight:500}
  .frmS .frm-prev{background:#eff6ff;border-radius:9px;padding:8px 12px;font-size:13px;color:var(--ink);margin-top:6px}
  .frmS .frm-prev:empty{display:none}
  .frmS .frm-nums{display:flex;flex-wrap:wrap;gap:6px;max-height:190px;overflow:auto;padding:4px 0;margin-top:4px}
  .frmS .frm-numsel{display:flex!important;flex-direction:row!important;align-items:center;gap:6px;margin:0}
  .frmS .frm-numsel .frm-b{margin:0}
  .frmS .frm-numsel span{font-size:12px;color:var(--muted);min-width:14px;text-align:right}
  .frmS .frm-numsel select{min-width:150px;font-variant-numeric:tabular-nums;font-weight:600}
  .frmS .frm-tipos{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
  .frmS .frm-tipos button{border:1.5px solid var(--line);background:#fff;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer}
  .frmS .frm-tipos button.on{border-color:var(--blue);background:#eff6ff;color:var(--blue)}
  .frmS .frm-res{display:flex;flex-direction:column;gap:4px;margin-top:6px;max-height:220px;overflow:auto}
  .frmS .frm-res button{text-align:left;border:1px solid var(--line);background:#fff;border-radius:8px;padding:7px 10px;font-size:13px;cursor:pointer}
  .frmS .frm-res button:hover{background:#eff6ff;border-color:var(--blue)}
  .frmS .frm-elegido{margin-top:10px;background:#f0fdf4;border:1.5px solid #bbf7d0;border-radius:10px;padding:9px 12px;font-size:13px}
  .frmS .frm-escs{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:12px}
  .frmS .frm-escb{border:1.5px solid var(--line);border-radius:12px;padding:12px}
  .frmS .frm-rangos a{color:#b91c1c;text-decoration:none;margin-left:4px}
  @media (max-width:700px){.frmS .frm-t{font-size:12px}}`;
})();

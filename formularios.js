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
    ['solicitud', '🚗', 'Solicitud'], ['sociedad', '🏢', 'Sociedad'], ['copia', '📄', 'Copia registral'],
    ['empleado', '🏦', 'Empleado de banco'], ['informe', '🧾', 'Informe banco'], ['cordoba', '📍', 'Trámite Córdoba'], ['otro', '✏️', 'Otro']
  ];
  const tipoNom = t => (TIPOS.find(x => x[0] === t) || [, '', t || '—'])[2];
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
    const root = document.getElementById('v-formularios'); if (!root) return;
    const ed = FRM.puedeEditar();
    let body;
    if (FRM.err) body = `<div class="frm-card frm-err">⚠️ ${esc(FRM.err)}</div>`;
    else if (!FRM.ok) body = `<div class="frm-card" style="text-align:center;color:var(--muted);padding:50px">⏳ Cargando formularios…</div>`;
    else body = FRM.tab === 'pedidos' ? vPedidos(ed) : FRM.tab === 'hist' ? vHist(ed) : vStock(ed);
    const tab = (k, t) => `<button class="${FRM.tab === k ? 'on' : ''}" onclick="FRM.ir('${k}')">${t}</button>`;
    root.innerHTML = `<style>${CSS}</style><div class="frm">
      <div class="frm-head"><div><button class="frm-b chico" style="margin:0 0 8px" onclick="volverAlPanelPrincipal()">← Panel</button><div class="frm-tt">📄 Formularios</div><div class="frm-s">Stock, pedidos y para qué se usa cada número</div></div>
        <div class="frm-acc">${ed && FRM.ok ? `<button class="frm-b pri" onclick="FRM.abrirUsar()">✍️ Usar formularios</button><button class="frm-b" onclick="FRM.abrirPedido()">📦 Nuevo pedido</button>` : ''}<button class="frm-b" onclick="FRM.cargar()">🔄</button></div></div>
      <div class="frm-tabs">${tab('stock', '📊 Stock')}${tab('pedidos', '📦 Pedidos y llegadas')}${tab('hist', '🗂 Uso e historial')}</div>
      ${body}</div>${FRM.modal ? `<div class="frm-ov" onclick="if(event.target===this)FRM.cerrar()"><div class="frm-mod">${FRM.modal}</div></div>` : ''}`;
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
      <div class="frm-card"><div class="frm-ct">Stock por producto</div><div class="frm-sub">Tocá un producto para ver qué números quedan. “Mínimo”: cuando el stock llega a ese número, se marca como bajo.</div>
      <div style="overflow-x:auto"><table class="frm-t"><thead><tr><th>Producto</th><th class="n">Disponibles</th><th class="n">En camino</th><th class="n">Usados (mes)</th><th class="n">Próximo número</th><th class="n">Mínimo</th><th>Estado</th><th></th></tr></thead><tbody>
      ${L.map(r => `<tr><td><a href="#" onclick="FRM.verProd('${esc(r.p.codigo)}');return false"><b>${esc(r.p.codigo)}</b></a></td><td class="n"><b>${nF(r.disp)}</b></td><td class="n">${r.camino ? nF(r.camino) : '—'}</td><td class="n">${r.usadoMes || '—'}</td><td class="n">${r.prox === null ? '—' : nF(r.prox)}</td>
        <td class="n">${ed ? `<input class="frm-min" type="number" min="0" value="${r.p.minimo || 0}" onchange="FRM.minimo('${esc(r.p.codigo)}',this.value)">` : (r.p.minimo || '—')}</td><td>${estado(r)}</td>
        <td class="n">${ed ? `${r.disp ? `<button class="frm-b chico" onclick="FRM.abrirUsar('${esc(r.p.codigo)}')">Usar</button>` : ''}<button class="frm-b chico" onclick="FRM.abrirPedido('${esc(r.p.codigo)}')">Pedir</button>` : ''}</td></tr>`).join('')}
      <tr class="tot"><td>Total</td><td class="n">${nF(tot.disp)}</td><td class="n">${nF(tot.camino)}</td><td class="n">${nF(tot.usadoMes)}</td><td colspan="4"></td></tr>
      </tbody></table></div><div class="frm-pie"><button class="frm-b" onclick="FRM.excel(this.closest('.frm-card').querySelector('table'),'Stock')">📊 Excel</button></div></div>`;
  }
  FRM.verProd = function (cod) {
    const rs = rangos(cod), us = FRM.uni.filter(u => u.producto === cod && u.estado !== 'disponible').sort((a, b) => String(b.uso_fecha || '').localeCompare(String(a.uso_fecha || '')) || b.numero - a.numero).slice(0, 15);
    FRM.modal = `<div class="frm-mt">📄 ${esc(cod)}</div>
      <div class="frm-ct" style="margin-top:6px">Números disponibles</div>
      ${rs.length ? `<div class="frm-rangos">${rs.map(([a, b]) => `<span>${rangoTxt(a, b)}</span>`).join('')}</div>` : '<div class="frm-sub">No queda ninguno.</div>'}
      <div class="frm-ct" style="margin-top:14px">Últimos usados</div>
      ${us.length ? `<table class="frm-t"><tbody>${us.map(u => `<tr><td class="n">${nF(u.numero)}</td><td>${fD(u.uso_fecha)}</td><td>${u.estado === 'anulado' ? '<span class="frm-chip rojo">Anulado</span>' : tipoIc(u.uso_tipo) + ' ' + esc(tipoNom(u.uso_tipo))}</td><td>${esc(u.uso_desc || u.obs || '')}</td></tr>`).join('')}</tbody></table>` : '<div class="frm-sub">Todavía no se usó ninguno.</div>'}
      <div class="frm-pie"><button class="frm-b" onclick="FRM.cerrar()">Cerrar</button></div>`;
    FRM.render();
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
        <td class="n">${ed && x.estado === 'pedido' ? `<button class="frm-b chico pri" onclick="FRM.abrirLlego(${x.id})">📦 Llegó</button><button class="frm-b chico" onclick="FRM.cancelarPedido(${x.id})">Cancelar</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="frm-vacio">No hay pedidos acá</td></tr>'}
      </tbody></table></div><div class="frm-pie"><button class="frm-b" onclick="FRM.excel(this.closest('.frm-card').querySelector('table'),'Pedidos')">📊 Excel</button></div></div>`;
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
        <td class="n">${ed ? `<button class="frm-b chico" title="Volver a dejarlo disponible (si se cargó por error)" onclick="FRM.liberar(${u.id})">↩</button>${u.estado === 'usado' ? `<button class="frm-b chico" title="Anular (roto, mal llenado…)" onclick="FRM.anular(${u.id})">❌</button>` : ''}` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="frm-vacio">Sin resultados</td></tr>'}
      </tbody></table></div>
      <div class="frm-pie">${total > 300 ? `<span class="frm-gr">Se muestran 300 de ${nF(total)}: usá los filtros.</span>` : `<span class="frm-gr">${nF(total)} número${total === 1 ? '' : 's'}</span>`}<button class="frm-b" onclick="FRM.excel(this.closest('.frm-card').querySelector('table'),'Uso')">📊 Excel</button></div></div>`;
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
  FRM.abrirUsar = function (prod) {
    const R = resumen(), conStock = FRM.prod.filter(p => p.activo !== false && R[p.codigo].disp);
    if (!conStock.length) { toast('No hay formularios disponibles: primero cargá una llegada', 'warn'); return; }
    if (!prod || !R[prod]?.disp) prod = conStock[0].codigo;
    FRM.u = { prod, cant: 1, desde: '', tipo: 'solicitud', ref: null, desc: '', q: '', res: [] };
    usarModal();
  };
  function usarModal() {
    const u = FRM.u, R = resumen(), r = R[u.prod];
    const disp = FRM.uni.filter(x => x.producto === u.prod && x.estado === 'disponible' && (!u.desde || Number(x.numero) >= Number(u.desde))).map(x => Number(x.numero)).sort((a, b) => a - b).slice(0, u.cant);
    FRM.modal = `<div class="frm-mt">✍️ Usar formularios</div>
      <div class="frm-grid">
        <label>Producto<select onchange="FRM.u.prod=this.value;FRM.u.desde='';FRM.uRender()">${FRM.prod.filter(p => p.activo !== false && R[p.codigo].disp).map(p => `<option${p.codigo === u.prod ? ' selected' : ''}>${esc(p.codigo)}</option>`).join('')}</select><small>${nF(r.disp)} disponibles</small></label>
        <label>Cantidad<input type="number" min="1" max="${r.disp}" value="${u.cant}" onchange="FRM.u.cant=Math.max(1,Math.min(${r.disp},parseInt(this.value,10)||1));FRM.uRender()"></label>
        <label>Desde el número (opcional)<input inputmode="numeric" placeholder="próximo: ${nF(r.prox)}" value="${esc(u.desde)}" onchange="FRM.u.desde=this.value.replace(/\\D/g,'');FRM.uRender()"></label>
      </div>
      <div class="frm-prev">${disp.length === u.cant ? `Se usan: <b>${disp.map(nF).join(', ')}</b>` : `<span style="color:#b91c1c">No hay ${u.cant} disponibles desde ese número</span>`}</div>
      <div class="frm-ct" style="margin-top:12px">¿Para qué?</div>
      <div class="frm-tipos">${TIPOS.map(t => `<button class="${u.tipo === t[0] ? 'on' : ''}" onclick="FRM.u.tipo='${t[0]}';FRM.u.ref=null;FRM.u.desc='';FRM.u.res=[];FRM.u.q='';FRM.uRender()">${t[1]} ${t[2]}</button>`).join('')}</div>
      ${u.tipo === 'otro' ? `<label class="frm-full">Detalle<input id="fu-desc" value="${esc(u.desc)}" placeholder="Ej: dominio y nombre, o para qué se usó" oninput="FRM.u.desc=this.value"></label>`
        : u.ref ? `<div class="frm-elegido">${tipoIc(u.tipo)} <b>${esc(u.desc)}</b> <button class="frm-b chico" onclick="FRM.u.ref=null;FRM.u.desc='';FRM.uRender()">Cambiar</button></div>`
        : `<label class="frm-full">Buscar ${esc(tipoNom(u.tipo).toLowerCase())}<input id="fu-q" value="${esc(u.q)}" placeholder="Dominio, nombre${u.tipo === 'sociedad' ? ', CUIT' : ''}${['copia', 'empleado', 'informe'].includes(u.tipo) ? ', N° de trámite' : ''}…" oninput="FRM.u.q=this.value;clearTimeout(FRM._t);FRM._t=setTimeout(FRM.buscar,300)"></label>
           <div class="frm-res">${u.res.map((x, i) => `<button onclick="FRM.elegir(${i})">${esc(x.txt)}</button>`).join('') || (u.q.trim().length >= 2 ? '<div class="frm-gr">Sin resultados</div>' : '<div class="frm-gr">Escribí al menos 2 letras</div>')}</div>`}
      <label class="frm-full">Nota (opcional)<input id="fu-obs" placeholder="Ej: va con el 08 del mismo trámite"></label>
      <div class="frm-pie"><button class="frm-b" onclick="FRM.cerrar()">Cancelar</button><button class="frm-b pri" onclick="FRM.guardarUso()">Guardar</button></div>`;
    FRM.render();
  }
  FRM.uRender = function () { const o = document.getElementById('fu-obs')?.value; usarModal(); if (o) { const e = document.getElementById('fu-obs'); if (e) e.value = o; } const q = document.getElementById('fu-q'); if (q) { q.focus(); q.setSelectionRange(q.value.length, q.value.length); } };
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
    if (u.tipo === 'otro' ? !u.desc : !u.ref) { toast(u.tipo === 'otro' ? 'Escribí para qué se usó' : 'Elegí a qué corresponde', 'warn'); return; }
    const obs = (document.getElementById('fu-obs')?.value || '').trim();
    const r = await SB.rpc('form_usar', { p_producto: u.prod, p_cantidad: u.cant, p_desde: u.desde ? Number(u.desde) : null, p_tipo: u.tipo, p_ref: u.ref, p_desc: u.desc, p_fecha: hoy(), p_quien: quien(), p_obs: obs });
    if (r.error) { toast(r.error.message, 'er'); return; }
    toast(`Usado${u.cant > 1 ? 's' : ''}: ${u.prod} N° ${(r.data?.numeros || []).map(nF).join(', ')} ✓`, 'ok');
    FRM.modal = null; FRM.u = null; await FRM.cargar(true);
  };
  FRM.liberar = async function (id) {
    const x = FRM.uni.find(u => u.id === id); if (!x) return;
    if (!confirm(`¿Volver a dejar disponible el ${x.producto} N° ${nF(x.numero)}? Se borra para qué se había usado.`)) return;
    const { error } = await SB.from('form_unidades').update({ estado: 'disponible', uso_tipo: null, uso_ref: null, uso_desc: null, uso_fecha: null, uso_por: null, obs: null, updated_at: new Date().toISOString() }).eq('id', id);
    if (error) { toast('Error: ' + error.message, 'er'); return; }
    await FRM.cargar(true);
  };
  FRM.anular = async function (id) {
    const x = FRM.uni.find(u => u.id === id); if (!x) return;
    const m = prompt(`Anular el ${x.producto} N° ${nF(x.numero)}. ¿Motivo? (roto, mal llenado…)`); if (m === null) return;
    const { error } = await SB.from('form_unidades').update({ estado: 'anulado', obs: (m.trim() || 'Anulado') + (x.uso_desc ? ' · era: ' + x.uso_desc : ''), uso_fecha: hoy(), uso_por: quien(), updated_at: new Date().toISOString() }).eq('id', id);
    if (error) { toast('Error: ' + error.message, 'er'); return; }
    await FRM.cargar(true);
  };

  FRM.excel = async function (t, nombre) {
    try {
      if (!window.XLSX) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      const tx = c => { const i = c.querySelector('input'); return (i ? i.value : String(c.textContent || '')).replace(/\s+/g, ' ').trim(); };
      const aoa = [...t.rows].map(r => [...r.cells].map(c => { const v = tx(c); return /^\d{1,3}(\.\d{3})*$/.test(v) ? Number(v.replace(/\./g, '')) : v; }));
      const ws = XLSX.utils.aoa_to_sheet(aoa); const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, nombre);
      XLSX.writeFile(wb, 'Formularios_' + nombre + '_' + hoy() + '.xlsx');
    } catch (e) { toast('No se pudo armar el Excel: ' + (e.message || e), 'er'); }
  };
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && FRM.modal && document.getElementById('v-formularios')?.offsetParent) FRM.cerrar(); });

  const CSS = `
  #v-formularios .frm{max-width:1200px;margin:0 auto;padding:4px 0 40px}
  #v-formularios .frm-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;margin-bottom:12px}
  #v-formularios .frm-tt{font-size:24px;font-weight:800;color:var(--ink)}#v-formularios .frm-s{font-size:13px;color:var(--muted)}
  #v-formularios .frm-acc{display:flex;gap:8px;flex-wrap:wrap}
  #v-formularios .frm-b{border:1.5px solid var(--line);background:#fff;border-radius:9px;padding:8px 14px;font-size:13px;font-weight:700;cursor:pointer;color:var(--ink)}
  #v-formularios .frm-b:hover{border-color:var(--blue)}#v-formularios .frm-b.pri{background:var(--blue);border-color:var(--blue);color:#fff}
  #v-formularios .frm-b.chico{padding:4px 9px;font-size:12px;margin-left:4px}
  #v-formularios .frm-tabs{display:flex;gap:4px;border-bottom:2px solid var(--line);margin-bottom:14px;overflow-x:auto}
  #v-formularios .frm-tabs button{border:none;background:none;padding:10px 16px;font-size:13px;font-weight:600;color:var(--muted);cursor:pointer;border-bottom:3px solid transparent;margin-bottom:-2px;white-space:nowrap}
  #v-formularios .frm-tabs button.on{color:var(--blue);border-bottom-color:var(--blue);font-weight:800}
  #v-formularios .frm-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin-bottom:14px}
  #v-formularios .frm-kpi{background:#fff;border:1.5px solid var(--line);border-radius:14px;padding:12px 16px}
  #v-formularios .frm-kpi span{display:block;font-size:11px;font-weight:700;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
  #v-formularios .frm-kpi b{font-size:24px;font-weight:800;color:var(--ink)}#v-formularios .frm-kpi small{display:block;font-size:12px;color:#b45309}
  #v-formularios .frm-kpi.mal b{color:#dc2626}
  #v-formularios .frm-card{background:#fff;border:1.5px solid var(--line);border-radius:16px;padding:16px 18px;margin-bottom:14px}
  #v-formularios .frm-err{color:#b91c1c;background:#fef2f2;border-color:#fecaca}
  #v-formularios .frm-ct{font-size:15px;font-weight:800;color:var(--ink)}#v-formularios .frm-sub{font-size:12px;color:var(--muted);margin:3px 0 10px}
  #v-formularios .frm-t{width:100%;border-collapse:collapse;font-size:13px}
  #v-formularios .frm-t th{text-align:left;font-size:11px;font-weight:700;color:var(--muted);text-transform:uppercase;padding:7px 8px;border-bottom:1.5px solid var(--line);white-space:nowrap}
  #v-formularios .frm-t td{padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:middle}
  #v-formularios .frm-t .n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  #v-formularios .frm-t tr.tot td{font-weight:800;background:#f8fafc}#v-formularios .frm-t tr.anul td{color:#94a3b8}
  #v-formularios .frm-t a{color:var(--blue);text-decoration:none}
  #v-formularios .frm-min{width:64px;padding:4px 6px;border:1.5px solid var(--line);border-radius:7px;text-align:right}
  #v-formularios .frm-chip{display:inline-block;font-size:11px;font-weight:700;padding:3px 8px;border-radius:999px}
  #v-formularios .frm-chip.verde{background:#dcfce7;color:#15803d}#v-formularios .frm-chip.amar{background:#fef3c7;color:#b45309}
  #v-formularios .frm-chip.rojo{background:#fee2e2;color:#b91c1c}#v-formularios .frm-chip.gris{background:#f1f5f9;color:#64748b}
  #v-formularios .frm-gr{font-size:11px;color:var(--muted)}#v-formularios .frm-vacio{color:var(--muted);text-align:center;padding:20px}
  #v-formularios .frm-pie{display:flex;justify-content:flex-end;align-items:center;gap:8px;margin-top:12px}
  #v-formularios .frm-fil{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:10px}
  #v-formularios .frm-fil input,#v-formularios .frm-fil select{padding:8px 10px;border:1.5px solid var(--line);border-radius:9px;font-size:13px}
  #v-formularios .frm-fil input{flex:1;min-width:200px}
  #v-formularios .frm-seg{display:flex;border:1.5px solid var(--line);border-radius:9px;overflow:hidden}
  #v-formularios .frm-seg button{border:none;background:#fff;padding:7px 12px;font-size:12px;font-weight:600;cursor:pointer;color:var(--muted)}
  #v-formularios .frm-seg button.on{background:var(--blue);color:#fff}
  #v-formularios .frm-rangos{display:flex;flex-wrap:wrap;gap:6px}
  #v-formularios .frm-rangos span{background:#f1f5f9;border-radius:8px;padding:4px 10px;font-size:12px;font-variant-numeric:tabular-nums}
  #v-formularios .frm-ov{position:fixed;inset:0;background:rgba(15,23,42,.45);z-index:9500;display:flex;align-items:flex-start;justify-content:center;padding:6vh 14px;overflow:auto}
  #v-formularios .frm-mod{background:#fff;border-radius:16px;padding:20px 22px;width:100%;max-width:640px;box-shadow:0 24px 60px rgba(0,0,0,.25)}
  #v-formularios .frm-mt{font-size:18px;font-weight:800;color:var(--ink);margin-bottom:8px}
  #v-formularios .frm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:8px 0}
  #v-formularios label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:700;color:var(--muted)}
  #v-formularios label small{font-weight:600}#v-formularios .frm-full{margin-top:10px}
  #v-formularios .frm-mod input,#v-formularios .frm-mod select{padding:9px 10px;border:1.5px solid var(--line);border-radius:9px;font-size:14px;color:var(--ink);font-weight:500}
  #v-formularios .frm-prev{background:#eff6ff;border-radius:9px;padding:8px 12px;font-size:13px;color:var(--ink);margin-top:6px}
  #v-formularios .frm-prev:empty{display:none}
  #v-formularios .frm-tipos{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}
  #v-formularios .frm-tipos button{border:1.5px solid var(--line);background:#fff;border-radius:999px;padding:6px 12px;font-size:12px;font-weight:600;cursor:pointer}
  #v-formularios .frm-tipos button.on{border-color:var(--blue);background:#eff6ff;color:var(--blue)}
  #v-formularios .frm-res{display:flex;flex-direction:column;gap:4px;margin-top:6px;max-height:220px;overflow:auto}
  #v-formularios .frm-res button{text-align:left;border:1px solid var(--line);background:#fff;border-radius:8px;padding:7px 10px;font-size:13px;cursor:pointer}
  #v-formularios .frm-res button:hover{background:#eff6ff;border-color:var(--blue)}
  #v-formularios .frm-elegido{margin-top:10px;background:#f0fdf4;border:1.5px solid #bbf7d0;border-radius:10px;padding:9px 12px;font-size:13px}
  @media (max-width:700px){#v-formularios .frm-t{font-size:12px}}`;
})();

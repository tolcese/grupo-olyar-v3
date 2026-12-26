// ══════════════════════════════════════════════════════════════
// v3.9.338 · 👶 MI HIJO — sección privada de admin y tolcese (la base tampoco le contesta a nadie más: sesion_hijo()).
// Tablas: hijo_items (todo, por tipo), hijo_copias (copia diaria propia). Carpeta: "hijo". SQL: sql/hijo.sql.
// Los gastos NO tocan Caja ni Contabilidad. Un gasto es: tipo «gasto», o una compra comprada / cuota pagada / turno hecho / trámite hecho con monto
// (no se duplica la fila: se edita siempre en su origen).
// Usa globales: SB, ME, toast, showV, _sbAll, _puedeHijo
// ══════════════════════════════════════════════════════════════
(function () {
  'use strict';
  const H = window.HIJO = { rows: [], tab: 'resumen', f: { comp: 'faltan', mes: '' }, cargado: false, err: null, form: null };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const hoy = () => iso(new Date());
  const fD = v => v ? String(v).slice(8, 10) + '/' + String(v).slice(5, 7) + '/' + String(v).slice(2, 4) : '';
  const dias = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 864e5);
  const $ = v => '$ ' + Math.round(Number(v) || 0).toLocaleString('es-AR');
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const mesN = m => MESES[Number(m.slice(5, 7)) - 1] + ' ' + m.slice(0, 4);
  // "1.234,50" / "3,45" / "3.45" → número. En plata, "15.000" es quince mil; en peso/altura el punto es decimal.
  const numIn = (v, plata) => {
    let s = String(v ?? '').replace(/[$\s]/g, ''); if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (plata && /^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return /^\d+(\.\d+)?$/.test(s) ? Math.round(Number(s) * 1000) / 1000 : NaN;
  };
  const de = t => H.rows.filter(r => r.tipo === t);
  const ficha = () => (de('ficha')[0] || {}).datos || {};
  const pagan = () => { const l = String(ficha().pagan || '').split(',').map(x => x.trim()).filter(Boolean); return l.length ? l : ['Terce', 'Mi pareja', 'Familia']; };
  const puede = () => typeof _puedeHijo === 'function' && _puedeHijo();

  // ── formularios: [campo, nombre, tipo de campo, opciones]. Los campos con "d." van adentro de datos ──
  const CAT_GASTO = ['Salud', 'Dormir', 'Paseo', 'Higiene', 'Ropa', 'Alimentación', 'Cuarto', 'Jardín', 'Trámites', 'Regalos', 'Otros'];
  const CAT_COMPRA = ['Dormir', 'Paseo', 'Higiene', 'Ropa', 'Alimentación', 'Salud', 'Cuarto', 'Juguetes', 'Otros'];
  const MEDIOS = ['', 'Efectivo', 'Transferencia', 'Débito', 'Crédito', 'Mercado Pago'];
  const PAGO = [['monto', 'Monto', 'plata'], ['pago', 'Quién pagó', 'pago'], ['medio', 'Medio de pago', 'sel', MEDIOS]];
  const T = {
    ficha: { n: 'Datos', ic: '👶', campos: [['d.nombre', 'Nombre', 'txt'], ['d.fpp', 'Fecha probable de parto', 'fecha'], ['d.nacimiento', 'Fecha de nacimiento (cuando nazca)', 'fecha'], ['d.nac_hora', 'Hora de nacimiento', 'hora'],
      ['d.sanatorio', 'Sanatorio', 'txt'], ['d.sanatorio_tel', 'Teléfono / dirección del sanatorio', 'txt'], ['d.obstetra', 'Obstetra', 'txt'], ['d.obstetra_tel', 'Teléfono del obstetra', 'txt'], ['d.pediatra', 'Pediatra', 'txt'], ['d.pediatra_tel', 'Teléfono del pediatra', 'txt'],
      ['d.obra', 'Obra social / prepaga', 'txt'], ['d.afiliado', 'N° de afiliado', 'txt'], ['d.dni', 'DNI', 'txt'], ['d.grupo', 'Grupo sanguíneo', 'txt'], ['d.alergias', 'Alergias', 'txt'], ['d.pagan', 'Quiénes pagan gastos (separados por coma)', 'txt'], ['notas', 'Notas', 'area']] },
    turno: { n: 'Turno', ic: '🩺', hecho: 'Ya fuimos', campos: [['titulo', 'Qué es *', 'txt', 'Ej: Ecografía, control, pediatra'], ['categoria', 'Tipo', 'sel', ['Control de embarazo', 'Ecografía', 'Estudio / análisis', 'Pediatra', 'Especialista', 'Guardia', 'Curso', 'Otro']], ['fecha', 'Fecha *', 'fecha'], ['hora', 'Hora', 'hora'],
      ['d.profesional', 'Profesional', 'txt'], ['d.lugar', 'Lugar', 'txt'], ['d.preguntas', 'Preguntas para llevar', 'area'], ['d.resultado', 'Qué dijeron / resultado', 'area'], ...PAGO, ['hecho', 'Ya fuimos', 'si'], ['archivos', 'Recetas, órdenes, estudios', 'arch']] },
    vacuna: { n: 'Vacuna', ic: '💉', hecho: 'Dada', campos: [['titulo', 'Vacuna *', 'txt'], ['d.dosis', 'Dosis', 'txt', 'Ej: 1ª dosis'], ['fecha', 'Fecha (prevista o dada)', 'fecha'], ['d.lugar', 'Lugar', 'txt'], ['d.lote', 'Lote', 'txt'], ['notas', 'Notas / reacción', 'area'], ['hecho', 'Ya se la dieron', 'si'], ['archivos', 'Foto de la libreta', 'arch']] },
    remedio: { n: 'Remedio', ic: '💊', hecho: 'Terminado', campos: [['titulo', 'Remedio *', 'txt'], ['d.dosis', 'Dosis', 'txt', 'Como dice la receta'], ['d.cada', 'Cada cuánto', 'txt', 'Ej: cada 8 horas'], ['fecha', 'Desde', 'fecha'], ['d.hasta', 'Hasta', 'fecha'], ['d.profesional', 'Lo recetó', 'txt'], ['notas', 'Notas', 'area'], ['hecho', 'Terminado', 'si'], ['archivos', 'Receta', 'arch']] },
    compra: { n: 'Compra', ic: '🛒', campos: [['titulo', 'Qué falta *', 'txt'], ['categoria', 'Categoría', 'sel', CAT_COMPRA], ['d.prioridad', 'Prioridad', 'sel', ['Alta', 'Media', 'Baja']], ['d.estimado', 'Precio estimado', 'plata'], ['d.link', 'Link', 'txt', 'https://…'], ['notas', 'Notas', 'area'], ['archivos', 'Fotos / ticket', 'arch']] },
    comprada: { n: 'Compra', ic: '🛒', campos: [['titulo', 'Qué *', 'txt'], ['categoria', 'Categoría', 'sel', CAT_COMPRA], ['d.pagado_el', 'Fecha de compra *', 'fecha'], ['monto', 'Cuánto salió', 'plata'], ['pago', 'Quién pagó', 'pago'], ['medio', 'Medio de pago', 'sel', MEDIOS], ['notas', 'Notas', 'area'], ['archivos', 'Ticket / garantía', 'arch']] },
    regalada: { n: 'Regalo', ic: '🎁', campos: [['titulo', 'Qué *', 'txt'], ['categoria', 'Categoría', 'sel', CAT_COMPRA], ['d.regalo_de', '¿Quién lo regaló?', 'txt'], ['d.pagado_el', 'Fecha', 'fecha'], ['notas', 'Notas', 'area']] },
    gasto: { n: 'Gasto', ic: '💵', campos: [['titulo', 'En qué *', 'txt'], ['fecha', 'Fecha *', 'fecha'], ['monto', 'Monto *', 'plata'], ['categoria', 'Categoría', 'sel', CAT_GASTO], ['pago', 'Quién pagó', 'pago'], ['medio', 'Medio de pago', 'sel', MEDIOS], ['notas', 'Notas', 'area'], ['archivos', 'Ticket / factura', 'arch']] },
    bolso: { n: 'Cosa del bolso', ic: '🧳', campos: [['titulo', 'Qué llevar *', 'txt'], ['categoria', 'Para', 'sel', ['Papeles', 'Mamá', 'Bebé', 'Acompañante']], ['hecho', 'Ya está en el bolso', 'si']] },
    tramite: { n: 'Trámite', ic: '📋', hecho: 'Hecho', campos: [['titulo', 'Trámite *', 'txt'], ['fecha', 'Fecha o vencimiento', 'fecha'], ['hora', 'Hora', 'hora'], ['d.lugar', 'Lugar', 'txt'], ['notas', 'Notas', 'area'], ...PAGO, ['hecho', 'Hecho', 'si'], ['archivos', 'Archivos', 'arch']] },
    nombre: { n: 'Nombre', ic: '✨', campos: [['titulo', 'Nombre *', 'txt'], ['categoria', 'Para', 'sel', ['Cualquiera', 'Nena', 'Varón']], ['notas', 'Por qué / significado', 'area']] },
    medida: { n: 'Medición', ic: '📏', campos: [['fecha', 'Fecha *', 'fecha'], ['d.peso', 'Peso (kg)', 'num', 'Ej: 3,450'], ['d.altura', 'Altura (cm)', 'num'], ['d.cabeza', 'Contorno de cabeza (cm)', 'num'], ['d.ropa', 'Talle de ropa', 'txt'], ['d.calzado', 'Talle de calzado', 'txt'], ['notas', 'Notas', 'area']] },
    jardin: { n: 'Jardín', ic: '🎒', hecho: 'Hecho / pagado', campos: [['titulo', 'Qué es *', 'txt'], ['categoria', 'Tipo', 'sel', ['Cuota', 'Matrícula', 'Reunión', 'Acto', 'Materiales', 'Otro']], ['fecha', 'Fecha o vencimiento', 'fecha'], ['hora', 'Hora', 'hora'], ['d.lugar', 'Lugar', 'txt'], ...PAGO, ['d.pagado_el', 'Pagado el', 'fecha'], ['notas', 'Notas', 'area'], ['hecho', 'Hecho / pagado', 'si'], ['archivos', 'Archivos', 'arch']] },
    archivo: { n: 'Archivo', ic: '📎', campos: [['titulo', 'Nombre *', 'txt'], ['categoria', 'Tipo', 'sel', ['Ecografía', 'Estudio', 'Receta', 'Foto', 'Papeles', 'Otro']], ['fecha', 'Fecha', 'fecha'], ['notas', 'Notas', 'area'], ['archivos', 'Archivos', 'arch']] }
  };
  const variante = r => r.tipo === 'compra' && r.hecho ? (r.datos.estado === 'regalo' ? 'regalada' : 'comprada') : r.tipo;
  const get = (r, k) => k.startsWith('d.') ? r.datos[k.slice(2)] : r[k];

  // ── gastos: una sola cuenta para todo ──
  const gastos = () => H.rows.filter(r => Number(r.monto) > 0 && (r.tipo === 'gasto' || (r.hecho && ['turno', 'tramite', 'jardin'].includes(r.tipo)) || (r.tipo === 'compra' && r.hecho && r.datos.estado !== 'regalo')))
    .map(r => ({ r, f: r.datos.pagado_el || r.fecha || String(r.created_at || '').slice(0, 10), cat: r.tipo === 'turno' ? 'Salud' : r.tipo === 'jardin' ? 'Jardín' : r.tipo === 'tramite' ? 'Trámites' : r.categoria || 'Otros', pago: r.pago || 'Sin anotar', m: Number(r.monto) }))
    .sort((a, b) => a.f < b.f ? 1 : a.f > b.f ? -1 : b.r.id - a.r.id);
  const suma = (L, k) => { const o = {}; L.forEach(x => { o[x[k]] = (o[x[k]] || 0) + x.m; }); return Object.entries(o).sort((a, b) => b[1] - a[1]); };

  // ── datos ──
  H.init = async () => {
    if (!puede()) return;
    H.render();
    const r = await _sbAll(() => SB.from('hijo_items').select('*').order('id'));
    const v = document.getElementById('v-hijo'); if (!puede() || !v || v.style.display === 'none') return;   // salió mientras cargaba: no se guarda nada
    H.err = r.error ? (r.error.message || 'error') : null;
    if (!r.error) { H.rows = r.data; H.cargado = true; }
    H.render();
  };
  H.limpiar = () => { H.rows = []; H.cargado = false; H.err = null; H.cerrar(); const c = document.getElementById('v-hijo'); if (c) c.innerHTML = ''; };
  const poner = row => { const i = H.rows.findIndex(x => x.id === row.id); if (i < 0) H.rows.push(row); else H.rows[i] = row; };
  const guardar = async (id, cambios) => {
    const q = id ? SB.from('hijo_items').update(cambios).eq('id', id) : SB.from('hijo_items').insert(cambios);
    const { data, error } = await q.select().single();
    if (error) { toast('No se pudo guardar: ' + esc(error.message), 'er'); return null; }
    poner(data); return data;
  };
  H.tilde = async (id, on) => {
    const r = H.rows.find(x => x.id === id); if (!r) return;
    if (r.tipo === 'jardin' && on && Number(r.monto) > 0 && !r.datos.pagado_el) { await guardar(id, { hecho: true, datos: { ...r.datos, pagado_el: hoy() } }); }
    else await guardar(id, { hecho: on });
    H.render();
  };
  H.fav = async id => { const r = H.rows.find(x => x.id === id); if (r) { await guardar(id, { datos: { ...r.datos, fav: !r.datos.fav } }); H.render(); } };
  H.aFaltar = async id => { const r = H.rows.find(x => x.id === id); if (!r || !confirm('¿Vuelve a la lista de lo que falta? Deja de contar como gasto.')) return;
    const d = { ...r.datos }; delete d.estado; delete d.pagado_el; delete d.regalo_de; if (await guardar(id, { hecho: false, monto: null, pago: null, medio: null, datos: d })) { H.cerrar(); H.render(); } };
  H.borrar = async id => {
    const r = H.rows.find(x => x.id === id); if (!r || !confirm('¿Borrar «' + (r.titulo || T[r.tipo].n) + '»' + (r.archivos.length ? ' y sus archivos' : '') + '? No se puede deshacer.')) return;
    const { error } = await SB.from('hijo_items').delete().eq('id', id);
    if (error) { toast('No se pudo borrar: ' + esc(error.message), 'er'); return; }
    if (r.archivos.length) await SB.storage.from('hijo').remove(r.archivos.map(a => a.path));
    H.rows = H.rows.filter(x => x.id !== id); H.cerrar(); H.render(); toast('Borrado');
  };
  H.verArch = async (id, i) => {
    const a = (H.rows.find(x => x.id === id) || { archivos: [] }).archivos[i]; if (!a) return;
    const w = window.open('', '_blank');   // se abre antes del pedido: si no, el navegador lo bloquea
    const { data, error } = await SB.storage.from('hijo').createSignedUrl(a.path, 600);
    if (error || !data) { if (w) w.close(); toast('No se pudo abrir el archivo', 'er'); return; }
    if (w) { w.opener = null; w.location.href = data.signedUrl; } else location.href = data.signedUrl;
  };
  H.quitarArch = async (id, i) => {
    const r = H.rows.find(x => x.id === id), a = r && r.archivos[i]; if (!a || !confirm('¿Borrar el archivo «' + a.nombre + '»?')) return;
    if (!await guardar(id, { archivos: r.archivos.filter((_, j) => j !== i) })) return;
    await SB.storage.from('hijo').remove([a.path]);
    const e = document.getElementById('hj-archs'); if (e) e.innerHTML = archs(H.rows.find(x => x.id === id), true);
    H.render();
  };
  H.copia = async () => {
    if (!H.cargado) return;
    const b = new Blob([JSON.stringify({ fecha: new Date().toISOString(), hijo_items: H.rows }, null, 1)], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = 'copia_personal_' + hoy() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };

  // ── ventana de carga ──
  const archs = (r, quitar) => (r && r.archivos || []).map((a, i) => `<span class="hj-arch"><a href="#" onclick="event.preventDefault();event.stopPropagation();HIJO.verArch(${r.id},${i})">📎 ${esc(a.nombre)}</a>${quitar ? `<button type="button" title="Borrar archivo" onclick="HIJO.quitarArch(${r.id},${i})">✕</button>` : ''}</span>`).join('');
  const campo = (c, r) => {
    const [k, n, t, x] = c, id = 'hj-' + k.replace('.', '-'); let v = get(r, k); let h;
    if (t === 'si') return `<label class="hj-c hj-si"><input type="checkbox" id="${id}" ${v ? 'checked' : ''}> ${n}</label>`;
    if (t === 'arch') return `<div class="hj-c hj-w"><span>${n}</span><div id="hj-archs">${archs(r, true)}</div><input type="file" id="${id}" multiple accept="image/*,application/pdf"></div>`;
    if (t === 'sel' || t === 'pago') { const o = (t === 'pago' ? [''].concat(pagan()) : x).slice(); if (v && !o.includes(v)) o.push(v); h = `<select id="${id}">${o.map(y => `<option value="${esc(y)}" ${y === (v ?? '') ? 'selected' : ''}>${esc(y || '—')}</option>`).join('')}</select>`; }
    else if (t === 'area') h = `<textarea id="${id}" rows="2">${esc(v)}</textarea>`;
    else { if ((t === 'plata' || t === 'num') && v != null && v !== '') v = Number(v).toLocaleString('es-AR', { maximumFractionDigits: 3 });
      h = `<input id="${id}" type="${t === 'fecha' ? 'date' : t === 'hora' ? 'time' : 'text'}" ${t === 'plata' || t === 'num' ? 'inputmode="decimal"' : ''} value="${esc(v)}" placeholder="${esc(x || '')}">`; }
    return `<label class="hj-c ${t === 'area' ? 'hj-w' : ''}"><span>${n}</span>${h}</label>`;
  };
  H.abrir = (tipo, id, forma) => {
    if (!puede()) return;
    const r0 = id ? H.rows.find(x => x.id === id) : null;
    const r = r0 || { tipo, titulo: '', datos: {}, archivos: [], fecha: ['gasto', 'medida'].includes(tipo) ? hoy() : null, hecho: false };
    const v = forma || variante(r), t = T[v];
    const m = forma ? { ...r, datos: { pagado_el: hoy(), ...r.datos }, monto: r.monto ?? r.datos.estimado } : r;
    H.cerrar(); H.form = { tipo: r.tipo, id: id || null, forma: forma || null, v };
    const o = document.createElement('div'); o.id = 'hj-ov'; o.className = 'hj-ov';
    o.innerHTML = `<form class="hj-mod" onsubmit="event.preventDefault();HIJO.ok()"><div class="hj-mh"><b>${t.ic} ${forma === 'comprada' ? 'Lo compramos' : forma === 'regalada' ? 'Nos lo regalaron' : r.tipo === 'ficha' ? 'Datos' : (id ? 'Editar · ' : 'Agregar · ') + t.n}</b><button type="button" class="btn btn-s" onclick="HIJO.cerrar()">✕</button></div>
      <div class="hj-mb">${t.campos.map(c => campo(c, m)).join('')}</div>
      <div class="hj-mf">${id && !forma && r.tipo !== 'ficha' ? `<button type="button" class="btn btn-d" onclick="HIJO.borrar(${id})">🗑️ Borrar</button>` : ''}${id && !forma && r.tipo === 'compra' && r.hecho ? `<button type="button" class="btn btn-s" onclick="HIJO.aFaltar(${id})">↩️ Todavía falta</button>` : ''}<span style="flex:1"></span><button type="button" class="btn btn-s" onclick="HIJO.cerrar()">Cancelar</button><button class="btn btn-p" id="hj-ok">Guardar</button></div></form>`;
    document.body.appendChild(o);
    const p = o.querySelector('input,select'); if (p && !id) p.focus();
  };
  H.cerrar = () => { const o = document.getElementById('hj-ov'); if (o) o.remove(); H.form = null; };
  H.ok = async () => {
    const F = H.form; if (!F) return; const r = F.id ? H.rows.find(x => x.id === F.id) : null, c = { datos: { ...(r ? r.datos : {}) } }; let files = [];
    for (const [k, n, t] of T[F.v].campos) {
      const e = document.getElementById('hj-' + k.replace('.', '-')); if (!e) continue;
      if (t === 'arch') { files = [...e.files]; continue; }
      let v = t === 'si' ? e.checked : e.value.trim();
      if (t === 'plata' || t === 'num') { v = numIn(v, t === 'plata'); if (Number.isNaN(v)) { toast('Revisá el número de «' + n + '»', 'wa'); e.focus(); return; } }
      if (n.endsWith('*') && (v === '' || v === null)) { toast('Completá «' + n.replace(' *', '') + '»', 'wa'); e.focus(); return; }
      if (k === 'd.link' && v && !/^https?:\/\//i.test(v)) v = 'https://' + v;
      if (k.startsWith('d.')) { if (v === '' || v === null) delete c.datos[k.slice(2)]; else c.datos[k.slice(2)] = v; } else c[k] = v === '' && k !== 'titulo' ? null : v;
    }
    const grande = files.find(f => f.size > 20 * 1048576); if (grande) { toast('«' + esc(grande.name) + '» pesa más de 20 MB', 'wa'); return; }
    if (F.tipo === 'archivo' && !files.length && !(r && r.archivos.length)) { toast('Elegí al menos un archivo', 'wa'); return; }
    if (F.tipo === 'medida' && !['peso', 'altura', 'cabeza', 'ropa', 'calzado'].some(k => c.datos[k] != null)) { toast('Cargá al menos un dato', 'wa'); return; }
    if (F.forma) { c.hecho = true; c.datos.estado = F.forma === 'regalada' ? 'regalo' : 'comprado'; if (F.forma === 'regalada') { c.monto = null; c.pago = null; } }
    if (F.tipo === 'jardin' && c.hecho && Number(c.monto) > 0 && !c.datos.pagado_el) c.datos.pagado_el = hoy();
    if (!F.id) c.tipo = F.tipo;
    const b = document.getElementById('hj-ok'); b.disabled = true; b.textContent = 'Guardando…';
    let row = await guardar(F.id, c);
    if (!row) { b.disabled = false; b.textContent = 'Guardar'; return; }
    F.id = row.id;   // si falla un archivo y se reintenta, no se duplica
    const subidos = []; let mal = 0;
    for (const f of files) {
      const path = row.tipo + '/' + row.id + '/' + Date.now() + '_' + Math.random().toString(36).slice(2, 7) + '_' + f.name.normalize('NFD').replace(/[^\w.-]+/g, '_').slice(-80);
      const u = await SB.storage.from('hijo').upload(path, f, { upsert: false, contentType: f.type || undefined });
      if (u.error) mal++; else subidos.push({ path, nombre: f.name });
    }
    if (subidos.length) { const r2 = await guardar(row.id, { archivos: row.archivos.concat(subidos) }); if (!r2) { await SB.storage.from('hijo').remove(subidos.map(a => a.path)); mal += subidos.length; } }
    H.cerrar(); H.render();
    if (mal) toast('Se guardó, pero ' + mal + ' archivo' + (mal > 1 ? 's' : '') + ' no se pudo subir', 'er'); else toast('Guardado');
  };

  // ── piezas de pantalla ──
  const mas = (t, txt) => `<button class="btn btn-p" onclick="HIJO.abrir('${t}')">＋ ${txt}</button>`;
  const caja = (tit, cuerpo, btn = '') => `<div class="hj-caja"><div class="hj-ct"><b>${tit}</b>${btn}</div>${cuerpo}</div>`;
  const vacio = t => `<div class="hj-vac">${t}</div>`;
  const fila = (r, sub, der = '', tilde = true) => `<div class="hj-f ${r.hecho && tilde ? 'hj-ok' : ''}">${tilde ? `<input type="checkbox" ${r.hecho ? 'checked' : ''} title="${T[r.tipo].hecho || 'Listo'}" onchange="HIJO.tilde(${r.id},this.checked)">` : ''}
    <div class="hj-ft" onclick="HIJO.abrir('${r.tipo}',${r.id})"><b>${esc(r.titulo)}</b>${sub ? `<div class="hj-s">${sub}</div>` : ''}${archs(r)}</div><div class="hj-fd">${der}</div></div>`;
  const cuando = f => { if (!f) return ''; const n = dias(hoy(), f); return n === 0 ? '<b class="hj-am">Hoy</b>' : n === 1 ? '<b class="hj-am">Mañana</b>' : n < 0 ? '<b class="hj-ro">' + fD(f) + '</b>' : fD(f) + ' · en ' + n + ' días'; };
  const junta = (...a) => a.filter(Boolean).join(' · ');
  const porFecha = (a, b) => (a.fecha || '9999') < (b.fecha || '9999') ? -1 : (a.fecha || '9999') > (b.fecha || '9999') ? 1 : String(a.hora || '').localeCompare(String(b.hora || ''));
  const orden = (L) => L.filter(r => !r.hecho).sort(porFecha).concat(L.filter(r => r.hecho).sort((a, b) => -porFecha(a, b)));
  const fTurno = r => fila(r, junta(r.hecho ? fD(r.fecha) : cuando(r.fecha), r.hora && esc(String(r.hora).slice(0, 5)), esc(r.categoria), esc(r.datos.profesional), esc(r.datos.lugar)) + (r.datos.preguntas && !r.hecho ? `<div>❓ ${esc(r.datos.preguntas)}</div>` : '') + (r.datos.resultado ? `<div>📝 ${esc(r.datos.resultado)}</div>` : ''), r.monto ? $(r.monto) : '');
  const etapa = () => {
    const d = ficha(), h = hoy();
    if (d.nacimiento) {
      const n = dias(d.nacimiento, h); if (n < 0) return ['👶', 'Nacimiento: ' + fD(d.nacimiento), ''];
      const a = new Date(d.nacimiento + 'T12:00:00'), b = new Date(h + 'T12:00:00'); let m = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); if (b.getDate() < a.getDate()) m--;
      const p = (x, s, q) => x + ' ' + (x === 1 ? s : q);
      return ['👶', m >= 24 ? p(Math.floor(m / 12), 'año', 'años') + (m % 12 ? ' y ' + p(m % 12, 'mes', 'meses') : '') : m >= 1 ? p(m, 'mes', 'meses') : p(n, 'día', 'días'), 'Nació el ' + fD(d.nacimiento)];
    }
    if (!d.fpp) return ['🤰', 'Cargá la fecha probable de parto', 'Con eso calculo la semana y cuánto falta'];
    const f = dias(h, d.fpp), g = 280 - f;
    if (g < 0) return ['🤰', 'Revisá la fecha probable de parto', fD(d.fpp)];
    return ['🤰', 'Semana ' + Math.floor(g / 7) + (g % 7 ? ' + ' + g % 7 + (g % 7 === 1 ? ' día' : ' días') : ''), f > 0 ? 'Faltan ' + f + ' días · fecha probable ' + fD(d.fpp) : f === 0 ? '¡La fecha probable es hoy!' : 'Pasaron ' + -f + ' días de la fecha probable (' + fD(d.fpp) + ')'];
  };
  const PRI = { Alta: 0, Media: 1, Baja: 2 };

  const V = {
    resumen() {
      const [ic, a, b] = etapa(), G = gastos(), m = hoy().slice(0, 7), gm = G.filter(x => x.f.slice(0, 7) === m), comp = de('compra'), falt = comp.filter(r => !r.hecho), bol = de('bolso');
      const est = falt.reduce((s, r) => s + (Number(r.datos.estimado) || 0), 0), sin = falt.filter(r => !r.datos.estimado).length;
      const prox = H.rows.filter(r => ['turno', 'vacuna', 'tramite', 'jardin'].includes(r.tipo) && !r.hecho && r.fecha).sort(porFecha);
      const rem = de('remedio').filter(r => !r.hecho);
      const k = (t, v, s, tab) => `<div class="hj-k" onclick="HIJO.ir('${tab}')"><span>${t}</span><b>${v}</b><small>${s}</small></div>`;
      return `<div class="hj-hero" onclick="HIJO.ir('datos')"><div style="font-size:44px">${ic}</div><div><b>${esc(ficha().nombre ? ficha().nombre + ' · ' : '')}${a}</b><div>${b}</div></div></div>
        <div class="hj-ks">${k('Gastado este mes', $(gm.reduce((s, x) => s + x.m, 0)), 'Total: ' + $(G.reduce((s, x) => s + x.m, 0)), 'gastos')}${k('Falta comprar', falt.length, est ? 'Estimado ' + $(est) + (sin ? ' · ' + sin + ' sin precio' : '') : falt.filter(r => r.datos.prioridad === 'Alta').length + ' con prioridad alta', 'compras')}${k('Bolso', bol.filter(r => r.hecho).length + ' de ' + bol.length, 'cosas listas', 'nacimiento')}</div>
        ${caja('📅 Lo que viene', prox.length ? prox.slice(0, 8).map(r => r.tipo === 'turno' ? fTurno(r) : fila(r, junta(T[r.tipo].ic + ' ' + T[r.tipo].n, cuando(r.fecha), r.hora && esc(String(r.hora).slice(0, 5)), esc(r.datos.lugar)))).join('') : vacio('No hay nada con fecha.'), mas('turno', 'Turno'))}
        ${rem.length ? caja('💊 Remedios de ahora', rem.map(fRem).join('')) : ''}`;
    },
    salud() {
      const t = orden(de('turno')), v = orden(de('vacuna')), r = orden(de('remedio'));
      return caja('🩺 Turnos y consultas', t.length ? t.map(fTurno).join('') : vacio('Todavía no cargaste turnos.'), mas('turno', 'Turno'))
        + caja('💉 Vacunas', v.length ? v.map(x => fila(x, junta(esc(x.datos.dosis), x.hecho ? 'Dada ' + fD(x.fecha) : cuando(x.fecha) || 'Sin fecha', esc(x.datos.lugar), esc(x.notas)))).join('') : vacio('Cargalas con la libreta o lo que indique el pediatra.'), mas('vacuna', 'Vacuna'))
        + caja('💊 Remedios', r.length ? r.map(fRem).join('') : vacio('Sin remedios cargados.'), mas('remedio', 'Remedio'));
    },
    compras() {
      const c = de('compra'), g = { faltan: c.filter(r => !r.hecho), comprado: c.filter(r => r.hecho && r.datos.estado !== 'regalo'), regalo: c.filter(r => r.hecho && r.datos.estado === 'regalo') }, L = g[H.f.comp];
      const chip = (k, n) => `<button class="btn ${H.f.comp === k ? 'btn-p' : 'btn-s'}" onclick="HIJO.f.comp='${k}';HIJO.render()">${n} (${g[k].length})</button>`;
      const cats = [...new Set(L.map(r => r.categoria || 'Otros'))];
      return `<div class="hj-bar">${chip('faltan', 'Faltan')}${chip('comprado', '✅ Compradas')}${chip('regalo', '🎁 Regaladas')}<span style="flex:1"></span>${mas('compra', 'Agregar')}</div>` + (L.length ? cats.map(k => caja(esc(k), L.filter(r => (r.categoria || 'Otros') === k).sort((a, b) => (PRI[a.datos.prioridad] ?? 3) - (PRI[b.datos.prioridad] ?? 3)).map(r => {
        const link = /^https?:\/\//i.test(r.datos.link || '') ? `<a href="${esc(r.datos.link)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()">🔗 Ver</a>` : '';
        if (r.hecho) return fila(r, junta(fD(r.datos.pagado_el), r.datos.estado === 'regalo' ? (r.datos.regalo_de ? 'De ' + esc(r.datos.regalo_de) : '') : junta(esc(r.pago), esc(r.medio)), esc(r.notas)), r.monto ? $(r.monto) : '', false);
        return fila(r, junta(r.datos.prioridad ? `<span class="hj-p${PRI[r.datos.prioridad]}">${esc(r.datos.prioridad)}</span>` : '', r.datos.estimado ? 'Estimado ' + $(r.datos.estimado) : '', link, esc(r.notas)), `<button class="btn btn-s" onclick="HIJO.abrir('compra',${r.id},'comprada')">✅ Comprado</button><button class="btn btn-s" title="Nos lo regalaron" onclick="HIJO.abrir('compra',${r.id},'regalada')">🎁</button>`, false);
      }).join(''))).join('') : caja('🛒 Compras', vacio('No hay nada acá.')));
    },
    gastos() {
      const G = gastos(), ms = [...new Set(G.map(x => x.f.slice(0, 7)))].sort().reverse(), m = H.f.mes, L = m ? G.filter(x => x.f.slice(0, 7) === m) : G, tot = L.reduce((s, x) => s + x.m, 0);
      const barras = P => P.map(([n, v]) => `<div class="hj-b"><span>${esc(n)}</span><i><em style="width:${Math.max(2, v / tot * 100)}%"></em></i><b>${$(v)}</b></div>`).join('');
      return `<div class="hj-bar"><select onchange="HIJO.f.mes=this.value;HIJO.render()"><option value="">Todos los meses</option>${ms.map(x => `<option value="${x}" ${x === m ? 'selected' : ''}>${mesN(x)}</option>`).join('')}</select><b style="font-size:18px">${$(tot)}</b><span style="flex:1"></span>${mas('gasto', 'Gasto')}</div>`
        + (L.length ? `<div class="hj-2">${caja('🙋 Cuánto puso cada uno', barras(suma(L, 'pago')))}${caja('🏷️ En qué se fue', barras(suma(L, 'cat')))}</div>` : '')
        + caja('💵 Detalle', L.length ? L.map(x => fila(x.r, junta(fD(x.f), T[x.r.tipo].ic + ' ' + esc(x.cat), esc(x.pago), esc(x.r.medio)), $(x.m), false)).join('') : vacio('Sin gastos. Lo que marques como comprado también aparece acá.'));
    },
    nacimiento() {
      const d = ficha(), b = de('bolso'), t = orden(de('tramite')), n = de('nombre').sort((x, y) => (y.datos.fav ? 1 : 0) - (x.datos.fav ? 1 : 0) || x.titulo.localeCompare(y.titulo));
      const u = [['🏥 Sanatorio', d.sanatorio, d.sanatorio_tel], ['👩‍⚕️ Obstetra', d.obstetra, d.obstetra_tel], ['🩺 Pediatra', d.pediatra, d.pediatra_tel], ['💳 Obra social', d.obra, d.afiliado]].filter(x => x[1] || x[2]);
      return caja('📞 Datos a mano', u.length ? u.map(x => `<div class="hj-f"><div class="hj-ft"><b>${x[0]}</b><div class="hj-s">${junta(esc(x[1]), esc(x[2]))}</div></div></div>`).join('') : vacio('Cargá sanatorio, obstetra y obra social.'), `<button class="btn btn-s" onclick="HIJO.ficha()">✏️ Editar</button>`)
        + caja(`🧳 Bolso (${b.filter(r => r.hecho).length} de ${b.length})`, ['Papeles', 'Mamá', 'Bebé', 'Acompañante'].concat([...new Set(b.map(r => r.categoria))].filter(k => !['Papeles', 'Mamá', 'Bebé', 'Acompañante'].includes(k))).map(k => { const L = b.filter(r => r.categoria === k); return L.length ? `<div class="hj-g">${esc(k || 'Otros')}</div>` + L.map(r => fila(r, '')).join('') : ''; }).join('') || vacio('Bolso vacío.'), mas('bolso', 'Agregar'))
        + caja('📋 Trámites', t.length ? t.map(r => fila(r, junta(r.hecho ? fD(r.fecha) : cuando(r.fecha), r.hora && esc(String(r.hora).slice(0, 5)), esc(r.datos.lugar), esc(r.notas)), r.monto ? $(r.monto) : '')).join('') : vacio('Sin trámites.'), mas('tramite', 'Trámite'))
        + caja('✨ Nombres posibles', n.length ? n.map(r => fila(r, junta(esc(r.categoria), esc(r.notas)), `<button class="btn btn-s" title="Favorito" onclick="HIJO.fav(${r.id})">${r.datos.fav ? '❤️' : '🤍'}</button>`, false)).join('') : vacio('Agregá los que les gusten.'), mas('nombre', 'Nombre'));
    },
    crecimiento() {
      const M = de('medida').sort((a, b) => a.fecha < b.fecha ? 1 : -1), u = k => { const r = M.find(x => x.datos[k] != null); return r ? [r.datos[k], r.fecha] : null; }, nu = v => typeof v === 'number' ? v.toLocaleString('es-AR', { maximumFractionDigits: 3 }) : esc(v);
      const K = [['peso', 'Peso', ' kg'], ['altura', 'Altura', ' cm'], ['cabeza', 'Cabeza', ' cm'], ['ropa', 'Talle de ropa', ''], ['calzado', 'Calzado', '']];
      return `<div class="hj-ks">${K.map(([k, n, s]) => { const x = u(k); return `<div class="hj-k" style="cursor:default"><span>${n}</span><b>${x ? nu(x[0]) + s : '—'}</b><small>${x ? fD(x[1]) : ''}</small></div>`; }).join('')}</div>`
        + caja('📏 Historial', M.length ? `<div style="overflow-x:auto"><table class="hj-t"><tr><th>Fecha</th>${K.map(k => `<th>${k[1]}</th>`).join('')}<th>Notas</th></tr>${M.map(r => `<tr onclick="HIJO.abrir('medida',${r.id})"><td>${fD(r.fecha)}</td>${K.map(([k, , s]) => `<td>${r.datos[k] != null ? nu(r.datos[k]) + s : ''}</td>`).join('')}<td>${esc(r.notas)}</td></tr>`).join('')}</table></div>` : vacio('Cargá la primera medición cuando nazca.'), mas('medida', 'Medición'));
    },
    jardin() {
      const L = orden(de('jardin'));
      return caja('🎒 Jardín y colegio', L.length ? L.map(r => fila(r, junta(esc(r.categoria), r.hecho ? fD(r.datos.pagado_el || r.fecha) : cuando(r.fecha), r.hora && esc(String(r.hora).slice(0, 5)), esc(r.datos.lugar), esc(r.notas)), r.monto ? $(r.monto) : '')).join('') : vacio('Cuotas, reuniones, actos y materiales. Queda listo para cuando empiece.'), mas('jardin', 'Agregar'));
    },
    archivos() {
      const L = H.rows.filter(r => r.archivos.length).sort((a, b) => (b.fecha || b.created_at || '').localeCompare(a.fecha || a.created_at || ''));
      return caja('📎 Todos los archivos', L.length ? L.map(r => fila(r, junta(T[r.tipo].ic + ' ' + esc(r.categoria || T[r.tipo].n), fD(r.fecha)), '', false)).join('') : vacio('Ecografías, recetas, tickets y fotos. También aparecen acá los que adjuntes en turnos o gastos.'), mas('archivo', 'Archivo'));
    },
    datos() {
      const r = de('ficha')[0] || { datos: {} };
      return caja('👶 Datos', T.ficha.campos.map(([k, n, t]) => { const v = get(r, k); return v ? `<div class="hj-d"><span>${n}</span><b>${t === 'fecha' ? fD(v) : esc(v)}</b></div>` : ''; }).join('') || vacio('Todavía no hay datos.'), `<button class="btn btn-p" onclick="HIJO.ficha()">✏️ Editar</button>`)
        + caja('🔒 Privacidad y copia', `<div class="hj-vac" style="text-align:left">Esta sección la ven solo los usuarios <b>admin</b> y <b>tolcese</b>. No entra en la copia general: tiene su propia copia diaria. Los archivos adjuntos no van en la copia, solo sus nombres.</div>`, `<button class="btn btn-s" onclick="HIJO.copia()">⬇️ Bajar copia</button>`);
    }
  };
  function fRem(r) { return fila(r, junta(esc(r.datos.dosis), esc(r.datos.cada), r.fecha && 'desde ' + fD(r.fecha), r.datos.hasta && 'hasta ' + fD(r.datos.hasta), esc(r.notas))); }
  H.ficha = () => { const f = de('ficha')[0]; H.abrir('ficha', f && f.id); };
  H.ir = t => { H.tab = t; H.render(); window.scrollTo(0, 0); };
  const TABS = [['resumen', '🏠 Resumen'], ['salud', '🩺 Salud'], ['compras', '🛒 Compras'], ['gastos', '💵 Gastos'], ['nacimiento', '🧳 Nacimiento'], ['crecimiento', '📏 Crecimiento'], ['jardin', '🎒 Jardín'], ['archivos', '📎 Archivos'], ['datos', '👶 Datos']];
  H.render = () => {
    const c = document.getElementById('v-hijo'); if (!c || !puede()) return;
    if (!document.getElementById('hj-css')) { const s = document.createElement('style'); s.id = 'hj-css'; s.textContent = CSS; document.head.appendChild(s); }
    const falta = H.err && /hijo_items|schema cache|does not exist/i.test(H.err);
    c.innerHTML = `<div class="hj"><div class="hj-h"><div><div class="hj-tt">👶 Mi hijo</div><div class="hj-s">🔒 Solo lo ven admin y tolcese</div></div><button class="btn btn-s" onclick="volverAlPanelPrincipal()">← Panel</button></div>
      <div class="hj-tabs">${TABS.map(([k, n]) => `<button class="${H.tab === k ? 'on' : ''}" onclick="HIJO.ir('${k}')">${n}</button>`).join('')}</div>
      ${H.err ? caja('⚠️ No se pudo cargar', vacio(falta ? 'Falta correr sql/hijo.sql en la base.' : esc(H.err)), `<button class="btn btn-s" onclick="HIJO.init()">Reintentar</button>`) : !H.cargado ? vacio('⏳ Cargando…') : V[H.tab]()}</div>`;
    const on = c.querySelector('.hj-tabs .on'); if (on) on.parentElement.scrollLeft = Math.max(0, on.offsetLeft - 60);
  };
  const CSS = `.hj{max-width:1000px;margin:0 auto;padding:18px 16px 60px}.hj-h{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:12px}.hj-tt{font-size:22px;font-weight:800}
.hj-s{font-size:12.5px;color:#64748b;margin-top:2px;line-height:1.45}.hj-tabs{position:relative;display:flex;gap:4px;overflow-x:auto;border-bottom:1.5px solid var(--line);margin-bottom:16px}
.hj-tabs button{border:none;background:none;padding:10px 12px;font:600 13.5px Inter,sans-serif;color:#64748b;cursor:pointer;white-space:nowrap;border-bottom:3px solid transparent}.hj-tabs .on{color:var(--blue);border-color:var(--blue)}
.hj-hero{display:flex;gap:16px;align-items:center;background:var(--blue-soft);border-radius:14px;padding:16px 20px;margin-bottom:14px;cursor:pointer}.hj-hero b{font-size:20px}
.hj-ks{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-bottom:14px}.hj-k{border:1.5px solid var(--line);border-radius:12px;padding:12px 14px;cursor:pointer;background:#fff}.hj-k span,.hj-k small{display:block;font-size:12.5px;color:#64748b}.hj-k b{font-size:20px}
.hj-caja{border:1.5px solid var(--line);border-radius:14px;margin-bottom:14px;background:#fff;overflow:hidden}.hj-ct{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 14px;background:var(--surface);border-bottom:1px solid var(--line);font-size:15px;min-height:46px}
.hj-f{display:flex;gap:12px;align-items:center;padding:10px 14px;border-bottom:1px solid #f1f5f9}.hj-f:last-child{border-bottom:none}.hj-f>input{width:20px;height:20px;flex:none;cursor:pointer}.hj-ft{flex:1;min-width:0;cursor:pointer;overflow-wrap:anywhere;font-size:14px}.hj-fd{display:flex;gap:6px;align-items:center;font-weight:700;white-space:nowrap}.hj-ok .hj-ft>b{text-decoration:line-through;color:#64748b}
.hj-vac{padding:18px 14px;color:#64748b;text-align:center;font-size:13.5px;line-height:1.5}.hj-bar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:14px}.hj-g{padding:10px 14px 2px;font-size:12px;font-weight:800;color:#64748b;text-transform:uppercase}
.hj-am{color:#b45309}.hj-ro{color:#b91c1c}.hj-p0{color:#b91c1c;font-weight:700}.hj-p1{color:#b45309;font-weight:700}.hj-2{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:0 14px}
.hj-b{display:grid;grid-template-columns:110px 1fr auto;gap:10px;align-items:center;padding:7px 14px;font-size:13px}.hj-b i{background:#eef2f7;border-radius:6px;height:10px;overflow:hidden}.hj-b em{display:block;height:100%;background:var(--blue);border-radius:6px}
.hj-d{display:flex;justify-content:space-between;gap:14px;padding:9px 14px;border-bottom:1px solid #f1f5f9;font-size:13.5px}.hj-d span{color:#64748b}.hj-d b{text-align:right;overflow-wrap:anywhere;white-space:pre-wrap}.hj-t{width:100%;border-collapse:collapse;font-size:13px}.hj-t th,.hj-t td{padding:8px 12px;text-align:left;border-bottom:1px solid #f1f5f9;white-space:nowrap}.hj-t tr{cursor:pointer}
.hj-arch{display:inline-flex;align-items:center;gap:4px;margin:4px 8px 0 0;font-size:12.5px;font-weight:600}.hj-arch a{color:var(--blue)}.hj-arch button{border:none;background:none;color:#b91c1c;cursor:pointer;padding:4px 6px}
.hj-ov{position:fixed;inset:0;background:rgba(15,23,42,.55);z-index:9000;display:flex;align-items:center;justify-content:center;padding:12px}.hj-mod{background:#fff;border-radius:16px;width:100%;max-width:620px;max-height:92vh;max-height:92dvh;display:flex;flex-direction:column}.hj-mh,.hj-mf{display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid var(--line);justify-content:space-between;font-size:16px}.hj-mf{border-bottom:none;border-top:1px solid var(--line);flex-wrap:wrap}
.hj-mb{overflow-y:auto;padding:14px 16px;display:grid;grid-template-columns:1fr 1fr;gap:12px}.hj-c{display:block;min-width:0}.hj-c>span{display:block;font-size:12.5px;font-weight:600;color:var(--ink2);margin-bottom:4px}.hj-w{grid-column:1/-1}.hj-si{display:flex;align-items:center;gap:8px;font-weight:600}.hj-si input{width:20px;height:20px}
.hj-c input:not([type=checkbox]),.hj-c select,.hj-c textarea,.hj-bar select{width:100%;border:1.5px solid var(--line);border-radius:8px;padding:9px 10px;font:14px Inter,sans-serif;background:#fff}.hj-bar select{width:auto}
@media(max-width:560px){.hj-mb{grid-template-columns:1fr}.hj-c input:not([type=checkbox]),.hj-c select,.hj-c textarea{font-size:16px}.hj-b{grid-template-columns:90px 1fr auto}}`;
})();

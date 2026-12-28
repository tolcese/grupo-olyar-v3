// ── v3.9.348: 🏢 LA OFICINA EN VIVO (solo la ven tolcese y admin). v3.9.350: + cargas nuevas, Contabilidad/Vinos/Empleados,
//    trámites trabados (carpeta roja, más de 15 días), tocar y abrir el caso, y cierre del día. Una oficina pixel art con una sala por sección del Panel principal.
//    Cada usuario es un muñequito: cuando cambia algo en el sistema, entra a la sala de esa sección, busca la carpeta en el
//    archivo, se sienta en la compu y la carga. Los datos salen de lo que el sistema ya guarda:
//      · historial_cambios (quién, qué sección, a qué estado y a qué hora) y las solicitudes nuevas de hoy (RECORDS: usuario + id S<hora>)
//      · el 🚦 semáforo (usuarios.last_seen por usuarios_listar): sin conexión hace más de 15 min = se va de la oficina
//    Regla del café: conectado pero más de 10 minutos sin movimientos = se va al café.
//    Se baja aparte (abrirOficina en sistema.js) y no cambia nada de la base: solo lee.
(function () {
  'use strict';
  if (window.OFI) return;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CAFE_MIN = 10;            // minutos sin movimientos para ir al café
  const RW = 118, RH = 74, G = 14;
  const GR = { com: '#e0621f', ban: '#cf3434', ope: '#2d68cf', adm: '#7449c4', caf: '#8a6d4a' };
  const GN = { com: 'Comercial', ban: 'Banco Santander', ope: 'Operaciones', adm: 'Administración', caf: 'Café' };
  const FL = { com: ['#f3c98f', '#ebba7a'], ban: ['#f5bdb4', '#eeaba1'], ope: ['#b0cdf0', '#9fc0e9'], adm: ['#cdbdee', '#bfabe8'], caf: ['#e9dcc4', '#dfd0b4'] };
  const ROOMS = [['comer', 'Comercializadora', 'com'], ['insta', 'Instagram', 'com'], ['cafe', 'Café', 'caf'], ['copias', 'Copias Registrales', 'ban'], ['empbanco', 'Empleado de Banco', 'ban'], ['informes', 'Informes Banco', 'ban'], ['cancel', 'Cancelación de Prendas', 'ban'], ['resto', 'Resto del País', 'ban'], ['presup', 'Presupuestos', 'ope'], ['soc', 'Sociedades', 'ope'], ['cba', 'Córdoba', 'ope'], ['conta', 'Contabilidad', 'adm'], ['vinos', 'Vinos', 'adm'], ['emple', 'Empleados', 'adm']]
    .map(([k, n, g]) => ({ k, n, g, c: GR[g], count: 0, trab: [] }));
  const RK = {}; ROOMS.forEach(r => RK[r.k] = r);
  const NSEAT = 3, NSTAND = 4;
  let C = 2, ROWS = 7, W = 0, H = 0;

  // ── plano: salas en grilla con pasillos alrededor (las puertas dan al pasillo de abajo)
  function layout(cols) {
    C = cols; ROWS = Math.ceil(ROOMS.length / C); W = G + C * (RW + G); H = ROWS * (RH + G);
    ROOMS.forEach((r, i) => {
      const c = i % C, w = Math.floor(i / C); r.col = c; r.row = w; r.x = G + c * (RW + G); r.y = w * (RH + G);
      r.desks = [[r.x + 6, r.y + 30], [r.x + 38, r.y + 30], [r.x + 70, r.y + 30]];
      r.seats = r.desks.map(d => [d[0] + 19, d[1] + 7]).concat([[r.x + 22, r.y + 62], [r.x + 38, r.y + 64], [r.x + 82, r.y + 62], [r.x + 96, r.y + 66]]);
      r.cab = [r.x + 100, r.y + 14]; r.cabF = [r.x + 106, r.y + 48]; r.din = [r.x + 59, r.y + 66]; r.cor = [r.x + 59, r.y + RH + G / 2];
      if (r.k === 'cafe') r.seats = [[30, 44], [52, 44], [30, 62], [52, 62], [84, 56], [96, 64], [74, 64], [86, 40], [106, 46], [16, 64], [64, 34], [100, 30]].map(([a, b]) => [r.x + a, r.y + b]);
      r.occ = r.seats.map(() => -1);
    });
  }
  layout(2);
  const vx = c => c * (RW + G) + G / 2;
  function route(a, b) {
    if (a === b) return [];
    const p = [a.din, a.cor];
    if (a.row !== b.row) { const x0 = a.cor[0], x1 = b.cor[0]; let best = vx(0), bd = 1e9; for (let c = 0; c <= C; c++) { const v = vx(c), d = Math.abs(v - x0) + Math.abs(v - x1); if (d < bd) { bd = d; best = v; } } p.push([best, a.cor[1]], [best, b.cor[1]]); }
    p.push(b.cor, b.din); return p;
  }

  // ── muñecos (el aspecto sale del usuario, siempre el mismo para cada uno)
  const BODY = ["...hhhhhh...", "..hhhhhhhh..", "..hssssssh..", "..skssssks..", "..ssssssss..", "...ssmmss...", "..cccccccc..", ".cccccccccc.", ".sccccccccs.", ".sccccccccs.", "..cccccccc..", "..pppppppp.."];
  const LEGS = [["..ppp..ppp..", "..ppp..ppp..", "..ff....ff..", ".fff....fff."], ["..ppp..pp...", ".ppp....pp..", ".ff.....ff..", ".ff......ff."], ["...pp..ppp..", "..pp....ppp.", "..ff.....ff.", ".ff......ff."]];
  const HAIR = ['#1d1b22', '#2a1a14', '#3d2b1f', '#5a2e1a', '#6b4226', '#a3392b', '#c98b2e', '#8a8a8a'];
  const SHIRT = ['#e8692c', '#3aa17e', '#3a3f8f', '#f2f2f2', '#d64f8c', '#f0b429', '#2f9fb8', '#8bc34a', '#7a4fc9', '#c0392b', '#455a64', '#00897b'];
  const SKIN = ['#f3d2b3', '#f1c7a0', '#e0b08b', '#d9a27a', '#c68b62', '#b5784f', '#8d5a3b'];
  const PANTS = ['#2d3550', '#3b3b46', '#2b2f3a', '#4a3b2a'];
  function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  function shade(hex, f) { const n = parseInt(hex.slice(1), 16); const c = [n >> 16, n >> 8 & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * f)))); return 'rgb(' + c.join(',') + ')'; }
  function sprite(p) {
    return [0, 1, 2].map(fi => {
      const b = document.createElement('canvas'); b.width = 12; b.height = 16; const x = b.getContext('2d');
      const rows = BODY.map(r => r.split('')); if (p.long) for (let y = 2; y < 7; y++) { rows[y][1] = 'h'; rows[y][10] = 'h'; }
      const pal = { h: p.hair, s: p.skin, k: '#1b1822', m: shade(p.skin, .78), c: p.shirt, p: p.pants, f: '#1b1822' };
      rows.map(r => r.join('')).concat(LEGS[fi]).forEach((r, y) => [...r].forEach((ch, xx) => { if (pal[ch]) { x.fillStyle = pal[ch]; x.fillRect(xx, y, 1, 1); } }));
      const s = document.createElement('canvas'); s.width = 12; s.height = 16; const sx = s.getContext('2d'); sx.drawImage(b, 0, 0); sx.globalCompositeOperation = 'source-in'; sx.fillStyle = '#1b1822'; sx.fillRect(0, 0, 12, 16);
      const o = document.createElement('canvas'); o.width = 14; o.height = 18; const ox = o.getContext('2d'); [[0, 1], [2, 1], [1, 0], [1, 2]].forEach(([a, c]) => ox.drawImage(s, a, c)); ox.drawImage(b, 1, 1); return o;
    });
  }
  function persona(usr, nom) {
    const h = hash(String(usr || nom).toLowerCase());
    const p = { usr: usr || nom, nom: nom || usr, hair: HAIR[h % 8], shirt: SHIRT[(h >>> 3) % 12], skin: SKIN[(h >>> 7) % 7], pants: PANTS[(h >>> 10) % 4], long: (h >>> 12) % 2 };
    p.spr = sprite(p); p.q = []; p.log = []; p.path = []; p.carry = null; p.bub = null; p.wk = 0; p.seat = -1; p.room = null; p.ph = 'off'; p.last = null; p.lastT = 0; p.sem = 'rojo';
    return p;
  }

  // ── estado
  let P = [], EV = [], FEED = [], newest = null, dirty = true;
  let cv = null, ctx = null, S = 1, DPR = 1, now = 0, raf = 0, sel = -1, abierto = false;
  let modo = 'vivo', sim = 0, speed = 10, paused = false, tPoll = 0, tUsr = 0, ultimoTs = null, ultSol = 0, cargando = false;
  const $ = id => document.getElementById(id);
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const corto = (t, n) => { t = String(t == null ? '' : t).trim(); return t.length > n ? t.slice(0, n - 1) + '…' : t; };
  const minDe = d => d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60;
  const hm = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0');
  const ahoraMin = () => minDe(new Date());
  const tNow = () => modo === 'vivo' ? ahoraMin() : sim;
  const cafe = () => RK.cafe;
  const first = n => String(n || '').split(' ')[0];
  const hoyIso = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.toISOString(); };

  function quien(nombre) {
    const k = String(nombre || '').trim().toLowerCase(); if (!k || k === '—') return null;
    let p = P.find(x => String(x.nom).toLowerCase() === k || String(x.usr).toLowerCase() === k);
    if (!p) { p = persona(nombre, nombre); p.i = P.length; p.sinUsuario = true; P.push(p); lastTeam = ''; }
    return p;
  }

  // ── de los datos del sistema a "movimientos": qué sala, qué carpeta, qué quedó
  const COPA_TIPO = {}, COPA_REF = {};
  const EMPLE = ['c2_empleados', 'c2_vacaciones', 'c2_ausencias', 'c2_sueldo_liq', 'emp_pedidos'];
  function salaDe(e, id, campo) {
    e = String(e || '');
    if (/^contabilidad/i.test(String(campo || ''))) return 'conta';   // lo que se hace en Contabilidad sobre una copia o sociedad
    if (e.startsWith('c2_vino') || e === 'c2_echeqs') return 'vinos';   // v3.9.350: Vinos (pedidos, entregas, cobros, lotes, e-cheq)
    if (EMPLE.includes(e)) return 'emple';
    if (e.startsWith('c2_')) return 'conta';
    if (e === 'solicitud' || e === 'prenda' || e === 'concesionaria' || e === 'gestor') return 'comer';
    if (e === 'copas_registrales') return ({ empleado: 'empbanco', informe: 'informes', cancelacion: 'cancel', restopais: 'resto' })[COPA_TIPO[id]] || 'copias';
    if (e === 'presupuestos' || e === 'presup_precios') return 'presup';
    if (e === 'sociedades') return 'soc';
    if (e === 'cba_tramites' || e === 'cba_conceptos') return 'cba';
    if (e === 'contabilidad' || e === 'liquidacion') return 'conta';
    return null;
  }
  function refDe(e, id) {
    try {
      if ((e === 'solicitud' || e === 'prenda') && typeof RECORDS !== 'undefined') { const r = RECORDS.find(x => String(x.id) === String(id)); if (r && r.nombrecliente) return r.nombrecliente; }
      if (e === 'copas_registrales' && COPA_REF[id]) return COPA_REF[id];
      if (e === 'sociedades' && typeof SOC_TODAS !== 'undefined') { const r = (SOC_TODAS || []).find(x => String(x.id) === String(id)); if (r && r.nombreSociedad) return r.nombreSociedad; }
    } catch (x) {}
    return '#' + String(id).slice(-6);
  }
  const PRENDA = { enProceso: 'en proceso', presentada: 'presentada', finalizada: 'finalizada', entregada: 'entregada' };
  function armar(grupo) {
    const x = grupo.find(g => g.campo === 'estado') || grupo.find(g => PRENDA[g.campo]) || grupo[0];
    const rk = salaDe(x.entidad, x.entidad_id, x.campo); if (!rk) return null;
    const ref = refDe(x.entidad, x.entidad_id), val = corto(x.valor_nuevo, 40);
    let txt, res;
    if (x.campo === 'estado' && val) { txt = 'pasó ' + ref + ' a ' + val; res = val; }
    else if (PRENDA[x.campo] && x.valor_nuevo && x.valor_nuevo !== 'false') { txt = 'marcó la prenda de ' + ref + ' como ' + PRENDA[x.campo]; res = 'Prenda ' + PRENDA[x.campo]; }
    else if (x.campo === 'creado') { txt = x.entidad === 'solicitud' ? 'cargó la solicitud de ' + (val || ref) : x.entidad === 'copas_registrales' ? 'cargó ' + (val || ref) + ' en ' + RK[rk].n : 'cargó ' + ref; res = 'Nueva'; }
    else if (x.campo === 'alta') { txt = 'dio de alta ' + (val || ref); res = 'Alta'; }
    else { txt = 'cambió ' + corto(x.campo, 30) + ' en ' + ref + (grupo.length > 1 ? ' y ' + (grupo.length - 1) + ' dato' + (grupo.length > 2 ? 's' : '') + ' más' : ''); res = 'Guardado'; }
    const d = new Date(x.created_at);
    const key = x.campo === 'creado' ? 'nueva:' + x.entidad + ':' + x.entidad_id : null;
    return { t: minDe(d), ts: d.getTime(), quien: x.usuario, rk, code: corto(x.campo === 'creado' && val ? val : ref, 14), txt, res: corto(res, 14), ent: x.entidad, id: x.entidad_id, key };
  }
  function agrupar(filas) {
    const out = []; let g = [];
    filas.forEach(f => {
      const a = g[0];
      if (a && a.usuario === f.usuario && a.entidad === f.entidad && String(a.entidad_id) === String(f.entidad_id) && Math.abs(new Date(f.created_at) - new Date(a.created_at)) < 5000) g.push(f);
      else { if (g.length) out.push(g); g = [f]; }
    });
    if (g.length) out.push(g);
    return out.map(armar).filter(Boolean);
  }
  async function copasDe(filas) {
    const ids = [...new Set(filas.filter(f => f.entidad === 'copas_registrales').map(f => String(f.entidad_id)).filter(id => !(id in COPA_TIPO)))];
    for (let i = 0; i < ids.length; i += 100) {
      try {
        const { data } = await SB.from('copas_registrales').select('id,tipo,nro_tramite,nombre').in('id', ids.slice(i, i + 100));
        (data || []).forEach(c => { COPA_TIPO[String(c.id)] = c.tipo || 'copia'; COPA_REF[String(c.id)] = c.nro_tramite || c.nombre || ''; });
      } catch (e) {}
      ids.slice(i, i + 100).forEach(id => { if (!(id in COPA_TIPO)) COPA_TIPO[id] = 'copia'; });
    }
  }
  // solicitudes nuevas de hoy: no van al historial, pero su id es 'S' + la hora en que se cargaron
  function solicitudesNuevas(desde) {
    const out = [];
    try {
      const hoy = typeof hoyLocal === 'function' ? hoyLocal() : '';
      (typeof RECORDS !== 'undefined' ? RECORDS : []).forEach(r => {
        const ms = /^S\d{12,}$/.test(String(r.id)) ? Number(String(r.id).slice(1)) : 0;
        if (!ms || ms <= desde || r.fechaReg !== hoy) return;
        const d = new Date(ms); const ref = r.nombrecliente || ('#' + String(r.id).slice(-6));
        out.push({ t: minDe(d), ts: ms, quien: r.usuario, rk: 'comer', code: corto(ref, 14), txt: 'cargó la solicitud de ' + ref + (r.banco ? ' (' + r.banco + ')' : ''), res: 'Nueva', ent: 'solicitud', id: r.id, key: 'nueva:solicitud:' + r.id });
      });
    } catch (e) {}
    return out;
  }
  async function traerHistorial(desdeIso) {
    let q = SB.from('historial_cambios').select('entidad,entidad_id,campo,valor_nuevo,usuario,created_at').gte('created_at', desdeIso).order('created_at').limit(2000);
    const { data, error } = await q; if (error) throw error;
    const filas = (data || []).filter(f => !ultimoTs || f.created_at > ultimoTs);
    if (filas.length) ultimoTs = filas[filas.length - 1].created_at;
    await copasDe(filas);
    return agrupar(filas);
  }
  async function traerUsuarios() {
    let L = [], B = {};
    try { L = (await _rpc('usuarios_listar')) || []; } catch (e) { return; }
    try { ((await _rpc('usuarios_bloqueos')) || []).forEach(x => { B[String(x.usr).toLowerCase()] = x; }); } catch (e) {}
    L.filter(u => u.activo !== false && u.usr !== 'Invitado').forEach(u => {
      let p = P.find(x => String(x.usr).toLowerCase() === String(u.usr).toLowerCase() || (x.sinUsuario && String(x.nom).toLowerCase() === String(u.nom || '').toLowerCase()));
      if (!p) { p = persona(u.usr, u.nom || u.usr); p.i = P.length; P.push(p); }
      p.usr = u.usr; p.nom = u.nom || u.usr; p.sinUsuario = false; p.lastSeen = u.last_seen || null;
      p.sem = typeof _semColor === 'function' ? _semColor(u.last_seen) : 'rojo';
      if (u.usr === (ME && ME.usr)) p.sem = 'verde';
      const bq = B[String(u.usr).toLowerCase()]; p.bloq = bq && bq.motivo && !bq.pase_hasta ? (/vacaciones/i.test(bq.motivo) ? 'De vacaciones' : /día de trabajo/i.test(bq.motivo) ? 'Hoy no trabaja' : 'Fuera de horario') : '';
    });
    lastTeam = '';
  }

  // ── v3.9.350: trámites trabados (más de 15 días quietos), de lo mismo que arma el Reporte por área (reportes.js)
  const TRAB_DIAS = 15;
  const EA_SALA = { comercial: 'comer', sociedades: 'soc', johndeere: 'soc', cordoba: 'cba', copia: 'copias', empleado: 'empbanco', informe: 'informes', cancelacion: 'cancel', restopais: 'resto', empleados: 'emple' };
  let trabAt = 0, trabCargando = false;
  async function traerTrabados(forzar) {
    if (trabCargando || typeof _eaCargar !== 'function' || typeof _EA === 'undefined') return;
    if (!forzar && Date.now() - trabAt < 15 * 60000) return;
    trabCargando = true; trabAt = Date.now();
    try {
      if (!_EA.cargando && (!_EA.datos || !_EA.at || Date.now() - _EA.at.getTime() > 15 * 60000)) await _eaCargar();
      else if (_EA.cargando) await new Promise(r => { const t0 = Date.now(); const f = () => (!_EA.cargando || Date.now() - t0 > 60000) ? r() : setTimeout(f, 500); f(); });
      ROOMS.forEach(r => r.trab = []);
      const A = _EA.datos || {};
      Object.keys(EA_SALA).forEach(a => {
        const d = A[a]; if (!d || !d.secs) return; const r = RK[EA_SALA[a]];
        d.secs.forEach(sc => (sc.L || []).forEach(x => { if ((x.dias || 0) > TRAB_DIAS) r.trab.push({ txt: x.txt, sub: x.sub || '', dias: x.dias, area: a, k: String(x.k || ''), id: x.id }); }));
      });
      ROOMS.forEach(r => r.trab.sort((a, b) => b.dias - a.dias));
      lastTeam = '';
    } catch (e) { console.warn('oficina · trabados:', e); }
    trabCargando = false;
  }

  // ── v3.9.350: tocar y abrir: lleva a la solicitud, copia, sociedad o trámite (si no, a la sección)
  function espera(cond, fn) { const t0 = Date.now(); const tick = () => { let ok = false; try { ok = cond(); } catch (e) {} if (ok) { try { fn(); } catch (e) { console.warn('oficina · abrir:', e); } } else if (Date.now() - t0 < 12000) setTimeout(tick, 250); }; tick(); }
  const mismoId = id => x => String(x.id) === String(id);
  function abrirSala(rk) {
    const ir = (a, s) => { if (typeof _eaIr === 'function') _eaIr(a, s); };
    switch (rk) {
      case 'comer': if (typeof irAModoPrincipal === 'function') irAModoPrincipal('comercializadora'); break;
      case 'insta': if (typeof abrirIgCreditos === 'function') abrirIgCreditos(); break;
      case 'presup': if (typeof irAModoPrincipal === 'function') irAModoPrincipal('presupuestos'); break;
      case 'soc': ir('sociedades'); break; case 'cba': ir('cordoba'); break;
      case 'copias': ir('copia'); break; case 'empbanco': ir('empleado'); break; case 'informes': ir('informe'); break; case 'cancel': ir('cancelacion'); break; case 'resto': ir('restopais'); break;
      case 'conta': ir('contab'); break; case 'emple': ir('empleados'); break;
      case 'vinos': if (typeof abrirVinos === 'function') abrirVinos(); break;
    }
  }
  function abrirCaso(o) {
    cerrarFicha(); cerrarCierre();
    let ent = o.ent, id = o.id;
    if (!ent && o.k) { const m = o.k.match(/^(so|cb|p|c|e)(.+)$/); if (m) { ent = { so: 'sociedades', cb: 'cba_tramites', p: 'prenda', c: 'copas_registrales', e: 'emp_pedidos' }[m[1]]; id = o.id || m[2]; } }
    try {
      if ((ent === 'solicitud' || ent === 'prenda') && id != null && typeof openPanel === 'function' && typeof RECORDS !== 'undefined' && RECORDS.some(mismoId(id))) {
        if (typeof _eaCom === 'function') _eaCom(); showV('sol'); openPanel(RECORDS.find(mismoId(id)).id); return;
      }
      if (ent === 'copas_registrales' && id != null && typeof abrirCopas === 'function') {
        const t = (o.area && EA_SALA[o.area] && o.area !== 'empleados' ? o.area : '') || COPA_TIPO[String(id)] || 'copia';
        abrirCopas('curso', ['copia', 'empleado', 'informe', 'cancelacion', 'restopais'].includes(t) ? t : 'copia');
        espera(() => typeof COPAS_CACHE !== 'undefined' && COPAS_CACHE.some(mismoId(id)), () => editCopa(COPAS_CACHE.find(mismoId(id)).id)); return;
      }
      if (ent === 'sociedades' && id != null && typeof irAModoPrincipal === 'function') {
        irAModoPrincipal('sociedades');
        espera(() => typeof SOC_TODAS !== 'undefined' && SOC_TODAS.some(mismoId(id)), () => openSociedadPanel(SOC_TODAS.find(mismoId(id)).id)); return;
      }
      if (ent === 'cba_tramites' && id != null && typeof abrirCordoba === 'function') {
        abrirCordoba();
        espera(() => window.CBA && CBA.ok && Array.isArray(CBA.rows) && CBA.rows.some(mismoId(id)), () => CBA.abrir(CBA.rows.find(mismoId(id)).id)); return;
      }
    } catch (e) { console.warn('oficina · abrir:', e); }
    abrirSala(o.rk || (o.area && EA_SALA[o.area]) || (ent ? salaDe(ent, id) : null));
  }

  // ── movimientos de los muñecos
  const conectado = p => modo !== 'vivo' || p.sem !== 'rojo';
  function soltar(p) { if (p.room && p.seat >= 0 && p.room.occ[p.seat] === p.i) p.room.occ[p.seat] = -1; p.seat = -1; }
  function lugar(p, r) { soltar(p); let k = r.occ.indexOf(-1); if (k < 0) k = hash(p.usr) % r.seats.length; else r.occ[k] = p.i; p.seat = r.occ[k] === p.i ? k : -1; p.room = r; return r.seats[k]; }
  function aparecer(p, r) { const s = lugar(p, r); p.x = s[0]; p.y = s[1]; p.ph = 'idle'; p.path = []; p.carry = null; }
  function irCafe(p) { const from = p.room || cafe(); const s = lugar(p, cafe()); p.path = route(from, cafe()).concat([s]); p.ph = 'walkc'; }
  function irse(p) { soltar(p); p.path = route(p.room || cafe(), cafe()).concat([cafe().din, cafe().cor]); p.room = cafe(); p.ph = 'leave'; }
  function empezar(p, e) { const t = RK[e.rk]; p.ev = e; const from = p.room || cafe(); if (p.ph === 'off') { p.x = cafe().cor[0]; p.y = cafe().cor[1]; } soltar(p); p.path = route(from, t).concat([t.cabF]); p.room = t; p.ph = 'tocab'; }
  function mover(p, dt) {
    let left = RM ? 1e6 : 42 * (modo === 'vivo' ? 2 : Math.min(speed, 12)) * dt;
    while (left > 0 && p.path.length) { const [tx, ty] = p.path[0], dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy); if (d <= left) { p.x = tx; p.y = ty; left -= d; p.path.shift(); } else { p.x += dx / d * left; p.y += dy / d * left; p.wk += left; left = 0; } }
    return !p.path.length;
  }
  function step(p, dt) {
    const k = dt * (modo === 'vivo' ? 2 : Math.min(speed, 12));
    switch (p.ph) {
      case 'off': if (p.q.length && conectado(p)) empezar(p, p.q.shift()); else if (conectado(p) && modo === 'vivo') { aparecer(p, cafe()); } break;
      case 'idle':
        if (p.q.length) empezar(p, p.q.shift());
        else if (!conectado(p)) irse(p);
        else if (p.room !== cafe() && tNow() - p.lastT > CAFE_MIN) irCafe(p);
        break;
      case 'walkc': if (mover(p, dt)) p.ph = 'idle'; break;
      case 'leave': if (mover(p, dt)) { p.ph = 'off'; p.room = null; } break;
      case 'tocab': if (mover(p, dt)) { p.ph = 'pick'; p.wait = RM ? 1.2 : .8; p.bub = { t: p.ev.code, u: now + 1800 }; } break;
      case 'pick': p.wait -= k; if (p.wait <= 0) { p.carry = p.room.c; p.path = [lugar(p, p.room)]; p.ph = 'todesk'; } break;
      case 'todesk': if (mover(p, dt)) { p.ph = 'work'; p.wait = p.work = RM ? 2 : 2.4; } break;
      case 'work': p.wait -= k; if (p.wait <= 0) { p.carry = null; p.room.count++; p.bub = { t: '✓ ' + p.ev.res, u: now + 2200 }; p.ph = 'idle'; p.lastT = Math.max(p.lastT, p.ev.t); p.last = p.ev; dirty = true; } break;
    }
  }
  function sumar(lista, animar) {
    lista.sort((a, b) => a.ts - b.ts).forEach(e => {
      const p = quien(e.quien); if (!p) return; e.p = p.i;
      if (EV.some(x => (e.key && x.key === e.key) || (x.ts === e.ts && x.p === e.p && x.txt === e.txt))) return;   // una solicitud nueva llega por las dos vías: va una sola vez
      EV.push(e); FEED.unshift(e); p.log.unshift(e); dirty = true; newest = e;
      if (animar) { p.q.push(e); if (modo === 'vivo') p.sem = 'verde'; }   // si acaba de cargar algo, está conectado else { RK[e.rk].count++; p.last = e; p.lastT = Math.max(p.lastT, e.t); }
    });
  }
  // ubica a cada uno según su último movimiento y el semáforo
  function acomodar() {
    ROOMS.forEach(r => r.occ = r.seats.map(() => -1));
    const t = tNow();
    P.forEach(p => {
      p.path = []; p.carry = null; p.q = []; p.room = null; p.seat = -1;
      if (!conectado(p)) { p.ph = 'off'; return; }
      if (p.last && t - p.lastT <= CAFE_MIN) aparecer(p, RK[p.last.rk]); else aparecer(p, cafe());
    });
  }

  // ── dibujo
  function rect(x, y, w, h, c) { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); }
  function piso(x, y, w, h, a, b) { for (let j = 0; j < h; j += 8) for (let i = 0; i < w; i += 8) rect(x + i, y + j, Math.min(8, w - i), Math.min(8, h - j), ((i + j) / 8) % 2 ? a : b); }
  function planta(x, y) { rect(x + 2, y + 9, 8, 6, '#8a4b2f'); rect(x + 2, y + 9, 8, 2, '#a3603d'); rect(x + 1, y + 3, 10, 7, '#3f9a4f'); rect(x + 3, y, 6, 5, '#56b863'); rect(x, y + 5, 3, 3, '#2f7d3d'); rect(x + 9, y + 4, 3, 4, '#2f7d3d'); }
  function escritorio(r, i) {
    const [x, y] = r.desks[i]; const who = r.occ[i], wp = who >= 0 ? P[who] : null, on = wp && ['idle', 'work'].includes(wp.ph) && wp.room === r, working = on && wp.ph === 'work';
    rect(x, y, 30, 4, '#b07a50'); rect(x, y + 4, 30, 8, '#7a4d32'); rect(x + 1, y + 12, 2, 3, '#4d3020'); rect(x + 27, y + 12, 2, 3, '#4d3020');
    rect(x + 2, y - 6, 10, 7, '#2a2d3a'); rect(x + 3, y - 5, 8, 5, on ? (working && Math.floor(now / 180) % 2 ? '#b9ecff' : '#7fd8ff') : '#3b4152'); rect(x + 6, y + 1, 2, 1, '#2a2d3a');
    if (working) for (let l = 0; l < 3; l++) rect(x + 4, y - 4 + l * 1.5, 2 + ((Math.floor(now / 120) + l * 3) % 6), 1, '#1b4a63');
    rect(x + 16, y + 1, 8, 2, '#d9d4c7');
  }
  function archivo(r) {
    const [x, y] = r.cab; rect(x, y, 16, 26, '#5f6880'); rect(x, y, 16, 3, '#8b93a8'); for (let k = 0; k < 3; k++) { rect(x + 1, y + 4 + k * 7, 14, 6, '#6f7891'); rect(x + 6, y + 6 + k * 7, 4, 1, '#c9cfdb'); }
    const n = Math.min(r.count, 8); for (let k = 0; k < n; k++) { rect(x + 3, y - 2 - k * 2, 10, 2, k % 2 ? shade(r.c, 1.15) : r.c); rect(x + 3, y - 2 - k * 2, 10, 1, shade(r.c, 1.35)); }
    if (r.count) { ctx.font = '700 7px "Pixelify Sans", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const t = String(r.count), w = ctx.measureText(t).width + 5; rect(x + 8 - w / 2, y + 25, w, 9, '#1b1822'); ctx.fillStyle = '#ffcf4a'; ctx.fillText(t, x + 8, y + 29.5); }
  }
  function trabado(r) {
    if (!r.trab || !r.trab.length) return; const x = r.cab[0] - 15, y = r.cab[1] + 12;
    if (!RM && Math.floor(now / 500) % 2) rect(x - 2, y - 4, 16, 15, 'rgba(255,207,74,.45)');
    rect(x - 1, y - 1, 14, 11, '#1b1822'); rect(x, y, 12, 9, '#e8473f'); rect(x, y - 2, 5, 2, '#e8473f'); rect(x + 5, y + 1, 2, 4, '#fff'); rect(x + 5, y + 6, 2, 2, '#fff');
    ctx.font = '700 7px "Pixelify Sans", monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; const t = String(r.trab.length), w = ctx.measureText(t).width + 4;
    rect(x + 8, y + 7, w, 8, '#1b1822'); ctx.fillStyle = '#ffcf4a'; ctx.fillText(t, x + 8 + w / 2, y + 11.5);
  }
  function sala(r) {
    const f = FL[r.g]; piso(r.x, r.y + 12, RW, RH - 12, f[0], f[1]); rect(r.x, r.y, RW, 12, '#3a3550'); rect(r.x, r.y + 10, RW, 2, r.c);
    rect(r.x - 3, r.y, 3, RH, '#3a3550'); rect(r.x + RW, r.y, 3, RH, '#3a3550'); rect(r.x - 3, r.y + RH - 3, RW / 2 - 6, 3, '#3a3550'); rect(r.x + RW / 2 + 9, r.y + RH - 3, RW / 2 - 6, 3, '#3a3550');
    ctx.font = '700 8px "Pixelify Sans", monospace'; ctx.textBaseline = 'middle'; ctx.textAlign = 'left'; ctx.fillStyle = '#fff3da'; ctx.fillText(r.n, r.x + 4, r.y + 5.5);
    if (r.k === 'cafe') { rect(r.x + 8, r.y + 16, 14, 20, '#4a4458'); rect(r.x + 10, r.y + 19, 10, 6, '#2a2d3a'); rect(r.x + 12, r.y + 27, 6, 4, '#c9cfdb'); rect(r.x + 36, r.y + 46, 24, 14, '#b07a50'); rect(r.x + 36, r.y + 46, 24, 3, '#c99467'); rect(r.x + 78, r.y + 44, 22, 14, '#b07a50'); rect(r.x + 78, r.y + 44, 22, 3, '#c99467'); planta(r.x + 102, r.y + 15); }
    else planta(r.x + 3, r.y + RH - 18);
  }
  function muneco(p) {
    if (p.ph === 'off') return; const mv = ['tocab', 'todesk', 'walkc', 'leave'].includes(p.ph) && p.path.length; const fr = mv ? 1 + Math.floor(p.wk / 5) % 2 : 0;
    const bob = (p.ph === 'work' && !RM && Math.floor(now / 160) % 2) || (p.ph === 'idle' && !RM && Math.floor(now / 600 + p.i) % 4 === 0) ? 1 : 0; const x = Math.round(p.x), y = Math.round(p.y) - bob;
    ctx.drawImage(p.spr[fr], x - 7, y - 17);
    if (p.carry && p.ph !== 'work') { rect(x - 5, y - 10, 10, 7, shade(p.carry, .6)); rect(x - 4, y - 9, 8, 5, p.carry); rect(x - 4, y - 10, 4, 1, shade(p.carry, 1.3)); }
  }
  function arriba(p) {
    if (p.ph === 'off') return; const x = Math.round(p.x), y = Math.round(p.y);
    if (p.ph === 'work') { const f = 1 - p.wait / p.work; rect(x - 9, y - 24, 18, 5, '#1b1822'); rect(x - 8, y - 23, Math.max(1, 16 * f), 3, '#ffcf4a'); }
    else if (p.bub && now < p.bub.u) { ctx.font = '700 7px "Pixelify Sans", monospace'; const w = ctx.measureText(p.bub.t).width + 8, by = y - 23; rect(x - w / 2 - 1, by - 6, w + 2, 11, '#1b1822'); rect(x - w / 2, by - 5, w, 9, '#fffaf0'); rect(x - 1, by + 4, 3, 2, '#1b1822'); ctx.fillStyle = '#1b1822'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.bub.t, x, by - .5); }
    if (sel === p.i) { const yy = y - (p.ph === 'work' || (p.bub && now < p.bub.u) ? 31 : 22) - (RM ? 0 : Math.floor(now / 250) % 2); rect(x - 3, yy - 4, 7, 2, '#1b1822'); rect(x - 2, yy - 3, 5, 2, '#ffcf4a'); rect(x - 1, yy - 1, 3, 2, '#ffcf4a'); rect(x, yy + 1, 1, 1, '#ffcf4a'); }
  }
  function dibujar() {
    if (!ctx) return; ctx.setTransform(S * DPR, 0, 0, S * DPR, 0, 0); ctx.imageSmoothingEnabled = false;
    piso(0, 0, W, H, '#e3dccf', '#d6cebf'); ROOMS.forEach(sala);
    for (let i = ROOMS.length; i < C * ROWS; i++) { const x = G + (i % C) * (RW + G), y = Math.floor(i / C) * (RH + G); piso(x, y, RW, RH, '#8fc77a', '#84bd6e'); planta(x + 20, y + 20); planta(x + 70, y + 34); planta(x + 44, y + 50); }
    const L = []; ROOMS.forEach(r => { if (r.k !== 'cafe') { L.push({ y: r.cab[1] + 26, f: () => { archivo(r); trabado(r); } }); [0, 1, 2].forEach(i => L.push({ y: r.desks[i][1] + 8, f: () => escritorio(r, i) })); } });
    P.forEach(p => L.push({ y: p.y || 0, f: () => muneco(p) })); L.sort((a, b) => a.y - b.y).forEach(o => o.f()); P.forEach(arriba);
  }
  function medir() {
    if (!cv) return; const box = cv.parentElement; const w = box.clientWidth - 8; if (w <= 0) return;
    const cols = w < 520 ? 2 : w < 860 ? 3 : 4;
    if (cols !== C || !W) { layout(cols); acomodar(); }
    DPR = Math.min(devicePixelRatio || 1, 3); S = w / W; cv.width = Math.round(w * DPR); cv.height = Math.round(w * H / W * DPR); cv.style.width = w + 'px'; cv.style.height = (w * H / W) + 'px';
  }

  // ── pantalla
  const CSS = `#ofi-root{--o-bg:#15131f;--o-pan:#201d2e;--o-line:#332f47;--o-ink:#f4efe4;--o-mute:#b7b0c9;--o-acc:#ffcf4a;color:var(--o-ink)}
#ofi-root .o-px{font-family:"Pixelify Sans",Inter,monospace}
#ofi-root .o-grid{display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
@media(min-width:1100px){#ofi-root .o-grid{grid-template-columns:minmax(0,1.8fr) minmax(0,1fr)}}
#ofi-root .o-stage{background:#0d0c14;border:3px solid var(--o-line);border-radius:14px;padding:4px}
#ofi-root canvas{display:block;border-radius:8px;image-rendering:pixelated;touch-action:manipulation}
#ofi-root .o-hud{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-top:8px;background:var(--o-bg);border-radius:12px;padding:8px}
#ofi-root .o-clock{font:700 22px "Pixelify Sans",monospace;color:var(--o-acc);margin-right:auto;padding:0 6px}
#ofi-root .o-clock small{font:500 13px Inter,sans-serif;color:var(--o-mute);margin-left:6px}
#ofi-root button{font:600 14px Inter,sans-serif;color:var(--o-ink);background:var(--o-pan);border:2px solid var(--o-line);border-radius:10px;min-height:40px;padding:0 12px;cursor:pointer}
#ofi-root button[aria-pressed=true]{background:var(--o-acc);color:#1b1822;border-color:var(--o-acc)}
#ofi-root .o-side{background:var(--o-bg);border-radius:14px;padding:12px 14px;max-height:620px;overflow:auto}
#ofi-root .o-side h3{font:700 18px "Pixelify Sans",monospace;margin:0 0 6px;color:var(--o-ink)}
#ofi-root .o-feed{list-style:none;margin:0;padding:0}
#ofi-root .o-feed li{padding:7px 0;border-top:1px solid var(--o-line);font-size:14px;line-height:1.4}
#ofi-root .o-feed li:first-child{border-top:0}
#ofi-root .o-feed time{font-family:"Pixelify Sans",monospace;color:var(--o-acc);margin-right:6px}
#ofi-root .o-tag{display:inline-block;font-size:12px;padding:0 7px;border-radius:6px;background:var(--c);color:#fff;margin-left:4px;white-space:nowrap}
#ofi-root .o-team{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
#ofi-root .o-team button{display:flex;align-items:center;gap:6px;padding:0 10px 0 6px;background:var(--o-bg)}
#ofi-root .o-team canvas{width:21px;height:27px}
#ofi-root .o-team .n{font-family:"Pixelify Sans",monospace;color:var(--o-acc)}
#ofi-root .o-dot{width:9px;height:9px;border-radius:50%;display:inline-block}
#ofi-root .o-dot.verde{background:#16a34a}#ofi-root .o-dot.amarillo{background:#eab308}#ofi-root .o-dot.rojo{background:#dc2626}
#ofi-root .o-team .off{opacity:.55}
#ofi-root .o-ley{font-size:12px;color:var(--muted);margin:6px 2px 0}
#ofi-sheet{position:fixed;left:50%;bottom:0;transform:translate(-50%,110%);width:min(520px,100%);background:#f4efe4;color:#1b1822;border-radius:18px 18px 0 0;padding:16px 18px calc(18px + env(safe-area-inset-bottom));box-shadow:0 -10px 40px #0008;transition:transform .25s ease;z-index:9100;max-height:70vh;overflow:auto}
#ofi-sheet.open{transform:translate(-50%,0)}
#ofi-sheet .t{display:flex;gap:14px;align-items:center}
#ofi-sheet .t canvas{width:48px;height:62px;image-rendering:pixelated;background:#e4dccb;border-radius:10px;padding:4px}
#ofi-sheet h4{margin:0;font:700 22px/1.1 "Pixelify Sans",monospace}
#ofi-sheet .x{margin-left:auto;background:#1b1822;color:#f4efe4;border:0;border-radius:10px;min-height:40px;padding:0 14px;font-weight:600;cursor:pointer}
#ofi-sheet .st{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px;margin:12px 0}
#ofi-sheet .st div{background:#e7dfcf;border-radius:10px;padding:8px 10px;font-size:13px}
#ofi-sheet .st b{display:block;font:700 16px/1.3 "Pixelify Sans",monospace}
#ofi-sheet ol{list-style:none;margin:0;padding:0}
#ofi-sheet li{padding:6px 0;border-top:1px solid #d8cfbd;font-size:14px}
#ofi-sheet time{font-family:"Pixelify Sans",monospace;color:#9b6a00;margin-right:6px}
#ofi-root .o-ab,#ofi-sheet .o-ab,#ofi-cierre .o-ab{font:600 12px Inter,sans-serif;min-height:30px;padding:0 10px;margin-left:6px;background:#1b1822;color:#f4efe4;border:0;border-radius:8px;cursor:pointer}
#ofi-root .o-feed .o-ab{background:var(--o-pan);border:1.5px solid var(--o-line)}
#ofi-sheet .dias{font-family:"Pixelify Sans",monospace;color:#c0392b;margin-right:6px}
#ofi-root #ofi-ci.listo{background:var(--o-acc);color:#1b1822;border-color:var(--o-acc)}
#ofi-cierre{position:fixed;inset:0;background:rgba(0,0,0,.55);display:none;place-items:center;z-index:9200;padding:12px}
#ofi-cierre.on{display:grid}
#ofi-cierre .cb{background:#f4efe4;color:#1b1822;border-radius:16px;padding:16px 18px;width:min(660px,100%);max-height:86vh;overflow:auto}
#ofi-cierre .ct{display:flex;align-items:center}#ofi-cierre h4{margin:0;font:700 24px "Pixelify Sans",monospace}
#ofi-cierre .x{margin-left:auto;background:#1b1822;color:#f4efe4;border:0;border-radius:10px;min-height:40px;padding:0 14px;font-weight:600;cursor:pointer}
#ofi-cierre p{margin:4px 0 12px;color:#4a4458;font-size:14px}
#ofi-cierre .cr{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.4fr) minmax(0,1.7fr);gap:4px 10px;padding:9px 0;border-top:1px solid #d8cfbd;align-items:center;font-size:14px}
#ofi-cierre .cr b{font:700 20px "Pixelify Sans",monospace}#ofi-cierre .nm{display:flex;gap:8px;align-items:center;font-weight:700}
#ofi-cierre canvas{width:21px;height:27px;image-rendering:pixelated}#ofi-cierre small{display:block;color:#6b6478;font-size:12px}
@media(prefers-reduced-motion:reduce){#ofi-sheet{transition:none}}`;
  function montar() {
    if (!$('ofi-font')) { const l = document.createElement('link'); l.id = 'ofi-font'; l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Pixelify+Sans:wght@500;700&display=swap'; document.head.appendChild(l); }
    if (!$('ofi-css')) { const st = document.createElement('style'); st.id = 'ofi-css'; st.textContent = CSS; document.head.appendChild(st); }
    const root = $('ofi-root'); if (!root || $('ofi-cv')) return;
    root.innerHTML = `<div class="o-grid"><div><div class="o-stage"><canvas id="ofi-cv" aria-label="Oficina con los muñecos del equipo"></canvas></div>
      <div class="o-hud"><div class="o-clock" id="ofi-clock">--:--</div>
      <button id="ofi-vivo" aria-pressed="true">En vivo</button><button id="ofi-rep">Ver el día de nuevo</button>
      <span id="ofi-repc" style="display:none;gap:6px;flex-wrap:wrap"><button id="ofi-pp">❚❚ Pausa</button><button data-s="5">x5</button><button data-s="15">x15</button><button data-s="40">x40</button></span><button id="ofi-ci">Cierre del día</button></div>
      <div class="o-team" id="ofi-team"></div>
      <p class="o-ley">Tocá un muñeco para ver qué hizo hoy, o una sala para ver sus trámites trabados (🔴 carpeta roja: más de ${TRAB_DIAS} días quietos). 🟢🟡 conectado según el semáforo · 🔴 no está en la oficina · más de ${CAFE_MIN} min sin movimientos: al café.</p></div>
      <aside class="o-side"><h3>Lo último que pasó</h3><ol class="o-feed" id="ofi-feed"></ol></aside></div>`;
    if (!$('ofi-sheet')) { const sh = document.createElement('div'); sh.id = 'ofi-sheet'; sh.setAttribute('role', 'dialog'); sh.innerHTML = '<div class="t"><canvas id="ofi-av" width="14" height="18"></canvas><div><h4 id="ofi-shn"></h4><span id="ofi-sha"></span></div><button class="x" id="ofi-shx">Cerrar</button></div><div class="st"><div><span id="ofi-shl1">Movimientos hoy</span><b id="ofi-shc">0</b></div><div><span id="ofi-shl2">Ahora</span><b id="ofi-shnow"></b></div></div><ol id="ofi-shlog"></ol>'; document.body.appendChild(sh); $('ofi-shx').onclick = cerrarFicha; sh.addEventListener('click', clicAbrir); }
    if (!$('ofi-cierre')) { const c = document.createElement('div'); c.id = 'ofi-cierre'; c.setAttribute('role', 'dialog'); c.innerHTML = '<div class="cb"><div class="ct"><h4>Cierre del día</h4><button class="x" id="ofi-cix">Cerrar</button></div><p id="ofi-cisub"></p><div id="ofi-cibody"></div></div>'; document.body.appendChild(c); $('ofi-cix').onclick = cerrarCierre; c.addEventListener('click', e => { if (e.target === c) cerrarCierre(); }); }
    cv = $('ofi-cv'); ctx = cv.getContext('2d');
    cv.addEventListener('click', e => { const b = tocar(e); if (b >= 0) { ficha(b); return; } const r = tocarSala(e); if (r) fichaSala(r); else if (sel >= 0 || selR) cerrarFicha(); });
    $('ofi-feed').addEventListener('click', clicAbrir); $('ofi-ci').onclick = cierre;
    cv.addEventListener('pointermove', e => { cv.style.cursor = tocar(e) >= 0 ? 'pointer' : 'default'; });
    $('ofi-team').addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (b) ficha(+b.dataset.p); });
    $('ofi-vivo').onclick = () => vivo();
    $('ofi-rep').onclick = () => repetir();
    $('ofi-pp').onclick = () => { paused = !paused; $('ofi-pp').textContent = paused ? '▶ Seguir' : '❚❚ Pausa'; };
    $('ofi-repc').querySelectorAll('button[data-s]').forEach(b => b.onclick = () => { speed = +b.dataset.s; botones(); });
    new ResizeObserver(() => { medir(); dibujar(); }).observe(cv.parentElement);
  }
  function tocarSala(e) { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H; return ROOMS.find(q => q.k !== 'cafe' && x >= q.x && x <= q.x + RW && y >= q.y && y <= q.y + RH) || null; }
  // botones «Abrir»: data-ev = índice del movimiento en EV · data-tr = sala|índice del trabado
  function clicAbrir(e) {
    const b = e.target.closest('button[data-ev],button[data-tr]'); if (!b) return; e.stopPropagation();
    if (b.dataset.ev != null) { const ev = EV[+b.dataset.ev]; if (ev) abrirCaso(ev); return; }
    const [rk, i] = b.dataset.tr.split('|'); const t = RK[rk] && RK[rk].trab[+i]; if (t) abrirCaso(Object.assign({ rk }, t));
  }
  const btnEv = e => '<button class="o-ab" data-ev="' + EV.indexOf(e) + '">Abrir</button>';
  function tocar(e) { const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W, y = (e.clientY - r.top) / r.height * H; let best = -1, bd = 1e9; P.forEach((p, i) => { if (p.ph === 'off') return; const d = Math.hypot(x - p.x, (y - p.y + 8) * .8); if (d < 13 && d < bd) { bd = d; best = i; } }); return best; }
  function botones() {
    $('ofi-vivo').setAttribute('aria-pressed', String(modo === 'vivo')); $('ofi-rep').setAttribute('aria-pressed', String(modo !== 'vivo'));
    $('ofi-repc').style.display = modo === 'vivo' ? 'none' : 'flex';
    $('ofi-repc').querySelectorAll('button[data-s]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.s === speed)));
  }
  function avatar(c, p) { const x = c.getContext('2d'); x.imageSmoothingEnabled = false; x.clearRect(0, 0, 14, 18); x.drawImage(p.spr[0], 0, 0); }
  function ahoraTxt(p) {
    if (p.bloq && p.ph === 'off') return p.bloq;
    if (!conectado(p) || p.ph === 'off') return 'No está en el sistema' + (p.lastSeen ? ' (desde las ' + hm(minDe(new Date(p.lastSeen))) + ')' : '');
    const e = p.ev, r = p.room;
    switch (p.ph) { case 'tocab': return 'Va a ' + r.n + ' a buscar ' + e.code; case 'pick': return 'Busca ' + e.code + ' en el archivo'; case 'todesk': return 'Lleva ' + e.code + ' a la compu'; case 'work': return 'Carga ' + e.code + ' en ' + r.n; case 'leave': return 'Se va de la oficina'; }
    if (r === cafe()) return p.last ? 'En el café: sin movimientos desde las ' + hm(p.lastT) : 'En el café: sin movimientos hoy';
    return 'En ' + r.n;
  }
  let lastTeam = '';
  function equipo() {
    const L = P.map((p, i) => ({ p, i })).filter(o => !o.p.sinUsuario || o.p.log.length);
    $('ofi-team').innerHTML = L.map(({ p, i }) => '<button data-p="' + i + '"' + (p.ph === 'off' ? ' class="off"' : '') + ' aria-label="' + esc(p.nom) + '"><canvas width="14" height="18"></canvas>' + (modo === 'vivo' ? '<span class="o-dot ' + esc(p.sem) + '"></span>' : '') + esc(first(p.nom)) + ' <span class="n">' + p.log.length + '</span></button>').join('');
    $('ofi-team').querySelectorAll('canvas').forEach((c, k) => avatar(c, L[k].p));
  }
  function li(e) { const r = RK[e.rk]; return '<li><time>' + hm(e.t) + '</time><b>' + esc(first(P[e.p].nom)) + '</b> ' + esc(e.txt) + ' <span class="o-tag" style="--c:' + r.c + '">' + esc(r.n) + '</span>' + btnEv(e) + '</li>'; }
  function ui() {
    $('ofi-clock').innerHTML = hm(tNow()) + '<small>' + (modo === 'vivo' ? 'en vivo' : 'repaso de hoy') + '</small>';
    if (dirty) {
      const lista = modo === 'vivo' ? FEED : FEED.filter(e => e.t <= sim);
      $('ofi-feed').innerHTML = lista.slice(0, 60).map(li).join('') || '<li>Todavía no hay movimientos hoy.</li>'; dirty = false;
    }
    const sig = P.map(p => p.log.length + p.ph.slice(0, 1) + p.sem).join() + modo; if (sig !== lastTeam) { lastTeam = sig; equipo(); }
    if (sel >= 0 && P[sel]) {
      const p = P[sel]; const log = modo === 'vivo' ? p.log : p.log.filter(e => e.t <= sim);
      $('ofi-shc').textContent = log.length; $('ofi-shnow').textContent = ahoraTxt(p);
      const html = log.slice(0, 10).map(e => '<li><time>' + hm(e.t) + '</time>' + esc(e.txt) + ' <span class="o-tag" style="--c:' + RK[e.rk].c + '">' + esc(RK[e.rk].n) + '</span>' + btnEv(e) + '</li>').join('') || '<li>Todavía no movió nada hoy.</li>';
      if ($('ofi-shlog').innerHTML !== html) $('ofi-shlog').innerHTML = html;
    }
    if (selR) {
      const r = selR, hoy = (modo === 'vivo' ? EV : EV.filter(e => e.t <= sim)).filter(e => e.rk === r.k).slice().reverse();
      $('ofi-shc').textContent = r.trab.length; $('ofi-shnow').textContent = hoy.length;
      const html = (r.trab.slice(0, 25).map((t, i) => '<li><span class="dias">' + t.dias + ' días</span>' + esc(t.txt) + (t.sub ? ' · ' + esc(t.sub) : '') + '<button class="o-ab" data-tr="' + r.k + '|' + i + '">Abrir</button></li>').join('') || '<li>Nada trabado en esta sala.</li>')
        + (r.trab.length > 25 ? '<li>Y ' + (r.trab.length - 25) + ' más: están en Reporte por área.</li>' : '')
        + hoy.slice(0, 8).map(e => '<li><time>' + hm(e.t) + '</time>' + esc(first(P[e.p].nom)) + ' ' + esc(e.txt) + btnEv(e) + '</li>').join('');
      if ($('ofi-shlog').innerHTML !== html) $('ofi-shlog').innerHTML = html;
    }
    const tarde = ahoraMin() >= 17 * 60 + 30, ci = $('ofi-ci'); if (ci && ci.classList.contains('listo') !== tarde) { ci.classList.toggle('listo', tarde); ci.textContent = tarde ? 'Cierre del día listo' : 'Cierre del día'; }
  }
  // ── v3.9.350: cierre del día: qué movió cada uno, en qué salas y de qué hora a qué hora
  function cierre() {
    cerrarFicha();
    const L = P.map(p => { const log = EV.filter(e => e.p === p.i), salas = {}; log.forEach(e => { const n = RK[e.rk].n; salas[n] = (salas[n] || 0) + 1; }); return { p, n: log.length, salas, ini: log[0], fin: log[log.length - 1] }; })
      .filter(x => x.n || !x.p.sinUsuario).sort((a, b) => b.n - a.n || String(a.p.nom).localeCompare(String(b.p.nom), 'es'));
    const tot = L.reduce((a, x) => a + x.n, 0);
    $('ofi-cisub').textContent = tot + ' movimientos hoy hasta las ' + hm(ahoraMin()) + '.';
    $('ofi-cibody').innerHTML = L.map(x => '<div class="cr"><div class="nm"><canvas width="14" height="18"></canvas>' + esc(x.p.nom) + '</div><b>' + x.n + '</b><div>' + (Object.entries(x.salas).sort((a, b) => b[1] - a[1]).map(([k, v]) => esc(k) + ' ' + v).join(' · ') || 'Sin movimientos') + (x.ini ? '<small>De ' + hm(x.ini.t) + ' a ' + hm(x.fin.t) + '</small>' : '') + '</div></div>').join('');
    $('ofi-cibody').querySelectorAll('canvas').forEach((c, k) => avatar(c, L[k].p));
    $('ofi-cierre').classList.add('on');
  }
  function cerrarCierre() { const c = $('ofi-cierre'); if (c) c.classList.remove('on'); }
  let selR = null;
  function fichaSala(r) {
    sel = -1; selR = r; $('ofi-shn').textContent = r.n; $('ofi-sha').textContent = GN[r.g];
    const x = $('ofi-av').getContext('2d'); x.clearRect(0, 0, 14, 18); x.fillStyle = r.c; x.fillRect(1, 6, 12, 9); x.fillRect(1, 4, 5, 2);
    $('ofi-shl1').textContent = 'Trabados más de ' + TRAB_DIAS + ' días'; $('ofi-shl2').textContent = 'Movimientos hoy';
    $('ofi-sheet').classList.add('open'); ui();
  }
  function ficha(i) { selR = null; $('ofi-shl1').textContent = 'Movimientos hoy'; $('ofi-shl2').textContent = 'Ahora'; sel = i; const p = P[i]; $('ofi-shn').textContent = p.nom; $('ofi-sha').textContent = modo === 'vivo' ? ({ verde: '🟢 Activo', amarillo: '🟡 Hace un rato', rojo: '🔴 Sin conexión' })[p.sem] + (p.bloq ? ' · ' + p.bloq : '') : 'Repaso de hoy'; avatar($('ofi-av'), p); $('ofi-sheet').classList.add('open'); ui(); }
  function cerrarFicha() { sel = -1; selR = null; const s = $('ofi-sheet'); if (s) s.classList.remove('open'); }

  // ── modos: en vivo (lee cada 30 s) y "ver el día de nuevo" (repasa lo de hoy, más rápido)
  function vivo() {
    modo = 'vivo'; paused = false; ROOMS.forEach(r => r.count = 0);
    P.forEach(p => { p.log = []; p.last = null; p.lastT = 0; });
    EV.forEach(e => { const p = P[e.p]; p.log.unshift(e); RK[e.rk].count++; if (!p.last || e.ts >= p.last.ts) { p.last = e; p.lastT = e.t; } });
    acomodar(); dirty = true; lastTeam = ''; botones();
  }
  function repetir() {
    modo = 'rep'; paused = false; speed = 15; ROOMS.forEach(r => { r.count = 0; r.occ = r.seats.map(() => -1); });
    const ini = EV.length ? Math.min(...EV.map(e => e.t)) - 5 : 8 * 60;
    sim = Math.max(0, ini); EV.forEach(e => e.f = false);
    P.forEach(p => { p.log = EV.filter(e => e.p === p.i && e.t <= sim).reverse(); p.last = null; p.lastT = sim; p.q = []; p.path = []; p.carry = null; p.room = null; p.seat = -1; aparecer(p, cafe()); });
    dirty = true; lastTeam = ''; botones(); $('ofi-pp').textContent = '❚❚ Pausa';
  }
  async function cargar() {
    if (cargando) return; cargando = true;
    try {
      const nuevos = await traerHistorial(hoyIso());
      const sols = solicitudesNuevas(ultSol); sols.forEach(s => { if (s.ts > ultSol) ultSol = s.ts; });
      sumar(nuevos.concat(sols), modo === 'vivo' && W > 0 && EV.length > 0);
    } catch (e) { console.warn('oficina:', e); }
    cargando = false;
  }
  let last = 0;
  function loop(ts) {
    if (!abierto) return;
    const v = $('v-oficina'); if (!v || v.style.display === 'none') { cerrar(); return; }
    const dt = Math.min(.1, (ts - last) / 1000 || 0); last = ts; now = ts;
    if (modo === 'vivo') {
      if (ts - tPoll > 30000) { tPoll = ts; cargar(); }
      if (ts - tUsr > 60000) { tUsr = ts; traerUsuarios(); traerTrabados(false); }
    } else if (!paused) {
      const fin = Math.max(ahoraMin(), sim);
      if (sim < fin) { sim = Math.min(fin, sim + dt * speed); EV.forEach(e => { if (!e.f && e.t <= sim) { e.f = true; P[e.p].log.unshift(e); P[e.p].q.push(e); dirty = true; } }); }
    }
    if (modo === 'vivo' || !paused) P.forEach(p => step(p, dt));
    dibujar(); ui(); raf = requestAnimationFrame(loop);
  }
  let dia = '';
  async function abrir() {
    if (typeof _ofiPuede === 'function' && !_ofiPuede()) return;
    montar(); if (abierto) return; abierto = true;
    $('ofi-clock').innerHTML = '⏳<small>cargando la oficina…</small>';
    const d = hoyIso(); if (d !== dia) { dia = d; EV = []; FEED = []; ultimoTs = null; ultSol = 0; P.forEach(p => { p.log = []; p.last = null; p.lastT = 0; }); }
    await traerUsuarios(); await cargar();
    tPoll = tUsr = performance.now(); W = 0; medir(); vivo(); traerTrabados(true);
    last = performance.now(); raf = requestAnimationFrame(loop);
  }
  function cerrar() { abierto = false; cancelAnimationFrame(raf); cerrarFicha(); cerrarCierre(); }
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (sel >= 0 || selR) cerrarFicha(); cerrarCierre(); } });
  window.OFI = { abrir, cerrar };
})();

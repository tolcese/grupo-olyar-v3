// ══════════════════════════════════════════════════════════════
// CONTABILIDAD 2 — Etapas 1 a 5 (v3.9.74). v3.9.76: en pantalla se llama solo "Contabilidad".
// v3.9.210: la retribución del banco suma en el mes en que el banco la paga (fecha_pago_banco), no en el de la liquidación (C2.fotoMes).
// v3.9.215: SÍ/NO "Va por Finso" por operación (c2_ajustes campo finso_aplica): CONTRERAS (03/12) pasó por la cuenta.
// v3.9.213: ICBC y Galicia por FINSO (liquidados desde finso_desde): sin impuesto al crédito; a Caja entra solo la comisión (bruta − com. comercial); la agencia la paga Finso (solo fecha).
// v3.9.212: Facturas → ＋ Nueva factura junta varias cosas por área (1 Columbia · 2 John Deere · 3 Banco: 5 tipos mezclados · 4 Sociedades del mismo cliente · 5 Córdoba). SQL sql/facturas_juntas.sql.
// v3.9.211: solo los bancos de Configuración pagan retribución (hoy COLUMBIA) y se factura una vez por mes con IVA (c2_retrib_facturas · SQL sql/retrib_facturas.sql).
// Etapa 1 (lectura): liquidación, parámetros, controles.
// Etapa 2: Caja y bancos (tablas c2_*). Los pagos de una operación también tildan la tabla contabilidad.
// Etapa 3: Cobrar y pagar (pendientes agrupados por agencia / gestor / banco).
// v3.9.42: montos calculados con % de Parámetros + ajustes manuales (tabla c2_ajustes) + SÍ/NO comisión gestor.
// v3.9.43: SÍ/NO retribución banco (campo retrib_aplica).
// v3.9.44: impuesto al crédito fijo 1,2 % (IMP_CREDITO_PCT).
// v3.9.123: EMPLEADO DE BANCO (SQL c2_empleado_banco.sql): igual a Copias Registrales (misma tabla copas_registrales con tipo 'empleado'), con tarifas (eb_*) y facturas (tipo) propias; ítem aparte en Operaciones y en el Resultado del mes.
// v3.9.121: SUELDOS · sueldo fijo por empleado + 💸 Pagar sueldo (quincena = sueldo ÷ 2, mes completo, vacaciones = sueldo ÷ 25 × días) con el pago en Caja en el mismo paso; Gastos muestra los sueldos del mes (SQL c2_sueldos_rapido.sql).
// v3.9.120: sección SOCIEDADES (SQL c2_sociedades.sql): honorario a mano + IVA, una factura por operación al cliente, gastos pagados en Caja; suma al Resultado del mes por fecha de factura.
// v3.9.113: sección COPIAS REGISTRALES (SQL c2_copias.sql): tarifa fija por zona (Resto / Sur), facturas al banco, gastos por copia pagados en Caja; suma al Resultado del mes por fecha de factura.
// v3.9.99: sección SUELDOS (SQL c2_sueldos.sql): liquidaciones del estudio, pagos en Caja, costo empresa al Resultado del mes trabajado.
// v3.9.98: Gastos → filtro de categorías con tildes (varias a la vez).
// v3.9.96: permisos por sección (C2.puedeSeccion / puedeEscribir / puedeCerrar respetan Usuarios → Permisos).
// v3.9.79: Resultado del mes = ganancia COBRADA + gastos (con signo: ingresos − egresos) + resultado trámites. Planilla "Resultado del mes" en la foto.
// v3.9.74: etapa 5 — Resumen del mes y Cierres de mes (SQL c2_cierres.sql; candado por trigger + chequeos en la app).
// v3.9.67: SÍ/NO impuesto al crédito (campo imp_aplica; SQL c2_imp_aplica.sql).
// v3.9.64: malvarez carga, edita y anula en Contabilidad 2 (igual que admin, claudionieva y malvarez).
// v3.9.63: malvarez (Mariano Alvarez) entra a Contabilidad 2.
// v3.9.62: sección Trámites (plata de los trámites de Córdoba; SQL cba_caja.sql). Caja reconoce esos movimientos.
// v3.9.54: Gastos por CATEGORÍA (tabla c2_gastos_cat + columna c2_movimientos.gasto_cat_id; SQL c2_gastos.sql), ingreso o egreso.
// v3.9.53: sección Gastos (editar y anular con motivo).
// v3.9.52: pagos extras en Caja (vínculo 'extras'; SQL c2_extras.sql).
// v3.9.51: pago de comisión comercial/operativa en Caja (vínculo 'comercial'; SQL c2_comercial.sql).
// v3.9.50: Caja limpia filtros al entrar, aviso de filtros activos y link "ver en caja ›" desde el recorrido.
// v3.9.49: COLUMBIA debita el impuesto 1,2 % al liquidar (IMP_EN_LIQ): la casilla del impuesto va en Registrar ingreso.
// v3.9.48: Caja y bancos → movimientos ordenables por columna (cliente, fecha, cuenta, concepto, montos…).
// v3.9.47: en el Recorrido del dinero no se muestran la retribución en NO ni el gestor sin nada para pagar.
// v3.9.46: botón Eliminar cuenta (sin movimientos activos; función SQL c2_eliminar_cuenta).
// v3.9.45: arranque de Caja = fecha de arranque más antigua de las cuentas activas (antes fijo 01/11).
//  - Liquidación por operación (lista + detalle)
//  - Parámetros (porcentajes actuales; se editan en Contabilidad → Cambio de coeficientes)
//  - Controles (diferencias entre lo guardado en Contabilidad y lo calculado)
// Usa globales de index.html: SB, ME, RECORDS, getBancos, bancoDisplay, colorBanco, toast, _sbAll, editRec
// ══════════════════════════════════════════════════════════════
(function () {
  'use strict';

  const C2 = window.C2 = {
    seccion: 'inicio',   // v3.9.146: Contabilidad abre en Inicio
    opId: null,
    cont: {},            // solicitud_id -> fila de tabla contabilidad
    coef: { impCredito: 1.2, comLukaya: 3.2, comGestor: 0.5, retribBanco: 4.0 },
    coefBanco: [],       // [{banco, com_lukaya}]
    cargado: false,
    cargando: false,
    filtro: { alcance: 'liquidadas', desde: '', hasta: '', q: '', falta: '' }
  };

  // ── utilidades ──
  const num = v => {
    if (v === null || v === undefined || v === '') return null;
    if (typeof v === 'number') return isFinite(v) ? v : null;
    const s = String(v).replace(/[$\s]/g, '');
    // "1.234.567,89" (AR) o "1234567.89"
    const n = /,\d{1,2}$/.test(s) ? parseFloat(s.replace(/\./g, '').replace(',', '.')) : parseFloat(s.replace(/,/g, ''));
    return isFinite(n) ? n : null;
  };
  const r0 = v => Math.round(v || 0);
  const $ = v => (v < 0 ? '−$' : '$') + Math.abs(r0(v)).toLocaleString('es-AR');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fD = v => { if (!v) return '—'; const p = String(v).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : v; };
  const pct = v => String(v).replace('.', ',') + ' %';
  const dias = f => { if (!f) return null; const d = new Date(String(f).slice(0, 10) + 'T00:00:00'); if (isNaN(d)) return null; const h = new Date(); h.setHours(0, 0, 0, 0); return Math.floor((h - d) / 86400000); };

  // v3.9.96: si el usuario tiene permisos cargados (Usuarios → 🔐 Permisos), mandan esos; si no, las reglas de siempre
  const _pn = k => typeof permNivel === 'function' ? permNivel('contab.' + k) : null;
  const _pConf = () => typeof permConfigurado === 'function' && permConfigurado();
  // v3.9.113: sin permisos cargados, cada sección sigue la regla vieja (permLegacy en index): Copias Registrales la ven
  //           admin, malvarez, tolcese y el rol Administración (que de Contabilidad solo ve esa sección)
  const _pLeg = k => typeof permLegacy === 'function' ? permLegacy(ME, 'contab.' + k) : 'editar';
  C2.puedeSeccion = k => k === 'inicio' ? true : k === 'empleados' ? !!(C2.puedeEmpleados && C2.puedeEmpleados()) : _pConf() ? (_pn(k) || 'no') !== 'no' : _pLeg(k) !== 'no';
  C2.puede = () => _pConf() ? !!(typeof permVeModulo === 'function' && permVeModulo('contab')) :
    (typeof _bloqContab !== 'function' || !_bloqContab()) && (typeof canEdit !== 'function' || canEdit()) &&
    (ME?.rol === 'admin' || ['claudionieva', 'golcese', 'tolcese', 'Invitado', 'malvarez'].includes(ME?.usr) || _pLeg('copias') !== 'no' || _pLeg('empbanco') !== 'no' || _pLeg('infbanco') !== 'no' || _pLeg('cancel') !== 'no' || _pLeg('restopais') !== 'no' || _pLeg('sociedades') !== 'no' || _pLeg('socios') !== 'no');   // v3.9.63: + malvarez · v3.9.113: + copias · v3.9.120: + sociedades

  // v3.9.44: impuesto al crédito FIJO en 1,2 % (no se toma de Parámetros / coeficientes)
  const IMP_CREDITO_PCT = 1.2;

  // ── carga de datos (solo lectura) ──
  C2.cargar = async function (forzar) {
    if (!C2._recOk) { C2._recOk = true; C2._recLeer(); }   // v3.9.150: mes y pestañas de la última vez
    if (C2.cargando) return;
    if (C2.cargado && !forzar) return;
    C2.cargando = true;
    C2.render();
    const pCaja = cargarCaja();
    const pAj = cargarAjustes();
    const pCi = cargarCierres();
    const pSue = cargarSueldos();   // v3.9.99
    const pCop = pCaja.then(cargarCopias);   // v3.9.113 (necesita los movimientos de Caja)
    const pSoc = pCaja.then(cargarSociedades);   // v3.9.120
    const pAcu = pCaja.then(cargarAcuerdos);   // v3.9.138
    const pSg = pCaja.then(cargarSocios);   // v3.9.138
    const pFe = cargarFE();   // v3.9.157
    const pPg = cargarPagos();   // v3.9.167
    const pVac = cargarVacaciones();   // v3.9.168
    const pFac = cargarFacturas();   // v3.9.201
    const pRf = cargarRetrib();   // v3.9.211
    try {
      const [rc, rk, rb] = await Promise.all([
        _sbAll(() => SB.from('contabilidad').select('*').order('solicitud_id')),
        SB.from('coeficientes').select('*').eq('id', 1).single(),
        SB.from('coeficientes_banco').select('*').order('banco')
      ]);
      if (rc.error) throw rc.error;
      C2.cont = {};
      (rc.data || []).forEach(c => { C2.cont[c.solicitud_id] = c; });
      const k = rk && rk.data;
      if (k) C2.coef = { impCredito: num(k.imp_credito) ?? 1.2, comLukaya: num(k.com_lukaya) ?? 3.2, comGestor: num(k.com_gestor) ?? 0.5, retribBanco: num(k.retrib_banco) ?? 4.0 };
      C2.coefBanco = (rb && rb.data) || [];
      C2.cargado = true;
    } catch (e) {
      console.error('Contabilidad 2:', e);
      toast('Contabilidad: error al cargar datos (' + (e.message || e) + ')', 'er');
    }
    await pCaja;
    await pAj;
    await pCi;
    await pSue;
    await pCop;
    await pSoc;
    await pAcu;
    await pSg;
    await pFe;
    await pFac;
    await pRf;
    await pPg;
    await pVac;
    C2.cargando = false;
    try { await C2.syncPagado(); } catch (e) { console.warn('syncPagado', e); }   // v3.9.168
    C2._cargadoAt = new Date().toISOString();
    C2.render();
    setTimeout(() => C2.fotoGuardar(), 1500);   // v3.9.252: foto para el mail contable
  };

  // ── modelo de una operación ──
  function bancoOperacion(r) {
    const bs = (typeof getBancos === 'function' ? getBancos(r) : []) || [];
    const av = bs.find(b => String(b.estado || '').toUpperCase() === 'AVANZA');
    return String((av && av.banco) || r.banco || '').toUpperCase().trim();
  }
  function pctBruta(banco) {
    const e = C2.coefBanco.find(c => String(c.banco || '').toUpperCase().trim() === banco);
    return e ? (num(e.com_lukaya) ?? C2.coef.comLukaya) : C2.coef.comLukaya;
  }
  function fechasCredito(r) {
    try { return r.creditoEstadoFechas ? JSON.parse(r.creditoEstadoFechas) || {} : {}; } catch (e) { return {}; }
  }
  function fechaLiquidado(r) {
    const m = fechasCredito(r);
    if (m.Liquidado) return m.Liquidado;
    if (r.creditoEstado === 'Liquidado' && r.creditoEstadoFecha) return r.creditoEstadoFecha;
    return '';
  }
  // v3.9.34: si está Pagado sin fecha de Liquidado, se usa la de Pagado como estimada (se paga después de liquidar)
  function fechaPagadoCredito(r) {
    const m = fechasCredito(r);
    if (m.Pagado) return m.Pagado;
    if (r.creditoEstado === 'Pagado' && r.creditoEstadoFecha) return r.creditoEstadoFecha;
    return '';
  }

  // v3.9.42: los montos se CALCULAN con los % de Parámetros (banco en AVANZA). Lo guardado en la Contabilidad
  // vieja ya no se usa como monto (solo se compara en Controles). Los ajustes manuales van en c2_ajustes.
  // Gastos de gestoría, com. comercial/operativa y pagos extras son datos cargados en la vieja (base editable).
  // v3.9.211: RETRIBUCIÓN — solo la pagan los bancos de Configuración (c2_soc_config 'retrib_bancos'; hoy COLUMBIA).
  // Se factura UNA vez por mes y por banco (lo liquidado el mes anterior): 4 % + IVA (c2_retrib_facturas).
  // El cobro entra a Caja con c2_movimientos.retrib_factura_id. Cuando la factura queda cobrada, todas sus operaciones
  // quedan con la retribución cobrada (fecha = último cobro): la ganancia es el 4 % en ese mes; el IVA va a la sección IVA.
  C2.rf = { ok: false, err: null, items: [], bancos: ['COLUMBIA'] };
  // v3.9.213: FINSO — bancos (c2_soc_config 'finso_bancos', hoy ICBC y GALICIA) cuyos créditos liquidados desde 'finso_desde'
  // no pasan por la cuenta: Finso paga a la agencia y a nosotros nos transfiere la comisión (bruta − comisión comercial, que descuenta).
  // No hay impuesto al crédito. El gestor lo seguimos pagando desde Caja.
  C2.finso = { bancos: ['ICBC', 'GALICIA'], desde: '2026-12-01' };
  const esFinso = (banco, fLiq) => C2.finso.bancos.includes(banco) && !!fLiq && String(fLiq).slice(0, 10) >= C2.finso.desde;
  const rfBancos = () => C2.rf.bancos && C2.rf.bancos.length ? C2.rf.bancos : ['COLUMBIA'];
  const rfOps = f => { let o = f && f.ops; try { if (typeof o === 'string') o = JSON.parse(o); } catch (e) { o = []; } return Array.isArray(o) ? o : []; };
  function rfCalc(f) {
    const movs = (C2.caja && C2.caja.ok ? C2.caja.movs.filter(m => !m.anulado && m.tipo === 'ingreso' && m.retrib_factura_id && String(m.retrib_factura_id) === String(f.id)) : []).concat(retPs('retrib_factura_id', f.id));
    const total = num(f.total) || 0, cobrado = r2(movs.reduce((a, m) => a + (num(m.monto) || 0), 0)), saldo = r2(total - cobrado);
    const cobrada = !f.anulada && movs.length > 0 && saldo < 0.5;
    return { f, ops: rfOps(f), neto: num(f.neto) || 0, iva: num(f.iva) || 0, total, movs, cobrado, saldo, cobrada, fechaCobro: cobrada ? movs.map(m => String(m.fecha).slice(0, 10)).sort().pop() : '' };
  }
  // operación → su factura viva (el índice se rehace solo si cambian las facturas, Caja o las retenciones)
  function rfDeOp(id) {
    const I = C2._rfIdx, m = C2.caja && C2.caja.movs, rt = C2.ret && C2.ret.items;
    if (!I || I.f !== C2.rf.items || I.m !== m || I.r !== rt) {
      const map = {}; C2.rf.items.filter(f => !f.anulada).forEach(f => { const x = rfCalc(f); x.ops.forEach(o => { map[String(o.id)] = x; }); });
      C2._rfIdx = { f: C2.rf.items, m, r: rt, map };
    }
    return C2._rfIdx.map[String(id)] || null;
  }
  async function cargarRetrib() {
    const k = C2.rf;
    try {
      const [a, b] = await Promise.all([SB.from('c2_retrib_facturas').select('*').order('fecha', { ascending: false }).order('id', { ascending: false }), SB.from('c2_soc_config').select('clave,valor').in('clave', ['retrib_bancos', 'finso_bancos', 'finso_desde'])]);
      const cf = {}; if (!b.error) (b.data || []).forEach(z => { cf[z.clave] = z.valor; });
      const lista = v => String(v || '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean);
      if (cf.retrib_bancos) k.bancos = lista(cf.retrib_bancos);
      if (cf.finso_bancos !== undefined) C2.finso.bancos = lista(cf.finso_bancos);   // v3.9.213
      if (cf.finso_desde) C2.finso.desde = String(cf.finso_desde).slice(0, 10);
      if (a.error) throw a.error;
      k.items = a.data || []; k.ok = true; k.err = null;
    } catch (e) { const m = String(e.message || e); k.ok = false; k.items = []; k.err = /does not exist|relation|schema cache|Could not find/i.test(m) ? 'faltaSQL' : m; console.warn('C2 retribución:', m); }
  }
  C2.cargarRetrib = cargarRetrib;

  C2.aj = {};       // solicitud_id -> { campo: fila de c2_ajustes }
  C2.ajOk = false;
  C2.calc = function (r) {
    const c = C2.cont[r.id] || null;
    const A = C2.aj[r.id] || {};
    const I = num(r.importe) || 0;
    const banco = bancoOperacion(r);
    const p = { bruta: pctBruta(banco), imp: IMP_CREDITO_PCT, retrib: C2.coef.retribBanco, gest: C2.coef.comGestor };
    const g = (campo) => c ? num(c[campo]) : null;
    const item = (calculado, campo) => {
      const a = A[campo]; const v = a ? num(a.valor) : null;
      return { calc: calculado, valor: v !== null ? v : calculado, ajuste: v !== null, campo, info: a || null };
    };
    const aplicaGest = !(A.gest_aplica && num(A.gest_aplica.valor) === 0);
    const raA = A.retrib_aplica ? num(A.retrib_aplica.valor) : null;   // ajuste a mano (0 = no aplica · 1 = aplica)
    const aplicaRetrib = raA === 0 ? false : raA === 1 ? true : rfBancos().includes(banco);   // v3.9.211: solo los bancos que pagan retribución
    let fLiq = fechaLiquidado(r) || (c && c.fecha_liq) || '';   // v3.9.213: se calcula antes (Finso depende de la fecha)
    let fLiqEstimada = false;
    if (!fLiq && r.creditoEstado === 'Pagado') { fLiq = fechaPagadoCredito(r); fLiqEstimada = !!fLiq; }
    const fiA = A.finso_aplica ? num(A.finso_aplica.valor) : null;   // v3.9.215: SÍ/NO a mano por operación (0 = pasó por la cuenta · 1 = por Finso)
    const finso = fiA === 0 ? false : fiA === 1 ? true : esFinso(banco, fLiq);
    const aplicaImp = !finso && !(A.imp_aplica && num(A.imp_aplica.valor) === 0);   // v3.9.67 · v3.9.213: por Finso no hay impuesto al crédito
    const it = {
      bruta: item(r0(I * p.bruta / 100), 'bruta'),
      imp: aplicaImp ? item(r0(I * p.imp / 100), 'imp') : { calc: 0, valor: 0, ajuste: false, campo: 'imp', noAplica: true },
      retrib: aplicaRetrib ? item(r0(I * p.retrib / 100), 'retrib') : { calc: 0, valor: 0, ajuste: false, campo: 'retrib', noAplica: true },
      gest: aplicaGest ? item(r0(I * p.gest / 100), 'gest') : { calc: 0, valor: 0, ajuste: false, campo: 'gest', noAplica: true },
      gestoria: item(g('gastos_gestoria') || 0, 'gestoria'),
      comCom: item((g('com_comercial') || 0) + (g('com_operativo') || 0), 'comcom'),
      extras: item(g('pagos_extras') || 0, 'extras')
    };
    it.comLuk = { calc: it.bruta.calc - it.imp.calc, valor: it.bruta.valor - it.imp.valor, ajuste: false, derivado: true };
    const gestoria = it.gestoria.valor, comCom = it.comCom.valor, extras = it.extras.valor;
    const bruta = it.bruta.valor;
    const aLiquidar = I - bruta - gestoria;
    const ganancia = it.comLuk.valor + it.retrib.valor - it.gest.valor - comCom - extras;
    const RF = rfDeOp(r.id);   // v3.9.211: factura de retribución del mes
    const fechaRetrib = (c && c.fecha_pago_banco) || (RF && RF.cobrada ? RF.fechaCobro : '') || null;
    const retribCobrada = !!fechaRetrib;
    const gananciaCobrada = ganancia - (retribCobrada ? 0 : it.retrib.valor);
    return {
      r, c, I, banco, p, it, gestoria, comCom, extras, bruta, aLiquidar, ganancia, gananciaCobrada, aplicaGest, aplicaRetrib, aplicaImp,
      fechaLiq: fLiq, fLiqEstimada,
      finso, cobroFinso: finso ? Math.round((bruta - comCom) * 100) / 100 : null,   // v3.9.213: lo que transfiere Finso
      agenciaPagada: !!(c && c.pagado), fechaAgencia: c && c.fecha_pagado,
      gestorPagado: !!(c && c.pago_gest), fechaGestor: c && c.fecha_pago_gest,
      retribCobrada, fechaRetrib, retribFac: RF,
      // v3.9.51: la comisión comercial/operativa no tiene tilde en la vieja: está pagada si hay movimiento en Caja
      comercialPagado: finso || !!(C2.caja && C2.caja.ok && movsOp(r.id, 'comercial').length),   // v3.9.213: por Finso la descuentan de la comisión
      // v3.9.52: pagos extras, igual que la comisión comercial (pagado = hay movimiento en Caja)
      extrasPagado: !!(C2.caja && C2.caja.ok && movsOp(r.id, 'extras').length),
      vieja: c ? { imp: g('imp_credito'), comLuk: g('com_lukaya'), retrib: g('retrib_banco'), gest: g('com_gestora'), aLiq: g('a_liquidar'), gan: g('ganancia') } : null
    };
  };

  // gestor sin nada para pagar (sin comisión y sin gastos de gestoría) cuenta como resuelto
  const gestorOk = x => x.gestorPagado || x.it.gest.valor + x.gestoria <= 0;
  // retribución que no corresponde (NO) cuenta como resuelta
  const retribOk = x => x.retribCobrada || x.it.retrib.valor <= 0;
  // comisión comercial/operativa: resuelta si no hay monto, si ya se pagó en Caja, o si Caja no está disponible
  // operaciones liquidadas antes del arranque de Caja: la comisión se da por pagada (no se sigue)
  const comercialAntes = x => !!(x.fechaLiq && String(x.fechaLiq).slice(0, 10) < arranque());
  const comercialOk = x => x.comCom <= 0 || x.comercialPagado || !(C2.caja && C2.caja.ok) || comercialAntes(x);
  const extrasOk = x => x.extras <= 0 || x.extrasPagado || !(C2.caja && C2.caja.ok) || comercialAntes(x);
  function estadoOp(x) {
    if (x.agenciaPagada && gestorOk(x) && retribOk(x) && comercialOk(x) && extrasOk(x)) return ['Cerrada', 'gr'];
    if (!x.agenciaPagada) return [x.finso ? 'Falta marcar agencia (Finso)' : 'Falta pagar agencia', 'am'];
    if (!retribOk(x)) return ['Esperando retribución', 'am'];
    if (!gestorOk(x)) return ['Falta pagar gestor', 'am'];
    if (!comercialOk(x)) return ['Falta pagar comisión comercial', 'am'];
    return ['Falta pagar extras', 'am'];
  }

  // ── selección de operaciones ──
  C2.operaciones = function () {
    const f = C2.filtro;
    let data = (RECORDS || []).filter(r => {
      if (f.alcance === 'avanza') return String(r.estado || '').toUpperCase() === 'AVANZA' && !['Cancelado', 'Reversado'].includes(r.creditoEstado);
      return r.creditoEstado === 'Liquidado' || r.creditoEstado === 'Pagado';
    }).map(C2.calc);
    if (f.desde) data = data.filter(x => x.fechaLiq && x.fechaLiq.slice(0, 10) >= f.desde);
    if (f.hasta) data = data.filter(x => x.fechaLiq && x.fechaLiq.slice(0, 10) <= f.hasta);
    if (f.q) {
      const q = f.q.toLowerCase();
      data = data.filter(x => [x.r.nombrecliente, x.banco, x.r.dni, x.r.concesionaria, x.r.gestorAsignado, x.r.dominio].some(v => String(v || '').toLowerCase().includes(q)));
    }
    data.sort((a, b) => String(b.fechaLiq || b.r.fecha || '').localeCompare(String(a.fechaLiq || a.r.fecha || '')));
    return data;
  };

  // ── estilos ──
  function css() {
    if (document.getElementById('c2-css')) return;
    const s = document.createElement('style');
    s.id = 'c2-css';
    s.textContent = `
:root{--c2-pos:#15803d;--c2-pos-bg:#dcfce7;--c2-neg:#b91c1c;--c2-neg-bg:#fee2e2;--c2-neg-line:#fca5a5;--c2-pend:#92400e;--c2-pend-bg:#fef3c7;--c2-info:#1e40af;--c2-info-bg:#dbeafe;--c2-acc:#c2410c;--c2-acc-bg:#fff1e8;--c2-acc-line:#fdba8c;--c2-acc-soft:#fff7f1;--c2-gris:#78716c;--c2-gris2:#a8a29e;--c2-fs-xs:11px;--c2-fs-sm:12px;--c2-fs:13px;--c2-fs-lg:15px;--c2-fs-xl:18px}
/* v3.9.116: paleta y tamaños de letra únicos de Contabilidad. verde = entra plata · rojo = sale plata · ámbar = pendiente · gris = cerrado/neutro · naranja = marca */
#v-contabilidad2 .c2{display:grid;grid-template-columns:220px 1fr;gap:22px;align-items:start}
#v-contabilidad2 .c2>div,#v-contabilidad2 .c2-grid2>div,#v-contabilidad2 .c2-kpis>div{min-width:0}
#v-contabilidad2 .c2-nav{background:#fff;border:1.5px solid var(--line);border-radius:14px;padding:14px 10px;position:sticky;top:10px}
#v-contabilidad2 .c2-brand{display:flex;gap:10px;align-items:center;padding:4px 8px 14px}
#v-contabilidad2 .c2-logo{width:34px;height:34px;border-radius:9px;background:#111;color:#fff;font-weight:900;display:flex;align-items:center;justify-content:center;font-size:var(--c2-fs-lg)}
#v-contabilidad2 .c2-nav button{display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;text-align:left;border:none;background:none;padding:9px 12px;border-radius:9px;font-size:var(--c2-fs);color:var(--ink);cursor:pointer;margin-bottom:2px}
#v-contabilidad2 .c2-nav button:hover{background:var(--surface,#f4f4f2)}
#v-contabilidad2 .c2-nav button.on{background:var(--c2-acc-bg);color:var(--c2-acc);font-weight:700}
#v-contabilidad2 .c2-nav button[disabled]{color:var(--c2-gris2);cursor:default;background:none}
#v-contabilidad2 .c2-nav button small{font-size:var(--c2-fs-xs);margin-left:4px}
#v-contabilidad2 .c2-ng{margin-bottom:8px}
#v-contabilidad2 .c2-nav button.c2-ngb{font-size:var(--c2-fs-xs);font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);padding:7px 12px;margin:0}
#v-contabilidad2 .c2-nav button.c2-ngb:hover{color:var(--ink)}
#v-contabilidad2 .c2-ng.cerrado{margin-bottom:2px}
#v-contabilidad2 .c2-ngt{font-size:var(--c2-fs-xs);font-weight:800;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);padding:8px 12px 4px}
#v-contabilidad2 .c2-cnt{font-style:normal;font-size:var(--c2-fs-xs);font-weight:800;min-width:20px;height:20px;padding:0 6px;border-radius:10px;display:inline-flex;align-items:center;justify-content:center;flex:none}
#v-contabilidad2 .c2-cnt.am{background:var(--c2-pend-bg);color:var(--c2-pend)}
#v-contabilidad2 .c2-cnt.rj{background:var(--c2-neg-bg);color:var(--c2-neg)}
#v-contabilidad2 .c2-cnt.gy{background:#f1f5f9;color:#475569}
#v-contabilidad2 .c2-kick{font-size:var(--c2-fs-sm);color:var(--muted);font-weight:700;letter-spacing:.03em;text-transform:uppercase}
#v-contabilidad2 .c2-h1{font-size:24px;font-weight:900;color:var(--ink);margin:2px 0 4px}
#v-contabilidad2 .c2-sub{font-size:var(--c2-fs);color:var(--muted)}
#v-contabilidad2 .c2-card{background:#fff;border:1px solid var(--line);border-radius:14px;padding:18px 20px;margin-bottom:16px;box-shadow:0 1px 2px rgba(15,23,42,.04)}
#v-contabilidad2 .c2-card h3{font-size:var(--c2-fs-lg);font-weight:800;margin:0 0 2px}
#v-contabilidad2 .c2-kpis{display:grid;grid-template-columns:repeat(5,1fr);gap:12px;margin:16px 0}
#v-contabilidad2 .c2-kpi{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;box-shadow:0 1px 2px rgba(15,23,42,.04)}
#v-contabilidad2 .c2-kpi .l{font-size:var(--c2-fs-xs);color:var(--muted);font-weight:700;text-transform:uppercase;letter-spacing:.04em}
#v-contabilidad2 .c2-kpi .v{font-size:var(--c2-fs-xl);font-weight:900;margin-top:2px}
#v-contabilidad2 table.c2-t{width:100%;border-collapse:collapse;font-size:var(--c2-fs);min-width:0}
#v-contabilidad2 table.c2-t.ancha{min-width:900px}
#v-contabilidad2 table.c2-t th:first-child,#v-contabilidad2 table.c2-t td:first-child{position:static;transform:none;will-change:auto;background:transparent}
#v-contabilidad2 table.c2-t thead tr{background:transparent}
#v-contabilidad2 table.c2-t tbody tr:hover td{background:transparent}
#v-contabilidad2 table.c2-t th{text-align:left;font-size:var(--c2-fs-xs);letter-spacing:.04em;text-transform:uppercase;color:var(--muted);padding:9px 10px;border-bottom:1.5px solid var(--line);white-space:nowrap}
#v-contabilidad2 table.c2-t td{padding:10px 10px;border-bottom:1px solid #f1f5f9;vertical-align:middle}
#v-contabilidad2 table.c2-t td.n,#v-contabilidad2 table.c2-t th.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
#v-contabilidad2 .c2-kpi .v,#v-contabilidad2 .c2-cta .v{font-variant-numeric:tabular-nums}
#v-contabilidad2 table.c2-t tbody tr:last-child td{border-bottom:none}
#v-contabilidad2 table.sin-desg>thead>tr>.dz,#v-contabilidad2 table.sin-desg>tbody>tr>.dz{display:none}
#v-contabilidad2 .c2-desg{border:none;background:none;color:var(--c2-acc);font-weight:700;font-size:var(--c2-fs-sm);cursor:pointer;padding:0}
#v-contabilidad2 .c2-desg:hover{text-decoration:underline}
#v-contabilidad2 table.c2-t tr.click{cursor:pointer}
#v-contabilidad2 table.c2-t tr.click:hover td{background:#fafaf9 !important}
#v-contabilidad2 table.c2-t tr.tot td,#v-contabilidad2 table.c2-t tr.tot td:first-child{background:#fafaf9;font-weight:800;border-top:1.5px solid var(--line);border-bottom:none}
@media (max-width:700px){#v-contabilidad2 table.c2-t.ancha{min-width:0 !important}#v-contabilidad2 table.c2-t.ancha>thead{display:none}#v-contabilidad2 table.c2-t.ancha>tbody>tr{display:block;border:1px solid var(--line);border-radius:12px;margin:0 0 10px;padding:6px 2px;background:#fff}#v-contabilidad2 table.c2-t.ancha>tbody>tr>td{display:block;border:none !important;padding:4px 10px !important;text-align:right;overflow:hidden}#v-contabilidad2 table.c2-t.ancha>tbody>tr>td[data-l]::before{content:attr(data-l);float:left;margin-right:12px;font-size:var(--c2-fs-xs);color:var(--muted);font-weight:700;text-transform:uppercase;text-align:left;white-space:nowrap;line-height:1.9}#v-contabilidad2 table.c2-t.ancha>tbody>tr>td:empty{display:none}#v-contabilidad2 table.sin-desg>tbody>tr>td.dz{display:none !important}#v-contabilidad2 table.c2-t.ancha>tbody>tr.tot{background:#fafaf9}}#v-contabilidad2 .c2-franja{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:0;background:#fff;border:1px solid var(--line);border-radius:14px;margin-top:16px;overflow:hidden;box-shadow:0 1px 2px rgba(15,23,42,.04)}#v-contabilidad2 .c2-franja>div{padding:12px 16px;border-right:1px solid #f1f5f9}#v-contabilidad2 .c2-franja>div:last-child{border-right:none}#v-contabilidad2 .c2-franja .l{font-size:var(--c2-fs-xs);color:var(--muted);font-weight:700;text-transform:uppercase;letter-spacing:.04em}#v-contabilidad2 .c2-franja .v{font-size:var(--c2-fs-xl);font-weight:900;margin-top:2px;font-variant-numeric:tabular-nums}#v-contabilidad2 details.c2-mas{background:#fff;border:1px solid var(--line);border-radius:14px;margin-bottom:12px;box-shadow:0 1px 2px rgba(15,23,42,.04)}#v-contabilidad2 details.c2-mas>summary{cursor:pointer;list-style:none;padding:14px 20px;font-weight:800;font-size:var(--c2-fs-lg);display:flex;justify-content:space-between;align-items:center}#v-contabilidad2 details.c2-mas>summary::-webkit-details-marker{display:none}#v-contabilidad2 details.c2-mas>summary::after{content:'▾';color:var(--muted);font-size:13px}#v-contabilidad2 details.c2-mas[open]>summary::after{content:'▴'}#v-contabilidad2 details.c2-mas>.c2-card{border:none;box-shadow:none;margin:0;padding-top:0}#v-contabilidad2 details.c2-mas>.c2-card>h3{display:none}#v-contabilidad2 .c2-l2{font-size:var(--c2-fs-xs);color:#78716c;font-weight:600;margin-top:2px;letter-spacing:.02em}#v-contabilidad2 .c2-f{font-family:inherit;font-size:var(--c2-fs-sm);color:#78716c}
#v-contabilidad2 .neg{color:var(--c2-neg)}
#v-contabilidad2 .pos{color:var(--c2-pos)}
#v-contabilidad2 .c2-b{display:inline-block;padding:3px 9px;border-radius:7px;font-size:var(--c2-fs-sm);font-weight:700;white-space:nowrap}
#v-contabilidad2 .c2-b.am{background:var(--c2-pend-bg);color:var(--c2-pend)}
#v-contabilidad2 .c2-b.gr{background:var(--c2-pos-bg);color:var(--c2-pos)}
#v-contabilidad2 .c2-b.re{background:var(--c2-neg-bg);color:var(--c2-neg)}
#v-contabilidad2 .c2-b.bl{background:var(--c2-info-bg);color:var(--c2-info)}
#v-contabilidad2 .c2-b.gy{background:#f1f5f9;color:#475569}
#v-contabilidad2 .c2-aj{display:inline-block;margin-left:6px;padding:1px 6px;border-radius:5px;background:var(--c2-pend-bg);color:var(--c2-pend);font-size:var(--c2-fs-xs);font-weight:800;vertical-align:middle}
#v-contabilidad2 .c2-fe-h{display:flex;justify-content:space-between;align-items:center;gap:10px;width:100%;background:none;border:none;padding:0;cursor:pointer;font-size:var(--c2-fs-lg);font-weight:800;color:var(--ink);text-align:left;flex-wrap:wrap}
#v-contabilidad2 .c2-fe-esc{border:1.5px solid var(--line);border-radius:12px;padding:14px;margin-bottom:14px}
#v-contabilidad2 .c2-in{border:1.5px solid var(--line);border-radius:8px;padding:5px 8px;font-size:var(--c2-fs-sm);background:#fff}
#v-contabilidad2 .c2-fil{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:14px 0}
#v-contabilidad2 .c2-fil input,#v-contabilidad2 .c2-fil select{border:1.5px solid var(--line);border-radius:8px;padding:7px 10px;font-size:var(--c2-fs);background:#fff}
#v-contabilidad2 .c2-btn{border:1.5px solid var(--line);background:#fff;border-radius:9px;padding:8px 14px;font-size:var(--c2-fs);font-weight:600;cursor:pointer}
#v-contabilidad2 .c2-btn.pri{background:var(--c2-acc);border-color:var(--c2-acc);color:#fff}#v-contabilidad2 .c2-btn:hover{filter:brightness(.97)}#v-contabilidad2 table .c2-btn.pri{background:#fff;color:var(--c2-acc);border-color:var(--c2-acc)}#v-contabilidad2 table .c2-btn.pri:hover{background:var(--c2-acc-soft)}
#v-contabilidad2 .c2-btn[disabled]{opacity:.45;cursor:not-allowed}
#v-contabilidad2 .c2-grid2{display:grid;grid-template-columns:1fr 360px;gap:16px;align-items:start}
#v-contabilidad2 .c2cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px}
#v-contabilidad2 .c2cal-h{font-size:var(--c2-fs-xs);font-weight:800;color:var(--muted);text-align:center;text-transform:uppercase;padding:4px 0}
#v-contabilidad2 .c2cal-d{min-height:92px;border:1.5px solid var(--line);border-radius:9px;padding:4px 5px;background:#fff;overflow:hidden}
#v-contabilidad2 .c2cal-d.vacio{background:transparent;border-color:transparent}
#v-contabilidad2 .c2cal-d.hoy{border-color:var(--c2-acc-line);box-shadow:0 0 0 2px var(--c2-acc-bg)}
#v-contabilidad2 .c2cal-n{display:flex;justify-content:space-between;font-size:var(--c2-fs-sm);font-weight:800;color:var(--muted);margin-bottom:3px}
#v-contabilidad2 .c2cal-n a{text-decoration:none;color:var(--c2-acc);font-weight:900;opacity:.55}
#v-contabilidad2 .c2cal-d:hover .c2cal-n a{opacity:1}
#v-contabilidad2 .c2cal-i{font-size:11px;line-height:1.25;border-radius:6px;padding:3px 5px;margin-bottom:3px;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#v-contabilidad2 .c2cal-i b{display:block;font-weight:800}
#v-contabilidad2 .c2cal-i.pend{background:var(--c2-pend-bg);color:var(--c2-pend)}
#v-contabilidad2 .c2cal-i.ok{background:var(--c2-pos-bg);color:var(--c2-pos)}
#v-contabilidad2 .c2cal-i.mal{background:var(--c2-neg-bg);color:var(--c2-neg)}
#c2-modal .c2-hdia{position:relative;cursor:pointer}
#c2-modal .c2-hdia input{position:absolute;opacity:0;pointer-events:none}
#c2-modal .c2-hdia span{display:inline-flex;width:36px;height:36px;align-items:center;justify-content:center;border-radius:50%;border:1.5px solid var(--line);font-weight:800;color:var(--muted);background:#fff}
#c2-modal .c2-hdia input:checked+span{background:var(--c2-acc);border-color:var(--c2-acc);color:#fff}
#v-contabilidad2 .c2cal-i.prog{background:#fff;color:var(--ink2);border:1.5px dashed var(--line)}
#v-contabilidad2 .c2cal-v{font-size:10px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:1px}
@media (max-width:700px){#v-contabilidad2 .c2cal-d{min-height:60px}#v-contabilidad2 .c2cal-i{font-size:10px}}
#v-contabilidad2 .c2-tl{list-style:none;margin:12px 0 0;padding:0}
#v-contabilidad2 .c2-tl li{display:flex;gap:12px;margin-bottom:16px}
#v-contabilidad2 .c2-dot{width:13px;height:13px;border-radius:50%;margin-top:4px;flex:none}
#v-contabilidad2 .c2-note{background:#f5f5f4;border-radius:10px;padding:10px 12px;font-size:var(--c2-fs-sm);color:#44403c}
#v-contabilidad2 .c2-empty{text-align:center;color:var(--muted);padding:40px 10px}
#v-contabilidad2 .c2-tabs{display:flex;gap:6px;margin:14px 0}
#v-contabilidad2 .c2-tabs button{border:1.5px solid var(--line);background:#fff;border-radius:9px;padding:7px 14px;font-size:var(--c2-fs);font-weight:600;cursor:pointer}
#v-contabilidad2 .c2-tabs button.on{background:var(--c2-acc-bg);border-color:var(--c2-acc-line);color:var(--c2-acc)}
#v-contabilidad2 .c2-cal{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin-top:12px}
#v-contabilidad2 .c2-calh{font-size:var(--c2-fs-xs);font-weight:800;color:var(--muted);text-align:center;padding:4px 0;text-transform:uppercase}
#v-contabilidad2 .c2-cald{min-height:92px;border:1px solid var(--line);border-radius:10px;padding:5px;background:#fff;display:flex;flex-direction:column;gap:3px;min-width:0}
#v-contabilidad2 .c2-cald.click{cursor:pointer}
#v-contabilidad2 .c2-cald.click:hover{border-color:var(--c2-acc-line);background:var(--c2-acc-bg)}
#v-contabilidad2 .c2-cald.fuera{background:var(--surface);opacity:.55}
#v-contabilidad2 .c2-cald.hoy{border:2px solid var(--c2-acc)}
#v-contabilidad2 .c2-cald .n{font-size:var(--c2-fs-sm);font-weight:800;color:var(--ink2)}
#v-contabilidad2 .c2-cald.hoy .n{color:var(--c2-acc)}
#v-contabilidad2 .c2-calc{font-size:var(--c2-fs-xs);font-weight:700;border-radius:6px;padding:2px 6px;border:1px solid transparent;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
#v-contabilidad2 .c2-lg{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:24px;align-items:start}
@media(max-width:900px){#v-contabilidad2 .c2-lg{grid-template-columns:minmax(0,1fr)}}
#v-contabilidad2 .c2-lf{margin-bottom:10px}#v-contabilidad2 .c2-lf .t{font-size:var(--c2-fs-sm);font-weight:700}#v-contabilidad2 .c2-lf .t span{color:var(--muted);font-weight:600}
#v-contabilidad2 .c2-lf .b{height:9px;background:#f1f5f9;border-radius:6px;margin:4px 0 2px;overflow:hidden}#v-contabilidad2 .c2-lf .b i{display:block;height:100%;border-radius:6px}
#v-contabilidad2 .c2-lf .v{font-size:var(--c2-fs-sm);font-weight:800}
#v-contabilidad2 .c2-lf.click{cursor:pointer;border-radius:8px;padding:4px 6px;margin:0 -6px 6px}#v-contabilidad2 .c2-lf.click:hover{background:#f8fafc}
#v-contabilidad2 .c2-seg{display:inline-flex;border:1.5px solid var(--line);border-radius:9px;overflow:hidden}
#v-contabilidad2 .c2-seg button{border:none;background:#fff;padding:6px 11px;font:inherit;font-size:var(--c2-fs-sm);font-weight:600;cursor:pointer;color:var(--muted)}
#v-contabilidad2 .c2-seg button+button{border-left:1.5px solid var(--line)}#v-contabilidad2 .c2-seg button.on{background:var(--c2-acc-bg);color:var(--c2-acc)}
#v-contabilidad2 .c2-lgk{display:inline-flex;gap:5px;align-items:center;font-size:var(--c2-fs-sm);font-weight:600;cursor:pointer}#v-contabilidad2 .c2-lgk i{width:10px;height:10px;border-radius:3px;display:inline-block}
#v-contabilidad2 .c2-lgb{cursor:pointer}#v-contabilidad2 .c2-lgb:hover rect:first-child{fill:#f8fafc}
#v-contabilidad2 .c2-gbar{padding:6px 4px;border-radius:8px;cursor:pointer}
#v-contabilidad2 .c2-gbar:hover{background:#f5f9ff}
#v-contabilidad2 .c2-gbar-l{display:flex;justify-content:space-between;gap:8px;font-size:var(--c2-fs-sm);margin-bottom:3px}
#v-contabilidad2 .c2-gbar-t{height:9px;background:#f1f5f9;border-radius:5px;overflow:hidden}
#v-contabilidad2 .c2-gbar-t i{display:block;height:100%;background:var(--c2-neg);border-radius:5px}
#v-contabilidad2 .c2-gbar-t.ant{height:5px;margin-top:2px}
#v-contabilidad2 .c2-gbar-t.ant i{background:var(--c2-neg-line)}
#v-contabilidad2 tr.click.on td{background:var(--c2-info-bg)}
#v-contabilidad2 .c2-lgi{min-height:20px;margin-top:8px;padding:8px 10px;background:#f8fafc;border-radius:8px;font-size:var(--c2-fs-sm)}
#v-contabilidad2 .c2-ctas{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:12px;margin:0 0 14px}
#v-contabilidad2 .c2-cta{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px;cursor:pointer;box-shadow:0 1px 2px rgba(15,23,42,.04)}
#v-contabilidad2 .c2-cta:hover{border-color:var(--c2-acc-line)}
#v-contabilidad2 .c2-cta.on{border-color:var(--c2-acc);box-shadow:0 0 0 2px #fde2cf}
#v-contabilidad2 .c2-cta.tot{background:#fafaf9;cursor:default}
#v-contabilidad2 .c2-cta .l{font-size:var(--c2-fs-sm);color:var(--muted);font-weight:700}
#v-contabilidad2 .c2-cta .v{font-size:var(--c2-fs-xl);font-weight:900;margin:3px 0 1px}
#v-contabilidad2 .c2-kpi-click{cursor:pointer}
/* v3.9.147: gráficos del Resumen */
#v-contabilidad2 .c2-gr-wrap{display:grid;grid-template-columns:repeat(auto-fit,minmax(420px,1fr));gap:16px;margin-top:14px}
#v-contabilidad2 .c2-gr-wrap>.c2-card{margin:0}
#v-contabilidad2 .c2-gr-h{display:flex;justify-content:space-between;align-items:baseline;gap:10px;flex-wrap:wrap}
#v-contabilidad2 .c2-gr{width:100%;height:auto;display:block;margin-top:6px;overflow:visible}
#v-contabilidad2 .c2-gr .g{stroke:#eef0f3;stroke-width:1}
#v-contabilidad2 .c2-gr .z{stroke:#94a3b8;stroke-width:1}
#v-contabilidad2 .c2-gr .ax{font-size:11px;fill:#78716c}
#v-contabilidad2 .c2-gr .ax.sel{fill:#0f172a;font-weight:800}
#v-contabilidad2 .c2-gr .lv{font-size:12px;font-weight:800;fill:#0f172a}
#v-contabilidad2 .c2-gr .bp{fill:var(--c2-pos)}
#v-contabilidad2 .c2-gr .bn{fill:var(--c2-neg)}
#v-contabilidad2 .c2-gr .bs{fill:url(#c2-rayas)}
#v-contabilidad2 .c2-gr .dim{opacity:.55}
#v-contabilidad2 .c2-gr .hit{cursor:pointer}
#v-contabilidad2 .c2-gr .hit:hover .dim{opacity:.9}
#v-contabilidad2 .c2-gr-ley{display:flex;gap:14px;font-size:var(--c2-fs-sm);color:#57534e}
#v-contabilidad2 .c2-gr-ley i{display:inline-block;width:12px;height:12px;border-radius:3px;margin-right:5px;vertical-align:-1px}
#v-contabilidad2 .c2-gr-ley i.bp{background:var(--c2-pos)}
#v-contabilidad2 .c2-gr-ley i.bs{background:repeating-linear-gradient(45deg,var(--c2-neg) 0 3px,#d97777 3px 5px)}
#v-contabilidad2 .c2-gr-tabla{margin:8px 2px 14px;font-size:var(--c2-fs-sm)}
#v-contabilidad2 .c2-gr-tabla summary{cursor:pointer;color:var(--c2-info);font-weight:600}
#c2-tt{position:fixed;z-index:99999;display:none;pointer-events:none;background:#0f172a;color:#fff;font-size:12.5px;line-height:1.45;padding:8px 10px;border-radius:8px;box-shadow:0 6px 18px rgba(0,0,0,.25);max-width:260px}
@media (max-width:700px){#v-contabilidad2 .c2-gr-wrap{grid-template-columns:1fr}}
/* v3.9.146: Inicio */
#v-contabilidad2 .c2-ini{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:16px;align-items:start}
#v-contabilidad2 .c2-ini-col{display:flex;flex-direction:column;gap:16px;min-width:0}
#v-contabilidad2 .c2-ini-col>.c2-card,#v-contabilidad2 .c2-ini+.c2-card{margin:0}
#v-contabilidad2 .c2-ini+.c2-card{margin-top:16px}
#v-contabilidad2 .c2-ini-h{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
#v-contabilidad2 .c2-ini-h .c2-btn{padding:4px 10px;font-size:var(--c2-fs-sm)}
#v-contabilidad2 .c2-ini-urg{border-left:4px solid var(--c2-neg)}
#v-contabilidad2 .c2-ini-mes{display:grid;grid-template-columns:240px minmax(0,1fr);gap:22px;align-items:center;margin-top:8px}
#v-contabilidad2 .c2-ini-big{font-size:30px;font-weight:900;margin:2px 0 4px;font-variant-numeric:tabular-nums}
#v-contabilidad2 .c2-ini-bars{display:flex;flex-direction:column;gap:6px}
#v-contabilidad2 .c2-ini-bar{display:grid;grid-template-columns:140px minmax(0,1fr) 120px;gap:10px;align-items:center;font-size:var(--c2-fs-sm);padding:2px 4px;border-radius:6px}
#v-contabilidad2 .c2-ini-bar.click{cursor:pointer}
#v-contabilidad2 .c2-ini-bar.click:hover{background:#f8fafc}
#v-contabilidad2 .c2-ini-bar .tr{background:#f1f5f9;border-radius:5px;height:12px;overflow:hidden}
#v-contabilidad2 .c2-ini-bar .tr i{display:block;height:100%;border-radius:5px}
#v-contabilidad2 .c2-ini-bar .tr i.pos{background:var(--c2-pos)}
#v-contabilidad2 .c2-ini-bar .tr i.neg{background:var(--c2-neg)}
#v-contabilidad2 .c2-ini-bar .n{text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
@media (max-width:900px){#v-contabilidad2 .c2-ini,#v-contabilidad2 .c2-ini-mes{grid-template-columns:1fr}#v-contabilidad2 .c2-ini-bar{grid-template-columns:110px minmax(0,1fr) 100px}}
#v-contabilidad2 .c2-kpi-click:hover{border-color:var(--c2-acc-line)}
#v-contabilidad2 .c2-kpi-click.on{border-color:var(--c2-acc);box-shadow:0 0 0 2px #fde2cf}
#v-contabilidad2 .c2-grp{border:1.5px solid var(--line);border-radius:12px;margin-bottom:10px;overflow:hidden}
#v-contabilidad2 .c2-grp summary{display:flex;align-items:center;gap:10px;padding:11px 14px;cursor:pointer;background:#fafaf9;list-style:none}
#v-contabilidad2 .c2-grp summary::-webkit-details-marker{display:none}
#v-contabilidad2 .c2-grp summary::before{content:'▸';color:var(--c2-gris2);font-size:var(--c2-fs-sm)}
#v-contabilidad2 .c2-grp[open] summary::before{content:'▾'}
#v-contabilidad2 .c2-grp summary .t{font-weight:800;font-size:var(--c2-fs-lg)}
#v-contabilidad2 .c2-grp summary .tot{margin-left:auto;font-weight:900;font-size:var(--c2-fs-lg)}
#v-contabilidad2 .c2-grp table.c2-t{margin:0;table-layout:fixed;min-width:640px}
#v-contabilidad2 .c2-grp th:nth-child(1){width:12%}#v-contabilidad2 .c2-grp th:nth-child(2){width:9%}#v-contabilidad2 .c2-grp th:nth-child(3){width:29%}#v-contabilidad2 .c2-grp th:nth-child(4){width:22%}#v-contabilidad2 .c2-grp th:nth-child(5){width:14%}#v-contabilidad2 .c2-grp th:nth-child(6){width:14%}
#v-contabilidad2 .c2-grp td{overflow:hidden;text-overflow:ellipsis}
#v-contabilidad2 .c2-grp table.c2-t td,#v-contabilidad2 .c2-grp table.c2-t th{padding-left:14px}
#v-contabilidad2 .c2-ed{border:none;background:none;cursor:pointer;font-size:var(--c2-fs);padding:2px 4px;border-radius:6px;opacity:.55}
#v-contabilidad2 .c2-ed:hover{opacity:1;background:var(--c2-acc-bg)}
#v-contabilidad2 .c2-sw{display:inline-flex;border:1.5px solid var(--line);border-radius:7px;overflow:hidden;vertical-align:middle;margin-left:6px;cursor:pointer;user-select:none}
#v-contabilidad2 .c2-sw.ro{cursor:default;opacity:.8}
#v-contabilidad2 .c2-sw b{font-size:var(--c2-fs-xs);padding:2px 7px;color:var(--c2-gris2);background:#fff}
#v-contabilidad2 .c2-sw b.on{background:var(--c2-pos);color:#fff}
#v-contabilidad2 .c2-sw b.on.no{background:var(--c2-neg)}
#v-contabilidad2 .c2{padding-bottom:64px}
#v-contabilidad2 .c2-xl{display:flex;justify-content:flex-end;margin:6px 0 2px}
#v-contabilidad2 .c2-xl button{border:1px solid var(--line);background:#fff;border-radius:8px;padding:4px 10px;font-size:var(--c2-fs-xs);font-weight:600;color:#15803d;cursor:pointer}
#v-contabilidad2 .c2-xl button:hover{background:#f0fdf4;border-color:#bbf7d0}
#v-contabilidad2 #c2-qa{position:fixed;right:22px;bottom:22px;z-index:9000;display:flex;flex-direction:column;align-items:flex-end;gap:10px}
#v-contabilidad2 .c2-qa-btn{background:var(--c2-acc);color:#fff;border:none;border-radius:999px;padding:13px 20px;font-size:15px;font-weight:800;cursor:pointer;box-shadow:0 8px 22px rgba(194,65,12,.35)}
#v-contabilidad2 .c2-qa-btn:hover{filter:brightness(1.07)}
#v-contabilidad2 #c2-qa.open .c2-qa-btn{background:#44403c;box-shadow:0 6px 16px rgba(0,0,0,.25)}
#v-contabilidad2 .c2-qa-menu{background:#fff;border:1.5px solid var(--line);border-radius:14px;box-shadow:0 18px 44px rgba(0,0,0,.18);padding:6px;width:280px}
#v-contabilidad2 .c2-qa-menu button{display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:none;background:none;padding:9px 10px;border-radius:9px;cursor:pointer;color:var(--ink)}
#v-contabilidad2 .c2-qa-menu button:hover{background:var(--c2-acc-soft)}
#v-contabilidad2 .c2-qa-menu .ic{font-size:20px;width:26px;text-align:center;flex:none}
#v-contabilidad2 .c2-qa-menu b{display:block;font-size:var(--c2-fs)}
#v-contabilidad2 .c2-qa-menu small{display:block;font-size:var(--c2-fs-xs);color:var(--c2-gris)}
#v-contabilidad2 .c2-qa-sep{height:1px;background:var(--line);margin:4px 8px}
@media (max-width:700px){#v-contabilidad2 #c2-qa{right:14px;bottom:14px}#v-contabilidad2 .c2-qa-btn{padding:12px 18px}}
#c2-modal{position:fixed;inset:0;background:rgba(15,15,15,.45);z-index:99999;display:flex;align-items:center;justify-content:center;padding:16px}
#c2-modal .c2m-box{background:#fff;border-radius:14px;width:100%;max-width:560px;max-height:92vh;overflow:auto;box-shadow:0 20px 50px rgba(0,0,0,.25)}#c2-modal .c2m-box:has(table.c2m-tg){max-width:820px}#c2-modal .c2m-box:has(.c2-cbaficha){max-width:1120px}#c2-modal table{min-width:0}
#c2-modal .c2m-h{display:flex;justify-content:space-between;align-items:center;padding:14px 18px;border-bottom:1px solid #e7e5e4;font-size:var(--c2-fs-lg)}
#c2-modal .c2m-x{border:none;background:none;font-size:var(--c2-fs-lg);cursor:pointer;color:var(--c2-gris)}
#c2-modal .c2m-b{padding:16px 18px;font-size:var(--c2-fs)}
#c2-modal .c2m-f{display:flex;justify-content:flex-end;gap:10px;padding:12px 18px;border-top:1px solid #e7e5e4}
#c2-modal .c2m-g{display:grid;grid-template-columns:1fr 1fr;gap:12px}
#c2-modal label{display:flex;flex-direction:column;gap:4px;font-size:var(--c2-fs-sm);font-weight:700;color:#57534e}
#c2-modal label.c2m-chk{flex-direction:row;align-items:center;gap:8px;font-weight:600;margin-top:12px}
#c2-modal input[type=text],#c2-modal input[type=date],#c2-modal input[type=month],#c2-modal input[type=number],#c2-modal select{border:1.5px solid #e7e5e4;border-radius:8px;padding:8px 10px;font-size:var(--c2-fs);font-weight:400;color:#1c1917;background:#fff}
#c2-modal .c2m-err{display:none;margin:0 18px 4px;padding:8px 10px;border-radius:8px;background:var(--c2-neg-bg);color:var(--c2-neg);font-size:var(--c2-fs-sm);font-weight:600}
#c2-modal .c2-btn{border:1.5px solid #e7e5e4;background:#fff;border-radius:9px;padding:8px 14px;font-size:var(--c2-fs);font-weight:600;cursor:pointer}
#c2-modal .c2-btn.pri{background:var(--c2-acc);border-color:var(--c2-acc);color:#fff}
#c2-modal .c2-btn[disabled]{opacity:.45;cursor:not-allowed}
#c2-modal .c2-sub{font-size:var(--c2-fs);color:var(--c2-gris)}
#c2-modal table.c2m-tg{width:100%;border-collapse:collapse;font-size:var(--c2-fs-sm)}#c2-modal table.c2-t{width:100%;border-collapse:collapse;font-size:13px}#c2-modal table.c2-t td,#c2-modal table.c2-t th{padding:7px 8px;border-bottom:1px solid #f1f5f9;text-align:left;vertical-align:top}#c2-modal table.c2-t th{font-size:11px;color:#64748b;text-transform:uppercase}#c2-modal table.c2-t .n{text-align:right;font-variant-numeric:tabular-nums}#c2-modal table.c2-t tr.tot td{font-weight:800;border-top:1.5px solid #e2e8f0}#c2-modal .pos{color:var(--c2-pos,#15803d)}#c2-modal .neg{color:var(--c2-neg,#b91c1c)}#c2-modal .c2-l2{font-size:11px;color:#78716c;font-weight:600;margin-top:2px}#c2-modal .c2-b{display:inline-block;padding:3px 9px;border-radius:7px;font-size:12px;font-weight:700;white-space:nowrap;background:#f1f5f9;color:#475569}#c2-modal .c2-b.gr{background:#dcfce7;color:#166534}#c2-modal .c2-b.re{background:#fee2e2;color:#b91c1c}#c2-modal .c2-b.am{background:#fef3c7;color:#92400e}#c2-modal .c2-b.bl{background:#dbeafe;color:#1e40af}#c2-modal .c2-franja{display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));border:1px solid #e2e8f0;border-radius:12px;overflow:hidden}#c2-modal .c2-franja>div{padding:9px 12px;border-right:1px solid #f1f5f9}#c2-modal .c2-franja>div:last-child{border-right:none}#c2-modal .c2-franja .l{font-size:10.5px;color:#64748b;font-weight:700;text-transform:uppercase}#c2-modal .c2-franja .v{font-size:16px;font-weight:900;font-variant-numeric:tabular-nums}#c2-modal h3{font-size:14px}#c2-modal table.c2m-tg th{text-align:left;font-size:var(--c2-fs-xs);text-transform:uppercase;letter-spacing:.04em;color:var(--muted);padding:6px;border-bottom:1.5px solid var(--line)}#c2-modal table.c2m-tg td{padding:6px;border-bottom:1px solid #f1f5f9;vertical-align:top}#c2-modal table.c2m-tg input[type=text]{width:100%;min-width:70px;box-sizing:border-box}#c2-modal table.c2m-tg td[colspan] .c2m-l input{min-width:0}#c2-modal table.c2m-tg .c2m-l{font-size:var(--c2-fs-xs)}#c2-modal .c2-f{font-family:inherit;font-size:var(--c2-fs-sm);color:#78716c}
#c2-modal .c2-note{background:#f5f5f4;border-radius:10px;padding:10px 12px;font-size:var(--c2-fs-sm);color:#44403c}
@media (max-width:600px){#c2-modal .c2m-g{grid-template-columns:1fr}}
@media (max-width:1100px){#v-contabilidad2 .c2{grid-template-columns:1fr}#v-contabilidad2 .c2-nav{position:static;display:flex;gap:6px;overflow-x:auto;padding:10px}#v-contabilidad2 .c2-brand{display:none}#v-contabilidad2 .c2-ng{display:flex;gap:4px;margin:0;padding-right:6px;border-right:1px solid var(--line)}#v-contabilidad2 .c2-ngt{display:none}#v-contabilidad2 .c2-nav button{width:auto;white-space:nowrap}#v-contabilidad2 .c2-nav>div:last-child{border:none}#v-contabilidad2 .c2-grid2{grid-template-columns:1fr}#v-contabilidad2 .c2-kpis{grid-template-columns:repeat(2,1fr)}#v-contabilidad2 table.c2-t{font-size:var(--c2-fs-sm)}#v-contabilidad2 table.c2-t td,#v-contabilidad2 table.c2-t th{padding:8px 7px}}
`;
    document.head.appendChild(s);
  }

  // ── navegación ──
  const SECCIONES = [
    ['inicio', 'Inicio', 0],   // v3.9.146
    ['resumen', 'Resumen del mes', 5],
    ['liquidacion', 'Liquidación por operación', 1],
    ['cobrarpagar', 'Cobrar y pagar', 3],
    ['facturas', 'Facturas', 3],   // v3.9.201
    ['pagos', 'Pagos del día', 2],   // v3.9.167
    ['calendario', 'Calendario de pagos', 2],   // v3.9.167
    ['caja', 'Caja y bancos', 2],
    ['gastos', 'Gastos', 4],
    ['sueldos', 'Sueldos', 4],
    ['empleados', 'Empleados', 4],   // v3.9.168
    ['tramites', 'Trámites', 4],
    ['copias', 'Copias Registrales', 4],   // v3.9.113
    ['empbanco', 'Empleado de Banco', 4],   // v3.9.123
    ['infbanco', 'Informes Banco', 4],   // v3.9.141
    ['cancel', 'Cancelación de Prendas', 4],   // v3.9.168
    ['restopais', 'Resto del País', 4],   // v3.9.186
    ['sociedades', 'Sociedades', 4],   // v3.9.120
    ['johndeere', 'John Deere', 4],   // v3.9.138
    ['acuerdos', 'Acuerdos de deudas', 4],   // v3.9.138
    ['formularios', 'Formularios', 4],   // v3.9.156
    ['escribania', 'Escribanía', 4],   // v3.9.160: sección propia (Carnero y Gonzalo)
    ['socios', 'Socios', 5],   // v3.9.138 · v3.9.142: la Oficina pasó a Gastos → Oficina
    ['cierres', 'Cierres de mes', 5],
    ['iva', 'IVA del mes', 5],   // v3.9.167
    ['ganancias', 'Impuesto a las Ganancias', 5],   // v3.9.202
    ['parametros', 'Parámetros', 1],
    ['controles', 'Controles', 1]
  ];
  // v3.9.114: menú agrupado. El nombre del grupo también va arriba del título de cada sección.
  const GRUPOS = [
    ['', ['inicio']],   // v3.9.146: Inicio arriba de todo, sin título de grupo
    ['Día a día', ['pagos', 'calendario', 'caja', 'cobrarpagar', 'facturas']],
    ['Operaciones', ['liquidacion', 'tramites', 'copias', 'empbanco', 'infbanco', 'cancel', 'restopais', 'sociedades', 'johndeere']],
    ['Costos', ['gastos', 'sueldos', 'empleados', 'acuerdos', 'formularios', 'escribania']],
    ['Fin de mes', ['resumen', 'iva', 'ganancias', 'socios', 'cierres']],
    ['Configuración', ['parametros', 'controles']]
  ];
  const NAV_TXT = { liquidacion: 'Liquidación Comer', tramites: 'Trámites Córdoba', resumen: 'Resumen del mes' };
  const grupoDe = sec => (GRUPOS.find(g => g[1].includes(sec)) || ['Contabilidad'])[0];
  const kicker = () => `<div class="c2-kick">Contabilidad · ${grupoDe(C2.seccion)}</div>`;
  // v3.9.117: avisos y mensajes con el mismo formato en todas las secciones
  const aviso = (titulo, detalle) => `<div class="c2-card c2-empty c2-aviso" style="margin-top:16px">⚠️ <b>${titulo}</b>${detalle ? `<br><small>${detalle}</small>` : ''}</div>`;
  const avisoSQL = (que, archivo) => aviso('Falta preparar ' + que, `Hay que correr <b>${archivo}</b> en Supabase y después tocar 🔄 Actualizar datos.`);
  const avisoCarga = (que, e) => aviso('No se pudo cargar ' + que, esc(errTxt(e)) + '<br>Probá con 🔄 Actualizar datos. Si sigue, avisá.');
  const SOLO_LECT = ' Solo lectura: con tu usuario podés consultar esta sección, pero no cargar.';
  // traduce los errores más comunes de la base a algo entendible
  function errTxt(e) {
    const m = String((e && (e.message || e.error_description)) || e || '');
    if (/Failed to fetch|NetworkError|Load failed|network/i.test(m)) return 'Sin conexión con la base. Revisá internet y probá de nuevo.';
    if (/row-level security|permission denied|not authorized|JWT/i.test(m)) { try { if (typeof _heartbeat === 'function') _heartbeat(); } catch (e) {} return 'La base no dejó guardar: tu sesión no es válida (se cerró o venció). Recargá la página (Cmd+R), volvé a entrar si te lo pide y probá de nuevo. (' + m + ')'; }   // v3.9.217: con sesión válida la base deja; el heartbeat cierra la sesión rota
    if (/duplicate key|already exists|unique/i.test(m)) return 'Ya existe un registro igual. (' + m + ')';
    if (/check constraint/i.test(m)) return 'Un valor no es aceptado por la base: puede faltar correr un SQL. (' + m + ')';
    if (/does not exist|schema cache|Could not find/i.test(m)) return 'Falta una tabla o columna en la base: hay que correr el SQL de esta sección. (' + m + ')';
    return m || 'Error desconocido';
  }
  C2.errTxt = errTxt;
  // cuántas cosas pendientes hay en cada sección (número al lado del botón del menú)
  function pendientesNav() {
    const out = {}, prueba = (k, fn) => { try { const v = fn(); if (v && v.n) out[k] = v; } catch (e) { /* si algo no cargó, no muestra número */ } };
    prueba('cobrarpagar', () => C2.caja.ok ? { n: C2.pendTodo().length, t: 'cosas pendientes de cobrar o pagar en todo el negocio', c: 'gy' } : null);   // v3.9.138: todo el negocio
    prueba('johndeere', () => C2.soc.ok ? { n: C2.soc.socs.filter(s => socTipo(s) === 'johndeere').filter(socEnContab).map(C2.socCalc).filter(x => x.estado === 'sin' && x.fin).length, t: 'operaciones de John Deere finalizadas sin facturar', c: 'am' } : null);
    prueba('pagos', () => C2.pg.ok ? { n: C2.pg.items.filter(p => p.estado !== 'descartado' && String(p.fecha) <= hoy()).map(C2.pgCalc).filter(x => x.falta >= 0.5).length + C2.progPend().filter(x => x.f <= hoy()).length, t: 'pagos de hoy o vencidos sin pagar', c: 'rj' } : null);   // v3.9.167
    prueba('calendario', () => C2.pg.ok ? { n: C2.pg.items.filter(p => p.estado !== 'descartado' && String(p.fecha) < hoy()).map(C2.pgCalc).filter(x => x.falta >= 0.5).length + C2.progPend().filter(x => x.f < hoy()).length, t: 'vencimientos pasados sin pagar', c: 'rj' } : null);
    prueba('acuerdos', () => C2.acu.ok ? { n: C2.acu.acs.filter(a => !a.cancelado).map(C2.acuCalc).reduce((s, x) => s + x.venc.length, 0), t: 'cuotas de acuerdos vencidas sin pagar', c: 'rj' } : null);
    prueba('socios', () => C2.sg.ok && C2.puedeSeccion('socios') ? { n: C2.sg.items.filter(g => !g.anulado && g.socio !== 'oficina' && g.periodo <= hoy().slice(0, 7)).map(C2.sgCalc).filter(x => !x.ok).length, t: 'retiros o pagos de socios sin pagar', c: 'am' } : null);
    prueba('cancel', () => C2.cop.ok ? { n: C2.cop.copias.filter(c => copTipo(c) === 'cancelacion').filter(copEnContab).map(C2.copCalc).filter(x => x.estado === 'sin' && x.c.fecha_entregada).length, t: 'cancelaciones de prendas finalizadas sin facturar', c: 'am' } : null);   // v3.9.168
    prueba('restopais', () => C2.cop.ok ? { n: C2.cop.copias.filter(c => copTipo(c) === 'restopais').filter(copEnContab).map(C2.copCalc).filter(x => x.estado === 'sin' && x.c.fecha_entregada).length, t: 'operaciones de Resto del País finalizadas sin facturar', c: 'am' } : null);   // v3.9.186
    prueba('infbanco', () => C2.cop.ok ? { n: C2.cop.copias.filter(c => copTipo(c) === 'informe').filter(copEnContab).map(C2.copCalc).filter(x => x.estado === 'sin' && x.c.fecha_entregada).length, t: 'operaciones de Informes Banco finalizadas sin facturar', c: 'am' } : null);   // v3.9.141
    { const fin = out.infbanco; delete out.infbanco; prueba('infbanco', () => C2.cop.ok ? { n: C2.cop.copias.filter(c => copTipo(c) === 'informe').filter(copEnContab).map(C2.copCalc).filter(ibParaPagar).length, t: 'informes pedidos para pagar (cargá el pago)', c: 'am' } : null);   // v3.9.190: se junta con las finalizadas sin facturar
      if (fin && out.infbanco) out.infbanco = { n: fin.n + out.infbanco.n, t: 'informes por atender (' + out.infbanco.n + ' para pagar · ' + fin.n + ' finalizados sin facturar)', c: 'am' }; else if (fin) out.infbanco = fin; }
    prueba('empbanco', () => C2.cop.ok ? { n: C2.cop.copias.filter(c => copTipo(c) === 'empleado').filter(copEnContab).map(C2.copCalc).filter(x => x.estado === 'sin' && x.c.fecha_entregada).length, t: 'operaciones de Empleado de Banco finalizadas sin facturar', c: 'am' } : null);
    prueba('copias', () => C2.cop.ok ? { n: C2.cop.copias.filter(c => copTipo(c) === 'copia').filter(copEnContab).map(C2.copCalc).filter(x => x.estado === 'sin' && x.c.fecha_entregada).length, t: 'copias finalizadas sin facturar', c: 'am' } : null);
    prueba('sociedades', () => C2.soc.ok ? { n: C2.soc.socs.filter(s => socTipo(s) === 'sociedad').filter(socEnContab).map(C2.socCalc).filter(x => x.estado === 'sin' && x.fin).length, t: 'sociedades finalizadas sin facturar', c: 'am' } : null);
    prueba('formularios', () => C2.fe.ok ? { n: C2.feMes(hoy().slice(0, 7)).sinPrecioForm, t: 'formularios usados este mes sin precio cargado', c: 'am' } : null);   // v3.9.157
    prueba('escribania', () => C2.fe.ok ? { n: C2.feMes(hoy().slice(0, 7)).sinPrecioEsc, t: 'envíos a escribanía de este mes sin precio cargado', c: 'am' } : null);   // v3.9.160
    prueba('cierres', () => C2.cierresOk ? { n: mesesDisponibles().filter(m => m < hoy().slice(0, 7) && !(cierreDe(m) && cierreDe(m).estado === 'cerrado')).length, t: 'meses anteriores sin cerrar', c: 'am' } : null);
    prueba('facturas', () => C2.caja.ok ? { n: facTodas().filter(o => o.vencida).length, t: 'facturas vencidas sin cobrar', c: 'rj' } : null);   // v3.9.201
    prueba('controles', () => ({ n: C2.controles().filter(o => o.liq).length, t: 'operaciones liquidadas con diferencias para revisar', c: 'rj' }));
    return out;
  }
  // v3.9.221: resumen para Reportes → 🗂️ Por área (los mismos números del menú + facturas a cobrar)
  C2.resumenPend = function () { let fac = []; try { fac = C2.caja.ok ? facTodas().filter(o => o.estado === 'pendiente' || o.estado === 'parcial') : []; } catch (e) {} return { nav: pendientesNav(), fac }; };

  C2.ir = function (sec, opId) {
    if (!C2.puedeSeccion(sec)) { const ok = SECCIONES.find(([k]) => C2.puedeSeccion(k)); if (!ok) return; sec = ok[0]; opId = null; }   // v3.9.96
    // v3.9.50: al entrar a Caja desde otra sección se limpian los filtros (si no, un filtro viejo de cuenta escondía movimientos)
    if (sec === 'caja' && C2.seccion !== 'caja') { C2.cajaTab = 'movimientos'; if (!C2._mantenerFiltro) C2.cajaF = { cuenta: '', desde: '', hasta: '', concepto: '', q: '', anulados: false }; }
    C2._mantenerFiltro = false;
    if (sec === 'sueldos' && C2.seccion !== 'sueldos') { C2.sueEmpl = null; C2.sueLiqSel = null; }   // v3.9.99
    if (sec !== 'caja') C2._resaltar = null;
    if (sec === 'copias' || sec === 'empbanco' || sec === 'infbanco' || sec === 'cancel' || sec === 'restopais') {   // v3.9.113 · v3.9.123: Empleado de Banco usa las mismas pantallas · v3.9.141: + Informes Banco
      const md = COP_MODO_DE[sec];
      if (C2.copModo !== md) { C2.copModo = md; C2.copSel = {}; if (!opId) C2.copFacId = null; C2.copF = Object.assign({ q: '', estado: '', zona: '' }, C2._copFNext || {}); }
      C2._copFNext = null;
      C2.copId = opId || null;
    }
    if (sec === 'sociedades' || sec === 'johndeere') {   // v3.9.120 · v3.9.138: John Deere usa las mismas pantallas
      const md = sec === 'johndeere' ? 'johndeere' : 'sociedad';
      if (C2.socModo !== md) { C2.socModo = md; C2.socF = { q: '', estado: '' }; C2.socTab = 'operaciones'; }
      C2.socId = opId || null;
    }
    if ((sec === 'formularios' || sec === 'escribania') && C2.seccion !== sec && C2.fe.ok) cargarFE().then(() => { if (C2.seccion === sec) C2.render(); });   // v3.9.157: al entrar, datos frescos
    if (sec === 'acuerdos' && C2.seccion !== 'acuerdos' && !opId) C2.acuId = C2.acuId || null;
    C2.seccion = sec;
    C2.opId = opId || null;
    { const g = grupoDe(sec); if (g && g !== 'Contabilidad' && (g in C2._navAb) && !C2._navAb[g]) { C2._navAb[g] = true; try { localStorage.setItem('c2NavAb', JSON.stringify(C2._navAb)); } catch (e) {} } }   // v3.9.148
    C2.render();
    try { document.getElementById('v-contabilidad2').scrollIntoView({ block: 'start' }); } catch (e) {}
  };

  // v3.9.148: menú con grupos plegables (se recuerda en este navegador)
  C2._navAb = (() => { try { return JSON.parse(localStorage.getItem('c2NavAb') || '{}') || {}; } catch (e) { return {}; } })();
  C2.navAbierto = g => (g in C2._navAb) ? !!C2._navAb[g] : g === grupoDe(C2.seccion);
  C2.navToggle = function (g) { C2._navAb[g] = !C2.navAbierto(g); try { localStorage.setItem('c2NavAb', JSON.stringify(C2._navAb)); } catch (e) {} C2.render(); };
  C2.render = function () {
    const root = document.getElementById('v-contabilidad2');
    if (!root) return;
    css();
    if (!C2.puedeSeccion(C2.seccion || 'resumen')) { const ok = SECCIONES.find(([k]) => C2.puedeSeccion(k)); if (ok) { C2.seccion = ok[0]; C2.opId = null; } }   // v3.9.96
    const P = C2.cargado ? pendientesNav() : {}, tit = k => NAV_TXT[k] || (SECCIONES.find(x => x[0] === k) || [, k])[1];
    const nav = GRUPOS.map(([g, ks]) => {
      // v3.9.148: grupos plegables. Abierto = el que el usuario dejó abierto o, si nunca lo tocó, el de la sección actual.
      const vis = ks.filter(k => C2.puedeSeccion(k)); if (!vis.length) return '';
      const ab = !g || C2.navAbierto(g);
      if (g && !ab) {
        const cs = vis.filter(k => P[k]), n = cs.reduce((a, k) => a + P[k].n, 0), col = cs.some(k => P[k].c === 'rj') ? 'rj' : cs.some(k => P[k].c === 'am') ? 'am' : 'gy';
        const tt = cs.map(k => tit(k) + ': ' + P[k].n).join(' · ');
        return `<div class="c2-ng cerrado"><button class="c2-ngb" onclick="C2.navToggle('${g}')" title="Abrir ${esc(g)}${tt ? ' · ' + esc(tt) : ''}"><span>▸ ${g}</span>${n ? `<i class="c2-cnt ${col}">${n > 99 ? '99+' : n}</i>` : ''}</button></div>`;
      }
      const bs = vis.map(k => `<button class="${C2.seccion === k ? 'on' : ''}" onclick="C2.ir('${k}')"><span>${tit(k)}</span>${P[k] ? `<i class="c2-cnt ${P[k].c}" title="${P[k].n} ${P[k].t}">${P[k].n > 99 ? '99+' : P[k].n}</i>` : ''}</button>`).join('');
      return `<div class="c2-ng">${g ? `<button class="c2-ngb abierto" onclick="C2.navToggle('${g}')" title="Plegar ${esc(g)}"><span>▾ ${g}</span></button>` : ''}${bs}</div>`;
    }).join('');
    let body;
    if (!C2.cargado) body = `<div class="c2-card c2-empty">${C2.cargando ? '⏳ Cargando datos contables…' : 'No hay datos cargados. Tocá 🔄 Actualizar datos.'}</div>`;
    else if (C2.seccion === 'inicio') body = vistaInicio();   // v3.9.146
    else if (C2.seccion === 'liquidacion' && C2.opId) body = vistaOperacion(C2.opId);
    else if (C2.seccion === 'liquidacion') body = vistaLista();
    else if (C2.seccion === 'caja') body = vistaCaja();
    else if (C2.seccion === 'pagos') body = vistaPagos();   // v3.9.167
    else if (C2.seccion === 'calendario') body = vistaCalendario();   // v3.9.167
    else if (C2.seccion === 'iva') body = vistaIva();   // v3.9.167
    else if (C2.seccion === 'ganancias') body = vistaGanancias();   // v3.9.202
    else if (C2.seccion === 'cobrarpagar') body = vistaCobrarPagar();
    else if (C2.seccion === 'facturas') body = vistaFacturas();   // v3.9.201
    else if (C2.seccion === 'gastos') body = vistaGastos();
    else if (C2.seccion === 'sueldos') body = vistaSueldos();
    else if (C2.seccion === 'empleados') body = vistaEmpleados();   // v3.9.168
    else if (C2.seccion === 'tramites') body = vistaTramites();
    else if (C2.seccion === 'copias' || C2.seccion === 'empbanco' || C2.seccion === 'infbanco' || C2.seccion === 'cancel' || C2.seccion === 'restopais') { C2.copModo = COP_MODO_DE[C2.seccion]; body = C2.copModo === 'empleado' ? ebTxt(vistaCopias()) : C2.copModo === 'informe' ? ibTxt(vistaCopias()) : C2.copModo === 'cancelacion' ? cnTxt(vistaCopias()) : C2.copModo === 'restopais' ? rpTxt(vistaCopias()) : vistaCopias(); }   // v3.9.141   // v3.9.113 · v3.9.123
    else if (C2.seccion === 'sociedades' || C2.seccion === 'johndeere') { C2.socModo = C2.seccion === 'johndeere' ? 'johndeere' : 'sociedad'; body = C2.socModo === 'johndeere' ? jdTxt(vistaSociedades()) : vistaSociedades(); }   // v3.9.120 · v3.9.138
    else if (C2.seccion === 'acuerdos') body = vistaAcuerdos();
    else if (C2.seccion === 'formularios') body = vistaFormularios('form');   // v3.9.156
    else if (C2.seccion === 'escribania') body = vistaFormularios('esc');   // v3.9.160   // v3.9.138
    else if (C2.seccion === 'socios') body = vistaSocios();   // v3.9.138
    else if (C2.seccion === 'resumen') body = vistaResumen();
    else if (C2.seccion === 'cierres') body = vistaCierres();
    else if (C2.seccion === 'parametros') body = vistaParametros();
    else if (C2.seccion === 'controles') body = vistaControles();
    else body = '<div class="c2-card c2-empty">Próxima etapa</div>';
    if (C2.solo === 'empleados') C2.seccion = 'empleados';   // v3.9.168
    root.innerHTML = `<div class="c2">
      <div class="c2-nav">
        ${C2.solo === 'empleados' ? '<div class="c2-brand"><div class="c2-logo">👥</div><div><div style="font-weight:900;font-size:var(--c2-fs-lg)">Empleados</div><div style="font-size:var(--c2-fs-sm);color:var(--muted)">Administración</div></div></div>' : '<div class="c2-brand"><div class="c2-logo">GG</div><div><div style="font-weight:900;font-size:var(--c2-fs-lg)">GOLCESE GROUP</div><div style="font-size:var(--c2-fs-sm);color:var(--muted)">Contabilidad</div></div></div>'}
        ${C2.solo === 'empleados' ? empNav() : '<div class="c2-ng"><button onclick="volverAlPanelPrincipal()" title="Volver al Panel principal"><span>← Panel</span></button></div>' + nav}
        <div style="border-top:1px solid var(--line);margin:10px 4px 0;padding-top:10px"><button onclick="C2.cargar(true)">🔄 Actualizar datos</button></div>
      </div>
      <div>${body}</div>
    </div>${C2.cargado && !C2.solo ? qaHTML() : ''}`;
    if (C2.cargado) { try { c2Tablas(root); } catch (e) { console.warn('tablas:', e); } C2._recGuardar(); }   // v3.9.150
    try { root.querySelectorAll('table.c2-t.ancha').forEach(t => { const th = [...t.querySelectorAll(':scope>thead>tr>th')].map(h => h.textContent.trim()); t.querySelectorAll(':scope>tbody>tr').forEach(tr => { let i = 0; [...tr.children].forEach(td => { if (th[i]) td.setAttribute('data-l', th[i]); i += Number(td.getAttribute('colspan') || 1); }); }); }); } catch (e) {}   // v3.9.199: títulos para verlas como tarjetas en el celular
  };

  // ══ v3.9.150: PROLIJIDAD ══
  // (1) Se recuerdan en este navegador el mes y la pestaña elegidos en cada sección (no los filtros de búsqueda,
  //     para que nunca quede algo escondido sin darse cuenta).
  const C2_RECORDAR = ['resMes', 'sgMes', 'sgTab', 'gastTab', 'gastComp', 'sueTab', 'cpVista', 'liqTab', 'copTab', 'socTab'];
  C2._recLeer = function () { try { const o = JSON.parse(localStorage.getItem('c2Recordar') || '{}') || {}; C2_RECORDAR.forEach(k => { if (o[k] !== undefined && o[k] !== null) C2[k] = o[k]; }); if (o.suePer) C2.sueF.periodo = o.suePer; if (o.acuEst) C2.acuF.estado = o.acuEst; } catch (e) {} };
  C2._recGuardar = function () { try { const o = {}; C2_RECORDAR.forEach(k => { o[k] = C2[k]; }); o.suePer = C2.sueF && C2.sueF.periodo; o.acuEst = C2.acuF && C2.acuF.estado; localStorage.setItem('c2Recordar', JSON.stringify(o)); } catch (e) {} };
  // (2) Toda lista de Contabilidad (tabla con títulos y 3 filas o más) lleva: fila de TOTAL al pie si no la tenía
  //     (suma solo las columnas que son todas de plata) y un botón 📊 Excel con lo que se está viendo.
  const _xlPlata = /^[−-]?\s*\$\s?\d{1,3}(\.\d{3})*(,\d+)?$/;
  const _xlNum = t => { const neg = /^[−-]/.test(t); const v = Number(t.replace(/[−\-$\s.]/g, '').replace(',', '.')); return neg ? -v : v; };
  const _xlTxt = c => String(c.textContent || '').replace(/\s+/g, ' ').trim();
  function c2Tablas(root) {
    const body = root.querySelector('.c2 > div:last-child'); if (!body) return;
    body.querySelectorAll('table.c2-t').forEach(t => {
      if (t.dataset.c2x || !t.tHead || t.querySelector('input:not([type=checkbox]),select,textarea')) return;
      t.dataset.c2x = '1';
      const heads = [...t.tHead.rows[t.tHead.rows.length - 1].cells];
      const filas = [...t.tBodies].flatMap(b => [...b.rows]).filter(r => !r.classList.contains('tot') && r.cells.length > 1);
      if (filas.length < 3) return;
      // total al pie
      if (!t.querySelector('tr.tot') && filas.every(r => r.cells.length === heads.length && ![...r.cells].some(c => c.colSpan > 1))) {
        const nombres = heads.map(_xlTxt), conMov = nombres.includes('Ingreso') && nombres.includes('Egreso');
        const suma = heads.map((h, i) => {
          if (i === 0 || (conMov && /^saldo$/i.test(nombres[i]))) return null;   // el saldo corrido de Caja no se suma
          const vs = filas.map(r => _xlTxt(r.cells[i])).filter(Boolean);
          const cl = filas.map(r => r.cells[i].classList), mezcla = cl.some(c => c.contains('pos')) && cl.some(c => c.contains('neg'));   // a cobrar y a pagar en la misma columna: no se suma
          return !mezcla && vs.length >= 2 && vs.every(v => _xlPlata.test(v)) ? vs.reduce((a, v) => a + _xlNum(v), 0) : null;
        });
        if (suma.some(v => v !== null)) {
          const tr = document.createElement('tr'); tr.className = 'tot';
          tr.innerHTML = heads.map((h, i) => i === 0 ? `<td>Total <span class="c2-f" style="font-weight:400">· ${filas.length}</span></td>` : suma[i] === null ? '<td></td>' : `<td class="n">${$c(Math.round(suma[i] * 100) / 100)}</td>`).join('');
          (t.tBodies[t.tBodies.length - 1] || t.appendChild(document.createElement('tbody'))).appendChild(tr);
        }
      }
      // botón Excel
      const card = t.closest('.c2-card'), tit = card && card.querySelector('h3') ? _xlTxt(card.querySelector('h3')) : '';
      const ancla = t.parentElement && t.parentElement !== card && /overflow/.test(t.parentElement.getAttribute('style') || '') ? t.parentElement : t;
      const d = document.createElement('div'); d.className = 'c2-xl';
      const b = document.createElement('button'); b.type = 'button'; b.textContent = '📊 Excel'; b.title = 'Descargar esta lista en Excel (lo que se ve, con los filtros puestos)';
      b.dataset.dl = '1';   // v3.9.253: solo el administrador descarga
      b.onclick = () => C2.tablaExcel(t, tit);
      d.appendChild(b); ancla.insertAdjacentElement('afterend', d);
    });
  }
  C2.tablaExcel = async function (t, tit) {
  if (typeof soloAdminDescarga === 'function' && !soloAdminDescarga()) return;   // v3.9.253: solo el administrador descarga
    try {
      if (!window.XLSX) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
      const heads = [...t.tHead.rows[t.tHead.rows.length - 1].cells].map(_xlTxt);
      const filas = [...t.tBodies].flatMap(b => [...b.rows]).map(r => [...r.cells].map(c => { const v = _xlTxt(c); return _xlPlata.test(v) ? _xlNum(v) : v; }));
      // columnas vacías o de botones ("ver ›", ✏️) afuera
      const usar = heads.map((h, i) => !!h || filas.some(f => f[i] !== undefined && f[i] !== '' && !/^(ver ›|✏️|🗑|›)$/.test(String(f[i]))));
      const aoa = [heads.filter((h, i) => usar[i])].concat(filas.map(f => f.filter((v, i) => usar[i])));
      const ws = XLSX.utils.aoa_to_sheet(aoa);
      ws['!cols'] = aoa[0].map((h, i) => ({ wch: Math.min(48, Math.max(10, ...aoa.map(f => String(f[i] ?? '').length + 2))) }));
      const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Lista');
      const sec = (SECCIONES.find(x => x[0] === C2.seccion) || [, 'Contabilidad'])[1];
      const nom = (sec + (tit && tit !== sec ? ' - ' + tit : '')).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '_').slice(0, 60);
      XLSX.writeFile(wb, 'GOLCESE_' + nom + '_' + hoy() + '.xlsx');
    } catch (e) { console.error('Excel:', e); toast('No se pudo armar el Excel: ' + (e.message || e), 'er'); }
  };


  // ══ v3.9.149: BOTÓN "＋ Cargar" — abajo a la derecha en toda Contabilidad ══
  // Abre los mismos formularios de siempre; antes lleva a la sección que corresponde (para que se vea lo cargado
  // y para respetar los permisos de esa sección). Solo muestra lo que el usuario puede cargar.
  const QA = [
    ['ingreso', '💰', 'Ingreso', 'Plata que entra a una cuenta', 'caja', () => C2.abrirMov('ingreso')],
    ['egreso', '💸', 'Egreso', 'Plata que sale de una cuenta', 'caja', () => C2.abrirMov('egreso')],
    ['transf', '⇄', 'Transferencia', 'Entre dos cuentas propias', 'caja', () => C2.abrirMov('transferencia')],
    ['gasto', '🧾', 'Gasto', 'Con categoría (va a Gastos)', 'gastos', () => C2.abrirGasto()],
    ['oficina', '🏢', 'Gasto de oficina', 'Alquiler, expensas, servicios…', 'gastos', () => { C2.sgMes = hoy().slice(0, 7); C2.sgNuevo('oficina'); }],
    ['socio', '🤝', 'Retiro o pago de socio', 'Lo que retira o se le paga', 'socios', () => { C2.sgMes = hoy().slice(0, 7); C2.sgNuevo(''); }],
    ['acuerdo', '📑', 'Acuerdo de deuda', 'Plan de cuotas con un acreedor', 'acuerdos', () => C2.acuNuevo()]
  ];
  const qaPuede = sec => { if (!C2.puedeSeccion(sec)) return false; const s0 = C2.seccion; C2.seccion = sec; try { return !!C2.puedeEscribir(); } catch (e) { return false; } finally { C2.seccion = s0; } };
  C2.qaAbierto = false;
  function qaHTML() {
    const ops = QA.filter(o => qaPuede(o[4]));
    if (!ops.length) return '';
    return `<div id="c2-qa" class="${C2.qaAbierto ? 'open' : ''}">
      ${C2.qaAbierto ? `<div class="c2-qa-menu">${ops.map((o, i) => `${i && ops[i - 1][4] !== o[4] ? '<div class="c2-qa-sep"></div>' : ''}<button onclick="C2.qaIr('${o[0]}')"><span class="ic">${o[1]}</span><span><b>${o[2]}</b><small>${o[3]}</small></span></button>`).join('')}</div>` : ''}
      <button class="c2-qa-btn" onclick="C2.qaToggle()" title="Cargar algo nuevo">${C2.qaAbierto ? '✕ Cerrar' : '＋ Cargar'}</button></div>`;
  }
  C2.qaToggle = function () { C2.qaAbierto = !C2.qaAbierto; C2.render(); };
  C2.qaIr = function (k) {
    const o = QA.find(x => x[0] === k); if (!o) return;
    C2.qaAbierto = false;
    if (o[4] === 'gastos') C2.gastTab = k === 'oficina' ? 'oficina' : 'movimientos';
    if (o[4] === 'socios') C2.sgTab = 'gastos';
    if (o[4] === 'caja') C2.cajaTab = 'movimientos';
    C2.ir(o[4]);
    if (!C2.puedeEscribir()) { toast('Con tu usuario no podés cargar en esta sección', 'warn'); return; }
    o[5]();
  };
  document.addEventListener('click', e => { if (!C2.qaAbierto || !e.target.isConnected) return; const q = document.getElementById('c2-qa'); if (q && !q.contains(e.target)) { C2.qaAbierto = false; C2.render(); } });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && C2.qaAbierto) { C2.qaAbierto = false; C2.render(); } });

  // ── LISTA ──
  // v3.9.134: Abonada = todo pagado y cobrado (estado Cerrada).
  // v3.9.135: pestañas ⏳ Pendientes (la principal) · ✅ Abonadas · 📊 Gráficos (interactivo: métrica, período, series, mes elegido, "qué falta").
  C2.liqTab = 'pend';
  C2.lg = { met: 'gan', n: 12, ab: true, pe: true, sel: null };
  const liqAbonada = x => estadoOp(x)[0] === 'Cerrada';
  const LIQ_FALTA = [['agencia', 'Pagar a agencias'], ['retrib', 'Cobrar retribución del banco'], ['gestor', 'Pagar a gestores'], ['comercial', 'Pagar comisión comercial'], ['extras', 'Pagar extras']];
  function liqFalta(x) {
    return { agencia: x.agenciaPagada ? 0 : Math.max(x.aLiquidar, 0), retrib: retribOk(x) ? 0 : x.it.retrib.valor, gestor: gestorOk(x) ? 0 : x.it.gest.valor + x.gestoria,
      comercial: comercialOk(x) ? 0 : x.comCom, extras: extrasOk(x) ? 0 : x.extras };
  }
  function liqFaltaTot(ops) {
    const F = {}, N = {}; LIQ_FALTA.forEach(([c]) => { F[c] = 0; N[c] = 0; });
    ops.filter(x => !liqAbonada(x)).forEach(x => { const f = liqFalta(x); LIQ_FALTA.forEach(([c]) => { if (f[c] > 0.5) { F[c] += f[c]; N[c]++; } }); });
    return { F, N };
  }
  const nomMesC = ym => { const t = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); };
  const LG_MET = { gan: ['Ganancia', x => x.ganancia], vol: ['Volumen', x => x.I], cant: ['Cantidad', () => 1] };
  const lgFmt = (met, v) => met === 'cant' ? String(Math.round(v)) : $(v);
  const lgCorto = (met, v) => met === 'cant' ? String(Math.round(v)) : Math.abs(v) >= 1e6 ? (v / 1e6).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + ' M' : Math.round(v / 1e3).toLocaleString('es-AR') + ' mil';
  function lgDatos(todas) {
    const L = C2.lg, fn = LG_MET[L.met][1], porM = {};
    todas.forEach(x => { const m = String(x.fechaLiq || '').slice(0, 7); if (!m) return; const o = porM[m] = porM[m] || { a: 0, p: 0, na: 0, np: 0 }; const v = fn(x) || 0; if (liqAbonada(x)) { o.a += v; o.na++; } else { o.p += v; o.np++; } });
    let ms = Object.keys(porM).sort(); if (L.n) ms = ms.slice(-L.n);
    return { porM, ms };
  }
  C2.lgSet = function (k, v) { C2.lg[k] = v; if (k !== 'sel') C2.lg.sel = C2.lg.sel; C2.render(); };
  C2.lgElegir = function (m) { C2.lg.sel = C2.lg.sel === m ? null : m; C2.render(); try { if (C2.lg.sel) document.getElementById('c2-lg-det').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (e) {} };
  C2.lgHover = function (m) {
    const b = document.getElementById('c2-lg-info'); if (!b) return;
    const D = C2._lgD; if (!D || !m || !D.porM[m]) { b.innerHTML = b.dataset.def || ''; return; }
    const o = D.porM[m], met = C2.lg.met;
    b.innerHTML = `<b>${nomMesC(m)}</b> · <span style="color:#16a34a">● Abonadas ${o.na} · ${lgFmt(met, o.a)}</span> · <span style="color:#d97706">● Pendientes ${o.np} · ${lgFmt(met, o.p)}</span> · <b>Total ${lgFmt(met, o.a + o.p)}</b> <span class="c2-f">· clic para ver las operaciones</span>`;
  };
  C2.liqIrFalta = function (c) { C2.liqTab = 'pend'; C2.filtro.falta = C2.filtro.falta === c ? '' : c; C2.render(); };
  function liqGraficos(todas) {
    const L = C2.lg, D = lgDatos(todas); C2._lgD = D;
    const { porM, ms } = D, met = L.met;
    const seg = (k, opts) => `<div class="c2-seg">${opts.map(([v, t]) => `<button class="${String(L[k]) === String(v) ? 'on' : ''}" onclick="C2.lgSet('${k}',${typeof v === 'number' ? v : `'${v}'`})">${t}</button>`).join('')}</div>`;
    const ctrl = `<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:10px">
        ${seg('met', [['gan', 'Ganancia'], ['vol', 'Volumen'], ['cant', 'Cantidad']])}
        ${seg('n', [[6, '6 meses'], [12, '12 meses'], [24, '24 meses'], [0, 'Todo']])}
        <label class="c2-lgk"><input type="checkbox"${L.ab ? ' checked' : ''} onchange="C2.lgSet('ab',this.checked)"><i style="background:#16a34a"></i> Abonadas</label>
        <label class="c2-lgk"><input type="checkbox"${L.pe ? ' checked' : ''} onchange="C2.lgSet('pe',this.checked)"><i style="background:#f59e0b"></i> Pendientes</label>
      </div>`;
    let svg = '<div class="c2-empty">No hay operaciones con fecha de Liquidado.</div>';
    const tot = { a: 0, p: 0, na: 0, np: 0 }; ms.forEach(m => { const o = porM[m]; tot.a += o.a; tot.p += o.p; tot.na += o.na; tot.np += o.np; });
    if (ms.length) {
      const val = o => (L.ab ? Math.max(o.a, 0) : 0) + (L.pe ? Math.max(o.p, 0) : 0);
      const max = Math.max(1, ...ms.map(m => val(porM[m])));
      const W = 760, H = 230, top = 20, bot = 36, paso = (W - 20) / ms.length, bw = Math.max(6, Math.min(42, paso - 8));
      const y = v => top + (H - top - bot) * (1 - Math.max(v, 0) / max);
      const MC = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
      const guias = [0.25, 0.5, 0.75, 1].map(f => `<line x1="6" x2="${W - 6}" y1="${y(max * f)}" y2="${y(max * f)}" stroke="#f1f5f9"/><text x="${W - 6}" y="${y(max * f) - 3}" text-anchor="end" font-size="9" fill="#94a3b8">${lgCorto(met, max * f)}</text>`).join('');
      const barras = ms.map((m, i) => {
        const o = porM[m], x0 = 10 + i * paso + (paso - bw) / 2, va = L.ab ? Math.max(o.a, 0) : 0, vp = L.pe ? Math.max(o.p, 0) : 0;
        const ya = y(va), yp = y(va + vp), sel = L.sel === m, dim = L.sel && !sel ? ' opacity=".45"' : '';
        return `<g class="c2-lgb" onmouseenter="C2.lgHover('${m}')" onmouseleave="C2.lgHover()" onclick="C2.lgElegir('${m}')"${dim}>
          <rect x="${10 + i * paso}" y="${top}" width="${paso}" height="${H - top - bot}" fill="${sel ? '#eff6ff' : 'transparent'}"/>
          ${va ? `<rect x="${x0}" y="${ya}" width="${bw}" height="${Math.max(H - bot - ya, 0)}" rx="3" fill="#16a34a"/>` : ''}
          ${vp ? `<rect x="${x0}" y="${yp}" width="${bw}" height="${Math.max(ya - yp, 0)}" rx="3" fill="#f59e0b"/>` : ''}
          ${va + vp ? `<text x="${x0 + bw / 2}" y="${yp - 5}" text-anchor="middle" font-size="10" fill="#334155" font-weight="700">${lgCorto(met, va + vp)}</text>` : ''}
          <text x="${x0 + bw / 2}" y="${H - bot + 14}" text-anchor="middle" font-size="10.5" fill="${sel ? '#1d4ed8' : '#64748b'}" font-weight="${sel ? 800 : 400}">${MC[Number(m.slice(5)) - 1]}</text>
          <text x="${x0 + bw / 2}" y="${H - bot + 26}" text-anchor="middle" font-size="9" fill="#94a3b8">${m.slice(2, 4)}</text></g>`;
      }).join('');
      svg = `<svg viewBox="0 0 ${W} ${H}" style="width:100%;height:auto;display:block">${guias}<line x1="6" x2="${W - 6}" y1="${H - bot}" y2="${H - bot}" stroke="#cbd5e1"/>${barras}</svg>`;
    }
    const def = `Período: <span style="color:#16a34a">● Abonadas ${tot.na} · ${lgFmt(met, tot.a)}</span> · <span style="color:#d97706">● Pendientes ${tot.np} · ${lgFmt(met, tot.p)}</span> <span class="c2-f">· pasá el mouse por un mes, clic para ver sus operaciones</span>`;
    const { F, N } = liqFaltaTot(todas), fmax = Math.max(1, ...Object.values(F));
    const falta = LIQ_FALTA.filter(([c]) => N[c]).map(([c, t]) => `<div class="c2-lf click" onclick="C2.liqIrFalta('${c}')" title="Ver estas operaciones en Pendientes"><div class="t">${t} <span>×${N[c]}</span> <span style="float:right;color:var(--c2-acc)">ver ›</span></div><div class="b"><i style="width:${Math.max(3, F[c] / fmax * 100)}%;background:${c === 'retrib' ? '#2563eb' : '#f59e0b'}"></i></div><div class="v">${$(F[c])}</div></div>`).join('');
    // detalle del mes elegido
    let det = '';
    if (L.sel) {
      const l = todas.filter(x => String(x.fechaLiq || '').slice(0, 7) === L.sel).sort((a, b) => liqAbonada(a) - liqAbonada(b) || String(b.fechaLiq).localeCompare(String(a.fechaLiq)));
      det = `<div class="c2-card" id="c2-lg-det"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px"><h3 style="margin:0">${nomMesC(L.sel)} · ${l.length} operaci${l.length === 1 ? 'ón' : 'ones'}</h3><button class="c2-btn" onclick="C2.lgElegir('${L.sel}')">✕ Cerrar</button></div>
        <div style="overflow-x:auto;margin-top:10px"><table class="c2-t"><thead><tr><th>Liquidado</th><th>Cliente</th><th>Banco</th><th>Agencia</th><th class="n">Importe</th><th class="n">Ganancia</th><th>Estado</th></tr></thead><tbody>
        ${l.map(x => { const [et, col] = estadoOp(x); return `<tr class="click" onclick="C2.ir('liquidacion','${esc(x.r.id)}')"><td>${fD(x.fechaLiq)}</td><td style="font-weight:700">${esc(x.r.nombrecliente || '—')}</td><td>${colorBanco(x.banco)}</td><td>${esc(x.r.concesionaria || '—')}</td><td class="n">${$(x.I)}</td><td class="n" style="font-weight:700">${$(x.ganancia)}</td><td><span class="c2-b ${col}">${et}</span></td></tr>`; }).join('')}
        <tr class="tot"><td colspan="4">Total</td><td class="n">${$(l.reduce((s, x) => s + x.I, 0))}</td><td class="n">${$(l.reduce((s, x) => s + x.ganancia, 0))}</td><td></td></tr></tbody></table></div></div>`;
    }
    const f = C2.filtro, filt = f.desde || f.hasta || f.q;
    return `<div class="c2-card c2-lg">
      <div><h3 style="margin:0 0 2px">${LG_MET[met][0]} por mes</h3><div class="c2-sub" style="margin:0 0 10px">por fecha de Liquidado${filt ? ' · <b>con los filtros de la lista</b>' : ''}</div>
        ${ctrl}${svg}<div id="c2-lg-info" class="c2-lgi" data-def="${esc(def)}">${def}</div></div>
      <div><h3 style="margin:0 0 2px">Qué falta</h3><div class="c2-sub" style="margin:0 0 10px">de las pendientes · clic para verlas</div>${falta || '<div class="c2-f" style="padding:10px 0">✅ No falta pagar ni cobrar nada.</div>'}</div>
    </div>${det}`;
  }

  function vistaLista() {
    const f = C2.filtro;
    const todas = C2.operaciones();
    const nAb = todas.filter(liqAbonada).length, nPe = todas.length - nAb;
    const fal = C2.liqTab === 'pend' && f.falta ? f.falta : '';
    const ops = todas.filter(x => C2.liqTab === 'abon' ? liqAbonada(x) : !liqAbonada(x)).filter(x => !fal || liqFalta(x)[fal] > 0.5);
    const sum = k => ops.reduce((s, x) => s + (x[k] || 0), 0);
    const filas = ops.map(x => {
      const [et, col] = estadoOp(x);
      const aj = Object.values(x.it).some(i => i.ajuste);
      return `<tr class="click" onclick="C2.ir('liquidacion','${esc(x.r.id)}')">
        <td style="white-space:nowrap">${fD(x.fechaLiq)}${x.fLiqEstimada ? ' <span class="c2-aj" title="No tiene fecha de Liquidado: se usa la de Pagado">estimada</span>' : ''}</td>
        <td style="font-weight:700">${esc(x.r.nombrecliente || '—')}</td>
        <td>${colorBanco(x.banco)}</td>
        <td>${esc(x.r.concesionaria || '—')}</td>
        <td>${esc(x.r.gestorAsignado || '—')}</td>
        <td class="n">${$(x.I)}</td>
        <td class="n">${$(x.aLiquidar)}</td>
        <td class="n" style="font-weight:700">${$(x.ganancia)}${aj ? '<span class="c2-aj">ajuste</span>' : ''}</td>
        <td style="white-space:nowrap"><span class="c2-b ${col}">${et}</span>${et === 'Esperando retribución' && C2.puedeEscribir() && C2.caja.ok && x.retribFac ? ` <span class="c2-b gy" title="Facturada: se cobra desde Cobrar y pagar → Retribuciones">🧾 ${esc(x.retribFac.f.numero)}</span>` : et === 'Esperando retribución' && C2.puedeEscribir() && C2.caja.ok && C2.rf.ok && rfBancos().includes(x.banco) ? ` <button class="c2-btn pri" style="padding:2px 9px" title="Factura del mes al banco (4 % + IVA)" onclick="event.stopPropagation();C2.rfFacturar('${esc(x.banco)}','${String(x.fechaLiq).slice(0, 7)}')">🧾 Facturar</button>` : et === 'Esperando retribución' && C2.puedeEscribir() && C2.caja.ok ? ` <button class="c2-btn pri" style="padding:2px 9px" title="El banco pagó la retribución: registra el cobro en Caja" onclick="event.stopPropagation();C2.abrirPago('${esc(x.r.id)}','retribucion')">💰 Pagado</button>` : ''}</td>
      </tr>`;
    }).join('');
    return `
      ${kicker()}
      <div class="c2-h1">Liquidación por operación</div>
      <div class="c2-sub">${f.alcance === 'avanza' ? 'Todas las solicitudes en AVANZA' : 'Créditos en estado Liquidado o Pagado (Prendas → Crédito)'} · Fechas = fecha de Liquidado</div>
      <div class="c2-tabs"><button class="${C2.liqTab === 'pend' ? 'on' : ''}" onclick="C2.liqTab='pend';C2.render()">⏳ Pendientes <b>${nPe}</b></button><button class="${C2.liqTab === 'abon' ? 'on' : ''}" onclick="C2.liqTab='abon';C2.render()">✅ Abonadas <b>${nAb}</b></button><button class="${C2.liqTab === 'graf' ? 'on' : ''}" onclick="C2.liqTab='graf';C2.render()">📊 Gráficos</button></div>
      ${C2.liqTab === 'graf' ? liqGraficos(todas) : `
      <div class="c2-sub" style="margin:-6px 0 10px">${C2.liqTab === 'abon' ? 'Ya se pagó la agencia, el gestor, la comisión y los extras, y se cobró la retribución del banco.' : 'Les falta pagar o cobrar algo: la columna Estado dice qué. Tocá un recuadro de abajo para ver solo esas.'}</div>
      ${C2.liqTab === 'pend' ? (() => { const { F, N } = liqFaltaTot(todas); const l = LIQ_FALTA.filter(([c]) => N[c]); return l.length ? `<div class="c2-ctas">${l.map(([c, t]) => `<div class="c2-cta${fal === c ? ' on' : ''}" onclick="C2.liqIrFalta('${c}')"><div class="l">${t} <span class="c2-f" style="font-size:var(--c2-fs-xs)">×${N[c]}</span></div><div class="v" style="font-size:var(--c2-fs-xl)">${$(F[c])}</div></div>`).join('')}</div>` : ''; })() : ''}
      <div class="c2-kpis">
        <div class="c2-kpi"><div class="l">Operaciones</div><div class="v">${ops.length}</div></div>
        <div class="c2-kpi"><div class="l">Volumen</div><div class="v">${$(sum('I'))}</div></div>
        <div class="c2-kpi"><div class="l">A liquidar agencias</div><div class="v">${$(sum('aLiquidar'))}</div></div>
        <div class="c2-kpi"><div class="l">Ganancia devengada</div><div class="v pos">${$(sum('ganancia'))}</div></div>
        <div class="c2-kpi"><div class="l">Ganancia cobrada</div><div class="v">${$(sum('gananciaCobrada'))}</div></div>
      </div>
      <div class="c2-card">
        <div class="c2-fil" style="margin-top:0">
          <select onchange="C2.filtro.alcance=this.value;C2.render()">
            <option value="liquidadas"${f.alcance === 'liquidadas' ? ' selected' : ''}>Liquidadas (Liquidado / Pagado)</option>
            <option value="avanza"${f.alcance === 'avanza' ? ' selected' : ''}>Todas en AVANZA</option>
          </select>
          <span class="c2-kick">Liquidado desde</span><input type="date" value="${f.desde}" onchange="C2.filtro.desde=this.value;C2.render()">
          <span class="c2-kick">hasta</span><input type="date" value="${f.hasta}" onchange="C2.filtro.hasta=this.value;C2.render()">
          <input id="c2-q" placeholder="🔍 Cliente, banco, DNI, agencia, gestor…" value="${esc(f.q)}" oninput="C2.filtro.q=this.value;clearTimeout(C2._t);C2._t=setTimeout(()=>{C2.render();const i=document.getElementById('c2-q');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)" style="min-width:240px">
          <button class="c2-btn" onclick="C2.filtro={alcance:C2.filtro.alcance,desde:'',hasta:'',q:'',falta:''};C2.render()">✕ Limpiar</button>
        </div>
        <div style="overflow-x:auto">
        ${ops.length ? `<table class="c2-t ancha"><thead><tr><th>Liquidado</th><th>Cliente</th><th>Banco</th><th>Agencia</th><th>Gestor</th><th class="n">Importe</th><th class="n">A liquidar agencia</th><th class="n">Ganancia</th><th>Estado</th></tr></thead><tbody>${filas}
          <tr class="tot"><td colspan="5">Total (${ops.length} operaci${ops.length !== 1 ? 'ones' : 'ón'})</td><td class="n">${$(sum('I'))}</td><td class="n">${$(sum('aLiquidar'))}</td><td class="n">${$(sum('ganancia'))}</td><td></td></tr></tbody></table>`
        : `<div class="c2-empty">${fal ? 'No hay pendientes para «' + (LIQ_FALTA.find(z => z[0] === fal) || [, ''])[1] + '» con estos filtros.' : todas.length && !(f.desde || f.hasta || f.q) ? (C2.liqTab === 'abon' ? 'Todavía no hay operaciones abonadas del todo.' : '✅ No hay operaciones pendientes.') : 'No hay operaciones con estos filtros.'}${f.desde || f.hasta || f.q ? `<br><a href="#" onclick="C2.filtro={alcance:C2.filtro.alcance,desde:'',hasta:'',q:''};C2.render();return false">✕ Limpiar filtros</a>` : ''}${f.alcance === 'liquidadas' ? '<br><small>Las operaciones entran cuando el crédito pasa a <b>Liquidado</b> en Prendas → Editar → Crédito.</small>' : ''}</div>`}
        </div>
      </div>`}`;
  }

  // ── DETALLE DE UNA OPERACIÓN ──
  function vistaOperacion(id) {
    const r = (RECORDS || []).find(x => String(x.id) === String(id));
    if (!r) return `<div class="c2-card c2-empty">No se encontró la operación. <button class="c2-btn" onclick="C2.ir('liquidacion')">← Volver</button></div>`;
    const x = C2.calc(r);
    const [et, col] = estadoOp(x);
    const aj = i => i.ajuste ? `<span class="c2-aj" title="${esc('Ajustado por ' + (i.info && i.info.usuario || '—') + (i.info && i.info.motivo ? ': ' + i.info.motivo : ''))}">ajuste</span>` : '';
    const ajF = i => i.ajuste ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">calculado ${$(i.calc)}</div>` : '';
    const puedeAj = C2.puedeEscribir() && C2.ajOk;
    const ed = campo => puedeAj ? `<button class="c2-ed" title="Editar" onclick="C2.abrirAjuste('${esc(r.id)}','${campo}')">✏️</button>` : '';
    const ganVieja = x.vieja && x.vieja.gan !== null && Math.abs(x.vieja.gan - x.ganancia) > 1 ? x.vieja.gan : null;
    const sw = (campo, si, tit) => `<span class="c2-sw${puedeAj ? '' : ' ro'}"${puedeAj ? ` onclick="C2.toggleAplica('${esc(r.id)}','${campo}')" title="${tit}"` : ''}><b class="${si ? 'on' : ''}">SÍ</b><b class="${si ? '' : 'on no'}">NO</b></span>`;
    const swGest = sw('gest_aplica', x.aplicaGest, '¿Lleva comisión gestor?');
    const swRetrib = sw('retrib_aplica', x.aplicaRetrib, '¿Corresponde retribución del banco?');
    const swImp = sw('imp_aplica', x.aplicaImp, '¿Corresponde impuesto al crédito?');
    const swFinso = sw('finso_aplica', x.finso, '¿Va por Finso?');   // v3.9.215
    const dRet = dias(x.fechaLiq);
    const paso = (ok, titulo, sub, pend, extra) => `<li><span class="c2-dot" style="background:${ok ? 'var(--c2-pos)' : pend ? 'var(--c2-acc)' : 'var(--c2-gris2)'}"></span><div><div style="font-weight:700">${titulo}</div><div style="font-size:var(--c2-fs-sm);color:var(--muted)">${sub}</div>${extra || ''}</div></li>`;
    const liqVieja = x.fechaLiq && String(x.fechaLiq).slice(0, 10) < arranque() && !movsOp(x.r.id, 'liquidacion').length;
    const extraLiq = !C2.caja.ok ? '' : liqVieja ? '<div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:3px;color:var(--c2-gris2)">anterior al arranque de Caja (' + fD(arranque()) + ')</div>' : C2.pasoCaja(x, 'liquidacion', false);
    const sinCont = !x.c;
    return `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div>
          <div class="c2-kick"><a href="#" onclick="C2.ir('liquidacion');return false" style="color:inherit">← Liquidación por operación</a></div>
          <div class="c2-h1">${esc(r.nombrecliente || '—')} · ${esc(bancoDisplay(x.banco))}</div>
          <div class="c2-sub">Solicitud del ${fD(r.fecha)} · ${esc(r.concesionaria || '—')} · Gestor: ${esc(r.gestorAsignado || '—')}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
            <span class="c2-b ${col}">Estado: ${et}</span>
            <span class="c2-b ${x.agenciaPagada ? 'gr' : 'am'}">${x.agenciaPagada ? 'Agencia pagada' : 'Agencia pendiente'}</span>
            <span class="c2-b ${gestorOk(x) ? 'gr' : 'am'}">${x.gestorPagado ? 'Gestor pagado' : gestorOk(x) ? 'Sin pago a gestor' : 'Gestor pendiente'}</span>
            <span class="c2-b gy">Crédito: ${esc(r.creditoEstado || '—')}</span>
          </div>
        </div>
        <div style="display:flex;gap:10px">
          ${typeof editRec === 'function' && (typeof canEdit !== 'function' || canEdit()) ? `<button class="c2-btn" onclick="C2.verSolicitud('${esc(r.id)}')">Ver solicitud</button>` : ''}
        </div>
      </div>
      ${sinCont ? `<div class="c2-note" style="margin-top:14px;background:var(--c2-pend-bg)">Esta operación todavía no tiene fila en Contabilidad: todo lo que ves es calculado con los porcentajes de Parámetros.</div>` : ''}
      <div class="c2-grid2" style="margin-top:16px">
        <div>
          <div class="c2-card">
            <h3>1 · Cuánto se le transfiere a la agencia</h3>
            <div class="c2-sub">Se calcula con los % de Parámetros. Si un valor se corrige a mano con ✏️ queda marcado como <span class="c2-aj" style="margin:0">ajuste</span></div>
            <table class="c2-t" style="margin-top:10px"><thead><tr><th>Concepto</th><th>Fórmula</th><th class="n">Monto</th><th style="width:34px"></th></tr></thead><tbody>
              <tr><td>Importe del crédito (I)</td><td class="c2-f">dato de la solicitud</td><td class="n">${$(x.I)}</td><td></td></tr>
              <tr><td>Comisión bruta ${aj(x.it.bruta)}</td><td class="c2-f">I × ${pct(x.p.bruta)} (${esc(bancoDisplay(x.banco))})</td><td class="n">${$(x.it.bruta.valor)}${ajF(x.it.bruta)}</td><td>${ed('bruta')}</td></tr>
              <tr><td>Impuesto al crédito ${swImp} ${aj(x.it.imp)}</td><td class="c2-f">${x.aplicaImp ? 'I × ' + pct(x.p.imp) : 'no corresponde'}</td><td class="n ${x.it.imp.valor ? 'neg' : ''}">${$(-x.it.imp.valor)}${ajF(x.it.imp)}</td><td>${x.aplicaImp ? ed('imp') : ''}</td></tr>
              ${C2.finso.bancos.includes(x.banco) ? `<tr><td>Va por Finso ${swFinso}</td><td class="c2-f" colspan="3">${x.finso ? 'a Caja entra solo la comisión; la agencia la paga Finso' : 'pasó por la cuenta: entra el crédito y se paga la agencia desde Caja'}</td></tr>` : ''}
              <tr><td>Comisión LUKAYA</td><td class="c2-f">bruta − imp. crédito</td><td class="n">${$(x.it.comLuk.valor)}</td><td>${ed('comLuk')}</td></tr>
              <tr><td>Gastos de gestoría ${aj(x.it.gestoria)}</td><td class="c2-f">dato cargado</td><td class="n">${$(x.gestoria)}${ajF(x.it.gestoria)}</td><td>${ed('gestoria')}</td></tr>
              <tr class="tot"><td>A liquidar a la agencia</td><td class="c2-f">I − bruta − gestoría</td><td class="n">${$(x.aLiquidar)}</td><td>${ed('aLiq')}</td></tr>
            </tbody></table>
          </div>
          <div class="c2-card">
            <h3>2 · Cuánto gana LUKAYA en esta operación</h3>
            <div class="c2-sub">La ganancia nunca se escribe a mano: siempre sale de esta suma</div>
            <table class="c2-t" style="margin-top:10px"><thead><tr><th>Concepto</th><th>Fórmula</th><th class="n">Monto</th><th style="width:34px"></th></tr></thead><tbody>
              <tr><td>Comisión LUKAYA</td><td class="c2-f">de la sección 1</td><td class="n">${$(x.it.comLuk.valor)}</td><td></td></tr>
              <tr><td>Retribución banco ${swRetrib} ${aj(x.it.retrib)}</td><td class="c2-f">${x.aplicaRetrib ? 'I × ' + pct(x.p.retrib) : 'no corresponde'}</td><td class="n ${x.it.retrib.valor ? 'pos' : ''}">${x.it.retrib.valor ? '+' : ''}${$(x.it.retrib.valor)}${ajF(x.it.retrib)}</td><td>${x.aplicaRetrib ? ed('retrib') : ''}</td></tr>
              <tr><td>Comisión gestor ${swGest} ${aj(x.it.gest)}</td><td class="c2-f">${x.aplicaGest ? 'I × ' + pct(x.p.gest) : 'no lleva comisión'}</td><td class="n ${x.it.gest.valor ? 'neg' : ''}">${$(-x.it.gest.valor)}${ajF(x.it.gest)}</td><td>${x.aplicaGest ? ed('gest') : ''}</td></tr>
              <tr><td>Comisión comercial / operativa ${aj(x.it.comCom)}</td><td class="c2-f">dato cargado</td><td class="n ${x.comCom ? 'neg' : ''}">${$(-x.comCom)}${ajF(x.it.comCom)}</td><td>${ed('comcom')}</td></tr>
              <tr><td>Pagos extras ${aj(x.it.extras)}</td><td class="c2-f">dato cargado</td><td class="n ${x.extras ? 'neg' : ''}">${$(-x.extras)}${ajF(x.it.extras)}</td><td>${ed('extras')}</td></tr>
              <tr class="tot"><td>Ganancia devengada</td><td class="c2-f">suma de arriba</td><td class="n">${$(x.ganancia)}</td><td></td></tr>
              <tr><td>Ganancia cobrada</td><td class="c2-f">${!x.aplicaRetrib ? 'sin retribución (no corresponde)' : x.retribCobrada ? 'retribución ya cobrada' : 'sin retribución hasta que pague el banco'}</td><td class="n">${$(x.gananciaCobrada)}</td><td></td></tr>
            </tbody></table>
            ${ganVieja !== null ? `<div class="c2-note" style="margin-top:10px;background:var(--c2-info-bg)">En la Contabilidad vieja esta operación tiene ganancia <b>${$(ganVieja)}</b> (guardada con otros valores). Acá se usa la calculada. Ver Controles.</div>` : ''}
            ${!C2.ajOk && C2.puedeEscribir() ? '<div class="c2-note" style="margin-top:10px;background:var(--c2-pend-bg)">Para poder editar montos hay que correr <b>c2_ajustes.sql</b> en Supabase.</div>' : ''}
          </div>
        </div>
        <div>
        <div class="c2-card">
          <h3>Recorrido del dinero</h3>
          <ul class="c2-tl">
            ${paso(!!x.fechaLiq, 'Liquidada por el banco', x.fechaLiq ? fD(x.fechaLiq) + (x.fLiqEstimada ? ' (estimada: fecha de Pagado)' : '') : 'Sin fecha de Liquidado', !x.fechaLiq, extraLiq)}
            ${paso(x.agenciaPagada, 'Agencia pagada · ' + esc(r.concesionaria || '—'), x.agenciaPagada ? fD(x.fechaAgencia) : 'Pendiente · ' + $(x.aLiquidar), !x.agenciaPagada, C2.pasoCaja(x, 'agencia', x.agenciaPagada))}
            ${!x.retribCobrada && retribOk(x) ? ''
              : paso(x.retribCobrada, 'Retribución del banco', x.retribCobrada ? 'Cobrada ' + fD(x.fechaRetrib) + (x.retribFac ? ' · factura ' + esc(x.retribFac.f.numero) : '') : (x.retribFac ? 'Facturada (' + esc(x.retribFac.f.numero) + ' del ' + fD(x.retribFac.f.fecha) + '), sin cobrar' : 'Pendiente') + (dRet !== null ? ' · hace ' + dRet + ' días' : '') + ' · ' + $(x.it.retrib.valor) + ' + IVA', !x.retribCobrada,
                  x.retribFac ? `<div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:3px"><a href="#" onclick="${rfIr()};return false">ver la factura ›</a></div>`
                  : !x.retribCobrada && C2.rf.ok && rfBancos().includes(x.banco) && C2.puedeEscribir() && C2.caja.ok ? `<button class="c2-btn pri" style="padding:4px 10px;font-size:var(--c2-fs-sm);margin-top:6px" onclick="C2.rfFacturar('${esc(x.banco)}','${String(x.fechaLiq).slice(0, 7)}')">🧾 Facturar ${esc(nomMes(String(x.fechaLiq).slice(0, 7)))}</button>`
                  : C2.pasoCaja(x, 'retribucion', x.retribCobrada))}
            ${!x.gestorPagado && gestorOk(x) ? ''
              : paso(x.gestorPagado, 'Comisión y gastos al gestor · ' + esc(r.gestorAsignado || '—'), x.gestorPagado ? fD(x.fechaGestor) : 'Pendiente · ' + $(x.it.gest.valor + x.gestoria), !x.gestorPagado, C2.pasoCaja(x, 'gestor', x.gestorPagado))}
            ${x.comCom > 0 && C2.caja.ok && x.finso ? paso(true, 'Comisión comercial / operativa', 'Descontada por Finso de la comisión · ' + $(x.comCom), false, '') : x.comCom > 0 && C2.caja.ok && (x.comercialPagado || !comercialAntes(x)) ? paso(x.comercialPagado, 'Comisión comercial / operativa', x.comercialPagado ? fD(movsOp(x.r.id, 'comercial')[0].fecha) : 'Pendiente · ' + $(x.comCom), !x.comercialPagado, C2.pasoCaja(x, 'comercial', false)) : ''}
            ${x.extras > 0 && C2.caja.ok && (x.extrasPagado || !comercialAntes(x)) ? paso(x.extrasPagado, 'Pagos extras', x.extrasPagado ? fD(movsOp(x.r.id, 'extras')[0].fecha) : 'Pendiente · ' + $(x.extras), !x.extrasPagado, C2.pasoCaja(x, 'extras', false)) : ''}
            ${paso(x.agenciaPagada && retribOk(x) && gestorOk(x) && comercialOk(x) && extrasOk(x), 'Cerrada', 'Cuando todo lo anterior esté hecho', false)}
          </ul>
          <div class="c2-note">${C2.caja.ok ? 'Al registrar un pago o cobro acá se crea el movimiento en Caja y bancos y se tilda también en la Contabilidad vieja.' : 'Caja y bancos no está disponible: los pagos se siguen registrando en la Contabilidad vieja.'}</div>
        </div>
        ${C2.movsOperacionHTML(x)}
        ${C2.feBloque('solicitud', r.id, 0)}
        </div>
      </div>`;
  }

  // ── PARÁMETROS ──
  function vistaParametros() {
    const bancos = [...new Set((RECORDS || []).map(bancoOperacion).filter(Boolean))].sort();
    const filas = bancos.map(b => {
      const e = C2.coefBanco.find(c => String(c.banco || '').toUpperCase().trim() === b);
      return `<tr><td>${colorBanco(b)}</td><td class="n">${pct(pctBruta(b))}</td><td>${e ? '<span class="c2-b bl">propio del banco</span>' : '<span class="c2-b gy">general</span>'}</td></tr>`;
    }).join('');
    return `
      ${kicker()}
      <div class="c2-h1">Parámetros</div>
      <div class="c2-sub">Porcentajes que se usan en los cálculos.${ME && ME.rol === 'admin' ? ' Se cambian en ⚙️ Coeficientes y cupos.' : ' Solo los administradores los pueden cambiar.'}</div>
      ${ME && ME.rol === 'admin' ? `<div style="margin-top:10px"><button class="c2-btn pri" onclick="showV('coeficientes')">⚙️ Coeficientes y cupos</button></div>` : ''}
      <div class="c2-card" style="margin-top:16px">
        <h3>Generales</h3>
        <table class="c2-t" style="margin-top:8px"><tbody>
          <tr><td>Comisión bruta (si el banco no tiene uno propio)</td><td class="n">${pct(C2.coef.comLukaya)}</td></tr>
          <tr><td>Impuesto al crédito <span class="c2-b gy" style="font-size:var(--c2-fs-xs);padding:1px 6px">fijo</span></td><td class="n">${pct(IMP_CREDITO_PCT)}</td></tr>
          <tr><td>Retribución banco</td><td class="n">${pct(C2.coef.retribBanco)}</td></tr>
          <tr><td>Bancos que pagan retribución <span class="c2-b gy" style="font-size:var(--c2-fs-xs);padding:1px 6px">se factura + IVA</span></td><td class="n">${esc(rfBancos().map(bancoDisplay).join(', '))}${C2.puedeEscribir() && C2.rf.ok ? ` · <a href="#" onclick="C2.rfEditBancos();return false">cambiar</a>` : ''}</td></tr>
          <tr><td>Comisión gestor</td><td class="n">${pct(C2.coef.comGestor)}</td></tr>
          <tr><td>IIBB (alícuota)</td><td class="n" style="color:var(--muted)">etapa 5</td></tr>
        </tbody></table>
      </div>
      <div class="c2-card">
        <h3>Comisión bruta por banco</h3>
        <table class="c2-t" style="margin-top:8px"><thead><tr><th>Banco</th><th class="n">Comisión bruta</th><th>Origen</th></tr></thead><tbody>${filas || '<tr><td colspan="3" class="c2-empty">Sin bancos</td></tr>'}</tbody></table>
      </div>`;
  }

  // ── CONTROLES ──
  C2.controles = function () {
    const out = [];
    (RECORDS || []).forEach(r => {
      const liq = r.creditoEstado === 'Liquidado' || r.creditoEstado === 'Pagado';
      const av = String(r.estado || '').toUpperCase() === 'AVANZA';
      if (!liq && !av) return;
      const x = C2.calc(r);
      const probs = [];
      if (liq && !x.fechaLiq) probs.push(['re', 'Sin fecha de Liquidado ni de Pagado']);
      if (x.fLiqEstimada) probs.push(['bl', 'Sin fecha de Liquidado: se usa la de Pagado (' + fD(x.fechaLiq) + ')']);
      if (liq && !x.c) probs.push(['am', 'Sin fila en Contabilidad']);
      if (!x.I) probs.push(['re', 'Sin importe']);
      Object.keys(x.it).forEach(k => { const i = x.it[k]; if (i.ajuste) probs.push(['am', `Ajuste ${AJN[i.campo]}: ${$(i.valor)} (calculado ${$(i.calc)})`]); });
      if (!x.aplicaGest) probs.push(['gy', 'Sin comisión gestor']);
      if (!x.aplicaRetrib) probs.push(['gy', 'Sin retribución banco']);
      if (!x.aplicaImp) probs.push(['gy', 'Sin impuesto al crédito']);
      if (x.vieja) {
        const vv = [['comLuk', 'Com. LUKAYA', x.it.comLuk.valor], ['imp', 'Imp. crédito', x.it.imp.valor], ['retrib', 'Retribución', x.it.retrib.valor], ['gest', 'Com. gestor', x.it.gest.valor], ['aLiq', 'A liquidar', x.aLiquidar], ['gan', 'Ganancia', x.ganancia]];
        vv.forEach(([k, t, v]) => { const o = x.vieja[k]; if (o !== null && Math.abs(o - v) > 1) probs.push(['bl', `${t}: vieja ${$(o)} · C2 ${$(v)}`]); });
      }
      const bLegacy = String(r.banco || '').toUpperCase().trim();
      if (bLegacy && bLegacy !== x.banco) probs.push(['bl', `Banco de la solicitud ${bLegacy} ≠ banco en AVANZA ${x.banco}`]);
      if (probs.length) out.push({ x, probs, liq });
    });
    return out;
  };
  function vistaControles() {
    const f = C2.filtro;
    let lista = C2.controles();
    if (f.alcance !== 'avanza') lista = lista.filter(o => o.liq);
    const filas = lista.map(o => `<tr class="click" onclick="C2.ir('liquidacion','${esc(o.x.r.id)}')">
        <td style="font-weight:700;white-space:nowrap">${esc(o.x.r.nombrecliente || '—')}</td>
        <td>${colorBanco(o.x.banco)}</td>
        <td><span class="c2-b gy">${esc(o.x.r.creditoEstado || o.x.r.estado || '—')}</span></td>
        <td>${o.probs.map(p => `<span class="c2-b ${p[0]}" style="margin:2px 4px 2px 0">${esc(p[1])}</span>`).join('')}</td>
      </tr>`).join('');
    return `
      ${kicker()}
      <div class="c2-h1">Controles</div>
      <div class="c2-sub">En amarillo: ajustes manuales hechos acá. En azul: diferencias con lo guardado en la Contabilidad vieja (por ejemplo, operaciones guardadas con otro %).</div>
      <div class="c2-fil">
        <select onchange="C2.filtro.alcance=this.value;C2.render()">
          <option value="liquidadas"${f.alcance === 'liquidadas' ? ' selected' : ''}>Solo liquidadas</option>
          <option value="avanza"${f.alcance === 'avanza' ? ' selected' : ''}>Liquidadas + todas en AVANZA</option>
        </select>
        <span class="c2-kick">${lista.length} ${lista.length !== 1 ? 'operaciones' : 'operación'} con observaciones</span>
      </div>
      <div class="c2-card" style="overflow-x:auto">
        ${lista.length ? `<table class="c2-t ancha"><thead><tr><th>Cliente</th><th>Banco</th><th>Estado</th><th>Observaciones</th></tr></thead><tbody>${filas}</tbody></table>` : '<div class="c2-empty">✅ Sin diferencias</div>'}
      </div>`;
  }

  // Abre la solicitud en Comercializadora; al volver (o guardar) regresa a esta operación (ver showV en index)
  C2.verSolicitud = function (id) {
    window._volverC2 = id;
    editRec(id);
  };


  // ══════════════════════════════════════════════════════════════
  // ETAPA 2 — CAJA Y BANCOS (v3.9.38)
  // Tablas: c2_cuentas, c2_conceptos, c2_movimientos (ver c2_etapa2.sql)
  // Los movimientos nunca se borran: se anulan con motivo.
  // Pagos de una operación (agencia / retribución / gestor) también tildan la Contabilidad vieja.
  // ══════════════════════════════════════════════════════════════
  const FECHA_ARRANQUE = '2026-11-01';   // por defecto, si todavía no hay cuentas
  // v3.9.45: el arranque de Caja es la fecha de arranque MÁS ANTIGUA de las cuentas activas (editable en cada cuenta).
  // Si una cuenta arranca el 01/08 con su saldo a esa fecha, se pueden cargar operaciones desde el 01/08.
  const arranque = () => { const fs = C2.caja.cuentas.filter(c => c.activa && c.fecha_inicio).map(c => String(c.fecha_inicio).slice(0, 10)).sort(); return fs[0] || FECHA_ARRANQUE; };
  // pesos con centavos solo si los hay
  const $c = v => { v = Math.round((v || 0) * 100) / 100; const d = Math.abs(v % 1) > 0.004 ? 2 : 0; return (v < 0 ? '−$' : '$') + Math.abs(v).toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d }); };
  const _C2_ESCRIBEN = ['admin', 'claudionieva', 'malvarez'];   // v3.9.64: + malvarez (mismos permisos que admin en C2)
  const IMP_DET = 'Impuesto débitos/créditos · pago agencia';
  const IMP_DET_LIQ = 'Impuesto débitos/créditos · liquidación';
  // v3.9.49: bancos que debitan el impuesto (1,2 %) al LIQUIDAR en vez de al pagar a la agencia
  const IMP_EN_LIQ = ['COLUMBIA'];
  const impEnLiq = x => IMP_EN_LIQ.some(b => String(x.banco || '').toUpperCase().includes(b));
  // ¿en qué paso se registra el impuesto de esta operación?
  const vincImp = x => impEnLiq(x) ? 'liquidacion' : 'agencia';
  // movimiento de impuesto creado junto con un pago a agencia o un ingreso de liquidación (misma operación, fecha y cuenta)
  const impDePago = m => {
    const det = m.vinculo === 'agencia' ? IMP_DET : m.vinculo === 'liquidacion' ? IMP_DET_LIQ : null;
    if (!det) return null;
    return C2.caja.movs.find(i => !i.anulado && !i.vinculo && i.tipo === 'egreso' && String(i.solicitud_id) === String(m.solicitud_id) && String(i.fecha) === String(m.fecha) && String(i.cuenta_id) === String(m.cuenta_id) && i.detalle === det) || null;
  };
  C2.caja = { cuentas: [], conceptos: [], movs: [], gcat: [], gcatOk: false, cba: { ok: false, tram: [], con: [] }, ok: false, err: null };
  C2.cajaF = { cuenta: '', desde: '', hasta: '', concepto: '', q: '', anulados: false };
  C2.cajaTab = 'movimientos';
  // v3.9.48: orden de la tabla de movimientos (clic en el encabezado)
  C2.cajaOrden = { k: 'fecha', dir: 'desc' };
  C2.cajaOrdenar = function (k) {
    const o = C2.cajaOrden;
    if (o.k === k) o.dir = o.dir === 'asc' ? 'desc' : 'asc';
    else { o.k = k; o.dir = ['fecha', 'ingreso', 'egreso'].includes(k) ? 'desc' : 'asc'; }
    C2.render();
  };

  // ══ v3.9.157: FORMULARIOS Y ESCRIBANÍA ══
  // Formularios: costo = costo por unidad del pedido que llegó (form_costos); cobro = precio según producto y trámite donde se usó
  //   (form_precios, vale desde el mes indicado). Anulados: costo sin cobro.
  // Escribanía (Carnero / Gonzalo): cada envío (esc_envios, cargado desde la operación) × costo y cobro del acto (esc_precios, desde el mes).
  // La ganancia se suma UNA vez, en la línea "Formularios y escribanía" del Resumen; en cada operación se muestra el detalle (informativo).
  C2.fe = { ok: false, err: null, cargando: false, uni: [], ped: [], cos: {}, fp: [], escs: [], actos: [], ep: [], env: [], prods: [] };
  const FE_TIPOS = [['solicitud', 'Solicitud'], ['sociedad', 'Sociedad'], ['johndeere', 'John Deere'], ['copia', 'Copia registral'], ['empleado', 'Empleado de banco'], ['informe', 'Informe banco'], ['cancelacion', 'Cancelación de prenda'], ['restopais', 'Resto del País'], ['cordoba', 'Córdoba'], ['otro', 'Otro']];
  const feTipoNom = t => (FE_TIPOS.find(x => x[0] === t) || [, t || '—'])[1];
  async function cargarFE() {
    const F = C2.fe; if (F.cargando) return; F.cargando = true;
    try {
      const q = await Promise.all([
        _sbAll(() => SB.from('form_unidades').select('id,producto,numero,pedido_id,estado,uso_tipo,uso_ref,uso_desc,uso_fecha')),
        _sbAll(() => SB.from('form_pedidos').select('id,producto,cantidad,cant_recibida,fecha_recibido,nro_desde,nro_hasta,estado').eq('estado', 'recibido').order('fecha_recibido', { ascending: false })),
        _sbAll(() => SB.from('form_costos').select('*')),
        _sbAll(() => SB.from('form_precios').select('*')),
        SB.from('esc_escribanias').select('*').order('orden'),
        SB.from('esc_actos').select('*').order('orden').order('acto'),
        _sbAll(() => SB.from('esc_precios').select('*')),
        _sbAll(() => SB.from('esc_envios').select('*')),
        SB.from('form_productos').select('*').order('orden')
      ]);
      const e = q.find(r => r.error); if (e) throw e.error;
      F.uni = q[0].data || []; F.ped = (q[1].data || []).filter(x => (x.cant_recibida ?? x.cantidad) > 0); F.cos = {}; (q[2].data || []).forEach(x => F.cos[x.pedido_id] = x);   // v3.9.222: los pedidos quitados del todo del stock no van
      F.fp = q[3].data || []; F.escs = q[4].data || []; F.actos = q[5].data || []; F.ep = q[6].data || []; F.env = q[7].data || []; F.prods = q[8].data || [];
      F.ok = true; F.err = null;
    } catch (e) { F.ok = false; F.err = /form_|esc_|schema cache|does not exist/i.test((e && e.message) || '') ? 'faltaSQL' : e; }
    F.cargando = false;
  }
  C2.feRecargar = async function () { await cargarFE(); C2.render(); };
  // precio vigente a una fecha: la fila con "desde" más nuevo que no pase la fecha
  const feVig = (rows, f) => { f = String(f || hoy()).slice(0, 10); let b = null; rows.forEach(r => { if (String(r.desde) <= f && (!b || String(r.desde) > String(b.desde))) b = r; }); return b; };
  const fePrecioForm = (prod, tipo, f) => feVig(C2.fe.fp.filter(r => r.producto === prod && r.uso_tipo === tipo), f);
  const fePrecioActo = (id, f) => feVig(C2.fe.ep.filter(r => String(r.acto_id) === String(id)), f);
  const feActo = id => C2.fe.actos.find(a => String(a.id) === String(id)) || {};
  // v3.9.170: los formularios usados en estas operaciones pasan su COSTO como gasto "Formularios" de la operación
  // (lo cobrado ya está en la tarifa); no se cuentan en la línea "Formularios y escribanía" para no contarlos dos veces.
  const FE_EN_OP = ['copia', 'empleado', 'informe', 'cancelacion', 'restopais', 'sociedad', 'johndeere'];
  C2.feCostoOp = function (tipo, ref) {
    if (!C2.fe.ok || ref === null || ref === undefined) return { monto: 0, items: [] };
    const ts = [].concat(tipo), xs = C2.feItems().filter(x => x.clase === 'form' && x.enOp && ts.includes(x.tipo) && String(x.ref) === String(ref));
    return { monto: Math.round(xs.reduce((a, x) => a + x.costo, 0) * 100) / 100, items: xs, sinCosto: xs.filter(x => x.sinCosto).length };
  };
  // todo lo usado, con costo y cobro: [{ clase, fecha, tipo, ref, desc, txt, esc, cant, costo, cobro, sinCosto, sinCobro }]
  // v3.9.179: formularios cargados A MANO en el punto 2 de la operación: producto + cantidad × costo por unidad
  // (v3.9.180: lo que PAGAMOS, costo del último pedido recibido). Se guarda en *_liq.form_prod / form_cant.
  // costo por unidad de un producto: el del último pedido recibido hasta esa fecha que tenga costo (si no hay, el último con costo)
  const feCostoProd = (prod, f) => {
    const P = C2.fe.ped.filter(p => p.producto === prod && num((C2.fe.cos[p.id] || {}).costo_unit) !== null).sort((a, b) => String(b.fecha_recibido || '').localeCompare(String(a.fecha_recibido || '')));
    const x = P.find(p => !p.fecha_recibido || String(p.fecha_recibido).slice(0, 10) <= String(f).slice(0, 10)) || P[0];
    return x ? num(C2.fe.cos[x.id].costo_unit) : null;
  };
  C2.feManual = function (l, tipo, fecha) {
    const prod = l && l.form_prod, cant = Math.max(Math.round(num(l && l.form_cant) || 0), 0);
    if (!prod || !cant) return { prod: prod || null, cant: 0, unit: null, monto: 0, cobroUnit: null, cobro: 0, tipo };
    const unit = C2.fe.ok ? feCostoProd(prod, fecha || hoy()) : null;   // v3.9.180: lo que PAGAMOS (costo del pedido) → gasto
    const p = C2.fe.ok ? fePrecioForm(prod, tipo, fecha || hoy()) : null, cu = p ? num(p.cobro) : null;   // v3.9.181: lo que COBRAMOS (precio del trámite) → factura
    return { prod, cant, unit, monto: unit === null ? 0 : Math.round(unit * cant * 100) / 100, sinPrecio: unit === null, tipo,
      cobroUnit: cu, cobro: cu === null ? 0 : Math.round(cu * cant * 100) / 100, sinCobro: cu === null };
  };
  C2.feFilaManual = function (FM, edita, kind, id) {
    const ed = edita ? `<button class="c2-ed" title="Producto y cantidad" onclick="C2.feManEditar('${kind}','${esc(id)}')">✏️</button>` : '';
    if (!FM || !FM.cant) return `<tr><td>Formularios <span class="c2-f" style="font-size:var(--c2-fs-xs)">(cantidad × costo)</span></td><td class="n"><span class="c2-f">sin cargar</span></td><td></td><td style="text-align:right">${ed}</td></tr>`;
    return `<tr><td>Formularios <div class="c2-f" style="font-size:var(--c2-fs-xs)">${FM.cant} × ${esc(FM.prod)}${FM.unit !== null ? ' × ' + $c(FM.unit) : ''}</div></td>
      <td class="n ${FM.monto ? 'neg' : ''}">${FM.sinPrecio ? '<span class="c2-f">sin costo</span>' : $c(-FM.monto)}</td>
      <td>${FM.sinPrecio ? `<span class="c2-b am" title="Cargá el costo del pedido de ${esc(FM.prod)} en Contabilidad → Formularios → Lo que nos cuesta">falta costo</span>` : '<span class="c2-b gy" title="Sale del stock: se pagó al comprar el pedido">del stock</span>'}</td><td style="text-align:right">${ed}</td></tr>`;
  };
  C2.feManEditar = function (kind, id) {
    if (!C2.puedeEscribir()) return;
    const esCop = kind === 'cop', o = esCop ? copDe(id) : (C2.soc.socs || []).find(s => String(s.id) === String(id)); if (!o) return;
    const l = (esCop ? C2.cop.liq : C2.soc.liq)[String(id)] || {}, tipo = esCop ? copTipo(o) : socTipo(o), fecha = esCop ? (o.fecha_pedido || o.fecha_entregada) : o.fecha;
    const prods = (C2.fe.prods || []).filter(p => p.activo !== false);
    C2._fmCtx = { tipo, fecha };
    C2.modal('📄 Formularios de la operación', `<div class="c2-sub" style="margin-bottom:10px">Elegí el formulario y cuántos lleva. Se le cobra cantidad × el precio de ${esc(feTipoNom(tipo))} (se suma a la factura) y el gasto es cantidad × lo que nos costó cada uno.</div>
      <div style="display:grid;grid-template-columns:2fr 1fr;gap:10px 12px">
        <label class="c2m-l">Formulario<select id="c2fm-p" onchange="C2.feManPrev()"><option value="">— elegí —</option>${prods.map(p => `<option value="${esc(p.codigo)}"${l.form_prod === p.codigo ? ' selected' : ''}>${esc(p.codigo)}</option>`).join('')}</select></label>
        <label class="c2m-l">Cantidad<input type="number" min="0" step="1" id="c2fm-c" value="${num(l.form_cant) || ''}" placeholder="0" oninput="C2.feManPrev()"></label>
      </div><div id="c2fm-prev" class="c2-note" style="margin-top:10px"></div>`,
      `${l.form_cant ? `<button class="c2-btn" onclick="C2.feManGuardar('${kind}','${esc(id)}',true)">Quitar</button>` : ''}<button class="c2-btn pri" onclick="C2.feManGuardar('${kind}','${esc(id)}')">Guardar</button>`);
    C2.feManPrev();
  };
  // v3.9.181: campo "Formularios" dentro de ✏️ Cargar montos (producto + cantidad)
  C2.feCampo = function (l, tipo, fecha, bloq) {
    const prods = (C2.fe.prods || []).filter(p => p.activo !== false || p.codigo === l.form_prod);
    C2._fmCtx = { tipo, fecha };
    return `<label class="c2m-l">Formularios${bloq ? ' · ya facturada' : ''}<select id="c2fm-p" onchange="C2.feManPrev()"${bloq ? ' disabled' : ''}><option value="">— ninguno —</option>${prods.map(p => `<option value="${esc(p.codigo)}"${l.form_prod === p.codigo ? ' selected' : ''}>${esc(p.codigo)}</option>`).join('')}</select></label>
      <label class="c2m-l">Cantidad<input type="number" min="0" step="1" id="c2fm-c" value="${num(l.form_cant) || ''}" placeholder="0" oninput="C2.feManPrev()"${bloq ? ' disabled' : ''}></label>
      <div id="c2fm-prev" class="c2-note" style="grid-column:1/-1;margin:0;font-size:var(--c2-fs-sm)"></div>`;
  };
  const feCampoLeer = (row, ant) => {   // lee el campo y lo pone en la fila a guardar (null si no está o está bloqueado)
    const pe = document.getElementById('c2fm-p'); if (!pe || pe.disabled) return null;
    const prod = pe.value || null, cant = Math.round(Number(val('c2fm-c')) || 0);
    if (cant < 0) return 'La cantidad de formularios no es válida';
    if (cant && !prod) return 'Elegí qué formulario';
    if (prod && !cant) return 'Poné la cantidad de formularios';
    row.form_prod = cant ? prod : null; row.form_cant = cant || null; return null;
  };
  C2.feManPrev = function () {
    const el = document.getElementById('c2fm-prev'); if (!el || !C2._fmCtx) return;
    const prod = val('c2fm-p'), cant = Math.round(Number(val('c2fm-c')) || 0);
    if (!prod) { el.textContent = 'Elegí el formulario y la cantidad: se suma a la factura lo que cobramos y queda como gasto lo que nos cuesta.'; return; }
    const FM = C2.feManual({ form_prod: prod, form_cant: cant || 1 }, C2._fmCtx.tipo, C2._fmCtx.fecha), n = cant || 0, m = v => $c(Math.round(v * n * 100) / 100);
    el.innerHTML = (FM.sinCobro ? `⚠️ ${esc(prod)} no tiene precio para ${esc(feTipoNom(C2._fmCtx.tipo))}: cargalo en Contabilidad → Formularios (Cuánto cobramos).` : `🧾 Cobramos: ${n} × ${$c(FM.cobroUnit)} = <b>${m(FM.cobroUnit)}</b> <span class="c2-f">(se suma a la factura)</span>`)
      + '<br>' + (FM.sinPrecio ? `⚠️ Falta el costo de ${esc(prod)} (Lo que nos cuesta).` : `📦 Nos cuesta: ${n} × ${$c(FM.unit)} = <b>${m(FM.unit)}</b> <span class="c2-f">(gasto)</span>`);
  };
  C2.feManGuardar = async function (kind, id, quitar) {
    if (!C2.puedeEscribir()) return;
    const prod = quitar ? null : val('c2fm-p') || null, cant = quitar ? null : Math.round(Number(val('c2fm-c')) || 0) || null;
    if (!quitar && cant && !prod) return mErr('Elegí el formulario');
    if (!quitar && cant !== null && cant < 0) return mErr('La cantidad no es válida');
    bloquear(true); mErr('');
    const esCop = kind === 'cop', tabla = esCop ? 'c2_copias_liq' : 'c2_soc_liq', key = esCop ? 'copia_id' : 'sociedad_id';
    const res = await SB.from(tabla).upsert({ [key]: String(id), form_prod: cant ? prod : null, form_cant: cant, actualizado_por: quien(), updated_at: new Date().toISOString() }, { onConflict: key });
    if (res.error) { bloquear(false); return mErr(/form_prod|form_cant/.test(errTxt(res.error)) ? 'Falta correr formularios_jd.sql en Supabase' : 'Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial(esCop ? 'copas_registrales' : 'sociedades', id, [{ campo: 'contabilidad · formularios', ant: null, nuevo: cant ? cant + ' × ' + prod : 'quitado' }]);
    C2.cerrarModal(); toast('Formularios guardados ✓', 'ok');
    if (esCop) await cargarCopias(); else await cargarSociedades(); C2.render();
  };
  C2.feFilaGasto = function (FO) {   // v3.9.170: fila "Formularios" en el punto 2 de la operación (sale sola de Formularios)
    if (!FO || !FO.items || !FO.items.length) return '';
    return `<tr><td>Formularios <div class="c2-f" style="font-size:var(--c2-fs-xs)">${FO.items.map(i => esc(i.txt)).join(' · ')}</div></td><td class="n neg">${$c(-FO.monto)}</td>
      <td>${FO.sinCosto ? '<span class="c2-b am" title="Cargá el costo del pedido en Contabilidad → Formularios">sin costo cargado</span>' : '<span class="c2-b gy" title="Se pagó al comprar el pedido">del stock</span>'}</td><td></td></tr>`;
  };
  C2.feItems = function () {
    const F = C2.fe; if (!F.ok) return [];
    const out = [];
    F.uni.filter(u => u.estado !== 'disponible').forEach(u => {
      const c = num((F.cos[u.pedido_id] || {}).costo_unit), anul = u.estado === 'anulado', p = anul ? null : fePrecioForm(u.producto, u.uso_tipo, u.uso_fecha);
      out.push({ clase: 'form', fecha: u.uso_fecha, tipo: u.uso_tipo, ref: u.uso_ref, desc: u.uso_desc, txt: u.producto + ' N° ' + Number(u.numero).toLocaleString('es-AR') + (anul ? ' (anulado)' : ''),
        prod: u.producto, cant: 1, costo: c || 0, cobro: anul ? 0 : (num(p && p.cobro) || 0), sinCosto: c === null, sinCobro: !anul && !(p && num(p.cobro) !== null), anul,
        enOp: !anul && FE_EN_OP.includes(u.uso_tipo) && !!u.uso_ref });
    });
    F.env.forEach(x => {
      const a = feActo(x.acto_id), p = fePrecioActo(x.acto_id, x.fecha), n = x.cantidad || 1;
      out.push({ clase: 'esc', fecha: x.fecha, tipo: x.op_tipo, ref: x.op_ref, desc: x.op_desc, txt: (a.acto || '—') + (n > 1 ? ' × ' + n : ''), esc: a.escribania, acto: a.acto, cant: n,
        costo: (num(p && p.costo) || 0) * n, cobro: (num(p && p.cobro) || 0) * n, sinCosto: !(p && num(p.costo) !== null), sinCobro: !(p && num(p.cobro) !== null) });
    });
    return out;
  };
  // totales del mes (para el Resumen)
  C2.feMes = function (ym) {
    const it = C2.feItems().filter(x => String(x.fecha || '').slice(0, 7) === ym && !x.enOp);   // v3.9.170: los de operaciones van como gasto de la operación
    const s = xs => xs.reduce((a, x) => ({ costo: a.costo + x.costo, cobro: a.cobro + x.cobro, n: a.n + x.cant }), { costo: 0, cobro: 0, n: 0 });
    const f = s(it.filter(x => x.clase === 'form')), e = s(it.filter(x => x.clase === 'esc'));
    const r = v => Math.round(v * 100) / 100;
    return { ok: C2.fe.ok, form: { n: f.n, costo: r(f.costo), cobro: r(f.cobro) }, esc: { n: e.n, costo: r(e.costo), cobro: r(e.cobro) },
      costo: r(f.costo + e.costo), cobro: r(f.cobro + e.cobro), resultado: r(f.cobro + e.cobro - f.costo - e.costo), sinPrecio: it.filter(x => x.sinCosto || x.sinCobro).length,
      sinPrecioForm: it.filter(x => x.clase === 'form' && (x.sinCosto || x.sinCobro)).length + C2.feItems().filter(x => x.enOp && x.sinCosto && String(x.fecha || '').slice(0, 7) === ym).length, sinPrecioEsc: it.filter(x => x.clase === 'esc' && (x.sinCosto || x.sinCobro)).length };
  };
  // bloque informativo dentro de cada operación (copia, sociedad, solicitud)
  C2.feBloque = function (tipo, ref, gEscManual) {
    if (!C2.fe.ok) return '';
    const ts = [].concat(tipo), it = C2.feItems().filter(x => ts.includes(x.tipo) && String(x.ref) === String(ref));
    if (!it.length) return '';
    const t = it.reduce((a, x) => ({ costo: a.costo + x.costo, cobro: a.cobro + x.cobro }), { costo: 0, cobro: 0 });
    const doble = gEscManual > 0 && it.some(x => x.clase === 'esc');
    return `<div class="c2-card"><h3>Formularios y escribanía</h3>
      <table class="c2-t" style="margin-top:8px"><thead><tr><th></th><th class="n">Costo</th><th class="n">Cobro</th><th class="n">Ganancia</th></tr></thead><tbody>
      ${it.map(x => `<tr><td>${x.clase === 'esc' ? '✍️ ' + esc(x.esc || '') + ' · ' : '📄 '}${esc(x.txt)}<div class="c2-f" style="font-size:var(--c2-fs-xs)">${fD(x.fecha)}${x.sinCosto || x.sinCobro ? ' · <span style="color:var(--c2-neg)">falta precio</span>' : ''}</div></td><td class="n">${$c(x.costo)}</td><td class="n">${$c(x.cobro)}</td><td class="n">${$c(x.cobro - x.costo)}</td></tr>`).join('')}
      <tr class="tot"><td>Total</td><td class="n">${$c(t.costo)}</td><td class="n">${$c(t.cobro)}</td><td class="n">${$c(t.cobro - t.costo)}</td></tr></tbody></table>
      <div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:6px">${ts.some(t => FE_EN_OP.includes(t)) ? 'El costo de los formularios ya está sumado como gasto <b>Formularios</b> de esta operación. Los envíos a escribanía se suman en la línea <b>Formularios y escribanía</b> del Resumen.' : 'Informativo: esta ganancia se suma en la línea <b>Formularios y escribanía</b> del Resumen, no en la de esta operación.'}</div>
      ${doble ? '<div class="c2-note" style="margin-top:8px;background:var(--c2-pend-bg)">⚠️ Esta operación tiene un envío a escribanía y además el gasto “Escribanía” cargado a mano: puede estar contado dos veces.</div>' : ''}</div>`;
  };

  // v3.9.160: Formularios y Escribanía son dos secciones separadas (clase 'form' | 'esc')
  function vistaFormularios(clase) {
    const F = C2.fe, w = C2.puedeEscribir(), esEsc = clase === 'esc';
    const head = `${kicker()}<div class="c2-h1">${esEsc ? 'Escribanía' : 'Formularios'}</div>
      <div class="c2-sub">${esEsc ? 'Lo que nos cuesta y lo que cobramos cada acto de Carnero y de Gonzalo. Los envíos se cargan en la tarjeta ✍️ Escribanía del Panel o desde cada operación' : 'Lo que nos cuestan y lo que cobramos los formularios. El uso se carga en la tarjeta 📄 Formularios y desde cada operación'} (botón “📄 Formularios y escribanía”); los precios, solo acá. La ganancia va al Resumen del mes en su propia línea.${w ? '' : SOLO_LECT}</div>`;
    if (F.err === 'faltaSQL') return head + avisoSQL(esEsc ? 'Escribanía' : 'Formularios', 'formularios.sql y escribania_formularios.sql');
    if (F.err) return head + avisoCarga(esEsc ? 'Escribanía' : 'Formularios', F.err);
    if (!F.ok) { if (!F.cargando) C2.feRecargar(); return head + '<div class="c2-card c2-empty" style="margin-top:16px">⏳ Cargando…</div>'; }
    const mes = C2.feMesSel || hoy().slice(0, 7), M = C2.feMes(mes), it = C2.feItems().filter(x => String(x.fecha || '').slice(0, 7) === mes);
    const meses = [...new Set([hoy().slice(0, 7)].concat(C2.feItems().map(x => String(x.fecha || '').slice(0, 7)).filter(Boolean)))].sort().reverse();
    const kp = (l, v, sub, cls) => `<div class="c2-kpi"><div class="l">${l}</div><div class="v ${cls || ''}">${v}</div>${sub ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${sub}</div>` : ''}</div>`;
    const selMes = `<select class="c2-in" onchange="C2.feMesSel=this.value;C2.render()">${meses.map(m => `<option value="${m}"${m === mes ? ' selected' : ''}>${esc(nomMes(m))}</option>`).join('')}</select>`;
    const mesIni = mes + '-01';
    const detalle = xs => xs.length ? `<div style="overflow-x:auto"><table class="c2-t"><thead><tr><th>Fecha</th><th>Qué</th><th>Para</th><th class="n">Costo</th><th class="n">Cobro</th><th class="n">Ganancia</th></tr></thead><tbody>
      ${xs.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).map(x => `<tr><td style="white-space:nowrap">${fD(x.fecha)}</td><td>${esc(x.txt)}${x.enOp ? ' <span class="c2-b gy" title="Su costo se suma como gasto de la operación">→ gasto de la operación</span>' : ''}${!x.enOp && (x.sinCosto || x.sinCobro) ? ` <span class="c2-b am">sin ${x.sinCosto && x.sinCobro ? 'precios' : x.sinCosto ? 'costo' : 'cobro'}</span>` : ''}</td><td>${esc(feTipoNom(x.tipo))}<div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(x.desc || '')}</div></td><td class="n">${$c(x.costo)}</td><td class="n">${$c(x.cobro)}</td><td class="n" style="font-weight:700">${$c(x.cobro - x.costo)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="c2-f">Nada en este mes.</div>';

    // ── parte 1: FORMULARIOS ──
    const itF = it.filter(x => x.clase === 'form');
    let valStock = 0, sinCostoStock = 0;
    F.uni.filter(u => u.estado === 'disponible').forEach(u => { const c = num((F.cos[u.pedido_id] || {}).costo_unit); if (c === null) sinCostoStock++; else valStock += c; });
    const prods = F.prods.filter(p => p.activo !== false);
    const inpP = (prod, tipo) => { const p = fePrecioForm(prod, tipo, mesIni.slice(0, 7) + '-28'), v = p ? num(p.cobro) : null; return w ? `<input class="c2-in" style="width:86px;text-align:right" value="${v === null ? '' : v}" placeholder="—" onchange="C2.feGuardarPF('${esc(prod)}','${tipo}',this.value)">` : (v === null ? '—' : $c(v)); };
    const tablaPrecios = `<div style="overflow-x:auto"><table class="c2-t"><thead><tr><th>Producto</th>${FE_TIPOS.map(t => `<th class="n">${t[1]}</th>`).join('')}</tr></thead><tbody>
      ${prods.map(p => `<tr><td style="font-weight:700;white-space:nowrap">${esc(p.codigo)}</td>${FE_TIPOS.map(t => `<td class="n">${inpP(p.codigo, t[0])}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    const inpC = (x, k, ph, ancho) => { const c = F.cos[x.id] || {}; const v = k === 'costo_unit' ? (num(c.costo_unit) ?? '') : (c[k] || ''); return w ? `<input class="c2-in" style="width:${ancho}px" value="${esc(v)}" placeholder="${ph}" onchange="C2.frmGuardar(${x.id},'${k}',this.value)">` : esc(k === 'costo_unit' ? (v === '' ? '—' : $c(v)) : v); };
    const pedidos = F.ped.length ? `<div style="overflow-x:auto"><table class="c2-t"><thead><tr><th>Llegó</th><th>Producto</th><th class="n">Cant.</th><th>Números</th><th class="n">Costo c/u</th><th class="n">Total</th><th>Proveedor</th><th>Factura</th></tr></thead><tbody>
      ${F.ped.map(x => { const n = x.cant_recibida ?? x.cantidad, c = num((F.cos[x.id] || {}).costo_unit); return `<tr><td style="white-space:nowrap">${fD(x.fecha_recibido)}</td><td style="font-weight:700">${esc(x.producto)}</td><td class="n">${n}</td>
        <td style="white-space:nowrap">${x.nro_desde ? Number(x.nro_desde).toLocaleString('es-AR') + ' – ' + Number(x.nro_hasta).toLocaleString('es-AR') : '—'}</td><td class="n">${inpC(x, 'costo_unit', '$ c/u', 90)}</td>
        <td class="n" style="font-weight:700">${c === null ? '<span class="c2-b am">sin costo</span>' : $c(c * n)}</td><td>${inpC(x, 'proveedor', 'Proveedor', 120)}</td><td>${inpC(x, 'factura', 'N° factura', 100)}</td></tr>`; }).join('')}</tbody></table></div>` : '<div class="c2-f">Todavía no llegó ningún pedido.</div>';
    const formCuerpo = `<div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-top:0">${kp('Valor del stock', $c(valStock), sinCostoStock ? sinCostoStock + ' sin costo cargado' : 'disponibles a su costo')}</div>
      <h3 style="margin-top:8px">Detalle de ${esc(nomMes(mes))}</h3>${detalle(itF)}
      <h3 style="margin-top:18px">Cuánto cobramos cada formulario, según el trámite</h3><div class="c2-f" style="font-size:var(--c2-fs-sm);margin:2px 0 8px">Precio de cobro desde ${esc(nomMes(mes))}${w ? ' (lo que cambies vale para ese mes y los siguientes; los meses anteriores quedan con el precio viejo)' : ''}. Vacío = no se cobra aparte.</div>${tablaPrecios}
      <h3 style="margin-top:18px">Lo que nos cuesta: pedidos recibidos</h3><div class="c2-f" style="font-size:var(--c2-fs-sm);margin:2px 0 8px">Costo por unidad de cada pedido (se guarda al salir del casillero).</div>${pedidos}`;

    // ── parte 2: ESCRIBANÍA (una tarjeta por escribanía) ──
    const itE = it.filter(x => x.clase === 'esc');
    const escCuerpo = F.escs.map(e => {
      const xs = itE.filter(x => x.esc === e.nombre), t = xs.reduce((a, x) => ({ n: a.n + x.cant, costo: a.costo + x.costo, cobro: a.cobro + x.cobro }), { n: 0, costo: 0, cobro: 0 });
      const actos = F.actos.filter(a => a.escribania === e.nombre && a.activo !== false);
      const inpA = (a, k) => { const p = fePrecioActo(a.id, mes + '-28'), v = p ? num(p[k]) : null; return w ? `<input class="c2-in" style="width:96px;text-align:right" value="${v === null ? '' : v}" placeholder="—" onchange="C2.feGuardarPA(${a.id},'${k}',this.value)">` : (v === null ? '—' : $c(v)); };
      return `<div class="c2-fe-esc"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;flex-wrap:wrap"><h3 style="margin:0">✍️ ${esc(e.nombre)}</h3><span class="c2-f">${t.n} envío(s) · costo ${$c(t.costo)} · cobro ${$c(t.cobro)} · <b class="${t.cobro - t.costo < 0 ? 'neg' : 'pos'}">ganancia ${$c(t.cobro - t.costo)}</b></span></div>
        <div style="overflow-x:auto"><table class="c2-t" style="margin-top:8px"><thead><tr><th>Acto</th><th class="n">Nos cuesta</th><th class="n">Cobramos</th><th class="n">Ganancia</th></tr></thead><tbody>
        ${actos.map(a => { const p = fePrecioActo(a.id, mes + '-28'), g = p ? (num(p.cobro) || 0) - (num(p.costo) || 0) : null; return `<tr><td style="font-weight:700">${esc(a.acto)}</td><td class="n">${inpA(a, 'costo')}</td><td class="n">${inpA(a, 'cobro')}</td><td class="n">${g === null ? '—' : $c(g)}</td></tr>`; }).join('') || '<tr><td colspan="4" class="c2-f">Sin actos: se cargan en la tarjeta ✍️ Escribanía del Panel.</td></tr>'}
        </tbody></table></div>
        <div style="margin-top:10px">${detalle(xs)}</div></div>`;
    }).join('');
    const P = esEsc ? M.esc : M.form, sinP = esEsc ? M.sinPrecioEsc : M.sinPrecioForm;
    return head + `<div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-top:12px">${selMes}<button class="c2-btn" onclick="C2.feRecargar()">🔄</button></div>
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">${kp(esEsc ? 'Envíos del mes' : 'Usados en el mes', P.n)}${kp('Costo del mes', $c(P.costo))}${kp('Cobro del mes', $c(P.cobro))}${kp('Ganancia del mes', $c(P.cobro - P.costo), 'va al Resumen del mes', P.cobro - P.costo < 0 ? 'neg' : 'pos')}${kp('Sin precio', sinP, 'usos del mes sin costo o cobro cargado', sinP ? 'neg' : '')}</div>
      <div class="c2-card" style="margin-top:16px">${esEsc ? (escCuerpo || '<div class="c2-f">No hay escribanías cargadas.</div>') : formCuerpo}</div>`;
  }
  // guardar precio de cobro de un formulario (vale desde el 1° del mes elegido)
  C2.feGuardarPF = async function (prod, tipo, v) {
    if (!C2.puedeEscribir()) return;
    const desde = (C2.feMesSel || hoy().slice(0, 7)) + '-01', val = numIn(v);
    const { error } = await SB.from('form_precios').upsert({ producto: prod, uso_tipo: tipo, desde, cobro: val, cargado_por: quien(), updated_at: new Date().toISOString() }, { onConflict: 'producto,uso_tipo,desde' });
    if (error) { toast('No se guardó: ' + errTxt(error), 'er'); return; }
    const F = C2.fe, i = F.fp.findIndex(r => r.producto === prod && r.uso_tipo === tipo && String(r.desde) === desde);
    const row = { producto: prod, uso_tipo: tipo, desde, cobro: val }; if (i >= 0) F.fp[i] = row; else F.fp.push(row);
    toast('Precio guardado ✓', 'ok'); C2.render();
  };
  C2.feGuardarPA = async function (actoId, k, v) {
    if (!C2.puedeEscribir()) return;
    const F = C2.fe, desde = (C2.feMesSel || hoy().slice(0, 7)) + '-01', vig = fePrecioActo(actoId, desde.slice(0, 7) + '-28') || {};
    const row = { acto_id: actoId, desde, costo: num(vig.costo), cobro: num(vig.cobro), cargado_por: quien(), updated_at: new Date().toISOString() };
    row[k] = numIn(v);
    const { error } = await SB.from('esc_precios').upsert(row, { onConflict: 'acto_id,desde' });
    if (error) { toast('No se guardó: ' + errTxt(error), 'er'); return; }
    const i = F.ep.findIndex(r => String(r.acto_id) === String(actoId) && String(r.desde) === desde); if (i >= 0) F.ep[i] = row; else F.ep.push(row);
    toast('Precio guardado ✓', 'ok'); C2.render();
  };
  C2.frmGuardar = async function (id, k, v) {
    if (!C2.puedeEscribir()) return;
    const F = C2.fe, row = Object.assign({ pedido_id: id }, F.cos[id] || {});
    row[k] = k === 'costo_unit' ? numIn(v) : (String(v).trim() || null);
    row.cargado_por = quien(); row.updated_at = new Date().toISOString();
    const { error } = await SB.from('form_costos').upsert(row, { onConflict: 'pedido_id' });
    if (error) { toast('No se guardó: ' + errTxt(error), 'er'); return; }
    F.cos[id] = row; toast('Guardado ✓', 'ok'); C2.render();
  };

  C2.puedeEscribir = () => _pConf() ? (C2.puede() && (typeof canEdit !== 'function' || canEdit()) && _pn(C2.seccion || 'resumen') === 'editar') :
    C2.puede() && (typeof canEdit !== 'function' || canEdit()) &&
    (['copias', 'empbanco', 'infbanco', 'cancel', 'restopais', 'sociedades', 'johndeere', 'socios'].includes(C2.seccion) ? _pLeg(C2.seccion) === 'editar' : _C2_ESCRIBEN.includes(String(ME?.usr || '').toLowerCase()));   // v3.9.113

  const hoy = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const quien = () => ME?.nom || ME?.usr || '—';
  // Monto escrito a mano: "1.234.567", "1234567,50", "1.234.567,50", "1234567.5"
  const numIn = v => {
    let s = String(v ?? '').replace(/[$\s]/g, '');
    if (!s) return null;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = parseFloat(s);
    return isFinite(n) ? Math.round(n * 100) / 100 : null;
  };
  const fmtIn = v => (v ? Math.round(v).toLocaleString('es-AR') : '');
  const VINC = {
    liquidacion: { t: 'Ingreso de la liquidación del banco', tipo: 'ingreso' },
    agencia: { t: 'Pago a la agencia', tipo: 'egreso' },
    retribucion: { t: 'Cobro de la retribución del banco', tipo: 'ingreso' },
    gestor: { t: 'Pago al gestor', tipo: 'egreso' },
    comercial: { t: 'Pago de comisión comercial / operativa', tipo: 'egreso' },
    extras: { t: 'Pagos extras', tipo: 'egreso' }
  };

  // ══ v3.9.204: RETENCIONES que nos hacen al cobrar una factura (IVA, Ingresos Brutos, Ganancias). SQL: retenciones.sql
  // Cuentan como cobradas en la factura (la dejan saldada) pero no entran a Caja. IVA: baja el IVA a pagar del mes en que se cobra.
  // Ganancias: como un pago a ARCA (baja lo que falta pagar y resta de la ganancia del mes). IIBB: costo, resta de la ganancia del mes.
  C2.ret = { ok: false, items: [], err: null };
  const RET_N = { iva: 'IVA', iibb: 'Ingresos Brutos', ganancias: 'Ganancias' };
  const retVivas = () => C2.ret.ok ? C2.ret.items.filter(r => !r.anulado) : [];
  const retP = r => ({ id: 'r' + r.id, ret: r.tipo, retId: r.id, fecha: r.fecha, tipo: 'ingreso', monto: r.monto, cuenta_id: null, certificado: r.certificado, detalle: 'Retención de ' + RET_N[r.tipo] + (r.certificado ? ' · certificado ' + r.certificado : ''), anulado: false, copia_factura_id: r.copia_factura_id, soc_id: r.soc_id, factura_manual_id: r.factura_manual_id });
  const retPs = (campo, id) => retVivas().filter(r => r[campo] !== null && r[campo] !== undefined && String(r[campo]) === String(id)).map(retP);
  const retMes = (ym, tipo) => retVivas().filter(r => String(r.fecha).slice(0, 7) === ym && (!tipo || r.tipo === tipo));
  const retSum = L => r2(L.reduce((a, r) => a + (num(r.monto) || 0), 0));
  async function cargarRet() {
    try { const r = await _sbAll(() => SB.from('c2_retenciones').select('*').order('id')); if (r.error) throw r.error; C2.ret.items = r.data || []; C2.ret.ok = true; C2.ret.err = null; }
    catch (e) { C2.ret.ok = false; C2.ret.items = []; C2.ret.err = e; }
  }
  // bloque de retenciones dentro de la ventana de cobro (montoId: el campo "Monto cobrado" se recalcula solo)
  const retBloque = (pre, saldo, montoId, soloRet) => `<div style="margin-top:12px;border:1.5px dashed #cbd5e1;border-radius:10px;padding:10px 12px">
      <div style="font-weight:800;font-size:var(--c2-fs-sm)">🧾 Retenciones que te hicieron <span class="c2-f" style="font-weight:400">(si hubo)</span></div>
      <div class="c2-f" style="font-size:var(--c2-fs-xs);margin:2px 0 8px">Lo retenido cuenta como cobrado en la factura pero no entra a Caja${montoId ? ': el monto cobrado se calcula solo' : ''}.</div>
      <div style="display:grid;grid-template-columns:minmax(90px,auto) 1fr 1fr;gap:6px 8px;align-items:center">
      ${Object.entries(RET_N).map(([k, n]) => `<span style="font-size:var(--c2-fs-sm);font-weight:700">${n}</span><input type="text" inputmode="decimal" id="${pre}-r${k}" placeholder="$ retenido" oninput="C2.retRecalc('${pre}',${r2(saldo)},'${montoId || ''}',${soloRet ? 1 : 0})"><input type="text" id="${pre}-c${k}" placeholder="N° certificado (opcional)">`).join('')}
      </div>${montoId ? '' : `<div id="${pre}-neto" style="font-size:var(--c2-fs-sm);margin-top:8px"></div>`}</div>`;
  const retLeer = pre => { const rows = []; let err = '';
    Object.keys(RET_N).forEach(k => { const t = String(val(pre + '-r' + k) || '').trim(); if (!t) return; const v = numIn(t); if (v === null || v === undefined || !(v > 0)) { err = 'Revisá la retención de ' + RET_N[k]; return; } rows.push({ tipo: k, monto: r2(v), certificado: String(val(pre + '-c' + k) || '').trim() || null }); });
    return { rows, tot: r2(rows.reduce((a, x) => a + x.monto, 0)), err }; };
  C2.retRecalc = function (pre, saldo, montoId, soloRet) {
    const R = retLeer(pre), neto = r2(saldo - R.tot);
    if (montoId) { const i = document.getElementById(montoId); if (i) i.value = fmtIn(Math.max(0, neto)); return; }
    const d = document.getElementById(pre + '-neto'); if (!d) return;
    d.innerHTML = !R.tot ? '' : soloRet ? `Retenciones ${$c(R.tot)} · después de esto falta cobrar <b>${$c(Math.max(0, neto))}</b>` : `Entra al banco: <b>${$c(Math.max(0, neto))}</b> (saldo ${$c(saldo)} − retenciones ${$c(R.tot)})`;
  };
  const retRepartir = (rows, pesos) => { const tot = pesos.reduce((a, q) => a + q, 0) || 1;   // reparte cada retención entre varias operaciones (John Deere)
    return pesos.map((q, i) => rows.map(x => Object.assign({}, x, { monto: i === pesos.length - 1 ? r2(x.monto - pesos.slice(0, -1).reduce((a, z) => a + r2(x.monto * z / tot), 0)) : r2(x.monto * q / tot) })).filter(x => x.monto > 0)); };
  async function retGuardar(rows, fecha, link, detalle) {
    if (!rows.length) return null;
    const r = await SB.from('c2_retenciones').insert(rows.map(x => Object.assign({ fecha, tipo: x.tipo, monto: x.monto, certificado: x.certificado, detalle: detalle || null, creado_por: quien() }, link || {}, x.soc_id ? { soc_id: x.soc_id } : {})));
    return r.error || null;
  }
  const retChequeo = (R) => R.err ? R.err : R.rows.length && !C2.ret.ok ? 'Para cargar retenciones primero hay que correr retenciones.sql' : '';
  // cargar retenciones a una factura ya cobrada (o en parte) desde su ficha en Facturas
  C2.retCargar = function (key) {
    if (!C2.puedeEscribir() || !C2.ret.ok) return;
    const o = facTodas().find(x => x.key === key); if (!o || o.anulada) return;
    const ult = o.movs.map(m => String(m.fecha).slice(0, 10)).sort().pop() || hoy();
    C2.modal('🧾 Retenciones · factura ' + esc(o.numero), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">${esc(o.cliente)} · total ${$c(o.total)} · cobrado ${$c(o.cobrado)} · falta <b>${$c(o.saldo)}</b></div>
      <label class="c2m-l">Fecha (la del cobro: define el mes)<input type="date" id="c2rt-f" value="${ult}" max="${hoy()}"></label>
      ${retBloque('c2rt', o.saldo, null, true)}`,
      `<button class="c2-btn pri" onclick="C2.retConfirmarCargar('${esc(key)}')">Guardar retenciones</button>`);
  };
  C2.retConfirmarCargar = async function (key) {
    if (!C2.puedeEscribir()) return;
    const o = facTodas().find(x => x.key === key); if (!o) return;
    const fecha = val('c2rt-f');
    if (!fecha || fecha > hoy()) return mErr('Poné una fecha válida (no futura)');
    if (C2.mesCerrado(fecha)) return mErr(msgCerrado(fecha));
    const R = retLeer('c2rt'), ce = retChequeo(R); if (ce) return mErr(ce);
    if (!R.rows.length) return mErr('Cargá al menos una retención');
    if (R.tot > o.saldo + 0.5) return mErr('Las retenciones superan lo que falta cobrar (' + $c(o.saldo) + ')');
    bloquear(true); mErr('');
    const det = 'Retención · factura ' + o.numero + ' · ' + o.cliente;
    let e = null;
    if (o.origen === 'banco') e = await retGuardar(R.rows, fecha, { copia_factura_id: Number(key.slice(7)) }, det);
    else if (o.origen === 'soc') e = await retGuardar(R.rows, fecha, { soc_id: key.slice(4) }, det);
    else if (o.origen === 'manual') e = await retGuardar(R.rows, fecha, { factura_manual_id: Number(o.id) }, det);
    else if (o.origen === 'retrib') e = await retGuardar(R.rows, fecha, { retrib_factura_id: Number(key.slice(5)) }, det);   // v3.9.211
    else if (o.origen === 'jd' || o.origen === 'socg') {
      const g = socGrupos(o.origen === 'jd' ? 'johndeere' : 'sociedad').find(z => String(z.numero).trim().toLowerCase() === key.slice(o.origen === 'jd' ? 3 : 5)), ops = g ? g.ops.filter(z => z.saldo >= 0.5) : [];
      if (!ops.length) { bloquear(false); return mErr('No queda saldo por cobrar'); }
      const rep = retRepartir(R.rows, ops.map(z => z.saldo)), all = [];
      ops.forEach((z, i) => rep[i].forEach(r => all.push(Object.assign({}, r, { soc_id: String(z.s.id) }))));
      e = await retGuardar(all, fecha, {}, det);
    }
    if (e) { bloquear(false); return mErr('Error: ' + errTxt(e)); }
    await cargarRet(); C2.cerrarModal(); toast('Retenciones guardadas ✓', 'ok'); C2.render(); C2.facVer(key);
  };
  C2.retAnular = function (id) {
    if (!C2.puedeEscribir()) return;
    const r = C2.ret.items.find(x => String(x.id) === String(id)); if (!r || r.anulado) return;
    if (C2.mesCerrado(r.fecha)) { toast(msgCerrado(r.fecha), 'warn'); return; }
    C2.modal('Anular retención', `<div style="font-size:var(--c2-fs);margin-bottom:10px">${fD(r.fecha)} · Retención de ${RET_N[r.tipo]} · <b>${$c(num(r.monto))}</b>${r.certificado ? ' · certificado ' + esc(r.certificado) : ''}<br>${esc(r.detalle || '')}</div>
      <label class="c2m-l">Motivo (obligatorio)<input type="text" id="c2ra-mot" placeholder="Ej.: monto mal cargado"></label>`,
      `<button class="c2-btn" style="background:var(--c2-neg);border-color:var(--c2-neg);color:#fff" onclick="C2.retConfirmarAnular(${r.id})">Anular</button>`);
  };
  C2.retConfirmarAnular = async function (id) {
    const mot = String(val('c2ra-mot') || '').trim(); if (mot.length < 3) return mErr('Escribí el motivo');
    bloquear(true); mErr('');
    const res = await SB.from('c2_retenciones').update({ anulado: true, anulado_por: quien(), anulado_at: new Date().toISOString(), motivo_anulacion: mot }).eq('id', Number(id)).eq('anulado', false);
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    await cargarRet(); C2.cerrarModal(); toast('Retención anulada', 'ok'); C2.render();
  };

  async function cargarCaja() {
    const k = C2.caja;
    try {
      const [a, b, c] = await Promise.all([
        SB.from('c2_cuentas').select('*').order('orden').order('id'),
        SB.from('c2_conceptos').select('*').order('tipo').order('nombre'),
        _sbAll(() => SB.from('c2_movimientos').select('*').order('id')),
        cargarRet()   // v3.9.204
      ]);
      const e = a.error || b.error || c.error;
      if (e) throw e;
      k.cuentas = a.data || []; k.conceptos = b.data || []; k.movs = c.data || [];
      // v3.9.54: categorías de Gastos (si falta c2_gastos.sql, la sección Gastos lo avisa)
      const g = await SB.from('c2_gastos_cat').select('*').order('orden').order('nombre');
      k.gcat = g.error ? [] : (g.data || []); k.gcatOk = !g.error;
      // v3.9.62: trámites de Córdoba y sus conceptos (si falta cba_caja.sql, la sección Trámites lo avisa)
      try {
        const [ct, cc, cd] = await Promise.all([
          _sbAll(() => SB.from('cba_tramites').select('*').order('id')),
          SB.from('cba_conceptos').select('*').order('orden').order('nombre'),
          SB.from('c2_soc_config').select('clave,valor').eq('clave', 'cba_desde')   // v3.9.135: fecha de arranque de Trámites Córdoba (misma tabla de config que Sociedades)
        ]);
        const cf = cd.error ? null : cd.data;
        const okCols = k.movs.length === 0 || 'cba_tramite_id' in k.movs[0];
        k.cba = { ok: !ct.error && !cc.error && okCols, tram: ct.data || [], con: cc.data || [], desde: (cf && cf[0] && cf[0].valor) || '' };
        // v3.9.242: ficha de cada trámite en Contabilidad (cobro + gastos a pagar)
        const cl = await _sbAll(() => SB.from('c2_cba_liq').select('*'));
        k.cba.liq = cl.error ? [] : (cl.data || []); k.cba.liqOk = !cl.error;
      } catch (e) { k.cba = { ok: false, tram: [], con: [], desde: '' }; }
      k.ok = true; k.err = null;
      if (C2.cargado && !C2.cargando) { clearTimeout(C2._syncT); C2._syncT = setTimeout(() => C2.syncPagado(), 800); }   // v3.9.168
    } catch (e) {
      k.ok = false;
      const m = String(e.message || e);
      k.err = /does not exist|relation|schema cache|Could not find/i.test(m) ? 'faltaSQL' : m;
      console.warn('C2 caja:', m);
    }
  }
  C2.recargarCaja = async function () { await cargarCaja(); C2.render(); };

  const cuenta = id => C2.caja.cuentas.find(c => String(c.id) === String(id));
  const concepto = id => C2.caja.conceptos.find(c => String(c.id) === String(id));
  // efecto de un movimiento sobre una cuenta (con signo)
  function efecto(m, ctaId) {
    if (m.anulado) return 0;
    const v = num(m.monto) || 0, id = String(ctaId);
    if (m.tipo === 'ingreso') return String(m.cuenta_id) === id ? v : 0;
    if (m.tipo === 'egreso') return String(m.cuenta_id) === id ? -v : 0;
    if (String(m.cuenta_id) === id) return -v;
    if (String(m.cuenta_destino_id) === id) return v;
    return 0;
  }
  C2.saldoCuenta = function (cta, hasta) {
    let s = num(cta.saldo_inicial) || 0;
    C2.caja.movs.forEach(m => { if (!hasta || String(m.fecha) <= hasta) s += efecto(m, cta.id); });
    return Math.round(s * 100) / 100;
  };
  // fecha del pago registrada en la Contabilidad vieja ('' si no hay)
  const fechaVieja = (x, vinculo) => String((vinculo === 'agencia' ? x.fechaAgencia : vinculo === 'gestor' ? x.fechaGestor : vinculo === 'retribucion' ? (x.c && x.c.fecha_pago_banco) : '') || '').slice(0, 10);
  const movsOp = (id, vinculo) => C2.caja.movs.filter(m => !m.anulado && String(m.solicitud_id) === String(id) && (!vinculo || m.vinculo === vinculo));

  // ── modal propio (no usar confirm() en PWA) ──
  C2.modal = function (titulo, html, botones) {
    if (C2._ebModal) [titulo, html, botones] = C2._ebModal(titulo, html, botones);   // v3.9.123
    if (C2._jdModal) [titulo, html, botones] = C2._jdModal(titulo, html, botones);   // v3.9.138
    C2.cerrarModal();
    const ov = document.createElement('div');
    ov.id = 'c2-modal';
    ov.innerHTML = `<div class="c2m-box"><div class="c2m-h"><b>${titulo}</b><button class="c2m-x" onclick="C2.cerrarModal()">✕</button></div>
      <div class="c2m-b">${html}</div><div class="c2m-err" id="c2m-err"></div>
      <div class="c2m-f"><button class="c2-btn" onclick="C2.cerrarModal()">Cancelar</button>${botones || ''}</div></div>`;
    ov.addEventListener('mousedown', e => { if (e.target === ov) C2.cerrarModal(); });
    document.body.appendChild(ov);
    const f = ov.querySelector('input:not([type=hidden]):not([readonly]),select,textarea'); if (f) setTimeout(() => f.focus(), 30);
  };
  C2.cerrarModal = function () { const m = document.getElementById('c2-modal'); if (m) m.remove(); };
  const mErr = t => { const e = document.getElementById('c2m-err'); if (e) { e.textContent = t; e.style.display = t ? 'block' : 'none'; } };
  const val = id => { const e = document.getElementById(id); return e ? (e.type === 'checkbox' ? e.checked : e.value) : null; };
  function bloquear(b) { document.querySelectorAll('#c2-modal .c2m-f button').forEach(x => { x.disabled = b; }); }
  const optCuentas = (sel, excluir) => C2.caja.cuentas.filter(c => c.activa && String(c.id) !== String(excluir || ''))
    .map(c => `<option value="${c.id}"${String(c.id) === String(sel) ? ' selected' : ''}>${esc(c.nombre)}</option>`).join('');
  function validarFechaCuenta(fecha, ctaId) {
    const c = cuenta(ctaId);
    if (!c) return 'Elegí una cuenta';
    if (!fecha) return 'Poné la fecha';
    if (fecha > hoy()) return 'La fecha no puede ser futura';
    if (fecha < String(c.fecha_inicio)) return `La cuenta ${c.nombre} arranca el ${fD(c.fecha_inicio)}: la fecha no puede ser anterior`;
    if (C2.mesCerrado(fecha)) return msgCerrado(fecha);   // v3.9.74
    return '';
  }

  // ── Sincronización con la Contabilidad vieja ──
  const SYNC = {
    agencia: f => ({ pagado: !!f, fecha_pagado: f || null }),
    gestor: f => ({ pago_gest: !!f, fecha_pago_gest: f || null }),
    retribucion: f => ({ fecha_pago_banco: f || null })
  };
  async function syncContabilidad(id, vinculo, fecha) {
    if (!SYNC[vinculo]) return true;
    const campos = SYNC[vinculo](fecha);
    const prev = C2.cont[id] ? { ...C2.cont[id] } : null;
    const igual = (a, b) => String(a ?? '').slice(0, 10) === String(b ?? '').slice(0, 10) || (typeof b === 'boolean' && !!a === b);
    if (prev && Object.keys(campos).every(k => igual(prev[k], campos[k]))) return true; // ya estaba así (p.ej. "Pasar a caja")
    let res;
    if (prev) res = await SB.from('contabilidad').update(campos).eq('solicitud_id', id);
    else {
      const r = (RECORDS || []).find(x => String(x.id) === String(id));
      const x = C2.calc(r);
      res = await SB.from('contabilidad').upsert({
        solicitud_id: id, a_liquidar: x.aLiquidar, imp_credito: x.it.imp.valor, gastos_gestoria: null,
        com_lukaya: x.it.comLuk.valor, fecha_liq: x.fechaLiq ? String(x.fechaLiq).slice(0, 10) : null,
        com_comercial: null, com_operativo: null, com_gestora: x.it.gest.valor, retrib_banco: x.it.retrib.valor,
        ganancia: x.ganancia, pagos_extras: null, pagado: false, fecha_pagado: null, pago_gest: false,
        fecha_pago_gest: null, fecha_pago_banco: null, obs: null, ...campos
      }, { onConflict: 'solicitud_id' });
    }
    if (res.error) { console.error('C2 sync contabilidad:', res.error); return false; }
    C2.cont[id] = { ...(prev || { solicitud_id: id }), ...campos };
    // memoria de la Contabilidad vieja
    const cam = {};
    if ('pagado' in campos) { cam.pagado = campos.pagado; cam.fechaPagado = campos.fecha_pagado; }
    if ('pago_gest' in campos) { cam.pagoGest = campos.pago_gest; cam.fechaPagoGest = campos.fecha_pago_gest; }
    if ('fecha_pago_banco' in campos) cam.fechaPagoBanco = campos.fecha_pago_banco;
    try { if (typeof CONT_DATA !== 'undefined' && CONT_DATA) CONT_DATA[id] = { ...(CONT_DATA[id] || {}), ...cam }; } catch (e) {}
    try { if (typeof LT_DATA !== 'undefined' && LT_DATA && LT_DATA[id]) LT_DATA[id] = { ...LT_DATA[id], ...cam }; } catch (e) {}
    if (typeof registrarHistorial === 'function') {
      const ant = prev || {};
      registrarHistorial('contabilidad', id, Object.keys(campos).map(k => ({ campo: k, ant: ant[k] ?? null, nuevo: campos[k] })).concat([{ campo: 'origen', ant: null, nuevo: 'Contabilidad · ' + (fecha ? '' : 'anulación de ') + VINC[vinculo].t.toLowerCase() }]));
    }
    return true;
  }

  // v3.9.213: agencia pagada por Finso: solo la fecha (queda en la Contabilidad vieja como pagada), sin movimiento en Caja
  C2.finsoAgencia = function (id) {
    if (!C2.puedeEscribir()) return;
    const r = (RECORDS || []).find(z => String(z.id) === String(id)); if (!r) return;
    const x = C2.calc(r), f0 = x.fechaAgencia ? String(x.fechaAgencia).slice(0, 10) : (x.fechaLiq ? String(x.fechaLiq).slice(0, 10) : hoy());
    C2.modal('Agencia pagada por Finso', `
      <div class="c2-sub" style="margin-bottom:12px">${esc(r.nombrecliente || '—')} · a <b>${esc(r.concesionaria || '—')}</b> · ${$c(x.aLiquidar)} · ${esc(bancoDisplay(x.banco))}</div>
      <label class="c2m-l">Fecha en que Finso le pagó a la agencia<input type="date" id="c2fa-fp" value="${f0}" max="${hoy()}"></label>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">No sale plata de tu Caja: queda el registro de cuándo se pagó.</div>`,
      `${x.agenciaPagada ? `<button class="c2-btn" onclick="C2.finsoAgenciaGuardar('${esc(id)}',true)">Desmarcar</button>` : ''}<button class="c2-btn pri" onclick="C2.finsoAgenciaGuardar('${esc(id)}')">Guardar</button>`);
  };
  C2.finsoAgenciaGuardar = async function (id, quitar) {
    if (!C2.puedeEscribir()) return;
    const fecha = quitar ? null : val('c2fa-fp');
    if (!quitar && (!fecha || fecha > hoy())) return mErr('Poné una fecha válida (no futura)');
    if (fecha && C2.mesCerrado(fecha)) return mErr(msgCerrado(fecha));
    bloquear(true); mErr('');
    const ok = await syncContabilidad(id, 'agencia', fecha);
    if (!ok) { bloquear(false); return mErr('No se pudo guardar'); }
    C2.cerrarModal(); toast(quitar ? 'Agencia desmarcada' : 'Agencia marcada como pagada por Finso ✓', 'ok'); C2.render();
  };

  // ── Pagos / cobros de una operación ──
  function montoSugerido(x, vinculo) {
    if (vinculo === 'liquidacion') return x.finso ? x.cobroFinso : x.I;   // v3.9.213
    if (vinculo === 'agencia') return x.aLiquidar;
    if (vinculo === 'retribucion') return x.it.retrib.valor;
    if (vinculo === 'gestor') return x.it.gest.valor + x.gestoria;
    if (vinculo === 'comercial') return x.comCom;
    if (vinculo === 'extras') return x.extras;
    return 0;
  }
  C2.abrirPago = function (id, vinculo, desdeVieja) {
    if (!C2.puedeEscribir()) { toast('Solo admin, claudionieva y malvarez registran movimientos', 'warn'); return; }
    if (!C2.caja.ok) { toast('Caja y bancos no está disponible', 'er'); return; }
    if (!C2.caja.cuentas.some(c => c.activa)) { toast('Primero cargá una cuenta en Caja y bancos → Cuentas y conceptos', 'warn'); return; }
    const r = (RECORDS || []).find(x => String(x.id) === String(id)); if (!r) return;
    const x = C2.calc(r);
    const v = VINC[vinculo];
    const fv = desdeVieja ? fechaVieja(x, vinculo) : '';
    const fechaDef = fv && fv >= arranque() ? fv
      : vinculo === 'liquidacion' && x.fechaLiq && String(x.fechaLiq).slice(0, 10) >= arranque() ? String(x.fechaLiq).slice(0, 10) : hoy();
    const quienRecibe = vinculo === 'agencia' ? esc(r.concesionaria || '—') : vinculo === 'gestor' ? esc(r.gestorAsignado || '—') : vinculo === 'comercial' ? 'comisión comercial / operativa' : vinculo === 'extras' ? 'pagos extras' : esc(bancoDisplay(x.banco));
    if (x.finso && vinculo === 'agencia') return C2.finsoAgencia(id);   // v3.9.213: la agencia la paga Finso
    C2.modal((desdeVieja ? 'Pasar a caja · ' : '') + (x.finso && vinculo === 'liquidacion' ? 'Comisión de Finso (' + esc(bancoDisplay(x.banco)) + ')' : v.t), `
      <div class="c2-sub" style="margin-bottom:12px">${esc(r.nombrecliente || '—')} · ${v.tipo === 'egreso' ? 'a' : 'de'} <b>${quienRecibe}</b></div>
      <div class="c2m-g">
        <label>Fecha<input type="date" id="c2p-fecha" value="${fechaDef}" min="${arranque()}" max="${hoy()}"></label>
        <label>Cuenta<select id="c2p-cuenta">${optCuentas(C2._ultCuenta)}</select></label>
        <label>Monto<input type="text" inputmode="decimal" id="c2p-monto" value="${fmtIn(montoSugerido(x, vinculo))}"></label>
        <label style="grid-column:1/-1">Detalle (opcional)<input type="text" id="c2p-det" placeholder="N° de transferencia, observación…"></label>
      </div>
      <div class="c2-f" style="margin-top:8px">Sugerido: ${$c(montoSugerido(x, vinculo))}${vinculo === 'gestor' ? ' (comisión ' + $c(x.it.gest.valor) + ' + gastos de gestoría ' + $c(x.gestoria) + ')' : ''}</div>
      ${vinculo === vincImp(x) && x.it.imp.valor > 0 ? `<label class="c2m-chk"><input type="checkbox" id="c2p-imp" checked> ${vinculo === 'liquidacion'
        ? `${esc(bancoDisplay(x.banco))} debita el impuesto débitos/créditos al liquidar: registrarlo como egreso (${$c(x.it.imp.valor)}), misma fecha y cuenta`
        : `Registrar también el impuesto débitos/créditos que debita el banco al transferir (${$c(x.it.imp.valor)}), misma fecha y cuenta`}</label>` : ''}
      ${vinculo === 'agencia' && impEnLiq(x) && x.it.imp.valor > 0 ? `<div class="c2-f" style="margin-top:8px">En ${esc(bancoDisplay(x.banco))} el impuesto (${$c(x.it.imp.valor)}) se registra al liquidar, no acá.</div>` : ''}
      ${desdeVieja ? `<div class="c2-note" style="margin-top:12px">En la Contabilidad vieja ya figura ${vinculo === 'retribucion' ? 'cobrada' : 'pagado'}${fv ? ' el ' + fD(fv) : ' (sin fecha)'}. Acá solo se crea el movimiento en caja; si cambiás la fecha, también se corrige en la vieja.</div>`
        : SYNC[vinculo] ? '<div class="c2-note" style="margin-top:12px">También se tilda en la Contabilidad vieja con esta fecha.</div>' : ''}`,
      `<button class="c2-btn pri" onclick="C2.confirmarPago('${esc(id)}','${vinculo}')">Registrar</button>`);
  };
  C2.confirmarPago = async function (id, vinculo) {
    const fecha = val('c2p-fecha'), cta = val('c2p-cuenta'), monto = numIn(val('c2p-monto')), det = String(val('c2p-det') || '').trim();
    const e = validarFechaCuenta(fecha, cta); if (e) return mErr(e);
    if (!monto || monto <= 0) return mErr('El monto tiene que ser mayor a cero');
    const con = C2.caja.conceptos.find(c => c.vinculo === vinculo && c.activo);
    if (!con) return mErr('No existe el concepto de sistema para "' + VINC[vinculo].t + '". Revisá Cuentas y conceptos.');
    bloquear(true); mErr('');
    try {
      // anti-duplicado contra la base (por si otro usuario lo cargó recién)
      const chk = await SB.from('c2_movimientos').select('id').eq('solicitud_id', id).eq('vinculo', vinculo).eq('anulado', false).limit(1);
      if (chk.error) throw chk.error;
      if ((chk.data || []).length) { bloquear(false); await cargarCaja(); C2.render(); return mErr('Ya hay un movimiento registrado para esto. Actualicé la pantalla.'); }
      const ins = await SB.from('c2_movimientos').insert({
        fecha, tipo: VINC[vinculo].tipo, cuenta_id: Number(cta), monto, concepto_id: con.id,
        vinculo, solicitud_id: id, detalle: det || null, creado_por: quien()
      }).select().single();
      if (ins.error) throw ins.error;
      if ((vinculo === 'agencia' || vinculo === 'liquidacion') && val('c2p-imp')) {
        const r = (RECORDS || []).find(x => String(x.id) === String(id));
        const x = C2.calc(r);
        const ci = C2.caja.conceptos.find(c => c.activo && !c.vinculo && c.tipo === 'egreso' && /impuesto/i.test(c.nombre));
        if (x.it.imp.valor > 0) {
          const i2 = await SB.from('c2_movimientos').insert({ fecha, tipo: 'egreso', cuenta_id: Number(cta), monto: x.it.imp.valor, concepto_id: ci ? ci.id : null, solicitud_id: id, detalle: vinculo === 'liquidacion' ? IMP_DET_LIQ : IMP_DET, creado_por: quien() });
          if (i2.error) toast('Se registró el movimiento pero no el impuesto: ' + i2.error.message, 'warn');
        }
      }
      C2._ultCuenta = cta;
      const ok = await syncContabilidad(id, vinculo, fecha);
      C2.cerrarModal();
      toast(ok ? 'Registrado ✓' : 'Movimiento registrado, pero NO se pudo tildar en la Contabilidad vieja. Tildalo a mano.', ok ? 'ok' : 'warn');
      await cargarCaja(); C2.render();
    } catch (err) { bloquear(false); mErr('Error: ' + errTxt(err)); }
  };

  // ── Movimiento manual (ingreso / egreso / transferencia) ──
  C2.abrirMov = function (tipo) {
    if (!C2.puedeEscribir()) return;
    if (tipo === 'ingreso' || tipo === 'egreso') return C2.abrirGasto(null, tipo);   // v3.9.198: con categoría, así cuenta en la ganancia
    if (!C2.caja.cuentas.some(c => c.activa)) { toast('Primero cargá una cuenta', 'warn'); C2.cajaTab = 'config'; C2.render(); return; }
    const conOpts = C2.caja.conceptos.filter(c => c.activo && !c.vinculo && c.tipo === tipo).map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('');
    const tit = tipo === 'ingreso' ? '💰 Nuevo ingreso' : tipo === 'egreso' ? '💸 Nuevo egreso' : '⇄ Transferencia entre cuentas';
    const ctaDef = C2.cajaF.cuenta || C2._ultCuenta;
    C2.modal(tit, `<div class="c2m-g">
        <label>Fecha<input type="date" id="c2m-fecha" value="${hoy()}" min="${arranque()}" max="${hoy()}"></label>
        <label>${tipo === 'transferencia' ? 'Desde la cuenta' : 'Cuenta'}<select id="c2m-cuenta">${optCuentas(ctaDef)}</select></label>
        ${tipo === 'transferencia' ? `<label>Hacia la cuenta<select id="c2m-dest"><option value="">— elegí —</option>${optCuentas('')}</select></label>`
        : `<label>Concepto<select id="c2m-con">${conOpts ? '<option value="">— elegí —</option>' + conOpts : '<option value="">(no hay conceptos de ' + tipo + ')</option>'}</select></label>`}
        <label>Monto<input type="text" inputmode="decimal" id="c2m-monto" placeholder="0"></label>
        <label style="grid-column:1/-1">Detalle${tipo === 'transferencia' ? ' (opcional)' : ''}<input type="text" id="c2m-det" placeholder="Descripción del movimiento"></label>
      </div>
      ${tipo !== 'transferencia' ? '<div class="c2-f" style="margin-top:8px">Los pagos de agencias, gestores, retribuciones y liquidaciones se registran desde cada operación (Liquidación por operación).</div>' : ''}`,
      `<button class="c2-btn pri" onclick="C2.guardarMov('${tipo}')">Guardar</button>`);
  };
  C2.guardarMov = async function (tipo) {
    const fecha = val('c2m-fecha'), cta = val('c2m-cuenta'), monto = numIn(val('c2m-monto')), det = String(val('c2m-det') || '').trim();
    let e = validarFechaCuenta(fecha, cta); if (e) return mErr(e);
    const row = { fecha, tipo, cuenta_id: Number(cta), monto, detalle: det || null, creado_por: quien() };
    if (tipo === 'transferencia') {
      const d = val('c2m-dest');
      if (!d) return mErr('Elegí la cuenta destino');
      if (d === cta) return mErr('Origen y destino no pueden ser la misma cuenta');
      e = validarFechaCuenta(fecha, d); if (e) return mErr(e);
      row.cuenta_destino_id = Number(d);
    } else {
      const c = val('c2m-con');
      if (!c) return mErr('Elegí el concepto');
      if (!det) return mErr('Escribí un detalle');
      row.concepto_id = Number(c);
    }
    if (!monto || monto <= 0) return mErr('El monto tiene que ser mayor a cero');
    bloquear(true); mErr('');
    const res = await SB.from('c2_movimientos').insert(row);
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    C2._ultCuenta = cta;
    C2.cerrarModal(); toast('Movimiento guardado ✓', 'ok');
    await cargarCaja(); C2.render();
  };

  // ── Anular ──
  C2.abrirAnular = function (movId) {
    if (String(movId).charAt(0) === 'r') return C2.retAnular(String(movId).slice(1));   // v3.9.204: retención
    if (!C2.puedeEscribir()) return;
    const m = C2.caja.movs.find(x => String(x.id) === String(movId)); if (!m) return;
    if (C2.mesCerrado(m.fecha)) { toast(msgCerrado(m.fecha), 'warn'); return; }   // v3.9.74
    const c = cuenta(m.cuenta_id);
    C2.modal('Anular movimiento', `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">${fD(m.fecha)} · ${esc(c ? c.nombre : '—')} · <b>${$c(num(m.monto))}</b><br>${esc(descMov(m))}</div>

      <label class="c2m-l">Motivo (obligatorio)<input type="text" id="c2a-mot" placeholder="Ej.: monto mal cargado"></label>
      ${SYNC[m.vinculo] ? `<label class="c2m-chk"><input type="checkbox" id="c2a-dest"> ${m.vinculo === 'retribucion' ? 'El cobro' : 'El pago'} no se hizo: destildarlo también en la Contabilidad vieja</label>
        <div class="c2-f" style="font-size:var(--c2-fs-xs);margin:4px 0 0 24px">Dejalo sin marcar si solo corregís un dato (monto, cuenta, fecha): después lo volvés a cargar con "Pasar a caja".</div>` : ''}
      ${impDePago(m) ? `<label class="c2m-chk"><input type="checkbox" id="c2a-imp" checked> Anular también el impuesto débitos/créditos de este ${m.vinculo === 'liquidacion' ? 'ingreso' : 'pago'} (${$c(num(impDePago(m).monto))})</label>` : ''}`,
      `<button class="c2-btn" style="background:var(--c2-neg);border-color:var(--c2-neg);color:#fff" onclick="C2.confirmarAnular('${esc(movId)}')">Anular</button>`);
  };
  C2.confirmarAnular = async function (movId) {
    const mot = String(val('c2a-mot') || '').trim();
    if (mot.length < 3) return mErr('Escribí el motivo');
    const m = C2.caja.movs.find(x => String(x.id) === String(movId)); if (!m) return;
    bloquear(true); mErr('');
    const res = await SB.from('c2_movimientos').update({ anulado: true, anulado_por: quien(), anulado_at: new Date().toISOString(), motivo_anulacion: mot }).eq('id', m.id).eq('anulado', false);
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    let ok = true;
    const imp = impDePago(m);
    if (imp && val('c2a-imp')) {
      const ri = await SB.from('c2_movimientos').update({ anulado: true, anulado_por: quien(), anulado_at: new Date().toISOString(), motivo_anulacion: 'Anulado junto con ' + (m.vinculo === 'liquidacion' ? 'el ingreso de liquidación' : 'el pago a agencia') + ': ' + mot }).eq('id', imp.id).eq('anulado', false);
      if (ri.error) toast('No se pudo anular el impuesto: ' + ri.error.message, 'warn');
    }
    if (SYNC[m.vinculo] && m.solicitud_id && val('c2a-dest')) {
      const quedan = C2.caja.movs.some(x => x.id !== m.id && !x.anulado && x.vinculo === m.vinculo && String(x.solicitud_id) === String(m.solicitud_id));
      if (!quedan) ok = await syncContabilidad(m.solicitud_id, m.vinculo, null);
    }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_movimientos', m.id, [{ campo: 'anulado', ant: 'false', nuevo: 'true · ' + mot }]);
    C2.cerrarModal();
    toast(ok ? 'Movimiento anulado' : 'Anulado, pero NO se pudo destildar en la Contabilidad vieja. Hacelo a mano.', ok ? 'ok' : 'warn');
    await cargarCaja(); C2.render();
  };

  // ── ABM cuentas ──
  C2.abrirCuenta = function (id) {
    if (!C2.puedeEscribir()) return;
    const c = id ? cuenta(id) : null;
    const tipos = [['banco', 'Banco'], ['efectivo', 'Efectivo'], ['billetera', 'Billetera virtual']];
    C2.modal(c ? 'Editar cuenta' : 'Nueva cuenta', `<div class="c2m-g">
        <label style="grid-column:1/-1">Nombre<input type="text" id="c2c-nom" value="${esc(c ? c.nombre : '')}" placeholder="Ej.: Galicia cta. cte."></label>
        <label>Tipo<select id="c2c-tipo">${tipos.map(([k, t]) => `<option value="${k}"${(c ? c.tipo : 'banco') === k ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>Orden<input type="number" id="c2c-orden" value="${c ? c.orden : C2.caja.cuentas.length + 1}"></label>
        <label>Fecha de arranque<input type="date" id="c2c-fini" value="${c ? c.fecha_inicio : arranque()}"></label>
        <label>Saldo inicial a esa fecha (del extracto)<input type="text" inputmode="decimal" id="c2c-saldo" value="${c ? String(num(c.saldo_inicial) || 0).replace('.', ',') : ''}" placeholder="0"></label>
        ${c ? `<label class="c2m-chk" style="grid-column:1/-1"><input type="checkbox" id="c2c-act"${c.activa ? ' checked' : ''}> Cuenta activa (si la desactivás no aparece para cargar movimientos)</label>` : ''}
      </div>`,
      `<button class="c2-btn pri" onclick="C2.guardarCuenta(${c ? c.id : 'null'})">Guardar</button>`);
  };
  C2.guardarCuenta = async function (id) {
    const nombre = String(val('c2c-nom') || '').trim();
    const fini = val('c2c-fini');
    const sTxt = String(val('c2c-saldo') || '').trim();
    const saldo = sTxt === '' ? 0 : numIn(sTxt.replace(/^-/, ''));
    if (!nombre) return mErr('Poné el nombre');
    if (C2.caja.cuentas.some(c => c.nombre.trim().toLowerCase() === nombre.toLowerCase() && String(c.id) !== String(id))) return mErr('Ya existe una cuenta con ese nombre');
    if (!fini) return mErr('Poné la fecha de arranque');
    if (saldo === null) return mErr('Saldo inicial inválido');
    const row = { nombre, tipo: val('c2c-tipo'), orden: parseInt(val('c2c-orden'), 10) || 0, fecha_inicio: fini, saldo_inicial: sTxt.startsWith('-') ? -saldo : saldo };
    if (id) {
      row.activa = !!val('c2c-act');
      const prim = C2.caja.movs.filter(m => !m.anulado && (String(m.cuenta_id) === String(id) || String(m.cuenta_destino_id) === String(id))).map(m => String(m.fecha)).sort()[0];
      if (prim && fini > prim) return mErr('Hay movimientos desde el ' + fD(prim) + ': la fecha de arranque no puede ser posterior');
      // v3.9.74: no se toca el arranque ni el saldo inicial si afecta a un mes cerrado
      const a0 = cuenta(id) || {};
      if ((String(a0.fecha_inicio).slice(0, 10) !== fini || num(a0.saldo_inicial) !== row.saldo_inicial) &&
          C2.cierres.some(c => c.estado === 'cerrado' && c.mes >= [String(a0.fecha_inicio).slice(0, 7), fini.slice(0, 7)].sort()[0]))
        return mErr('Hay meses cerrados que usan este saldo: para cambiar la fecha de arranque o el saldo inicial hay que reabrirlos');
    } else row.creado_por = quien();
    bloquear(true); mErr('');
    const ant = id ? { ...cuenta(id) } : null;
    const res = id ? await SB.from('c2_cuentas').update(row).eq('id', id).select().single() : await SB.from('c2_cuentas').insert(row).select().single();
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') {
      const campos = ['nombre', 'tipo', 'fecha_inicio', 'saldo_inicial', 'activa'];
      const cambios = ant ? campos.filter(k => k in row && String(ant[k] ?? '') !== String(row[k] ?? '') && !(k === 'saldo_inicial' && num(ant[k]) === num(row[k]))).map(k => ({ campo: k, ant: ant[k], nuevo: row[k] }))
        : [{ campo: 'alta', ant: null, nuevo: nombre + ' · saldo inicial ' + row.saldo_inicial + ' al ' + fini }];
      registrarHistorial('c2_cuentas', res.data.id, cambios);
    }
    C2.cerrarModal(); toast('Cuenta guardada ✓', 'ok');
    await cargarCaja(); C2.render();
  };

  // ── Eliminar cuenta (v3.9.46) — solo sin movimientos activos; usa la función c2_eliminar_cuenta ──
  C2.abrirEliminarCuenta = function (id) {
    if (!C2.puedeEscribir()) return;
    const c = cuenta(id); if (!c) return;
    const activos = C2.caja.movs.filter(m => !m.anulado && (String(m.cuenta_id) === String(id) || String(m.cuenta_destino_id) === String(id))).length;
    if (activos) { toast('La cuenta tiene ' + activos + ' movimiento(s) activo(s): anulalos primero', 'warn'); return; }
    const anulados = C2.caja.movs.filter(m => m.anulado && (String(m.cuenta_id) === String(id) || String(m.cuenta_destino_id) === String(id))).length;
    C2.modal('Eliminar cuenta', `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">Vas a eliminar la cuenta <b>${esc(c.nombre)}</b> (saldo inicial ${$c(num(c.saldo_inicial))}). No se puede deshacer.</div>
      ${anulados ? `<div class="c2-note" style="margin-bottom:10px;background:var(--c2-pend-bg)">También se borran sus <b>${anulados}</b> movimiento(s) anulado(s).</div>` : ''}
      <label class="c2m-l">Para confirmar, escribí el nombre de la cuenta<input type="text" id="c2e-nom" placeholder="${esc(c.nombre)}" autocomplete="off"></label>`,
      `<button class="c2-btn" style="background:var(--c2-neg);border-color:var(--c2-neg);color:#fff" onclick="C2.confirmarEliminarCuenta(${c.id})">Eliminar</button>`);
  };
  C2.confirmarEliminarCuenta = async function (id) {
    const c = cuenta(id); if (!c) return;
    if (String(val('c2e-nom') || '').trim().toLowerCase() !== c.nombre.trim().toLowerCase()) return mErr('El nombre no coincide');
    bloquear(true); mErr('');
    let res = await SB.rpc('c2_eliminar_cuenta', { p_id: Number(id) });
    if (res.error && /c2_eliminar_cuenta|function|schema cache/i.test(res.error.message || '')) {
      // sin la función (falta SQL): solo se puede si la cuenta no tiene NINGÚN movimiento
      const tiene = C2.caja.movs.some(m => String(m.cuenta_id) === String(id) || String(m.cuenta_destino_id) === String(id));
      if (tiene) { bloquear(false); return mErr('Para eliminar cuentas con movimientos anulados falta correr c2_eliminar_cuenta.sql en Supabase'); }
      res = await SB.from('c2_cuentas').delete().eq('id', id);
    }
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (C2.cajaF.cuenta && String(C2.cajaF.cuenta) === String(id)) C2.cajaF.cuenta = '';
    if (String(C2._ultCuenta) === String(id)) C2._ultCuenta = '';
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_cuentas', id, [{ campo: 'eliminada', ant: c.nombre + ' · saldo inicial ' + c.saldo_inicial, nuevo: null }]);
    C2.cerrarModal(); toast('Cuenta eliminada', 'ok');
    await cargarCaja(); C2.render();
  };

  // ── ABM conceptos ──
  C2.abrirConcepto = function (id) {
    if (!C2.puedeEscribir()) return;
    const c = id ? concepto(id) : null;
    const sis = !!(c && c.sistema);
    C2.modal(c ? 'Editar concepto' : 'Nuevo concepto', `<div class="c2m-g">
        <label style="grid-column:1/-1">Nombre<input type="text" id="c2k-nom" value="${esc(c ? c.nombre : '')}" placeholder="Ej.: Alquiler oficina"></label>
        <label>Tipo<select id="c2k-tipo"${sis ? ' disabled' : ''}><option value="egreso"${c && c.tipo === 'egreso' ? ' selected' : ''}>Egreso</option><option value="ingreso"${c && c.tipo === 'ingreso' ? ' selected' : ''}>Ingreso</option></select></label>
        ${c ? `<label class="c2m-chk"${sis ? ' style="opacity:.5"' : ''}><input type="checkbox" id="c2k-act"${c.activo ? ' checked' : ''}${sis ? ' disabled' : ''}> Activo</label>` : ''}
      </div>${sis ? '<div class="c2-note" style="margin-top:10px">Concepto de sistema: lo usan los botones de cada operación. Solo se puede cambiar el nombre.</div>' : ''}`,
      `<button class="c2-btn pri" onclick="C2.guardarConcepto(${c ? c.id : 'null'})">Guardar</button>`);
  };
  C2.guardarConcepto = async function (id) {
    const c = id ? concepto(id) : null;
    const nombre = String(val('c2k-nom') || '').trim();
    if (!nombre) return mErr('Poné el nombre');
    const row = { nombre };
    if (!c || !c.sistema) { row.tipo = val('c2k-tipo'); if (c) row.activo = !!val('c2k-act'); }
    if (C2.caja.conceptos.some(k => k.nombre.trim().toLowerCase() === nombre.toLowerCase() && k.tipo === (row.tipo || c.tipo) && String(k.id) !== String(id))) return mErr('Ya existe ese concepto');
    bloquear(true); mErr('');
    const res = id ? await SB.from('c2_conceptos').update(row).eq('id', id) : await SB.from('c2_conceptos').insert(row);
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    C2.cerrarModal(); toast('Concepto guardado ✓', 'ok');
    await cargarCaja(); C2.render();
  };

  // ── Vista ──
  function descMov(m) {
    if (m.ret) return 'Retención de ' + RET_N[m.ret] + (m.certificado ? ' · certificado ' + m.certificado : '');   // v3.9.204
    if (m.iva_pago_mes) return 'Pago IVA · ' + nomMes(m.iva_pago_mes);   // v3.9.203
    if (m.imp_ganancias) return 'Impuesto a las Ganancias · ' + (GAN_TIPOS[m.imp_ganancias] || m.imp_ganancias);   // v3.9.202
    if (m.retrib_factura_id) { const f = rfDe(m.retrib_factura_id); return 'Retribución · cobro factura ' + (f ? f.numero + ' · ' + bancoDisplay(f.banco) + ' · ' + nomMes(f.mes) : '—'); }   // v3.9.211
    if (m.factura_manual_id) { const f = facM(m.factura_manual_id); return 'Cobro factura ' + (f ? f.numero + ' · ' + f.cliente : '—'); }   // v3.9.201
    if (m.pago_id) { const p = C2.pg.items.find(x => String(x.id) === String(m.pago_id)); return 'Pagos · ' + (p ? p.detalle : '—'); }   // v3.9.167
    if (m.sueldo_liq_id) { const l = C2.sue.liq.find(x => String(x.id) === String(m.sueldo_liq_id)); const e = l && C2.sue.empl.find(x => String(x.id) === String(l.empleado_id)); return 'Sueldos · ' + (e ? e.nombre : '—'); }   // v3.9.99
    if (m.cba_tramite_id) { const c = cbaC(m.cba_concepto_id); return 'Trámite · ' + (c ? c.nombre : '—'); }
    if (m.copia_factura_id) { const f = C2.cop.fac.find(x => String(x.id) === String(m.copia_factura_id)); return (f && f.tipo !== 'copia' && COP_NOM[f.tipo] ? COP_NOM[f.tipo] : 'Copias') + ' · Cobro factura ' + (f ? f.numero : '—'); }   // v3.9.113
    if (m.soc_id) { const so = C2.soc.socs.find(x => String(x.id) === String(m.soc_id)); return (so && so.tipo === 'johndeere' ? 'John Deere' : 'Sociedades') + ' · ' + (m.soc_gasto ? ({ gestor: 'Gestor', registro: 'Registro', escribania: 'Escribanía', envio: 'Envío', legalizacion: 'Legalización', presupuesto: 'Transferencia del cliente', arancel: 'Arancel de registro', sellado_base: 'Sellado de base imponible', sellado_prenda: 'Sellado de prenda', otro: 'Otro gasto' }[m.soc_gasto] || 'Gasto') : 'Cobro factura ' + ((so && C2.soc.liq[String(so.id)] || {}).fac_numero || '')) + (so ? ' · ' + (so.nombre_sociedad || '') : ''); }   // v3.9.120
    if (m.copia_id) { const tp = copTipo(C2.cop.copias.find(x => String(x.id) === String(m.copia_id))); return (tp === 'copia' ? 'Copias' : COP_NOM[tp]) + ' · ' + ({ gestor: 'Gestor', registro: 'Registro', escribania: 'Escribanía', envio: 'Envío', legalizacion: 'Legalización', otros: 'Otros' }[m.copia_gasto] || (/^x/.test(m.copia_gasto || '') ? copGN(C2.cop.liq[String(m.copia_id)], m.copia_gasto) : 'Gasto')); }
    if (m.acuerdo_cuota_id) { const q = C2.acu.cuotas.find(x => String(x.id) === String(m.acuerdo_cuota_id)); const a = q && C2.acu.acs.find(x => String(x.id) === String(q.acuerdo_id)); return 'Acuerdos · ' + (a ? a.acreedor + ' · cuota ' + q.nro : '—'); }   // v3.9.138
    if (m.socio_gasto_id) { const g = C2.sg.items.find(x => String(x.id) === String(m.socio_gasto_id)); return g && g.socio === 'oficina' ? 'Oficina · ' + g.rubro : 'Socios · ' + (g ? ({ gustavo: 'Gustavo', terce: 'Terce' }[g.socio] || g.socio) + ' · ' + g.rubro : '—'); }   // v3.9.142   // v3.9.138
    if (m.gasto_cat_id) { const g = gcat(m.gasto_cat_id); return 'Gastos · ' + (g ? g.nombre : '—'); }
    if (m.tipo === 'transferencia') { const d = cuenta(m.cuenta_destino_id); const o = cuenta(m.cuenta_id); return 'Transferencia ' + (o ? o.nombre : '—') + ' → ' + (d ? d.nombre : '—'); }
    const k = concepto(m.concepto_id);
    return k ? k.nombre : (m.tipo === 'ingreso' ? 'Ingreso' : 'Egreso');
  }
  C2.cajaFiltrar = function (k, v) { C2.cajaF[k] = v; C2.render(); };

  function vistaCaja() {
    const k = C2.caja, w = C2.puedeEscribir();
    const head = `${kicker()}<div class="c2-h1">Caja y bancos</div>
      <div class="c2-sub">Saldos y movimientos de cada cuenta desde el ${fD(arranque())}.${w ? '' : SOLO_LECT}</div>`;
    if (k.err === 'faltaSQL') return head + avisoSQL('Caja y bancos', 'c2_etapa2.sql');
    if (k.err) return head + avisoCarga('Caja y bancos', k.err);
    const tabs = `<div class="c2-tabs"><button class="${C2.cajaTab === 'movimientos' ? 'on' : ''}" onclick="C2.cajaTab='movimientos';C2.render()">Movimientos</button><button class="${C2.cajaTab === 'config' ? 'on' : ''}" onclick="C2.cajaTab='config';C2.render()">Cuentas y conceptos</button></div>`;
    return head + tabs + (C2.cajaTab === 'config' ? vistaCajaConfig(w) : vistaCajaMovs(w));
  }

  // v3.9.198: ingresos/egresos cargados a mano en Caja sin categoría → no cuentan en la ganancia. Se revisan uno por uno.
  const sinCatRev = () => C2.caja.movs.filter(m => !m.anulado && !m.ajuste_caja && (m.tipo === 'ingreso' || m.tipo === 'egreso') && !m.gasto_cat_id && m.concepto_id
    && (() => { const c = C2.caja.conceptos.find(x => String(x.id) === String(m.concepto_id)); return c && !c.vinculo && !/impuesto/i.test(c.nombre || ''); })()
    && !m.solicitud_id && !m.cba_tramite_id && !m.copia_id && !m.soc_id && !m.sueldo_liq_id && !m.copia_factura_id && !m.pago_id && !m.factura_manual_id && !m.retrib_factura_id && !m.imp_ganancias && !m.iva_pago_mes)
    .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || b.id - a.id);
  function cajaRevisar(w) {
    const xs = sinCatRev(); if (!xs.length) return '';
    const cats = C2.caja.gcat.filter(g => g.activo);
    const abiertos = xs.filter(m => !C2.mesCerrado(m.fecha));
    const fila = m => { const c = cuenta(m.cuenta_id), cer = C2.mesCerrado(m.fecha);
      return `<tr><td style="white-space:nowrap">${fD(m.fecha)}</td><td><div style="font-weight:700">${esc(m.detalle || descMov(m))}</div><div class="c2-l2">${esc(descMov(m))} · ${esc(c ? c.nombre : '—')}</div></td>
        <td class="n ${m.tipo === 'ingreso' ? 'pos' : 'neg'}" style="font-weight:800">${m.tipo === 'ingreso' ? '+' : '−'}${$c(num(m.monto))}</td>
        <td style="white-space:nowrap;text-align:right">${cer ? '<span class="c2-f">mes cerrado</span>' : !w ? '' : `<select id="c2rv-${m.id}" style="max-width:170px"><option value="">— categoría —</option>${cats.map(g => `<option value="${g.id}">${esc(g.nombre)}</option>`).join('')}</select>
          <button class="c2-btn pri" style="padding:3px 10px;font-size:var(--c2-fs-sm)" onclick="C2.revCat(${m.id})">Guardar</button>
          <button class="c2-btn" style="padding:3px 10px;font-size:var(--c2-fs-sm)" title="Es un ajuste para nivelar la caja: no es ganancia ni gasto" onclick="C2.revAjuste(${m.id})">Es ajuste</button>`}</td></tr>`; };
    return `<details class="c2-mas" style="border-color:var(--c2-pend)"${C2._revOpen ? ' open' : ''} ontoggle="C2._revOpen=this.open"><summary>⚠️ Cargados sin categoría: no cuentan en la ganancia <span class="c2-b am" style="margin-left:auto;margin-right:8px">${abiertos.length} para revisar</span></summary>
      <div style="padding:0 20px 16px"><div class="c2-sub" style="margin-bottom:8px">Ponele categoría a los que son una ganancia o un gasto real. Si fue un ajuste para nivelar la caja, tocá "Es ajuste" y sale de la lista. Los de meses cerrados no se pueden cambiar.</div>
      <div style="overflow-x:auto"><table class="c2-t"><tbody>${xs.map(fila).join('')}</tbody></table></div></div></details>`;
  }
  C2.revCat = async function (id) {
    if (!C2.puedeEscribir()) return;
    const m = C2.caja.movs.find(x => String(x.id) === String(id)); if (!m) return;
    if (C2.mesCerrado(m.fecha)) { toast(msgCerrado(m.fecha), 'warn'); return; }
    const cat = val('c2rv-' + id); if (!cat) { toast('Elegí la categoría', 'warn'); return; }
    const r = await SB.from('c2_movimientos').update({ gasto_cat_id: Number(cat) }).eq('id', m.id).eq('anulado', false);
    if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_movimientos', m.id, [{ campo: 'gasto_cat_id', ant: null, nuevo: cat }]);
    m.gasto_cat_id = Number(cat); toast('Categoría guardada ✓ Ya cuenta en la ganancia', 'ok'); C2.render();
  };
  C2.revAjuste = async function (id) {
    if (!C2.puedeEscribir()) return;
    const m = C2.caja.movs.find(x => String(x.id) === String(id)); if (!m) return;
    if (C2.mesCerrado(m.fecha)) { toast(msgCerrado(m.fecha), 'warn'); return; }
    const r = await SB.from('c2_movimientos').update({ ajuste_caja: true }).eq('id', m.id).eq('anulado', false);
    if (r.error) { toast(/ajuste_caja/.test(r.error.message || '') ? 'Falta correr caja_ajuste.sql en Supabase' : 'Error: ' + errTxt(r.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_movimientos', m.id, [{ campo: 'ajuste_caja', ant: false, nuevo: true }]);
    m.ajuste_caja = true; toast('Marcado como ajuste de caja ✓', 'ok'); C2.render();
  };
  function vistaCajaMovs(w) {
    const k = C2.caja, f = C2.cajaF;
    if (!k.cuentas.length) return `<div class="c2-card c2-empty">Todavía no hay cuentas cargadas.${w ? `<br><br><button class="c2-btn pri" onclick="C2.cajaTab='config';C2.render();C2.abrirCuenta()">+ Cargar la primera cuenta</button>` : ''}</div>`;
    const activas = k.cuentas.filter(c => c.activa || C2.saldoCuenta(c) !== 0);
    const total = activas.reduce((s, c) => s + C2.saldoCuenta(c), 0);
    const tarjetas = activas.map(c => {
      const s = C2.saldoCuenta(c);
      const on = String(f.cuenta) === String(c.id);
      return `<div class="c2-cta${on ? ' on' : ''}" onclick="C2.cajaFiltrar('cuenta','${on ? '' : c.id}')" title="${on ? 'Ver todas' : 'Ver solo esta cuenta'}">
        <div class="l">${esc(c.nombre)} <span class="c2-b gy" style="font-size:var(--c2-fs-xs);padding:1px 6px">${esc(c.tipo)}</span>${c.activa ? '' : ' <span class="c2-b re" style="font-size:var(--c2-fs-xs);padding:1px 6px">inactiva</span>'}</div>
        <div class="v ${s < 0 ? 'neg' : ''}">${$c(s)}</div>
        <div class="c2-f" style="font-size:var(--c2-fs-xs)">inicial ${$c(num(c.saldo_inicial))} al ${fD(c.fecha_inicio)}</div></div>`;
    }).join('');
    let lista = k.movs.filter(m => {
      if (!f.anulados && m.anulado) return false;
      if (f.cuenta && String(m.cuenta_id) !== String(f.cuenta) && String(m.cuenta_destino_id) !== String(f.cuenta)) return false;
      if (f.desde && String(m.fecha) < f.desde) return false;
      if (f.hasta && String(m.fecha) > f.hasta) return false;
      if (f.concepto === 'transferencia' && m.tipo !== 'transferencia') return false;
      if (f.concepto && String(f.concepto).startsWith('g:')) { if (String(m.gasto_cat_id || '') !== f.concepto.slice(2)) return false; }
      else if (f.concepto && String(f.concepto).startsWith('t:')) { if (String(m.cba_concepto_id || '') !== f.concepto.slice(2)) return false; }
      else if (f.concepto && f.concepto !== 'transferencia' && String(m.concepto_id) !== String(f.concepto)) return false;
      if (f.q) {
        const r = m.solicitud_id ? (RECORDS || []).find(x => String(x.id) === String(m.solicitud_id)) : null;
        const tr = m.cba_tramite_id ? cbaT(m.cba_tramite_id) : null;
        const cp = m.copia_id ? C2.cop.copias.find(x => String(x.id) === String(m.copia_id)) : null;   // v3.9.113
        const so = m.soc_id ? C2.soc.socs.find(x => String(x.id) === String(m.soc_id)) : null;   // v3.9.120
        const t = [m.detalle, descMov(m), m.creado_por, r && r.nombrecliente, r && r.concesionaria, r && r.gestorAsignado, tr && tr.dominio, tr && tr.comprador, cp && cp.dominio, cp && cp.nombre, so && so.nombre_sociedad, so && so.cuit, m.monto].join(' ').toLowerCase();
        if (!t.includes(f.q.toLowerCase())) return false;
      }
      return true;
    });
    // saldo corrido (solo con una cuenta elegida)
    const saldoTras = {};
    if (f.cuenta) {
      const c = cuenta(f.cuenta);
      let s = num(c.saldo_inicial) || 0;
      k.movs.filter(m => efecto(m, c.id) !== 0).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || a.id - b.id)
        .forEach(m => { s += efecto(m, c.id); saldoTras[m.id] = s; });
    }
    // orden elegido; desempate por fecha y carga (más nuevo primero). Sin dato (p.ej. sin operación) va siempre al final.
    const cliente = m => { if (m.soc_id) { const so = C2.soc.socs.find(x => String(x.id) === String(m.soc_id)); return so ? String(so.nombre_sociedad || '').toUpperCase() : ''; } if (m.copia_id) { const c = C2.cop.copias.find(x => String(x.id) === String(m.copia_id)); return c ? String(c.dominio || '').toUpperCase() : ''; } if (m.cba_tramite_id) { const t = cbaT(m.cba_tramite_id); return t ? String(t.dominio || '').toUpperCase() : ''; } if (!m.solicitud_id) return ''; const r = (RECORDS || []).find(x => String(x.id) === String(m.solicitud_id)); return String((r && r.nombrecliente) || '').trim().toUpperCase(); };
    const montoCol = (m, lado) => {
      const v = num(m.monto) || 0;
      if (m.tipo === 'ingreso') return lado === 'ingreso' ? v : null;
      if (m.tipo === 'egreso') return lado === 'egreso' ? v : null;
      if (f.cuenta) return (String(m.cuenta_destino_id) === String(f.cuenta)) === (lado === 'ingreso') ? v : null;
      return lado === 'ingreso' ? v : null;
    };
    const claveOrden = {
      fecha: m => String(m.fecha),
      cuenta: m => { const c = cuenta(m.cuenta_id); return c ? c.nombre.toUpperCase() : ''; },
      concepto: m => descMov(m).toUpperCase(),
      detalle: m => String(m.detalle || '').trim().toUpperCase(),
      operacion: cliente,
      ingreso: m => montoCol(m, 'ingreso'),
      egreso: m => montoCol(m, 'egreso'),
      usuario: m => String(m.creado_por || '').toUpperCase()
    };
    const ko = claveOrden[C2.cajaOrden.k] || claveOrden.fecha, sg = C2.cajaOrden.dir === 'asc' ? 1 : -1;
    const vacio = v => v === null || v === '';
    lista.sort((a, b) => {
      const va = ko(a), vb = ko(b);
      if (vacio(va) !== vacio(vb)) return vacio(va) ? 1 : -1;
      if (!vacio(va)) {
        const c = typeof va === 'number' ? va - vb : String(va).localeCompare(String(vb), 'es');
        if (c) return c * sg;
      }
      return String(b.fecha).localeCompare(String(a.fecha)) || b.id - a.id;
    });
    const th = (k, t, cls) => { const on = C2.cajaOrden.k === k; return `<th${cls ? ' class="' + cls + '"' : ''} style="cursor:pointer;user-select:none${on ? ';color:var(--c2-acc)' : ''}" onclick="C2.cajaOrdenar('${k}')" title="Ordenar">${t}${on ? (C2.cajaOrden.dir === 'asc' ? ' ▲' : ' ▼') : ''}</th>`; };
    let ing = 0, egr = 0;
    lista.forEach(m => {
      if (m.anulado || m.tipo === 'transferencia' && !f.cuenta) return;
      const v = f.cuenta ? efecto(m, f.cuenta) : (m.tipo === 'ingreso' ? num(m.monto) : -num(m.monto));
      if (v > 0) ing += v; else egr -= v;
    });
    const filas = lista.map(m => {
      const c = cuenta(m.cuenta_id);
      const r = m.solicitud_id ? (RECORDS || []).find(x => String(x.id) === String(m.solicitud_id)) : null;
      const v = num(m.monto) || 0;
      let colI = '', colE = '';
      if (m.tipo === 'ingreso') colI = $c(v);
      else if (m.tipo === 'egreso') colE = $c(v);
      else if (f.cuenta) { if (String(m.cuenta_destino_id) === String(f.cuenta)) colI = $c(v); else colE = $c(v); }
      else colI = '<span style="color:var(--muted)">⇄ ' + $c(v) + '</span>';
      const st = m.anulado ? ' style="opacity:.5;text-decoration:line-through"' : '';
      const resal = String(C2._resaltar || '') === String(m.id);
      return `<tr${resal ? ' id="c2-resaltado" style="background:var(--c2-acc-soft);box-shadow:inset 3px 0 0 var(--c2-acc)"' : ''}${m.anulado ? ` title="Anulado por ${esc(m.anulado_por || '—')}: ${esc(m.motivo_anulacion || '')}"` : ''}>
        <td style="white-space:nowrap"${st}>${fD(m.fecha)}</td>
        <td${st}>${esc(c ? c.nombre : '—')}${m.tipo === 'transferencia' && cuenta(m.cuenta_destino_id) ? ' → ' + esc(cuenta(m.cuenta_destino_id).nombre) : ''}</td>
        <td${st}>${esc(descMov(m))}${m.anulado ? ' <span class="c2-b re" style="text-decoration:none">anulado</span>' : ''}</td>
        <td${st}>${esc(m.detalle || '')}${m.anulado ? `<div class="c2-f" style="font-size:var(--c2-fs-xs);text-decoration:none">Motivo: ${esc(m.motivo_anulacion || '—')}</div>` : ''}</td>
        <td>${r ? `<a href="#" onclick="C2.ir('liquidacion','${esc(r.id)}');return false">${esc(r.nombrecliente || r.id)}</a>` : m.cba_tramite_id ? (() => { const t = cbaT(m.cba_tramite_id); return t ? `<a href="#" onclick="C2.verTramite(${t.id});return false" title="Trámite de Córdoba">📍 ${esc(t.dominio || '—')}</a>` : '📍 trámite'; })() : m.copia_id ? (() => { const c = C2.cop.copias.find(x => String(x.id) === String(m.copia_id)); return c ? `<a href="#" onclick="C2.verCopiaContab('${esc(c.id)}');return false" title="${copTipo(c) === 'copia' ? 'Copia registral' : COP_NOM[copTipo(c)]}">${({ empleado: '🏦', informe: '📑' })[copTipo(c)] || '📋'} ${esc(c.dominio || '—')}</a>` : '📋 copia'; })() : m.copia_factura_id ? (() => { const f = C2.cop.fac.find(x => String(x.id) === String(m.copia_factura_id)); const tp = facTipo(f); return `<a href="#" onclick="C2.copTab='facturas';C2.copFacId=${Number(m.copia_factura_id)};C2.ir('${COP_SEC[tp]}');return false">${({ empleado: '🏦', informe: '📑' })[tp] || '📋'} factura</a>`; })() : m.soc_id ? (() => { const so = C2.soc.socs.find(x => String(x.id) === String(m.soc_id)); return `<a href="#" onclick="C2.verSocContab('${esc(m.soc_id)}');return false" title="Sociedad">🏛️ ${esc(so ? so.nombre_sociedad || '—' : 'sociedad')}</a>`; })() : ''}</td>
        <td class="n pos"${st}>${colI}</td>
        <td class="n neg"${st}>${colE}</td>
        ${f.cuenta ? `<td class="n" style="font-weight:700">${m.anulado ? '' : $c(saldoTras[m.id])}</td>` : ''}
        <td style="font-size:var(--c2-fs-sm);color:var(--muted)">${esc(m.creado_por || '—')}</td>
        <td>${w && !m.anulado ? `<button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" onclick="C2.abrirAnular('${m.id}')">Anular</button>` : ''}</td>
      </tr>`;
    }).join('');
    const conOpts = k.conceptos.map(c => `<option value="${c.id}"${String(f.concepto) === String(c.id) ? ' selected' : ''}>${esc(c.nombre)}</option>`).join('')
      + (k.cba.con.length ? '<optgroup label="Trámites Córdoba">' + k.cba.con.map(c => `<option value="t:${c.id}"${f.concepto === 't:' + c.id ? ' selected' : ''}>${esc(c.nombre)}</option>`).join('') + '</optgroup>' : '')
      + (k.gcat.length ? '<optgroup label="Gastos">' + k.gcat.map(g => `<option value="g:${g.id}"${f.concepto === 'g:' + g.id ? ' selected' : ''}>${esc(g.nombre)}</option>`).join('') + '</optgroup>' : '');
    return `
      <div class="c2-ctas">${tarjetas}<div class="c2-cta tot"><div class="l">Total en cuentas</div><div class="v ${total < 0 ? 'neg' : ''}">${$c(total)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${activas.length} cuenta${activas.length !== 1 ? 's' : ''}</div></div>${cajaDisponible(total)}</div>
      ${cajaRevisar(w)}
      ${w ? `<div style="display:flex;gap:10px;flex-wrap:wrap;margin:4px 0 14px">
        <button class="c2-btn pri" onclick="C2.abrirMov('ingreso')">💰 Ingreso</button>
        <button class="c2-btn pri" onclick="C2.abrirMov('egreso')">💸 Egreso</button>
        <button class="c2-btn" onclick="C2.abrirMov('transferencia')">⇄ Transferencia</button></div>` : ''}
      <div class="c2-card">
        <div class="c2-fil" style="margin-top:0">
          <select onchange="C2.cajaFiltrar('cuenta',this.value)"><option value="">Todas las cuentas</option>${k.cuentas.map(c => `<option value="${c.id}"${String(f.cuenta) === String(c.id) ? ' selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select>
          <select onchange="C2.cajaFiltrar('concepto',this.value)"><option value="">Todos los conceptos</option><option value="transferencia"${f.concepto === 'transferencia' ? ' selected' : ''}>Transferencias</option>${conOpts}</select>
          <span class="c2-kick">desde</span><input type="date" value="${f.desde}" onchange="C2.cajaFiltrar('desde',this.value)">
          <span class="c2-kick">hasta</span><input type="date" value="${f.hasta}" onchange="C2.cajaFiltrar('hasta',this.value)">
          <input id="c2-cq" placeholder="🔍 Detalle, cliente, agencia…" value="${esc(f.q)}" oninput="C2.cajaF.q=this.value;clearTimeout(C2._t);C2._t=setTimeout(()=>{C2.render();const i=document.getElementById('c2-cq');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)" style="min-width:200px">
          <label class="c2-kick" style="display:flex;gap:5px;align-items:center"><input type="checkbox"${f.anulados ? ' checked' : ''} onchange="C2.cajaFiltrar('anulados',this.checked)"> ver anulados</label>
          <button class="c2-btn" onclick="C2.cajaF={cuenta:'',desde:'',hasta:'',concepto:'',q:'',anulados:false};C2.render()">✕ Limpiar</button>
        </div>
        ${(() => {
          const act = [];
          if (f.cuenta) { const c = cuenta(f.cuenta); act.push('cuenta <b>' + esc(c ? c.nombre : '?') + '</b>'); }
          if (f.concepto) act.push('concepto <b>' + esc(f.concepto === 'transferencia' ? 'Transferencias' : String(f.concepto).startsWith('g:') ? 'Gastos · ' + ((gcat(f.concepto.slice(2)) || {}).nombre || '?') : String(f.concepto).startsWith('t:') ? 'Trámite · ' + ((cbaC(f.concepto.slice(2)) || {}).nombre || '?') : (concepto(f.concepto) || {}).nombre || '?') + '</b>');
          if (f.desde) act.push('desde <b>' + fD(f.desde) + '</b>');
          if (f.hasta) act.push('hasta <b>' + fD(f.hasta) + '</b>');
          if (f.q) act.push('búsqueda <b>“' + esc(f.q) + '”</b>');
          return act.length ? `<div class="c2-note" style="margin-bottom:10px;background:var(--c2-pend-bg)">🔍 Filtrando por ${act.join(' · ')}. Puede haber movimientos que no se ven. <a href="#" onclick="C2.cajaF={cuenta:'',desde:'',hasta:'',concepto:'',q:'',anulados:false};C2._resaltar=null;C2.render();return false"><b>Ver todos</b></a></div>` : '';
        })()}
        <div class="c2-sub" style="margin-bottom:8px">Tocá un encabezado para ordenar${C2.cajaOrden.k !== 'fecha' ? ` · <a href="#" onclick="C2.cajaOrden={k:'fecha',dir:'desc'};C2.render();return false">volver a ordenar por fecha</a>` : ''} · ${lista.length} movimiento${lista.length !== 1 ? 's' : ''} · Ingresos <b class="pos">${$c(ing)}</b> · Egresos <b class="neg">${$c(egr)}</b>${f.cuenta ? '' : ' · (las transferencias no suman: con todas las cuentas se compensan)'}</div>
        <div style="overflow-x:auto">
        ${lista.length ? `<table class="c2-t ancha"><thead><tr>${th('fecha', 'Fecha')}${th('cuenta', 'Cuenta')}${th('concepto', 'Concepto')}${th('detalle', 'Detalle')}${th('operacion', 'Operación (cliente)')}${th('ingreso', 'Ingreso', 'n')}${th('egreso', 'Egreso', 'n')}${f.cuenta ? '<th class="n">Saldo</th>' : ''}${th('usuario', 'Cargó')}<th></th></tr></thead><tbody>${filas}
          <tr class="tot"><td colspan="5">Total (${lista.length} movimiento${lista.length !== 1 ? 's' : ''})</td><td class="n pos">${$c(ing)}</td><td class="n neg">${$c(egr)}</td>${f.cuenta ? '<td></td>' : ''}<td colspan="2"></td></tr></tbody></table>`
        : '<div class="c2-empty">No hay movimientos con estos filtros.<br><a href="#" onclick="C2.cajaF={cuenta:\'\',desde:\'\',hasta:\'\',concepto:\'\',q:\'\',anulados:false};C2.render();return false">✕ Limpiar filtros</a></div>'}
        </div>
      </div>`;
  }

  function vistaCajaConfig(w) {
    const k = C2.caja;
    const usos = id => k.movs.filter(m => !m.anulado && (String(m.cuenta_id) === String(id) || String(m.cuenta_destino_id) === String(id))).length;
    const fC = k.cuentas.map(c => `<tr>
        <td style="font-weight:700">${esc(c.nombre)}</td><td>${esc(c.tipo)}</td><td>${fD(c.fecha_inicio)}</td>
        <td class="n">${$c(num(c.saldo_inicial))}</td><td class="n" style="font-weight:700">${$c(C2.saldoCuenta(c))}</td>
        <td class="n">${usos(c.id)}</td>
        <td><span class="c2-b ${c.activa ? 'gr' : 'gy'}">${c.activa ? 'activa' : 'inactiva'}</span></td>
        <td style="white-space:nowrap">${w ? `<button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" onclick="C2.abrirCuenta(${c.id})">Editar</button>` : ''}${w && !usos(c.id) ? ` <button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm);color:var(--c2-neg);border-color:var(--c2-neg-line)" onclick="C2.abrirEliminarCuenta(${c.id})" title="Solo cuentas sin movimientos activos">Eliminar</button>` : ''}</td></tr>`).join('');
    const vin = { liquidacion: 'Liquidación del banco', agencia: 'Pago agencia', retribucion: 'Retribución banco', gestor: 'Pago gestor', comercial: 'Pago com. comercial', extras: 'Pagos extras' };
    const fK = k.conceptos.map(c => `<tr>
        <td style="font-weight:700">${esc(c.nombre)}</td>
        <td><span class="c2-b ${c.tipo === 'ingreso' ? 'gr' : 're'}">${c.tipo}</span></td>
        <td>${c.vinculo ? '<span class="c2-b bl">' + vin[c.vinculo] + '</span>' : '<span style="color:var(--muted)">manual</span>'}</td>
        <td><span class="c2-b ${c.activo ? 'gr' : 'gy'}">${c.activo ? 'activo' : 'inactivo'}</span></td>
        <td>${w ? `<button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" onclick="C2.abrirConcepto(${c.id})">Editar</button>` : ''}</td></tr>`).join('');
    return `
      <div class="c2-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><h3>Cuentas</h3><div class="c2-sub">Cada cuenta arranca con su saldo inicial a su fecha de arranque. Caja arranca el <b>${fD(arranque())}</b> (la fecha más antigua de las cuentas activas).<br>Para cargar operaciones anteriores, editá la cuenta: poné una fecha de arranque más vieja y el saldo que tenía <b>ese día</b> según el extracto.</div></div>
        ${w ? '<button class="c2-btn pri" onclick="C2.abrirCuenta()">+ Nueva cuenta</button>' : ''}</div>
        <div style="overflow-x:auto;margin-top:10px">${k.cuentas.length ? `<table class="c2-t"><thead><tr><th>Nombre</th><th>Tipo</th><th>Arranque</th><th class="n">Saldo inicial</th><th class="n">Saldo actual</th><th class="n">Movs.</th><th>Estado</th><th></th></tr></thead><tbody>${fC}</tbody></table>` : '<div class="c2-empty">Sin cuentas</div>'}</div>
      </div>
      <div class="c2-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><h3>Conceptos</h3><div class="c2-sub">Los de sistema (en azul) los usan los botones de cada operación.</div></div>
        ${w ? '<button class="c2-btn pri" onclick="C2.abrirConcepto()">+ Nuevo concepto</button>' : ''}</div>
        <div style="overflow-x:auto;margin-top:10px"><table class="c2-t"><thead><tr><th>Concepto</th><th>Tipo</th><th>Uso</th><th>Estado</th><th></th></tr></thead><tbody>${fK || '<tr><td colspan="5" class="c2-empty">Sin conceptos</td></tr>'}</tbody></table></div>
      </div>`;
  }

  // Bloque "en caja" de cada paso del recorrido de una operación
  C2.pasoCaja = function (x, vinculo, yaHecho) {
    if (!C2.caja.ok) return '';
    if (x.finso && vinculo === 'agencia') {   // v3.9.213: la paga Finso → solo la fecha
      if (yaHecho) return `<div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:3px;color:var(--c2-gris2)">pagada por Finso (no sale de Caja)${C2.puedeEscribir() ? ` · <a href="#" onclick="C2.finsoAgencia('${esc(x.r.id)}');return false">cambiar</a>` : ''}</div>`;
      return C2.puedeEscribir() ? `<button class="c2-btn pri" style="padding:4px 10px;font-size:var(--c2-fs-sm);margin-top:6px" onclick="C2.finsoAgencia('${esc(x.r.id)}')">Marcar pagada por Finso</button>` : '';
    }
    const m = movsOp(x.r.id, vinculo)[0];
    if (m) { const c = cuenta(m.cuenta_id), im = impDePago(m); return `<div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:3px">💰 en caja: ${esc(c ? c.nombre : '—')} · ${fD(m.fecha)} · ${$c(num(m.monto))} · <a href="#" onclick="C2.verMov('${m.id}');return false">ver en caja ›</a>${im ? '<br>🧾 impuesto 1,2 %: −' + $c(num(im.monto)) : ''}</div>`; }
    if (yaHecho) {
      const fv = fechaVieja(x, vinculo);
      const nota = '<div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:3px;color:var(--c2-gris2)">' + (fv && fv < arranque() ? 'anterior al arranque de Caja (' + fD(arranque()) + ')' : 'sin movimiento en caja (registrado en la Contabilidad vieja)') + '</div>';
      if (fv && fv < arranque() || !C2.puedeEscribir()) return nota;
      return nota + `<button class="c2-btn" style="padding:4px 10px;font-size:var(--c2-fs-sm);margin-top:6px;border-color:var(--c2-acc);color:var(--c2-acc)" onclick="C2.abrirPago('${esc(x.r.id)}','${vinculo}',true)">Pasar a caja</button>`;
    }
    if (!C2.puedeEscribir()) return '';
    const lbl = { liquidacion: x.finso ? 'Registrar comisión de Finso (' + $c(x.cobroFinso) + ')' : 'Registrar ingreso', agencia: 'Pagar agencia', retribucion: 'Registrar cobro', gestor: 'Pagar gestor', comercial: 'Pagar comisión', extras: 'Pagar extras' }[vinculo];
    return `<button class="c2-btn pri" style="padding:4px 10px;font-size:var(--c2-fs-sm);margin-top:6px" onclick="C2.abrirPago('${esc(x.r.id)}','${vinculo}')">${lbl}</button>`;
  };
  // Abre Caja y bancos en la cuenta del movimiento y lo resalta
  C2.verMov = function (movId) {
    const m = C2.caja.movs.find(x => String(x.id) === String(movId)); if (!m) return;
    C2.cajaF = { cuenta: String(m.cuenta_id), desde: '', hasta: '', concepto: '', q: '', anulados: !!m.anulado };
    C2.cajaOrden = { k: 'fecha', dir: 'desc' };
    C2._resaltar = m.id; C2._mantenerFiltro = true;
    C2.ir('caja');
    setTimeout(() => { const t = document.getElementById('c2-resaltado'); if (t) t.scrollIntoView({ block: 'center' }); }, 60);
  };
  C2.movsOperacionHTML = function (x) {
    if (!C2.caja.ok) return '';
    const ms = C2.caja.movs.filter(m => String(m.solicitud_id) === String(x.r.id)).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || a.id - b.id);
    if (!ms.length) return '';
    return `<div class="c2-card"><h3>Movimientos en Caja y bancos</h3><table class="c2-t" style="margin-top:8px"><tbody>${ms.map(m => {
      const c = cuenta(m.cuenta_id);
      return `<tr${m.anulado ? ' style="opacity:.5"' : ''}><td style="white-space:nowrap">${fD(m.fecha)}</td><td>${esc(descMov(m))}${m.anulado ? ' <span class="c2-b re">anulado</span>' : ''}<div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(c ? c.nombre : '—')}</div></td><td class="n ${m.tipo === 'ingreso' ? 'pos' : 'neg'}">${m.tipo === 'ingreso' ? '+' : '−'}${$c(num(m.monto))}</td></tr>`;
    }).join('')}</tbody></table></div>`;
  };


  // ══════════════════════════════════════════════════════════════
  // ETAPA 3 — COBRAR Y PAGAR (v3.9.41)
  // Pendientes de operaciones Liquidado/Pagado, agrupados por agencia / gestor / banco.
  // Los botones usan C2.abrirPago (mismo flujo que el detalle de la operación).
  // ══════════════════════════════════════════════════════════════
  C2.cpTab = 'agencia';
  C2.cpQ = '';
  C2.cpAbiertos = {};
  const CP_TABS = [
    ['agencia', 'Agencias a pagar', 'pagar'],
    ['gestor', 'Gestores a pagar', 'pagar'],
    ['comercial', 'Comisiones comerciales a pagar', 'pagar'],
    ['extras', 'Pagos extras a pagar', 'pagar'],
    ['retribucion', 'Retribuciones a cobrar', 'cobrar'],
    ['liquidacion', 'Liquidaciones a ingresar en caja', 'caja'],
    ['pasar', 'Para pasar a caja', 'caja']
  ];

  // Devuelve [{vinculo, x, monto, desde, dias, grupo, accion:'pagar'|'pasar'}]
  C2.pendientes = function () {
    const out = [];
    const ops = (RECORDS || []).filter(r => r.creditoEstado === 'Liquidado' || r.creditoEstado === 'Pagado').map(C2.calc);
    const fl = x => x.fechaLiq ? String(x.fechaLiq).slice(0, 10) : '';
    const add = (tab, vinculo, x, monto, grupo, accion, desde) => {
      const d = desde || fl(x);
      out.push({ tab, vinculo, x, monto, grupo: String(grupo || '').trim() || '(sin dato)', accion, desde: d, dias: dias(d) });
    };
    ops.forEach(x => {
      if (!x.agenciaPagada) add('agencia', 'agencia', x, x.aLiquidar, x.r.concesionaria, 'pagar');
      if (!x.gestorPagado && x.it.gest.valor + x.gestoria > 0) add('gestor', 'gestor', x, x.it.gest.valor + x.gestoria, x.r.gestorAsignado, 'pagar');
      if (C2.caja.ok && !x.finso && x.comCom > 0 && !x.comercialPagado && !comercialAntes(x)) add('comercial', 'comercial', x, x.comCom, x.r.concesionaria, 'pagar');
      if (C2.caja.ok && x.extras > 0 && !x.extrasPagado && !comercialAntes(x)) add('extras', 'extras', x, x.extras, x.r.concesionaria, 'pagar');
      if (!x.retribCobrada && x.it.retrib.valor > 0) add('retribucion', 'retribucion', x, x.it.retrib.valor, bancoDisplay(x.banco), 'pagar');
      if (C2.caja.ok) {
        if (fl(x) && fl(x) >= arranque() && !movsOp(x.r.id, 'liquidacion').length) add('liquidacion', 'liquidacion', x, x.finso ? x.cobroFinso : x.I, x.finso ? 'Comisión de Finso · ' + bancoDisplay(x.banco) : bancoDisplay(x.banco), 'pagar');
        [['agencia', x.agenciaPagada, x.aLiquidar, x.r.concesionaria], ['gestor', x.gestorPagado, x.it.gest.valor + x.gestoria, x.r.gestorAsignado], ['retribucion', x.retribCobrada, x.it.retrib.valor, bancoDisplay(x.banco)]]
          .forEach(([v, hecho, monto]) => {
            const fv = fechaVieja(x, v);
            if (hecho && fv && fv >= arranque() && !movsOp(x.r.id, v).length && !(v === 'retribucion' && C2.mesCerrado(fv)) && !(v === 'agencia' && x.finso)) out.push({ tab: 'pasar', vinculo: v, x, monto, grupo: VINC[v].t, accion: 'pasar', desde: fv, dias: dias(fv) });
          });
      }
    });
    return out;
  };

  C2.cpToggle = function (key, open) { C2.cpAbiertos[key] = open; };

  // v3.9.138: Cobrar y pagar = todo el negocio (pestaña principal) + el detalle de la Comer
  // ══ v3.9.201: FACTURAS — todas las facturas juntas (las de las operaciones y las hechas a mano) con su seguimiento ══
  // Las de las operaciones se leen de donde ya están (Banco: c2_copias_facturas · Sociedades/John Deere: c2_soc_liq).
  // Las hechas a mano: c2_facturas; su cobro es un ingreso en Caja con factura_manual_id y suma a la ganancia sin IVA.
  // Vencimiento y notas: en la factura a mano, o en c2_fac_seg para las de las operaciones. SQL: facturas.sql
  C2.fac = { ok: false, err: null, items: [], seg: {}, ganPct: 35 };
  async function cargarFacturas() {
    const k = C2.fac;
    try {
      const [a, b, c] = await Promise.all([_sbAll(() => SB.from('c2_facturas').select('*').order('id')), SB.from('c2_fac_seg').select('*'), SB.from('c2_soc_config').select('clave,valor').eq('clave', 'ganancias_pct')]);
      const e = a.error || b.error; if (e) throw e;
      { const v = !c.error && c.data && c.data[0] ? num(c.data[0].valor) : null; k.ganPct = v === null || v === undefined ? 35 : v; }   // v3.9.202
      k.items = a.data || []; k.seg = {}; (b.data || []).forEach(x => { k.seg[x.clave] = x; }); k.ok = true; k.err = null;
    } catch (e) { k.ok = false; k.err = e; k.items = []; k.seg = {}; }
  }
  const facM = id => C2.fac.items.find(f => String(f.id) === String(id));
  const facMCobros = id => C2.caja.movs.filter(m => !m.anulado && m.tipo === 'ingreso' && m.factura_manual_id && String(m.factura_manual_id) === String(id)).concat(retPs('factura_manual_id', id));   // v3.9.204: + retenciones
  const notasDe = v => Array.isArray(v) ? v : typeof v === 'string' ? (() => { try { return JSON.parse(v) || []; } catch (e) { return []; } })() : [];
  function facTodas() {
    const out = [], q = x => String(x).replace(/'/g, "\\'"), nOp = n => n + ' operaci' + (n !== 1 ? 'ones' : 'ón');
    const add = o => {
      const sg = o.manual ? null : C2.fac.seg[o.key];
      if (!o.manual) { o.vence = sg && sg.vence ? sg.vence : null; o.notas = sg ? sg.notas : []; }
      o.notas = notasDe(o.notas); o.total = r2(o.total); o.cobrado = r2(o.cobrado); o.saldo = r2(Math.max(o.total - o.cobrado, 0));
      o.estado = o.anulada ? 'anulada' : o.saldo < 0.5 ? 'cobrada' : o.cobrado >= 0.5 ? 'parcial' : 'pendiente';
      o.vencida = !o.anulada && o.saldo >= 0.5 && !!o.vence && String(o.vence).slice(0, 10) < hoy();
      o.diasVenc = o.vencida ? dias(o.vence) : null;
      // v3.9.202: Impuesto a las Ganancias de la factura = lo cargado a mano, o el % sobre lo ganado (sin IVA − gastos)
      { const man = o.manual ? (facM(o.id) || {}).ganancias : sg ? sg.ganancias : null, v = num(man);
        o.ganBase = r2(o.ganBase || 0); o.ganManual = v !== null && v !== undefined && man !== null && man !== '';
        o.ganImp = o.anulada ? 0 : o.ganManual ? r2(v) : r2(Math.max(0, o.ganBase) * (C2.fac.ganPct || 0) / 100); }
      out.push(o);
    };
    if (C2.cop.ok && C2.caja.ok) C2.cop.fac.filter(f => !f.anulada).forEach(f => {
      const t = facTipo(f), sec = COP_SEC[t]; if (!C2.puedeSeccion(sec)) return;
      const x = copFacCalc(f);
      add({ key: 'copfac:' + f.id, origen: 'banco', area: f.tipo === 'varios' ? 'Banco · varios' : COP_NOM[t] || 'Banco', numero: f.numero, fecha: String(f.fecha).slice(0, 10), cliente: f.banco ? bancoDisplay(f.banco) : 'Banco', det: nOp(x.copias.length), neto: r2(x.total - x.P.iva), iva: x.P.iva, total: x.total, cobrado: x.cobrado, movs: x.movs, ganBase: x.copias.reduce((a, c) => a + (C2.copCalc(c).ganancia || 0), 0),
        ir: `C2.ir('${sec}');C2.copTab='facturas';C2.copFacId='${q(f.id)}';C2.render()`, cobrar: `C2.copCobrar('${q(f.id)}')` });
    });
    const socMulti = new Set(socGrupos('sociedad').filter(g => g.ops.length > 1).map(g => String(g.numero).trim().toLowerCase()));   // v3.9.212
    if (C2.soc.ok && C2.caja.ok && C2.puedeSeccion('sociedades')) socGrupos('sociedad').filter(g => g.ops.length > 1).forEach(g => {
      const k = String(g.numero).trim().toLowerCase(), op = g.ops.find(o => o.saldo >= 0.5) || g.ops[0];
      add({ key: 'socg:' + k, origen: 'socg', area: 'Sociedades', numero: g.numero, fecha: String(g.fecha).slice(0, 10), cliente: g.ops[0].s.nombre_sociedad || '—', det: nOp(g.ops.length) + (g.ops[0].s.cuit ? ' · CUIT ' + g.ops[0].s.cuit : ''), neto: r2(g.total - g.i), iva: r2(g.i), total: g.total, cobrado: g.cobrado, movs: g.movs, ganBase: g.ops.reduce((a, o) => a + (o.ganancia || 0), 0),
        ir: `C2.ir('sociedades')`, cobrar: `C2.socPagado('${q(op.s.id)}')` });
    });
    if (C2.soc.ok && C2.caja.ok && C2.puedeSeccion('sociedades')) C2.soc.socs.filter(x => socTipo(x) !== 'johndeere').map(C2.socCalc).filter(x => x.facturada && !socMulti.has(String(x.fac.numero).trim().toLowerCase())).forEach(x => add({
      key: 'soc:' + x.s.id, origen: 'soc', area: 'Sociedades', numero: x.fac.numero, fecha: String(x.fac.fecha).slice(0, 10), cliente: x.s.nombre_sociedad || '—', det: x.s.cuit ? 'CUIT ' + x.s.cuit : '', neto: r2(x.total - (x.iva || 0)), iva: r2(x.iva || 0), total: x.total, cobrado: x.cobrado, movs: x.cobros || [], ganBase: x.ganancia || 0,
      ir: `C2.verSocContab('${q(x.s.id)}')`, cobrar: `C2.socCobrar('${q(x.s.id)}')` }));
    if (C2.soc.ok && C2.caja.ok && C2.puedeSeccion('johndeere')) jdFacs().forEach(g => {
      const k = String(g.numero).trim().toLowerCase(), op = g.ops.find(o => o.saldo >= 0.5) || g.ops[0];
      add({ key: 'jd:' + k, origen: 'jd', area: 'John Deere', numero: g.numero, fecha: String(g.fecha).slice(0, 10), cliente: 'John Deere', det: nOp(g.ops.length), neto: r2(g.total - g.i), iva: r2(g.i), total: g.total, cobrado: g.cobrado, movs: g.movs, ganBase: g.ops.reduce((a, o) => a + (o.ganancia || 0), 0),
        ir: `C2.ir('johndeere');C2.socTab='facturas';C2.jdFacK='${esc(k).replace(/'/g, '')}';C2.render()`, cobrar: `C2.socPagado('${q(op.s.id)}')` });
    });
    if (C2.rf.ok && C2.caja.ok && C2.puedeSeccion('cobrarpagar')) C2.rf.items.filter(f => !f.anulada).forEach(f => { const x = rfCalc(f);   // v3.9.211
      add({ key: 'retf:' + f.id, origen: 'retrib', area: 'Retribución', numero: f.numero, fecha: String(f.fecha).slice(0, 10), cliente: bancoDisplay(f.banco), det: 'Liquidaciones de ' + nomMes(f.mes) + ' · ' + nOp(x.ops.length), neto: x.neto, iva: x.iva, total: x.total, cobrado: x.cobrado, movs: x.movs, ganBase: x.neto,
        ir: rfIr(), cobrar: `C2.rfCobrar(${f.id})` }); });
    if (C2.fac.ok) C2.fac.items.forEach(f => {
      const movs = C2.caja.ok ? facMCobros(f.id) : [];
      add({ key: 'man:' + f.id, id: f.id, manual: true, origen: 'manual', area: 'Hecha a mano', numero: f.numero, fecha: String(f.fecha).slice(0, 10), cliente: f.cliente || '—', det: f.concepto || '', cuit: f.cuit || '', neto: num(f.neto) || 0, iva: num(f.iva) || 0, total: num(f.total) || 0, ganBase: num(f.neto) || 0,
        cobrado: movs.reduce((a, m) => a + (num(m.monto) || 0), 0), movs, anulada: !!f.anulada, vence: f.vence || null, notas: f.notas, ir: `C2.facVer('man:${f.id}')`, cobrar: `C2.facCobrar('${f.id}')` });
    });
    return out.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.numero).localeCompare(String(a.numero)));
  }
  const facBadge = o => o.estado === 'anulada' ? '<span class="c2-b gy">Anulada</span>' : o.estado === 'cobrada' ? '<span class="c2-b gr">Cobrada</span>'
    : o.vencida ? `<span class="c2-b re">Vencida ${o.diasVenc} d</span>` : o.estado === 'parcial' ? '<span class="c2-b am">Cobro parcial</span>' : '<span class="c2-b bl">Sin cobrar</span>';
  C2.facF = { q: '', estado: 'abiertas', origen: '', mes: '' };
  function vistaFacturas() {
    const w = C2.puedeEscribir() && C2.caja.ok, f = C2.facF, ym = hoy().slice(0, 7);
    const head = `${kicker()}<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start"><div><div class="c2-h1">Facturas</div>
      <div class="c2-sub">Todas las facturas juntas: las que salen de las operaciones (Banco, Sociedades, John Deere) y las que hacés a mano. Qué se cobró, qué falta y qué está vencido.</div></div>
      ${w ? `<button class="c2-btn pri" onclick="C2.facElegir()">＋ Nueva factura</button>` : ''}</div>`;
    if (!C2.caja.ok) return head + aviso('Caja no está disponible', 'Las facturas necesitan los movimientos de Caja para saber qué se cobró.');
    const sinSQL = !C2.fac.ok ? (C2.fac.err && /c2_facturas|c2_fac_seg|factura_manual/.test(errTxt(C2.fac.err)) ? avisoSQL('las facturas hechas a mano', 'facturas.sql') : C2.fac.err ? avisoCarga('las facturas hechas a mano', C2.fac.err) : '') : '';
    const T = facTodas(), vivas = T.filter(o => !o.anulada), S = arr => r2(arr.reduce((a, o) => a + o.saldo, 0));
    const abiertas = vivas.filter(o => o.saldo >= 0.5), venc = abiertas.filter(o => o.vencida), delMes = vivas.filter(o => o.fecha.slice(0, 7) === ym);
    const cobMes = r2(vivas.reduce((a, o) => a + o.movs.filter(m => !m.ret && String(m.fecha).slice(0, 7) === ym).reduce((b, m) => b + (num(m.monto) || 0), 0), 0));
    const kp = (l, v, cls, sub, js, on) => `<div class="c2-kpi c2-kpi-click${on ? ' on' : ''}" onclick="${js}"><div class="l">${l}</div><div class="v ${cls}">${v}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${sub}</div></div>`;
    const kpis = `<div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
      ${kp('Falta cobrar', $c(S(abiertas)), 'pos', `${abiertas.length} factura${abiertas.length !== 1 ? 's' : ''}`, "C2.facF.estado='abiertas';C2.facF.mes='';C2.render()", f.estado === 'abiertas' && !f.mes)}
      ${kp('🔴 Vencidas', $c(S(venc)), venc.length ? 'neg' : '', venc.length ? `${venc.length} sin cobrar` : 'nada vencido 👌', "C2.facF.estado='vencidas';C2.facF.mes='';C2.render()", f.estado === 'vencidas')}
      ${kp('Facturado este mes', $c(r2(delMes.reduce((a, o) => a + o.total, 0))), '', `${delMes.length} factura${delMes.length !== 1 ? 's' : ''} de ${esc(nomMes(ym))}`, `C2.facF.estado='todas';C2.facF.mes='${ym}';C2.render()`, f.estado === 'todas' && f.mes === ym)}
      ${kp('Cobrado este mes', $c(cobMes), 'pos', 'de todas las facturas', "C2.facF.estado='cobradas';C2.facF.mes='';C2.render()", f.estado === 'cobradas')}</div>`;
    const qq = String(f.q || '').trim().toLowerCase();
    const L = T.filter(o => (f.estado === 'anuladas' ? o.anulada : !o.anulada) && (f.estado !== 'abiertas' || o.saldo >= 0.5) && (f.estado !== 'vencidas' || o.vencida) && (f.estado !== 'cobradas' || o.estado === 'cobrada')
      && (!f.origen || o.origen === f.origen) && (!f.mes || o.fecha.slice(0, 7) === f.mes) && (!qq || [o.numero, o.cliente, o.det, o.area, o.cuit].some(v => String(v || '').toLowerCase().includes(qq))));
    if (f.estado === 'abiertas' || f.estado === 'vencidas') L.sort((a, b) => (b.vencida - a.vencida) || String(a.vence || '9').localeCompare(String(b.vence || '9')) || String(a.fecha).localeCompare(String(b.fecha)));
    const meses = [...new Set(T.map(o => o.fecha.slice(0, 7)))].sort().reverse();
    const sel = (v, opts, js) => `<select onchange="${js}">${opts.map(([k, t]) => `<option value="${k}"${v === k ? ' selected' : ''}>${t}</option>`).join('')}</select>`;
    const fil = `<div class="c2-fil" style="margin-top:0">
        <input id="c2-facq" placeholder="🔍 N°, cliente, CUIT, concepto…" value="${esc(f.q)}" style="min-width:220px" oninput="C2.facF.q=this.value;clearTimeout(C2._t);C2._t=setTimeout(()=>{C2.render();const i=document.getElementById('c2-facq');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)">
        ${sel(f.estado, [['abiertas', 'Sin cobrar'], ['vencidas', 'Vencidas'], ['cobradas', 'Cobradas'], ['todas', 'Todas'], ['anuladas', 'Anuladas']], 'C2.facF.estado=this.value;C2.render()')}
        ${sel(f.origen, [['', 'De todos lados'], ['banco', 'Banco'], ['soc', 'Sociedades'], ['jd', 'John Deere'], ['retrib', 'Retribución'], ['manual', 'Hechas a mano']], 'C2.facF.origen=this.value;C2.render()')}
        ${sel(f.mes, [['', 'Todos los meses']].concat(meses.map(m => [m, nomMes(m)])), 'C2.facF.mes=this.value;C2.render()')}
        <button class="c2-btn" onclick="C2.facF={q:'',estado:'abiertas',origen:'',mes:''};C2.render()">✕ Limpiar</button>
        <span class="c2-kick">${L.length} factura${L.length !== 1 ? 's' : ''} · total ${$c(r2(L.reduce((a, o) => a + o.total, 0)))} · falta ${$c(S(L))}</span></div>`;
    const filas = L.map(o => `<tr class="click" onclick="C2.facVer('${esc(o.key)}')">
        <td style="white-space:nowrap">${fD(o.fecha)}</td><td style="font-weight:700;white-space:nowrap">${esc(o.numero)}</td>
        <td><div style="font-weight:700">${esc(o.cliente)}</div><div class="c2-l2">${esc(o.area)}${o.det ? ' · ' + esc(o.det) : ''}</div></td>
        <td class="n" style="font-weight:700">${$c(o.total)}</td><td class="n pos">${o.cobrado >= 0.5 ? $c(o.cobrado) : '—'}</td><td class="n ${o.saldo >= 0.5 ? 'neg' : ''}" style="font-weight:700">${o.saldo >= 0.5 ? $c(o.saldo) : '—'}</td>
        <td style="white-space:nowrap">${o.vence ? fD(o.vence) : '<span class="c2-f">—</span>'}</td><td>${facBadge(o)}${o.notas.length ? ` <span class="c2-b gy" title="${esc(o.notas[o.notas.length - 1].t || '')}">📝 ${o.notas.length}</span>` : ''}</td>
        <td style="text-align:right;white-space:nowrap">${w && !o.anulada && o.saldo >= 0.5 ? `<button class="c2-btn pri" style="padding:3px 10px;font-size:var(--c2-fs-sm)" onclick="event.stopPropagation();${esc(o.cobrar)}">💰 Cobrar</button>` : ''}</td></tr>`).join('');
    return head + sinSQL + kpis + `<div class="c2-card">${fil}
      <div class="c2-sub" style="margin:6px 0 8px">Tocá una factura para ver sus cobros, ponerle vencimiento o anotar el seguimiento (llamados, reclamos).</div>
      <div style="overflow-x:auto">${L.length ? `<table class="c2-t ancha"><thead><tr><th>Fecha</th><th>N°</th><th>Cliente</th><th class="n">Total</th><th class="n">Cobrado</th><th class="n">Falta</th><th>Vence</th><th>Estado</th><th></th></tr></thead><tbody>${filas}</tbody></table>` : '<div class="c2-empty">No hay facturas con estos filtros.</div>'}</div></div>` + retTarjeta(f.mes || ym);
  }
  function retTarjeta(ym) {   // v3.9.204: retenciones que te hicieron en el mes
    if (!C2.ret.ok) return C2.ret.err && /c2_retenciones/.test(errTxt(C2.ret.err)) ? avisoSQL('las retenciones', 'retenciones.sql') : '';
    const L = retMes(ym).slice().sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))), w = C2.puedeEscribir();
    const t = k => retSum(L.filter(r => r.tipo === k));
    return `<div class="c2-card"><h3>🧾 Retenciones que te hicieron · ${esc(nomMes(ym))}</h3><div class="c2-sub">Se cargan al cobrar cada factura. IVA baja el IVA a pagar, Ganancias cuenta como pago a ARCA e Ingresos Brutos se resta de la ganancia del mes.</div>
      ${L.length ? `<div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(150px,1fr));margin-top:8px">${Object.entries(RET_N).map(([k, n]) => `<div class="c2-kpi"><div class="l">${n}</div><div class="v">${$c(t(k))}</div></div>`).join('')}</div>
        <table class="c2-t"><tbody>${L.map(r => `<tr><td style="white-space:nowrap">${fD(r.fecha)}</td><td><b>${RET_N[r.tipo]}</b><div class="c2-l2">${esc(r.detalle || '')}${r.certificado ? ' · certificado ' + esc(r.certificado) : ''}</div></td><td class="n" style="font-weight:700">${$c(num(r.monto) || 0)}</td><td style="text-align:right">${w ? `<button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" onclick="C2.retAnular(${r.id})">Anular</button>` : ''}</td></tr>`).join('')}</tbody></table>`
        : '<div class="c2-empty">No hay retenciones en ' + esc(nomMes(ym)) + '.</div>'}</div>`;
  }
  // detalle de una factura: datos, cobros, vencimiento y notas de seguimiento
  C2.facVer = function (key) {
    const o = facTodas().find(x => x.key === key); if (!o) { toast('No se encontró la factura', 'warn'); return; }
    const w = C2.puedeEscribir() && C2.caja.ok, segOk = C2.fac.ok;
    const cobros = o.movs.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    const notas = o.notas.slice().reverse();
    C2.modal('🧾 Factura ' + esc(o.numero), `
      <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-start"><div><div style="font-weight:900;font-size:var(--c2-fs-lg)">${esc(o.cliente)}</div><div class="c2-l2">${esc(o.area)}${o.det ? ' · ' + esc(o.det) : ''}${o.cuit ? ' · CUIT ' + esc(o.cuit) : ''} · ${fD(o.fecha)}</div></div><div>${facBadge(o)}</div></div>
      ${o.anulada ? `<div class="c2-note" style="margin-top:10px">Anulada${facM(o.id) && facM(o.id).anulada_motivo ? ': ' + esc(facM(o.id).anulada_motivo) : ''}.</div>` : ''}
      <div class="c2-franja" style="margin-top:12px"><div><div class="l">Sin IVA</div><div class="v">${$c(o.neto)}</div></div><div><div class="l">IVA</div><div class="v">${$c(o.iva)}</div></div><div><div class="l">Total</div><div class="v">${$c(o.total)}</div></div><div><div class="l">Cobrado</div><div class="v pos">${$c(o.cobrado)}</div></div><div><div class="l">Falta</div><div class="v ${o.saldo >= 0.5 ? 'neg' : ''}">${$c(o.saldo)}</div></div></div>
      <h3 style="margin:14px 0 4px">Cobros</h3>
      ${cobros.length ? `<table class="c2-t"><tbody>${cobros.map(m => `<tr><td style="white-space:nowrap">${fD(m.fecha)}</td><td>${esc(m.ret ? 'retención ' + RET_N[m.ret] : (cuenta(m.cuenta_id) || {}).nombre || '—')}${m.detalle ? `<div class="c2-l2">${esc(m.detalle)}</div>` : ''}</td><td class="n pos" style="font-weight:700">${$c(num(m.monto) || 0)}${m.ret && w ? ` <a href="#" style="font-weight:400;font-size:var(--c2-fs-xs)" onclick="C2.retAnular(${m.retId});return false">anular</a>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="c2-f">Todavía no tiene cobros.</div>'}
      <h3 style="margin:14px 0 4px">Impuesto a las Ganancias</h3>
      <div style="font-size:13px">Ganancia de esta factura (sin IVA − gastos): <b>${$c(o.ganBase)}</b> · Ganancias: <b>${$c(o.ganImp)}</b> <span class="c2-b ${o.ganManual ? 'am' : 'gy'}">${o.ganManual ? 'cargado a mano' : (C2.fac.ganPct || 0) + ' % automático'}</span>${o.total > 0 && o.cobrado > 0 ? ` · corresponde por lo cobrado: <b>${$c(r2(o.ganImp * Math.min(1, o.cobrado / o.total)))}</b>` : ''}</div>
      ${segOk && w && !o.anulada ? `<div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;margin-top:6px"><label class="c2m-l" style="margin:0">Otro monto de Ganancias<input type="text" inputmode="decimal" id="c2fv-g" value="${o.ganManual ? fmtIn(o.ganImp) : ''}" placeholder="vacío = ${(C2.fac.ganPct || 0)} % automático"></label><button class="c2-btn" onclick="C2.facGuardarGan('${esc(o.key)}')">Guardar</button></div>` : ''}
      <h3 style="margin:14px 0 4px">Seguimiento</h3>
      ${!segOk ? '<div class="c2-f">Para poner vencimiento y notas hay que correr facturas.sql.</div>' : `
      <div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap"><label class="c2m-l" style="margin:0">Vence<input type="date" id="c2fv-v" value="${o.vence ? String(o.vence).slice(0, 10) : ''}"${w && !o.anulada ? '' : ' disabled'}></label>${w && !o.anulada ? `<button class="c2-btn" onclick="C2.facGuardarVence('${esc(o.key)}')">Guardar vencimiento</button>` : ''}</div>
      ${w ? `<div style="display:flex;gap:8px;margin-top:10px"><input type="text" id="c2fv-n" placeholder="Anotá el seguimiento: «le escribí por WhatsApp», «paga el viernes»…" style="flex:1"><button class="c2-btn" onclick="C2.facNota('${esc(o.key)}')">＋ Agregar nota</button></div>` : ''}
      ${notas.length ? `<table class="c2-t" style="margin-top:8px"><tbody>${notas.map(n => `<tr><td style="white-space:nowrap;width:1%">${fD(String(n.f || '').slice(0, 10))}</td><td>${esc(n.t || '')}<div class="c2-l2">${esc(n.u || '')}</div></td></tr>`).join('')}</tbody></table>` : '<div class="c2-f" style="margin-top:6px">Sin notas todavía.</div>'}`}`,
      [o.manual ? '' : `<button class="c2-btn" onclick="C2.cerrarModal();${esc(o.ir)}">Ir a la operación ›</button>`,
        w && o.manual && !o.anulada && !cobros.length ? `<button class="c2-btn" onclick="C2.facNueva('${o.id}')">✏️ Editar</button><button class="c2-btn" onclick="C2.facAnular('${o.id}')">Anular</button>` : '',
        w && C2.ret.ok && !o.anulada && o.saldo >= 0.5 && o.cobrado >= 0.5 ? `<button class="c2-btn" onclick="C2.retCargar('${esc(o.key)}')">🧾 Cargar retenciones</button>` : '',   // v3.9.204
        w && !o.anulada && o.saldo >= 0.5 ? `<button class="c2-btn pri" onclick="C2.cerrarModal();${esc(o.cobrar)}">💰 Registrar cobro</button>` : ''].join(''));
  };
  async function facSegGuardar(key, cambios) {
    const ahora = new Date().toISOString();
    if (key.startsWith('man:')) return SB.from('c2_facturas').update(Object.assign({ actualizado_por: quien(), updated_at: ahora }, cambios)).eq('id', Number(key.slice(4)));
    const prev = C2.fac.seg[key] || {};
    return SB.from('c2_fac_seg').upsert(Object.assign({ clave: key, vence: 'vence' in cambios ? cambios.vence : (prev.vence || null), notas: 'notas' in cambios ? cambios.notas : notasDe(prev.notas), actualizado_por: quien(), updated_at: ahora },
      'ganancias' in cambios ? { ganancias: cambios.ganancias } : 'ganancias' in prev ? { ganancias: prev.ganancias } : {}), { onConflict: 'clave' });
  }
  C2.facGuardarVence = async function (key) {
    if (!C2.puedeEscribir()) return;
    const v = val('c2fv-v') || null;
    bloquear(true); mErr('');
    const r = await facSegGuardar(key, { vence: v });
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    await cargarFacturas(); bloquear(false); toast(v ? 'Vencimiento guardado ✓' : 'Vencimiento borrado', 'ok'); C2.render(); C2.facVer(key);
  };
  C2.facGuardarGan = async function (key) {   // v3.9.202
    if (!C2.puedeEscribir()) return;
    const t = String(val('c2fv-g') || '').trim(), v = t ? numIn(t) : null;
    if (t && (v === null || v < 0)) return mErr('Poné un monto válido, o dejalo vacío para calcularlo con el porcentaje');
    bloquear(true); mErr('');
    const r = await facSegGuardar(key, { ganancias: v === null ? null : r2(v) });
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    await cargarFacturas(); bloquear(false); toast(v === null ? 'Ganancias: vuelve al cálculo automático' : 'Monto de Ganancias guardado ✓', 'ok'); C2.render(); C2.facVer(key);
  };
  C2.facNota = async function (key) {
    if (!C2.puedeEscribir()) return;
    const t = String(val('c2fv-n') || '').trim(); if (!t) return mErr('Escribí la nota');
    const o = facTodas().find(x => x.key === key); if (!o) return;
    bloquear(true); mErr('');
    const r = await facSegGuardar(key, { notas: o.notas.concat([{ f: new Date().toISOString(), u: quien(), t }]) });
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    await cargarFacturas(); bloquear(false); toast('Nota agregada ✓', 'ok'); C2.render(); C2.facVer(key);
  };
  // nueva factura a mano (o editar una sin cobros)

  // ══════════════════════════════════════════════════════════════
  // v3.9.212 — NUEVA FACTURA CON VARIAS COSAS JUNTAS (por área)
  // 1 Columbia (retribución, de cualquier mes) · 2 John Deere · 3 Banco (Copias, Empleado, Informes, Cancelación y
  // Resto del País mezclados, a un banco) · 4 Sociedades (del mismo cliente) · 5 Córdoba (a mano, con los trámites vinculados).
  // ══════════════════════════════════════════════════════════════
  C2.facElegir = function () {
    if (!C2.puedeEscribir() || !C2.caja.ok) return;
    const ps = C2.puedeSeccion, copAlguna = Object.values(COP_SEC).some(k => ps(k));
    const b = (ok, ico, t, sub, fn) => ok ? `<button class="c2-btn" style="display:block;width:100%;text-align:left;padding:10px 12px;margin-bottom:8px" onclick="${fn}"><b>${ico} ${t}</b><div class="c2-f" style="font-size:var(--c2-fs-sm);font-weight:400">${sub}</div></button>` : '';
    C2.modal('🧾 Nueva factura · ¿de qué área?', `
      ${b(C2.rf.ok && ps('cobrarpagar'), '1 ·', esc(rfBancos().map(bancoDisplay).join(', ')) + ' · Retribución', 'Las retribuciones pendientes, de uno o varios meses (4 % + IVA)', 'C2.cerrarModal();C2.rfFacturar()')}
      ${b(C2.soc.ok && ps('johndeere'), '2 ·', 'John Deere', 'Varios trámites de John Deere en una factura', "C2.cerrarModal();C2.socFacturarVarios('johndeere')")}
      ${b(C2.cop.ok && copAlguna, '3 ·', 'Banco · Copias, Empleado de Banco, Informes, Cancelación y Resto del País', 'Mezclá operaciones de los 5 tipos en una factura al banco que elijas', 'C2.cerrarModal();C2.copFacturarVarios()')}
      ${b(C2.soc.ok && ps('sociedades'), '4 ·', 'Sociedades', 'Varias operaciones del mismo cliente en una factura', "C2.cerrarModal();C2.socFacturarVarios('sociedad')")}
      ${b(C2.fac.ok && C2.caja.cba.ok && ps('tramites'), '5 ·', 'Córdoba', 'Trámites de Córdoba (cuando hace falta factura)', 'C2.cerrarModal();C2.cbaFacturar()')}
      ${b(C2.fac.ok, '✍️', 'Hecha a mano', 'Cualquier otra factura: cargás cliente, concepto y monto', 'C2.cerrarModal();C2.facNueva()')}`, '');
  };

  // ── Áreas 2 y 4: John Deere / Sociedades (la factura = varias operaciones con el mismo N°) ──
  const socCliK = x => String(x.s.cuit || '').replace(/\D/g, '') || String(x.s.nombre_sociedad || '').trim().toLowerCase();
  const socPendFac = tipo => C2.soc.socs.filter(s => socTipo(s) === tipo).filter(socEnContab).map(C2.socCalc).filter(x => !x.facturada && x.honorario > 0 && (tipo !== 'johndeere' || x.estado === 'sin'));
  C2.socFacturarVarios = function (tipo) {
    if (!C2.puedeEscribir() || !C2.soc.ok) return;
    const jd = tipo === 'johndeere', xs = socPendFac(tipo);
    if (!xs.length) { toast(jd ? 'No hay trámites de John Deere para facturar (finalizados, con honorario y sin factura)' : 'No hay operaciones de Sociedades para facturar (con honorario y sin factura)', 'warn'); return; }
    C2.modal('🧾 Factura · ' + (jd ? 'John Deere' : 'Sociedades'), `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">N° de factura<input type="text" id="c2sv-n" placeholder="Ej.: 0001-00001234"></label>
        <label class="c2m-l">Fecha de la factura<input type="date" id="c2sv-f" value="${hoy()}" max="${hoy()}"></label>
      </div>
      <div style="overflow-x:auto"><table class="c2-t" style="margin-top:12px"><thead><tr><th></th><th>${jd ? 'Trámite' : 'Cliente'}</th><th>${jd ? 'N°' : 'CUIT'}</th><th class="n">Honorario</th><th class="n">IVA</th><th class="n">Total</th></tr></thead><tbody>
        ${xs.map(x => `<tr><td><input type="checkbox" data-svop="${esc(x.s.id)}"></td><td>${esc(x.s.nombre_sociedad || '—')}</td><td>${esc(jd ? x.s.nro_tramite || '' : x.s.cuit || '')}</td><td class="n">${$c(x.honorario)}</td><td class="n">${$c(x.iva)}</td><td class="n">${$c(x.total)}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Tildá las que van en esta factura.${jd ? '' : ' Tienen que ser del mismo cliente.'} Al facturar quedan fijos el honorario, el IVA, los formularios y los gastos que se le cobran.</div>`,
      `<button class="c2-btn pri" onclick="C2.socConfirmarVarios('${tipo}')">Guardar factura</button>`);
  };
  C2.socConfirmarVarios = async function (tipo) {
    if (!C2.puedeEscribir()) return;
    const jd = tipo === 'johndeere', sel = new Set([...document.querySelectorAll('#c2-modal input[data-svop]:checked')].map(e => e.getAttribute('data-svop')));
    const xs = socPendFac(tipo).filter(x => sel.has(String(x.s.id)));
    const numero = String(val('c2sv-n') || '').trim(), fecha = val('c2sv-f');
    if (!xs.length) return mErr('Tildá al menos una operación');
    if (!numero) return mErr('Poné el número de factura');
    if (!fecha) return mErr('Poné la fecha');
    if (fecha > hoy()) return mErr('La fecha no puede ser futura');
    if (C2.mesCerrado(fecha)) return mErr(msgCerrado(fecha));
    if (!jd && new Set(xs.map(socCliK)).size > 1) return mErr('Las operaciones tienen que ser del mismo cliente (mismo CUIT o nombre)');
    const sinP = [...new Set(xs.flatMap(x => (x.fm && x.fm.cant && x.fm.sinCobro ? [x.fm.prod] : []).concat(x.foSinCobro || [])))];
    if (sinP.length) return mErr('Falta el precio de ' + sinP.join(', ') + ' en Contabilidad → Formularios');
    const ids = new Set(xs.map(x => String(x.s.id)));
    if (Object.values(C2.soc.liq).some(l => l.fac_numero && !ids.has(String(l.sociedad_id)) && String(l.fac_numero).trim().toLowerCase() === numero.toLowerCase())) return mErr('Ya hay otra factura con ese número');
    bloquear(true); mErr('');
    const rows = xs.map(x => Object.assign({ sociedad_id: String(x.s.id), honorario: x.honorario, iva: x.iva, form_cobro: x.formCobro || null, fac_numero: numero, fac_fecha: fecha, actualizado_por: quien(), updated_at: new Date().toISOString() }, jd ? { reint_cobro: x.reint || null } : {}));
    const res = await SB.from('c2_soc_liq').upsert(rows, { onConflict: 'sociedad_id' });
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') xs.forEach(x => registrarHistorial('sociedades', x.s.id, [{ campo: 'contabilidad · factura', ant: null, nuevo: numero + ' · ' + x.total }]));
    C2.socSel = {}; C2.cerrarModal(); toast('Factura ' + numero + ' cargada (' + xs.length + ' operaci' + (xs.length !== 1 ? 'ones' : 'ón') + ') ✓', 'ok');
    await cargarSociedades(); C2.render();
  };

  // ── Área 3: Banco (los 5 tipos mezclados, a un banco) ──
  const copPendFac = () => C2.cop.ok ? C2.cop.copias.filter(c => c.fecha_entregada && C2.puedeSeccion(COP_SEC[copTipo(c)])).map(C2.copCalc).filter(x => x.estado === 'sin') : [];
  C2.copFacturarVarios = function () {
    if (!C2.puedeEscribir() || !C2.cop.ok) return;
    const xs = copPendFac().sort((a, b) => copTipo(a.c).localeCompare(copTipo(b.c)) || String(a.c.fecha_entregada).localeCompare(String(b.c.fecha_entregada)));
    if (!xs.length) { toast('No hay operaciones del banco sin facturar', 'warn'); return; }
    const bancos = [...new Set(['COLUMBIA'].concat(C2.coefBanco.map(c => String(c.banco || '').toUpperCase().trim()), C2.cop.fac.map(f => String(f.banco || '').toUpperCase().trim())).filter(Boolean))];
    C2.modal('🧾 Factura al banco · varios tipos', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Banco<input type="text" id="c2cv-b" list="c2cv-bl" placeholder="Ej.: COLUMBIA"><datalist id="c2cv-bl">${bancos.map(b => `<option value="${esc(b)}">`).join('')}</datalist></label>
        <label class="c2m-l">N° de factura<input type="text" id="c2cv-n" placeholder="Ej.: 0001-00001234"></label>
        <label class="c2m-l">Fecha de la factura<input type="date" id="c2cv-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Observaciones<input type="text" id="c2cv-o"></label>
      </div>
      <div style="overflow-x:auto"><table class="c2-t" style="margin-top:12px"><thead><tr><th></th><th>Tipo</th><th>Finalizada</th><th>Dominio</th><th>Nombre</th><th class="n">IVA</th><th class="n">Total</th></tr></thead><tbody>
        ${xs.map(x => `<tr><td><input type="checkbox" data-cvop="${esc(x.c.id)}"></td><td>${esc(COP_NOM[copTipo(x.c)])}</td><td>${fD(x.c.fecha_entregada)}</td><td>${esc(x.c.dominio || '—')}</td><td>${esc(x.c.nombre || '—')}</td><td class="n">${$c(x.P.iva)}</td><td class="n">${$c(x.cobro)}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Tildá las que van en esta factura (de cualquiera de los 5 tipos). Al facturar quedan fijos honorario, IVA, envío, formularios, legalización y gastos de cada una. La ganancia cuenta en el mes en que el banco paga.</div>`,
      `<button class="c2-btn pri" onclick="C2.copConfirmarVarios()">Guardar factura</button>`);
  };
  C2.copConfirmarVarios = async function () {
    if (!C2.puedeEscribir()) return;
    const banco = String(val('c2cv-b') || '').trim().toUpperCase(), numero = String(val('c2cv-n') || '').trim(), fecha = val('c2cv-f'), obs = String(val('c2cv-o') || '').trim() || null;
    const sel = new Set([...document.querySelectorAll('#c2-modal input[data-cvop]:checked')].map(e => e.getAttribute('data-cvop')));
    const xs = copPendFac().filter(x => sel.has(String(x.c.id)));
    if (!xs.length) return mErr('Tildá al menos una operación');
    if (!banco) return mErr('Poné a qué banco va la factura');
    if (!numero) return mErr('Poné el número de factura');
    if (!fecha) return mErr('Poné la fecha');
    if (fecha > hoy()) return mErr('La fecha no puede ser futura');
    if (C2.mesCerrado(fecha)) return mErr(msgCerrado(fecha));
    if (C2.cop.fac.some(f => !f.anulada && String(f.numero).trim().toLowerCase() === numero.toLowerCase())) return mErr('Ya existe una factura al banco con ese número');
    const sinP = [...new Set(xs.flatMap(x => x.P.sinPrecioForm))];
    if (sinP.length) return mErr('Falta el precio de ' + sinP.join(', ') + ' en Contabilidad → Formularios');
    const tipos = [...new Set(xs.map(x => copTipo(x.c)))], tipo = tipos.length === 1 ? tipos[0] : 'varios';
    bloquear(true); mErr('');
    const rf = await SB.from('c2_copias_facturas').insert({ numero, fecha, obs, banco, creado_por: quien(), tipo }).select().single();
    if (rf.error) { bloquear(false); return mErr('Error: ' + errTxt(rf.error)); }
    const ahora = new Date().toISOString();
    const rows = xs.map(x => ({ copia_id: String(x.c.id), factura_id: rf.data.id, cobro: x.P.honorario, iva: x.P.iva, envio_cobro: x.P.envio, form_cobro: x.P.form, legal_cobro: x.P.legal, reint_cobro: x.P.reint || null, actualizado_por: quien(), updated_at: ahora }));
    const rl = await SB.from('c2_copias_liq').upsert(rows, { onConflict: 'copia_id' });
    if (rl.error) { bloquear(false); await cargarCopias(); return mErr('La factura se creó pero no se pudieron asignar las operaciones: ' + rl.error.message); }
    if (typeof registrarHistorial === 'function') xs.forEach(x => registrarHistorial('copas_registrales', x.c.id, [{ campo: 'contabilidad · factura', ant: null, nuevo: numero + ' · ' + banco + ' · ' + x.cobro }]));
    C2.cerrarModal(); C2.copSel = {}; toast('Factura ' + numero + ' cargada (' + xs.length + ' operaci' + (xs.length !== 1 ? 'ones' : 'ón') + ') ✓', 'ok');
    await cargarCopias(); C2.render();
  };

  // ── Área 5: Córdoba (casi nunca se factura): factura a mano con los trámites vinculados ──
  const cbaFacturados = () => { const s = new Set(); (C2.fac.items || []).filter(f => !f.anulada && f.area === 'cordoba').forEach(f => { let r = f.refs; try { if (typeof r === 'string') r = JSON.parse(r); } catch (e) { r = []; } (Array.isArray(r) ? r : []).forEach(id => s.add(String(id))); }); return s; };
  C2.cbaFacturar = function () {
    if (!C2.puedeEscribir() || !C2.fac.ok || !C2.caja.cba.ok) return;
    const ya = cbaFacturados(), xs = C2.caja.cba.tram.filter(t => !t.cancelado && !ya.has(String(t.id))).sort((a, b) => String(b.ingreso_oficina || '').localeCompare(String(a.ingreso_oficina || ''))).slice(0, 200);
    if (!xs.length) { toast('No hay trámites de Córdoba para facturar', 'warn'); return; }
    C2.modal('🧾 Factura · Córdoba', `
      <div class="c2-sub" style="margin-bottom:8px">Tildá los trámites que van en la factura y tocá Siguiente: cargás el cliente y el monto.</div>
      <div style="overflow-x:auto;max-height:50vh"><table class="c2-t"><thead><tr><th></th><th>Ingreso</th><th>Dominio</th><th>Comprador</th><th>Agencia</th><th>Trámite</th></tr></thead><tbody>
        ${xs.map(t => `<tr><td><input type="checkbox" data-cbop="${esc(t.id)}"></td><td>${fD(t.ingreso_oficina)}</td><td>${esc(t.dominio || '—')}</td><td>${esc(t.comprador || '—')}</td><td>${esc(t.agencia || '—')}</td><td>${esc(t.tramite || '')}</td></tr>`).join('')}
      </tbody></table></div>`,
      `<button class="c2-btn pri" onclick="C2.cbaFacturarSig()">Siguiente</button>`);
  };
  C2.cbaFacturarSig = function () {
    const ids = [...document.querySelectorAll('#c2-modal input[data-cbop]:checked')].map(e => e.getAttribute('data-cbop'));
    if (!ids.length) return mErr('Tildá al menos un trámite');
    const ts = ids.map(id => C2.caja.cba.tram.find(t => String(t.id) === String(id))).filter(Boolean);
    const ags = [...new Set(ts.map(t => String(t.agencia || '').trim()).filter(Boolean))];
    C2._facPre = { area: 'cordoba', refs: ids, cliente: ags.length === 1 ? ags[0] : '', concepto: 'Trámites Córdoba: ' + ts.map(t => t.dominio || t.comprador || t.id).join(', ') };
    C2.cerrarModal(); C2.facNueva(null, true);
  };
  C2.facNueva = function (id, conPre) {
    if (!C2.puedeEscribir()) return;
    if (!conPre) C2._facPre = null;
    const pre = C2._facPre || {};
    if (!C2.fac.ok) { toast('Falta correr facturas.sql', 'warn'); return; }
    const f = id ? facM(id) : null;
    if (f && facMCobros(f.id).length) { toast('La factura ya tiene cobros: no se puede editar', 'warn'); return; }
    if (f && C2.mesCerrado(f.fecha)) { toast(msgCerrado(f.fecha), 'warn'); return; }
    const pct = f ? String(num(f.iva_pct)) : '21', en30 = (() => { const d = new Date(); d.setDate(d.getDate() + 30); return d.toISOString().slice(0, 10); })();
    C2.modal(f ? '✏️ Editar factura ' + esc(f.numero) : '🧾 Nueva factura', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">N° de factura<input type="text" id="c2fa-n" value="${esc(f ? f.numero : '')}" placeholder="Ej.: 0001-00001234"></label>
        <label class="c2m-l">Fecha<input type="date" id="c2fa-f" value="${f ? String(f.fecha).slice(0, 10) : hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Cliente<input type="text" id="c2fa-cl" value="${esc(f ? f.cliente : pre.cliente || '')}" placeholder="Nombre o razón social"></label>
        <label class="c2m-l">CUIT (opcional)<input type="text" id="c2fa-cu" value="${esc(f ? f.cuit || '' : '')}"></label>
        <label class="c2m-l" style="grid-column:1/-1">Concepto<input type="text" id="c2fa-co" value="${esc(f ? f.concepto || '' : pre.concepto || '')}" placeholder="Qué se facturó"></label>
        <label class="c2m-l">Monto sin IVA<input type="text" inputmode="decimal" id="c2fa-ne" value="${f ? fmtIn(num(f.neto)) : ''}" placeholder="$ 0" oninput="C2.facPrev()"></label>
        <label class="c2m-l">IVA<select id="c2fa-ip" onchange="C2.facPrev()">${['21', '10.5', '27', '0'].map(v => `<option value="${v}"${String(num(pct)) === String(num(v)) ? ' selected' : ''}>${v === '0' ? 'Sin IVA' : v.replace('.', ',') + ' %'}</option>`).join('')}</select></label>
        <label class="c2m-l">Vence<input type="date" id="c2fa-v" value="${f ? (f.vence ? String(f.vence).slice(0, 10) : '') : en30}"></label>
        <div id="c2fa-prev" class="c2-note" style="grid-column:1/-1;margin:0"></div>
      </div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Cuando la cobres (💰 Registrar cobro), el ingreso queda en Caja y lo cobrado sin IVA suma a la ganancia del mes en que se cobra. El IVA aparece en IVA del mes.</div>
      ${!f && pre.area === 'cordoba' ? `<div class="c2-note" style="margin-top:8px;background:var(--c2-pend-bg)">Córdoba · ${pre.refs.length} trámite${pre.refs.length !== 1 ? 's' : ''} vinculado${pre.refs.length !== 1 ? 's' : ''}. Si lo cobrás con esta factura, no cargues el mismo cobro también en el trámite: se contaría dos veces.</div>` : ''}`,
      `<button class="c2-btn pri" onclick="C2.facGuardar(${f ? `'${f.id}'` : 'null'})">${f ? 'Guardar cambios' : 'Crear factura'}</button>`);
    C2.facPrev();
  };
  const facCalcIn = () => { const ne = r2(numIn(String(val('c2fa-ne') || '').trim()) || 0), p = Number(val('c2fa-ip') || 0) || 0, iv = r2(ne * p / 100); return { neto: ne, pct: p, iva: iv, total: r2(ne + iv) }; };
  C2.facPrev = function () { const el = document.getElementById('c2fa-prev'); if (!el) return; const x = facCalcIn(); el.innerHTML = `Sin IVA ${$c(x.neto)} + IVA ${$c(x.iva)} = <b>Total ${$c(x.total)}</b>`; };
  C2.facGuardar = async function (id) {
    if (!C2.puedeEscribir()) return;
    const numero = String(val('c2fa-n') || '').trim(), fecha = val('c2fa-f'), cliente = String(val('c2fa-cl') || '').trim(), x = facCalcIn();
    if (!numero) return mErr('Poné el número de factura');
    if (!fecha) return mErr('Poné la fecha');
    if (fecha > hoy()) return mErr('La fecha no puede ser futura');
    if (C2.mesCerrado(fecha)) return mErr(msgCerrado(fecha));
    if (!cliente) return mErr('Poné el cliente');
    if (!(x.neto > 0)) return mErr('El monto tiene que ser mayor a cero');
    if (facTodas().some(o => !o.anulada && o.key !== 'man:' + id && String(o.numero).trim().toLowerCase() === numero.toLowerCase())) return mErr('Ya hay una factura con ese número');
    const row = { numero, fecha, cliente, cuit: String(val('c2fa-cu') || '').trim() || null, concepto: String(val('c2fa-co') || '').trim() || null, neto: x.neto, iva_pct: x.pct, iva: x.iva, total: x.total, vence: val('c2fa-v') || null };
    bloquear(true); mErr('');
    const r = id ? await SB.from('c2_facturas').update(Object.assign(row, { actualizado_por: quien(), updated_at: new Date().toISOString() })).eq('id', Number(id))
      : await SB.from('c2_facturas').insert(Object.assign(row, { creado_por: quien() }, C2._facPre && C2._facPre.area ? { area: C2._facPre.area, refs: C2._facPre.refs } : {}));
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    C2._facPre = null; C2.cerrarModal(); toast(id ? 'Factura actualizada ✓' : 'Factura ' + numero + ' creada ✓', 'ok');
    await cargarFacturas(); C2.render();
  };
  C2.facAnular = function (id) {
    if (!C2.puedeEscribir()) return;
    const f = facM(id); if (!f) return;
    if (facMCobros(id).length) { toast('La factura tiene cobros: primero anulá los cobros en Caja', 'warn'); return; }
    if (C2.mesCerrado(f.fecha)) { toast(msgCerrado(f.fecha), 'warn'); return; }
    C2.modal('Anular factura ' + esc(f.numero), `<div style="margin-bottom:10px">${esc(f.cliente)} · ${$c(num(f.total) || 0)}. Queda en la lista como anulada (no se borra).</div>
      <label class="c2m-l">Motivo<input type="text" id="c2fa-mot" placeholder="Por qué se anula"></label>`,
      `<button class="c2-btn pri" onclick="C2.facConfirmarAnular('${f.id}')">Anular</button>`);
  };
  C2.facConfirmarAnular = async function (id) {
    if (!C2.puedeEscribir()) return;
    const mot = String(val('c2fa-mot') || '').trim(); if (!mot) return mErr('Poné el motivo');
    bloquear(true); mErr('');
    const r = await SB.from('c2_facturas').update({ anulada: true, anulada_motivo: mot, actualizado_por: quien(), updated_at: new Date().toISOString() }).eq('id', Number(id));
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    C2.cerrarModal(); toast('Factura anulada', 'ok'); await cargarFacturas(); C2.render();
  };
  // cobro de una factura a mano → ingreso en Caja con factura_manual_id
  C2.facCobrar = function (id) {
    if (!C2.puedeEscribir() || !C2.caja.ok) return;
    const o = facTodas().find(x => x.key === 'man:' + id); if (!o || o.anulada) return;
    C2.modal('💰 Cobro factura ' + esc(o.numero), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">${esc(o.cliente)} · total ${$c(o.total)} · falta <b>${$c(o.saldo)}</b></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Monto cobrado<input type="text" inputmode="decimal" id="c2fc-m" value="${fmtIn(o.saldo)}"></label>
        <label class="c2m-l">Fecha<input type="date" id="c2fc-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Cuenta donde entró<select id="c2fc-c">${optCuentas('')}</select></label>
        <label class="c2m-l">Detalle<input type="text" id="c2fc-d" value="${esc('Cobro factura ' + o.numero + ' · ' + o.cliente)}"></label>
      </div>${retBloque('c2fc', o.saldo, 'c2fc-m')}`,
      `<button class="c2-btn pri" onclick="C2.facConfirmarCobro('${o.id}')">Registrar cobro</button>`);
  };
  C2.facConfirmarCobro = async function (id) {
    if (!C2.puedeEscribir()) return;
    const o = facTodas().find(x => x.key === 'man:' + id); if (!o) return;
    const monto = numIn(val('c2fc-m')) || 0, fecha = val('c2fc-f'), cta = val('c2fc-c');
    const R = retLeer('c2fc'), ce = retChequeo(R); if (ce) return mErr(ce);   // v3.9.204: retenciones
    if (monto < 0 || (!(monto > 0) && !R.tot)) return mErr('El monto tiene que ser mayor a cero');
    if (monto + R.tot > o.saldo + 0.5) return mErr('Lo cobrado más las retenciones supera lo que falta cobrar (' + $c(o.saldo) + ')');
    const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    bloquear(true); mErr('');
    const er = await retGuardar(R.rows, fecha, { factura_manual_id: Number(id) }, 'Retención · factura ' + o.numero + ' · ' + o.cliente);
    if (er) { bloquear(false); return mErr('Error: ' + errTxt(er)); }
    if (monto > 0) { const r = await SB.from('c2_movimientos').insert({ fecha, tipo: 'ingreso', cuenta_id: Number(cta), monto, detalle: String(val('c2fc-d') || '').trim() || null, creado_por: quien(), factura_manual_id: Number(id) });
      if (r.error) { bloquear(false); await cargarRet(); return mErr('Error: ' + errTxt(r.error)); } }
    C2.cerrarModal(); toast(monto > 0 ? 'Cobro registrado en Caja ✓' : 'Retenciones guardadas ✓', 'ok');
    await cargarCaja(); C2.render();
  };

  // ══ v3.9.202: IMPUESTO A LAS GANANCIAS ══
  // Cada factura tiene su Ganancias (% sobre lo ganado: sin IVA − gastos, o un monto cargado a mano). Corresponde a medida
  // que se cobra (en el mes de cada cobro). Los pagos a ARCA son egresos en Caja (imp_ganancias) y se restan de la ganancia
  // del mes en que se pagan; por eso los socios ven la ganancia ya neta. SQL: ganancias.sql
  const GAN_TIPOS = { anticipo: 'Anticipo', saldo: 'Saldo de la declaración jurada', otro: 'Otro pago', retencion: 'Retención que te hicieron' };
  const ganRetPagos = an => retVivas().filter(r => r.tipo === 'ganancias' && String(r.fecha).slice(0, 4) === String(an)).map(r => Object.assign(retP(r), { tipo: 'egreso', imp_ganancias: 'retencion', detalle: String(r.detalle || '').replace(/^Retención · /, '') + (r.certificado ? ' · certificado ' + r.certificado : '') }));   // v3.9.204
  C2.ganAnio = null;
  const ganCorresponde = (T, desde, hasta) => {   // por cobros entre esas fechas
    const xs = [];
    T.filter(o => !o.anulada && o.ganImp > 0 && o.total > 0).forEach(o => { const c = o.movs.filter(m => m.tipo === 'ingreso' && String(m.fecha).slice(0, 10) >= desde && String(m.fecha).slice(0, 10) <= hasta).reduce((a, m) => a + (num(m.monto) || 0), 0);
      if (c >= 0.5) xs.push({ o, cobrado: r2(c), v: r2(o.ganImp * Math.min(1, c / o.total)) }); });
    return xs;
  };
  function vistaGanancias() {
    const w = C2.puedeEscribir() && C2.caja.ok, an = C2.ganAnio || (C2.ganAnio = Number(hoy().slice(0, 4))), pct = C2.fac.ganPct || 0;
    const head = `${kicker()}<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:flex-start"><div><div class="c2-h1">Impuesto a las Ganancias</div>
      <div class="c2-sub">Lo que corresponde pagar por lo ganado en cada factura cobrada, y lo que ya le pagaste a ARCA. Lo pagado se resta de la ganancia del mes en que lo pagás (y los socios ven la ganancia ya neta).</div></div>
      <div style="display:flex;gap:8px;align-items:center"><button class="c2-btn" onclick="C2.ganAnio--;C2.render()">◀</button><b style="min-width:70px;text-align:center">${an}</b><button class="c2-btn" onclick="C2.ganAnio++;C2.render()">▶</button></div></div>`;
    if (!C2.caja.ok) return head + aviso('Caja no está disponible', 'Hace falta Caja para ver los cobros y los pagos.');
    if (!C2.fac.ok) return head + (C2.fac.err ? avisoSQL('Facturas', 'facturas.sql') : '');
    const sinCol = C2.caja.movs.length && !('imp_ganancias' in C2.caja.movs[0]);
    const T = facTodas(), ini = an + '-01-01', fin = an + '-12-31', ymHoy = hoy().slice(0, 7);
    const pagos = C2.caja.movs.filter(m => !m.anulado && m.tipo === 'egreso' && m.imp_ganancias && String(m.fecha).slice(0, 4) === String(an)).concat(ganRetPagos(an)).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)));
    const corr = ganCorresponde(T, ini, fin), S = (a, f) => r2(a.reduce((x, y) => x + f(y), 0));
    const tc = S(corr, x => x.v), tp = S(pagos, m => num(m.monto) || 0), dif = r2(tc - tp);
    const meses = Array.from({ length: 12 }, (_, i) => an + '-' + String(i + 1).padStart(2, '0')).filter(m => m <= ymHoy);
    let acc = 0;
    const filasMes = meses.map(m => { const c = S(ganCorresponde(T, m + '-01', finMes(m)), x => x.v), pg = S(pagos.filter(x => String(x.fecha).slice(0, 7) === m), x => num(x.monto) || 0); acc = r2(acc + c - pg);
      return (c || pg) ? `<tr><td>${esc(nomMes(m))}</td><td class="n">${c ? $c(c) : '—'}</td><td class="n neg">${pg ? $c(pg) : '—'}</td><td class="n" style="font-weight:700">${$c(acc)}</td></tr>` : ''; }).join('');
    const kp = (l, v, cls, sub) => `<div class="c2-kpi"><div class="l">${l}</div><div class="v ${cls}">${v}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${sub}</div></div>`;
    const porFac = corr.slice().sort((a, b) => b.v - a.v);
    return head + (sinCol ? avisoSQL('el Impuesto a las Ganancias', 'ganancias.sql') : '') + `
      <div class="c2-note" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:12px 0">Se calcula con el <b>${String(pct).replace('.', ',')} %</b> de lo ganado en cada factura (sin IVA − gastos). En cada factura podés poner otro monto.${w ? ` <button class="c2-btn" onclick="C2.ganPctEditar()">Cambiar %</button>` : ''}</div>
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(180px,1fr))">
        ${kp('Corresponde en ' + an, $c(tc), '', `por ${corr.length} factura${corr.length !== 1 ? 's' : ''} cobrada${corr.length !== 1 ? 's' : ''}`)}
        ${kp('Pagado a ARCA', $c(tp), 'neg', `${pagos.length} pago${pagos.length !== 1 ? 's' : ''}${pagos.some(m => m.ret) ? ' (con retenciones)' : ''} · se restó de la ganancia`)}
        ${kp(dif >= 0 ? 'Falta pagar' : 'Pagaste de más', $c(Math.abs(dif)), dif >= 0.5 ? 'neg' : 'pos', dif >= 0.5 ? 'conviene apartarlo' : 'al día 👌')}
      </div>
      ${w && !sinCol ? `<div style="margin:0 0 12px"><button class="c2-btn pri" onclick="C2.ganPagar()">＋ Registrar pago a ARCA</button></div>` : ''}
      <div class="c2-grid2">
        <div class="c2-card"><h3>Mes a mes</h3><div class="c2-sub">Corresponde = por lo cobrado en el mes. Pagado = lo que salió de Caja a ARCA. Saldo = lo que va quedando por pagar.</div>
          ${filasMes ? `<table class="c2-t" style="margin-top:8px"><thead><tr><th>Mes</th><th class="n">Corresponde</th><th class="n">Pagado</th><th class="n">Saldo</th></tr></thead><tbody>${filasMes}</tbody></table>` : '<div class="c2-empty">Todavía no hay nada en ' + an + '.</div>'}</div>
        <div class="c2-card"><h3>Pagos a ARCA</h3>
          ${pagos.length ? `<table class="c2-t" style="margin-top:8px"><tbody>${pagos.map(m => `<tr><td style="white-space:nowrap">${fD(m.fecha)}</td><td><b>${esc(GAN_TIPOS[m.imp_ganancias] || m.imp_ganancias)}</b><div class="c2-l2">${esc(m.ret ? 'retención ' + RET_N[m.ret] : (cuenta(m.cuenta_id) || {}).nombre || '—')}${m.detalle ? ' · ' + esc(m.detalle) : ''}</div></td><td class="n neg" style="font-weight:700">${$c(num(m.monto) || 0)}</td><td style="text-align:right">${w ? `<button class="c2-btn" style="padding:3px 10px;font-size:var(--c2-fs-sm)" onclick="C2.abrirAnular('${m.id}')">Anular</button>` : ''}</td></tr>`).join('')}</tbody></table>` : '<div class="c2-empty">No hay pagos cargados en ' + an + '.</div>'}</div>
      </div>
      <div class="c2-card"><h3>Por factura</h3><div class="c2-sub">Facturas cobradas en ${an} y cuánto de Ganancias les corresponde. Tocá una para cambiar su monto.</div>
        ${porFac.length ? `<div style="overflow-x:auto"><table class="c2-t ancha" style="margin-top:8px"><thead><tr><th>Factura</th><th>Cliente</th><th class="n">Ganancia</th><th class="n">Ganancias</th><th class="n">Corresponde</th></tr></thead><tbody>${porFac.map(x => `<tr class="click" onclick="C2.facVer('${esc(x.o.key)}')"><td style="white-space:nowrap"><b>${esc(x.o.numero)}</b><div class="c2-l2">${fD(x.o.fecha)}</div></td><td>${esc(x.o.cliente)}<div class="c2-l2">${esc(x.o.area)}</div></td><td class="n">${$c(x.o.ganBase)}</td><td class="n">${$c(x.o.ganImp)} ${x.o.ganManual ? '<span class="c2-b am">a mano</span>' : ''}</td><td class="n" style="font-weight:700">${$c(x.v)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="c2-empty">No hay facturas cobradas en ' + an + '.</div>'}</div>`;
  }
  C2.ganPctEditar = function () {
    if (!C2.puedeEscribir()) return;
    C2.modal('Porcentaje de Ganancias', `<label class="c2m-l">Porcentaje sobre lo ganado en cada factura<input type="text" inputmode="decimal" id="c2gn-p" value="${String(C2.fac.ganPct || 0).replace('.', ',')}"></label>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Cambia el cálculo de todas las facturas que no tengan un monto cargado a mano. No cambia lo que ya pagaste.</div>`,
      `<button class="c2-btn pri" onclick="C2.ganPctGuardar()">Guardar</button>`);
  };
  C2.ganPctGuardar = async function () {
    if (!C2.puedeEscribir()) return;
    const v = numIn(String(val('c2gn-p') || '').trim());
    if (v === null || v < 0 || v > 100) return mErr('Poné un porcentaje entre 0 y 100');
    bloquear(true); mErr('');
    const r = await SB.from('c2_soc_config').upsert([{ clave: 'ganancias_pct', valor: String(v), actualizado_por: quien(), updated_at: new Date().toISOString() }], { onConflict: 'clave' });
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    C2.cerrarModal(); toast('Porcentaje guardado ✓', 'ok'); await cargarFacturas(); C2.render();
  };
  C2.ganPagar = function () {
    if (!C2.puedeEscribir() || !C2.caja.ok) return;
    C2.modal('＋ Pago a ARCA · Impuesto a las Ganancias', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Qué se paga<select id="c2gn-t">${Object.entries(GAN_TIPOS).map(([k, t]) => `<option value="${k}">${t}</option>`).join('')}</select></label>
        <label class="c2m-l">Monto<input type="text" inputmode="decimal" id="c2gn-m" placeholder="$ 0"></label>
        <label class="c2m-l">Fecha del pago<input type="date" id="c2gn-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Cuenta de donde sale<select id="c2gn-c">${optCuentas('')}</select></label>
        <label class="c2m-l" style="grid-column:1/-1">Detalle (opcional)<input type="text" id="c2gn-d" placeholder="Ej.: anticipo 3 · período 2026"></label>
      </div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Queda en Caja como egreso y se resta de la ganancia del mes de esta fecha.</div>`,
      `<button class="c2-btn pri" onclick="C2.ganConfirmarPago()">Registrar pago</button>`);
  };
  C2.ganConfirmarPago = async function () {
    if (!C2.puedeEscribir()) return;
    const tipo = val('c2gn-t'), monto = numIn(val('c2gn-m')), fecha = val('c2gn-f'), cta = val('c2gn-c');
    if (!GAN_TIPOS[tipo]) return mErr('Elegí qué se paga');
    if (!monto || monto <= 0) return mErr('El monto tiene que ser mayor a cero');
    const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    bloquear(true); mErr('');
    const d = String(val('c2gn-d') || '').trim();
    const r = await SB.from('c2_movimientos').insert({ fecha, tipo: 'egreso', cuenta_id: Number(cta), monto, detalle: d || 'Impuesto a las Ganancias · ' + GAN_TIPOS[tipo], creado_por: quien(), imp_ganancias: tipo });
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    C2.cerrarModal(); toast('Pago a ARCA registrado en Caja ✓', 'ok'); await cargarCaja(); C2.render();
  };

  function vistaCobrarPagar() {
    const tabs = `<div class="c2-tabs">${[['todo', 'Todo el negocio'], ['comer', 'Comer (detalle)']].map(([t, n]) => `<button class="${C2.cpVista === t ? 'on' : ''}" onclick="C2.cpVista='${t}';C2.render()">${n}</button>`).join('')}</div>`;
    if (C2.cpVista === 'comer') return vistaCPComer().replace('<!--c2cp-tabs-->', tabs);
    return `${kicker()}<div class="c2-h1">Cobrar y pagar</div>
      <div class="c2-sub">Todo lo que falta cobrar y pagar en el negocio: Comer, Córdoba, Copias, Empleado de Banco, Informes Banco, Cancelación de Prendas, Sociedades, John Deere, Sueldos, Acuerdos, Oficina${C2.puedeSeccion('socios') ? ' y Socios' : ''}.</div>${tabs}${vistaCPTodo()}`;
  }
  // ══════════════════════════════════════════════════════════════
  // v3.9.211 — FACTURAS DE RETRIBUCIÓN (una por mes y por banco: 4 % + IVA)
  // Columbia manda el mail ~el 10 pidiendo la factura de lo liquidado el mes anterior; la paga ~una semana después.
  // ══════════════════════════════════════════════════════════════
  const RF_IVA = 21;
  const rfMesAnt = ym => { const d = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 2, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const rfDe = id => C2.rf.items.find(f => String(f.id) === String(id));
  // operaciones con retribución sin facturar y sin cobrar (de un banco y mes, o todas)
  function rfSinFacturar(banco, ym) {
    return (RECORDS || []).filter(r => r.creditoEstado === 'Liquidado' || r.creditoEstado === 'Pagado').map(C2.calc)
      .filter(x => x.aplicaRetrib && x.it.retrib.valor > 0 && !x.retribCobrada && !x.retribFac && String(x.fechaLiq || '') && (!banco || x.banco === banco) && (!ym || String(x.fechaLiq).slice(0, 7) === ym));
  }
  const rfIr = () => `C2.cpVista='comer';C2.cpTab='retribucion';C2.ir('cobrarpagar')`;
  function rfPanel(w) {
    if (C2.rf.err === 'faltaSQL') return `<div class="c2-card"><div class="c2-note">Para facturar la retribución hay que correr <b>sql/retrib_facturas.sql</b>.</div></div>`;
    if (!C2.rf.ok) return '';
    const grupos = {};
    rfSinFacturar().forEach(x => { const k = x.banco + '|' + String(x.fechaLiq).slice(0, 7); (grupos[k] = grupos[k] || { banco: x.banco, mes: String(x.fechaLiq).slice(0, 7), xs: [] }).xs.push(x); });
    const sinF = Object.values(grupos).sort((a, b) => b.mes.localeCompare(a.mes) || a.banco.localeCompare(b.banco));
    const facs = C2.rf.items.filter(f => !f.anulada).map(rfCalc).filter(x => !x.cobrada || String(x.f.fecha) >= rfMesAnt(rfMesAnt(hoy().slice(0, 7))) + '-01');
    const filaSin = g => { const n = r2(g.xs.reduce((a, x) => a + x.it.retrib.valor, 0)), i = r2(n * RF_IVA / 100);
      return `<tr><td>${colorBanco(g.banco)}</td><td style="font-weight:700">${esc(nomMes(g.mes))}</td><td>${g.xs.length}</td><td class="n">${$c(n)}</td><td class="n">${$c(i)}</td><td class="n" style="font-weight:700">${$c(r2(n + i))}</td>
        <td><span class="c2-b ${g.mes < hoy().slice(0, 7) ? 'am' : 'gy'}">Sin facturar</span></td><td style="text-align:right">${w ? `<button class="c2-btn pri" style="padding:3px 10px;font-size:var(--c2-fs-sm)" onclick="C2.rfFacturar('${esc(g.banco)}','${g.mes}')">🧾 Facturar</button>` : ''}</td></tr>`; };
    const rfMeses = x => { const ms = [...new Set(x.ops.map(o => { const r = (RECORDS || []).find(z => String(z.id) === String(o.id)); return r ? String(C2.calc(r).fechaLiq || '').slice(0, 7) : ''; }).filter(Boolean))].sort(); return ms.length > 1 ? ms.map(nomMes).join(' + ') : nomMes(x.f.mes); };
    const filaFac = x => `<tr><td>${colorBanco(x.f.banco)}</td><td style="font-weight:700">${esc(rfMeses(x))}</td><td>${x.ops.length}</td><td class="n">${$c(x.neto)}</td><td class="n">${$c(x.iva)}</td><td class="n" style="font-weight:700">${$c(x.total)}</td>
        <td>${x.cobrada ? `<span class="c2-b gr">Cobrada ${fD(x.fechaCobro)}</span>` : x.cobrado ? `<span class="c2-b am">Cobro parcial · falta ${$c(x.saldo)}</span>` : `<span class="c2-b am">Facturada · sin cobrar</span>`}
          <div class="c2-f" style="font-size:var(--c2-fs-xs)">Factura ${esc(x.f.numero)} del ${fD(x.f.fecha)}${x.movs.length ? ' · cobros: ' + x.movs.map(m => fD(m.fecha) + ' ' + $c(num(m.monto)) + (m.ret ? ' (retención)' : '') + (w && !m.ret ? ` <a href="#" onclick="C2.abrirAnular('${m.id}');return false">anular</a>` : '')).join(' · ') : ''}</div></td>
        <td style="text-align:right;white-space:nowrap">${w && !x.cobrada ? `<button class="c2-btn pri" style="padding:3px 10px;font-size:var(--c2-fs-sm)" onclick="C2.rfCobrar(${x.f.id})">💰 Registrar cobro</button>` : ''}${w && !x.movs.length ? ` <button class="c2-btn" style="padding:3px 10px;font-size:var(--c2-fs-sm);color:var(--c2-neg);border-color:var(--c2-neg-line)" onclick="C2.rfAnular(${x.f.id})">Anular</button>` : ''}</td></tr>`;
    return `<div class="c2-card" style="border-color:var(--c2-acc)">
      <h3>🧾 Facturas de retribución</h3>
      <div class="c2-sub">Solo ${esc(rfBancos().map(bancoDisplay).join(', '))} paga retribución. Se le factura una vez por mes lo liquidado el mes anterior: ${pct(C2.coef.retribBanco)} + ${RF_IVA} % de IVA. La ganancia es el ${pct(C2.coef.retribBanco)} y cuenta en el mes en que el banco paga; el IVA va a la sección IVA en el mes de la factura.</div>
      ${sinF.length || facs.length ? `<div style="overflow-x:auto"><table class="c2-t" style="margin-top:8px;min-width:760px"><thead><tr><th>Banco</th><th>Liquidaciones de</th><th>Ops.</th><th class="n">Retribución</th><th class="n">IVA</th><th class="n">Total</th><th>Estado</th><th></th></tr></thead>
        <tbody>${sinF.map(filaSin).join('')}${facs.map(filaFac).join('')}</tbody></table></div>` : '<div class="c2-empty">✅ No hay retribuciones para facturar.</div>'}
    </div>`;
  }
  C2.rfFacturar = function (banco, ym) {   // v3.9.212: se puede tildar cualquiera pendiente (ym = las que vienen tildadas)
    if (!C2.puedeEscribir() || !C2.rf.ok) return;
    banco = banco || rfBancos()[0];
    const xs = rfSinFacturar(banco).sort((a, b) => String(a.fechaLiq).localeCompare(String(b.fechaLiq)));
    if (!xs.length) { toast('No hay retribuciones de ' + bancoDisplay(banco) + ' sin facturar', 'warn'); return; }
    const marc = x => !ym || String(x.fechaLiq).slice(0, 7) === ym;
    const n = r2(xs.filter(marc).reduce((a, x) => a + x.it.retrib.valor, 0)), i = r2(n * RF_IVA / 100);
    C2.modal('🧾 Factura de retribución · ' + esc(bancoDisplay(banco)), `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">N° de factura<input type="text" id="c2rf-n" placeholder="Ej.: 0001-00001234"></label>
        <label class="c2m-l">Fecha de la factura<input type="date" id="c2rf-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l" style="grid-column:1/-1">Observaciones<input type="text" id="c2rf-o"></label>
      </div>
      <div style="overflow-x:auto"><table class="c2-t" style="margin-top:12px"><thead><tr><th></th><th>Liquidado</th><th>Cliente</th><th class="n">Crédito</th><th class="n">Retribución</th></tr></thead><tbody>
        ${xs.map(x => `<tr><td><input type="checkbox" data-rfop="${esc(x.r.id)}"${marc(x) ? ' checked' : ''}></td><td>${fD(x.fechaLiq)}</td><td>${esc(x.r.nombrecliente || '—')}</td><td class="n">${$c(x.I)}</td><td class="n">${$c(x.it.retrib.valor)}</td></tr>`).join('')}
        <tr class="tot"><td colspan="4">Retribución (${xs.filter(marc).length} tildada${xs.filter(marc).length !== 1 ? 's' : ''})</td><td class="n">${$c(n)}</td></tr>
        <tr><td colspan="4">IVA ${RF_IVA} %</td><td class="n">${$c(i)}</td></tr>
        <tr class="tot"><td colspan="4">Total de la factura</td><td class="n">${$c(r2(n + i))}</td></tr></tbody></table></div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Tildá las que van en esta factura (pueden ser de distintos meses). Los totales finales se calculan con las tildadas.</div>`,
      `<button class="c2-btn pri" onclick="C2.rfConfirmarFactura('${esc(banco)}')">Guardar factura</button>`);
  };
  C2.rfConfirmarFactura = async function (banco) {
    if (!C2.puedeEscribir()) return;
    const numero = String(val('c2rf-n') || '').trim(), fecha = val('c2rf-f'), obs = String(val('c2rf-o') || '').trim() || null;
    if (!numero) return mErr('Poné el número de factura');
    if (!fecha) return mErr('Poné la fecha');
    if (fecha > hoy()) return mErr('La fecha no puede ser futura');
    if (C2.mesCerrado(fecha)) return mErr(msgCerrado(fecha));
    if (C2.rf.items.some(f => !f.anulada && String(f.numero).trim().toLowerCase() === numero.toLowerCase())) return mErr('Ya existe una factura de retribución con ese número');
    const sel = new Set([...document.querySelectorAll('#c2-modal input[data-rfop]:checked')].map(e => e.getAttribute('data-rfop')));
    const xs = rfSinFacturar(banco).filter(x => sel.has(String(x.r.id)));
    if (!xs.length) return mErr('Tildá al menos una operación');
    const ym = xs.map(x => String(x.fechaLiq).slice(0, 7)).sort().pop();   // mes de las liquidaciones (el último, si son varios)
    const neto = r2(xs.reduce((a, x) => a + x.it.retrib.valor, 0)), iva = r2(neto * RF_IVA / 100);
    bloquear(true); mErr('');
    const r = await SB.from('c2_retrib_facturas').insert({ banco, mes: ym, numero, fecha, neto, iva_pct: RF_IVA, iva, total: r2(neto + iva), ops: xs.map(x => ({ id: String(x.r.id), neto: x.it.retrib.valor })), obs, creado_por: quien() }).select().single();
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_retrib_facturas', r.data.id, [{ campo: 'factura retribución', ant: null, nuevo: numero + ' · ' + bancoDisplay(banco) + ' · ' + ym + ' · ' + r2(neto + iva) }]);
    C2.cerrarModal(); toast('Factura ' + numero + ' guardada ✓', 'ok');
    await cargarRetrib(); C2.render();
  };
  C2.rfCobrar = function (id) {
    if (!C2.puedeEscribir() || !C2.caja.ok) return;
    const f = rfDe(id); if (!f) return;
    const x = rfCalc(f);
    C2.modal('💰 Cobro factura ' + esc(f.numero), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">Retribución ${esc(bancoDisplay(f.banco))} · ${esc(nomMes(f.mes))} · ${x.ops.length} operaci${x.ops.length !== 1 ? 'ones' : 'ón'} · total ${$c(x.total)} · saldo <b>${$c(x.saldo)}</b></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Monto cobrado<input type="text" inputmode="decimal" id="c2rc-m" value="${fmtIn(x.saldo)}"></label>
        <label class="c2m-l">Fecha<input type="date" id="c2rc-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Cuenta<select id="c2rc-c">${optCuentas('')}</select></label>
        <label class="c2m-l">Detalle<input type="text" id="c2rc-d" value="${esc('Cobro factura ' + f.numero + ' · retribución ' + bancoDisplay(f.banco))}"></label>
      </div>${retBloque('c2rc', x.saldo, 'c2rc-m')}
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Cuando la factura queda cobrada, las ${x.ops.length} operaciones quedan con la retribución cobrada en esta fecha.</div>`,
      `<button class="c2-btn pri" onclick="C2.rfConfirmarCobro(${f.id})">Registrar cobro</button>`);
  };
  C2.rfConfirmarCobro = async function (id) {
    if (!C2.puedeEscribir()) return;
    const f = rfDe(id); if (!f) return;
    const x = rfCalc(f);
    const monto = numIn(val('c2rc-m')) || 0, fecha = val('c2rc-f'), cta = val('c2rc-c');
    const R = retLeer('c2rc'), ce = retChequeo(R); if (ce) return mErr(ce);
    if (monto < 0 || (!(monto > 0) && !R.tot)) return mErr('El monto tiene que ser mayor a cero');
    if (monto + R.tot > x.saldo + 0.5) return mErr('Lo cobrado más las retenciones supera el saldo de la factura (' + $c(x.saldo) + ')');
    const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    bloquear(true); mErr('');
    const er = await retGuardar(R.rows, fecha, { retrib_factura_id: f.id }, 'Retención · factura ' + f.numero + ' · retribución ' + bancoDisplay(f.banco));
    if (er) { bloquear(false); return mErr('Error: ' + errTxt(er)); }
    if (monto > 0) { const res = await SB.from('c2_movimientos').insert({ fecha, tipo: 'ingreso', cuenta_id: Number(cta), monto, detalle: String(val('c2rc-d') || '').trim() || null, creado_por: quien(), retrib_factura_id: f.id });
      if (res.error) { bloquear(false); await cargarRet(); return mErr('Error: ' + errTxt(res.error)); } }
    C2.cerrarModal(); toast(monto > 0 ? 'Cobro registrado en Caja ✓' : 'Retenciones guardadas ✓', 'ok');
    await cargarCaja(); C2.render();
  };
  C2.rfAnular = function (id) {
    if (!C2.puedeEscribir()) return;
    const f = rfDe(id); if (!f) return;
    if (C2.mesCerrado(f.fecha)) { toast(msgCerrado(f.fecha), 'warn'); return; }
    if (rfCalc(f).movs.length) { toast('La factura tiene cobros: anulalos primero', 'warn'); return; }
    C2.modal('Anular factura ' + esc(f.numero), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">Las operaciones de esta factura vuelven a quedar <b>sin facturar</b>. La factura no se borra: queda anulada.</div>
      <label class="c2m-l">Motivo (obligatorio)<input type="text" id="c2ra-mot" placeholder="Ej.: número mal cargado"></label>`,
      `<button class="c2-btn" style="background:var(--c2-neg);border-color:var(--c2-neg);color:#fff" onclick="C2.rfConfirmarAnular(${f.id})">Anular</button>`);
  };
  C2.rfConfirmarAnular = async function (id) {
    if (!C2.puedeEscribir()) return;
    const mot = String(val('c2ra-mot') || '').trim();
    if (mot.length < 3) return mErr('Escribí el motivo');
    bloquear(true); mErr('');
    const r = await SB.from('c2_retrib_facturas').update({ anulada: true, anulada_por: quien(), anulada_at: new Date().toISOString(), motivo_anulacion: mot }).eq('id', id).eq('anulada', false);
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_retrib_facturas', id, [{ campo: 'anulada', ant: null, nuevo: mot }]);
    C2.cerrarModal(); toast('Factura anulada', 'ok');
    await cargarRetrib(); C2.render();
  };
  // Configuración: qué bancos pagan retribución
  C2.rfEditBancos = function () {
    if (!C2.puedeEscribir()) return;
    C2.modal('Bancos que pagan retribución', `
      <label class="c2m-l">Bancos (separados por coma)<input type="text" id="c2rb-b" value="${esc(rfBancos().join(', '))}"></label>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Las operaciones de los demás bancos no llevan retribución. Los meses cerrados no cambian.</div>`,
      `<button class="c2-btn pri" onclick="C2.rfGuardarBancos()">Guardar</button>`);
  };
  C2.rfGuardarBancos = async function () {
    if (!C2.puedeEscribir()) return;
    const bs = String(val('c2rb-b') || '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean);
    if (!bs.length) return mErr('Poné al menos un banco');
    bloquear(true); mErr('');
    const r = await SB.from('c2_soc_config').upsert({ clave: 'retrib_bancos', valor: bs.join(','), actualizado_por: quien(), updated_at: new Date().toISOString() }, { onConflict: 'clave' });
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_soc_config', 'retrib_bancos', [{ campo: 'bancos con retribución', ant: rfBancos().join(','), nuevo: bs.join(',') }]);
    C2.rf.bancos = bs; C2._rfIdx = null; C2.cerrarModal(); toast('Guardado ✓', 'ok'); C2.render();
  };

  function vistaCPComer() {
    const w = C2.puedeEscribir() && C2.caja.ok;
    const todos = C2.pendientes();
    const q = C2.cpQ.toLowerCase();
    const filtrados = !q ? todos : todos.filter(p => [p.x.r.nombrecliente, p.x.r.dni, p.x.r.dominio, p.x.r.concesionaria, p.x.r.gestorAsignado, p.x.banco, p.grupo].some(v => String(v || '').toLowerCase().includes(q)));
    const tot = t => filtrados.filter(p => p.tab === t).reduce((s, p) => s + (p.monto || 0), 0);
    const cnt = t => filtrados.filter(p => p.tab === t).length;
    const tabsVis = CP_TABS.filter(([k]) => C2.caja.ok || ['agencia', 'gestor', 'retribucion'].includes(k));
    if (!tabsVis.some(([k]) => k === C2.cpTab)) C2.cpTab = 'agencia';
    const kpis = tabsVis.map(([k, t, tipo]) => `<div class="c2-kpi c2-kpi-click${C2.cpTab === k ? ' on' : ''}" onclick="C2.cpTab='${k}';C2.render()">
        <div class="l">${t}</div><div class="v ${tipo === 'pagar' ? 'neg' : tipo === 'cobrar' ? 'pos' : ''}">${$c(tot(k))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${cnt(k)} ${cnt(k) === 1 ? 'operación' : 'operaciones'}</div></div>`).join('');

    const lista = filtrados.filter(p => p.tab === C2.cpTab);
    const grupos = {};
    lista.forEach(p => { (grupos[p.grupo] = grupos[p.grupo] || []).push(p); });
    const gs = Object.entries(grupos).map(([g, items]) => ({ g, items: items.sort((a, b) => (b.dias ?? -1) - (a.dias ?? -1)), total: items.reduce((s, p) => s + (p.monto || 0), 0), max: Math.max(...items.map(p => p.dias ?? -1)) }))
      .sort((a, b) => b.total - a.total);
    const colDias = d => d === null || d < 0 ? '<span style="color:var(--muted)">—</span>' : `<span class="c2-b ${d > 30 ? 're' : d > 10 ? 'am' : 'gy'}">${d} d</span>`;
    const lblBtn = { agencia: 'Pagar', gestor: 'Pagar', comercial: 'Pagar', extras: 'Pagar', retribucion: 'Registrar cobro', liquidacion: 'Registrar ingreso' };
    const lblDe = p => p.x.finso && p.vinculo === 'agencia' ? 'Marcar pagada' : p.x.finso && p.vinculo === 'liquidacion' ? 'Registrar comisión' : lblBtn[p.vinculo];   // v3.9.213
    const filasGrupo = items => items.map(p => `<tr>
        <td style="white-space:nowrap">${fD(p.desde)}</td>
        <td>${colDias(p.dias)}</td>
        <td><a href="#" onclick="C2.ir('liquidacion','${esc(p.x.r.id)}');return false" style="font-weight:700">${esc(p.x.r.nombrecliente || '—')}</a></td>
        <td>${C2.cpTab === 'pasar' ? esc(p.vinculo === 'agencia' ? p.x.r.concesionaria || '—' : p.vinculo === 'gestor' ? p.x.r.gestorAsignado || '—' : bancoDisplay(p.x.banco)) : C2.cpTab === 'retribucion' || C2.cpTab === 'liquidacion' ? esc(p.x.r.concesionaria || '—') : colorBanco(p.x.banco)}</td>
        <td class="n" style="font-weight:700">${$c(p.monto)}</td>
        <td style="text-align:right">${w ? (p.accion === 'pasar'
          ? `<button class="c2-btn" style="padding:3px 10px;font-size:var(--c2-fs-sm);border-color:var(--c2-acc);color:var(--c2-acc)" onclick="C2.abrirPago('${esc(p.x.r.id)}','${p.vinculo}',true)">Pasar a caja</button>`
          : p.vinculo === 'retribucion' && p.x.retribFac ? `<span class="c2-b am">Factura ${esc(p.x.retribFac.f.numero)}</span>`
          : p.vinculo === 'retribucion' && C2.rf.ok && rfBancos().includes(p.x.banco) ? `<button class="c2-btn pri" style="padding:3px 10px;font-size:var(--c2-fs-sm)" onclick="C2.rfFacturar('${esc(p.x.banco)}','${String(p.x.fechaLiq).slice(0, 7)}')">🧾 Facturar</button>`
          : `<button class="c2-btn pri" style="padding:3px 10px;font-size:var(--c2-fs-sm)" onclick="C2.abrirPago('${esc(p.x.r.id)}','${p.vinculo}')">${lblDe(p)}</button>`) : ''}</td>
      </tr>`).join('');
    const colTit = C2.cpTab === 'pasar' ? 'Agencia / gestor / banco' : C2.cpTab === 'retribucion' || C2.cpTab === 'liquidacion' ? 'Agencia' : 'Banco';
    const bloques = gs.map(o => {
      const key = C2.cpTab + '|' + o.g;
      const abierto = C2.cpAbiertos[key] ?? (gs.length <= 3 || !!q);
      return `<details class="c2-grp"${abierto ? ' open' : ''} ontoggle="C2.cpToggle(${esc(JSON.stringify(key))},this.open)">
        <summary><span class="t">${esc(o.g)}</span><span class="c2-b gy">${o.items.length}</span>${o.max >= 0 ? `<span class="c2-f" style="font-size:var(--c2-fs-sm)">más antigua ${o.max} d</span>` : ''}<span class="tot">${$c(o.total)}</span></summary>
        <div style="overflow-x:auto"><table class="c2-t"><thead><tr><th>${C2.cpTab === 'pasar' ? 'Fecha vieja' : 'Liquidado'}</th><th>Días</th><th>Cliente</th><th>${colTit}</th><th class="n">Monto</th><th></th></tr></thead><tbody>${filasGrupo(o.items)}</tbody></table></div>
      </details>`;
    }).join('');
    const ayuda = {
      agencia: 'Operaciones con el pago a la agencia pendiente (A liquidar = I − bruta − gestoría). Agrupado por agencia. Las de Finso no salen de Caja: solo se marca la fecha en que Finso pagó.',
      gestor: 'Comisión del gestor + gastos de gestoría pendientes. Agrupado por gestor.',
      comercial: 'Comisión comercial / operativa (dato cargado o ajustado) que todavía no tiene pago en Caja. Agrupado por agencia.',
      extras: 'Pagos extras (dato cargado o ajustado) que todavía no tienen pago en Caja. Agrupado por agencia.',
      retribucion: 'Retribución (I × ' + pct(C2.coef.retribBanco) + ' + IVA) que todavía no pagó el banco. Solo la pagan: ' + rfBancos().map(bancoDisplay).join(', ') + '. Se factura una vez por mes (abajo). Agrupado por banco.',
      liquidacion: 'Liquidadas desde el ' + fD(arranque()) + ' cuyo ingreso del banco todavía no se cargó en caja. Las de ' + C2.finso.bancos.map(bancoDisplay).join(' y ') + ' liquidadas desde el ' + fD(C2.finso.desde) + ' van por Finso: entra solo la comisión (menos la comisión comercial, que Finso descuenta).',
      pasar: 'Pagos y cobros tildados en la Contabilidad vieja (desde el ' + fD(arranque()) + ') que todavía no tienen movimiento en caja.'
    }[C2.cpTab];
    return `
      ${kicker()}
      <div class="c2-h1">Cobrar y pagar</div>
      <div class="c2-sub">Lo pendiente de las operaciones de la Comer en Liquidado o Pagado. Días = desde la fecha de Liquidado.${w ? '' : C2.caja.ok ? SOLO_LECT : ''}</div><!--c2cp-tabs-->
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(165px,1fr))">${kpis}</div>
      <div class="c2-card">
        <div class="c2-fil" style="margin-top:0">
          <input id="c2-cpq" placeholder="🔍 Cliente, agencia, gestor, banco, DNI…" value="${esc(C2.cpQ)}" oninput="C2.cpQ=this.value;clearTimeout(C2._t);C2._t=setTimeout(()=>{C2.render();const i=document.getElementById('c2-cpq');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)" style="min-width:260px">
          ${gs.length > 1 ? `<button class="c2-btn" onclick="${gs.map(o => `C2.cpAbiertos[${esc(JSON.stringify(C2.cpTab + '|' + o.g))}]=true;`).join('')}C2.render()">Abrir todos</button><button class="c2-btn" onclick="${gs.map(o => `C2.cpAbiertos[${esc(JSON.stringify(C2.cpTab + '|' + o.g))}]=false;`).join('')}C2.render()">Cerrar todos</button>` : ''}
          <span class="c2-kick">${gs.length} grupo${gs.length !== 1 ? 's' : ''} · ${lista.length} ${lista.length === 1 ? 'operación' : 'operaciones'} · ${$c(lista.reduce((s, p) => s + (p.monto || 0), 0))}</span>
        </div>
        <div class="c2-sub" style="margin-bottom:10px">${ayuda}</div>
        ${bloques || '<div class="c2-empty">✅ No hay nada pendiente acá.</div>'}
      </div>${C2.cpTab === 'retribucion' ? rfPanel(w) : ''}`;
  }



  // ══════════════════════════════════════════════════════════════
  // ETAPA 4 — GASTOS (v3.9.53 / v3.9.54)
  // Categorías en c2_gastos_cat (Alquiler, Sueldos, Servicios, Gastos bancarios + las que se agreguen).
  // Cada gasto es un movimiento de Caja (ingreso o egreso) con gasto_cat_id; `detalle` = nota opcional.
  // Editar: tipo, categoría, fecha, cuenta, monto y detalle. Borrar = anular con motivo (C2.abrirAnular).
  // Categorías: agregar, renombrar, activar/desactivar y eliminar si no tienen gastos.
  // Escriben solo admin, claudionieva y malvarez (_C2_ESCRIBEN). SQL: c2_gastos.sql
  // ══════════════════════════════════════════════════════════════
  const gcat = id => C2.caja.gcat.find(g => String(g.id) === String(id));
  const esGasto = m => !!m.gasto_cat_id && (m.tipo === 'ingreso' || m.tipo === 'egreso');
  C2.gastF = { desde: '', hasta: '', cuenta: '', cat: [], tipo: '', q: '', anulados: false };   // v3.9.98: cat = varias categorías a la vez
  const _gCats = () => (Array.isArray(C2.gastF.cat) ? C2.gastF.cat : (C2.gastF.cat ? [C2.gastF.cat] : [])).map(String);
  // v3.9.98: tildar / destildar una categoría del filtro (desde la lista desplegable o tocando su tarjeta)
  C2.gastToggleCat = function (id, abierta) {
    const l = _gCats(), i = l.indexOf(String(id));
    if (i >= 0) l.splice(i, 1); else l.push(String(id));
    C2.gastF.cat = l; C2._gcatPop = !!abierta; C2.render();
  };
  C2.gastCatsTodas = function (todas) { C2.gastF.cat = todas ? C2.caja.gcat.map(g => String(g.id)) : []; C2._gcatPop = true; C2.render(); };
  C2.gastCatPop = function (ev) { if (ev) ev.stopPropagation(); C2._gcatPop = !C2._gcatPop; const p = document.getElementById('c2-gcat-pop'); if (p) p.style.display = C2._gcatPop ? '' : 'none'; };
  document.addEventListener('click', e => {
    if (!C2._gcatPop || (e.target.closest && e.target.closest('#c2-gcat-wrap'))) return;
    C2._gcatPop = false; const p = document.getElementById('c2-gcat-pop'); if (p) p.style.display = 'none';
  });
  C2.gastTab = 'resumen';   // v3.9.138: arranca en el Resumen
  C2.gastFiltrar = function (k, v) { C2.gastF[k] = v; C2.render(); };
  const mesDe = f => String(f || '').slice(0, 7);
  const nombreMes = ym => { const [y, m] = ym.split('-').map(Number); const t = new Date(y, m - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }); return t.charAt(0).toUpperCase() + t.slice(1); };
  const montoTxt = v => { v = num(v) || 0; return Number.isInteger(v) ? v.toLocaleString('es-AR') : v.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); };
  const optCats = sel => C2.caja.gcat.filter(g => g.activo || String(g.id) === String(sel))
    .map(g => `<option value="${g.id}"${String(g.id) === String(sel) ? ' selected' : ''}>${esc(g.nombre)}${g.activo ? '' : ' (inactiva)'}</option>`).join('');

  // ── alta / edición de un gasto ──
  C2.abrirGasto = function (id, tipoIni) {
    if (!C2.puedeEscribir()) { toast('Solo admin, claudionieva y malvarez cargan gastos', 'warn'); return; }
    if (!C2.caja.ok) { toast('Caja y bancos no está disponible', 'er'); return; }
    if (!C2.caja.gcatOk) { toast('Falta correr c2_gastos.sql en Supabase', 'warn'); return; }
    if (!C2.caja.cuentas.some(c => c.activa)) { toast('Primero cargá una cuenta en Caja y bancos → Cuentas y conceptos', 'warn'); return; }
    const m = id ? C2.caja.movs.find(x => String(x.id) === String(id)) : null;
    if (id && (!m || m.anulado)) { toast('Ese gasto ya no se puede editar', 'warn'); return; }
    if (m && C2.mesCerrado(m.fecha)) { toast(msgCerrado(m.fecha), 'warn'); return; }   // v3.9.74
    const tipo = m ? m.tipo : (tipoIni === 'ingreso' ? 'ingreso' : 'egreso');
    const catSel = m ? m.gasto_cat_id : (_gCats().length === 1 ? _gCats()[0] : '');
    C2.modal(m ? '✏️ Editar gasto' : tipoIni === 'ingreso' ? '💰 Nuevo ingreso' : tipoIni === 'egreso' ? '💸 Nuevo egreso' : '➕ Nuevo gasto', `<div class="c2m-g">
        <label>Tipo<select id="c2g-tipo" onchange="const w=document.getElementById('c2g-ivawrap');if(w)w.style.display=this.value==='egreso'?'grid':'none'"><option value="egreso"${tipo === 'egreso' ? ' selected' : ''}>💸 Egreso (sale plata)</option><option value="ingreso"${tipo === 'ingreso' ? ' selected' : ''}>💰 Ingreso (entra plata)</option></select></label>
        <label>Categoría<select id="c2g-cat" onchange="document.getElementById('c2g-nuevawrap').style.display=this.value==='__nueva'?'':'none';if(this.value==='__nueva')setTimeout(()=>document.getElementById('c2g-nueva').focus(),20)"><option value="">— elegí —</option>${optCats(catSel)}<option value="__nueva">➕ Nueva categoría…</option></select></label>
        <label id="c2g-nuevawrap" style="grid-column:1/-1;display:none">Nombre de la nueva categoría<input type="text" id="c2g-nueva" placeholder="Ej.: Publicidad" autocomplete="off"></label>
        <label>Fecha<input type="date" id="c2g-fecha" value="${m ? String(m.fecha).slice(0, 10) : hoy()}" min="${arranque()}" max="${hoy()}"></label>
        <label>Cuenta<select id="c2g-cuenta">${optCuentas(m ? m.cuenta_id : (C2.gastF.cuenta || C2._ultCuenta))}</select></label>
        <label>Monto<input type="text" inputmode="decimal" id="c2g-monto" value="${m ? montoTxt(m.monto) : ''}" placeholder="0"></label>
        <label>Detalle (opcional)<input type="text" id="c2g-det" value="${esc(m ? m.detalle || '' : '')}" placeholder="Ej.: noviembre, factura 0012…"></label>
        <div id="c2g-ivawrap" style="grid-column:1/-1;border-top:1px dashed #e2e8f0;padding-top:8px;display:${tipo === 'egreso' ? 'grid' : 'none'};grid-template-columns:1fr 1fr 1fr;gap:8px 10px">
          <div style="grid-column:1/-1;font-size:12px;color:#64748b">🧾 Si es una compra con factura, completá el IVA y va solo a <b>IVA compras</b> del mes (se resta del IVA a pagar).</div>
          <label>IVA de la factura<input type="text" inputmode="decimal" id="c2g-iva" value="${m && num(m.iva_compra) ? montoTxt(m.iva_compra) : ''}" placeholder="vacío = sin IVA"></label>
          <label>Proveedor<input type="text" id="c2g-ivap" value="${esc(m ? m.iva_proveedor || '' : '')}" placeholder="Razón social"></label>
          <label>N° de factura<input type="text" id="c2g-ivac" value="${esc(m ? m.iva_comprobante || '' : '')}" placeholder="Opcional"></label>
        </div>
      </div>
      <div class="c2-f" style="margin-top:8px">Queda como movimiento en Caja y bancos: el egreso baja el saldo de la cuenta y el ingreso lo sube.</div>`,
      `<button class="c2-btn pri" onclick="C2.guardarGasto(${m ? m.id : 'null'})">Guardar</button>`);
  };

  // crea una categoría (o reactiva una inactiva con el mismo nombre) y la devuelve
  async function crearCategoria(nombre) {
    const ex = C2.caja.gcat.find(g => g.nombre.trim().toLowerCase() === nombre.toLowerCase());
    if (ex) {
      if (!ex.activo) { const r = await SB.from('c2_gastos_cat').update({ activo: true }).eq('id', ex.id); if (r.error) throw r.error; ex.activo = true; }
      return ex;
    }
    const orden = C2.caja.gcat.reduce((mx, g) => Math.max(mx, g.orden || 0), 0) + 1;
    const r = await SB.from('c2_gastos_cat').insert({ nombre, orden, creado_por: quien() }).select().single();
    if (r.error) throw r.error;
    C2.caja.gcat.push(r.data);
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_gastos_cat', r.data.id, [{ campo: 'alta', ant: null, nuevo: nombre }]);
    return r.data;
  }

  C2.guardarGasto = async function (id) {
    const tipo = val('c2g-tipo'), catV = val('c2g-cat'), fecha = val('c2g-fecha'), cta = val('c2g-cuenta'), monto = numIn(val('c2g-monto'));
    const det = String(val('c2g-det') || '').trim(), nueva = String(val('c2g-nueva') || '').trim();
    if (!['ingreso', 'egreso'].includes(tipo)) return mErr('Elegí si es ingreso o egreso');
    if (!catV) return mErr('Elegí la categoría');
    if (catV === '__nueva' && nueva.length < 2) return mErr('Escribí el nombre de la nueva categoría');
    const e = validarFechaCuenta(fecha, cta); if (e) return mErr(e);
    if (!monto || monto <= 0) return mErr('El monto tiene que ser mayor a cero');
    bloquear(true); mErr('');
    try {
      const cat = catV === '__nueva' ? await crearCategoria(nueva) : gcat(catV);
      if (!cat) throw new Error('categoría inexistente');
      const row = { tipo, gasto_cat_id: cat.id, fecha, cuenta_id: Number(cta), monto, detalle: det || null };
      // v3.9.203: IVA de la factura de compra (solo egresos) → IVA compras
      { const t = String(val('c2g-iva') || '').trim(), iv = tipo === 'egreso' && t ? numIn(t) : null;
        if (t && tipo === 'egreso' && (iv === null || iv < 0 || iv >= monto)) throw new Error('El IVA tiene que ser un monto menor al total del gasto');
        row.iva_compra = iv ? r2(iv) : null; row.iva_proveedor = iv ? (String(val('c2g-ivap') || '').trim() || null) : null; row.iva_comprobante = iv ? (String(val('c2g-ivac') || '').trim() || null) : null; }
      if (id) {
        const ant = C2.caja.movs.find(x => String(x.id) === String(id));
        if (!ant || ant.anulado) throw new Error('el gasto ya no existe o está anulado');
        const cambios = [['tipo', ant.tipo, tipo], ['categoría', (gcat(ant.gasto_cat_id) || {}).nombre, cat.nombre], ['fecha', String(ant.fecha).slice(0, 10), fecha],
          ['cuenta', (cuenta(ant.cuenta_id) || {}).nombre, (cuenta(cta) || {}).nombre], ['monto', num(ant.monto), monto], ['detalle', ant.detalle || '', det], ['IVA', num(ant.iva_compra) || 0, row.iva_compra || 0], ['proveedor', ant.iva_proveedor || '', row.iva_proveedor || ''], ['N° factura compra', ant.iva_comprobante || '', row.iva_comprobante || '']]
          .filter(([, a, b]) => typeof b === 'number' ? num(a) !== b : String(a ?? '') !== String(b ?? ''));
        if (!cambios.length) { C2.cerrarModal(); return; }
        const res = await SB.from('c2_movimientos').update(row).eq('id', id).eq('anulado', false).select();
        if (res.error) throw res.error;
        if (!(res.data || []).length) throw new Error('no se pudo modificar (puede que la base no permita editar movimientos)');
        if (typeof registrarHistorial === 'function') registrarHistorial('c2_movimientos', id, cambios.map(([campo, a, b]) => ({ campo: 'gasto · ' + campo, ant: a ?? null, nuevo: b })));
        toast('Gasto modificado ✓', 'ok');
      } else {
        const res = await SB.from('c2_movimientos').insert({ ...row, creado_por: quien() }).select().single();
        if (res.error) throw res.error;
        toast((tipo === 'ingreso' ? 'Ingreso' : 'Gasto') + ' guardado ✓', 'ok');
      }
      C2._ultCuenta = cta;
      C2.cerrarModal();
      await cargarCaja(); C2.render();
    } catch (err) { bloquear(false); mErr('Error: ' + errTxt(err)); }
  };

  // ── categorías ──
  C2.abrirCategoria = function (id) {
    if (!C2.puedeEscribir() || !C2.caja.gcatOk) return;
    const g = id ? gcat(id) : null;
    C2.modal(g ? 'Editar categoría' : 'Nueva categoría', `<div class="c2m-g">
        <label style="grid-column:1/-1">Nombre<input type="text" id="c2gc-nom" value="${esc(g ? g.nombre : '')}" placeholder="Ej.: Publicidad" autocomplete="off"></label>
        ${g ? `<label class="c2m-chk" style="grid-column:1/-1"><input type="checkbox" id="c2gc-act"${g.activo ? ' checked' : ''}> Activa (si la desactivás no aparece para cargar gastos nuevos; los cargados quedan igual)</label>` : ''}
      </div>`,
      `<button class="c2-btn pri" onclick="C2.guardarCategoria(${g ? g.id : 'null'})">Guardar</button>`);
  };
  C2.guardarCategoria = async function (id) {
    const nombre = String(val('c2gc-nom') || '').trim();
    if (nombre.length < 2) return mErr('Poné el nombre');
    if (C2.caja.gcat.some(g => g.nombre.trim().toLowerCase() === nombre.toLowerCase() && String(g.id) !== String(id))) return mErr('Ya existe una categoría con ese nombre');
    bloquear(true); mErr('');
    try {
      if (id) {
        const g = gcat(id), row = { nombre, activo: !!val('c2gc-act') };
        const r = await SB.from('c2_gastos_cat').update(row).eq('id', id);
        if (r.error) throw r.error;
        const cambios = [['nombre', g.nombre, row.nombre], ['activa', g.activo, row.activo]].filter(([, a, b]) => String(a) !== String(b));
        if (cambios.length && typeof registrarHistorial === 'function') registrarHistorial('c2_gastos_cat', id, cambios.map(([campo, a, b]) => ({ campo, ant: a, nuevo: b })));
      } else await crearCategoria(nombre);
      C2.cerrarModal(); toast('Categoría guardada ✓', 'ok');
      await cargarCaja(); C2.render();
    } catch (err) { bloquear(false); mErr('Error: ' + errTxt(err)); }
  };
  C2.eliminarCategoria = function (id) {
    if (!C2.puedeEscribir()) return;
    const g = gcat(id); if (!g) return;
    if (C2.caja.movs.some(m => String(m.gasto_cat_id) === String(id))) { toast('La categoría tiene gastos cargados (aunque estén anulados): desactivala en vez de eliminarla', 'warn'); return; }
    C2.modal('Eliminar categoría', `<div style="font-size:var(--c2-fs)">¿Eliminar la categoría <b>${esc(g.nombre)}</b>? No tiene gastos cargados.</div>`,
      `<button class="c2-btn" style="background:var(--c2-neg);border-color:var(--c2-neg);color:#fff" onclick="C2.confirmarEliminarCategoria(${g.id})">Eliminar</button>`);
  };
  C2.confirmarEliminarCategoria = async function (id) {
    const g = gcat(id); if (!g) return;
    bloquear(true); mErr('');
    const r = await SB.from('c2_gastos_cat').delete().eq('id', id);
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_gastos_cat', id, [{ campo: 'eliminada', ant: g.nombre, nuevo: null }]);
    C2.gastF.cat = _gCats().filter(x => x !== String(id));
    C2.cerrarModal(); toast('Categoría eliminada', 'ok');
    await cargarCaja(); C2.render();
  };

  // ── vista ──
  function vistaGastos() {
    const k = C2.caja, w = C2.puedeEscribir() && k.ok && k.gcatOk;
    const head = `${kicker()}<div class="c2-h1">Gastos</div>
      <div class="c2-sub">Gastos e ingresos que no son de una operación, por categoría. Cada uno queda como movimiento en Caja y bancos.${C2.puedeEscribir() ? '' : SOLO_LECT}</div>`;
    if (k.err === 'faltaSQL') return head + avisoSQL('Caja y bancos', 'c2_etapa2.sql');
    if (k.err) return head + avisoCarga('Caja y bancos', k.err);
    if (!k.gcatOk) return head + avisoSQL('las categorías de Gastos', 'c2_gastos.sql');
    const tabs = `<div class="c2-tabs"><button class="${C2.gastTab === 'resumen' ? 'on' : ''}" onclick="C2.gastTab='resumen';C2.render()">Resumen</button><button class="${C2.gastTab === 'movimientos' ? 'on' : ''}" onclick="C2.gastTab='movimientos';C2.render()">Movimientos</button><button class="${C2.gastTab === 'oficina' ? 'on' : ''}" onclick="C2.gastTab='oficina';C2.render()">🏢 Oficina</button><button class="${C2.gastTab === 'categorias' ? 'on' : ''}" onclick="C2.gastTab='categorias';C2.render()">Categorías</button></div>`;
    return head + tabs + (C2.gastTab === 'oficina' ? vistaGastosOficina(w) : C2.gastTab === 'categorias' ? vistaGastosCat(w) : C2.gastTab === 'resumen' ? vistaGastosResumen(w) : vistaGastosMovs(w));   // v3.9.142: + Oficina
  }

  function vistaGastosCat(w) {
    const k = C2.caja;
    const usos = id => k.movs.filter(m => !m.anulado && String(m.gasto_cat_id) === String(id)).length;
    const alguno = id => k.movs.some(m => String(m.gasto_cat_id) === String(id));
    const filas = k.gcat.map(g => `<tr>
        <td style="font-weight:700">${esc(g.nombre)}</td>
        <td class="n">${usos(g.id)}</td>
        <td><span class="c2-b ${g.activo ? 'gr' : 'gy'}">${g.activo ? 'activa' : 'inactiva'}</span></td>
        <td style="white-space:nowrap;text-align:right">${w ? `<button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" onclick="C2.abrirCategoria(${g.id})">Editar</button>${alguno(g.id) ? '' : ` <button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm);color:var(--c2-neg);border-color:var(--c2-neg-line)" onclick="C2.eliminarCategoria(${g.id})">Eliminar</button>`}` : ''}</td></tr>`).join('');
    return `<div class="c2-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><h3>Categorías</h3><div class="c2-sub">Las que tienen gastos cargados no se pueden eliminar: se desactivan.</div></div>
        ${w ? '<button class="c2-btn pri" onclick="C2.abrirCategoria()">+ Nueva categoría</button>' : ''}</div>
        <div style="overflow-x:auto;margin-top:10px">${k.gcat.length ? `<table class="c2-t"><thead><tr><th>Categoría</th><th class="n">Gastos</th><th>Estado</th><th></th></tr></thead><tbody>${filas}</tbody></table>` : '<div class="c2-empty">Sin categorías</div>'}</div>
      </div>`;
  }

  // v3.9.121: los sueldos se ven en Gastos, pero se cargan y se restan desde Sueldos (si no, se contarían dos veces)
  function gastosSueldos(mesHoy, mesAnt) {
    if (!C2.sue.ok || !C2.sue.liq.some(l => !l.anulado)) return '';
    const pagadoEn = ym => C2.caja.movs.filter(m => !m.anulado && m.sueldo_liq_id && mesDe(m.fecha) === ym).reduce((a, m) => a + (num(m.monto) || 0), 0);
    const col = ym => { const M = sueldosMes(ym); return `<div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(nombreMes(ym))}</div><div style="font-weight:800;font-size:var(--c2-fs-lg)" class="neg">${$c(M.costo)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${M.n} liquidaci${M.n !== 1 ? 'ones' : 'ón'} · pagado ${$c(pagadoEn(ym))}${M.saldo > 0.5 ? ' · falta pagar ' + $c(M.saldo) : ''}</div></div>`; };
    return `<div class="c2-card" style="margin-bottom:14px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-start">
        <div><h3>Sueldos, quincenas y vacaciones</h3><div class="c2-sub">Vienen de Sueldos y ya se restan en el Resumen del mes. No los cargues también acá como gasto: se contarían dos veces.</div></div>
        <a href="#" onclick="C2.sueTab='liquidaciones';C2.ir('sueldos');return false">ver Sueldos ›</a></div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;margin-top:10px">${col(mesHoy)}${col(mesAnt)}</div></div>`;
  }

  function vistaGastosMovs(w) {
    const k = C2.caja, f = C2.gastF, selCats = _gCats();
    const todos = k.movs.filter(esGasto);
    const activos = todos.filter(m => !m.anulado);
    const mesHoy = hoy().slice(0, 7);
    const dAnt = new Date(); dAnt.setDate(1); dAnt.setMonth(dAnt.getMonth() - 1);
    const mesAnt = dAnt.getFullYear() + '-' + String(dAnt.getMonth() + 1).padStart(2, '0');
    const suma = (arr, t) => arr.filter(m => !m.anulado && m.tipo === t).reduce((s, m) => s + (num(m.monto) || 0), 0);
    const delMes = ym => activos.filter(m => mesDe(m.fecha) === ym);
    let lista = todos.filter(m => {
      if (!f.anulados && m.anulado) return false;
      if (f.cuenta && String(m.cuenta_id) !== String(f.cuenta)) return false;
      if (selCats.length && !selCats.includes(String(m.gasto_cat_id))) return false;
      if (f.tipo && m.tipo !== f.tipo) return false;
      if (f.desde && String(m.fecha) < f.desde) return false;
      if (f.hasta && String(m.fecha) > f.hasta) return false;
      if (f.q) { const c = cuenta(m.cuenta_id), g = gcat(m.gasto_cat_id); if (![m.detalle, g && g.nombre, c && c.nombre, m.creado_por, m.monto].join(' ').toLowerCase().includes(f.q.toLowerCase())) return false; }
      return true;
    }).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || b.id - a.id);
    const filtrando = f.cuenta || selCats.length || f.tipo || f.desde || f.hasta || f.q;
    const egF = suma(lista, 'egreso'), inF = suma(lista, 'ingreso');
    let filas = '', mesAct = null;
    lista.forEach(m => {
      const ym = mesDe(m.fecha);
      if (ym !== mesAct) {
        mesAct = ym;
        const lm = lista.filter(x => mesDe(x.fecha) === ym);
        const im = suma(lm, 'ingreso'), em = suma(lm, 'egreso');
        filas += `<tr class="tot"><td colspan="4">${esc(nombreMes(ym))}</td><td class="n pos">${im ? $c(im) : ''}</td><td class="n neg">${em ? $c(em) : ''}</td><td colspan="2"></td></tr>`;
      }
      const c = cuenta(m.cuenta_id), g = gcat(m.gasto_cat_id);
      const st = m.anulado ? ' style="opacity:.5;text-decoration:line-through"' : '';
      filas += `<tr${m.anulado ? ` title="Anulado por ${esc(m.anulado_por || '—')}: ${esc(m.motivo_anulacion || '')}"` : ''}>
        <td style="white-space:nowrap"${st}>${fD(m.fecha)}</td>
        <td><b${st}>${esc(g ? g.nombre : '—')}</b>${m.anulado ? ` <span class="c2-b re">anulado</span><div class="c2-f" style="font-size:var(--c2-fs-xs)">Motivo: ${esc(m.motivo_anulacion || '—')}</div>` : ''}</td>
        <td${st}>${esc(m.detalle || '')}</td>
        <td${st}>${esc(c ? c.nombre : '—')}</td>
        <td class="n pos"${st}>${m.tipo === 'ingreso' ? $c(num(m.monto)) : ''}</td>
        <td class="n neg"${st}>${m.tipo === 'egreso' ? $c(num(m.monto)) : ''}</td>
        <td style="font-size:var(--c2-fs-sm);color:var(--muted)">${esc(m.creado_por || '—')}</td>
        <td style="white-space:nowrap;text-align:right">${w && !m.anulado ? `<button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" onclick="C2.abrirGasto(${m.id})">Editar</button> <button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm);color:var(--c2-neg);border-color:var(--c2-neg-line)" onclick="C2.abrirAnular('${m.id}')">Anular</button>` : ''}</td>
      </tr>`;
    });
    // totales por categoría (con los filtros)
    const porCat = {};
    lista.filter(m => !m.anulado).forEach(m => { const o = porCat[m.gasto_cat_id] = porCat[m.gasto_cat_id] || { id: m.gasto_cat_id, e: 0, i: 0, c: 0 }; o[m.tipo === 'ingreso' ? 'i' : 'e'] += num(m.monto) || 0; o.c++; });
    const cats = Object.values(porCat).sort((a, b) => (a.i - a.e) - (b.i - b.e));   // v3.9.79: neto con signo (más negativo primero)
    const sel = (k2, v, t) => `<option value="${v}"${String(f[k2]) === String(v) ? ' selected' : ''}>${t}</option>`;
    return `
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        <div class="c2-kpi"><div class="l">Egresos · ${esc(nombreMes(mesHoy))}</div><div class="v neg">${$c(suma(delMes(mesHoy), 'egreso'))}</div></div>
        <div class="c2-kpi"><div class="l">Ingresos · ${esc(nombreMes(mesHoy))}</div><div class="v pos">${$c(suma(delMes(mesHoy), 'ingreso'))}</div></div>
        <div class="c2-kpi"><div class="l">Egresos · ${esc(nombreMes(mesAnt))}</div><div class="v">${$c(suma(delMes(mesAnt), 'egreso'))}</div></div>
        <div class="c2-kpi"><div class="l">${filtrando ? 'Neto filtrado' : 'Neto desde el arranque'}</div><div class="v ${inF - egF < 0 ? 'neg' : 'pos'}">${$c(inF - egF)}</div></div>
      </div>
      ${w ? `<div style="margin:0 0 14px"><button class="c2-btn pri" onclick="C2.abrirGasto()">➕ Nuevo gasto</button></div>` : ''}
      ${cats.length ? `<div class="c2-sub" style="margin:0 0 6px">Por categoría · ${filtrando ? 'con los filtros aplicados' : 'todos los gastos'} · tocá para sumarla o sacarla del filtro</div>
      <div class="c2-ctas">${cats.map(o => `<div class="c2-cta${selCats.includes(String(o.id)) ? ' on' : ''}" onclick="C2.gastToggleCat('${o.id}')"><div class="l">${esc((gcat(o.id) || {}).nombre || '—')} <span class="c2-f" style="font-size:var(--c2-fs-xs)">×${o.c}</span></div><div class="v" style="font-size:var(--c2-fs-xl)"><span class="${o.i - o.e < 0 ? 'neg' : 'pos'}">${o.i - o.e > 0 ? '+' : ''}${$c(o.i - o.e)}</span></div>${o.e && o.i ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">egresos ${$c(o.e)} · ingresos ${$c(o.i)}</div>` : ''}</div>`).join('')}
        <div class="c2-cta" style="border-color:var(--c2-acc);cursor:default"><div class="l">Total por categoría</div><div class="v" style="font-size:var(--c2-fs-xl)"><span class="${inF - egF < 0 ? 'neg' : 'pos'}">${inF - egF > 0 ? '+' : ''}${$c(inF - egF)}</span></div></div></div>` : ''}
      <div class="c2-card">
          <div class="c2-fil" style="margin-top:0">
            <div id="c2-gcat-wrap" style="position:relative;display:inline-block">
              <button type="button" class="c2-btn" onclick="C2.gastCatPop(event)" style="min-width:190px;text-align:left${selCats.length ? ';border-color:var(--c2-info);color:var(--c2-info);font-weight:700' : ''}">${!selCats.length ? 'Todas las categorías' : selCats.length === 1 ? esc((gcat(selCats[0]) || {}).nombre || '1 categoría') : selCats.length + ' categorías'} ▾</button>
              <div id="c2-gcat-pop" style="${C2._gcatPop ? '' : 'display:none;'}position:absolute;z-index:60;top:calc(100% + 4px);left:0;background:#fff;border:1.5px solid var(--line);border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.15);padding:8px;min-width:250px;max-height:360px;overflow:auto">
                <div style="display:flex;gap:6px;justify-content:space-between;padding:2px 4px 8px;border-bottom:1px solid var(--line);margin-bottom:4px">
                  <button type="button" class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" onclick="event.stopPropagation();C2.gastCatsTodas(true)">Tildar todas</button>
                  <button type="button" class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" onclick="event.stopPropagation();C2.gastCatsTodas(false)">Ninguna (= todas)</button>
                </div>
                ${k.gcat.map(g => `<label style="display:flex;gap:8px;align-items:center;padding:5px 6px;border-radius:6px;cursor:pointer;font-size:var(--c2-fs)${g.activo ? '' : ';color:var(--muted)'}" onmouseenter="this.style.background='#f5f9ff'" onmouseleave="this.style.background=''"><input type="checkbox"${selCats.includes(String(g.id)) ? ' checked' : ''} onchange="C2.gastToggleCat('${g.id}',true)"> ${esc(g.nombre)}${g.activo ? '' : ' <span style="font-size:var(--c2-fs-xs)">(inactiva)</span>'}</label>`).join('')}
              </div>
            </div>
            <select onchange="C2.gastFiltrar('tipo',this.value)">${sel('tipo', '', 'Ingresos y egresos')}${sel('tipo', 'egreso', 'Solo egresos')}${sel('tipo', 'ingreso', 'Solo ingresos')}</select>
            <select onchange="C2.gastFiltrar('cuenta',this.value)"><option value="">Todas las cuentas</option>${k.cuentas.map(c => sel('cuenta', c.id, esc(c.nombre))).join('')}</select>
            <span class="c2-kick">desde</span><input type="date" value="${f.desde}" onchange="C2.gastFiltrar('desde',this.value)">
            <span class="c2-kick">hasta</span><input type="date" value="${f.hasta}" onchange="C2.gastFiltrar('hasta',this.value)">
            <input id="c2-gq" placeholder="🔍 Detalle, categoría, monto…" value="${esc(f.q)}" oninput="C2.gastF.q=this.value;clearTimeout(C2._t);C2._t=setTimeout(()=>{C2.render();const i=document.getElementById('c2-gq');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)" style="min-width:180px">
            <label class="c2-kick" style="display:flex;gap:5px;align-items:center"><input type="checkbox"${f.anulados ? ' checked' : ''} onchange="C2.gastFiltrar('anulados',this.checked)"> ver anulados</label>
            <button class="c2-btn" onclick="C2.gastF={desde:'',hasta:'',cuenta:'',cat:[],tipo:'',q:'',anulados:false};C2._gcatPop=false;C2.render()">✕ Limpiar</button>
          </div>
          <div class="c2-sub" style="margin-bottom:8px">${lista.length} movimiento${lista.length !== 1 ? 's' : ''} · Ingresos <b class="pos">${$c(inF)}</b> · Egresos <b class="neg">${$c(egF)}</b></div>
          <div style="overflow-x:auto">
          ${lista.length ? `<table class="c2-t" style="min-width:760px"><thead><tr><th>Fecha</th><th>Categoría</th><th>Detalle</th><th>Cuenta</th><th class="n">Ingreso</th><th class="n">Egreso</th><th>Cargó</th><th></th></tr></thead><tbody>${filas}</tbody></table>`
          : `<div class="c2-empty">${todos.length ? 'No hay gastos con estos filtros.' : 'Todavía no hay gastos cargados.' + (w ? '<br><br><button class="c2-btn pri" onclick="C2.abrirGasto()">➕ Cargar el primero</button>' : '')}</div>`}
          </div>
        </div>`;
  }

  // ══════════════════════════════════════════════════════════════
  // ETAPA 4 — TRÁMITES (v3.9.62)
  // Plata de los trámites de Córdoba: movimientos de c2_movimientos con cba_tramite_id (se cargan en Córdoba).
  // Acá solo se consulta: por trámite, ingresos − egresos = resultado; EF entregado sin ingresar a caja.
  // ══════════════════════════════════════════════════════════════
  const cbaT = id => C2.caja.cba.tram.find(t => String(t.id) === String(id));
  const cbaC = id => C2.caja.cba.con.find(c => String(c.id) === String(id));
  // v3.9.135: en Contabilidad solo cuentan los trámites con ingreso a oficina desde la fecha de Configuración (si hay)
  const cbaEnContab = t => !!t && (!C2.caja.cba.desde || String(t.ingreso_oficina || '').slice(0, 10) >= C2.caja.cba.desde);
  const cbaMovEn = m => cbaEnContab(cbaT(m.cba_tramite_id));
  const cbaEsEF = m => { const c = cbaC(m.cba_concepto_id); return !!c && c.tipo === 'ingreso' && c.nombre.trim().toLowerCase() === 'efectivo entregado'; };
  C2.trF = { desde: '', hasta: '', q: '', tramite: '', solo: '' };
  C2.trFiltrar = function (k, v) { C2.trF[k] = v; C2.render(); };
  // abre el trámite en la sección Córdoba
  C2.verTramite = function (id) {
    if (typeof _puedeCordoba === 'function' && !_puedeCordoba()) { toast('No tenés acceso a la sección Córdoba', 'warn'); return; }
    window._cbaAbrir = id;
    if (typeof abrirCordoba === 'function') abrirCordoba();
  };

  // ── v3.9.242: FICHA del trámite en Contabilidad (como John Deere): lo que cobra, los gastos a pagar y lo pagado ──
  const cbaLiq = id => (C2.caja.cba.liq || []).find(l => String(l.tramite_id) === String(id));
  const cbaEgr = () => C2.caja.cba.con.filter(c => c.tipo === 'egreso' && c.activo !== false);
  C2.cbaCalc = function (t) {
    const l = cbaLiq(t.id), ms = C2.caja.movs.filter(m => !m.anulado && String(m.cba_tramite_id) === String(t.id));
    const pagCon = {}; ms.filter(m => m.tipo === 'egreso').forEach(m => { pagCon[m.cba_concepto_id] = (pagCon[m.cba_concepto_id] || 0) + (num(m.monto) || 0); });
    // v3.9.243: cada gasto tiene lo que se le cobra al cliente (c) y lo que se paga (m). Sin c (fichas viejas) = m.
    const G = l ? Object.entries(l.gastos || {}).map(([cid, g]) => { const m = num(g && g.m) || 0, c = g && num(g.c) !== null && g.c !== undefined ? num(g.c) || 0 : m, pag = r2(pagCon[cid] || 0); const stock = !!(g && Array.isArray(g.fm) && g.fm.length); return { cid, con: cbaC(cid), m, c, f: (g && g.f) || '', pag, stock, fm: stock ? g.fm : null, pend: stock ? 0 : Math.max(r2(m - pag), 0) }; }).filter(g => g.m > 0 || g.c > 0) : [];
    const gTot = r2(G.reduce((a, g) => a + g.m, 0)), gCob = r2(G.reduce((a, g) => a + g.c, 0)), gPend = r2(G.reduce((a, g) => a + g.pend, 0));
    const hon = l ? num(l.honorario) || 0 : 0, total = l ? (num(l.cobrar) !== null ? num(l.cobrar) : r2(hon + gCob)) : 0;
    const cobrado = r2(ms.filter(m => m.tipo === 'ingreso').reduce((a, m) => a + (num(m.monto) || 0), 0));
    const efSin = !t.ef_no && !t.ef_cerrado && (num(t.ef_monto) || 0) > 0 && !ms.some(cbaEsEF) ? num(t.ef_monto) : 0;   // EF entregado que todavía no entró a Caja (ya figura aparte)
    const falta = l && !t.cancelado ? Math.max(r2(total - cobrado - efSin), 0) : 0;
    return { t, liq: l, ms, G, gTot, gCob, gPend, hon, total, cobrado, efSin, falta, ganancia: r2(total - gTot), egresos: r2(ms.filter(m => m.tipo === 'egreso').reduce((a, m) => a + (num(m.monto) || 0), 0)) };
  };
  // gastos del presupuesto vinculado → conceptos de Córdoba (por nombre). v3.9.251: todos los renglones del presupuesto (los que no tienen concepto se crean al guardar)
  const CBA_PRESUP = [['certificacion', /escriban|certific/, 'Escribanía / certificación de firmas'], ['formularios', /formulario/, 'Formularios'], ['arancel_registro', /arancel/, 'Aranceles del registro'],
    ['sellado_base', /base imponible/, 'Sellado de base imponible'], ['sellado_prenda', /sellado de prenda/, 'Sellado de prenda'], ['movilidad', /movilidad/, 'Movilidad'], ['altas_bajas', /alta y baja/, 'Alta y Baja'],
    ['legalizaciones', /legaliz/, 'Legalizaciones'], ['anotaciones_personales', /anotaci/, 'Anotaciones personales'], ['informe_dominio', /informe de dominio/, 'Informe de dominio'],
    ['renta_municipalidad_valor', /^renta municipalidad$/, 'Renta municipalidad'], ['renta_municipalidad2_valor', /^renta municipalidad 2$/, 'Renta municipalidad 2'],
    ['multas_caminera_valor', /multas? caminera/, 'Multas caminera'], ['municipalidad_juicios_valor', /juicios? municipalidad/, 'Juicios municipalidad'], ['rentas_juicios_valor', /juicios? rentas/, 'Juicios rentas'],
    ['gastos_varios', /gastos varios/, 'Gastos varios']];
  const cbaNomN = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim();
  const cbaEsForm = c => !!c && /formulario/.test(cbaNomN(c.nombre));
  // v3.9.251: formularios del presupuesto ("Formulario 02") → producto del stock más parecido ("02 Auto")
  const cbaFmAdivinar = (nombre, auto) => {
    const prods = (C2.fe.prods || []).filter(p => p.activo !== false), n = (String(nombre || '').match(/\d+[A-Za-z]?/) || [''])[0].toUpperCase(); if (!n) return null;
    const tok = p => String(p.codigo).toUpperCase().split(/\s+/);
    const xs = prods.filter(p => tok(p).includes(n)).concat(prods.filter(p => tok(p).some(w => w.startsWith(n)) && !tok(p).includes(n)));
    const pref = xs.find(p => (auto ? /auto/i : /moto/i).test(p.codigo)) || xs[0];
    return pref ? pref.codigo : null;
  };
  C2.cbaFicha = async function (id) {
    const t = cbaT(id); if (!t) return;
    if (!C2.caja.cba.liqOk) { toast('Falta correr sql/cba_ficha_gastos.sql en Supabase', 'warn'); return; }
    if (!C2.fe.ok && !C2.fe.cargando) { try { await cargarFE(); } catch (e) { } }
    const w = C2.puedeEscribir() && C2.puedeSeccion('tramites'), y = C2.cbaCalc(t), l = y.liq, con = cbaEgr();
    let pre = null;
    if (t.presupuesto_id) { try { const r = await SB.from('presupuestos').select('*').eq('id', t.presupuesto_id).single(); pre = r.data || null; } catch (e) { } }
    // v3.9.250: lo cobrado al cliente (honorarios y "Le cobro") queda fijo una vez cargado o si viene del presupuesto: es la plata que te dieron. Solo admin lo corrige.
    const adm = !!ME && (ME.usr === 'admin' || ME.rol === 'admin'), corr = adm && String(C2._cbaCorr) === String(t.id), lock = (!!l || !!pre) && !corr;
    C2._cbaLock = lock;
    const roSt = 'background:#f1f5f9;color:#334155;cursor:not-allowed';
    const preM = c => { if (c.pv !== undefined) return c.pv; if (!pre) return null; const n = cbaNomN(c.nombre); const x = CBA_PRESUP.find(([k, re]) => re.test(n)); return x ? num(pre[x[0]]) : null; };
    const gDe = c => (l && l.gastos && l.gastos[c.id]) || null;
    C2._cbaNew = {}; C2._cbaPreC = {}; C2._cbaFecha = t.ingreso_oficina || hoy(); C2._cbaPre = pre;
    // renglones del presupuesto que no tienen concepto todavía (se crean al guardar)
    const virt = pre ? CBA_PRESUP.map(([k, re, n], i) => ({ k, re, n, i })).filter(z => num(pre[z.k]) > 0 && !C2.caja.cba.con.some(c => c.tipo === 'egreso' && c.activo !== false && z.re.test(cbaNomN(c.nombre))))
      .map(z => { const vid = 'n' + z.i; C2._cbaNew[vid] = { nombre: z.n }; return { id: vid, nombre: z.n, pv: num(pre[z.k]) }; }) : [];
    const conLista = con.concat(l ? Object.keys(l.gastos || {}).map(cbaC).filter(c => c && !con.includes(c)) : []).concat(virt);
    const linkOk = typeof _puedeCordoba !== 'function' || _puedeCordoba();
    const progF = x => { const pr = progDe('cba|' + t.id + '|' + x.cid); return pr ? String(pr.fecha).slice(0, 10) : x.f; };
    C2._cbaEst = {};
    const filaG = (c, ver) => { const g = gDe(c), x = y.G.find(z => String(z.cid) === String(c.id)), pm = preM(c);
      const m = g ? num(g.m) : pm, cb = g ? (g.c !== undefined && g.c !== null ? num(g.c) : num(g.m)) : pm;
      if (!g && num(pm) > 0) C2._cbaPreC[c.id] = num(pm);
      const vacio = !ver && !(num(m) > 0) && !(num(cb) > 0), pagado = x && x.m > 0 && x.pend < 0.5 && !x.stock, stock = !!(x && x.stock);
      let est = '';
      if (stock) est = '<span class="c2-b gy" title="Formularios del stock: no se pagan en Caja">🗂️ del stock</span>';
      else if (pagado) est = '<span class="c2-b gr">✅ pagado</span>';
      else if (x && x.pend >= 0.5) { const fp = progF(x), a = apEstado('pp|cba|' + t.id + '|' + x.cid, fp, x.pend);
        est = (fp ? `<span class="c2-b ${fp < hoy() ? 're' : 'bl'}" title="Aparece en Pagos del día de ese día">📅 ${fD(fp)}</span> ${a.ok && !a.sinSQL ? '<span class="c2-b gr">✅ aprobado</span>' : a.sinSQL ? '' : '<span class="c2-b am">⏳ aprobar</span>'}` : '<span class="c2-b gy">sin programar</span>')
          + (x.pag > 0 ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">pagado ${$c(x.pag)} · falta ${$c(x.pend)}</div>` : ''); }
      else if (num(m) > 0) est = '<span class="c2-b gy">sin programar</span>';
      C2._cbaEst[c.id] = num(m) > 0 ? est : '';
      if (!est && num(cb) > 0) est = '<span class="c2-b gy">no se paga</span>';
      const gan = (num(cb) || 0) - (num(m) || 0);
      const inp = (iid, v, ph, ro) => `<input type="text" inputmode="decimal" id="${iid}" value="${v || v === 0 && !vacio ? fmtIn(v) : ''}" placeholder="${ro ? '—' : ph}" style="width:120px;text-align:right${ro ? ';' + roSt : ''}"${ro ? ' readonly tabindex="-1" title="' + (iid.indexOf('c2cb-m-') === 0 ? 'Sale del costo de los formularios del stock' : 'Lo cobrado al cliente no se modifica') + '"' : ' oninput="C2.cbaTot()"'}>`;
      const sid = /^\d+$/.test(String(c.id)) ? c.id : `'${c.id}'`;
      return `<tr id="c2cb-row-${c.id}" data-cid="${c.id}"${vacio ? ' style="display:none"' : ''}>
        <td>${w && !pagado && !stock ? `<input type="checkbox" id="c2cb-sel-${c.id}" style="width:17px;height:17px" title="Tildar para mandar a Pagos del día">` : ''}</td>
        <td><b>${esc(c.nombre)}</b>${c.pv !== undefined || C2._cbaNew[c.id] ? ' <span class="c2-f" style="font-size:var(--c2-fs-xs)">(nuevo)</span>' : ''}</td>
        <td class="n">${w ? inp('c2cb-c-' + c.id, cb, '$ 0', lock) : (cb ? $c(cb) : '—')}</td>
        <td class="n">${w ? inp('c2cb-m-' + c.id, m, '$ 0', stock) : (m ? $c(m) : '—')}</td>
        <td class="n ${gan < 0 ? 'neg' : gan > 0 ? 'pos' : ''}" id="c2cb-g-${c.id}" style="font-weight:800">${vacio ? '' : $c(gan)}</td>
        <td id="c2cb-e-${c.id}" style="white-space:nowrap">${est}</td>
        <td class="n">${w && x && x.pend >= 0.5 && C2.caja.ok ? `<button class="c2-btn pri" style="padding:3px 9px;white-space:nowrap" onclick="C2.cbaPagar(${t.id},${sid})">💸 Pagar</button>` : ''}</td></tr>`; };
    C2._cbaFilaG = filaG;
    const vacios = conLista.filter(c => { const g = gDe(c), pm = preM(c); const m = g ? num(g.m) : pm, cb = g ? (g.c !== undefined && g.c !== null ? num(g.c) : num(g.m)) : pm; return !(num(m) > 0) && !(num(cb) > 0); });
    // v3.9.251: formularios del stock (como John Deere): producto × cantidad × costo del último pedido. No se pagan en Caja.
    const fCon = conLista.find(cbaEsForm), fG = fCon ? gDe(fCon) : null;
    let fmIni = fG && Array.isArray(fG.fm) ? fG.fm : null;
    if (!fmIni && pre && C2.fe.ok) { let it = []; try { it = typeof pre.formularios_items === 'string' ? JSON.parse(pre.formularios_items) : pre.formularios_items || []; } catch (e) { it = []; }
      const auto = !/moto/i.test([t.vehiculo, pre.marca].join(' ')); fmIni = (it || []).map(z => ({ p: cbaFmAdivinar(z.nombre, auto), n: Math.max(Math.round(num(z.cant) || 1), 1), de: z.nombre })).filter(z => z.p); if (!fmIni.length) fmIni = null; }
    C2._cbaFmCid = fCon ? fCon.id : null;
    const fmBox = w && fCon && C2.fe.ok ? `<div id="c2cb-fm" style="margin-top:10px;padding:10px;border:1px dashed var(--line);border-radius:10px">
        <div style="font-weight:800">🗂️ Formularios usados (del stock)</div>
        <div class="c2-f" style="font-size:var(--c2-fs-xs);margin:2px 0 6px">El costo sale del último pedido recibido de cada formulario y pasa a <b>Pago yo</b> de Formularios. No se pagan en Caja (ya estaban comprados).${pre && !(fG && fG.fm) && fmIni ? ' Arranca con los del presupuesto: revisalos.' : ''}</div>
        <div id="c2cb-fm-l" style="display:flex;flex-direction:column;gap:6px">${(fmIni || []).map(z => C2._cbaFmFila(z.p, z.n, z.de)).join('')}</div>
        <button class="c2-btn" type="button" style="margin-top:6px;padding:4px 11px;font-size:var(--c2-fs-sm)" onclick="C2.cbaFmAgregar()">＋ Formulario</button></div>` : '';
    C2._cbaK = { cobrado: y.cobrado, efSin: y.efSin, cancel: !!t.cancelado };
    const kpi = (lbl, vid, v, sid, sub, color) => `<div style="background:#fff;border:1px solid var(--line);border-radius:12px;padding:10px 14px${color ? ';border-left:4px solid ' + color : ''}"><div style="font-size:var(--c2-fs-xs);color:var(--muted);font-weight:700;text-transform:uppercase;letter-spacing:.04em">${lbl}</div><div id="${vid}" style="font-size:1.35em;font-weight:900;font-variant-numeric:tabular-nums;margin-top:2px">${v}</div><div id="${sid}" class="c2-f" style="font-size:var(--c2-fs-xs)">${sub}</div></div>`;
    const movs = y.ms.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))).map(m => `<tr><td>${fD(m.fecha)}</td><td>${esc((cbaC(m.cba_concepto_id) || {}).nombre || '—')}</td><td class="n ${m.tipo === 'ingreso' ? 'pos' : 'neg'}">${m.tipo === 'ingreso' ? '+' : '−'}${$c(num(m.monto))}</td><td class="c2-f" style="font-size:var(--c2-fs-xs)">${esc((cuenta(m.cuenta_id) || {}).nombre || '')}</td></tr>`).join('');
    C2._cbaId = t.id;
    C2.modal(`🧾 ${esc(t.dominio || '—')} · ${esc(t.tramite || 'Trámite Córdoba')}`, `
      <div class="c2-cbaficha" style="font-size:var(--c2-fs-sm);margin-bottom:10px">${esc(t.comprador || '—')}${t.agencia ? ' · ' + esc(t.agencia) : ''}${t.nro_tramite ? ' · ' + esc(t.nro_tramite) : ''} · ingresó ${fD(t.ingreso_oficina)}${t.cancelado ? ' · <span class="c2-b re">🚫 cancelado</span>' : ''}${pre ? `<br>📄 Presupuesto ${esc(pre.numero || '')} por ${$c(num(pre.total))}: ${l ? 'los renglones que faltaban se agregaron con sus montos' : 'los montos vienen de ahí'}; revisá <b>Pago yo</b> y guardá.` : ''}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;margin:0 0 12px">
        ${kpi('Cobra al cliente', 'c2cb-k-tot', $c(y.total), 'c2cb-k-totsub', '')}
        ${kpi('Pago en gastos', 'c2cb-k-pag', $c(y.gTot), 'c2cb-k-pagsub', `pagado ${$c(y.egresos)} · falta ${$c(y.gPend)}`)}
        ${kpi('🟢 Ganancia del trámite', 'c2cb-gan', $c(y.ganancia), 'c2cb-k-pct', '', 'var(--c2-pos, #16a34a)')}
        ${kpi('Cobrado (en Caja)', 'c2cb-k-cob', $c(y.cobrado), 'c2cb-falta', '')}
      </div>
      <div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-start;margin:0 0 12px">
        <label class="c2m-l" style="flex:0 1 200px">Honorarios${w ? `<input type="text" inputmode="decimal" id="c2cb-hon" value="${l && num(l.honorario) ? fmtIn(num(l.honorario)) : pre && num(pre.honorarios) ? fmtIn(num(pre.honorarios)) : ''}" placeholder="$ 0"${lock ? ` readonly tabindex="-1" style="${roSt}"` : ' oninput="C2.cbaTot()"'}>` : `<b>${$c(y.hon)}</b>`}</label>
        ${w ? `<label class="c2m-l" style="flex:0 1 240px">Total a cobrar al cliente <span class="c2-f" style="font-weight:400">(solo si es distinto)</span><input type="text" inputmode="decimal" id="c2cb-cob" value="${l && num(l.cobrar) !== null ? fmtIn(num(l.cobrar)) : ''}" placeholder="honorarios + le cobro"${lock ? ` readonly tabindex="-1" style="${roSt}"` : ' oninput="C2.cbaTot()"'}><span class="c2-f" id="c2cb-auto" style="font-size:var(--c2-fs-xs);font-weight:400"></span></label>` : ''}
      </div>
      ${w && lock ? `<div style="margin:-4px 0 12px;padding:8px 12px;border-radius:10px;background:#f1f5f9;font-size:var(--c2-fs-sm)">🔒 <b>Lo cobrado al cliente</b> (honorarios y "Le cobro") no se modifica: es la plata que te dieron. Acá cargás solo <b>Pago yo</b>.${adm ? ` <a href="#" onclick="C2._cbaCorr=${t.id};C2.cerrarModal();C2.cbaFicha(${t.id});return false">✏️ Corregir lo cobrado (admin)</a>` : ''}</div>` : ''}
      ${w && corr ? `<div style="margin:-4px 0 12px;padding:8px 12px;border-radius:10px;background:#fef3c7;font-size:var(--c2-fs-sm)">✏️ <b>Corrigiendo lo cobrado</b> (solo admin). Al guardar vuelve a quedar fijo. <a href="#" onclick="C2._cbaCorr=null;C2.cerrarModal();C2.cbaFicha(${t.id});return false">cancelar</a></div>` : ''}
      <div class="c2-card" style="margin:0 0 10px;padding:12px"><h3 style="margin:0 0 4px">📤 Gastos del trámite</h3>
        <div class="c2-sub" style="margin:0 0 6px"><b>Le cobro</b>: lo que le pasás al cliente. <b>Pago yo</b>: lo que pagás vos (vacío o 0 si no pagás nada). <b>Ganancia</b> = le cobro − pago yo.</div>
        <div style="overflow-x:auto"><table class="c2-t"><thead><tr><th></th><th>Gasto</th><th class="n">Le cobro</th><th class="n">Pago yo</th><th class="n">Ganancia</th><th>Pago</th><th></th></tr></thead><tbody>
          ${conLista.map(c => filaG(c)).join('')}
          <tr class="tot"><td></td><td>Total gastos</td><td class="n" id="c2cb-ctot">${$c(y.gCob)}</td><td class="n" id="c2cb-gtot">${$c(y.gTot)}</td><td class="n" id="c2cb-gg">${$c(r2(y.gCob - y.gTot))}</td><td></td><td></td></tr></tbody></table></div>
        ${w ? `<div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap"><select id="c2cb-add" onchange="C2.cbaAgregar(this)" style="border:1.5px solid var(--line);border-radius:8px;padding:5px 8px"><option value="">＋ Agregar gasto…</option>${vacios.map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('')}<option value="__nuevo">➕ Otro gasto (nuevo)…</option></select>
          <span id="c2cb-nw" style="display:none;gap:6px;align-items:center"><input type="text" id="c2cb-nv" placeholder="Nombre del gasto" style="border:1.5px solid var(--line);border-radius:8px;padding:5px 8px" onkeydown="if(event.key==='Enter')C2.cbaNuevo()"><button class="c2-btn" type="button" onclick="C2.cbaNuevo()">Agregar</button></span></div>` : ''}
        ${fmBox}
        ${w ? `<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:10px;padding:10px;background:var(--c2-pend-bg, #fef9c3);border-radius:10px"><b>📅 Mandar los tildados a Pagos del día del</b><input type="date" id="c2cb-pf" value="" style="border:1.5px solid var(--line);border-radius:8px;padding:5px 8px"><button class="c2-btn pri" onclick="C2.cbaProgramar(${t.id})">Mandar</button><button class="c2-btn" onclick="C2.cbaProgramar(${t.id},true)">Sacar de Pagos del día</button><button class="c2-btn" onclick="document.querySelectorAll('[id^=c2cb-sel-]').forEach(x=>{const m=document.getElementById('c2cb-m-'+x.id.slice(9));x.checked=!!(m&&C2._numIn(m.value)>0)})">Tildar los que pago</button><span class="c2-f" style="font-size:var(--c2-fs-xs)">Al tocar Mandar también se guarda la ficha.</span></div>` : ''}</div>
      ${movs ? `<details style="margin-bottom:6px"><summary style="cursor:pointer;font-size:var(--c2-fs-sm)">Movimientos de Caja del trámite (${y.ms.length})</summary><table class="c2-t" style="margin-top:6px"><tbody>${movs}</tbody></table></details>` : ''}
      ${w ? `<label class="c2m-l">Observaciones<input type="text" id="c2cb-obs" value="${esc(l ? l.obs || '' : '')}"></label>` : (l && l.obs ? `<div class="c2-f">${esc(l.obs)}</div>` : '')}`,
      `${linkOk ? `<button class="c2-btn" onclick="C2.cerrarModal();C2.verTramite(${t.id})">Abrir en Córdoba ›</button>` : ''}${w ? `<button class="c2-btn pri" onclick="C2.cbaGuardar(${t.id})">Guardar</button>` : ''}`);
    C2.cbaTot();
  };
  C2._numIn = s => numIn(s);
  C2._cbaFmFila = (p, n, de) => { const prods = (C2.fe.prods || []).filter(x => x.activo !== false || x.codigo === p);
    return `<div class="c2cb-fmr" style="display:grid;grid-template-columns:minmax(150px,1fr) 80px 130px auto;gap:8px;align-items:center"><select class="c2cb-fmp" onchange="C2.cbaTot()" style="border:1.5px solid var(--line);border-radius:8px;padding:5px 8px"><option value="">— elegí —</option>${prods.map(x => `<option value="${esc(x.codigo)}"${x.codigo === p ? ' selected' : ''}>${esc(x.codigo)}</option>`).join('')}</select><input type="number" min="1" step="1" class="c2cb-fmn" value="${n || 1}" oninput="C2.cbaTot()" style="text-align:right"><span class="c2cb-fmc c2-f" style="text-align:right">${de ? 'presupuesto: ' + esc(de) : ''}</span><button class="c2-ed" type="button" title="Quitar" onclick="this.parentNode.remove();C2.cbaTot()">✕</button></div>`; };
  C2.cbaFmAgregar = function () { const b = document.getElementById('c2cb-fm-l'); if (!b) return; b.insertAdjacentHTML('beforeend', C2._cbaFmFila('', 1)); C2.cbaTot(); };
  // lee los formularios cargados: [{ p, n }] y el costo total (null = no hay lista)
  const cbaFmLeer = () => {
    const rows = [...document.querySelectorAll('#c2cb-fm-l .c2cb-fmr')]; if (!document.getElementById('c2cb-fm-l')) return null;
    let costo = 0, sinCosto = [];
    const fm = rows.map(r => { const p = r.querySelector('.c2cb-fmp').value, n = Math.max(Math.round(Number(r.querySelector('.c2cb-fmn').value) || 0), 0), u = p ? feCostoProd(p, C2._cbaFecha || hoy()) : null;
      const sp = r.querySelector('.c2cb-fmc'); if (sp && p) sp.textContent = u === null ? 'sin costo cargado' : n + ' × ' + $c(u) + ' = ' + $c(r2(u * n));
      if (p && n && u === null) sinCosto.push(p); if (p && n && u !== null) costo += u * n; return { p, n }; }).filter(z => z.p && z.n);
    return { fm, costo: r2(costo), sinCosto };
  };
  C2.cbaAgregar = function (sel) {
    const id = sel.value; if (!id) return;
    if (id === '__nuevo') { sel.value = ''; const w = document.getElementById('c2cb-nw'); if (w) { w.style.display = 'inline-flex'; const i = document.getElementById('c2cb-nv'); if (i) i.focus(); } return; }
    const r = document.getElementById('c2cb-row-' + id); if (r) r.style.display = '';
    const o = sel.querySelector('option[value="' + id + '"]'); if (o) o.remove(); sel.value = '';
    const i = document.getElementById('c2cb-' + (C2._cbaLock ? 'm-' : 'c-') + id); if (i) i.focus();
  };
  // v3.9.251: un gasto que no está en la lista (se crea el concepto al guardar)
  C2.cbaNuevo = function () {
    const n = String(val('c2cb-nv') || '').trim().replace(/\s+/g, ' '); if (n.length < 2) return mErr('Escribí el nombre del gasto');
    const ya = [...document.querySelectorAll('#c2-modal tr[data-cid]')].find(r => cbaNomN((r.querySelector('b') || {}).textContent) === cbaNomN(n));
    if (ya) { ya.style.display = ''; mErr(''); const i = document.getElementById('c2cb-m-' + ya.getAttribute('data-cid')); if (i) i.focus(); return; }
    const vid = 'n' + Date.now().toString(36); C2._cbaNew[vid] = { nombre: n };
    const tot = document.querySelector('#c2-modal tr.tot'); if (!tot || !C2._cbaFilaG) return;
    tot.insertAdjacentHTML('beforebegin', C2._cbaFilaG({ id: vid, nombre: n }, true));
    const nv = document.getElementById('c2cb-nv'); if (nv) nv.value = ''; const w = document.getElementById('c2cb-nw'); if (w) w.style.display = 'none';
    mErr(''); const i = document.getElementById('c2cb-' + (C2._cbaLock ? 'm-' : 'c-') + vid); if (i) i.focus(); C2.cbaTot();
  };
  C2.cbaTot = function () {
    const cs = [...document.querySelectorAll('#c2-modal tr[data-cid]')].map(r => r.getAttribute('data-cid'));
    const FMx = cbaFmLeer(), fcid = C2._cbaFmCid;
    if (fcid !== null && fcid !== undefined && FMx) { const mi = document.getElementById('c2cb-m-' + fcid);
      if (mi) { if (FMx.fm.length) { mi.value = fmtIn(FMx.costo); mi.readOnly = true; mi.style.background = '#f1f5f9'; } else if (mi.readOnly && !mi.dataset.lockC) { mi.readOnly = false; mi.style.background = ''; } }
      if (FMx.fm.length) { const r = document.getElementById('c2cb-row-' + fcid); if (r) r.style.display = ''; } }
    let gt = 0, ct = 0;
    cs.forEach(cid => { const m = numIn(val('c2cb-m-' + cid)) || 0, cb = numIn(val('c2cb-c-' + cid)) || 0; gt += m; ct += cb;
      const g = document.getElementById('c2cb-g-' + cid); if (g) { const d = r2(cb - m); g.textContent = m || cb ? $c(d) : ''; g.className = 'n ' + (d < 0 ? 'neg' : d > 0 ? 'pos' : ''); }
      const e = document.getElementById('c2cb-e-' + cid); if (e && C2._cbaEst) { const stock = String(cid) === String(fcid) && FMx && FMx.fm.length; const o = C2._cbaEst[cid] || ''; const h = stock ? '<span class="c2-b gy" title="Formularios del stock: no se pagan en Caja">🗂️ del stock</span>' : m > 0 ? (o && !/del stock/.test(o) ? o : '<span class="c2-b gy">sin programar</span>') : cb > 0 ? '<span class="c2-b gy">no se paga</span>' : ''; if (e.innerHTML !== h) e.innerHTML = h; } });
    gt = r2(gt); ct = r2(ct);
    const hon = numIn(val('c2cb-hon')) || 0, auto = r2(hon + ct), cobS = val('c2cb-cob'), tot = cobS ? numIn(cobS) || 0 : auto, gan = r2(tot - gt), K = C2._cbaK || {};
    const set = (id, v, cls) => { const e = document.getElementById(id); if (e) { e.textContent = v; if (cls !== undefined) e.className = cls; } };
    set('c2cb-auto', cobS ? 'automático sería ' + montoTxt(auto) : '');
    set('c2cb-gtot', $c(gt)); set('c2cb-ctot', $c(ct)); set('c2cb-gg', $c(r2(ct - gt)), 'n ' + (ct - gt < 0 ? 'neg' : 'pos'));
    set('c2cb-k-tot', $c(tot)); set('c2cb-k-totsub', cobS ? 'monto fijo cargado' : 'honorarios ' + $c(hon) + ' + gastos ' + $c(ct));
    set('c2cb-k-pag', $c(gt));
    const ge = document.getElementById('c2cb-gan'); if (ge) { ge.textContent = $c(gan); ge.style.color = gan < 0 ? 'var(--c2-neg, #b91c1c)' : 'var(--c2-pos, #15803d)'; }
    set('c2cb-k-pct', tot > 0 ? Math.round(gan / tot * 100) + ' % de lo que cobra · honorarios ' + $c(hon) + ' + gastos ' + $c(r2(ct - gt)) : '');
    const falta = K.cancel ? 0 : Math.max(r2(tot - (K.cobrado || 0) - (K.efSin || 0)), 0);
    set('c2cb-falta', falta >= 0.5 ? 'falta cobrar ' + $c(falta) : '✓ cobrado todo', falta >= 0.5 ? 'neg' : 'pos');
  };
  // tildados → todos a Pagos del día de la fecha elegida (guarda la ficha con esa fecha y saca otras programaciones)
  C2.cbaProgramar = async function (id, sacar) {
    const sel = [...document.querySelectorAll('[id^="c2cb-sel-"]')].filter(x => x.checked).map(x => x.id.slice(9));
    if (!sel.length) return mErr(sacar ? 'Tildá los gastos que querés sacar de Pagos del día' : 'Tildá los gastos que querés mandar');
    const sinMonto = sel.filter(cid => !(numIn(val('c2cb-m-' + cid)) > 0)).map(cid => (cbaC(cid) || (C2._cbaNew || {})[cid] || {}).nombre || cid);
    if (!sacar && sinMonto.length) return mErr('Poné cuánto pagás (Pago yo) en: ' + sinMonto.join(', '));
    const f = sacar ? '' : val('c2cb-pf');
    if (!sacar && !/^\d{4}-\d{2}-\d{2}$/.test(f || '')) { const e = document.getElementById('c2cb-pf'); if (e) { e.style.borderColor = 'var(--c2-neg)'; e.focus(); } return mErr('Elegí el día de Pagos del día al que van los tildados'); }
    C2._cbaFset = {}; sel.forEach(cid => { C2._cbaFset[cid] = f; });
    const claves = sel.map(cid => 'cba|' + id + '|' + cid).filter(k => progDe(k));
    if (claves.length) { const r = await SB.from('c2_pagos_prog').delete().in('clave', claves); if (!r.error) C2.pp.items = C2.pp.items.filter(x => !claves.includes(x.clave)); }
    C2._cbaMsg = sacar ? sel.length + (sel.length !== 1 ? ' gastos quedaron' : ' gasto quedó') + ' sin programar ✓' : sel.length + (sel.length !== 1 ? ' gastos mandados' : ' gasto mandado') + ' a Pagos del día del ' + fD(f) + ' ✓';
    try { await C2.cbaGuardar(id); } finally { C2._cbaFset = null; }
  };
  C2.cbaGuardar = async function (id) {
    if (!C2.puedeEscribir()) return;
    const t = cbaT(id); if (!t) return;
    const l = cbaLiq(id), gastos = {};
    const cids = [...document.querySelectorAll('#c2-modal tr[data-cid]')].map(r => r.getAttribute('data-cid'));
    const FMx = cbaFmLeer(), fcid = C2._cbaFmCid;
    if (FMx && FMx.sinCosto.length) return mErr('Falta el costo de ' + FMx.sinCosto.join(', ') + ' (se carga en el pedido, en Formularios) o sacalo de la lista');
    const nuevos = [];
    for (const cid of cids) {
      const c = cbaC(cid) || (C2._cbaNew && C2._cbaNew[cid] ? { id: cid, nombre: C2._cbaNew[cid].nombre, nuevo: true } : null); if (!c || gastos[cid]) continue;
      const gAnt = l && l.gastos ? l.gastos[cid] : null;
      const esFm = String(cid) === String(fcid) && !!FMx && FMx.fm.length > 0;
      const preC = C2._cbaPreC && C2._cbaPreC[cid] !== undefined ? C2._cbaPreC[cid] : 0;
      const m = esFm ? FMx.costo : numIn(val('c2cb-m-' + cid)) || 0;
      const cb = C2._cbaLock ? (gAnt ? (gAnt.c !== undefined && gAnt.c !== null ? num(gAnt.c) || 0 : num(gAnt.m) || 0) : preC) : numIn(val('c2cb-c-' + cid)) || 0;   // v3.9.250/251: lo cobrado queda como estaba (o como vino del presupuesto)
      if (!m && !cb && !esFm) continue;
      if (m < 0 || cb < 0) return mErr('Los montos de ' + c.nombre + ' no pueden ser negativos');
      const pag = c.nuevo ? 0 : C2.caja.movs.filter(z => !z.anulado && z.tipo === 'egreso' && String(z.cba_tramite_id) === String(id) && String(z.cba_concepto_id) === String(cid)).reduce((a, z) => a + (num(z.monto) || 0), 0);
      if (!esFm && m < pag - 0.5) return mErr(c.nombre + ': no puede ser menor a lo ya pagado (' + $c(pag) + ')');
      const fAnt = gAnt ? gAnt.f || '' : '';
      const fp = C2._cbaFset && C2._cbaFset[cid] !== undefined ? C2._cbaFset[cid] : fAnt;   // v3.9.246: la fecha solo la ponen Mandar / Sacar
      const e = { m, c: cb, f: m && !esFm ? fp : '' }; if (esFm) e.fm = FMx.fm;   // v3.9.251: formularios del stock
      if (c.nuevo) nuevos.push({ nombre: c.nombre, e }); else gastos[cid] = e;
    }
    bloquear(true); mErr('');
    for (const z of nuevos) {   // v3.9.251: renglones del presupuesto u "Otro gasto" que no tenían concepto: se crea (o se reactiva)
      let cc = C2.caja.cba.con.find(x => x.tipo === 'egreso' && cbaNomN(x.nombre) === cbaNomN(z.nombre));
      try {
        if (cc && cc.activo === false) { const u = await SB.from('cba_conceptos').update({ activo: true }).eq('id', cc.id); if (u.error) throw u.error; cc.activo = true; }
        if (!cc) { const orden = C2.caja.cba.con.filter(x => x.tipo === 'egreso').reduce((a, x) => Math.max(a, x.orden || 0), 0) + 1;
          const r = await SB.from('cba_conceptos').insert({ tipo: 'egreso', nombre: z.nombre, orden, creado_por: quien() }).select().single(); if (r.error) throw r.error; cc = r.data; C2.caja.cba.con.push(cc); }
      } catch (er) { bloquear(false); return mErr('No se pudo crear el gasto «' + z.nombre + '»: ' + errTxt(er)); }
      gastos[cc.id] = z.e;
    }
    const cobS = String(val('c2cb-cob') || '').trim();
    const fijo = C2._cbaLock && l;
    const row = { tramite_id: Number(id), honorario: fijo ? l.honorario : C2._cbaLock && C2._cbaPre ? num(C2._cbaPre.honorarios) : numIn(val('c2cb-hon')), cobrar: fijo ? l.cobrar : cobS ? numIn(cobS) : null, gastos, obs: String(val('c2cb-obs') || '').trim() || null, actualizado_por: quien(), updated_at: new Date().toISOString() };
    const r = await SB.from('c2_cba_liq').upsert(row, { onConflict: 'tramite_id' });
    C2._cbaFset = null;
    if (r.error) { bloquear(false); return mErr(/c2_cba_liq/.test(errTxt(r.error)) ? 'Falta correr sql/cba_ficha_gastos.sql en Supabase' : 'Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('cba_tramites', id, [{ campo: 'Ficha en Contabilidad (cobro y gastos)', ant: l ? JSON.stringify({ h: l.honorario, c: l.cobrar, g: l.gastos }) : null, nuevo: JSON.stringify({ h: row.honorario, c: row.cobrar, g: row.gastos }) }]);
    const L = C2.caja.cba.liq, i = L.findIndex(x => String(x.tramite_id) === String(id)); if (i >= 0) L[i] = { ...L[i], ...row }; else L.push(row);
    C2._cbaCorr = null;
    bloquear(false); toast(C2._cbaMsg || 'Ficha guardada ✓', 'ok'); C2._cbaMsg = null; C2.cerrarModal(); C2.render(); C2.cbaFicha(id);
  };
  // pagar un gasto del trámite: sale de Caja y queda en Córdoba → Plata del trámite (mismo concepto)
  C2.cbaPagar = function (tid, cid) {
    if (!C2.puedeEscribir() || !C2.caja.ok) return;
    const t = cbaT(tid), c = cbaC(cid); if (!t || !c) return;
    const g = C2.cbaCalc(t).G.find(z => String(z.cid) === String(cid)); if (!g || g.pend < 0.5) { toast('Ese gasto ya está pagado', 'ok'); return; }
    C2.modal('💸 Pagar · ' + esc(c.nombre), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px"><b>${esc(t.dominio || '—')}</b> · ${esc(t.comprador || '')} · falta <b>${$c(g.pend)}</b></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Monto<input type="text" inputmode="decimal" id="c2cbp-m" value="${fmtIn(g.pend)}"></label>
        <label class="c2m-l">Fecha<input type="date" id="c2cbp-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Cuenta<select id="c2cbp-c">${optCuentas(C2._ultCuenta || '')}</select></label>
        <label class="c2m-l">Detalle<input type="text" id="c2cbp-d" value="${esc(c.nombre + ' · ' + (t.dominio || ''))}"></label>
      </div><div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Sale de Caja y bancos y queda en Córdoba → Plata del trámite.</div>`,
      `<button class="c2-btn" onclick="C2.cbaFicha(${tid})">‹ Volver</button><button class="c2-btn pri" onclick="C2.cbaConfirmarPago(${tid},${cid})">Registrar pago</button>`);
  };
  C2.cbaConfirmarPago = async function (tid, cid) {
    if (!C2.puedeEscribir()) return;
    const t = cbaT(tid), g = t && C2.cbaCalc(t).G.find(z => String(z.cid) === String(cid)); if (!g) return;
    const monto = numIn(val('c2cbp-m')), fecha = val('c2cbp-f'), cta = val('c2cbp-c');
    if (!monto || monto <= 0) return mErr('El monto tiene que ser mayor a cero');
    if (monto > g.pend + 0.5) return mErr('Supera lo que falta pagar (' + $c(g.pend) + '). Si cambió, corregilo en la ficha.');
    const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    bloquear(true); mErr('');
    const r = await SB.from('c2_movimientos').insert({ fecha, tipo: 'egreso', cuenta_id: Number(cta), monto, detalle: String(val('c2cbp-d') || '').trim() || null, creado_por: quien(), cba_tramite_id: Number(tid), cba_concepto_id: Number(cid) });
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    C2._ultCuenta = cta; toast('Pago registrado en Caja ✓', 'ok');
    await cargarCaja(); C2.cerrarModal(); C2.render();
  };

  function vistaTramites() {
    const k = C2.caja, x = k.cba, f = C2.trF;
    const head = `${kicker()}<div class="c2-h1">Trámites</div>
      <div class="c2-sub">Plata de los trámites de la sección Córdoba. Se carga desde Córdoba, dentro de cada trámite; acá se consulta.${x.desde ? ' Entran los trámites con ingreso a oficina desde el <b>' + fD(x.desde) + '</b> (se cambia en Configuración).' : ''}</div>`;
    if (k.err) return head + avisoCarga('Caja y bancos', k.err);
    if (!x.ok) return head + avisoSQL('la plata de los trámites', 'cba_caja.sql');
    const tabsTr = `<div class="c2-tabs">${[['tramites', '⏳ En curso'], ['abonados', '✅ Abonados'], ['config', 'Configuración']].map(([t, n]) => `<button class="${C2.trTab === t ? 'on' : ''}" onclick="C2.trTab='${t}';C2.render()">${n}</button>`).join('')}</div>`;   // v3.9.134
    if (C2.trTab === 'config') return head + tabsTr + vistaTrConfig(C2.puedeEscribir());
    const movs = k.movs.filter(m => m.cba_tramite_id && !m.anulado && cbaMovEn(m));   // v3.9.135
    const porT = {};
    movs.forEach(m => { const o = porT[m.cba_tramite_id] = porT[m.cba_tramite_id] || { i: 0, e: 0, n: 0, ef: false, ult: '' }; o[m.tipo === 'ingreso' ? 'i' : 'e'] += num(m.monto) || 0; o.n++; if (cbaEsEF(m)) o.ef = true; if (String(m.fecha) > o.ult) o.ult = String(m.fecha); });
    const efPend = t => !t.ef_no && !t.ef_cerrado && (num(t.ef_monto) || 0) > 0 && !(porT[t.id] && porT[t.id].ef);   // v3.9.132
    // KPIs del mes (por fecha del movimiento)
    const mes = hoy().slice(0, 7);
    const mm = movs.filter(m => String(m.fecha).slice(0, 7) === mes);
    const iM = mm.filter(m => m.tipo === 'ingreso').reduce((s, m) => s + (num(m.monto) || 0), 0), eM = mm.filter(m => m.tipo === 'egreso').reduce((s, m) => s + (num(m.monto) || 0), 0);
    const pend = x.tram.filter(cbaEnContab).filter(efPend), pendTot = pend.reduce((s, t) => s + (num(t.ef_monto) || 0), 0);
    const ppago = t => cbaFin(t) && !t.cancelado && !t.pagado;   // v3.9.168: terminado y sin marcar cobrado
    // v3.9.251: ✅ Abonado = ficha cargada, todo cobrado y todos los gastos pagados (como Copias / Sociedades)
    const abon = t => { const y = C2.cbaCalc(t); return !!y.liq && !t.cancelado && y.falta < 0.5 && y.gPend < 0.5; };
    const enAb = C2.trTab === 'abonados';
    let lista = x.tram.filter(cbaEnContab).filter(t => porT[t.id] || efPend(t) || ppago(t) || cbaLiq(t.id)).filter(t => enAb ? abon(t) : !abon(t)).filter(t => {
      if (f.solo === 'ef' && !efPend(t)) return false;
      if (f.solo === 'pp' && !ppago(t)) return false;
      if (f.solo === 'mov' && !porT[t.id]) return false;
      if (f.tramite && t.tramite !== f.tramite) return false;
      if (f.desde && String(t.ingreso_oficina) < f.desde) return false;
      if (f.hasta && String(t.ingreso_oficina) > f.hasta) return false;
      if (f.q && ![t.nro_tramite, t.dominio, t.comprador, t.agencia, t.tramite, t.registro].join(' ').toLowerCase().includes(f.q.toLowerCase())) return false;
      return true;
    }).sort((a, b) => String(b.ingreso_oficina).localeCompare(String(a.ingreso_oficina)) || b.id - a.id);
    const tot = lista.reduce((s, t) => { const o = porT[t.id] || { i: 0, e: 0 }; s.i += o.i; s.e += o.e; return s; }, { i: 0, e: 0 });
    // por concepto (de los trámites listados)
    const ids = new Set(lista.map(t => String(t.id)));
    const porC = {};
    movs.filter(m => ids.has(String(m.cba_tramite_id))).forEach(m => { const o = porC[m.cba_concepto_id] = porC[m.cba_concepto_id] || { id: m.cba_concepto_id, tipo: m.tipo, t: 0, c: 0 }; o.t += num(m.monto) || 0; o.c++; });
    const cs = Object.values(porC).sort((a, b) => (a.tipo === b.tipo ? b.t - a.t : a.tipo === 'ingreso' ? -1 : 1));
    const linkOk = typeof _puedeCordoba !== 'function' || _puedeCordoba();
    const YY = {}; lista.forEach(t => { YY[t.id] = C2.cbaCalc(t); });
    const totF = lista.reduce((a, t) => { const y = YY[t.id]; if (y.liq) { a.c += y.total; a.g += y.gTot; a.gan += y.ganancia; a.fc += y.falta; a.fp += y.gPend; } return a; }, { c: 0, g: 0, gan: 0, fc: 0, fp: 0 });
    const filas = lista.map(t => {
      const o = porT[t.id] || { i: 0, e: 0, n: 0 }, y = YY[t.id];
      return `<tr class="click" onclick="C2.cbaFicha(${t.id})" title="Ver la ficha: cobro y gastos">
        <td style="white-space:nowrap">${fD(t.ingreso_oficina)}</td>
        <td style="font-weight:800;letter-spacing:.03em">${esc(t.dominio || '—')}</td>
        <td>${esc(t.comprador || '—')}<div class="c2-l2">${esc(t.tramite || '')}</div></td>
        <td class="n">${y.liq ? $c(y.total) : o.i ? `<span class="c2-f">cobrado ${$c(o.i)}</span>` : '<span class="c2-f">sin ficha</span>'}</td>
        <td class="n neg">${y.liq && y.gTot ? $c(y.gTot) : ''}</td>
        <td class="n" style="font-weight:800">${y.liq ? `<span class="${y.ganancia < 0 ? 'neg' : 'pos'}">${$c(y.ganancia)}</span>` : ''}</td>
        <td class="n">${y.liq && y.falta >= 0.5 ? `<span class="neg">${$c(y.falta)}</span>` : y.liq ? '<span class="c2-b gr">✓</span>' : ''}</td>
        <td class="n">${y.liq && y.gPend >= 0.5 ? `<span class="neg">${$c(y.gPend)}</span>` : y.liq ? '<span class="c2-b gr">✓</span>' : ''}</td>
        <td>${(() => { const y = C2.cbaCalc(t); return y.liq ? (y.gPend >= 0.5 ? `<span class="c2-b am">gastos a pagar ${$c(y.gPend)}</span> ` : '') + (y.falta >= 0.5 && !t.pagado ? `<span class="c2-b bl">falta cobrar ${$c(y.falta)}</span> ` : '') : ''; })()}${t.cancelado ? '<span class="c2-b re" title="' + esc(t.cancelado_motivo || '') + '">🚫 cancelado</span> ' : ''}${efPend(t) ? `<span class="c2-b am">EF ${$c(num(t.ef_monto))} sin ingresar</span>` : o.n ? '<span class="c2-b gr">en caja</span>' : ''}${cbaFin(t) && !t.cancelado ? (t.pagado ? ` <span class="c2-b gr" title="Marcado cobrado${t.pagado_por ? ' por ' + esc(t.pagado_por) : ''}">✅ Cobrado ${fD(t.pagado)}</span>${C2.puedeEscribir() ? ` <button class="c2-btn" style="padding:2px 7px" title="Volver a Pendiente de pago" onclick="event.stopPropagation();C2.trCobrado(${t.id},false)">↩</button>` : ''}` : ` <span class="c2-b am">⏳ Pendiente de pago</span>${C2.puedeEscribir() ? ` <button class="c2-btn pri" style="padding:2px 9px" onclick="event.stopPropagation();C2.trCobrado(${t.id},true)">✓ Cobrado</button>` : ''}`) : ''}</td>
      </tr>`;
    }).join('');
    const opsTram = [...new Set(x.tram.map(t => t.tramite).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'))
      .map(v => `<option${f.tramite === v ? ' selected' : ''}>${esc(v)}</option>`).join('');
    return head + tabsTr + `
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        <div class="c2-kpi"><div class="l">Ingresos del mes</div><div class="v pos">${$c(iM)}</div></div>
        <div class="c2-kpi"><div class="l">Egresos del mes</div><div class="v neg">${$c(eM)}</div></div>
        <div class="c2-kpi"><div class="l">Resultado del mes</div><div class="v ${iM - eM < 0 ? 'neg' : 'pos'}">${$c(iM - eM)}</div></div>
        <div class="c2-kpi c2-kpi-click${f.solo === 'pp' ? ' on' : ''}" onclick="C2.trFiltrar('solo','${f.solo === 'pp' ? '' : 'pp'}')" title="Terminados en Córdoba que falta marcar como cobrados"><div class="l">⏳ Pendientes de pago</div><div class="v">${x.tram.filter(cbaEnContab).filter(ppago).length}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">tocá ✓ Cobrado cuando el cliente terminó de pagar</div></div>
        <div class="c2-kpi c2-kpi-click${f.solo === 'ef' ? ' on' : ''}" onclick="C2.trFiltrar('solo','${f.solo === 'ef' ? '' : 'ef'}')" title="Ver solo estos"><div class="l">EF entregado sin ingresar a caja</div><div class="v">${$c(pendTot)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${pend.length} trámite${pend.length !== 1 ? 's' : ''}</div></div>
      </div>
      ${cs.length ? `<div class="c2-sub" style="margin:0 0 6px">Por concepto · de los trámites de la lista</div>
      <div class="c2-ctas">${cs.map(o => `<div class="c2-cta" style="cursor:default"><div class="l">${esc((cbaC(o.id) || {}).nombre || '—')} <span class="c2-f" style="font-size:var(--c2-fs-xs)">×${o.c}</span></div><div class="v ${o.tipo === 'ingreso' ? 'pos' : 'neg'}" style="font-size:var(--c2-fs-xl)">${o.tipo === 'ingreso' ? '+' : '−'}${$c(o.t)}</div></div>`).join('')}</div>` : ''}
      <div class="c2-card">
        <div class="c2-fil" style="margin-top:0">
          <input id="c2-trq" placeholder="🔍 Dominio, comprador, agencia…" value="${esc(f.q)}" oninput="C2.trF.q=this.value;clearTimeout(C2._t);C2._t=setTimeout(()=>{C2.render();const i=document.getElementById('c2-trq');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)" style="min-width:220px">
          <select onchange="C2.trFiltrar('tramite',this.value)"><option value="">Todos los trámites</option>${opsTram}</select>
          <select onchange="C2.trFiltrar('solo',this.value)"><option value=""${!f.solo ? ' selected' : ''}>Con plata o EF pendiente</option><option value="mov"${f.solo === 'mov' ? ' selected' : ''}>Solo con movimientos</option><option value="pp"${f.solo === 'pp' ? ' selected' : ''}>Pendientes de pago</option><option value="ef"${f.solo === 'ef' ? ' selected' : ''}>Solo EF sin ingresar</option></select>
          <span class="c2-kick">Ingreso desde</span><input type="date" value="${f.desde}" onchange="C2.trFiltrar('desde',this.value)">
          <span class="c2-kick">hasta</span><input type="date" value="${f.hasta}" onchange="C2.trFiltrar('hasta',this.value)">
          <button class="c2-btn" onclick="C2.trF={desde:'',hasta:'',q:'',tramite:'',solo:''};C2.render()">✕ Limpiar</button>
        </div>
        <div class="c2-sub" style="margin-bottom:8px">${lista.length} trámite${lista.length !== 1 ? 's' : ''} · Ingresos <b class="pos">${$c(tot.i)}</b> · Egresos <b class="neg">${$c(tot.e)}</b> · Resultado <b class="${tot.i - tot.e < 0 ? 'neg' : 'pos'}">${$c(tot.i - tot.e)}</b> · tocá un trámite para ver su ficha (lo que cobra y los gastos a pagar)</div>
        <div style="overflow-x:auto">
        ${lista.length ? `<table class="c2-t" style="min-width:860px"><thead><tr><th>Ingreso</th><th>Dominio</th><th>Comprador · trámite</th><th class="n">Le cobra</th><th class="n">Gastos</th><th class="n">Ganancia</th><th class="n">Falta cobrar</th><th class="n">Falta pagar</th><th>Estado</th></tr></thead><tbody>${filas}
          <tr class="tot"><td colspan="3">Total (${lista.length})</td><td class="n">${$c(totF.c)}</td><td class="n">${$c(totF.g)}</td><td class="n">${$c(totF.gan)}</td><td class="n">${$c(totF.fc)}</td><td class="n">${$c(totF.fp)}</td><td></td></tr></tbody></table>`
        : `<div class="c2-empty">${enAb ? 'Todavía no hay trámites abonados (todo cobrado y todo pagado) con estos filtros.' : 'No hay trámites en curso con estos filtros.'}</div>`}
        </div>
      </div>`;
  }

  // ── v3.9.168: PENDIENTE DE PAGO → FINALIZADA ──
  // Copias / Empleado / Informes / Cancelación y Sociedades / John Deere: pasan solas a Finalizada cuando la factura queda cobrada.
  // Córdoba (no se factura): se marca a mano con ✓ Cobrado. La fecha queda en la columna pagado de cada tabla (SQL: cancelacion_empleados.sql).
  const cbaFin = t => !!(t && (t.entrega_doc_cliente || t.terminado));
  const ultFecha = ms => ms.reduce((a, m) => String(m.fecha || '') > a ? String(m.fecha).slice(0, 10) : a, '') || hoy();
  C2.syncPagado = async function () {
    if (C2._syncando) return; C2._syncando = true;
    try {
      const cambios = [];   // [tabla, fila, fecha|null]
      if (C2.cop.ok && C2.cop.copias.length && 'pagado' in C2.cop.copias[0]) C2.cop.copias.forEach(c => {
        const x = C2.copCalc(c), si = x.estado === 'cobrada';
        if (si && !c.pagado) cambios.push(['copas_registrales', c, ultFecha(x.fc.movs)]);
        else if (!si && c.pagado) cambios.push(['copas_registrales', c, null]);
      });
      if (C2.soc.ok && C2.soc.socs.length && 'pagado' in C2.soc.socs[0]) C2.soc.socs.forEach(so => {
        const x = C2.socCalc(so), si = x.estado === 'cobrada';
        if (si && !so.pagado) cambios.push(['sociedades', so, ultFecha(x.cobros)]);
        else if (!si && so.pagado) cambios.push(['sociedades', so, null]);
      });
      if (!cambios.length) return;
      const grupos = {};
      cambios.forEach(([t, r, f]) => { const k = t + '|' + (f || ''); (grupos[k] = grupos[k] || { t, f, rows: [] }).rows.push(r); });
      for (const g of Object.values(grupos)) {
        const r = await SB.from(g.t).update({ pagado: g.f, pagado_por: g.f ? 'Contabilidad' : null }).in('id', g.rows.map(x => x.id));
        if (r.error) { console.warn('syncPagado', g.t, r.error.message); continue; }
        g.rows.forEach(x => { x.pagado = g.f; x.pagado_por = g.f ? 'Contabilidad' : null; });
      }
    } finally { C2._syncando = false; }
  };
  C2.trCobrado = async function (id, si) {
    if (!C2.puedeEscribir()) return;
    const t = cbaT(id); if (!t) return;
    if (!si && !confirm('¿Volver este trámite a Pendiente de pago?')) return;
    const f = si ? hoy() : null;
    const r = await SB.from('cba_tramites').update({ pagado: f, pagado_por: si ? quien() : null }).eq('id', id);
    if (r.error) { toast(/pagado/.test(r.error.message) ? 'Falta correr cancelacion_empleados.sql en Supabase' : 'Error: ' + errTxt(r.error), 'er'); return; }
    t.pagado = f; t.pagado_por = si ? quien() : null;
    if (typeof registrarHistorial === 'function') registrarHistorial('cba_tramites', id, [{ campo: 'Cobrado (Finalizado)', ant: si ? null : 'sí', nuevo: si ? f : null }]);
    toast(si ? 'Marcado cobrado: pasa a Finalizado ✓' : 'Volvió a Pendiente de pago', 'ok'); C2.render();
  };

  // ── v3.9.134: Configuración de Trámites Córdoba (conceptos con los que se carga la plata de cada trámite) ──
  C2.trTab = 'tramites';
  const TR_USO = { arancel_registro: 'Presupuesto · aranceles', sellado_base: 'Presupuesto · sellado base', sellado_prenda: 'Presupuesto · sellado prenda', transferencia: 'Presupuesto · transferencia' };
  const trSist = c => !!c.presup_campo || String(c.nombre || '').trim().toLowerCase() === 'efectivo entregado';
  function vistaTrConfig(w) {
    const x = C2.caja.cba, movs = C2.caja.movs.filter(m => m.cba_concepto_id && !m.anulado);
    const usos = id => movs.filter(m => String(m.cba_concepto_id) === String(id)).length;
    const inp = 'border:1.5px solid var(--line);border-radius:8px;padding:6px 9px;font:inherit';
    const fila = c => `<tr>
        <td style="font-weight:700">${w && !trSist(c) ? `<input type="text" id="c2tc-n-${c.id}" value="${esc(c.nombre)}" style="${inp};width:100%;max-width:280px">` : esc(c.nombre)}</td>
        <td>${trSist(c) ? `<span class="c2-b bl">${c.presup_campo ? TR_USO[c.presup_campo] || 'Presupuesto' : 'EF entregado'}</span>` : '<span style="color:var(--muted)">manual</span>'}</td>
        <td class="n">${usos(c.id)}</td>
        <td>${w ? `<label style="display:flex;gap:6px;align-items:center;cursor:pointer"><input type="checkbox" id="c2tc-a-${c.id}"${c.activo ? ' checked' : ''}> activo</label>` : `<span class="c2-b ${c.activo ? 'gr' : 'gy'}">${c.activo ? 'activo' : 'inactivo'}</span>`}</td>
      </tr>`;
    const tabla = (tipo, tit) => { const l = x.con.filter(c => c.tipo === tipo); return `<h3 style="margin:14px 0 6px">${tit} <span class="c2-f" style="font-weight:600">(${l.length})</span></h3>
      <table class="c2-t"><thead><tr><th>Concepto</th><th>Uso</th><th class="n">Movs.</th><th>Estado</th></tr></thead><tbody>${l.map(fila).join('') || '<tr><td colspan="4" class="c2-empty">Sin conceptos</td></tr>'}</tbody></table>`; };
    return `<div class="c2-card" style="max-width:760px">
      <h3>Configuración de Trámites Córdoba</h3>
      <table class="c2-t" style="margin:10px 0 6px"><tbody>
        <tr><td style="font-weight:700">Tomar trámites cargados desde<div class="c2-f" style="font-weight:400;font-size:var(--c2-fs-xs)">por fecha de ingreso a oficina · los anteriores no cuentan en Trámites ni en el Cierre de mes (su plata sigue en Caja)</div></td><td class="n">${w ? `<input type="date" id="c2tc-desde" value="${esc(x.desde || '')}" style="${inp}">` : fD(x.desde)}</td></tr>
      </tbody></table>
      <div class="c2-sub">Conceptos con los que se carga la plata de cada trámite (Córdoba → abrir un trámite → 💰 Plata del trámite).<br>Los de sistema (en azul) los usan el presupuesto y el EF entregado: se pueden desactivar pero no cambiarles el nombre. Un concepto desactivado no aparece para cargar, pero sus movimientos siguen contando.</div>
      ${tabla('ingreso', 'Ingresos')}
      ${tabla('egreso', 'Egresos')}
      ${w ? `<div style="margin-top:12px"><button class="c2-btn pri" onclick="C2.trGuardarConfig()">Guardar</button></div>
      <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--line)"><h3 style="margin:0 0 8px">+ Nuevo concepto</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><select id="c2tc-nt" style="${inp}"><option value="egreso">Egreso</option><option value="ingreso">Ingreso</option></select>
        <input type="text" id="c2tc-nn" placeholder="Nombre del concepto" style="${inp};min-width:240px"><button class="c2-btn pri" onclick="C2.trAgregarConcepto()">Agregar</button></div></div>` : ''}
    </div>`;
  }
  C2.trGuardarConfig = async function () {
    if (!C2.puedeEscribir()) return;
    const cambios = [], ups = [];
    const desde = val('c2tc-desde') || '', desdeCambia = desde !== (C2.caja.cba.desde || '');   // v3.9.135
    for (const c of C2.caja.cba.con) {
      const n = trSist(c) ? c.nombre : String(val('c2tc-n-' + c.id) ?? c.nombre).trim(), a = !!val('c2tc-a-' + c.id);
      if (n.length < 2) { toast('Falta el nombre de un concepto', 'warn'); return; }
      if (C2.caja.cba.con.some(o => o.id !== c.id && o.tipo === c.tipo && String(o.nombre).trim().toLowerCase() === n.toLowerCase())) { toast('"' + n + '" está repetido', 'warn'); return; }
      const d = {};
      if (n !== c.nombre) { d.nombre = n; cambios.push({ campo: 'Concepto Córdoba ' + c.id, ant: c.nombre, nuevo: n }); }
      if (a !== !!c.activo) { d.activo = a; cambios.push({ campo: 'Concepto Córdoba ' + n, ant: c.activo ? 'activo' : 'inactivo', nuevo: a ? 'activo' : 'inactivo' }); }
      if (Object.keys(d).length) ups.push([c.id, d]);
    }
    if (!ups.length && !desdeCambia) { toast('No hay cambios', 'ok'); return; }
    if (desdeCambia) {
      const r = await SB.from('c2_soc_config').upsert([{ clave: 'cba_desde', valor: desde, actualizado_por: quien(), updated_at: new Date().toISOString() }], { onConflict: 'clave' });   // vacío = todos
      if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
      cambios.push({ campo: 'Trámites Córdoba desde', ant: C2.caja.cba.desde || '(todos)', nuevo: desde || '(todos)' });
    }
    for (const [id, d] of ups) { const r = await SB.from('cba_conceptos').update(d).eq('id', id); if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; } }
    if (typeof registrarHistorial === 'function') registrarHistorial('cba_conceptos', 'config', cambios);
    toast('Configuración guardada ✓', 'ok');
    await C2.recargarCaja();
  };
  C2.trAgregarConcepto = async function () {
    if (!C2.puedeEscribir()) return;
    const tipo = val('c2tc-nt') || 'egreso', n = String(val('c2tc-nn') || '').trim();
    if (n.length < 2) { toast('Escribí el nombre del concepto', 'warn'); return; }
    const ya = C2.caja.cba.con.find(o => o.tipo === tipo && String(o.nombre).trim().toLowerCase() === n.toLowerCase());
    if (ya && ya.activo) { toast('Ya existe ese concepto', 'warn'); return; }
    const r = ya ? await SB.from('cba_conceptos').update({ activo: true }).eq('id', ya.id)
      : await SB.from('cba_conceptos').insert({ tipo, nombre: n, orden: C2.caja.cba.con.filter(o => o.tipo === tipo).reduce((m, o) => Math.max(m, o.orden || 0), 0) + 1, creado_por: quien() });
    if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('cba_conceptos', 'config', [{ campo: 'Concepto Córdoba', ant: null, nuevo: (ya ? 'reactivado: ' : 'nuevo: ') + tipo + ' · ' + n }]);
    toast(ya ? 'Concepto reactivado ✓' : 'Concepto agregado ✓', 'ok');
    await C2.recargarCaja();
  };

  // ══════════════════════════════════════════════════════════════
  // ETAPA 5 — RESUMEN DEL MES y CIERRES DE MES (v3.9.74) — SQL c2_cierres.sql
  // Foto del mes: operaciones liquidadas en el mes (por fecha de Liquidado) + Caja por fecha de movimiento.
  // v3.9.79: Resultado del mes = ganancia cobrada + gastos con signo (ingresos − egresos) + resultado de trámites. (IIBB: más adelante.)
  // Cerrar: checklist + conciliación con el extracto (si hay diferencia, motivo) + foto guardada en c2_cierres.
  // Candado: trigger en c2_movimientos + chequeos en la app. Cierran y reabren: _C2_CIERRAN (reabrir pide motivo).
  // ══════════════════════════════════════════════════════════════
  const _C2_CIERRAN = ['admin', 'claudionieva', 'malvarez'];
  C2.cierres = []; C2.cierresOk = false; C2.cierreMes = null; C2.resMes = null; C2.concDraft = {};
  C2.puedeCerrar = () => _pConf() ? (C2.puede() && (typeof canEdit !== 'function' || canEdit()) && _pn('cierres') === 'editar') :
    C2.puede() && (typeof canEdit !== 'function' || canEdit()) && _C2_CIERRAN.includes(String(ME?.usr || '').toLowerCase());
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const nomMes = ym => { const [y, m] = String(ym).split('-').map(Number); return (MESES[m - 1] || '?').replace(/^./, c => c.toUpperCase()) + ' ' + y; };
  const finMes = ym => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m, 0); return ym + '-' + String(d.getDate()).padStart(2, '0'); };
  const diaAntes = f => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() - 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const mesAnterior = ym => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 2, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  const cierreDe = ym => C2.cierres.find(c => c.mes === ym) || null;
  // v3.9.79: total de gastos con signo y neto por categoría (sirve también para fotos viejas guardadas)
  const gTot = F => F.gastos.total !== undefined ? F.gastos.total : -(F.gastos.neto || 0);
  const gNet = g => (g.ingreso || 0) - (g.egreso || 0);
  const sTot = F => (F && F.sueldos ? F.sueldos.costo || 0 : 0);   // v3.9.99
  const cpTot = F => (F && F.copias ? F.copias.resultado || 0 : 0);   // v3.9.113 (fotos viejas: 0)
  const ebTot = F => (F && F.empbanco ? F.empbanco.resultado || 0 : 0);   // v3.9.123 (fotos viejas: 0)
  const ibTot = F => (F && F.infbanco ? F.infbanco.resultado || 0 : 0);   // v3.9.141 (fotos viejas: 0)
  const cnTot = F => (F && F.cancel ? F.cancel.resultado || 0 : 0);   // v3.9.168 (fotos viejas: 0)
  const rpTot = F => (F && F.restopais ? F.restopais.resultado || 0 : 0);   // v3.9.186 (fotos viejas: 0)
  const soTot = F => (F && F.sociedades ? F.sociedades.resultado || 0 : 0);   // v3.9.120 (fotos viejas: 0)
  const jdTot = F => (F && F.johndeere ? F.johndeere.resultado || 0 : 0);   // v3.9.138 (fotos viejas: 0)
  const fmTot = F => (F && F.formesc && F.formesc.form ? (F.formesc.form.cobro || 0) - (F.formesc.form.costo || 0) : 0);   // v3.9.160: separados
  const esTot = F => (F && F.formesc && F.formesc.esc ? (F.formesc.esc.cobro || 0) - (F.formesc.esc.costo || 0) : 0);
  const sg = v => `<span class="${v < 0 ? 'neg' : 'pos'}">${v > 0 ? '+' : ''}${$c(v)}</span>`;
  // v3.9.79: planilla del resultado: ganancia cobrada + gastos + trámites (fotos viejas: con lo que se guardó)
  function planillaResultado(F, C) {
    const filas = [['Operaciones del mes', 'Ganancia cobrada', x => x.ops.gananciaCobrada], ['Gastos por categoría', 'Gastos netos (ingresos − egresos)', x => gTot(x)], ['Trámites de Córdoba', 'Resultado de trámites', x => x.tramites.resultado], ['Sueldos', 'Costo empresa del mes trabajado (haberes + cargas)', x => -sTot(x)], ['Copias Registrales', 'Facturado al banco − gastos de esas copias', x => cpTot(x)], ['Empleado de Banco', 'Facturado al banco − gastos de esas operaciones', x => ebTot(x)], ['Informes Banco', 'Facturado al banco − gastos de esas operaciones', x => ibTot(x)], ['Cancelación de Prendas', 'Facturado al banco − gastos de esas cancelaciones', x => cnTot(x)], ['Resto del País', 'Facturado al banco − gastos de esas operaciones', x => rpTot(x)], ['Sociedades', 'Cobrado a clientes − gastos de esas operaciones', x => soTot(x)], ['John Deere', 'Cobrado a John Deere − gastos de esas operaciones', x => jdTot(x)], ['Formularios', 'Cobro − costo de los formularios usados en el mes', x => fmTot(x)], ['Escribanía', 'Cobro − costo de los envíos a Carnero y Gonzalo del mes', x => esTot(x)]];
    const dif = (a, b) => { const v = a - b; return Math.abs(v) < 1 ? '<span class="c2-f" style="font-size:var(--c2-fs-xs)">=</span>' : `<span class="c2-f" style="font-size:var(--c2-fs-xs);color:${v > 0 ? 'var(--c2-pos)' : 'var(--c2-neg)'}">${v > 0 ? '▲' : '▼'} ${$c(Math.abs(v))}</span>`; };
    const vieja = f => f && f.base !== 'cobrada';
    const tot = x => x && x.cero ? 0 : vieja(x) ? x.resultado : filas.reduce((a, r) => a + (r[2](x) || 0), 0);   // v3.9.131: cerrado en $0
    return `<div class="c2-card" style="border-color:var(--c2-acc)"><h3>Resultado del mes</h3><div class="c2-sub">Lo positivo suma, lo negativo (en rojo) resta</div>
      <table class="c2-t" style="margin-top:8px"><thead><tr><th>Origen</th><th>Concepto</th><th class="n">${esc(nomMes(F.mes))}</th>${C ? `<th class="n">${esc(nomMes(C.mes))}</th><th class="n">Dif.</th>` : ''}</tr></thead><tbody>
        ${filas.map(r => `<tr><td style="font-weight:700">${r[0]}</td><td class="c2-f">${r[1]}</td><td class="n" style="font-weight:700">${sg(r[2](F))}</td>${C ? `<td class="n">${sg(r[2](C))}</td><td class="n">${dif(r[2](F), r[2](C))}</td>` : ''}</tr>`).join('')}
        <tr class="tot"><td colspan="2">Resultado del mes <span class="c2-f" style="font-size:var(--c2-fs-xs);font-weight:400">(sin IIBB)</span></td><td class="n" style="font-size:var(--c2-fs-lg)">${sg(tot(F))}</td>${C ? `<td class="n">${sg(tot(C))}</td><td class="n">${dif(tot(F), tot(C))}</td>` : ''}</tr>
      </tbody></table>${F.cero ? `<div class="c2-note" style="background:var(--c2-pend-bg);margin-top:8px">🔒 Cerrado en $0 por excepción. Resultado calculado: ${sg(F.cero.calculado)} · ${esc(F.cero.motivo || '')}</div>` : ''}${vieja(F) || vieja(C) ? '<div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:6px">Los meses cerrados antes de la v3.9.79 guardaron el resultado con la ganancia devengada.</div>' : ''}</div>`;
  }
  C2.mesCerrado = f => { if (!f) return false; const c = cierreDe(String(f).slice(0, 7)); return !!(c && c.estado === 'cerrado'); };
  const msgCerrado = f => `El mes ${nomMes(String(f).slice(0, 7))} está cerrado. Para corregirlo hay que reabrirlo desde Cierres de mes.`;

  async function cargarCierres() {
    try {
      const r = await SB.from('c2_cierres').select('*').order('mes');
      if (r.error) throw r.error;
      C2.cierres = r.data || []; C2.cierresOk = true;
    } catch (e) { C2.cierres = []; C2.cierresOk = false; console.warn('C2 cierres:', e.message || e); }
  }
  C2.cargarCierres = cargarCierres;

  // meses desde el arranque de Caja hasta hoy
  function mesesDisponibles() {
    const ini = arranque().slice(0, 7), fin = hoy().slice(0, 7), out = [];
    let ym = fin; let n = 0;
    while (ym >= ini && n < 120) { out.push(ym); ym = mesAnterior(ym); n++; }
    return out;
  }

  // v3.9.131: EXCEPCIONES del Cierre de mes — trámites de Córdoba que NO se toman en ese mes (ni en el resultado ni en lo pendiente).
  // 2026-12: trámite 72 · 0KM-AI619RU · Inscripción (IGNACIO GARATE, presupuesto P-0020-2026). Pedido del 09/12/2026.
  const CIERRE_EXCL_CBA = { '2026-12': ['72'] };
  const cbaExcl = (ym, id) => (CIERRE_EXCL_CBA[ym] || []).includes(String(id));
  // ── cálculo de la foto de un mes ──
  C2.fotoMes = function (ym) {
    const ini = ym + '-01', fin = finMes(ym), k = C2.caja;
    const enMes = f => f && String(f).slice(0, 10) >= ini && String(f).slice(0, 10) <= fin;
    // operaciones liquidadas en el mes
    const todas = (RECORDS || []).filter(r => r.creditoEstado === 'Liquidado' || r.creditoEstado === 'Pagado').map(C2.calc);
    const ops = todas.filter(x => enMes(x.fechaLiq));
    const s = f => ops.reduce((a, x) => a + (f(x) || 0), 0);
    // v3.9.210: la retribución del banco cuenta en el mes en que el banco la PAGA (fecha_pago_banco), no en el de la liquidación.
    // Antes sumaba al mes de la liquidación y, si ese mes ya estaba cerrado cuando llegaba el pago, no aparecía en ningún mes.
    const retCob = todas.filter(x => x.aplicaRetrib && x.fechaRetrib && enMes(x.fechaRetrib));
    const retribCobrada = retCob.reduce((a, x) => a + (x.it.retrib.valor || 0), 0);
    const O = { n: ops.length, volumen: s(x => x.I), bruta: s(x => x.it.bruta.valor), imp: s(x => x.it.imp.valor), comLuk: s(x => x.it.comLuk.valor),
      retrib: s(x => x.it.retrib.valor), gest: s(x => x.it.gest.valor), gestoria: s(x => x.gestoria), comCom: s(x => x.comCom), extras: s(x => x.extras),
      aLiquidar: s(x => x.aLiquidar), ganancia: s(x => x.ganancia),
      gananciaSinRetrib: s(x => x.ganancia - x.it.retrib.valor), retribCobrada, nRetribCobrada: retCob.length };
    O.gananciaCobrada = O.gananciaSinRetrib + O.retribCobrada;
    // caja: movimientos activos del mes (sin transferencias)
    const ms = k.movs.filter(m => !m.anulado && enMes(m.fecha) && m.tipo !== 'transferencia');
    const porConc = {};
    ms.forEach(m => { const n = m.sueldo_liq_id ? 'Sueldos (pagos)' : descMov(m); const o = porConc[n] = porConc[n] || { nombre: n, ingreso: 0, egreso: 0 }; o[m.tipo] += num(m.monto) || 0; });
    const caja = { ingresos: ms.filter(m => m.tipo === 'ingreso').reduce((a, m) => a + (num(m.monto) || 0), 0), egresos: ms.filter(m => m.tipo === 'egreso').reduce((a, m) => a + (num(m.monto) || 0), 0),
      porConcepto: Object.values(porConc).sort((a, b) => (b.ingreso + b.egreso) - (a.ingreso + a.egreso)) };
    // gastos por categoría
    const gc = {};
    ms.filter(m => m.gasto_cat_id).forEach(m => { const g = gcat(m.gasto_cat_id); const n = g ? g.nombre : '—'; const o = gc[n] = gc[n] || { nombre: n, ingreso: 0, egreso: 0 }; o[m.tipo] += (num(m.monto) || 0) - (m.tipo === 'egreso' ? num(m.iva_compra) || 0 : 0);   /* v3.9.203: el IVA de la compra no es costo */ });
    const G = { porCat: Object.values(gc).sort((a, b) => b.egreso - a.egreso) };
    G.egresos = G.porCat.reduce((a, o) => a + o.egreso, 0); G.ingresos = G.porCat.reduce((a, o) => a + o.ingreso, 0); G.neto = G.egresos - G.ingresos; G.total = G.ingresos - G.egresos;   // v3.9.79: total con signo (lo positivo suma, lo negativo resta)
    // trámites de Córdoba
    const mt = ms.filter(m => m.cba_tramite_id && !cbaExcl(ym, m.cba_tramite_id) && cbaMovEn(m));   // v3.9.135: + desde   // v3.9.131: sin las excepciones
    const T = { ingresos: mt.filter(m => m.tipo === 'ingreso').reduce((a, m) => a + (num(m.monto) || 0), 0), egresos: mt.filter(m => m.tipo === 'egreso').reduce((a, m) => a + (num(m.monto) || 0), 0), n: new Set(mt.map(m => m.cba_tramite_id)).size };
    T.resultado = T.ingresos - T.egresos;
    // cuentas
    const cuentas = k.cuentas.filter(c => String(c.fecha_inicio || '').slice(0, 10) <= fin && (c.activa || k.movs.some(m => enMes(m.fecha) && (String(m.cuenta_id) === String(c.id) || String(m.cuenta_destino_id) === String(c.id)))))
      .map(c => {
        const sIni = String(c.fecha_inicio).slice(0, 10) > ini ? (num(c.saldo_inicial) || 0) : C2.saldoCuenta(c, diaAntes(ini));
        let ing = 0, egr = 0;
        k.movs.filter(m => enMes(m.fecha)).forEach(m => { const e = efecto(m, c.id); if (e > 0) ing += e; else egr -= e; });
        return { id: c.id, nombre: c.nombre, saldoIni: Math.round(sIni * 100) / 100, ingresos: Math.round(ing * 100) / 100, egresos: Math.round(egr * 100) / 100, saldoFin: C2.saldoCuenta(c, fin) };
      });
    // v3.9.99: sueldos del MES TRABAJADO (costo empresa = haberes + cargas). Los pagos no cuentan acá: son caja.
    const SM = sueldosMes(ym);
    const SU = { n: SM.n, haberes: SM.haberes, descuentos: SM.descuentos, cargas: SM.cargas, costo: SM.costo, neto: SM.neto, pagado: SM.pagado, saldo: SM.saldo, revision: SM.revision, porCentro: SM.porCentro };
    const CP = copiasMes(ym);   // v3.9.113: copias registrales facturadas en el mes
    const EB = copiasMes(ym, 'empleado');   // v3.9.123: Empleado de Banco facturado en el mes
    const IB = copiasMes(ym, 'informe');   // v3.9.141: Informes Banco facturado en el mes
    const CN = copiasMes(ym, 'cancelacion');   // v3.9.168: Cancelación de Prendas facturado en el mes
    const RP = copiasMes(ym, 'restopais');   // v3.9.186: Resto del País facturado en el mes
    const SO = sociedadesMes(ym);   // v3.9.120: sociedades facturadas en el mes
    const JD = sociedadesMes(ym, 'johndeere');   // v3.9.138: John Deere facturado en el mes
    const FE = C2.feMes(ym);   // v3.9.157: formularios y escribanía (costo y cobro de lo usado en el mes)
    // v3.9.201: facturas hechas a mano: lo cobrado en el mes, sin la parte de IVA
    const FP = { n: 0, cobrado: 0, iva: 0, resultado: 0 };
    { const ids = new Set(); ms.filter(m => m.tipo === 'ingreso' && m.factura_manual_id).concat(retMes(ym).filter(r => r.factura_manual_id).map(retP)).forEach(m => { const f = facM(m.factura_manual_id), v = num(m.monto) || 0, t = f ? num(f.total) || 0 : 0; FP.cobrado += v; FP.iva += t > 0 ? v * (num(f.iva) || 0) / t : 0; ids.add(String(m.factura_manual_id)); });
      FP.n = ids.size; FP.cobrado = r2(FP.cobrado); FP.iva = r2(FP.iva); FP.resultado = r2(FP.cobrado - FP.iva); }
    // v3.9.202: Impuesto a las Ganancias pagado a ARCA en el mes (se resta en el mes en que se paga)
    const IG = { pagado: r2(ms.filter(m => m.tipo === 'egreso' && m.imp_ganancias).reduce((a, m) => a + (num(m.monto) || 0), 0)) };
    IG.ret = retSum(retMes(ym, 'ganancias')); IG.pagado = r2(IG.pagado + IG.ret); IG.iibb = retSum(retMes(ym, 'iibb'));   // v3.9.204: retenciones (Ganancias = pago a ARCA · IIBB = costo)
    const resultado = - IG.pagado - IG.iibb + FP.resultado + O.gananciaCobrada + G.total + T.resultado - SU.costo + CP.resultado + EB.resultado + IB.resultado + CN.resultado + RP.resultado + SO.resultado + JD.resultado + FE.resultado;   // v3.9.79: con la ganancia cobrada · v3.9.99: − sueldos · v3.9.113: + copias
    return { mes: ym, generado: new Date().toISOString(), base: 'cobrada', ops: O, caja, gastos: G, tramites: T, sueldos: SU, copias: CP, empbanco: EB, infbanco: IB, cancel: CN, restopais: RP, sociedades: SO, johndeere: JD, formesc: FE, facprop: FP, ganancias: IG, cuentas, resultado };
  };

  // ── checklist de pendientes del mes ──
  C2.checklistMes = function (ym) {
    const ini = ym + '-01', fin = finMes(ym);
    const enMes = f => f && String(f).slice(0, 10) >= ini && String(f).slice(0, 10) <= fin;
    const P = C2.caja.ok ? C2.pendientes() : [];
    const grupo = (tab, txt, bloquea) => { const l = P.filter(p => p.tab === tab && enMes(p.desde)); return { txt, n: l.length, monto: l.reduce((a, p) => a + (p.monto || 0), 0), bloquea, tab }; };
    const out = [
      grupo('liquidacion', 'Liquidaciones del banco que no entraron a Caja', true),
      grupo('pasar', 'Pagos o cobros de la Contabilidad vieja que no se pasaron a Caja', true)
    ];
    const x = C2.caja.cba;
    if (x && x.ok) {
      const conEF = new Set(C2.caja.movs.filter(m => !m.anulado && m.cba_tramite_id && cbaEsEF(m)).map(m => String(m.cba_tramite_id)));
      const l = x.tram.filter(t => !t.ef_no && !t.ef_cerrado && (num(t.ef_monto) || 0) > 0 && enMes(t.ingreso_oficina) && !conEF.has(String(t.id)) && !cbaExcl(ym, t.id) && cbaEnContab(t));   // v3.9.135: + desde   // v3.9.131: sin las excepciones
      out.push({ txt: 'Efectivo entregado en trámites de Córdoba sin ingresar a caja', n: l.length, monto: l.reduce((a, t) => a + (num(t.ef_monto) || 0), 0), bloquea: true, tab: 'cba' });
    }
    if (C2.sue.ok) {   // v3.9.99
      const SM = sueldosMes(ym), dob = sueGastosDobles().filter(m => enMes(m.fecha));
      out.push({ txt: 'Liquidaciones de sueldo para revisar (el costo puede estar incompleto)', n: SM.revision, monto: SM.lista.filter(x => x.revision).reduce((a, x) => a + x.costo, 0), bloquea: true, tab: 'sueldos' });
      out.push({ txt: 'Gastos con categoría de sueldos (se contarían dos veces con Sueldos)', n: dob.length, monto: dob.reduce((a, m) => a + (num(m.monto) || 0), 0), bloquea: true, tab: 'gastos' });
      out.push({ txt: 'Sueldos del mes con saldo a pagar al personal', n: SM.conSaldo, monto: SM.saldo, bloquea: false, tab: 'sueldos' });
    }
    if (C2.cop.ok) {   // v3.9.113: copias registrales (informativo)
      [['copia', 'copias'], ['empleado', 'empbanco'], ['informe', 'infbanco'], ['cancelacion', 'cancel'], ['restopais', 'restopais']].forEach(([tp, tab]) => {   // v3.9.141: + Informes Banco   // v3.9.123: también Empleado de Banco
        const xs = C2.cop.copias.filter(c => copTipo(c) === tp).map(C2.copCalc);
        const sf = xs.filter(x => x.estado === 'sin' && enMes(x.c.fecha_entregada));
        const fc = C2.cop.fac.filter(f => facTipo(f) === tp && !f.anulada && enMes(f.fecha)).map(copFacCalc).filter(x => x.saldo >= 0.5);
        const gp = xs.filter(x => x.factura && enMes(x.factura.fecha) && x.gPend >= 0.5);
        const T = tp === 'empleado' ? ebT : tp === 'informe' ? ibT : tp === 'cancelacion' ? cnT : tp === 'restopais' ? rpT : (t => t);
        if (tp !== 'copia' && !xs.length) return;
        out.push({ txt: T('Copias registrales finalizadas en el mes sin facturar'), n: sf.length, monto: sf.reduce((a, x) => a + x.cobro, 0), bloquea: false, tab, est: 'sin' },
          { txt: T('Facturas de copias del mes sin cobrar'), n: fc.length, monto: fc.reduce((a, x) => a + x.saldo, 0), bloquea: false, tab, est: 'fac' },
          { txt: T('Gastos sin pagar de copias facturadas en el mes'), n: gp.length, monto: gp.reduce((a, x) => a + x.gPend, 0), bloquea: false, tab, est: 'gpend' });
      });
    }
    if (C2.soc.ok) {   // v3.9.120: sociedades (informativo)
      const xs = C2.soc.socs.filter(socEnContab).map(C2.socCalc);
      const sf = xs.filter(x => x.estado === 'sin' && x.fin && enMes(x.s.prenda_fecha_entrega));
      const fc = xs.filter(x => x.facturada && enMes(x.fac.fecha) && x.saldo >= 0.5);
      const gp = xs.filter(x => x.facturada && enMes(x.fac.fecha) && x.gPend >= 0.5);
      out.push({ txt: 'Sociedades finalizadas en el mes sin facturar', n: sf.length, monto: sf.reduce((a, x) => a + x.total, 0), bloquea: false, tab: 'sociedades', est: 'fin' },
        { txt: 'Facturas de sociedades del mes sin cobrar', n: fc.length, monto: fc.reduce((a, x) => a + x.saldo, 0), bloquea: false, tab: 'sociedades', est: 'facturada' },
        { txt: 'Gastos sin pagar de sociedades facturadas en el mes', n: gp.length, monto: gp.reduce((a, x) => a + x.gPend, 0), bloquea: false, tab: 'sociedades', est: 'gpend' });
    }
    if (C2.rf.ok) {   // v3.9.211: retribución de lo liquidado el mes anterior (se factura y se cobra en este mes) · aviso, no impide cerrar
      const ant = rfMesAnt(ym);
      const xs = (RECORDS || []).filter(r => r.creditoEstado === 'Liquidado' || r.creditoEstado === 'Pagado').map(C2.calc)
        .filter(x => x.aplicaRetrib && x.it.retrib.valor > 0 && !x.retribCobrada && String(x.fechaLiq || '').slice(0, 7) === ant);
      const sf = xs.filter(x => !x.retribFac), fc = [...new Set(xs.filter(x => x.retribFac).map(x => x.retribFac))];
      out.push({ txt: 'Retribución de ' + nomMes(ant) + ' sin facturar al banco', n: sf.length, monto: r2(sf.reduce((a, x) => a + x.it.retrib.valor, 0)), bloquea: false, tab: 'retribucion' },
        { txt: 'Factura de retribución de ' + nomMes(ant) + ' sin cobrar', n: fc.length, monto: r2(fc.reduce((a, x) => a + x.saldo, 0)), bloquea: false, tab: 'retribucion' });
    }
    out.push(grupo('agencia', 'Agencias pendientes de pago', false), grupo('gestor', 'Gestores pendientes de pago', false),
      grupo('retribucion', 'Retribuciones sin cobrar', false), grupo('comercial', 'Comisiones comerciales sin pagar', false), grupo('extras', 'Pagos extras sin pagar', false));
    return out;
  };

  // ── bloques de la foto (sirven para Resumen, Cierre y la impresión) ──
  function fotoHTML(F, comp) {
    const d = (v, c, inv) => { if (!comp) return ''; const dv = v - c; if (Math.abs(dv) < 1) return '<span class="c2-f" style="font-size:var(--c2-fs-xs)">=</span>'; const bueno = inv ? dv < 0 : dv > 0; return `<span class="c2-f" style="font-size:var(--c2-fs-xs);color:${bueno ? 'var(--c2-pos)' : 'var(--c2-neg)'}">${dv > 0 ? '▲' : '▼'} ${$c(Math.abs(dv))}</span>`; };
    const C = comp || null;
    const fila = (t, v, c, inv, neg) => `<tr><td>${t}</td><td class="n${neg ? ' neg' : ''}">${$c(v)}</td>${C ? `<td class="n">${$c(c)}</td><td class="n">${d(v, c, inv)}</td>` : ''}</tr>`;
    const head = C ? `<thead><tr><th>Concepto</th><th class="n">${esc(nomMes(F.mes))}</th><th class="n">${esc(nomMes(C.mes))}</th><th class="n">Dif.</th></tr></thead>` : '';
    const O = F.ops, Oc = C ? C.ops : {};
    return `
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(165px,1fr))">
        <div class="c2-kpi"><div class="l">Operaciones liquidadas</div><div class="v">${O.n}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${$c(O.volumen)} de volumen</div></div>
        <div class="c2-kpi"><div class="l">Ganancia cobrada</div><div class="v ${O.gananciaCobrada < 0 ? 'neg' : 'pos'}">${$c(O.gananciaCobrada)}</div></div>
        <div class="c2-kpi"><div class="l">Gastos netos</div><div class="v ${gTot(F) < 0 ? 'neg' : 'pos'}">${$c(gTot(F))}</div></div>
        <div class="c2-kpi"><div class="l">Resultado trámites</div><div class="v ${F.tramites.resultado < 0 ? 'neg' : 'pos'}">${$c(F.tramites.resultado)}</div></div>
        <div class="c2-kpi"><div class="l">Resultado copias</div><div class="v ${cpTot(F) < 0 ? 'neg' : 'pos'}">${$c(cpTot(F))}</div>${F.copias ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${F.copias.n} copia${F.copias.n !== 1 ? 's' : ''} facturada${F.copias.n !== 1 ? 's' : ''}</div>` : ''}</div>
        <div class="c2-kpi"><div class="l">Resultado Empleado de Banco</div><div class="v ${ebTot(F) < 0 ? 'neg' : 'pos'}">${$c(ebTot(F))}</div>${F.empbanco ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${F.empbanco.n} facturada${F.empbanco.n !== 1 ? 's' : ''}</div>` : ''}</div>
        <div class="c2-kpi"><div class="l">Resultado Informes Banco</div><div class="v ${ibTot(F) < 0 ? 'neg' : 'pos'}">${$c(ibTot(F))}</div>${F.infbanco ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${F.infbanco.n} facturada${F.infbanco.n !== 1 ? 's' : ''}</div>` : ''}</div>
        <div class="c2-kpi"><div class="l">Resultado Cancelación de Prendas</div><div class="v ${cnTot(F) < 0 ? 'neg' : 'pos'}">${$c(cnTot(F))}</div>${F.cancel ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${F.cancel.n} facturada${F.cancel.n !== 1 ? 's' : ''}</div>` : ''}</div>
        <div class="c2-kpi"><div class="l">Resultado Resto del País</div><div class="v ${rpTot(F) < 0 ? 'neg' : 'pos'}">${$c(rpTot(F))}</div>${F.restopais ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${F.restopais.n} facturada${F.restopais.n !== 1 ? 's' : ''}</div>` : ''}</div>
        <div class="c2-kpi"><div class="l">Resultado sociedades</div><div class="v ${soTot(F) < 0 ? 'neg' : 'pos'}">${$c(soTot(F))}</div>${F.sociedades ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${F.sociedades.n} facturada${F.sociedades.n !== 1 ? 's' : ''}</div>` : ''}</div>
        <div class="c2-kpi"><div class="l">Resultado John Deere</div><div class="v ${jdTot(F) < 0 ? 'neg' : 'pos'}">${$c(jdTot(F))}</div>${F.johndeere ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${F.johndeere.n} facturada${F.johndeere.n !== 1 ? 's' : ''}</div>` : ''}</div>
        <div class="c2-kpi"><div class="l">Sueldos (costo empresa)</div><div class="v ${sTot(F) > 0 ? 'neg' : ''}">${$c(-sTot(F))}</div>${F.sueldos && F.sueldos.revision ? `<div class="c2-f" style="font-size:var(--c2-fs-xs);color:var(--c2-neg)">${F.sueldos.revision} para revisar</div>` : ''}</div>
        <div class="c2-kpi" style="border-color:var(--c2-acc)"><div class="l">Resultado del mes</div><div class="v ${F.resultado < 0 ? 'neg' : 'pos'}">${$c(F.resultado)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${F.cero ? 'cerrado en $0 por excepción' : 'sin IIBB'}</div></div>
      </div>
      ${planillaResultado(F, C)}
      <div class="c2-grid2" style="grid-template-columns:1fr 1fr">
        <div class="c2-card"><h3>Operaciones del mes</h3><div class="c2-sub">Créditos con fecha de Liquidado en el mes</div>
          <table class="c2-t" style="margin-top:8px">${head}<tbody>
            ${fila('Volumen (importes)', O.volumen, Oc.volumen)}
            ${fila('Comisión bruta', O.bruta, Oc.bruta)}
            ${fila('Impuesto al crédito', O.imp, Oc.imp, true)}
            ${fila('Comisión LUKAYA', O.comLuk, Oc.comLuk)}
            ${fila('Retribución bancos', O.retrib, Oc.retrib)}
            ${fila('Comisión gestores', O.gest, Oc.gest, true)}
            ${fila('Comisiones comerciales', O.comCom, Oc.comCom, true)}
            ${fila('Pagos extras', O.extras, Oc.extras, true)}
            <tr class="tot"><td>Ganancia devengada</td><td class="n">${$c(O.ganancia)}</td>${C ? `<td class="n">${$c(Oc.ganancia)}</td><td class="n">${d(O.ganancia, Oc.ganancia)}</td>` : ''}</tr>
            ${O.retribCobrada !== undefined ? fila('Retribuciones que pagó el banco en el mes (' + (O.nRetribCobrada || 0) + ')', O.retribCobrada, Oc.retribCobrada || 0) : ''}
            ${fila(O.retribCobrada !== undefined ? 'Ganancia cobrada (sin retribución + retribuciones cobradas)' : 'Ganancia cobrada', O.gananciaCobrada, Oc.gananciaCobrada)}
            ${fila('Liquidado a agencias', O.aLiquidar, Oc.aLiquidar)}
          </tbody></table></div>
        <div>
          <div class="c2-card"><h3>Gastos por categoría</h3>
            ${F.gastos.porCat.length ? `<div class="c2-sub">Lo positivo suma, lo negativo (en rojo) resta</div><table class="c2-t" style="margin-top:8px"><tbody>${F.gastos.porCat.slice().sort((a, b) => gNet(a) - gNet(b)).map(g => `<tr><td>${esc(g.nombre)}</td><td class="n" style="font-weight:700">${sg(gNet(g))}</td></tr>`).join('')}
              <tr class="tot"><td>Total gastos netos</td><td class="n">${sg(gTot(F))}</td></tr></tbody></table>` : '<div class="c2-sub" style="margin-top:6px">Sin gastos en el mes.</div>'}</div>
          <div class="c2-card"><h3>Trámites de Córdoba</h3>
            <table class="c2-t" style="margin-top:8px"><tbody><tr><td>Ingresos</td><td class="n pos">${$c(F.tramites.ingresos)}</td></tr><tr><td>Egresos</td><td class="n neg">${$c(F.tramites.egresos)}</td></tr>
              <tr class="tot"><td>Resultado (${F.tramites.n} trámite${F.tramites.n !== 1 ? 's' : ''})</td><td class="n">${$c(F.tramites.resultado)}</td></tr></tbody></table></div>
          ${F.copias ? `<div class="c2-card"><h3>Copias Registrales</h3><div class="c2-sub">Copias que el banco pagó en el mes</div>
            <table class="c2-t" style="margin-top:8px"><tbody><tr><td>Facturado al banco${F.copias.iva ? ` <span class="c2-f" style="font-size:var(--c2-fs-xs)">(incluye IVA ${$c(F.copias.iva)})</span>` : ''}</td><td class="n pos">${$c(F.copias.cobro)}</td></tr><tr><td>Gastos de esas copias</td><td class="n neg">${$c(-F.copias.gastos)}</td></tr>${F.copias.iva && Math.abs(F.copias.cobro - F.copias.iva - F.copias.gastos - F.copias.resultado) < 1 ? `<tr><td>IVA <span class="c2-f" style="font-size:var(--c2-fs-xs)">(se le paga a AFIP, no es ganancia)</span></td><td class="n neg">${$c(-F.copias.iva)}</td></tr>` : ''}
              <tr class="tot"><td>Resultado (${F.copias.n} copia${F.copias.n !== 1 ? 's' : ''})</td><td class="n">${$c(F.copias.resultado)}</td></tr></tbody></table></div>` : ''}
          ${F.empbanco && F.empbanco.n ? `<div class="c2-card"><h3>Empleado de Banco</h3><div class="c2-sub">Operaciones que el banco pagó en el mes</div>
            <table class="c2-t" style="margin-top:8px"><tbody><tr><td>Facturado al banco${F.empbanco.iva ? ` <span class="c2-f" style="font-size:var(--c2-fs-xs)">(incluye IVA ${$c(F.empbanco.iva)})</span>` : ''}</td><td class="n pos">${$c(F.empbanco.cobro)}</td></tr><tr><td>Gastos de esas operaciones</td><td class="n neg">${$c(-F.empbanco.gastos)}</td></tr>${F.empbanco.iva && Math.abs(F.empbanco.cobro - F.empbanco.iva - F.empbanco.gastos - F.empbanco.resultado) < 1 ? `<tr><td>IVA <span class="c2-f" style="font-size:var(--c2-fs-xs)">(se le paga a AFIP, no es ganancia)</span></td><td class="n neg">${$c(-F.empbanco.iva)}</td></tr>` : ''}
              <tr class="tot"><td>Resultado (${F.empbanco.n} operaci${F.empbanco.n !== 1 ? 'ones' : 'ón'})</td><td class="n">${$c(F.empbanco.resultado)}</td></tr></tbody></table></div>` : ''}
          ${F.infbanco && F.infbanco.n ? `<div class="c2-card"><h3>Informes Banco</h3><div class="c2-sub">Operaciones que el banco pagó en el mes</div>
            <table class="c2-t" style="margin-top:8px"><tbody><tr><td>Facturado al banco${F.infbanco.iva ? ` <span class="c2-f" style="font-size:var(--c2-fs-xs)">(incluye IVA ${$c(F.infbanco.iva)})</span>` : ''}</td><td class="n pos">${$c(F.infbanco.cobro)}</td></tr><tr><td>Gastos de esas operaciones</td><td class="n neg">${$c(-F.infbanco.gastos)}</td></tr>${F.infbanco.iva && Math.abs(F.infbanco.cobro - F.infbanco.iva - F.infbanco.gastos - F.infbanco.resultado) < 1 ? `<tr><td>IVA <span class="c2-f" style="font-size:var(--c2-fs-xs)">(se le paga a AFIP, no es ganancia)</span></td><td class="n neg">${$c(-F.infbanco.iva)}</td></tr>` : ''}
              <tr class="tot"><td>Resultado (${F.infbanco.n} operaci${F.infbanco.n !== 1 ? 'ones' : 'ón'})</td><td class="n">${$c(F.infbanco.resultado)}</td></tr></tbody></table></div>` : ''}
          ${F.cancel && F.cancel.n ? `<div class="c2-card"><h3>Cancelación de Prendas</h3><div class="c2-sub">Cancelaciones que el banco pagó en el mes</div>
            <table class="c2-t" style="margin-top:8px"><tbody><tr><td>Facturado al banco${F.cancel.iva ? ` <span class="c2-f" style="font-size:var(--c2-fs-xs)">(incluye IVA ${$c(F.cancel.iva)})</span>` : ''}</td><td class="n pos">${$c(F.cancel.cobro)}</td></tr><tr><td>Gastos de esas operaciones</td><td class="n neg">${$c(-F.cancel.gastos)}</td></tr>${F.cancel.iva && Math.abs(F.cancel.cobro - F.cancel.iva - F.cancel.gastos - F.cancel.resultado) < 1 ? `<tr><td>IVA <span class="c2-f" style="font-size:var(--c2-fs-xs)">(se le paga a AFIP, no es ganancia)</span></td><td class="n neg">${$c(-F.cancel.iva)}</td></tr>` : ''}
              <tr class="tot"><td>Resultado (${F.cancel.n} cancelaci${F.cancel.n !== 1 ? 'ones' : 'ón'})</td><td class="n">${$c(F.cancel.resultado)}</td></tr></tbody></table></div>` : ''}
          ${F.restopais && F.restopais.n ? `<div class="c2-card"><h3>Resto del País</h3><div class="c2-sub">Operaciones que el banco pagó en el mes</div>
            <table class="c2-t" style="margin-top:8px"><tbody><tr><td>Facturado al banco${F.restopais.iva ? ` <span class="c2-f" style="font-size:var(--c2-fs-xs)">(incluye IVA ${$c(F.restopais.iva)})</span>` : ''}</td><td class="n pos">${$c(F.restopais.cobro)}</td></tr><tr><td>Gastos de esas operaciones</td><td class="n neg">${$c(-F.restopais.gastos)}</td></tr>${F.restopais.iva && Math.abs(F.restopais.cobro - F.restopais.iva - F.restopais.gastos - F.restopais.resultado) < 1 ? `<tr><td>IVA <span class="c2-f" style="font-size:var(--c2-fs-xs)">(se le paga a AFIP, no es ganancia)</span></td><td class="n neg">${$c(-F.restopais.iva)}</td></tr>` : ''}
              <tr class="tot"><td>Resultado (${F.restopais.n} operaci${F.restopais.n !== 1 ? 'ones' : 'ón'})</td><td class="n">${$c(F.restopais.resultado)}</td></tr></tbody></table></div>` : ''}
          ${F.sociedades ? `<div class="c2-card"><h3>Sociedades</h3><div class="c2-sub">Operaciones que el cliente pagó en el mes</div>
            <table class="c2-t" style="margin-top:8px"><tbody><tr><td>Facturado a clientes${F.sociedades.iva ? ` <span class="c2-f" style="font-size:var(--c2-fs-xs)">(incluye IVA ${$c(F.sociedades.iva)})</span>` : ''}</td><td class="n pos">${$c(F.sociedades.cobro)}</td></tr><tr><td>Gastos de esas operaciones</td><td class="n neg">${$c(-F.sociedades.gastos)}</td></tr>${F.sociedades.iva && Math.abs(F.sociedades.cobro - F.sociedades.iva - F.sociedades.gastos - F.sociedades.resultado) < 1 ? `<tr><td>IVA <span class="c2-f" style="font-size:var(--c2-fs-xs)">(se le paga a AFIP, no es ganancia)</span></td><td class="n neg">${$c(-F.sociedades.iva)}</td></tr>` : ''}
              <tr class="tot"><td>Resultado (${F.sociedades.n} operaci${F.sociedades.n !== 1 ? 'ones' : 'ón'})</td><td class="n">${$c(F.sociedades.resultado)}</td></tr></tbody></table></div>` : ''}
          ${F.johndeere && F.johndeere.n ? `<div class="c2-card"><h3>John Deere</h3><div class="c2-sub">Operaciones facturadas a John Deere en el mes</div>
            <table class="c2-t" style="margin-top:8px"><tbody><tr><td>Facturado a John Deere${F.johndeere.iva ? ` <span class="c2-f" style="font-size:var(--c2-fs-xs)">(incluye IVA ${$c(F.johndeere.iva)})</span>` : ''}</td><td class="n pos">${$c(F.johndeere.cobro)}</td></tr><tr><td>Gastos de esas operaciones</td><td class="n neg">${$c(-F.johndeere.gastos)}</td></tr>${F.johndeere.iva && Math.abs(F.johndeere.cobro - F.johndeere.iva - F.johndeere.gastos - F.johndeere.resultado) < 1 ? `<tr><td>IVA <span class="c2-f" style="font-size:var(--c2-fs-xs)">(se le paga a AFIP, no es ganancia)</span></td><td class="n neg">${$c(-F.johndeere.iva)}</td></tr>` : ''}
              <tr class="tot"><td>Resultado (${F.johndeere.n} operaci${F.johndeere.n !== 1 ? 'ones' : 'ón'})</td><td class="n">${$c(F.johndeere.resultado)}</td></tr></tbody></table></div>` : ''}
          ${F.sueldos ? `<div class="c2-card"><h3>Sueldos del mes trabajado</h3><div class="c2-sub">${F.sueldos.n} liquidaci${F.sueldos.n !== 1 ? 'ones' : 'ón'}${F.sueldos.revision ? ` · <span class="neg">${F.sueldos.revision} para revisar</span>` : ''}</div>
            <table class="c2-t" style="margin-top:8px"><tbody><tr><td>Haberes</td><td class="n">${$c(F.sueldos.haberes)}</td></tr><tr><td>Cargas de la empresa</td><td class="n">${$c(F.sueldos.cargas)}</td></tr>
              <tr class="tot"><td>Costo empresa</td><td class="n neg">${$c(F.sueldos.costo)}</td></tr>
              ${(F.sueldos.porCentro || []).length > 1 ? F.sueldos.porCentro.map(c => `<tr><td class="c2-f">· ${esc(c.nombre)}</td><td class="n c2-f">${$c(c.costo)}</td></tr>`).join('') : ''}
              <tr><td>Neto al personal</td><td class="n">${$c(F.sueldos.neto)}</td></tr><tr><td>Pagado</td><td class="n pos">${$c(F.sueldos.pagado)}</td></tr><tr><td>Saldo a empleados</td><td class="n">${$c(F.sueldos.saldo)}</td></tr></tbody></table></div>` : ''}
        </div>
      </div>
      <div class="c2-card"><h3>Cuentas</h3>
        <div style="overflow-x:auto"><table class="c2-t" style="margin-top:8px;min-width:620px"><thead><tr><th>Cuenta</th><th class="n">Saldo al inicio</th><th class="n">Ingresos</th><th class="n">Egresos</th><th class="n">Saldo al cierre</th></tr></thead><tbody>
          ${F.cuentas.map(c => `<tr><td>${esc(c.nombre)}</td><td class="n">${$c(c.saldoIni)}</td><td class="n pos">${$c(c.ingresos)}</td><td class="n neg">${$c(c.egresos)}</td><td class="n" style="font-weight:800">${$c(c.saldoFin)}</td></tr>`).join('')}
          <tr class="tot"><td>Total</td><td class="n">${$c(F.cuentas.reduce((a, c) => a + c.saldoIni, 0))}</td><td class="n">${$c(F.cuentas.reduce((a, c) => a + c.ingresos, 0))}</td><td class="n">${$c(F.cuentas.reduce((a, c) => a + c.egresos, 0))}</td><td class="n">${$c(F.cuentas.reduce((a, c) => a + c.saldoFin, 0))}</td></tr>
        </tbody></table></div>
        <div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:6px">Las transferencias entre cuentas mueven los saldos de cada cuenta pero no cuentan como ingreso o egreso del total.</div>
      </div>
      <div class="c2-card"><h3>Movimientos de Caja del mes por concepto</h3>
        ${F.caja.porConcepto.length ? `<table class="c2-t" style="margin-top:8px"><thead><tr><th>Concepto</th><th class="n">Ingresos</th><th class="n">Egresos</th></tr></thead><tbody>${F.caja.porConcepto.map(o => `<tr><td>${esc(o.nombre)}</td><td class="n pos">${o.ingreso ? $c(o.ingreso) : ''}</td><td class="n neg">${o.egreso ? $c(o.egreso) : ''}</td></tr>`).join('')}
          <tr class="tot"><td>Total</td><td class="n">${$c(F.caja.ingresos)}</td><td class="n">${$c(F.caja.egresos)}</td></tr></tbody></table>` : '<div class="c2-sub" style="margin-top:6px">Sin movimientos.</div>'}
      </div>`;
  }

  const sinSQL = head => head + avisoSQL('los cierres de mes', 'c2_cierres.sql');

  // ══════════════════════════════════════════════════════════════
  // SUELDOS (v3.9.99) — SQL c2_sueldos.sql
  // Tablas: c2_sueldo_empresas (CUIT empleador), c2_sueldo_centros (centro de costo), c2_empleados, c2_sueldo_liq.
  // "Cargar liquidación" copia los datos del estudio contable: no calcula el sueldo ni paga.
  // Costo empresa = haberes + cargas patronales → Resultado del MES TRABAJADO (período).
  // Neto = lo que se le debe al empleado. Los pagos son egresos en Caja (c2_movimientos.sueldo_liq_id),
  // SIN categoría de gasto: mueven la caja en la fecha real pero no tocan el Resultado (si no, se contaría dos veces).
  // Estado de cada liquidación: Pendiente / Parcial / Pagado según los pagos. Sin un importe validado → "Revisar".
  // ══════════════════════════════════════════════════════════════
  C2.sue = { ok: false, err: null, emp: [], cen: [], empl: [], liq: [] };
  C2.sueF = { periodo: '', empresa: '', centro: '', estado: '' };
  C2.sueTab = 'liquidaciones';
  C2.sueEmpl = null;
  C2.sueLiqSel = null;
  const SUE_BUCKET = 'sueldos';
  const SUE_TIPOS = [['mensual', 'Mensual'], ['quincena1', '1ra quincena'], ['quincena2', '2da quincena'], ['sac', 'Aguinaldo (SAC)'], ['vacaciones', 'Vacaciones'], ['final', 'Liquidación final'], ['otro', 'Otro']];
  const SUE_MEDIOS = ['Transferencia bancaria', 'Efectivo', 'Cheque', 'Otro'];
  const sueTipo = t => (SUE_TIPOS.find(x => x[0] === t) || [t, t || '—'])[1];
  const sEmp = id => C2.sue.emp.find(x => String(x.id) === String(id));
  const sCen = id => C2.sue.cen.find(x => String(x.id) === String(id));
  const sEmpl = id => C2.sue.empl.find(x => String(x.id) === String(id));
  // v3.9.254: reparto del sueldo de un empleado entre centros de costo (c2_empleados.centros = [{c: centro_id, p: %}]; si no hay, su centro_id al 100 %)
  const sueRep = e => { const L = e && Array.isArray(e.centros) ? e.centros.filter(x => x && x.c && num(x.p) > 0).map(x => ({ c: x.c, p: num(x.p) })) : []; return L.length ? L : e && e.centro_id ? [{ c: e.centro_id, p: 100 }] : []; };
  const sueRepTxt = e => sueRep(e).map(x => ((sCen(x.c) || {}).nombre || '?') + (x.p !== 100 ? ' ' + String(x.p).replace('.', ',') + ' %' : '')).join(' · ');
  const sueRepartir = (e, monto, acc) => {
    let resto = 100; sueRep(e).forEach(x => { const c = sCen(x.c), k = c ? c.nombre : 'Sin centro de costo'; acc[k] = (acc[k] || 0) + monto * x.p / 100; resto -= x.p; });
    if (resto > 0.01) acc['Sin centro de costo'] = (acc['Sin centro de costo'] || 0) + monto * resto / 100;
  };
  const sueEnCentro = (e, cid) => sueRep(e).some(x => String(x.c) === String(cid));
  C2.sueRep = sueRep; C2.sueRepTxt = sueRepTxt;
  const sLiq = id => C2.sue.liq.find(x => String(x.id) === String(id));
  const ymDe = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  const sueEsc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  async function cargarSueldos() {
    const S = C2.sue;
    try {
      const [a, b, c, d] = await Promise.all([
        SB.from('c2_sueldo_empresas').select('*').order('nombre'),
        SB.from('c2_sueldo_centros').select('*').order('nombre'),
        SB.from('c2_empleados').select('*').order('nombre'),
        _sbAll(() => SB.from('c2_sueldo_liq').select('*').order('id'))
      ]);
      const e = a.error || b.error || c.error || d.error;
      if (e) throw e;
      S.emp = a.data || []; S.cen = b.data || []; S.empl = c.data || []; S.liq = d.data || [];
      S.ok = true; S.err = null;
    } catch (e) {
      S.ok = false;
      const m = String(e.message || e);
      S.err = /does not exist|relation|schema cache|Could not find/i.test(m) ? 'faltaSQL' : m;
      console.warn('C2 sueldos:', m);
    }
  }
  C2.recargarSueldos = async function () { await Promise.all([cargarSueldos(), cargarCaja()]); C2.render(); };
  // ¿c2_movimientos ya tiene la columna sueldo_liq_id? (si no hay movimientos no se puede saber: se asume que sí)
  const sueColMov = () => !C2.caja.movs.length || 'sueldo_liq_id' in C2.caja.movs[0];

  const pagosLiq = id => C2.caja.movs.filter(m => !m.anulado && m.sueldo_liq_id && String(m.sueldo_liq_id) === String(id));
  function liqCalc(l) {
    const h = num(l.haberes), d = num(l.descuentos), n = num(l.neto), c = num(l.cargas);
    const pag = Math.round(pagosLiq(l.id).reduce((a, m) => a + (num(m.monto) || 0), 0) * 100) / 100;
    const saldo = n === null ? null : Math.round((n - pag) * 100) / 100;
    const incompleto = h === null || d === null || n === null || c === null;
    const revision = !l.anulado && (l.revision === 'pendiente' || incompleto);
    let estado = 'pendiente';
    if (n === null) estado = pag > 0 ? 'parcial' : 'pendiente';
    else if (saldo <= 0.5) estado = 'pagado';
    else if (pag > 0) estado = 'parcial';
    return { l, h, d, n, c, costo: (h || 0) + (c || 0), pag, saldo, incompleto, revision, estado, empl: sEmpl(l.empleado_id) };
  }
  const SUE_EST = { pendiente: ['bl', 'Pendiente'], parcial: ['am', 'Parcial'], pagado: ['gr', 'Pagado'] };
  const sueBadge = x => x.l.anulado ? '<span class="c2-b gy">Anulada</span>'
    : `<span class="c2-b ${SUE_EST[x.estado][0]}">${SUE_EST[x.estado][1]}</span>${x.revision ? ' <span class="c2-b re" title="Falta algún importe validado por el estudio o se marcó para revisar">Revisar</span>' : ''}${x.saldo !== null && x.saldo < -0.5 ? ' <span class="c2-b re">pagado de más</span>' : ''}`;
  const sueNom = x => x.empl ? x.empl.nombre : '(empleado borrado)';

  // v3.9.233: nombres de empleados sin repetir. Igual (sin tildes ni mayúsculas) → no deja; muy parecido → pide confirmar.
  const nomNorm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
  function nomDist(a, b) {
    if (Math.abs(a.length - b.length) > 2) return 9;
    let v = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) { const w = [i]; for (let j = 1; j <= b.length; j++) w[j] = Math.min(v[j] + 1, w[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); v = w; }
    return v[b.length];
  }
  // devuelve un texto de error si no se puede guardar, '' si está bien (y pregunta si es muy parecido a otro)
  function emplNomChequeo(nom, id) {
    const n = nomNorm(nom), otros = (C2.sue.empl || []).filter(o => String(o.id) !== String(id));
    const igual = otros.find(o => nomNorm(o.nombre) === n);
    if (igual) return 'Ya hay un empleado con ese nombre: ' + igual.nombre + (igual.activo ? '' : ' (inactivo)') + '. Editá ese en vez de crear otro.';
    const par = otros.find(o => { const m = nomNorm(o.nombre); return m.length > 5 && nomDist(n, m) <= 2; });
    if (par && !confirm('Ya hay un empleado con un nombre muy parecido: «' + par.nombre + '»' + (par.activo ? '' : ' (inactivo)') + '.\n¿Es otra persona? Tocá Aceptar solo si es alguien distinto.')) return 'No se guardó: revisá si es «' + par.nombre + '».';
    return '';
  }
  // números de un período (para la pantalla, la foto del mes y el cierre)
  function sueldosMes(ym, filtro) {
    const f = filtro || {};
    const l = C2.sue.ok ? C2.sue.liq.filter(x => !x.anulado && x.periodo === ym && (!f.empresa || String(x.empresa_id) === String(f.empresa)) && (!f.centro || String(x.centro_id) === String(f.centro) || (!x.centro_id && sueEnCentro(sEmpl(x.empleado_id), f.centro)))).map(liqCalc) : [];
    const s = k => Math.round(l.reduce((a, x) => a + (x[k] || 0), 0) * 100) / 100;
    const porCentro = {};
    l.forEach(x => { const c = sCen(x.l.centro_id); if (c) porCentro[c.nombre] = (porCentro[c.nombre] || 0) + x.costo; else sueRepartir(x.empl, x.costo, porCentro); });   /* v3.9.254: si la liquidación no tiene centro, el reparto del empleado */
    return { n: l.length, haberes: s('h'), descuentos: s('d'), cargas: s('c'), costo: s('costo'), neto: s('n'), pagado: s('pag'),
      saldo: Math.round(l.reduce((a, x) => a + Math.max(x.saldo || 0, 0), 0) * 100) / 100,
      revision: l.filter(x => x.revision).length, conSaldo: l.filter(x => x.n !== null && x.saldo > 0.5).length,
      porCentro: Object.keys(porCentro).sort().map(k => ({ nombre: k, costo: Math.round(porCentro[k] * 100) / 100 })), lista: l };
  }
  C2.sueldosMes = sueldosMes;

  // gastos cargados con categorías de sueldo desde el primer período de Sueldos (se contarían dos veces)
  function sueGastosDobles() {
    if (!C2.sue.ok || !C2.caja.ok) return [];
    const pers = C2.sue.liq.filter(l => !l.anulado).map(l => l.periodo).sort();
    if (!pers.length) return [];
    const desde = pers[0] + '-01';
    const cats = new Set(C2.caja.gcat.filter(g => /sueldo|salario|aguinaldo|sac\b/i.test(g.nombre)).map(g => String(g.id)));
    return C2.caja.movs.filter(m => !m.anulado && m.gasto_cat_id && cats.has(String(m.gasto_cat_id)) && String(m.fecha) >= desde);
  }

  function suePeriodos() {
    const s = new Set(), d = new Date();
    for (let i = -1; i < 13; i++) s.add(ymDe(new Date(d.getFullYear(), d.getMonth() - i, 1)));
    C2.sue.liq.forEach(l => { if (l.periodo) s.add(l.periodo); });
    return [...s].sort().reverse();
  }
  const sueOpts = (lista, sel, vacio, act) => (vacio ? `<option value="">${vacio}</option>` : '') + lista.filter(x => (act ? x[act] : true) || String(x.id) === String(sel))
    .map(x => `<option value="${x.id}"${String(x.id) === String(sel) ? ' selected' : ''}>${sueEsc(x.nombre)}${x.cuit ? ' · ' + sueEsc(x.cuit) : ''}${act && !x[act] ? ' (inactivo)' : ''}</option>`).join('');

  C2.sueFiltrar = function (k, v) { C2.sueF[k] = v; C2.render(); };
  C2.sueAbrir = function (emplId, liqId) { C2.sueEmpl = emplId; C2.sueLiqSel = liqId || null; C2.render(); try { document.getElementById('v-contabilidad2').scrollIntoView({ block: 'start' }); } catch (e) {} };
  C2.sueVolver = function () { C2.sueEmpl = null; C2.sueLiqSel = null; C2.render(); };

  function vistaSueldos() {
    const S = C2.sue, w = C2.puedeEscribir() && S.ok && C2.caja.ok;
    const head = `${kicker()}<div class="c2-h1">Sueldos</div>
      <div class="c2-sub">Liquidaciones y pagos por período. Cargar una liquidación registra los datos del estudio contable: no calcula el sueldo ni hace una transferencia.${C2.puedeEscribir() ? '' : SOLO_LECT}</div>`;
    if (S.err === 'faltaSQL' || (S.ok && !sueColMov())) return head + avisoSQL('Sueldos', 'c2_sueldos.sql');
    if (S.err) return head + avisoCarga('Sueldos', S.err);
    if (!C2.caja.ok) return head + aviso('Caja y bancos no está disponible', 'Esta sección necesita Caja y bancos. Probá con 🔄 Actualizar datos.');
    if (C2.sueEmpl) return vistaSueldoEmpleado(C2.sueEmpl, w);
    const tabs = `<div class="c2-tabs"><button class="${C2.sueTab === 'liquidaciones' ? 'on' : ''}" onclick="C2.sueTab='liquidaciones';C2.render()">Liquidaciones</button><button class="${C2.sueTab === 'empleados' ? 'on' : ''}" onclick="C2.sueTab='empleados';C2.render()">Empleados, empresas y centros</button></div>`;
    return head + tabs + (C2.sueTab === 'empleados' ? vistaSueldosAbm(w) : vistaSueldosLiq(w));
  }

  // v3.9.214: faltas, días sin goce y llegadas tarde del mes (no descuenta nada: el descuento lo decide el dueño)
  function sueAvisoAus(per) {
    if (!C2.aus || !C2.aus.ok) return '';
    const L = C2.aus.items.filter(a => String(a.desde).slice(0, 7) <= per && String(a.hasta).slice(0, 7) >= per && (!a.con_goce || a.tipo === 'falta_sin_aviso' || a.tipo === 'tarde'));
    if (!L.length) return '';
    const por = {}; L.forEach(a => { (por[a.empleado_id] = por[a.empleado_id] || []).push(a); });
    const ver = C2.puedeSeccion('empleados');
    const lin = Object.keys(por).map(id => { const e = sEmpl(id), A = por[id], cnt = {}; A.forEach(a => { cnt[a.tipo] = (cnt[a.tipo] || []).concat(a); });
      const det = Object.keys(cnt).map(k => { const t = ausT(k); return t[1].toLowerCase() + ': ' + (k === 'tarde' ? cnt[k].length + ' (' + cnt[k].reduce((s, a) => s + (num(a.minutos) || 0), 0) + ' min)' : cnt[k].reduce((s, a) => s + (num(a.dias) || 0), 0) + ' día' + (cnt[k].reduce((s, a) => s + (num(a.dias) || 0), 0) === 1 ? '' : 's')); }).join(' · ');
      const n = e ? esc(e.nombre) : 'Empleado ' + esc(id);
      return `<div>• ${ver ? `<a href="#" onclick="C2.empId=${Number(id)};C2.empFTab='vac';C2.ir('empleados');return false"><b>${n}</b></a>` : `<b>${n}</b>`}: ${esc(det)}</div>`; }).join('');
    return `<div class="c2-note" style="background:var(--c2-pend-bg);margin-bottom:12px">🩺 En ${nomMes(per)} hubo ausencias que pueden afectar el sueldo:${lin}<div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:4px">El sistema no descuenta nada: el descuento lo decidís vos al cargar la liquidación.</div></div>`;
  }
  function vistaSueldosLiq(w) {
    const S = C2.sue, f = C2.sueF;
    if (!f.periodo) f.periodo = hoy().slice(0, 7);   // v3.9.254: arranca en el mes actual (antes el anterior, que suele no tener liquidaciones)
    const M = sueldosMes(f.periodo, f);
    const lista = M.lista.filter(x => !f.estado || (f.estado === 'revision' ? x.revision : x.estado === f.estado))
      .sort((a, b) => sueNom(a).localeCompare(sueNom(b)) || a.l.id - b.l.id);
    const s = k => lista.reduce((a, x) => a + (x[k] || 0), 0);
    const kCosto = s('costo'), kNeto = s('n'), kPag = s('pag'), kSaldo = lista.reduce((a, x) => a + Math.max(x.saldo || 0, 0), 0);
    const rev = lista.filter(x => x.revision).length;
    const dobles = sueGastosDobles();
    const filas = lista.map(x => `<tr class="click" onclick="C2.sueAbrir(${x.l.empleado_id},${x.l.id})">
        <td style="font-weight:700">${sueEsc(sueNom(x))}${x.l.tipo && x.l.tipo !== 'mensual' ? ` <span class="c2-b gy">${sueTipo(x.l.tipo)}${x.l.dias ? ' · ' + x.l.dias + ' días' : ''}</span>` : ''}</td>
        <td>${sueEsc((sCen(x.l.centro_id) || {}).nombre || (x.empl && sueRepTxt(x.empl)) || '—')}</td>
        <td class="n">${x.n === null ? '<span class="c2-f">falta</span>' : $c(x.n)}</td><td class="n">${$c(x.pag)}</td>
        <td class="n" style="font-weight:700">${x.saldo === null ? '—' : $c(Math.max(x.saldo, 0))}</td><td>${sueBadge(x)}</td></tr>`).join('');
    const sel = (k, opts, ph) => `<select onchange="C2.sueFiltrar('${k}',this.value)">${ph}${opts}</select>`;
    return `<div class="c2-fil">
        ${sel('periodo', suePeriodos().map(p => `<option value="${p}"${p === f.periodo ? ' selected' : ''}>${nomMes(p)}${C2.mesCerrado(p + '-01') ? ' 🔒' : ''}</option>`).join(''), '')}
        ${sel('empresa', sueOpts(S.emp, f.empresa, ''), '<option value="">Todas las empresas / CUIT</option>')}
        ${sel('centro', sueOpts(S.cen, f.centro, ''), '<option value="">Todos los centros de costo</option>')}
        <select onchange="C2.sueFiltrar('estado',this.value)">${[['', 'Todos los estados'], ['pendiente', 'Pendiente'], ['parcial', 'Parcial'], ['pagado', 'Pagado'], ['revision', 'Para revisar']].map(([v, t]) => `<option value="${v}"${f.estado === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
        ${w ? `<span style="margin-left:auto;display:flex;gap:8px"><button class="c2-btn" onclick="C2.sueAbrirLiq(null,null)">+ Cargar liquidación del estudio</button><button class="c2-btn pri" onclick="C2.suePagoRapido()">💸 Pagar sueldo / quincena / vacaciones</button></span>` : ''}
      </div>
      <div class="c2-kpis" style="grid-template-columns:repeat(4,1fr)">
        <div class="c2-kpi"><div class="l">Costo empresa</div><div class="v">${$c(kCosto)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">haberes + cargas · gasto del mes</div></div>
        <div class="c2-kpi"><div class="l">Neto liquidado</div><div class="v">${$c(kNeto)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">lo que corresponde al personal</div></div>
        <div class="c2-kpi"><div class="l">Pagado a empleados</div><div class="v pos">${$c(kPag)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">de estas liquidaciones</div></div>
        <div class="c2-kpi"><div class="l">Saldo a empleados</div><div class="v ${kSaldo > 0.5 ? 'neg' : ''}">${$c(kSaldo)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">lo que falta pagarles</div></div>
      </div>
      ${sueAvisoAus(f.periodo)}
      ${rev ? `<div class="c2-note" style="background:var(--c2-neg-bg);margin-bottom:12px">⚠️ ${rev} liquidación${rev !== 1 ? 'es' : ''} para revisar: falta algún importe validado por el estudio. El costo empresa puede estar incompleto.</div>` : ''}
      ${dobles.length ? `<div class="c2-note" style="background:var(--c2-pend-bg);margin-bottom:12px">⚠️ Hay ${dobles.length} gasto${dobles.length !== 1 ? 's' : ''} con categoría de sueldos (${$c(dobles.reduce((a, m) => a + (num(m.monto) || 0), 0))}) desde que empezaste a cargar liquidaciones. Si son pagos de sueldos ya cargados acá, se cuentan dos veces en el Resultado: abrí la liquidación y usá <b>🔗 Vincular movimiento de Caja</b>.</div>` : ''}
      ${sueAPagarMes(f, w)}
      <div class="c2-card"><h3>Liquidaciones del período</h3><div class="c2-sub">${nomMes(f.periodo)} · tocá una fila para ver liquidaciones, pagos y comprobantes del empleado</div>
        <div style="overflow-x:auto;margin-top:10px">${lista.length ? `<table class="c2-t"><thead><tr><th>Empleado</th><th>Centro de costo</th><th class="n">Neto</th><th class="n">Pagado</th><th class="n">Saldo</th><th>Estado</th></tr></thead><tbody>${filas}
          <tr class="tot"><td colspan="2">Total (${lista.length})</td><td class="n">${$c(kNeto)}</td><td class="n">${$c(kPag)}</td><td class="n">${$c(kSaldo)}</td><td></td></tr></tbody></table>`
        : `<div class="c2-empty">Sin liquidaciones${f.estado || f.empresa || f.centro ? ' con estos filtros' : ' cargadas para ' + nomMes(f.periodo)}.${w && !S.empl.length ? `<br><br><button class="c2-btn pri" onclick="C2.sueTab='empleados';C2.render()">Primero cargá los empleados</button>` : ''}</div>`}</div></div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm)">El costo de cada sueldo va al Resultado del mes trabajado. Los pagos salen de Caja en la fecha en que se hacen. El saldo de esta tabla es solo con el personal: aportes y contribuciones se revisan aparte, con el respaldo y el vencimiento que confirma el estudio.</div>`;
  }

  function vistaSueldoEmpleado(id, w) {
    const S = C2.sue, e = sEmpl(id);
    const volver = `<div class="c2-kick"><a href="#" onclick="C2.sueVolver();return false" style="color:inherit">← Sueldos</a></div>`;
    if (!e) return volver + '<div class="c2-card c2-empty">No se encontró el empleado.</div>';
    const liqs = S.liq.filter(l => String(l.empleado_id) === String(id)).sort((a, b) => (a.anulado - b.anulado) || String(b.periodo).localeCompare(String(a.periodo)) || b.id - a.id).map(liqCalc);
    const act = liqs.filter(x => !x.l.anulado);
    const tot = k => act.reduce((a, x) => a + (x[k] || 0), 0);
    const saldoT = act.reduce((a, x) => a + Math.max(x.saldo || 0, 0), 0);
    const emp = sEmp(e.empresa_id), cen = sCen(e.centro_id);
    const verAdj = p => p ? `<a data-dl="1" href="#" onclick="C2.sueVerAdj('${sueEsc(p)}');return false">📎 ver archivo</a>` : '';
    const card = x => {
      const l = x.l, cerrado = C2.mesCerrado(l.periodo + '-01');
      const pagos = C2.caja.movs.filter(m => m.sueldo_liq_id && String(m.sueldo_liq_id) === String(l.id)).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || a.id - b.id);
      const dato = (t, v, extra) => `<div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${t}</div><div style="font-weight:800;font-size:var(--c2-fs-lg)">${v === null ? '<span class="c2-b re">falta</span>' : $c(v)}</div>${extra || ''}</div>`;
      const filasP = pagos.map(m => `<tr${m.anulado ? ` style="opacity:.5;text-decoration:line-through" title="Anulado por ${sueEsc(m.anulado_por || '—')}: ${sueEsc(m.motivo_anulacion || '')}"` : ''}>
          <td>${fD(m.fecha)}</td><td>${sueEsc((cuenta(m.cuenta_id) || {}).nombre || '—')}</td><td>${sueEsc(m.medio || '')}</td>
          <td>${sueEsc(m.comprobante || '')} ${verAdj(m.adjunto)}</td><td class="n" style="font-weight:700">${$c(num(m.monto))}</td>
          <td style="white-space:nowrap;text-align:right"><a href="#" onclick="C2.verMov(${m.id});return false">ver en caja ›</a>${w && !m.anulado && !C2.mesCerrado(m.fecha) ? ` <button class="c2-btn" style="padding:2px 8px;font-size:var(--c2-fs-sm);color:var(--c2-neg);border-color:var(--c2-neg-line)" onclick="C2.abrirAnular('${m.id}')">Anular</button>` : ''}</td></tr>`).join('');
      const sel = String(C2.sueLiqSel) === String(l.id);
      return `<div class="c2-card" id="sue-liq-${l.id}" style="${sel ? 'border-color:var(--c2-acc);' : ''}${l.anulado ? 'opacity:.6' : ''}">
        <div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-start">
          <div><h3>${nomMes(l.periodo)} · ${sueTipo(l.tipo)}${l.dias ? ' · ' + l.dias + ' días' : ''} ${cerrado ? '<span class="c2-b gy">🔒 mes cerrado</span>' : ''}</h3>
            <div class="c2-sub">${sueEsc((sEmp(l.empresa_id) || {}).nombre || 'Sin empresa')}${sEmp(l.empresa_id) && sEmp(l.empresa_id).cuit ? ' · CUIT ' + sueEsc(sEmp(l.empresa_id).cuit) : ''} · ${sueEsc((sCen(l.centro_id) || {}).nombre || 'sin centro de costo')}</div></div>
          <div>${sueBadge(x)}</div></div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin:12px 0">
          ${dato('Haberes totales', x.h)}${dato('Descuentos del empleado', x.d)}${dato('Neto a pagar', x.n)}${dato('Cargas de la empresa', x.c)}
          ${dato('Costo empresa', x.costo, x.h === null || x.c === null ? '<div class="c2-f" style="font-size:var(--c2-fs-xs);color:var(--c2-neg)">incompleto</div>' : '')}
          ${dato('Pagado', x.pag)}${dato('Saldo', x.saldo === null ? null : Math.max(x.saldo, 0))}
        </div>
        ${l.referencia || l.adjunto || l.observaciones ? `<div style="font-size:var(--c2-fs);margin-bottom:8px">${l.referencia ? 'Respaldo: <b>' + sueEsc(l.referencia) + '</b> ' : ''}${verAdj(l.adjunto)}${l.observaciones ? `<div class="c2-sub" style="margin-top:4px">${sueEsc(l.observaciones)}</div>` : ''}</div>` : ''}
        ${l.anulado ? `<div class="c2-note" style="background:#f1f5f9">Anulada por ${sueEsc(l.anulado_por || '—')} el ${fD(String(l.anulado_at || '').slice(0, 10))}: ${sueEsc(l.motivo_anulacion || '')}</div>` : ''}
        <div style="overflow-x:auto">${pagos.length ? `<table class="c2-t" style="min-width:640px"><thead><tr><th>Fecha real</th><th>Cuenta</th><th>Medio</th><th>Comprobante</th><th class="n">Monto</th><th></th></tr></thead><tbody>${filasP}</tbody></table>` : (l.anulado ? '' : '<div class="c2-sub">Todavía no hay pagos registrados.</div>')}</div>
        ${w && !l.anulado ? `<div class="c2-fil" style="margin-bottom:0">
          ${x.n !== null && x.saldo > 0.5 ? `<button class="c2-btn pri" onclick="C2.sueAbrirPago(${l.id})">💸 Registrar pago</button><button class="c2-btn" onclick="C2.sueAbrirVincular(${l.id})">🔗 Vincular movimiento de Caja</button>` : ''}
          ${cerrado ? '' : `<button class="c2-btn" onclick="C2.sueAbrirLiq(${l.id})">✏️ Editar</button>${pagosLiq(l.id).length ? '' : `<button class="c2-btn" style="color:var(--c2-neg);border-color:var(--c2-neg-line)" onclick="C2.sueAbrirAnularLiq(${l.id})">Anular liquidación</button>`}`}
        </div>` : ''}
        <div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:8px">Cargada por ${sueEsc(l.creado_por || '—')}${l.created_at ? ' el ' + fD(String(l.created_at).slice(0, 10)) : ''}${l.modificado_por ? ` · modificada por ${sueEsc(l.modificado_por)} el ${fD(String(l.modificado_at || '').slice(0, 10))}` : ''}</div>
      </div>`;
    };
    if (C2.sueLiqSel) setTimeout(() => { const t = document.getElementById('sue-liq-' + C2.sueLiqSel); if (t) t.scrollIntoView({ block: 'center' }); }, 60);
    return volver + `<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-end">
        <div><div class="c2-h1">${sueEsc(e.nombre)} ${e.activo ? '' : '<span class="c2-b gy" style="font-size:var(--c2-fs-sm);vertical-align:middle">inactivo</span>'}</div>
        <div class="c2-sub">${e.cuil ? 'CUIL ' + sueEsc(e.cuil) + ' · ' : ''}${sueEsc(emp ? emp.nombre : 'sin empresa')} · ${sueEsc(cen ? cen.nombre : 'sin centro de costo')}${num(e.sueldo) ? ` · sueldo <b>${$c(num(e.sueldo))}</b> (quincena ${$c(num(e.sueldo) / 2)})` : ''}${e.fecha_ingreso ? ` · ingresó ${fD(e.fecha_ingreso)}${vacDiasLey(e) && vacDiasLey(e).dias ? ' · vacaciones ' + vacDiasLey(e).dias + ' días' : ''}` : ''}</div></div>
        ${w ? `<div style="display:flex;gap:8px"><button class="c2-btn" onclick="C2.sueAbm('empl',${e.id})">Editar empleado</button><button class="c2-btn" onclick="C2.sueAbrirLiq(null,${e.id})">+ Cargar liquidación</button><button class="c2-btn pri" onclick="C2.suePagoRapido(${e.id})">💸 Pagar sueldo</button></div>` : ''}
      </div>
      <div class="c2-kpis" style="grid-template-columns:repeat(3,1fr)">
        <div class="c2-kpi"><div class="l">Neto liquidado (todas)</div><div class="v">${$c(tot('n'))}</div></div>
        <div class="c2-kpi"><div class="l">Pagado</div><div class="v pos">${$c(tot('pag'))}</div></div>
        <div class="c2-kpi"><div class="l">Saldo a pagarle</div><div class="v ${saldoT > 0.5 ? 'neg' : ''}">${$c(saldoT)}</div></div>
      </div>
      ${liqs.length ? liqs.map(card).join('') : '<div class="c2-card c2-empty">Todavía no tiene liquidaciones.</div>'}`;
  }

  function vistaSueldosAbm(w) {
    const S = C2.sue;
    const nLiq = id => S.liq.filter(l => !l.anulado && String(l.empleado_id) === String(id)).length;
    const est = a => `<span class="c2-b ${a ? 'gr' : 'gy'}">${a ? 'activo' : 'inactivo'}</span>`;
    const ed = (t, id) => w ? `<button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" onclick="event.stopPropagation();C2.sueAbm('${t}',${id})">Editar</button>` : '';
    const cab = (t, sub, tipo, btn) => `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><div><h3>${t}</h3><div class="c2-sub">${sub}</div></div>${w ? `<button class="c2-btn pri" onclick="C2.sueAbm('${tipo}')">${btn}</button>` : ''}</div>`;
    return `<div class="c2-card">${cab('Empleados', 'Cada empleado tiene una empresa (CUIT empleador), un centro de costo y el sueldo que cobra por mes (se usa para calcular quincenas y vacaciones). Tocá el nombre para ver sus liquidaciones.', 'empl', '+ Nuevo empleado')}
        <div style="overflow-x:auto;margin-top:10px">${S.empl.length ? `<table class="c2-t"><thead><tr><th>Empleado</th><th>CUIL</th><th>Empresa</th><th>Centro de costo</th><th class="n">Sueldo</th><th class="n">Liquidaciones</th><th>Estado</th><th></th></tr></thead><tbody>
          ${S.empl.map(e => `<tr class="click" onclick="C2.sueAbrir(${e.id})"><td style="font-weight:700">${sueEsc(e.nombre)}${e.prueba ? ' <span class="c2-b gy" title="Ficha de prueba: no cuenta en los números">🧪 prueba</span>' : ''}</td><td class="c2-f">${sueEsc(e.cuil || '—')}</td><td>${sueEsc((sEmp(e.empresa_id) || {}).nombre || '—')}</td><td>${sueEsc((sCen(e.centro_id) || {}).nombre || '—')}</td><td class="n">${num(e.sueldo) ? $c(num(e.sueldo)) : '<span class="c2-f">sin cargar</span>'}</td><td class="n">${nLiq(e.id)}</td><td>${est(e.activo)}</td><td style="text-align:right">${ed('empl', e.id)}</td></tr>`).join('')}
          ${(() => { const ac = S.empl.filter(e => e.activo && !e.prueba && num(e.sueldo)); return `<tr class="tot"><td colspan="4">Total sueldos del mes <span class="c2-f" style="font-weight:400">(${ac.length} activo${ac.length !== 1 ? 's' : ''})</span></td><td class="n">${$c(ac.reduce((t, e) => t + num(e.sueldo), 0))}</td><td colspan="3"></td></tr>`; })()}
        </tbody></table>` : '<div class="c2-empty">Todavía no hay empleados.</div>'}</div></div>
      <div class="c2-grid2" style="grid-template-columns:1fr 1fr">
        <div class="c2-card">${cab('Empresas (CUIT empleador)', 'Quién emplea y liquida.', 'emp', '+ Nueva empresa')}
          <div style="margin-top:10px">${S.emp.length ? `<table class="c2-t"><thead><tr><th>Empresa</th><th>CUIT</th><th>Estado</th><th></th></tr></thead><tbody>
            ${S.emp.map(x => `<tr><td style="font-weight:700">${sueEsc(x.nombre)}</td><td class="c2-f">${sueEsc(x.cuit || '—')}</td><td>${est(x.activa)}</td><td style="text-align:right">${ed('emp', x.id)}</td></tr>`).join('')}</tbody></table>` : '<div class="c2-empty">Sin empresas.</div>'}</div></div>
        <div class="c2-card">${cab('Centros de costo', 'Sirven para ver el área; no cambian quién emplea.', 'cen', '+ Nuevo centro')}
          <div style="margin-top:10px">${S.cen.length ? `<table class="c2-t"><thead><tr><th>Centro de costo</th><th>Estado</th><th></th></tr></thead><tbody>
            ${S.cen.map(x => `<tr><td style="font-weight:700">${sueEsc(x.nombre)}</td><td>${est(x.activo)}</td><td style="text-align:right">${ed('cen', x.id)}</td></tr>`).join('')}</tbody></table>` : '<div class="c2-empty">Sin centros de costo.</div>'}</div></div>
      </div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm)">No se borran: los que ya no se usan se pasan a inactivos (siguen apareciendo en las liquidaciones viejas).</div>`;
  }

  // ── CUIT / CUIL ──
  function cuitNorm(v) {
    const d = String(v || '').replace(/\D/g, '');
    if (!d) return { ok: true, v: '' };
    if (d.length !== 11) return { ok: false };
    const m = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
    let s = 0; for (let i = 0; i < 10; i++) s += Number(d[i]) * m[i];
    let dv = 11 - (s % 11); if (dv === 11) dv = 0; if (dv === 10) dv = 9;
    return { ok: dv === Number(d[10]), v: d.slice(0, 2) + '-' + d.slice(2, 10) + '-' + d.slice(10) };
  }

  // ── alta / edición de empleados, empresas y centros ──
  const SUE_ABM = {
    empl: { tabla: 'c2_empleados', lista: () => C2.sue.empl, t: 'empleado', act: 'activo' },
    emp: { tabla: 'c2_sueldo_empresas', lista: () => C2.sue.emp, t: 'empresa', act: 'activa' },
    cen: { tabla: 'c2_sueldo_centros', lista: () => C2.sue.cen, t: 'centro de costo', act: 'activo' }
  };
  C2.sueAbm = function (tipo, id) {
    if (!C2.puedeEscribir() || !C2.sue.ok) return;
    const A = SUE_ABM[tipo], x = id ? A.lista().find(o => String(o.id) === String(id)) : null;
    let campos = `<label style="grid-column:1/-1">Nombre${tipo === 'emp' ? ' o razón social' : ''}<input type="text" id="sue-a-nom" value="${sueEsc(x ? x.nombre : '')}" autocomplete="off" placeholder="${tipo === 'cen' ? 'Ej.: Comercializadora' : tipo === 'emp' ? 'Ej.: Golcese Group SAS' : 'Apellido y nombre'}"></label>`;
    if (tipo === 'emp') campos += `<label>CUIT<input type="text" id="sue-a-cuit" value="${sueEsc(x ? x.cuit || '' : '')}" placeholder="30-12345678-9" inputmode="numeric"></label>`;
    if (tipo === 'empl') campos += `<label>CUIL (opcional)<input type="text" id="sue-a-cuit" value="${sueEsc(x ? x.cuil || '' : '')}" placeholder="20-12345678-9" inputmode="numeric"></label>
        <label>Empresa (CUIT empleador)<select id="sue-a-emp">${sueOpts(C2.sue.emp, x ? x.empresa_id : (C2.sue.emp.filter(e => e.activa).length === 1 ? C2.sue.emp.find(e => e.activa).id : ''), '— elegí —', 'activa')}</select></label>
        <label>Centro de costo<select id="sue-a-cen">${sueOpts(C2.sue.cen, x ? x.centro_id : '', '— sin centro —', 'activo')}</select></label>
        ${sueRapOk() ? `<label>Sueldo por mes (lo que cobra)<input type="text" inputmode="decimal" id="sue-a-sueldo" value="${x && num(x.sueldo) ? montoTxt(x.sueldo) : ''}" placeholder="$ 0"><span class="c2-f" style="font-size:var(--c2-fs-xs);font-weight:400">quincena = sueldo ÷ 2 · día de vacaciones = sueldo ÷ 25</span></label>
        <label>Fecha de ingreso<input type="date" id="sue-a-ing" value="${sueEsc(x && x.fecha_ingreso ? String(x.fecha_ingreso).slice(0, 10) : '')}" max="${hoy()}"><span class="c2-f" style="font-size:var(--c2-fs-xs);font-weight:400">para saber cuántos días de vacaciones le tocan</span></label>` : ''}
        <label style="grid-column:1/-1">Observaciones (opcional)<input type="text" id="sue-a-obs" value="${sueEsc(x ? x.observaciones || '' : '')}"></label>`;
    if (x) campos += `<label class="c2m-chk" style="grid-column:1/-1"><input type="checkbox" id="sue-a-act"${x[A.act] ? ' checked' : ''}> Activo${tipo === 'emp' ? 'a' : ''}</label>`;
    C2.modal((x ? 'Editar ' : 'Nuevo ') + A.t, `<div class="c2m-g">${campos}</div>${tipo === 'empl' && !C2.sue.emp.length ? '<div class="c2-f" style="margin-top:8px">Todavía no cargaste empresas: podés guardar el empleado y elegirla después.</div>' : ''}`,
      `<button class="c2-btn pri" onclick="C2.sueGuardarAbm('${tipo}',${x ? x.id : 'null'})">Guardar</button>`);
  };
  C2.sueGuardarAbm = async function (tipo, id) {
    const A = SUE_ABM[tipo], nom = String(val('sue-a-nom') || '').trim().replace(/\s+/g, ' ');
    if (nom.length < 2) return mErr('Escribí el nombre');
    if (tipo === 'empl') { const m = emplNomChequeo(nom, id); if (m) return mErr(m); }   // v3.9.233
    if (A.lista().some(o => String(o.id) !== String(id) && o.nombre.trim().toLowerCase() === nom.toLowerCase())) return mErr('Ya hay un' + (tipo === 'emp' ? 'a' : '') + ' ' + A.t + ' con ese nombre');
    const row = { nombre: nom };
    if (tipo === 'emp' || tipo === 'empl') {
      const c = cuitNorm(val('sue-a-cuit'));
      if (!c.ok) return mErr((tipo === 'emp' ? 'CUIT' : 'CUIL') + ' inválido: tienen que ser 11 números y el último tiene que ser el dígito verificador');
      if (tipo === 'emp' && !c.v) return mErr('Poné el CUIT');
      if (tipo === 'emp') row.cuit = c.v; else row.cuil = c.v || null;
      if (c.v && A.lista().some(o => String(o.id) !== String(id) && (o.cuit || o.cuil) === c.v)) return mErr('Ese ' + (tipo === 'emp' ? 'CUIT' : 'CUIL') + ' ya está cargado');
    }
    if (tipo === 'empl') { row.empresa_id = val('sue-a-emp') ? Number(val('sue-a-emp')) : null; row.centro_id = val('sue-a-cen') ? Number(val('sue-a-cen')) : null; row.observaciones = String(val('sue-a-obs') || '').trim() || null;
      { const ex = id ? sEmpl(id) : null; if (C2.sue.empl.some(o => 'centros' in o) && (!ex || String(ex.centro_id || '') !== String(row.centro_id || ''))) row.centros = row.centro_id ? [{ c: row.centro_id, p: 100 }] : null; } }   // v3.9.254
    if (tipo === 'empl' && sueRapOk()) {   // v3.9.121
      const t = String(val('sue-a-sueldo') || '').trim(), v = t ? numIn(t) : null;
      if (t && (v === null || v < 0)) return mErr('El sueldo no es válido');
      row.sueldo = v; row.fecha_ingreso = val('sue-a-ing') || null;
      if (row.fecha_ingreso && row.fecha_ingreso > hoy()) return mErr('La fecha de ingreso no puede ser futura');
    }
    if (id) row[A.act] = !!val('sue-a-act');
    bloquear(true); mErr('');
    const ant = id ? A.lista().find(o => String(o.id) === String(id)) : null;
    const res = id ? await SB.from(A.tabla).update(row).eq('id', id).select() : await SB.from(A.tabla).insert({ ...row, creado_por: quien() }).select().single();
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') {
      if (ant) { const cambios = Object.keys(row).filter(k => String(ant[k] ?? '') !== String(row[k] ?? '')).map(k => ({ campo: k, ant: ant[k] ?? null, nuevo: row[k] })); if (cambios.length) registrarHistorial(A.tabla, id, cambios); }
      else registrarHistorial(A.tabla, res.data.id, [{ campo: 'alta', ant: null, nuevo: nom }]);
    }
    C2.cerrarModal(); toast(A.t.charAt(0).toUpperCase() + A.t.slice(1) + ' guardad' + (tipo === 'empl' ? 'o' : 'a') + ' ✓', 'ok');
    await cargarSueldos(); C2.render();
  };

  // ── archivos (Storage, bucket "sueldos") ──
  async function sueSubir(inputId, carpeta) {
    const inp = document.getElementById(inputId);
    const file = inp && inp.files && inp.files[0];
    if (!file) return null;
    if (file.size > 10 * 1024 * 1024) throw new Error('el archivo pesa más de 10 MB');
    const limpio = file.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w.\-]+/g, '_').slice(-80);
    const path = carpeta + '/' + Date.now() + '_' + limpio;
    const r = await SB.storage.from(SUE_BUCKET).upload(path, file, { upsert: false, contentType: file.type || undefined });
    if (r.error) throw r.error;
    return path;
  }
  const sueArchivoOk = inputId => { const i = document.getElementById(inputId); const f = i && i.files && i.files[0]; return !f || f.size <= 10 * 1024 * 1024; };
  C2.sueVerAdj = async function (path) {
  if (typeof soloAdminDescarga === 'function' && !soloAdminDescarga()) return;   // v3.9.253: solo el administrador descarga
    const win = window.open('', '_blank');
    const r = await SB.storage.from(SUE_BUCKET).createSignedUrl(path, 600);
    if (r.error || !r.data) { if (win) win.close(); toast('No se pudo abrir el archivo: ' + ((r.error && r.error.message) || 'sin respuesta'), 'er'); return; }
    if (win) win.location = r.data.signedUrl; else window.location.href = r.data.signedUrl;
  };

  // ── cargar / editar liquidación ──
  C2.sueAbrirLiq = function (id, emplId) {
    if (!C2.puedeEscribir() || !C2.sue.ok) return;
    const S = C2.sue, l = id ? sLiq(id) : null;
    if (id && (!l || l.anulado)) { toast('Esa liquidación ya no se puede editar', 'warn'); return; }
    if (l && C2.mesCerrado(l.periodo + '-01')) { toast(msgCerrado(l.periodo + '-01'), 'warn'); return; }
    if (!l && !S.empl.some(e => e.activo)) { toast('Primero cargá los empleados', 'warn'); C2.sueEmpl = null; C2.sueTab = 'empleados'; C2.render(); return; }
    const eSel = l ? l.empleado_id : (emplId || '');
    const e0 = sEmpl(eSel);
    const per = l ? l.periodo : (C2.sueF.periodo || mesAnterior(hoy().slice(0, 7)));
    const mt = v => v === null || v === undefined || v === '' ? '' : montoTxt(v);
    C2.modal(l ? '✏️ Editar liquidación' : '➕ Cargar liquidación', `<div class="c2m-g">
        <label style="grid-column:1/-1">Empleado<select id="sue-l-empl" onchange="C2._sueEmplDef(this.value)">${sueOpts(S.empl, eSel, '— elegí —', 'activo')}</select></label>
        <label>Período trabajado<input type="month" id="sue-l-per" value="${per}" max="${hoy().slice(0, 7)}"></label>
        <label>Tipo<select id="sue-l-tipo">${SUE_TIPOS.map(([v, t]) => `<option value="${v}"${(l ? l.tipo : 'mensual') === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>CUIT empleador<select id="sue-l-emp">${sueOpts(S.emp, l ? l.empresa_id : (e0 ? e0.empresa_id : ''), '— seleccioná el que corresponda —', 'activa')}</select></label>
        <label>Centro de costo<select id="sue-l-cen">${sueOpts(S.cen, l ? l.centro_id : (e0 ? e0.centro_id : ''), '— sin centro —', 'activo')}</select></label>
        <label>Haberes totales<input type="text" inputmode="decimal" id="sue-l-hab" value="${mt(l && l.haberes)}" placeholder="0" oninput="C2._sueNeto()"></label>
        <label>Descuentos del empleado<input type="text" inputmode="decimal" id="sue-l-desc" value="${mt(l && l.descuentos)}" placeholder="0" oninput="C2._sueNeto()"></label>
        <label>Neto a pagar<input type="text" inputmode="decimal" id="sue-l-neto" value="${mt(l && l.neto)}" placeholder="haberes − descuentos" oninput="this.dataset.manual=this.value?'1':''"${l && l.neto !== null ? ' data-manual="1"' : ''}></label>
        <label>Cargas a cargo de la empresa<input type="text" inputmode="decimal" id="sue-l-cargas" value="${mt(l && l.cargas)}" placeholder="0" oninput="C2._sueNeto()"></label>
        <div style="grid-column:1/-1;font-size:var(--c2-fs)" id="sue-l-costo"></div>
        <label>Respaldo / referencia (opcional)<input type="text" id="sue-l-ref" value="${sueEsc(l ? l.referencia || '' : '')}" placeholder="Ej.: recibo 0012, mail del estudio 03/12"></label>
        <label>Adjuntar liquidación (PDF o foto, opcional)<input type="file" id="sue-l-file" accept=".pdf,image/*">${l && l.adjunto ? '<span class="c2-f" style="font-size:var(--c2-fs-xs)">ya tiene un archivo: si subís otro, lo reemplaza</span>' : ''}</label>
        <label style="grid-column:1/-1">Observaciones (opcional)<input type="text" id="sue-l-obs" value="${sueEsc(l ? l.observaciones || '' : '')}"></label>
        <label class="c2m-chk" style="grid-column:1/-1"><input type="checkbox" id="sue-l-rev"${l && l.revision === 'pendiente' ? ' checked' : ''}> Dejar pendiente de revisión</label>
      </div>
      <div class="c2-f" style="margin-top:8px">Copiá los importes de la liquidación validada por el estudio contable. Si falta un importe, dejalo vacío (queda para revisar): no lo reemplaces por cero.</div>`,
      `<button class="c2-btn pri" onclick="C2.sueGuardarLiq(${l ? l.id : 'null'})">Guardar</button>`);
    C2._sueNeto();
  };
  C2._sueEmplDef = function (id) {
    const e = sEmpl(id); if (!e) return;
    const se = document.getElementById('sue-l-emp'), sc = document.getElementById('sue-l-cen');
    if (se && e.empresa_id) se.value = String(e.empresa_id);
    if (sc) sc.value = e.centro_id ? String(e.centro_id) : '';
  };
  C2._sueNeto = function () {
    const h = numIn(val('sue-l-hab')), d = numIn(val('sue-l-desc')), c = numIn(val('sue-l-cargas'));
    const n = document.getElementById('sue-l-neto');
    if (n && !n.dataset.manual && h !== null && d !== null) n.value = montoTxt(Math.round((h - d) * 100) / 100);
    const o = document.getElementById('sue-l-costo');
    if (o) o.innerHTML = h === null && c === null ? '' : `Costo empresa: <b>${$c((h || 0) + (c || 0))}</b> <span class="c2-f">(haberes + cargas${h === null || c === null ? ' · incompleto' : ''})</span>`;
  };
  C2.sueGuardarLiq = async function (id) {
    const S = C2.sue, ant = id ? sLiq(id) : null;
    const empl = val('sue-l-empl'), per = String(val('sue-l-per') || ''), tipo = val('sue-l-tipo'), empresa = val('sue-l-emp'), centro = val('sue-l-cen');
    const h = numIn(val('sue-l-hab')), d = numIn(val('sue-l-desc')), c = numIn(val('sue-l-cargas'));
    let n = numIn(val('sue-l-neto'));
    if (!empl) return mErr('Elegí el empleado');
    if (!/^\d{4}-\d{2}$/.test(per)) return mErr('Poné el período trabajado (mes y año)');
    if (per > hoy().slice(0, 7)) return mErr('El período no puede ser un mes que todavía no empezó');
    if (C2.mesCerrado(per + '-01')) return mErr(msgCerrado(per + '-01'));
    if (!empresa) return mErr('Seleccioná el CUIT empleador');
    if ([h, d, n, c].some(v => v !== null && v < 0)) return mErr('Los importes no pueden ser negativos');
    if (n === null && h !== null && d !== null) n = Math.round((h - d) * 100) / 100;
    if (h !== null && d !== null && n !== null && Math.abs(h - d - n) > 1) return mErr(`El neto no coincide: haberes − descuentos = ${$c(h - d)}. Revisá los importes del estudio.`);
    if (n !== null && n <= 0) return mErr('El neto a pagar tiene que ser mayor a cero');
    if (h === null && n === null) return mErr('Cargá al menos los haberes o el neto');
    if (tipo !== 'otro' && S.liq.some(l => !l.anulado && String(l.id) !== String(id) && String(l.empleado_id) === String(empl) && l.periodo === per && l.tipo === tipo)) return mErr(`Ese empleado ya tiene una liquidación ${sueTipo(tipo).toLowerCase()} de ${nomMes(per)}. Abrila desde la lista para editarla.`);
    { const ch = sueChoque(empl, per, tipo, id); if (ch) return mErr(ch); }   // v3.9.121
    if (id) { const pag = pagosLiq(id).reduce((a, m) => a + (num(m.monto) || 0), 0); if (pag > 0.5 && (n === null || n + 0.5 < pag)) return mErr(`Ya tiene pagos por ${$c(pag)}: el neto no puede quedar por debajo de eso.`); if (pag > 0.5 && String(ant.empleado_id) !== String(empl)) return mErr('Ya tiene pagos: no se puede cambiar el empleado. Anulá los pagos primero.'); }
    if (!sueArchivoOk('sue-l-file')) return mErr('El archivo pesa más de 10 MB');
    const incompleto = [h, d, n, c].some(v => v === null);
    const row = { empleado_id: Number(empl), periodo: per, tipo, empresa_id: Number(empresa), centro_id: centro ? Number(centro) : null, haberes: h, descuentos: d, neto: n, cargas: c,
      revision: val('sue-l-rev') || incompleto ? 'pendiente' : 'ok', referencia: String(val('sue-l-ref') || '').trim() || null, observaciones: String(val('sue-l-obs') || '').trim() || null };
    bloquear(true); mErr('');
    try {
      let liqId = id;
      if (id) {
        const cambios = Object.keys(row).filter(k => (typeof row[k] === 'number' ? num(ant[k]) !== row[k] : String(ant[k] ?? '') !== String(row[k] ?? ''))).map(k => ({ campo: 'sueldo · ' + k, ant: ant[k] ?? null, nuevo: row[k] }));
        const tieneArch = document.getElementById('sue-l-file') && document.getElementById('sue-l-file').files.length;
        if (!cambios.length && !tieneArch) { C2.cerrarModal(); return; }
        if (cambios.length) {
          const r = await SB.from('c2_sueldo_liq').update({ ...row, modificado_por: quien(), modificado_at: new Date().toISOString() }).eq('id', id).eq('anulado', false).select();
          if (r.error) throw r.error;
          if (!(r.data || []).length) throw new Error('no se pudo modificar');
          if (typeof registrarHistorial === 'function') registrarHistorial('c2_sueldo_liq', id, cambios);
        }
      } else {
        const r = await SB.from('c2_sueldo_liq').insert({ ...row, creado_por: quien() }).select().single();
        if (r.error) throw r.error;
        liqId = r.data.id;
        if (typeof registrarHistorial === 'function') registrarHistorial('c2_sueldo_liq', liqId, [{ campo: 'alta', ant: null, nuevo: (sEmpl(empl) || {}).nombre + ' · ' + per + ' · neto ' + (n ?? '—') }]);
      }
      let avisoArch = '';
      try { const p = await sueSubir('sue-l-file', 'liq/' + liqId); if (p) { const r2 = await SB.from('c2_sueldo_liq').update({ adjunto: p }).eq('id', liqId); if (r2.error) throw r2.error; } }
      catch (err) { avisoArch = ' (el archivo NO se pudo subir: ' + (err.message || err) + ')'; }
      C2.cerrarModal();
      toast((id ? 'Liquidación modificada' : 'Liquidación cargada') + (row.revision === 'pendiente' ? ' · queda para revisar' : '') + ' ✓' + avisoArch, avisoArch ? 'warn' : 'ok');
      C2.sueF.periodo = per;
      await cargarSueldos();
      if (C2.sueEmpl || !id) { C2.sueEmpl = Number(empl); C2.sueLiqSel = liqId; }
      C2.render();
    } catch (err) { bloquear(false); mErr('Error: ' + errTxt(err)); }
  };

  C2.sueAbrirAnularLiq = function (id) {
    if (!C2.puedeEscribir()) return;
    const l = sLiq(id); if (!l || l.anulado) return;
    if (C2.mesCerrado(l.periodo + '-01')) { toast(msgCerrado(l.periodo + '-01'), 'warn'); return; }
    if (pagosLiq(id).length) { toast('Tiene pagos registrados: anulá los pagos primero', 'warn'); return; }
    C2.modal('Anular liquidación', `<div style="font-size:var(--c2-fs);margin-bottom:10px">${sueEsc((sEmpl(l.empleado_id) || {}).nombre || '—')} · ${nomMes(l.periodo)} · ${sueTipo(l.tipo)} · neto <b>${l.neto === null ? '—' : $c(num(l.neto))}</b></div>
      <label class="c2m-l">Motivo (obligatorio)<input type="text" id="sue-an-mot" placeholder="Ej.: cargada dos veces"></label>`,
      `<button class="c2-btn" style="background:var(--c2-neg);border-color:var(--c2-neg);color:#fff" onclick="C2.sueConfirmarAnularLiq(${id})">Anular</button>`);
  };
  C2.sueConfirmarAnularLiq = async function (id) {
    const mot = String(val('sue-an-mot') || '').trim();
    if (mot.length < 3) return mErr('Escribí el motivo');
    bloquear(true); mErr('');
    const r = await SB.from('c2_sueldo_liq').update({ anulado: true, anulado_por: quien(), anulado_at: new Date().toISOString(), motivo_anulacion: mot }).eq('id', id).eq('anulado', false);
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_sueldo_liq', id, [{ campo: 'anulado', ant: 'false', nuevo: 'true · ' + mot }]);
    C2.cerrarModal(); toast('Liquidación anulada', 'ok');
    await cargarSueldos(); C2.render();
  };

  // ── registrar pago (egreso en Caja vinculado a la liquidación) ──
  C2.sueAbrirPago = function (liqId) {
    if (!C2.puedeEscribir()) return;
    const l = sLiq(liqId); if (!l || l.anulado) return;
    const x = liqCalc(l);
    if (x.n === null) { toast('Falta el neto a pagar: completá la liquidación primero', 'warn'); return; }
    if (x.saldo <= 0.5) { toast('Esta liquidación ya está pagada', 'warn'); return; }
    if (!C2.caja.cuentas.some(c => c.activa)) { toast('Primero cargá una cuenta en Caja y bancos', 'warn'); return; }
    C2.modal('💸 Registrar pago', `<div style="font-size:var(--c2-fs);margin-bottom:10px"><b>${sueEsc(sueNom(x))}</b> · ${nomMes(l.periodo)} · ${sueTipo(l.tipo)}<br>Neto ${$c(x.n)} · pagado ${$c(x.pag)} · <b>saldo ${$c(x.saldo)}</b></div>
      <div class="c2m-g">
        <label>Fecha real del pago<input type="date" id="sue-p-fecha" value="${hoy()}" min="${arranque()}" max="${hoy()}"></label>
        <label>Monto<input type="text" inputmode="decimal" id="sue-p-monto" value="${montoTxt(x.saldo)}"></label>
        <label>Medio<select id="sue-p-medio">${SUE_MEDIOS.map(m => `<option>${m}</option>`).join('')}</select></label>
        <label>Cuenta<select id="sue-p-cuenta">${optCuentas(C2._ultCuenta)}</select></label>
        <label>Comprobante / referencia (opcional)<input type="text" id="sue-p-comp" placeholder="Ej.: nº de operación"></label>
        <label>Adjuntar comprobante (opcional)<input type="file" id="sue-p-file" accept=".pdf,image/*"></label>
      </div>
      <div class="c2-f" style="margin-top:8px">Este botón registra un pago que ya hiciste: no envía dinero. Sale de la cuenta en la fecha real y no cambia el Resultado (el costo ya está en ${nomMes(l.periodo)}). Si el movimiento ya está en Caja y bancos, usá <b>🔗 Vincular movimiento</b> en vez de cargar otra salida.</div>`,
      `<button class="c2-btn pri" onclick="C2.sueGuardarPago(${l.id})">Registrar pago</button>`);
  };
  C2.sueGuardarPago = async function (liqId) {
    const l = sLiq(liqId); if (!l) return;
    const x = liqCalc(l);
    const fecha = val('sue-p-fecha'), cta = val('sue-p-cuenta'), monto = numIn(val('sue-p-monto')), medio = val('sue-p-medio'), comp = String(val('sue-p-comp') || '').trim();
    const e = validarFechaCuenta(fecha, cta); if (e) return mErr(e);
    if (!monto || monto <= 0) return mErr('El monto tiene que ser mayor a cero');
    if (monto > x.saldo + 0.5) return mErr(`El monto supera el saldo de ${$c(x.saldo)}`);
    if (!sueArchivoOk('sue-p-file')) return mErr('El archivo pesa más de 10 MB');
    bloquear(true); mErr('');
    const row = { fecha, tipo: 'egreso', cuenta_id: Number(cta), monto, sueldo_liq_id: l.id, medio, comprobante: comp || null,
      detalle: 'Sueldo ' + nomMes(l.periodo) + (l.tipo !== 'mensual' ? ' (' + sueTipo(l.tipo) + ')' : '') + ' · ' + sueNom(x), creado_por: quien() };
    const res = await SB.from('c2_movimientos').insert(row).select().single();
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    let avisoArch = '';
    try { const p = await sueSubir('sue-p-file', 'pagos/' + res.data.id); if (p) { const r2 = await SB.from('c2_movimientos').update({ adjunto: p }).eq('id', res.data.id); if (r2.error) throw r2.error; } }
    catch (err) { avisoArch = ' (el comprobante NO se pudo subir: ' + (err.message || err) + ')'; }
    C2._ultCuenta = cta;
    C2.cerrarModal(); toast('Pago registrado ✓' + avisoArch, avisoArch ? 'warn' : 'ok');
    C2.sueLiqSel = l.id;
    await cargarCaja(); C2.render();
  };

  // ── v3.9.121: pago rápido (quincena, mes completo, vacaciones) con el sueldo fijo del empleado ──
  // Crea la liquidación (haberes = neto = monto, sin descuentos) y, si se tilda, el pago en Caja en el mismo paso.
  // Vacaciones (Ley de Contrato de Trabajo, art. 155): cada día de vacaciones = sueldo ÷ 25.
  // "Solo el plus": si esos días ya los cubre el sueldo del mes (÷ 30), se paga la diferencia.
  const sueRapOk = () => !C2.sue.empl.length || 'sueldo' in C2.sue.empl[0];
  C2.sueRapOk = sueRapOk;
  const r2s = v => Math.round(v * 100) / 100;
  // días de vacaciones según antigüedad al 31/12 del año (LCT art. 150)
  function vacDiasLey(e, ym) {
    if (!e || !e.fecha_ingreso) return null;
    const [y, m, d] = String(e.fecha_ingreso).slice(0, 10).split('-').map(Number);
    const anio = Number(String(ym || hoy()).slice(0, 4));
    let anios = anio - y; if (anios < 0) return null;
    if (anios === 0 && (m > 6 || (m === 6 && d > 30))) return { dias: null, anios: 0, txt: 'ingresó en el segundo semestre: le corresponde 1 día cada 20 trabajados' };
    const dias = anios < 5 ? 14 : anios < 10 ? 21 : anios < 20 ? 28 : 35;
    return { dias, anios, txt: `${anios < 1 ? 'menos de 1 año' : anios + ' año' + (anios !== 1 ? 's' : '')} de antigüedad al 31/12: le corresponden ${dias} días corridos` };
  }
  C2.vacDiasLey = vacDiasLey;
  // cálculo del monto según qué se paga
  function sueRapCalc(e, tipo, dias, modo) {
    const s = e ? num(e.sueldo) : null;
    if (!s) return { monto: null, txt: e ? 'Este empleado no tiene el sueldo cargado: escribí el monto o cargalo en <b>Editar empleado</b>.' : '' };
    if (tipo === 'quincena1' || tipo === 'quincena2') return { monto: r2s(s / 2), txt: `Sueldo ${$c(s)} ÷ 2 = <b>${$c(r2s(s / 2))}</b>`, obs: `Quincena: sueldo ${montoTxt(s)} ÷ 2` };
    if (tipo === 'mensual') return { monto: s, txt: `Sueldo del mes completo: <b>${$c(s)}</b>`, obs: `Mes completo: sueldo ${montoTxt(s)}` };
    if (tipo === 'vacaciones') {
      if (!dias) return { monto: null, txt: `Poné los días. Cada día de vacaciones vale sueldo ÷ 25 = <b>${$c(r2s(s / 25))}</b>.` };
      const dia = s / 25, completo = r2s(dia * dias), plus = r2s((s / 25 - s / 30) * dias);
      return modo === 'plus'
        ? { monto: plus, txt: `${dias} días × (${$c(r2s(s / 25))} − ${$c(r2s(s / 30))}) = <b>${$c(plus)}</b><div class="c2-f" style="font-size:var(--c2-fs-xs)">Plus vacacional: la diferencia entre el día de vacaciones (÷ 25) y el día normal (÷ 30), porque esos días ya los pagás con el sueldo del mes.</div>`, obs: `Vacaciones ${dias} días · solo plus (÷25 − ÷30) sobre sueldo ${montoTxt(s)}` }
        : { monto: completo, txt: `${dias} días × (sueldo ${$c(s)} ÷ 25 = ${$c(r2s(dia))}) = <b>${$c(completo)}</b><div class="c2-f" style="font-size:var(--c2-fs-xs)">Si además le pagás el sueldo completo del mes, lo que va de más es solo el plus: ${$c(plus)}.</div>`, obs: `Vacaciones ${dias} días × sueldo ${montoTxt(s)} ÷ 25` };
    }
    return { monto: null, txt: '' };
  }
  C2.sueRapCalc = sueRapCalc;
  // no mezclar mes completo con quincenas del mismo empleado y período (se contaría dos veces)
  function sueChoque(empl, per, tipo, id) {
    const QUIN = ['quincena1', 'quincena2'];
    const contra = tipo === 'mensual' ? QUIN : QUIN.includes(tipo) ? ['mensual'] : [];
    const otra = C2.sue.liq.find(l => !l.anulado && String(l.id) !== String(id) && String(l.empleado_id) === String(empl) && l.periodo === per && contra.includes(l.tipo));
    return otra ? `Ese empleado ya tiene ${sueTipo(otra.tipo).toLowerCase()} en ${nomMes(per)}: no se pueden cargar mes completo y quincenas juntos (el sueldo se contaría dos veces).` : '';
  }

  C2.suePagoRapido = function (emplId, tipoIni) {
    if (!C2.puedeEscribir() || !C2.sue.ok) return;
    if (!sueRapOk()) { toast('Falta correr c2_sueldos_rapido.sql en Supabase', 'warn'); return; }
    const S = C2.sue;
    if (!S.empl.some(e => e.activo)) { toast('Primero cargá los empleados', 'warn'); C2.sueEmpl = null; C2.sueTab = 'empleados'; C2.render(); return; }
    if (!C2.caja.cuentas.some(c => c.activa)) { toast('Primero cargá una cuenta en Caja y bancos', 'warn'); return; }
    const per = hoy().slice(0, 7);
    const tIni = tipoIni || (Number(hoy().slice(8, 10)) <= 20 ? 'quincena1' : 'quincena2');
    C2.modal('💸 Pagar sueldo', `<div class="c2m-g">
        <label style="grid-column:1/-1">Empleado<select id="sue-r-empl" onchange="C2._sueRap()">${sueOpts(S.empl, emplId || '', '— elegí —', 'activo')}</select></label>
        <label>Qué pagás<select id="sue-r-tipo" onchange="C2._sueRap()">${[['quincena1', '1ra quincena (sueldo ÷ 2)'], ['quincena2', '2da quincena (sueldo ÷ 2)'], ['mensual', 'Mes completo'], ['vacaciones', 'Vacaciones']].map(([v, t]) => `<option value="${v}"${v === tIni ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label>Período (mes trabajado)<input type="month" id="sue-r-per" value="${per}" max="${per}" onchange="C2._sueRap()"></label>
        <div id="sue-r-vac" style="grid-column:1/-1;display:none">
          <div class="c2m-g" style="margin:0">
            <label>Días de vacaciones<input type="number" id="sue-r-dias" min="1" max="60" step="1" placeholder="Ej.: 14" oninput="C2._sueRap()"></label>
            <label>Cómo se pagan<select id="sue-r-modo" onchange="C2._sueRap()"><option value="completo">Los días completos (sueldo ÷ 25 por día)</option><option value="plus">Solo el plus (ya cobra el sueldo del mes)</option></select></label>
          </div>
          <div id="sue-r-ley" class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:4px"></div>
        </div>
        <div id="sue-r-calc" style="grid-column:1/-1;font-size:var(--c2-fs);background:var(--c2-acc-bg);border-radius:10px;padding:10px 12px"></div>
        <label>Monto a pagar<input type="text" inputmode="decimal" id="sue-r-monto" placeholder="0" oninput="this.dataset.manual=this.value?'1':''"></label>
        <label>Cargas de la empresa (opcional)<input type="text" inputmode="decimal" id="sue-r-cargas" placeholder="0"></label>
        <label class="c2m-chk" style="grid-column:1/-1"><input type="checkbox" id="sue-r-pagar" checked onchange="document.getElementById('sue-r-pago').style.display=this.checked?'':'none'"> Ya lo pagué: registrar el pago ahora</label>
        <div id="sue-r-pago" style="grid-column:1/-1"><div class="c2m-g" style="margin:0">
          <label>Fecha del pago<input type="date" id="sue-r-fecha" value="${hoy()}" min="${arranque()}" max="${hoy()}"></label>
          <label>Desde qué cuenta / banco<select id="sue-r-cuenta">${optCuentas(C2._ultCuenta)}</select></label>
          <label>Medio<select id="sue-r-medio">${SUE_MEDIOS.map(m => `<option>${m}</option>`).join('')}</select></label>
          <label>Comprobante (opcional)<input type="text" id="sue-r-comp" placeholder="Ej.: nº de operación"></label>
        </div></div>
        <label style="grid-column:1/-1">Observaciones (opcional)<input type="text" id="sue-r-obs"></label>
      </div>
      <div class="c2-f" style="margin-top:8px">Queda como liquidación del período (se resta en el Resumen de ese mes) y el pago sale de la cuenta elegida en Caja y bancos. No envía dinero: registra un pago que ya hiciste.</div>`,
      `<button class="c2-btn pri" onclick="C2.sueGuardarRapido()">Guardar</button>`);
    C2._sueRap();
  };
  C2._sueRap = function () {
    const e = sEmpl(val('sue-r-empl')), tipo = val('sue-r-tipo'), per = val('sue-r-per');
    const vac = document.getElementById('sue-r-vac'); if (vac) vac.style.display = tipo === 'vacaciones' ? '' : 'none';
    const ley = document.getElementById('sue-r-ley');
    if (ley) { const L = vacDiasLey(e, per); ley.innerHTML = !e ? '' : L ? 'Según la ley: ' + L.txt + '.' : 'Cargá la fecha de ingreso del empleado para que te sugiera los días que le corresponden.'; }
    const dias = Number(val('sue-r-dias')) || 0;
    const c = sueRapCalc(e, tipo, dias, val('sue-r-modo'));
    const o = document.getElementById('sue-r-calc'); if (o) { o.innerHTML = c.txt || ''; o.style.display = c.txt ? '' : 'none'; }
    const m = document.getElementById('sue-r-monto');
    if (m && !m.dataset.manual) m.value = c.monto ? montoTxt(c.monto) : '';
  };
  C2.sueGuardarRapido = async function () {
    if (!C2.puedeEscribir()) return;
    const S = C2.sue, empl = val('sue-r-empl'), e = sEmpl(empl), tipo = val('sue-r-tipo'), per = String(val('sue-r-per') || '');
    const dias = tipo === 'vacaciones' ? Number(val('sue-r-dias')) || 0 : null;
    const monto = numIn(val('sue-r-monto')), cargas = numIn(val('sue-r-cargas'));
    const pagar = !!val('sue-r-pagar'), fecha = val('sue-r-fecha'), cta = val('sue-r-cuenta');
    if (!e) return mErr('Elegí el empleado');
    if (!e.empresa_id) return mErr('El empleado no tiene empresa (CUIT empleador): cargala en Editar empleado');
    if (!/^\d{4}-\d{2}$/.test(per)) return mErr('Poné el período');
    if (per > hoy().slice(0, 7)) return mErr('El período no puede ser un mes que todavía no empezó');
    if (C2.mesCerrado(per + '-01')) return mErr(msgCerrado(per + '-01'));
    if (tipo === 'vacaciones' && (!Number.isInteger(dias) || dias < 1 || dias > 60)) return mErr('Poné los días de vacaciones (entre 1 y 60)');
    if (!monto || monto <= 0) return mErr('El monto tiene que ser mayor a cero');
    if (cargas !== null && cargas < 0) return mErr('Las cargas no pueden ser negativas');
    if (S.liq.some(l => !l.anulado && String(l.empleado_id) === String(empl) && l.periodo === per && l.tipo === tipo)) return mErr(`${e.nombre} ya tiene ${sueTipo(tipo).toLowerCase()} de ${nomMes(per)}. Abrila desde la lista.`);
    const ch = sueChoque(empl, per, tipo, null); if (ch) return mErr(ch);
    if (pagar) { const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef); }
    const calc = sueRapCalc(e, tipo, dias, val('sue-r-modo'));
    const manual = calc.monto && Math.abs(calc.monto - monto) > 0.5;
    const obs = [calc.obs ? calc.obs + (manual ? ' (calculado ' + montoTxt(calc.monto) + ', se pagó ' + montoTxt(monto) + ')' : '') : '', String(val('sue-r-obs') || '').trim()].filter(Boolean).join(' · ') || null;
    const row = { empleado_id: Number(empl), periodo: per, tipo, empresa_id: Number(e.empresa_id), centro_id: e.centro_id ? Number(e.centro_id) : null,
      haberes: monto, descuentos: 0, neto: monto, cargas: cargas === null ? 0 : cargas, revision: 'ok', dias: tipo === 'vacaciones' ? dias : null, observaciones: obs, creado_por: quien() };
    bloquear(true); mErr('');
    const r = await SB.from('c2_sueldo_liq').insert(row).select().single();
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    const liqId = r.data.id;
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_sueldo_liq', liqId, [{ campo: 'alta', ant: null, nuevo: e.nombre + ' · ' + per + ' · ' + sueTipo(tipo) + (dias ? ' ' + dias + ' días' : '') + ' · ' + monto }]);
    let aviso = '';
    if (pagar) {
      const comp = String(val('sue-r-comp') || '').trim();
      const p = await SB.from('c2_movimientos').insert({ fecha, tipo: 'egreso', cuenta_id: Number(cta), monto, sueldo_liq_id: liqId, medio: val('sue-r-medio'), comprobante: comp || null,
        detalle: sueTipo(tipo) + (dias ? ' (' + dias + ' días)' : '') + ' ' + nomMes(per) + ' · ' + e.nombre, creado_por: quien() });
      if (p.error) aviso = ' · el PAGO no se pudo registrar (' + errTxt(p.error) + '): cargalo desde la liquidación';
      else C2._ultCuenta = cta;
    }
    C2.cerrarModal();
    toast(sueTipo(tipo) + ' de ' + e.nombre + ' cargada' + (pagar && !aviso ? ' y pagada' : '') + ' ✓' + aviso, aviso ? 'warn' : 'ok');
    C2.sueF.periodo = per;
    await Promise.all([cargarSueldos(), cargarCaja()]);
    C2.sueEmpl = Number(empl); C2.sueLiqSel = liqId;
    C2.render();
  };

  // ══ v3.9.234: 💸 A PAGAR DEL MES (por quincenas, con el sueldo cargado en cada empleado) ══
  // Muestra a cada empleado activo (no de prueba) con su 1ra y 2da quincena: pagada / cargada sin pagar / falta.
  // Si tiene "mes completo" cargado, ese cubre las dos.
  function sueQuinEstado(e, per) {
    const L = C2.sue.liq.filter(l => !l.anulado && String(l.empleado_id) === String(e.id) && l.periodo === per).map(liqCalc);
    const s = num(e.sueldo) || 0, mitad = r2s(s / 2);
    const mens = L.find(x => x.l.tipo === 'mensual');
    const q = t => {
      const x = mens || L.find(z => z.l.tipo === t);
      if (!x) return { st: 'falta', falta: mitad, pag: 0, monto: mitad };
      const base = mens ? 2 : 1, n = x.n === null ? mitad * base : x.n, sal = n - x.pag;   // sin neto del estudio: se toma el sueldo cargado
      return { st: sal <= 0.5 ? 'pagada' : 'cargada', falta: Math.max(sal, 0) / base, pag: x.pag / base, monto: n / base, x, mens: !!mens };
    };
    const a = q('quincena1'), b = q('quincena2');
    return { e, s, a, b, falta: r2(a.falta + b.falta), pag: r2(a.pag + b.pag), total: r2(a.monto + b.monto) };
  }
  function sueAPagarMes(f, w) {
    const per = f.periodo; if (!per || per > hoy().slice(0, 7)) return '';
    const E = C2.sue.empl.filter(e => e.activo !== false && !e.prueba && (num(e.sueldo) || C2.sue.liq.some(l => !l.anulado && String(l.empleado_id) === String(e.id) && l.periodo === per)))
      .filter(e => (!f.empresa || String(e.empresa_id) === String(f.empresa)) && (!f.centro || sueEnCentro(e, f.centro)))
      .sort((x, y) => String(x.nombre).localeCompare(String(y.nombre), 'es'));
    if (!E.length) return '';
    const R = E.map(e => sueQuinEstado(e, per));
    const T = R.reduce((t, r) => ({ total: t.total + r.total, pag: t.pag + r.pag, falta: t.falta + r.falta }), { total: 0, pag: 0, falta: 0 });
    const cel = q => q.st === 'pagada' ? `<span class="c2-b gr">✓ pagada</span><div class="c2-f" style="font-size:var(--c2-fs-xs)">${$c(q.pag)}${q.mens ? ' · mes completo' : ''}</div>`
      : q.st === 'cargada' ? `<span class="c2-b am">falta ${$c(q.falta)}</span><div class="c2-f" style="font-size:var(--c2-fs-xs)">${q.x && q.x.l.vence ? '📅 en Pagos del día del ' + fD(String(q.x.l.vence).slice(0, 10)) : `cargada${q.mens ? ' (mes completo)' : ''}, sin pagar todo`}</div>`
      : `<span class="c2-b gy">falta ${$c(q.falta)}</span>`;
    const porCen = {}; R.forEach(r => sueRepartir(r.e, r.total, porCen));
    const faltaQ = t => R.filter(r => r[t === 'quincena1' ? 'a' : 'b'].st === 'falta').length;
    return `<div class="c2-card" style="margin-bottom:12px"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-start">
        <div><h3>💸 A pagar en ${esc(nomMes(per))}</h3><div class="c2-sub">Con el sueldo cargado en cada empleado, en dos quincenas (sueldo ÷ 2). Pagado ${$c(T.pag)} de ${$c(T.total)} · <b style="color:${T.falta > 0.5 ? 'var(--c2-neg)' : 'var(--c2-pos)'}">falta ${$c(T.falta)}</b></div></div>
        ${w ? `<div style="display:flex;gap:8px;flex-wrap:wrap">${['quincena1', 'quincena2'].map((t, i) => faltaQ(t) ? `<button class="c2-btn${i === 0 && faltaQ('quincena1') || i === 1 && !faltaQ('quincena1') ? ' pri' : ''}" onclick="C2.suePagarTodos('${t}','${per}')">💸 Pagar ${i ? '2da' : '1ra'} quincena a todos (${faltaQ(t)})</button><button class="c2-btn" onclick="C2.suePagarTodos('${t}','${per}',true)" title="Queda cargada sin pagar y aparece en Pagos del día del día que elijas, para aprobar">📅 Mandar ${i ? '2da' : '1ra'} quincena a Pagos del día</button>` : '').join('')}</div>` : ''}</div>
      <div style="overflow-x:auto;margin-top:8px"><table class="c2-t" style="min-width:0"><thead><tr><th>Empleado</th><th>Centro de costo</th><th class="n">Sueldo</th><th>1ra quincena</th><th>2da quincena</th><th class="n">Falta</th></tr></thead><tbody>
        ${R.map(r => `<tr class="click" onclick="C2.sueAbrir(${r.e.id})"><td style="font-weight:700">${sueEsc(r.e.nombre)}</td><td>${sueEsc(sueRepTxt(r.e) || '—')}</td><td class="n">${r.s ? $c(r.s) : '<span class="c2-f">sin cargar</span>'}</td><td>${cel(r.a)}</td><td>${cel(r.b)}</td><td class="n" style="font-weight:800">${r.falta > 0.5 ? $c(r.falta) : '—'}</td></tr>`).join('')}
        <tr class="tot"><td colspan="2">Total (${R.length})</td><td class="n">${$c(T.total)}</td><td></td><td></td><td class="n">${$c(T.falta)}</td></tr></tbody></table></div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">🏢 Por área: ${Object.keys(porCen).sort().map(k => esc(k) + ' <b>' + $c(porCen[k]) + '</b>').join(' · ')}</div></div>`;
  }
  // pagar la misma quincena a varios empleados juntos: crea la liquidación de cada uno y su pago en Caja
  C2.suePagarTodos = function (tipo, per, prog) {   // v3.9.251: prog = mandar a Pagos del día (queda cargada sin pagar, con día de pago)
    if (!C2.puedeEscribir() || !C2.sue.ok) return;
    if (!sueRapOk()) { toast('Falta correr c2_sueldos_rapido.sql en Supabase', 'warn'); return; }
    if (!prog && !C2.caja.cuentas.some(c => c.activa)) { toast('Primero cargá una cuenta en Caja y bancos', 'warn'); return; }
    if (C2.mesCerrado(per + '-01')) { toast(msgCerrado(per + '-01'), 'warn'); return; }
    const R = C2.sue.empl.filter(e => e.activo !== false && !e.prueba).map(e => sueQuinEstado(e, per)).filter(r => r[tipo === 'quincena1' ? 'a' : 'b'].st === 'falta')
      .sort((x, y) => String(x.e.nombre).localeCompare(String(y.e.nombre), 'es'));
    if (!R.length) { toast('Ya está cargada para todos', 'ok'); return; }
    const qn = tipo === 'quincena1' ? '1ra' : '2da';
    C2.modal(prog ? `📅 ${qn} quincena de ${nomMes(per)} a Pagos del día` : `💸 Pagar ${qn} quincena de ${nomMes(per)} a todos`, `
      <div style="overflow-x:auto"><table class="c2-t" style="min-width:0"><thead><tr><th style="width:28px"></th><th>Empleado</th><th class="n">Sueldo</th><th class="n">A pagar</th></tr></thead><tbody>
        ${R.map(r => { const ok = !!r.e.empresa_id; return `<tr><td><input type="checkbox" class="sue-t-chk" data-id="${r.e.id}"${ok && r.s ? ' checked' : ''}${ok ? '' : ' disabled'} style="width:17px;height:17px" onchange="C2._sueTodosTot()"></td>
          <td><b>${sueEsc(r.e.nombre)}</b>${ok ? '' : '<div class="c2-f" style="font-size:var(--c2-fs-xs);color:var(--c2-neg)">sin empresa (CUIT): cargala en Editar</div>'}</td><td class="n">${r.s ? $c(r.s) : 'sin cargar'}</td>
          <td class="n"><input type="text" inputmode="decimal" id="sue-t-m-${r.e.id}" value="${r.s ? montoTxt(r2s(r.s / 2)) : ''}" style="width:120px;text-align:right" oninput="C2._sueTodosTot()"${ok ? '' : ' disabled'}></td></tr>`; }).join('')}
        <tr class="tot"><td></td><td>Total</td><td></td><td class="n" id="sue-t-tot"></td></tr></tbody></table></div>
      ${prog ? `<div class="c2m-g" style="margin-top:12px"><label>Día que se paga (Pagos del día)<input type="date" id="sue-t-vence" value=""></label></div>
      <div class="c2-f" style="margin-top:8px">A cada tildado se le carga la ${qn} quincena de ${nomMes(per)} <b>sin pagar</b>, y aparece en <b>Pagos del día</b> de ese día para aprobar. El pago se registra después, desde Pagos del día.</div>` : `<div class="c2m-g" style="margin-top:12px">
        <label>Fecha del pago<input type="date" id="sue-t-fecha" value="${hoy()}" min="${arranque()}" max="${hoy()}"></label>
        <label>Desde qué cuenta / banco<select id="sue-t-cuenta">${optCuentas(C2._ultCuenta)}</select></label>
        <label>Medio<select id="sue-t-medio">${SUE_MEDIOS.map(m => `<option>${m}</option>`).join('')}</select></label>
      </div>
      <div class="c2-f" style="margin-top:8px">A cada tildado se le carga la ${qn} quincena de ${nomMes(per)} y su pago sale de la cuenta elegida en Caja y bancos. No envía dinero: registra pagos que ya hiciste.</div>`}`,
      prog ? `<button class="c2-btn pri" onclick="C2.sueTodosGuardar('${tipo}','${per}',true)">📅 Mandar a Pagos del día</button>` : `<button class="c2-btn pri" onclick="C2.sueTodosGuardar('${tipo}','${per}')">💸 Registrar pagos</button>`);
    C2._sueTodosTot();
  };
  C2._sueTodosTot = function () {
    let t = 0; document.querySelectorAll('#c2-modal .sue-t-chk:checked').forEach(c => { t += numIn(val('sue-t-m-' + c.dataset.id)) || 0; });
    const o = document.getElementById('sue-t-tot'); if (o) o.textContent = $c(t);
  };
  C2.sueTodosGuardar = async function (tipo, per, prog) {
    if (!C2.puedeEscribir()) return;
    const ids = [...document.querySelectorAll('#c2-modal .sue-t-chk:checked')].map(c => c.dataset.id);
    if (!ids.length) return mErr('Tildá al menos un empleado');
    const fecha = val('sue-t-fecha'), cta = val('sue-t-cuenta'), medio = val('sue-t-medio'), vence = val('sue-t-vence');
    if (prog && !/^\d{4}-\d{2}-\d{2}$/.test(vence || '')) return mErr('Elegí el día que se paga');
    const ef = prog ? null : validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    if (C2.mesCerrado(per + '-01')) return mErr(msgCerrado(per + '-01'));
    const items = [];
    for (const id of ids) {
      const e = sEmpl(id), monto = numIn(val('sue-t-m-' + id));
      if (!e) continue;
      if (!monto || monto <= 0) return mErr('Falta el monto de ' + e.nombre);
      if (!e.empresa_id) return mErr(e.nombre + ' no tiene empresa (CUIT empleador)');
      if (C2.sue.liq.some(l => !l.anulado && String(l.empleado_id) === String(id) && l.periodo === per && l.tipo === tipo)) return mErr(e.nombre + ' ya tiene esa quincena cargada. Actualizá la pantalla.');
      const ch = sueChoque(id, per, tipo, null); if (ch) return mErr(e.nombre + ': ' + ch);
      items.push({ e, monto });
    }
    bloquear(true); mErr('');
    const qn = sueTipo(tipo), mal = []; let ok = 0;
    for (const { e, monto } of items) {
      const calc = sueRapCalc(e, tipo, null, ''), manual = calc.monto && Math.abs(calc.monto - monto) > 0.5;
      const cola = prog ? ' · a Pagos del día del ' + fD(vence) : ' · pago de todos juntos';
      const obs = (calc.obs ? calc.obs + (manual ? ' (calculado ' + montoTxt(calc.monto) + ', va ' + montoTxt(monto) + ')' : '') : '') + cola;
      const fila = { empleado_id: Number(e.id), periodo: per, tipo, empresa_id: Number(e.empresa_id), centro_id: e.centro_id ? Number(e.centro_id) : null,
        haberes: monto, descuentos: 0, neto: monto, cargas: 0, revision: 'ok', dias: null, observaciones: obs.replace(/^ · /, ''), creado_por: quien() };
      if (prog) fila.vence = vence;
      const r = await SB.from('c2_sueldo_liq').insert(fila).select().single();
      if (r.error) { mal.push(e.nombre + ' (' + errTxt(r.error) + ')'); continue; }
      if (typeof registrarHistorial === 'function') registrarHistorial('c2_sueldo_liq', r.data.id, [{ campo: 'alta', ant: null, nuevo: e.nombre + ' · ' + per + ' · ' + qn + ' · ' + monto + cola }]);
      if (prog) { ok++; continue; }
      const p = await SB.from('c2_movimientos').insert({ fecha, tipo: 'egreso', cuenta_id: Number(cta), monto, sueldo_liq_id: r.data.id, medio, comprobante: null,
        detalle: qn + ' ' + nomMes(per) + ' · ' + e.nombre, creado_por: quien() });
      if (p.error) { mal.push(e.nombre + ': se cargó la quincena pero NO el pago (' + errTxt(p.error) + ')'); continue; }
      ok++;
    }
    if (!prog) C2._ultCuenta = cta;
    C2.cerrarModal();
    toast((prog ? ok + (ok !== 1 ? ' quincenas mandadas' : ' quincena mandada') + ' a Pagos del día del ' + fD(vence) + ' ✓' : ok + ' pago' + (ok !== 1 ? 's' : '') + ' registrado' + (ok !== 1 ? 's' : '') + ' ✓') + (mal.length ? ' · con problemas: ' + mal.join('; ') : ''), mal.length ? 'warn' : 'ok');
    C2.sueF.periodo = per;
    await Promise.all([cargarSueldos(), cargarCaja()]);
    C2.render();
  };

  // ── vincular un egreso que ya está en Caja (por ejemplo, cargado como gasto) ──
  C2.sueAbrirVincular = function (liqId) {
    if (!C2.puedeEscribir()) return;
    const l = sLiq(liqId); if (!l || l.anulado) return;
    const x = liqCalc(l);
    if (x.n === null || x.saldo <= 0.5) { toast(x.n === null ? 'Falta el neto a pagar' : 'Esta liquidación ya está pagada', 'warn'); return; }
    const desde = mesAnterior(l.periodo) + '-01';
    const esSue = m => { const g = m.gasto_cat_id && gcat(m.gasto_cat_id); return g && /sueldo|salario|aguinaldo|sac\b/i.test(g.nombre) ? 1 : 0; };
    const cand = C2.caja.movs.filter(m => !m.anulado && m.tipo === 'egreso' && !m.sueldo_liq_id && !m.vinculo && !m.solicitud_id && !m.cba_tramite_id && !m.copia_id && !m.copia_factura_id && !m.soc_id && !m.acuerdo_cuota_id && !m.socio_gasto_id && String(m.fecha) >= desde && (num(m.monto) || 0) <= x.saldo + 0.5 && !C2.mesCerrado(m.fecha))
      .sort((a, b) => esSue(b) - esSue(a) || String(b.fecha).localeCompare(String(a.fecha))).slice(0, 60);
    const filas = cand.map(m => `<label style="display:flex;flex-direction:row;gap:10px;align-items:center;font-weight:400;color:#1c1917;padding:7px 4px;border-bottom:1px solid #eee;cursor:pointer;font-size:var(--c2-fs)">
        <input type="radio" name="sue-v" value="${m.id}"><span style="width:78px">${fD(m.fecha)}</span><span style="flex:1">${sueEsc(descMov(m))}${m.detalle ? ' · <span class="c2-f">' + sueEsc(m.detalle) + '</span>' : ''}<br><span class="c2-f" style="font-size:var(--c2-fs-xs)">${sueEsc((cuenta(m.cuenta_id) || {}).nombre || '')}</span></span><b>${$c(num(m.monto))}</b></label>`).join('');
    C2.modal('🔗 Vincular movimiento de Caja', `<div style="font-size:var(--c2-fs);margin-bottom:8px"><b>${sueEsc(sueNom(x))}</b> · ${nomMes(l.periodo)} · saldo <b>${$c(x.saldo)}</b></div>
      ${cand.length ? `<div style="max-height:340px;overflow:auto;border:1px solid #eee;border-radius:8px;padding:0 8px">${filas}</div>
      <div class="c2-f" style="margin-top:8px">Egresos desde el ${fD(desde)} que no superan el saldo (primero los de categorías de sueldo). Si era un gasto con categoría, deja de contar como gasto: el costo ya está en la liquidación. No se cambia la fecha ni la cuenta.</div>`
      : '<div class="c2-empty">No hay egresos en Caja que se puedan vincular (desde el ' + fD(desde) + ', sin vincular y por un monto que no supere el saldo).</div>'}`,
      cand.length ? `<button class="c2-btn pri" onclick="C2.sueConfirmarVincular(${l.id})">Vincular</button>` : '');
  };
  C2.sueConfirmarVincular = async function (liqId) {
    const sel = document.querySelector('#c2-modal input[name="sue-v"]:checked');
    if (!sel) return mErr('Elegí el movimiento');
    const m = C2.caja.movs.find(x => String(x.id) === sel.value); if (!m) return;
    const l = sLiq(liqId), x = liqCalc(l);
    if ((num(m.monto) || 0) > x.saldo + 0.5) return mErr('El movimiento supera el saldo');
    bloquear(true); mErr('');
    const cat = m.gasto_cat_id ? (gcat(m.gasto_cat_id) || {}).nombre : null;
    const r = await SB.from('c2_movimientos').update({ sueldo_liq_id: l.id, gasto_cat_id: null }).eq('id', m.id).eq('anulado', false).select();
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    if (!(r.data || []).length) { bloquear(false); return mErr('No se pudo vincular (puede que la base no permita modificar movimientos)'); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_movimientos', m.id, [{ campo: 'sueldo · vinculado', ant: cat ? 'gasto ' + cat : null, nuevo: 'liquidación ' + l.id + ' · ' + sueNom(x) + ' ' + l.periodo }]);
    C2.cerrarModal(); toast('Movimiento vinculado ✓' + (cat ? ' (dejó de contar como gasto de ' + cat + ')' : ''), 'ok');
    C2.sueLiqSel = l.id;
    await cargarCaja(); C2.render();
  };

  // ── RESUMEN DEL MES ──
  // ══════════════════════════════════════════════════════════════
  // v3.9.146 — INICIO: lo primero que se ve al entrar a Contabilidad.
  // Plata hoy, lo vencido, lo que vence esta semana, cómo viene el mes y qué falta para cerrar.
  // Solo junta lo que ya calcula cada sección (no carga nada nuevo) y cada tarjeta respeta los permisos de su sección.
  // ══════════════════════════════════════════════════════════════
  const _iniMas7 = () => { const d = new Date(); d.setDate(d.getDate() + 7); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const _iniRes = ym => { const c = cierreDe(ym); return c && c.estado === 'cerrado' && c.foto ? { v: num(c.foto.resultado) || 0, cerrado: true } : { v: C2.fotoMes(ym).resultado, cerrado: false }; };
  C2.iniVerPend = function (tipo, venc) { C2.cpVista = 'todo'; C2.cpF2 = { tipo: tipo || '', area: '', q: '', venc: !!venc }; C2.ir('cobrarpagar'); };
  // v3.9.199: lo que hay que hacer (los mismos números del menú), ordenado por urgencia, con "ir ›"
  function iniParaHacer() {
    if (!C2.cargado) return '';
    const P = pendientesNav(), ord = { rj: 0, am: 1, gy: 2 };
    const xs = Object.entries(P).filter(([k, v]) => v && v.n && C2.puedeSeccion(k) && k !== 'cobrarpagar').sort((a, b) => (ord[a[1].c] ?? 3) - (ord[b[1].c] ?? 3) || b[1].n - a[1].n);
    if (!xs.length) return `<div class="c2-card" style="margin-top:12px"><h3>📝 Para hacer</h3><div class="c2-sub">🎉 No hay nada pendiente.</div></div>`;
    const tit = k => (SECCIONES.find(x => x[0] === k) || [, k])[1];
    return `<div class="c2-card" style="margin-top:12px"><h3>📝 Para hacer</h3><div class="c2-sub">Lo pendiente en cada sección, lo más urgente primero.</div>
      <table class="c2-t" style="margin-top:6px"><tbody>${xs.map(([k, v]) => `<tr class="click" onclick="C2.ir('${k}')"><td style="width:44px"><span class="c2-b ${v.c === 'rj' ? 're' : v.c === 'gy' ? 'gy' : 'am'}">${v.n}</span></td><td><div style="font-weight:700">${esc(v.t.replace(/^./, c => c.toUpperCase()))}</div><div class="c2-l2">${esc(tit(k))}</div></td><td style="text-align:right"><a href="#" onclick="event.stopPropagation();C2.ir('${k}');return false">ir ›</a></td></tr>`).join('')}</tbody></table></div>`;
  }
  // v3.9.199: buscador general (dominio, nombre, CUIT, N° de trámite o de factura) en todas las secciones
  C2.busq = '';
  function iniBuscador() {
    const q = String(C2.busq || '').trim().toLowerCase();
    const inp = `<div class="c2-fil" style="margin-top:12px"><input id="c2-busq" placeholder="🔍 Buscar en todo: dominio, nombre, CUIT, N° de trámite o de factura…" value="${esc(C2.busq || '')}" style="flex:1;min-width:260px" oninput="C2.busq=this.value;clearTimeout(C2._tb);C2._tb=setTimeout(()=>{C2.render();const i=document.getElementById('c2-busq');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)">${q ? `<button class="c2-btn" onclick="C2.busq='';C2.render()">✕</button>` : ''}</div>`;
    if (q.length < 2) return inp;
    const has = arr => arr.some(v => String(v || '').toLowerCase().includes(q));
    const out = [], secCop = t => Object.keys(COP_MODO_DE).find(k => COP_MODO_DE[k] === t) || 'copias', nomSec = k => (SECCIONES.find(x => x[0] === k) || [, k])[1];
    if (C2.cop.ok) {
      C2.cop.copias.filter(c => has([c.dominio, c.nombre, c.nro_tramite, c.dni])).forEach(c => { const k = secCop(copTipo(c)); if (C2.puedeSeccion(k)) out.push([nomSec(k), `${c.nombre || '—'} · ${c.dominio || '—'}`, c.nro_tramite ? 'Trámite ' + c.nro_tramite : '', `C2.busq='';C2.ir('${k}','${esc(c.id)}')`]); });
      C2.cop.fac.filter(f => !f.anulada && has([f.numero])).forEach(f => { const k = secCop(facTipo(f)); if (C2.puedeSeccion(k)) out.push([nomSec(k), 'Factura ' + f.numero, fD(f.fecha), `C2.busq='';C2.ir('${k}');C2.copTab='facturas';C2.render()`]); });
    }
    if (C2.soc.ok) C2.soc.socs.filter(s => { const l = C2.soc.liq[s.id] || {}; return has([s.nombre_sociedad, s.cuit, s.nro_tramite, l.fac_numero]); }).forEach(s => { const k = socTipo(s) === 'johndeere' ? 'johndeere' : 'sociedades', l = C2.soc.liq[s.id] || {}; if (C2.puedeSeccion(k)) out.push([nomSec(k), s.nombre_sociedad || '—', [s.cuit ? 'CUIT ' + s.cuit : '', l.fac_numero ? 'Factura ' + l.fac_numero : ''].filter(Boolean).join(' · '), `C2.busq='';C2.ir('${k}','${esc(s.id)}')`]); });
    if (C2.fac.ok && C2.puedeSeccion('facturas')) C2.fac.items.filter(f => has([f.numero, f.cliente, f.cuit, f.concepto])).forEach(f => out.push([nomSec('facturas'), 'Factura ' + f.numero + ' · ' + f.cliente, [f.concepto, f.anulada ? 'anulada' : ''].filter(Boolean).join(' · '), `C2.busq='';C2.ir('facturas');C2.facVer('man:${f.id}')`]));   // v3.9.201
    if (C2.puedeSeccion('liquidacion')) (RECORDS || []).filter(r => has([r.nombrecliente, r.dni, r.dominio])).forEach(r => out.push([nomSec('liquidacion'), r.nombrecliente || '—', [r.dominio, r.dni].filter(Boolean).join(' · '), `C2.busq='';C2.ir('liquidacion','${esc(r.id)}')`]));
    return inp + `<div class="c2-card" style="margin-top:8px"><h3>Resultados</h3><div class="c2-sub">${out.length ? out.length + ' encontrado' + (out.length !== 1 ? 's' : '') + (out.length > 30 ? ' · se muestran los primeros 30' : '') : 'No se encontró nada con «' + esc(C2.busq) + '».'}</div>
      ${out.length ? `<table class="c2-t" style="margin-top:6px"><tbody>${out.slice(0, 30).map(([sec, t, sub, js]) => `<tr class="click" onclick="${js}"><td><div style="font-weight:700">${esc(t)}</div><div class="c2-l2">${esc(sub)}</div></td><td><span class="c2-b gy">${esc(sec)}</span></td><td style="text-align:right"><a href="#" onclick="event.stopPropagation();${js};return false">abrir ›</a></td></tr>`).join('')}</tbody></table>` : ''}</div>`;
  }
  function vistaInicio() {
    const ym = hoy().slice(0, 7), h = hoy(), en7 = _iniMas7();
    const fecha = new Date().toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const verCaja = C2.puedeSeccion('caja') && C2.caja.ok, verCP = C2.puedeSeccion('cobrarpagar') && C2.caja.ok, verMes = C2.puedeSeccion('resumen') && C2.caja.ok, verCierre = C2.puedeSeccion('cierres') && C2.cierresOk;
    const head = `<div class="c2-h1">Inicio</div><div class="c2-sub" style="text-transform:none">${esc(fecha.replace(/^./, c => c.toUpperCase()))} · lo importante de hoy, de un vistazo.</div>`;
    if (!verCaja && !verCP && !verMes && !verCierre) return head + '<div class="c2-card c2-empty" style="margin-top:16px">Elegí una sección en el menú de la izquierda.</div>';
    const S = arr => arr.reduce((a, p) => a + p.monto, 0);
    // pendientes de todo el negocio
    const P = verCP ? C2.pendTodo() : [];
    const cob = P.filter(p => p.tipo === 'cobrar'), pag = P.filter(p => p.tipo === 'pagar');
    const venc = pag.filter(p => p.vencido).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    const semana = pag.filter(p => p.vence && p.fecha >= h && p.fecha <= en7).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    const cuentas = verCaja ? C2.caja.cuentas.filter(c => c.activa).map(c => ({ c, s: C2.saldoCuenta(c) })) : [];
    const plata = cuentas.reduce((a, x) => a + x.s, 0);
    const kpi = (l, v, cls, sub, onclick) => `<div class="c2-kpi${onclick ? ' c2-kpi-click' : ''}"${onclick ? ` onclick="${onclick}"` : ''}><div class="l">${l}</div><div class="v ${cls || ''}">${v}</div>${sub ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${sub}</div>` : ''}</div>`;
    const kpis = [
      verCaja ? kpi('💰 Plata hoy', $c(plata), plata < 0 ? 'neg' : '', `en ${cuentas.length} cuenta${cuentas.length !== 1 ? 's' : ''}`, "C2.ir('caja')") : '',
      verCP ? kpi('Falta cobrar', $c(S(cob)), 'pos', `${cob.length} pendiente${cob.length !== 1 ? 's' : ''}`, "C2.iniVerPend('cobrar')") : '',
      verCP ? kpi('Falta pagar', $c(S(pag)), 'neg', `${pag.length} pendiente${pag.length !== 1 ? 's' : ''}`, "C2.iniVerPend('pagar')") : '',
      verCP ? kpi('🔴 Pagos vencidos', $c(S(venc)), venc.length ? 'neg' : '', venc.length ? `${venc.length} sin pagar` : 'nada vencido 👌', "C2.iniVerPend('pagar',true)") : ''
    ].join('');
    const filaP = p => `<tr class="click" onclick="${esc(p.ir)}"><td style="white-space:nowrap">${fD(p.fecha)}</td><td><b>${esc(p.quien)}</b><div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(p.area)} · ${esc(p.det)}</div></td><td class="n neg" style="font-weight:700;white-space:nowrap">${$c(p.monto)}</td></tr>`;
    const lista = (arr, vacio, max) => arr.length ? `<table class="c2-t" style="margin-top:6px"><tbody>${arr.slice(0, max).map(filaP).join('')}</tbody></table>${arr.length > max ? `<div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:6px">y ${arr.length - max} más…</div>` : ''}` : `<div class="c2-empty" style="padding:16px">${vacio}</div>`;
    const cardVenc = verCP ? `<div class="c2-card c2-ini-urg"><div class="c2-ini-h"><h3>🔴 Vencido, a pagar</h3><button class="c2-btn" onclick="C2.iniVerPend('pagar',true)">Ver todo ›</button></div>
        <div class="c2-sub">${venc.length ? `${venc.length} pago${venc.length !== 1 ? 's' : ''} por ${$c(S(venc))}, del más viejo al más nuevo.` : ''}</div>${lista(venc, '🎉 No hay pagos vencidos.', 6)}</div>` : '';
    const cardSem = verCP ? `<div class="c2-card"><div class="c2-ini-h"><h3>📅 Vence en los próximos 7 días</h3><button class="c2-btn" onclick="C2.iniVerPend('pagar')">Ver todo ›</button></div>
        <div class="c2-sub">${semana.length ? `${semana.length} pago${semana.length !== 1 ? 's' : ''} por ${$c(S(semana))}.` : ''}</div>${lista(semana, 'No vence nada esta semana.', 6)}</div>` : '';
    const cardCtas = verCaja ? `<div class="c2-card"><div class="c2-ini-h"><h3>🏦 Plata en cada cuenta</h3><button class="c2-btn" onclick="C2.ir('caja')">Caja ›</button></div>
        ${cuentas.length ? `<table class="c2-t" style="margin-top:6px"><tbody>${cuentas.sort((a, b) => b.s - a.s).map(x => `<tr class="click" onclick="C2.cajaF={cuenta:'${x.c.id}',desde:'',hasta:'',concepto:'',q:'',anulados:false};C2._mantenerFiltro=true;C2.ir('caja')"><td>${esc(x.c.nombre)}</td><td class="n ${x.s < 0 ? 'neg' : ''}" style="font-weight:700">${$c(x.s)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="n">${$c(plata)}</td></tr></tbody></table>` : '<div class="c2-empty" style="padding:16px">Todavía no hay cuentas.</div>'}</div>` : '';
    // cómo viene el mes
    let cardMes = '';
    if (verMes) {
      const F = C2.fotoMes(ym), ant = _iniRes(mesAnterior(ym));
      const dif = F.resultado - ant.v;
      const areas = [['Comer', F.ops.gananciaCobrada, 'liquidacion'], ['Córdoba', F.tramites.resultado, 'tramites'], ['Copias Registrales', F.copias.resultado, 'copias'], ['Empleado de Banco', F.empbanco.resultado, 'empbanco'], ['Informes Banco', F.infbanco.resultado, 'infbanco'], ['Cancelación de Prendas', cnTot(F), 'cancel'], ['Resto del País', rpTot(F), 'restopais'],
        ['Sociedades', F.sociedades.resultado, 'sociedades'], ['John Deere', F.johndeere.resultado, 'johndeere'], ['Formularios', fmTot(F), 'formularios'], ['Escribanía', esTot(F), 'escribania'], ['Facturas a mano', F.facprop ? F.facprop.resultado : 0, 'facturas'], ['Gastos', F.gastos.total, 'gastos'], ['Sueldos', -F.sueldos.costo, 'sueldos'], ['Imp. Ganancias', -(F.ganancias ? F.ganancias.pagado : 0), 'ganancias'], ['Ingresos Brutos', -(F.ganancias ? F.ganancias.iibb || 0 : 0), 'facturas']]
        .filter(a => Math.abs(a[1] || 0) >= 0.5).sort((a, b) => b[1] - a[1]);
      const max = Math.max(1, ...areas.map(a => Math.abs(a[1])));
      const barras = areas.map(([n, v, sec]) => `<div class="c2-ini-bar${C2.puedeSeccion(sec) ? ' click' : ''}"${C2.puedeSeccion(sec) ? ` onclick="C2.ir('${sec}')"` : ''}><span class="nm">${n}</span><span class="tr"><i class="${v < 0 ? 'neg' : 'pos'}" style="width:${Math.max(2, Math.round(Math.abs(v) / max * 100))}%"></i></span><span class="n ${v < 0 ? 'neg' : 'pos'}">${$c(v)}</span></div>`).join('');
      cardMes = `<div class="c2-card"><div class="c2-ini-h"><h3>📈 ${esc(nomMes(ym))} hasta hoy</h3><button class="c2-btn" onclick="C2.ir('resumen')">Resumen del mes ›</button></div>
        <div class="c2-ini-mes"><div><div class="c2-f" style="font-size:var(--c2-fs-sm)">Resultado del mes</div><div class="c2-ini-big ${F.resultado < 0 ? 'neg' : 'pos'}">${$c(F.resultado)}</div>
          <div class="c2-f" style="font-size:var(--c2-fs-sm)">${esc(nomMes(mesAnterior(ym)))}: <b>${$c(ant.v)}</b>${ant.cerrado ? ' (cerrado)' : ''} · <span class="${dif < 0 ? 'neg' : 'pos'}" style="font-weight:700">${dif >= 0 ? '▲' : '▼'} ${$c(Math.abs(dif))}</span></div></div>
          <div class="c2-ini-bars">${barras || '<div class="c2-empty" style="padding:12px">Todavía no hay movimientos este mes.</div>'}</div></div>
        <div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:8px">Lo que deja cada área en el mes (verde suma, rojo resta). Tocá una barra para ir a esa sección.</div></div>`;
    }
    // qué falta para cerrar
    let cardCierre = '';
    if (verCierre) {
      const abiertos = mesesDisponibles().filter(m => m < ym && !(cierreDe(m) && cierreDe(m).estado === 'cerrado')).sort();
      if (abiertos.length) {
        const m0 = abiertos[0], chk = C2.checklistMes(m0).filter(x => x.n), bloq = chk.filter(x => x.bloquea);
        cardCierre = `<div class="c2-card" style="border-color:var(--c2-pend-bg)"><div class="c2-ini-h"><h3>✅ Falta cerrar ${abiertos.length === 1 ? esc(nomMes(m0)) : abiertos.length + ' meses'}</h3><button class="c2-btn pri" onclick="C2.ir('cierres')">Ir a cerrar ›</button></div>
          <div class="c2-sub">${abiertos.length > 1 ? 'El más viejo es ' + esc(nomMes(m0)) + '. ' : ''}${bloq.length ? `Antes de cerrar ${esc(nomMes(m0))} hay que resolver:` : chk.length ? 'No hay nada que lo frene. Para revisar:' : 'Está todo listo para cerrarlo.'}</div>
          ${chk.length ? `<table class="c2-t" style="margin-top:6px"><tbody>${chk.slice(0, 5).map(x => `<tr><td>${x.bloquea ? '<span class="c2-b re">frena</span>' : '<span class="c2-b am">revisar</span>'} ${esc(x.txt)}</td><td class="n">${x.n}</td></tr>`).join('')}</tbody></table>` : ''}</div>`;
      } else cardCierre = `<div class="c2-card"><div class="c2-ini-h"><h3>✅ Cierres al día</h3><button class="c2-btn" onclick="C2.ir('cierres')">Cierres ›</button></div><div class="c2-sub">Todos los meses anteriores están cerrados.</div></div>`;
    }
    return head + iniBuscador() + iniParaHacer() + `<div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));margin-top:12px">${kpis}</div>
      <div class="c2-ini">
        <div class="c2-ini-col">${cardVenc}${cardSem}</div>
        <div class="c2-ini-col">${cardCierre}${cardCtas}</div>
      </div>${cardMes}`;
  }

  // ══ v3.9.147: GRÁFICOS del Resumen del mes — los 12 meses que terminan en el mes elegido ══
  // Resultado de cada mes (barras arriba/abajo del cero) y lo que entró y salió de caja (sin transferencias).
  // Mes cerrado = foto del cierre; mes abierto = calculado al momento. Al pasar el mouse muestra el detalle.
  const _grMes = ym => {
    const c = cierreDe(ym), F = c && c.estado === 'cerrado' && c.foto ? c.foto : C2.fotoMes(ym);
    const res = F.cero ? 0 : (num(F.resultado) || 0);
    return { ym, res, ing: F.caja ? num(F.caja.ingresos) || 0 : null, egr: F.caja ? num(F.caja.egresos) || 0 : null, cerrado: !!(c && c.estado === 'cerrado') };
  };
  const _grCorto = ym => (MESES[Number(ym.slice(5, 7)) - 1] || '').slice(0, 3).toLowerCase() + (ym.slice(5, 7) === '01' ? ' ' + ym.slice(2, 4) : '');
  const _grK = v => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return a >= 1e6 ? s + '$' + (a / 1e6).toLocaleString('es-AR', { maximumFractionDigits: 1 }) + ' M' : a >= 1e3 ? s + '$' + Math.round(a / 1e3).toLocaleString('es-AR') + ' mil' : s + '$' + Math.round(a); };
  // escala con valores redondos (1, 2, 2,5 o 5 × 10ⁿ)
  const _grEscala = (mn, mx, n) => {
    const crudo = (mx - mn) / (n || 3) || 1, p = Math.pow(10, Math.floor(Math.log10(crudo))), f = crudo / p;
    const paso = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
    const a = Math.floor(mn / paso) * paso, b = Math.ceil(mx / paso) * paso, ticks = [];
    for (let v = a; v <= b + paso / 2; v += paso) ticks.push(Math.round(v));
    return { mn: a, mx: b, ticks };
  };
  C2.grTip = function (e, html) {
    let t = document.getElementById('c2-tt'); if (!t) { t = document.createElement('div'); t.id = 'c2-tt'; document.body.appendChild(t); }
    if (!html) { t.style.display = 'none'; return; }
    t.innerHTML = html; t.style.display = 'block';
    const w = t.offsetWidth, x = Math.min(e.clientX + 14, window.innerWidth - w - 8);
    t.style.left = Math.max(8, x) + 'px'; t.style.top = Math.max(8, e.clientY - t.offsetHeight - 12) + 'px';
  };
  function graficosResumen(ym, meses) {
    const lista = meses.filter(m => m <= ym).sort().slice(-12);
    if (lista.length < 2) return '';
    const D = lista.map(_grMes);
    const W = 720, H = 210, L = 64, R = 10, T = 14, B = 26, pw = W - L - R, ph = H - T - B, slot = pw / D.length;
    const tip = s => ` onmousemove="C2.grTip(event,'${esc(s.replace(/\\/g, '\\\\').replace(/'/g, '\\x27'))}')" onmouseleave="C2.grTip(event,'')"`;
    const ejeY = (ticks, y) => { return ticks.map(v => {; return `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="g"/><text x="${L - 8}" y="${y(v) + 4}" class="ax" text-anchor="end">${_grK(v)}</text>`; }).join(''); };
    const ejeX = D.map((d, i) => `<text x="${L + slot * i + slot / 2}" y="${H - 8}" class="ax${d.ym === ym ? ' sel' : ''}" text-anchor="middle">${_grCorto(d.ym)}</text>`).join('');
    // 1) resultado por mes
    const E1 = _grEscala(Math.min(0, ...D.map(d => d.res)), Math.max(0, ...D.map(d => d.res)) || 1, 3), mx = E1.mx, mn = E1.mn;
    const y1 = v => T + (mx - v) / (mx - mn) * ph, bw = Math.min(34, slot * 0.6);
    const barras1 = D.map((d, i) => {
      const x = L + slot * i + (slot - bw) / 2, y0 = y1(0), yv = y1(d.res), h = Math.max(1, Math.abs(yv - y0)), top = Math.min(yv, y0);
      const r = Math.min(4, h / 2), up = d.res >= 0;
      const path = up ? `M${x},${top + h} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${top + h} Z`
        : `M${x},${top} V${top + h - r} Q${x},${top + h} ${x + r},${top + h} H${x + bw - r} Q${x + bw},${top + h} ${x + bw},${top + h - r} V${top} Z`;
      return `<g class="hit"${tip(`<b>${nomMes(d.ym)}</b>${d.cerrado ? ' 🔒' : ' · abierto'}<br>Resultado: <b>${$c(d.res)}</b>`)} onclick="C2.resMes='${d.ym}';C2.render()"><rect x="${L + slot * i}" y="${T}" width="${slot}" height="${ph}" fill="transparent"/><path d="${path}" class="${up ? 'bp' : 'bn'}${d.ym === ym ? '' : ' dim'}"/></g>`;
    }).join('');
    const sel = D.find(d => d.ym === ym), ySel = y1(sel.res), iSel = D.indexOf(sel);
    const lblSel = `<text x="${L + slot * iSel + slot / 2}" y="${sel.res >= 0 ? ySel - 6 : y1(0) - 6}" class="lv" text-anchor="middle">${_grK(sel.res)}</text>`;   // el de un mes en pérdida va arriba del cero
    const prom = D.reduce((a, d) => a + d.res, 0) / D.length, pos = D.filter(d => d.res >= 0).length;
    const g1 = `<svg viewBox="0 0 ${W} ${H}" class="c2-gr" role="img" aria-label="Resultado de cada mes, ${esc(nomMes(lista[0]))} a ${esc(nomMes(lista[lista.length - 1]))}">${ejeY(E1.ticks, y1)}${barras1}<line x1="${L}" x2="${W - R}" y1="${y1(0)}" y2="${y1(0)}" class="z"/>${lblSel}${ejeX}</svg>`;
    // 2) entró y salió de caja
    const D2 = D.filter(d => d.ing !== null);
    let g2 = '';
    if (D2.length >= 2) {
      const E2 = _grEscala(0, Math.max(1, ...D.map(d => Math.max(d.ing || 0, d.egr || 0))), 3), mx2 = E2.mx, y2 = v => T + (mx2 - v) / mx2 * ph, b2 = Math.min(18, slot * 0.32);
      const barra = (x, v, cls) => { const yv = y2(v), h = Math.max(0, T + ph - yv), r = Math.min(4, h / 2); return h < 0.5 ? '' : `<path d="M${x},${T + ph} V${yv + r} Q${x},${yv} ${x + r},${yv} H${x + b2 - r} Q${x + b2},${yv} ${x + b2},${yv + r} V${T + ph} Z" class="${cls}"/>`; };
      const barras2 = D.map((d, i) => { if (d.ing === null) return ''; const cx = L + slot * i + slot / 2;
        return `<g class="hit"${tip(`<b>${nomMes(d.ym)}</b><br>Entró: <b>${$c(d.ing)}</b><br>Salió: <b>${$c(d.egr)}</b><br>Diferencia: <b>${$c(d.ing - d.egr)}</b>`)}><rect x="${L + slot * i}" y="${T}" width="${slot}" height="${ph}" fill="transparent"/>${barra(cx - b2 - 1, d.ing, 'bp' + (d.ym === ym ? '' : ' dim'))}${barra(cx + 1, d.egr, 'bs' + (d.ym === ym ? '' : ' dim'))}</g>`; }).join('');
      const ejeY2 = E2.ticks.map(v => {; return `<line x1="${L}" x2="${W - R}" y1="${y2(v)}" y2="${y2(v)}" class="g"/><text x="${L - 8}" y="${y2(v) + 4}" class="ax" text-anchor="end">${_grK(v)}</text>`; }).join('');
      g2 = `<div class="c2-card"><div class="c2-gr-h"><h3>Entró y salió de caja por mes</h3><div class="c2-gr-ley"><span><i class="bp"></i>Entró</span><span><i class="bs"></i>Salió</span></div></div>
        <div class="c2-sub">Todo lo que entró y salió de las cuentas en cada mes (sin las transferencias entre cuentas propias).</div>
        <svg viewBox="0 0 ${W} ${H}" class="c2-gr" role="img" aria-label="Entró y salió de caja por mes"><defs><pattern id="c2-rayas" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="var(--c2-neg)"/><line x1="0" y1="0" x2="0" y2="6" stroke="rgba(255,255,255,.45)" stroke-width="2"/></pattern></defs>${ejeY2}${barras2}<line x1="${L}" x2="${W - R}" y1="${T + ph}" y2="${T + ph}" class="z"/>${ejeX}</svg></div>`;
    }
    const tabla = `<details class="c2-gr-tabla"><summary>Ver los números en una tabla</summary><table class="c2-t" style="margin-top:6px"><thead><tr><th>Mes</th><th class="n">Resultado</th><th class="n">Entró</th><th class="n">Salió</th></tr></thead><tbody>${D.slice().reverse().map(d => `<tr><td>${nomMes(d.ym)}${d.cerrado ? ' 🔒' : ''}</td><td class="n ${d.res < 0 ? 'neg' : 'pos'}" style="font-weight:700">${$c(d.res)}</td><td class="n">${d.ing === null ? '—' : $c(d.ing)}</td><td class="n">${d.egr === null ? '—' : $c(d.egr)}</td></tr>`).join('')}</tbody></table></details>`;
    return `<div class="c2-gr-wrap"><div class="c2-card"><div class="c2-gr-h"><h3>Resultado de cada mes</h3><div class="c2-f" style="font-size:var(--c2-fs-sm)">Promedio <b class="${prom < 0 ? 'neg' : 'pos'}">${$c(Math.round(prom))}</b> · ${pos} de ${D.length} meses con ganancia</div></div>
      <div class="c2-sub">Los últimos ${D.length} meses hasta ${esc(nomMes(ym))}. Arriba del cero ganó, abajo perdió. Tocá una barra para ver ese mes.</div>${g1}</div>${g2}</div>${tabla}`;
  }

  function vistaResumen() {
    const meses = mesesDisponibles();
    if (!C2.resMes || !meses.includes(C2.resMes)) C2.resMes = meses[0];
    const ym = C2.resMes, ant = mesAnterior(ym), ci = cierreDe(ym), ca = cierreDe(ant);
    const F = ci && ci.estado === 'cerrado' && ci.foto ? ci.foto : C2.fotoMes(ym);
    const Cmp = ca && ca.estado === 'cerrado' && ca.foto ? ca.foto : (meses.includes(ant) ? C2.fotoMes(ant) : null);
    const estado = ci && ci.estado === 'cerrado' ? `<span class="c2-b gy">🔒 cerrado · foto del ${fD(String(ci.cerrado_at).slice(0, 10))}</span>` : `<span class="c2-b gr">🟢 abierto · en vivo</span>`;
    return `${kicker()}<div class="c2-h1">Resumen del mes</div>
      <div class="c2-sub">Números del mes ${ci && ci.estado === 'cerrado' ? 'tal como quedaron al cerrarlo' : 'actualizados al momento'}, comparados con el mes anterior.</div>
      <div class="c2-fil"><select onchange="C2.resMes=this.value;C2.render()">${meses.map(m => `<option value="${m}"${m === ym ? ' selected' : ''}>${nomMes(m)}${cierreDe(m) && cierreDe(m).estado === 'cerrado' ? ' 🔒' : ''}</option>`).join('')}</select>${estado}
        <button class="c2-btn" onclick="C2.imprimirFoto('${ym}')">🖨️ Imprimir / PDF</button><button data-dl="1" class="c2-btn" onclick="C2.excelFoto('${ym}')">📊 Excel</button></div>
      ${resumenSimple(F)}
      <details class="c2-mas" style="margin-top:6px"><summary>Ver detalle completo y comparación con ${esc(nomMes(ant))}</summary><div style="padding:0 16px 16px">
      ${(() => { try { return graficosResumen(ym, meses); } catch (e) { console.warn('gráficos:', e); return ''; } })()}
      ${fotoHTML(F, Cmp)}</div></details>`;
  }
  // v3.9.197: Resumen simple → la ganancia del mes en grande y de dónde viene, una fila por origen con "ver ›".
  // Mismos números que la planilla "Resultado del mes" (todo cuenta cuando se cobra); solo cambia cómo se muestra.
  function resumenSimple(F) {
    if (F.base !== 'cobrada') return '';   // fotos viejas: se ven como siempre, en el detalle
    const porCat = (F.gastos && F.gastos.porCat) || [];
    const gIng = F.gastos.ingresos !== undefined ? F.gastos.ingresos : porCat.reduce((a, g) => a + (g.ingreso || 0), 0);
    const gEgr = F.gastos.egresos !== undefined ? F.gastos.egresos : porCat.reduce((a, g) => a + (g.egreso || 0), 0);
    const nn = (o, t1, tn) => o && o.n ? o.n + ' ' + (o.n === 1 ? t1 : tn) : '';
    const banco = (sec) => `C2.ir('${sec}');C2.copId=null;C2.copTab='abonadas';C2.abMes='${F.mes}';C2.render()`;   // v3.9.204
    const soc = (sec) => `C2.ir('${sec}');C2.socId=null;C2.socTab='abonadas';C2.abMes='${F.mes}';C2.render()`;
    const filas = [
      ['Comercializadora', F.ops.retribCobrada !== undefined ? 'créditos liquidados en el mes + retribuciones que pagó el banco en el mes' : 'créditos liquidados en el mes · ganancia cobrada', F.ops.gananciaCobrada, `C2.ir('liquidacion')`, nn(F.ops, 'crédito', 'créditos')],
      ['Trámites de Córdoba', 'cobrado − pagado de los trámites', F.tramites.resultado, `C2.ir('tramites')`, nn(F.tramites, 'trámite', 'trámites')],
      ['Copias Registrales', 'lo que el banco pagó − gastos (sin IVA)', cpTot(F), banco('copias'), nn(F.copias, 'cobrada', 'cobradas')],
      ['Empleado de Banco', 'lo que el banco pagó − gastos (sin IVA)', ebTot(F), banco('empbanco'), nn(F.empbanco, 'cobrada', 'cobradas')],
      ['Informes Banco', 'lo que el banco pagó − gastos (sin IVA)', ibTot(F), banco('infbanco'), nn(F.infbanco, 'cobrado', 'cobrados')],
      ['Cancelación de Prendas', 'lo que el banco pagó − gastos (sin IVA)', cnTot(F), banco('cancel'), nn(F.cancel, 'cobrada', 'cobradas')],
      ['Resto del País', 'lo que el banco pagó − gastos (sin IVA)', rpTot(F), banco('restopais'), nn(F.restopais, 'cobrada', 'cobradas')],
      ['Sociedades', 'lo que pagó el cliente − gastos (sin IVA)', soTot(F), soc('sociedades'), nn(F.sociedades, 'cobrada', 'cobradas')],
      ['John Deere', 'lo que pagó John Deere − gastos (sin IVA)', jdTot(F), soc('johndeere'), nn(F.johndeere, 'cobrada', 'cobradas')],
      ['Formularios', 'cobro − costo de los usados en el mes', fmTot(F), `C2.ir('formularios')`, ''],
      ['Escribanía', 'cobro − costo de los envíos del mes', esTot(F), `C2.ir('escribania')`, ''],
      ['Facturas hechas a mano', 'lo cobrado en el mes, sin IVA', F.facprop ? F.facprop.resultado : 0, `C2.facF.estado='todas';C2.facF.origen='manual';C2.ir('facturas')`, nn(F.facprop, 'factura', 'facturas')],
      ['Otros ingresos en Caja', 'entradas cargadas en Caja con categoría', gIng, `C2.gastTab='resumen';C2.ir('gastos')`, ''],
      ['Gastos', 'salidas cargadas en Caja con categoría (sin IVA)', -gEgr, `C2.gastTab='resumen';C2.ir('gastos')`, ''],
      ['Sueldos', 'costo empresa del mes (haberes + cargas)', -sTot(F), `C2.ir('sueldos')`, ''],
      ['Impuesto a las Ganancias', F.ganancias && F.ganancias.ret ? 'lo pagado a ARCA y lo retenido en el mes' : 'lo pagado a ARCA en el mes', -(F.ganancias ? F.ganancias.pagado : 0), `C2.ir('ganancias')`, ''],
      ['Ingresos Brutos', 'retenciones de IIBB en los cobros del mes', -(F.ganancias ? F.ganancias.iibb || 0 : 0), `C2.facF.mes='${F.mes}';C2.ir('facturas')`, '']
    ].filter(r => Math.abs(r[2] || 0) >= 0.5);
    const tot = F.cero ? 0 : r2(filas.reduce((a, r) => a + (r[2] || 0), 0));
    const ver = js => C2.puedeSeccion((js.match(/C2\.ir\('([a-z0-9]+)'\)/) || [])[1] || '') ? `<a href="#" onclick="${js};return false" style="white-space:nowrap">ver ›</a>` : '';
    return `
      <div class="c2-franja" style="grid-template-columns:1fr">
        <div style="padding:18px 20px"><div class="l">Ganancia del mes${F.cero ? ' · cerrado en $0 por excepción' : ''}</div><div class="v" style="font-size:34px;color:${tot < 0 ? 'var(--c2-neg)' : 'var(--c2-pos)'}">${$c(tot)}</div>
          <div class="c2-f" style="font-size:var(--c2-fs-sm)">Todo cuenta en el mes en que se cobra o se paga · sin IVA ni IIBB</div></div>
      </div>
      <div class="c2-card" style="margin-top:14px"><h3>De dónde viene</h3><div class="c2-sub">Lo verde suma, lo rojo resta. Tocá "ver ›" para ir a cada sección.</div>
        <table class="c2-t" style="margin-top:8px"><tbody>
          ${filas.map(r => `<tr><td><div style="font-weight:700">${r[0]}</div><div class="c2-l2">${r[1]}${r[4] ? ' · ' + r[4] : ''}</div></td><td class="n" style="font-weight:800;font-size:var(--c2-fs-lg)">${sg(r2(r[2]))}</td><td style="text-align:right;width:60px">${ver(r[3])}</td></tr>`).join('') || '<tr><td colspan="3" class="c2-f" style="padding:14px 10px">Todavía no hay nada cobrado ni pagado en el mes.</td></tr>'}
          <tr class="tot"><td>Ganancia del mes</td><td class="n" style="font-size:var(--c2-fs-lg)">${sg(tot)}</td><td></td></tr>
        </tbody></table>
        ${F.cero ? `<div class="c2-note" style="background:var(--c2-pend-bg);margin-top:8px">🔒 Mes cerrado en $0 por excepción: ${esc(F.cero.motivo || '')}</div>` : ''}
      </div>${F.cero ? '' : balanceAreas(F, filas, tot, sg)}`;
  }
  // v3.9.233: 🏢 Balance interno por área = lo que ganó el área − los sueldos de su gente (centro de costo).
  // Lo demás (gastos, formularios, escribanía, impuestos, Administración y sueldos sin centro) va en «General».
  const BAL_AREAS = ['Comer', 'Banco', 'Sociedades', 'John Deere', 'Córdoba'];
  const BAL_FILA = { 'Comercializadora': 'Comer', 'Trámites de Córdoba': 'Córdoba', 'Copias Registrales': 'Banco', 'Empleado de Banco': 'Banco', 'Informes Banco': 'Banco', 'Cancelación de Prendas': 'Banco', 'Resto del País': 'Banco', 'Sociedades': 'Sociedades', 'John Deere': 'John Deere' };
  const balAreaDe = nom => { const n = nomNorm(nom); return BAL_AREAS.find(a => nomNorm(a) === n) || (/^comer/.test(n) ? 'Comer' : /deere/.test(n) ? 'John Deere' : /cordoba/.test(n) ? 'Córdoba' : /banco/.test(n) ? 'Banco' : /sociedad/.test(n) ? 'Sociedades' : 'General'); };
  function balanceAreas(F, filas, tot, sg) {
    if (!F.sueldos || !F.sueldos.porCentro) return '';
    const B = {}; BAL_AREAS.concat('General').forEach(a => { B[a] = { gano: 0, sue: 0, det: [] }; });
    filas.forEach(r => { if (r[0] === 'Sueldos') return; const a = BAL_FILA[r[0]] || 'General'; B[a].gano += r[2] || 0; if (a === 'General') B[a].det.push(r[0]); });
    F.sueldos.porCentro.forEach(c => { B[balAreaDe(c.nombre)].sue += c.costo || 0; });
    const sinCentro = (F.sueldos.porCentro.find(c => c.nombre === 'Sin centro de costo') || {}).costo || 0;
    const fila = a => { const x = B[a], res = r2(x.gano - x.sue); return `<tr><td><div style="font-weight:700">${a}</div>${a === 'General' ? `<div class="c2-l2">gastos, impuestos y lo que no es de un área${x.det.length ? ' · ' + esc(x.det.join(', ')) : ''}</div>` : ''}</td><td class="n">${sg(r2(x.gano))}</td><td class="n">${x.sue >= 0.5 ? sg(-r2(x.sue)) : '—'}</td><td class="n" style="font-weight:800">${sg(res)}</td></tr>`; };
    const T = Object.values(B).reduce((a, x) => ({ g: a.g + x.gano, s: a.s + x.sue }), { g: 0, s: 0 });
    return `<div class="c2-card" style="margin-top:14px"><h3>🏢 Balance por área</h3><div class="c2-sub">Lo que ganó cada área menos los sueldos de su gente (según el centro de costo de cada empleado). Gastos, impuestos y Administración van en «General».</div>
        ${sinCentro >= 0.5 ? `<div class="c2-note" style="background:var(--c2-pend-bg);margin:8px 0 0">Hay ${$c(sinCentro)} de sueldos de empleados sin centro de costo: van a «General». Asignáselo en Sueldos → Empleados → Editar.</div>` : ''}
        <div style="overflow-x:auto"><table class="c2-t" style="margin-top:8px;min-width:0"><thead><tr><th>Área</th><th class="n">Ganó</th><th class="n">Sueldos</th><th class="n">Resultado</th></tr></thead><tbody>
          ${BAL_AREAS.map(fila).join('')}${fila('General')}
          <tr class="tot"><td>Total</td><td class="n">${sg(r2(T.g))}</td><td class="n">${sg(-r2(T.s))}</td><td class="n">${sg(tot)}</td></tr>
        </tbody></table></div></div>`;
  }

  // ── CIERRES DE MES ──
  function vistaCierres() {
    const head = `${kicker()}<div class="c2-h1">Cierres de mes</div>
      <div class="c2-sub">Al cerrar un mes queda guardada una foto de sus números y ya no se pueden cargar movimientos con fecha de ese mes.</div>`;
    if (!C2.cierresOk) return sinSQL(head);
    if (!C2.caja.ok) return head + aviso('Caja y bancos no está disponible', 'Esta sección necesita Caja y bancos. Probá con 🔄 Actualizar datos.');
    if (C2.cierreMes) return vistaCierreMes(C2.cierreMes);
    const meses = mesesDisponibles(), mesHoy = hoy().slice(0, 7);
    const filas = meses.map(m => {
      const c = cierreDe(m), cerrado = c && c.estado === 'cerrado';
      const est = cerrado ? `<span class="c2-b gy">🔒 Cerrado</span>` : m === mesHoy ? `<span class="c2-b bl">En curso</span>` : c && c.estado === 'reabierto' ? `<span class="c2-b am">Reabierto</span>` : `<span class="c2-b gr">🟢 Abierto</span>`;
      const det = cerrado ? `${esc(c.cerrado_por || '—')} · ${fD(String(c.cerrado_at).slice(0, 10))}` : c && c.estado === 'reabierto' ? `por ${esc(c.reabierto_por || '—')}: ${esc(c.motivo_reapertura || '')}` : '';
      return `<tr class="click" onclick="C2.cierreMes='${m}';C2.render()"><td style="font-weight:800">${nomMes(m)}</td><td>${est}</td><td class="c2-f">${det}</td>
        <td class="n">${cerrado && c.foto ? `<span class="${c.foto.resultado < 0 ? 'neg' : 'pos'}" style="font-weight:800">${$c(c.foto.resultado)}</span>` : ''}</td>
        <td style="text-align:right"><button class="c2-btn" style="padding:3px 10px;font-size:var(--c2-fs-sm)">${cerrado ? 'Ver' : m === mesHoy ? 'Ver' : 'Revisar y cerrar'}</button></td></tr>`;
    }).join('');
    return head + `<div class="c2-sub">Cerrar un mes guarda una foto de sus números y bloquea sus movimientos. ${C2.puedeCerrar() ? 'Tu usuario puede cerrar y reabrir meses.' : 'Solo lectura: con tu usuario podés consultar, pero no cerrar ni reabrir meses.'}</div>
      <div class="c2-card" style="margin-top:16px"><table class="c2-t"><thead><tr><th>Mes</th><th>Estado</th><th>Detalle</th><th class="n">Resultado</th><th></th></tr></thead><tbody>${filas}</tbody></table></div>`;
  }

  function vistaCierreMes(ym) {
    const c = cierreDe(ym), cerrado = c && c.estado === 'cerrado', mesHoy = hoy().slice(0, 7), fin = finMes(ym);
    const w = C2.puedeCerrar();
    const volver = `<div class="c2-kick"><a href="#" onclick="C2.cierreMes=null;C2.render();return false" style="color:inherit">← Cierres de mes</a></div>`;
    if (cerrado) {
      const conc = c.conciliacion || [];
      return volver + `<div class="c2-h1">${nomMes(ym)} <span class="c2-b gy" style="font-size:var(--c2-fs);vertical-align:middle">🔒 Cerrado</span></div>
        <div class="c2-sub">Cerrado por <b>${esc(c.cerrado_por || '—')}</b> el ${fD(String(c.cerrado_at).slice(0, 10))}. Los movimientos de este mes están bloqueados.</div>
        <div class="c2-fil"><button class="c2-btn" onclick="C2.imprimirFoto('${ym}')">🖨️ Imprimir / PDF</button><button data-dl="1" class="c2-btn" onclick="C2.excelFoto('${ym}')">📊 Excel</button>
          ${w ? `<button class="c2-btn" style="color:var(--c2-neg);border-color:var(--c2-neg-line)" onclick="C2.abrirReabrir('${ym}')">🔓 Reabrir mes</button>` : ''}</div>
        ${conc.length ? `<div class="c2-card"><h3>Conciliación con el extracto</h3><table class="c2-t" style="margin-top:8px"><thead><tr><th>Cuenta</th><th class="n">Saldo sistema</th><th class="n">Saldo extracto</th><th class="n">Diferencia</th><th>Motivo</th></tr></thead><tbody>
          ${conc.map(x => `<tr><td>${esc(x.nombre)}</td><td class="n">${$c(x.sistema)}</td><td class="n">${$c(x.extracto)}</td><td class="n">${Math.abs(x.dif) < 0.01 ? '<span class="c2-b gr">✓</span>' : `<span class="neg" style="font-weight:800">${$c(x.dif)}</span>`}</td><td>${esc(x.motivo || '')}</td></tr>`).join('')}</tbody></table></div>` : ''}
        ${c.foto ? fotoHTML(c.foto, null) : ''}`;
    }
    const F = C2.fotoMes(ym);
    const chk = C2.checklistMes(ym);
    const bloq = chk.filter(x => x.bloquea && x.n);
    const dr = C2.concDraft[ym] = C2.concDraft[ym] || {};
    const filasConc = F.cuentas.map(cu => {
      const v = dr[cu.id] || {}; const ext = numIn(v.extracto); const dif = ext === null ? null : Math.round((ext - cu.saldoFin) * 100) / 100;
      return `<tr><td>${esc(cu.nombre)}</td><td class="n" style="font-weight:700">${$c(cu.saldoFin)}</td>
        <td class="n"><input type="text" inputmode="decimal" value="${esc(v.extracto || '')}" placeholder="saldo del extracto" style="width:150px;text-align:right;border:1.5px solid var(--line);border-radius:8px;padding:6px 8px" ${w ? '' : 'disabled'} onchange="C2.concSet('${ym}',${cu.id},'extracto',this.value)"></td>
        <td class="n">${dif === null ? '<span class="c2-f">—</span>' : Math.abs(dif) < 0.01 ? '<span class="c2-b gr">✓ coincide</span>' : `<span class="neg" style="font-weight:800">${$c(dif)}</span>`}</td>
        <td>${dif !== null && Math.abs(dif) >= 0.01 ? `<input type="text" value="${esc(v.motivo || '')}" placeholder="Motivo de la diferencia" style="width:100%;min-width:180px;border:1.5px solid var(--c2-neg-line);border-radius:8px;padding:6px 8px" ${w ? '' : 'disabled'} onchange="C2.concSet('${ym}',${cu.id},'motivo',this.value)">` : ''}</td></tr>`;
    }).join('');
    const terminado = ym < mesHoy;
    return volver + `<div class="c2-h1">${nomMes(ym)} ${c && c.estado === 'reabierto' ? '<span class="c2-b am" style="font-size:var(--c2-fs);vertical-align:middle">Reabierto</span>' : ''}</div>
      <div class="c2-sub">${c && c.estado === 'reabierto' ? `Reabierto por <b>${esc(c.reabierto_por || '—')}</b> el ${fD(String(c.reabierto_at).slice(0, 10))}: ${esc(c.motivo_reapertura || '')}. ` : ''}Revisá lo pendiente, conciliá las cuentas con el extracto al ${fD(fin)} y cerrá.</div>
      <div class="c2-card" style="margin-top:14px"><h3>1 · Revisión</h3>
        <table class="c2-t" style="margin-top:8px"><tbody>${chk.map(x => `<tr><td>${x.n ? (x.bloquea ? '⚠️' : 'ℹ️') : '✅'} ${esc(x.txt)}</td><td class="n">${x.n ? `${x.n} · ${$c(x.monto)}` : '<span class="c2-f">nada</span>'}</td>
          <td style="text-align:right">${x.n && x.tab === 'retribucion' ? `<a href="#" onclick="${rfIr()};return false">ver ›</a>` : x.n && x.tab === 'sueldos' ? `<a href="#" onclick="C2.sueF={periodo:'${ym}',empresa:'',centro:'',estado:''};C2.sueTab='liquidaciones';C2.ir('sueldos');return false">ver ›</a>` : x.n && x.tab === 'gastos' ? `<a href="#" onclick="C2.ir('gastos');return false">ver ›</a>` : x.n && (x.tab === 'copias' || x.tab === 'empbanco') ? `<a href="#" onclick="${x.est === 'fac' ? "C2.copTab='facturas'" : "C2.copTab='copias';C2.copF={q:'',estado:'" + x.est + "',zona:''};C2._copFNext={estado:'" + x.est + "'}"};C2.ir('${x.tab}');return false">ver ›</a>` : x.n && x.tab === 'sociedades' ? `<a href="#" onclick="C2.socTab='operaciones';C2.socF={q:'',estado:'${x.est}'};C2.ir('sociedades');return false">ver ›</a>` : x.n && x.tab !== 'cba' ? `<a href="#" onclick="C2.cpTab='${x.tab}';C2.ir('cobrarpagar');return false">ver ›</a>` : x.n ? `<a href="#" onclick="C2.trF.solo='ef';C2.ir('tramites');return false">ver ›</a>` : ''}</td></tr>`).join('')}</tbody></table>
        <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">⚠️ conviene regularizarlo antes de cerrar (si cerrás igual, queda anotado en el cierre). ℹ️ es informativo.</div></div>
      <div class="c2-card"><h3>2 · Conciliación con el extracto</h3><div class="c2-sub">Cargá el saldo de cada cuenta según el extracto al ${fD(fin)}. Si no coincide con el del sistema, escribí el motivo.</div>
        <div style="overflow-x:auto"><table class="c2-t" style="margin-top:8px;min-width:760px"><thead><tr><th>Cuenta</th><th class="n">Saldo sistema</th><th class="n">Saldo extracto</th><th class="n">Diferencia</th><th>Motivo</th></tr></thead><tbody>${filasConc}</tbody></table></div></div>
      <div class="c2-card"><h3>3 · Cerrar</h3>
        ${!terminado ? `<div class="c2-note">El mes todavía no terminó: se puede cerrar a partir del ${fD(diaDespues(fin))}.</div>`
        : w ? `${bloq.length ? `<div class="c2-note" style="background:var(--c2-pend-bg);margin-bottom:10px">Hay ${bloq.reduce((a, x) => a + x.n, 0)} pendiente(s) marcados con ⚠️. Podés cerrar igual: quedan anotados en el cierre.</div>` : ''}
          <div class="c2-err" id="c2-cierre-err" style="display:none;margin-bottom:10px;padding:8px 10px;border-radius:8px;background:var(--c2-neg-bg);color:var(--c2-neg);font-size:var(--c2-fs-sm);font-weight:600"></div>
          <label style="display:flex;gap:8px;align-items:center;margin-bottom:8px;font-size:var(--c2-fs-sm);font-weight:700"><input type="checkbox" id="c2-cero" onchange="document.getElementById('c2-cero-box').style.display=this.checked?'block':'none'"> Cerrar con resultado $0 (excepción)</label>
          <div id="c2-cero-box" style="display:none;margin-bottom:10px"><input type="text" id="c2-cero-mot" placeholder="Motivo (obligatorio). Ej.: mes de arranque, sin ganancia" style="width:100%;max-width:460px;border:1.5px solid var(--line);border-radius:8px;padding:7px 9px">
            <div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:4px">El Resultado del mes queda en $0 (el calculado queda anotado). Las cuentas sin saldo del extracto se toman con el saldo del sistema.</div></div>
          <button class="c2-btn pri" onclick="C2.cerrarMes('${ym}')">🔒 Cerrar ${nomMes(ym)}</button>
          <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Al cerrar se guarda la foto de abajo y se bloquean los movimientos con fecha de ${nomMes(ym)}.</div>`
        : '<div class="c2-sub">Solo lectura: con tu usuario podés consultar, pero no cerrar ni reabrir meses.</div>'}</div>
      <div class="c2-h1" style="font-size:var(--c2-fs-xl);margin-top:22px">Vista previa de la foto</div>
      ${fotoHTML(F, null)}`;
  }
  const diaDespues = f => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

  C2.concSet = function (ym, ctaId, campo, v) { const d = C2.concDraft[ym] = C2.concDraft[ym] || {}; (d[ctaId] = d[ctaId] || {})[campo] = v; C2.render(); };

  C2.cerrarMes = async function (ym) {
    const e = t => { const x = document.getElementById('c2-cierre-err'); if (x) { x.textContent = t; x.style.display = t ? 'block' : 'none'; } };
    if (!C2.puedeCerrar()) return;
    if (ym >= hoy().slice(0, 7)) return e('El mes todavía no terminó');
    const F = C2.fotoMes(ym), dr = C2.concDraft[ym] || {};
    const cero = !!document.getElementById('c2-cero')?.checked, motCero = String(document.getElementById('c2-cero-mot')?.value || '').trim();   // v3.9.131
    if (cero && motCero.length < 3) return e('Escribí el motivo para cerrar en $0');
    const conc = [];
    for (const cu of F.cuentas) {
      const v = dr[cu.id] || {}; let ext = numIn(v.extracto);
      if (ext === null && cero) ext = cu.saldoFin;   // v3.9.131: cerrando en $0, sin extracto se toma el saldo del sistema
      if (ext === null) return e('Falta el saldo del extracto de ' + cu.nombre);
      const dif = Math.round((ext - cu.saldoFin) * 100) / 100;
      if (Math.abs(dif) >= 0.01 && String(v.motivo || '').trim().length < 3) return e('Escribí el motivo de la diferencia en ' + cu.nombre);
      conc.push({ cuenta_id: cu.id, nombre: cu.nombre, sistema: cu.saldoFin, extracto: ext, dif, motivo: Math.abs(dif) >= 0.01 ? String(v.motivo).trim() : null });
    }
    const pend = C2.checklistMes(ym).filter(x => x.n).map(x => ({ txt: x.txt, n: x.n, monto: x.monto, bloquea: x.bloquea }));
    F.pendientes = pend;
    if (cero) { F.cero = { calculado: F.resultado, motivo: motCero, por: quien() }; F.resultado = 0; }   // v3.9.131: cerrado en $0 por excepción
    e(''); document.querySelectorAll('#v-contabilidad2 .c2-btn.pri').forEach(b => { b.disabled = true; });
    const row = { mes: ym, estado: 'cerrado', cerrado_por: quien(), cerrado_at: new Date().toISOString(), foto: F, conciliacion: conc };
    const res = await SB.from('c2_cierres').upsert(row, { onConflict: 'mes' });
    if (res.error) { document.querySelectorAll('#v-contabilidad2 .c2-btn.pri').forEach(b => { b.disabled = false; }); return e('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_cierres', ym, [{ campo: 'cierre', ant: null, nuevo: 'cerrado · resultado ' + Math.round(F.resultado) + (F.cero ? ' (en $0 por excepción, calculado ' + Math.round(F.cero.calculado) + ': ' + F.cero.motivo + ')' : '') + (pend.length ? ' · ' + pend.length + ' pendiente(s)' : '') }]);
    delete C2.concDraft[ym];
    toast(nomMes(ym) + ' cerrado 🔒', 'ok');
    await cargarCierres(); C2.render();
  };

  C2.abrirReabrir = function (ym) {
    if (!C2.puedeCerrar()) return;
    C2.modal('🔓 Reabrir ' + nomMes(ym), `<div style="margin-bottom:10px">Al reabrir se vuelven a poder cargar, cambiar y anular movimientos de ${nomMes(ym)}. La foto anterior queda guardada hasta que lo vuelvas a cerrar.</div>
      <label>Motivo (obligatorio)<input type="text" id="c2r-mot" placeholder="Ej.: faltó cargar un gasto"></label>`,
      `<button class="c2-btn" style="background:var(--c2-neg);border-color:var(--c2-neg);color:#fff" onclick="C2.confirmarReabrir('${ym}')">Reabrir</button>`);
  };
  C2.confirmarReabrir = async function (ym) {
    const mot = String(val('c2r-mot') || '').trim();
    if (mot.length < 3) return mErr('Escribí el motivo');
    bloquear(true); mErr('');
    const res = await SB.from('c2_cierres').update({ estado: 'reabierto', reabierto_por: quien(), reabierto_at: new Date().toISOString(), motivo_reapertura: mot }).eq('mes', ym);
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_cierres', ym, [{ campo: 'reapertura', ant: 'cerrado', nuevo: 'reabierto · ' + mot }]);
    C2.cerrarModal(); toast(nomMes(ym) + ' reabierto', 'ok');
    await cargarCierres(); C2.render();
  };

  // ── imprimir / Excel de la foto ──
  function fotoPara(ym) { const c = cierreDe(ym); return c && c.estado === 'cerrado' && c.foto ? c.foto : C2.fotoMes(ym); }
  C2.imprimirFoto = function (ym) {
    const F = fotoPara(ym), c = cierreDe(ym), cerrado = c && c.estado === 'cerrado';
    const conc = cerrado ? (c.conciliacion || []) : [];
    const css = `body{font-family:Arial,sans-serif;color:#1c1917;padding:18px;font-size:12px}h1{font-size:20px;margin:0}h3{font-size:13px;margin:16px 0 6px;color:#c2410c}
      .sub{color:#57534e;margin:3px 0 12px}.k{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.k div{border:1px solid #e7e5e4;border-radius:8px;padding:6px 10px;min-width:120px}.k b{display:block;font-size:15px}
      table{width:100%;border-collapse:collapse;margin-bottom:6px}td,th{border-bottom:1px solid #e7e5e4;padding:4px 6px;text-align:left}th{font-size:10px;text-transform:uppercase;color:#78716c}.n{text-align:right;white-space:nowrap}.t td{font-weight:700;background:#fff7f1}
      @media print{@page{size:A4;margin:1.4cm}body{padding:0}}`;
    const O = F.ops, tr = (a, b) => `<tr><td>${a}</td><td class="n">${b}</td></tr>`;
    const html = `<html><head><title>${nomMes(ym)} — Contabilidad</title><style>${css}</style></head><body>
      <h1>LUKAYA! · ${nomMes(ym)}</h1><div class="sub">${cerrado ? `Cierre de mes · cerrado por ${esc(c.cerrado_por || '—')} el ${fD(String(c.cerrado_at).slice(0, 10))}` : 'Resumen del mes (abierto, valores al ' + fD(hoy()) + ')'}</div>
      <div class="k"><div>Operaciones<b>${O.n}</b></div><div>Ganancia cobrada<b>${$c(O.gananciaCobrada)}</b></div><div>Gastos netos<b>${$c(gTot(F))}</b></div><div>Resultado trámites<b>${$c(F.tramites.resultado)}</b></div><div>Sueldos (costo empresa)<b>${$c(-sTot(F))}</b></div><div>Resultado copias<b>${$c(cpTot(F))}</b></div><div>Resultado Empleado de Banco<b>${$c(ebTot(F))}</b></div><div>Resultado Informes Banco<b>${$c(ibTot(F))}</b></div><div>Resultado Cancelación de Prendas<b>${$c(cnTot(F))}</b></div><div>Resultado Resto del País<b>${$c(rpTot(F))}</b></div><div>Resultado sociedades<b>${$c(soTot(F))}</b></div><div>Resultado John Deere<b>${$c(jdTot(F))}</b></div><div>Resultado del mes<b>${$c(F.resultado)}</b></div></div>
      <h3>Operaciones del mes</h3><table>${tr('Cantidad', O.n)}${tr('Volumen', $c(O.volumen))}${tr('Comisión bruta', $c(O.bruta))}${tr('Impuesto al crédito', $c(O.imp))}${tr('Comisión LUKAYA', $c(O.comLuk))}${tr('Retribución bancos', $c(O.retrib))}${tr('Comisión gestores', $c(O.gest))}${tr('Comisiones comerciales', $c(O.comCom))}${tr('Pagos extras', $c(O.extras))}<tr class="t"><td>Ganancia devengada</td><td class="n">${$c(O.ganancia)}</td></tr>${tr('Ganancia cobrada', $c(O.gananciaCobrada))}</table>
      <h3>Resultado del mes</h3><table>${tr('Operaciones del mes · Ganancia cobrada', $c(O.gananciaCobrada))}${tr('Gastos por categoría · Gastos netos', $c(gTot(F)))}${tr('Trámites de Córdoba · Resultado', $c(F.tramites.resultado))}${tr('Sueldos · Costo empresa del mes trabajado', $c(-sTot(F)))}${tr('Copias Registrales · Facturado − gastos', $c(cpTot(F)))}${tr('Formularios · Cobro − costo', $c(fmTot(F)))}${tr('Escribanía · Cobro − costo', $c(esTot(F)))}<tr class="t"><td>Resultado del mes (sin IIBB)${F.cero ? ' · cerrado en $0 por excepción (calculado ' + $c(F.cero.calculado) + ')' : ''}</td><td class="n">${$c(F.resultado)}</td></tr></table>
      <h3>Gastos por categoría</h3><table>${F.gastos.porCat.map(g => tr(esc(g.nombre), $c(gNet(g)))).join('')}<tr class="t"><td>Total gastos netos</td><td class="n">${$c(gTot(F))}</td></tr></table>
      <h3>Trámites de Córdoba</h3><table>${tr('Ingresos', $c(F.tramites.ingresos))}${tr('Egresos', $c(F.tramites.egresos))}<tr class="t"><td>Resultado</td><td class="n">${$c(F.tramites.resultado)}</td></tr></table>
      ${F.copias ? `<h3>Copias Registrales</h3><table>${tr('Copias facturadas', F.copias.n)}${tr('Facturado al banco', $c(F.copias.cobro))}${tr('Gastos de esas copias', $c(-F.copias.gastos))}${F.copias.iva && Math.abs(F.copias.cobro - F.copias.iva - F.copias.gastos - F.copias.resultado) < 1 ? tr('IVA (no es ganancia)', $c(-F.copias.iva)) : ''}<tr class="t"><td>Resultado</td><td class="n">${$c(F.copias.resultado)}</td></tr></table>` : ''}
      ${F.empbanco && F.empbanco.n ? `<h3>Empleado de Banco</h3><table>${tr('Operaciones facturadas', F.empbanco.n)}${tr('Facturado al banco', $c(F.empbanco.cobro))}${tr('Gastos de esas operaciones', $c(-F.empbanco.gastos))}${F.empbanco.iva && Math.abs(F.empbanco.cobro - F.empbanco.iva - F.empbanco.gastos - F.empbanco.resultado) < 1 ? tr('IVA (no es ganancia)', $c(-F.empbanco.iva)) : ''}<tr class="t"><td>Resultado</td><td class="n">${$c(F.empbanco.resultado)}</td></tr></table>` : ''}
      ${F.infbanco && F.infbanco.n ? `<h3>Informes Banco</h3><table>${tr('Operaciones facturadas', F.infbanco.n)}${tr('Facturado al banco', $c(F.infbanco.cobro))}${tr('Gastos de esas operaciones', $c(-F.infbanco.gastos))}${F.infbanco.iva && Math.abs(F.infbanco.cobro - F.infbanco.iva - F.infbanco.gastos - F.infbanco.resultado) < 1 ? tr('IVA (no es ganancia)', $c(-F.infbanco.iva)) : ''}<tr class="t"><td>Resultado</td><td class="n">${$c(F.infbanco.resultado)}</td></tr></table>` : ''}
      ${F.cancel && F.cancel.n ? `<h3>Cancelación de Prendas</h3><table>${tr('Cancelaciones facturadas', F.cancel.n)}${tr('Facturado al banco', $c(F.cancel.cobro))}${tr('Gastos de esas cancelaciones', $c(-F.cancel.gastos))}${F.cancel.iva && Math.abs(F.cancel.cobro - F.cancel.iva - F.cancel.gastos - F.cancel.resultado) < 1 ? tr('IVA (no es ganancia)', $c(-F.cancel.iva)) : ''}<tr class="t"><td>Resultado</td><td class="n">${$c(F.cancel.resultado)}</td></tr></table>` : ''}
      ${F.restopais && F.restopais.n ? `<h3>Resto del País</h3><table>${tr('Operaciones facturadas', F.restopais.n)}${tr('Facturado al banco', $c(F.restopais.cobro))}${tr('Gastos de esas operaciones', $c(-F.restopais.gastos))}${F.restopais.iva && Math.abs(F.restopais.cobro - F.restopais.iva - F.restopais.gastos - F.restopais.resultado) < 1 ? tr('IVA (no es ganancia)', $c(-F.restopais.iva)) : ''}<tr class="t"><td>Resultado</td><td class="n">${$c(F.restopais.resultado)}</td></tr></table>` : ''}
      ${F.sociedades ? `<h3>Sociedades</h3><table>${tr('Operaciones facturadas', F.sociedades.n)}${tr('Facturado a clientes', $c(F.sociedades.cobro))}${tr('Gastos de esas operaciones', $c(-F.sociedades.gastos))}${F.sociedades.iva && Math.abs(F.sociedades.cobro - F.sociedades.iva - F.sociedades.gastos - F.sociedades.resultado) < 1 ? tr('IVA (no es ganancia)', $c(-F.sociedades.iva)) : ''}<tr class="t"><td>Resultado</td><td class="n">${$c(F.sociedades.resultado)}</td></tr></table>` : ''}
      ${F.johndeere && F.johndeere.n ? `<h3>John Deere</h3><table>${tr('Operaciones facturadas', F.johndeere.n)}${tr('Facturado a John Deere', $c(F.johndeere.cobro))}${tr('Gastos de esas operaciones', $c(-F.johndeere.gastos))}${F.johndeere.iva && Math.abs(F.johndeere.cobro - F.johndeere.iva - F.johndeere.gastos - F.johndeere.resultado) < 1 ? tr('IVA (no es ganancia)', $c(-F.johndeere.iva)) : ''}<tr class="t"><td>Resultado</td><td class="n">${$c(F.johndeere.resultado)}</td></tr></table>` : ''}
      ${F.sueldos ? `<h3>Sueldos del mes trabajado</h3><table>${tr('Liquidaciones', F.sueldos.n + (F.sueldos.revision ? ' (' + F.sueldos.revision + ' para revisar)' : ''))}${tr('Haberes', $c(F.sueldos.haberes))}${tr('Cargas de la empresa', $c(F.sueldos.cargas))}<tr class="t"><td>Costo empresa</td><td class="n">${$c(F.sueldos.costo)}</td></tr>${tr('Neto al personal', $c(F.sueldos.neto))}${tr('Pagado', $c(F.sueldos.pagado))}${tr('Saldo a empleados', $c(F.sueldos.saldo))}</table>` : ''}
      <h3>Cuentas</h3><table><tr><th>Cuenta</th><th class="n">Saldo inicio</th><th class="n">Ingresos</th><th class="n">Egresos</th><th class="n">Saldo cierre</th></tr>${F.cuentas.map(x => `<tr><td>${esc(x.nombre)}</td><td class="n">${$c(x.saldoIni)}</td><td class="n">${$c(x.ingresos)}</td><td class="n">${$c(x.egresos)}</td><td class="n">${$c(x.saldoFin)}</td></tr>`).join('')}</table>
      ${conc.length ? `<h3>Conciliación con el extracto</h3><table><tr><th>Cuenta</th><th class="n">Sistema</th><th class="n">Extracto</th><th class="n">Diferencia</th><th>Motivo</th></tr>${conc.map(x => `<tr><td>${esc(x.nombre)}</td><td class="n">${$c(x.sistema)}</td><td class="n">${$c(x.extracto)}</td><td class="n">${$c(x.dif)}</td><td>${esc(x.motivo || '')}</td></tr>`).join('')}</table>` : ''}
      ${F.pendientes && F.pendientes.length ? `<h3>Pendientes al cerrar</h3><table>${F.pendientes.map(p => tr(esc(p.txt), p.n + ' · ' + $c(p.monto))).join('')}</table>` : ''}
      <div class="sub" style="margin-top:14px">${F.base === 'cobrada' ? 'Resultado del mes = ganancia cobrada + gastos netos (ingresos − egresos) + resultado de trámites' + (F.sueldos ? ' − costo empresa de sueldos del mes trabajado' : '') + (F.copias ? ' + resultado de copias registrales facturadas' : '') + (F.empbanco && F.empbanco.n ? ' + resultado de Empleado de Banco facturado' : '') + (F.sociedades ? ' + resultado de sociedades facturadas' : '') + ' (sin Ingresos Brutos).' : 'Resultado del mes = ganancia devengada − gastos netos + resultado de trámites (sin Ingresos Brutos; cerrado antes de la v3.9.79).'}</div></body></html>`;
    const win = window.open('', '_blank', 'width=900,height=1000');
    win.document.write(html); win.document.close(); win.focus(); setTimeout(() => win.print(), 300);
  };
  C2.excelFoto = function (ym) {
  if (typeof soloAdminDescarga === 'function' && !soloAdminDescarga()) return;   // v3.9.253: solo el administrador descarga
    if (typeof XLSX === 'undefined') { toast('No está disponible la librería de Excel', 'er'); return; }
    const F = fotoPara(ym), c = cierreDe(ym), O = F.ops, r = v => Math.round((v || 0) * 100) / 100;
    const wb = XLSX.utils.book_new();
    const res = [['LUKAYA! — ' + nomMes(ym)], [c && c.estado === 'cerrado' ? 'Cerrado por ' + (c.cerrado_por || '—') + ' el ' + fD(String(c.cerrado_at).slice(0, 10)) : 'Abierto (valores al ' + fD(hoy()) + ')'], [],
      ['Concepto', 'Monto'], ['Operaciones liquidadas', O.n], ['Volumen', r(O.volumen)], ['Comisión bruta', r(O.bruta)], ['Impuesto al crédito', r(O.imp)], ['Comisión LUKAYA', r(O.comLuk)],
      ['Retribución bancos', r(O.retrib)], ['Comisión gestores', r(O.gest)], ['Comisiones comerciales', r(O.comCom)], ['Pagos extras', r(O.extras)], ['Ganancia devengada', r(O.ganancia)], ['Ganancia cobrada', r(O.gananciaCobrada)],
      [], ['Resultado del mes'], ['Operaciones del mes · Ganancia cobrada', r(O.gananciaCobrada)], ['Gastos por categoría · Gastos netos (ingresos − egresos)', r(gTot(F))], ['Trámites de Córdoba · Resultado', r(F.tramites.resultado)], ['Sueldos · Costo empresa del mes trabajado', r(-sTot(F))], ['Copias Registrales · Facturado − gastos', r(cpTot(F))], ['Empleado de Banco · Facturado − gastos', r(ebTot(F))], ['Informes Banco · Facturado − gastos', r(ibTot(F))], ['Cancelación de Prendas · Facturado − gastos', r(cnTot(F))], ['Resto del País · Facturado − gastos', r(rpTot(F))], ['Sociedades · Facturado − gastos', r(soTot(F))], ['John Deere · Facturado − gastos', r(jdTot(F))], ['Formularios · Cobro − costo', r(fmTot(F))], ['Escribanía · Cobro − costo', r(esTot(F))], ['Resultado del mes (sin IIBB)', r(F.resultado)]].concat(F.cero ? [['Cerrado en $0 por excepción · resultado calculado', r(F.cero.calculado)], ['Motivo', F.cero.motivo || '']] : []);
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(res), 'Resumen');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Categoría', 'Ingresos', 'Egresos', 'Neto (ingresos − egresos)']].concat(F.gastos.porCat.map(g => [g.nombre, r(g.ingreso), r(g.egreso), r(gNet(g))]), [['Total', r(F.gastos.ingresos), r(F.gastos.egresos), r(gTot(F))]])), 'Gastos');
    if (F.sueldos) {   // v3.9.99
      const SL = sueldosMes(ym).lista;
      const filasS = c && c.estado === 'cerrado' ? [] : SL.map(x => [sueNom(x), sueTipo(x.l.tipo), (sEmp(x.l.empresa_id) || {}).nombre || '', (sCen(x.l.centro_id) || {}).nombre || '', r(x.h), r(x.d), r(x.n), r(x.c), r(x.costo), r(x.pag), r(Math.max(x.saldo || 0, 0)), x.revision ? 'revisar' : '']);
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Empleado', 'Tipo', 'Empresa', 'Centro de costo', 'Haberes', 'Descuentos', 'Neto', 'Cargas', 'Costo empresa', 'Pagado', 'Saldo', '']].concat(filasS,
        [['Total', '', '', '', r(F.sueldos.haberes), r(F.sueldos.descuentos), r(F.sueldos.neto), r(F.sueldos.cargas), r(F.sueldos.costo), r(F.sueldos.pagado), r(F.sueldos.saldo), '']])), 'Sueldos');
    }
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Cuenta', 'Saldo inicio', 'Ingresos', 'Egresos', 'Saldo cierre']].concat(F.cuentas.map(x => [x.nombre, r(x.saldoIni), r(x.ingresos), r(x.egresos), r(x.saldoFin)]))), 'Cuentas');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Concepto', 'Ingresos', 'Egresos']].concat(F.caja.porConcepto.map(x => [x.nombre, r(x.ingreso), r(x.egreso)]))), 'Caja');
    if (c && c.estado === 'cerrado' && (c.conciliacion || []).length) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Cuenta', 'Sistema', 'Extracto', 'Diferencia', 'Motivo']].concat(c.conciliacion.map(x => [x.nombre, r(x.sistema), r(x.extracto), r(x.dif), x.motivo || '']))), 'Conciliación');
    XLSX.writeFile(wb, 'LUKAYA_' + ym + '.xlsx');
  };

  // ══════════════════════════════════════════════════════════════
  // AJUSTES MANUALES POR OPERACIÓN (v3.9.42) — tabla c2_ajustes
  // Un ajuste reemplaza el valor calculado de un concepto. "Volver al calculado" lo borra.
  // Com. LUKAYA y A liquidar no se guardan: se editan como ajuste de la comisión bruta.
  // ══════════════════════════════════════════════════════════════
  const AJN = { bruta: 'comisión bruta', imp: 'impuesto al crédito', retrib: 'retribución banco', gest: 'comisión gestor', gestoria: 'gastos de gestoría', comcom: 'comisión comercial / operativa', extras: 'pagos extras', gest_aplica: 'lleva comisión gestor', retrib_aplica: 'corresponde retribución', imp_aplica: 'corresponde impuesto al crédito' };
  const AJ_EDIT = {
    bruta: { t: 'Comisión bruta', pct: true },
    imp: { t: 'Impuesto al crédito', pct: true },
    retrib: { t: 'Retribución banco', pct: true },
    gest: { t: 'Comisión gestor', pct: true },
    gestoria: { t: 'Gastos de gestoría' },
    comcom: { t: 'Comisión comercial / operativa' },
    extras: { t: 'Pagos extras' },
    comLuk: { t: 'Comisión LUKAYA', target: 'bruta' },
    aLiq: { t: 'A liquidar a la agencia', target: 'bruta' }
  };

  async function cargarAjustes() {
    try {
      const res = await _sbAll(() => SB.from('c2_ajustes').select('*').order('id'));
      if (res.error) throw res.error;
      C2.aj = {};
      (res.data || []).forEach(a => { (C2.aj[a.solicitud_id] = C2.aj[a.solicitud_id] || {})[a.campo] = a; });
      C2.ajOk = true;
    } catch (e) {
      C2.ajOk = false; C2.aj = {};
      console.warn('C2 ajustes:', e.message || e);
    }
  }

  // valor actual / calculado de un campo editable
  function ajValores(x, k) {
    if (k === 'comLuk') return { actual: x.it.comLuk.valor, calc: x.it.bruta.calc - x.it.imp.valor };
    if (k === 'aLiq') return { actual: x.aLiquidar, calc: x.I - x.it.bruta.calc - x.gestoria };
    const m = { bruta: 'bruta', imp: 'imp', retrib: 'retrib', gest: 'gest', gestoria: 'gestoria', comcom: 'comCom', extras: 'extras' }[k];
    return { actual: x.it[m].valor, calc: x.it[m].calc };
  }

  C2.abrirAjuste = function (id, k) {
    if (!C2.puedeEscribir() || !C2.ajOk) return;
    const r = (RECORDS || []).find(o => String(o.id) === String(id)); if (!r) return;
    const x = C2.calc(r), d = AJ_EDIT[k], v = ajValores(x, k);
    if (C2.mesCerrado(x.fechaLiq)) { toast(msgCerrado(x.fechaLiq), 'warn'); return; }   // v3.9.74
    const campoReal = d.target || k;
    const existe = (C2.aj[id] || {})[campoReal];
    C2.modal('Editar · ' + d.t, `
      <div class="c2-sub" style="margin-bottom:12px">${esc(r.nombrecliente || '—')} · ${esc(bancoDisplay(x.banco))} · importe ${$c(x.I)}</div>
      <table style="width:100%;font-size:var(--c2-fs);margin-bottom:12px"><tbody>
        <tr><td style="color:var(--c2-gris)">Calculado</td><td style="text-align:right">${$c(v.calc)}</td></tr>
        <tr><td style="color:var(--c2-gris)">Actual</td><td style="text-align:right;font-weight:700">${$c(v.actual)}${existe ? ' <span style="font-size:var(--c2-fs-xs);background:var(--c2-pend-bg);color:var(--c2-pend);padding:1px 6px;border-radius:5px;font-weight:800">ajuste</span>' : ''}</td></tr>
      </tbody></table>
      <div class="c2m-g">
        <label>Nuevo valor<input type="text" inputmode="decimal" id="c2j-val" value="${fmtIn(v.actual)}"></label>
        <label>Motivo (obligatorio)<input type="text" id="c2j-mot" value="" placeholder="Ej.: acuerdo con la agencia"></label>
      </div>
      ${d.pct ? '<div class="c2-f" style="margin-top:8px">Podés escribir un porcentaje del importe, por ejemplo <b>5%</b> o <b>4,5%</b>.</div>' : ''}
      ${d.target ? `<div class="c2-note" style="margin-top:10px">${d.t} no se guarda sola: se calcula de la comisión bruta. Al guardar se ajusta la <b>comisión bruta</b> para que dé este valor.</div>` : ''}
      ${existe ? `<div class="c2-f" style="margin-top:10px;font-size:var(--c2-fs-sm)">Ajuste actual de ${esc(AJN[campoReal])}: ${$c(num(existe.valor))} · ${esc(existe.usuario || '—')}${existe.motivo ? ' · ' + esc(existe.motivo) : ''}</div>` : ''}`,
      (existe ? `<button class="c2-btn" onclick="C2.quitarAjuste('${esc(id)}','${campoReal}')">Volver al calculado</button>` : '') +
      `<button class="c2-btn pri" onclick="C2.guardarAjuste('${esc(id)}','${k}')">Guardar</button>`);
  };

  C2.guardarAjuste = async function (id, k) {
    const r = (RECORDS || []).find(o => String(o.id) === String(id)); if (!r) return;
    const x = C2.calc(r), d = AJ_EDIT[k];
    const txt = String(val('c2j-val') || '').trim();
    const mot = String(val('c2j-mot') || '').trim();
    let nuevo;
    if (/%$/.test(txt)) {
      if (!d.pct) return mErr('Acá no se puede usar porcentaje');
      const pc = numIn(txt.replace('%', ''));
      if (pc === null || pc < 0 || pc > 100) return mErr('Porcentaje inválido');
      nuevo = r0(x.I * pc / 100);
    } else {
      const neg = txt.startsWith('-');
      nuevo = numIn(txt.replace(/^-/, ''));
      if (nuevo === null) return mErr('Valor inválido');
      if (neg) nuevo = -nuevo;
    }
    if (mot.length < 3) return mErr('Escribí el motivo');
    let campo = k, valor = nuevo;
    if (k === 'comLuk') { campo = 'bruta'; valor = nuevo + x.it.imp.valor; }
    if (k === 'aLiq') { campo = 'bruta'; valor = x.I - nuevo - x.gestoria; }
    if (['bruta', 'imp', 'retrib', 'gest'].includes(campo) && valor < 0) return mErr('El resultado no puede ser negativo');
    const ant = (C2.aj[id] || {})[campo];
    const antVal = ajValores(x, campo === 'bruta' ? 'bruta' : k).actual;
    bloquear(true); mErr('');
    const res = await SB.from('c2_ajustes').upsert({ solicitud_id: id, campo, valor, motivo: mot, usuario: quien(), updated_at: new Date().toISOString() }, { onConflict: 'solicitud_id,campo' });
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_ajustes', id, [{ campo: 'ajuste ' + AJN[campo], ant: ant ? num(ant.valor) : antVal, nuevo: valor + ' · ' + mot }]);
    C2.cerrarModal(); toast('Ajuste guardado ✓', 'ok');
    await cargarAjustes(); C2.render();
  };

  C2.quitarAjuste = async function (id, campo) {
    const ant = (C2.aj[id] || {})[campo]; if (!ant) return;
    bloquear(true); mErr('');
    const res = await SB.from('c2_ajustes').delete().eq('solicitud_id', id).eq('campo', campo);
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_ajustes', id, [{ campo: 'ajuste ' + AJN[campo], ant: num(ant.valor), nuevo: 'vuelve al calculado' }]);
    C2.cerrarModal(); toast('Volvió al valor calculado', 'ok');
    await cargarAjustes(); C2.render();
  };

  // SÍ / NO: comisión gestor (gest_aplica) y retribución banco (retrib_aplica)
  const APLICA = {
    gest_aplica: { k: 'aplicaGest', no: 'No lleva comisión gestor', t: 'comisión gestor', hecho: 'gestorPagado', aviso: 'Ojo: el gestor ya figura pagado' },
    retrib_aplica: { k: 'aplicaRetrib', no: 'No corresponde retribución', t: 'retribución banco', hecho: 'retribCobrada', aviso: 'Ojo: la retribución ya figura cobrada' },
    finso_aplica: { k: 'finso', no: 'No va por Finso: pasó por la cuenta', t: 'Finso', hecho: 'agenciaPagada', aviso: 'Revisá en Caja los movimientos de esta operación: cambia lo que entra y lo que sale' },   // v3.9.215
    imp_aplica: { k: 'aplicaImp', no: 'No corresponde impuesto al crédito', t: 'impuesto al crédito', hecho: 'agenciaPagada', aviso: 'Ojo: la agencia ya figura pagada; si se registró el impuesto en Caja, anulalo a mano' }
  };
  C2.toggleAplica = async function (id, campo) {
    if (!C2.puedeEscribir() || !C2.ajOk || !APLICA[campo]) return;
    const r = (RECORDS || []).find(o => String(o.id) === String(id)); if (!r) return;
    const x = C2.calc(r), d = APLICA[campo], si = x[d.k];
    if (C2.mesCerrado(x.fechaLiq)) { toast(msgCerrado(x.fechaLiq), 'warn'); return; }   // v3.9.74
    const res = campo === 'finso_aplica'   // v3.9.215: Finso depende de la fecha, por eso se guarda siempre el SÍ o el NO
      ? await SB.from('c2_ajustes').upsert({ solicitud_id: id, campo, valor: si ? 0 : 1, motivo: si ? d.no : 'Va por Finso', usuario: quien(), updated_at: new Date().toISOString() }, { onConflict: 'solicitud_id,campo' })
      : si
      ? await SB.from('c2_ajustes').upsert({ solicitud_id: id, campo, valor: 0, motivo: d.no, usuario: quien(), updated_at: new Date().toISOString() }, { onConflict: 'solicitud_id,campo' })
      : await SB.from('c2_ajustes').delete().eq('solicitud_id', id).eq('campo', campo);
    if (res.error) {
      toast(/check constraint|violates/i.test(res.error.message) ? (campo === 'finso_aplica' ? 'Falta correr finso_contreras.sql en Supabase' : campo === 'imp_aplica' ? 'Falta correr c2_imp_aplica.sql en Supabase' : 'Falta correr c2_ajustes_v2.sql en Supabase') : 'Error: ' + errTxt(res.error), 'er');
      return;
    }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_ajustes', id, [{ campo: d.t, ant: si ? 'SÍ' : 'NO', nuevo: si ? 'NO' : 'SÍ' }]);
    await cargarAjustes(); C2.render();
    toast((si ? 'Sin ' : 'Con ') + d.t, 'ok');
    if (x[d.hecho]) toast(d.aviso, 'warn');
  };
  C2.toggleGest = id => C2.toggleAplica(id, 'gest_aplica');

  // ══════════════════════════════════════════════════════════════
  // v3.9.113 — COPIAS REGISTRALES (SQL c2_copias.sql)
  // El banco paga una tarifa FIJA por copia según la zona: Resto del país o Sur (Patagonia: Neuquén, Río Negro,
  // Chubut, Santa Cruz y Tierra del Fuego). La zona sale sola del registro / provincia del gestor; se puede cambiar a mano.
  // Cobro al banco por copia = HONORARIO (según zona) + IVA (21 % del honorario) + ENVÍO fijo + 2 FORMULARIOS a precio fijo + LEGALIZACIÓN fija (todo en Tarifas).
  // Al facturar quedan fijos honorario, IVA, envío, formularios y legalización de cada copia. Por ahora el IVA suma a la ganancia (más adelante: sistema de IVA).
  // Entran a Contabilidad cuando la copia está FINALIZADA (Prenda entregada = fecha_entregada en Copias Registrales).
  // Se le pasa UNA factura por varias copias; cuenta para el Resultado del mes desde la FECHA DE LA FACTURA
  // (cobro de esas copias − sus gastos). Al facturar se fija el cobro de cada copia (si después cambia la tarifa no se mueve).
  // Gastos de cada copia (gestor, registro, escribanía, envío): se cargan a mano y se pagan copia por copia en Caja
  // (c2_movimientos.copia_id + copia_gasto). El cobro de la factura entra a Caja con c2_movimientos.copia_factura_id.
  // Ven y cargan: admin, malvarez, tolcese y rol Administración (permLegacy 'contab.copias'; o Usuarios → 🔐 Permisos).
  // ══════════════════════════════════════════════════════════════
  const COP_GASTOS = [['gestor', 'Gestor'], ['registro', 'Registro'], ['escribania', 'Escribanía'], ['envio', 'Envío'], ['legalizacion', 'Legalización'], ['otros', 'Otros']];   // v3.9.170: + Legalización · v3.9.188: + Otros
  const COP_GNOM = Object.fromEntries(COP_GASTOS);
  // v3.9.251: gastos extra de cada operación (＋ Agregar otro gasto): c2_copias_liq.gastos_extra = [{ k: 'x…', n: nombre, m: monto }]
  const copExtras = l => (Array.isArray(l && l.gastos_extra) ? l.gastos_extra : []).filter(e => e && e.k);
  const copGL = l => COP_GASTOS.concat(copExtras(l).map(e => [e.k, e.n || 'Gasto extra']));
  const copGN = (l, k) => COP_GNOM[k] || (copExtras(l).find(e => e.k === k) || {}).n || 'Gasto extra';
  const gNomL = (l, k, n) => k === 'otros' && l && l.gasto_otros_det ? n + ' (' + esc(l.gasto_otros_det) + ')' : n;   // v3.9.188: Otros con su detalle
  const otrosDet = (l, k) => k === 'otros' && l && l.gasto_otros_det ? ' <span class="c2-f" style="font-size:var(--c2-fs-xs)">· ' + esc(l.gasto_otros_det) + '</span>' : '';   // v3.9.188
  const otrosCampo = (pre, l) => `<label class="c2m-l">¿Qué es? <span class="c2-f" style="font-size:var(--c2-fs-xs);font-weight:400">(texto, no el monto)</span><input type="text" id="${pre}-otros-det" value="${esc((l && l.gasto_otros_det) || '')}" placeholder="Ej.: sellado, verificación, flete…"></label>`;
  // v3.9.189: Otros en una fila propia: monto a la izquierda (con la casilla) y qué es a la derecha
  const otrosFila = (campoMonto, pre, l) => `<div style="grid-column:1/-1;display:grid;grid-template-columns:1fr 1fr;gap:10px 12px;align-items:start;border-top:1px dashed var(--line);padding-top:10px">${campoMonto}${otrosCampo(pre, l)}</div>`;
  // si escribieron un monto en "¿Qué es?" y dejaron el gasto vacío, el monto pasa al gasto (no se pierde)
  const otrosArreglar = pre => { const d = document.getElementById(pre + '-otros-det'), m = document.getElementById(pre + '-otros'); if (!d || !m) return; const t = String(d.value || '').trim(); if (/^\$?\s*[\d.,]+$/.test(t) && /\d/.test(t) && !(numIn(String(m.value || '').trim()) > 0)) { m.value = t.replace(/^\$\s*/, ''); d.value = ''; } };
  const COP_ZONA = { resto: 'Resto del país', sur: 'Sur' };
  const COP_SUR = ['NEUQUEN', 'RIO NEGRO', 'CHUBUT', 'SANTA CRUZ', 'TIERRA DEL FUEGO'];
  const copNorm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
  C2.cop = { ok: false, err: null, copias: [], gest: [], liq: {}, fac: [], tarAll: { copia: { resto: 0, sur: 0, envio: 0, formulario: 0, legalizacion: 0, iva: 21 }, empleado: { resto: 0, sur: 0, envio: 0, formulario: 0, legalizacion: 0, iva: 21 }, cancelacion: { resto: 0, sur: 0, envio: 0, formulario: 0, legalizacion: 0, iva: 21 }, restopais: { resto: 0, sur: 0, envio: 0, formulario: 0, legalizacion: 0, iva: 21 }, informe: { resto: 0, sur: 0, envio: 0, formulario: 0, legalizacion: 0, iva: 21 } } };
  // v3.9.123: Copias Registrales y Empleado de Banco comparten todo esto; C2.copModo dice cuál se está viendo
  C2.copModo = 'copia';
  // v3.9.141: + Informes Banco (tipo 'informe', tarifas ib_*, sección 'infbanco')
  // v3.9.168: + Cancelación de Prendas (tipo 'cancelacion', tarifas cp_*, sección 'cancel')
  const COP_NOM = { copia: 'Copias Registrales', empleado: 'Empleado de Banco', informe: 'Informes Banco', cancelacion: 'Cancelación de Prendas', restopais: 'Resto del País' };
  const COP_SEC = { copia: 'copias', empleado: 'empbanco', informe: 'infbanco', cancelacion: 'cancel', restopais: 'restopais' };
  const COP_MODO_DE = { copias: 'copia', empbanco: 'empleado', infbanco: 'informe', cancel: 'cancelacion', restopais: 'restopais' };
  const COP_TIPOS = ['empleado', 'informe', 'cancelacion', 'restopais'];   // v3.9.186: + Resto del País
  const copTipo = c => c && COP_TIPOS.includes(c.tipo) ? c.tipo : 'copia';
  const facTipo = f => f && COP_TIPOS.includes(f.tipo) ? f.tipo : 'copia';
  const tarDe = tipo => C2.cop.tarAll[COP_TIPOS.includes(tipo) ? tipo : 'copia'];
  // v3.9.185: gastos que se le cobran al banco (como John Deere). De entrada: Tarifas ('cobra_<gasto>'); si no hay nada: registro, legalización y escribanía.
  const COP_COBRA_DEF = { registro: true, legalizacion: true, escribania: true };
  const copCobraDef = tipo => { const T = tarDe(tipo) || {}, o = {}; COP_GASTOS.forEach(([k]) => { o[k] = T['cobra_' + k] !== undefined ? !!T['cobra_' + k] : !!COP_COBRA_DEF[k]; }); if ((T.envio || 0) > 0) o.envio = false; if ((T.legalizacion || 0) > 0) o.legalizacion = false; return o; };   // v3.9.191: si el banco ya paga envío / legalización fijos, ese gasto no se vuelve a cobrar
  // v3.9.190: cuánto se le cobra al banco por cada gasto tildado: lo cargado a mano; si no, el precio del informe (Registro en Informes) o lo pagado
  const copCobroM = (l, tipo, T) => { const g = l && l.gastos_cobro && typeof l.gastos_cobro === 'object' ? l.gastos_cobro : {}, o = {}; COP_GASTOS.forEach(([k]) => { const v = num(g[k]); o[k] = v !== null && v !== undefined && g[k] !== null && g[k] !== '' ? v : tipo === 'informe' && k === 'registro' && (T || {}).informe ? T.informe : num(l && l['gasto_' + k]) || 0; }); return o; };
  const copCobra = (l, tipo) => { const o = copCobraDef(tipo), g = l && l.gastos_cobra && typeof l.gastos_cobra === 'object' ? l.gastos_cobra : null; if (g) COP_GASTOS.forEach(([k]) => { if (k in g) o[k] = !!g[k]; }); return o; };
  const TAR_PRE = tipo => tipo === 'empleado' ? 'eb_' : tipo === 'informe' ? 'ib_' : tipo === 'cancelacion' ? 'cp_' : tipo === 'restopais' ? 'rp_' : '';
  Object.defineProperty(C2.cop, 'tar', { get: () => tarDe(C2.copModo), enumerable: false });   // tarifas de la sección que se está viendo
  const copsM = () => C2.cop.copias.filter(c => copTipo(c) === C2.copModo);
  const facsM = () => C2.cop.fac.filter(f => f.tipo === 'varios' ? Object.values(C2.cop.liq).some(l => String(l.factura_id) === String(f.id) && copTipo(copDe(l.copia_id)) === C2.copModo) : facTipo(f) === C2.copModo);   // v3.9.212: + las de varios tipos
  // textos de Empleado de Banco: mismas pantallas que Copias, cambiando las palabras (solo el texto visible, no el código)
  const EB_REEMPL = [[/\bCopias Registrales\b/g, 'Empleado de Banco'], [/\bcopias registrales\b/g, 'operaciones de Empleado de Banco'], [/\bCopia registral\b/g, 'Operación de Empleado de Banco'], [/\bcopia registral\b/g, 'operación de Empleado de Banco'],
    [/\bCopias\b/g, 'Operaciones'], [/\bcopias\b/g, 'operaciones'], [/\bCopia\b/g, 'Operación'], [/\bcopia\b/g, 'operación'], [/\bCOPIAS\b/g, 'OPERACIONES']];
  const ebT = t => EB_REEMPL.reduce((a, [r, n]) => a.replace(r, n), t);
  function ebTxt(html) {
    return String(html).split(/(<(?:[^>"']|"[^"]*"|'[^']*')*>)/).map(p => p.startsWith('<') ? p.replace(/(placeholder|title)="([^"]*)"/g, (m, a, v) => a + '="' + ebT(v) + '"') : ebT(p)).join('');
  }
  C2.ebTxt = ebTxt;
  // v3.9.141: textos de Informes Banco (mismas pantallas, otras palabras)
  const IB_REEMPL = EB_REEMPL.map(([r, n]) => [r, n.replace('Empleado de Banco', 'Informes Banco')]);
  const ibT = t => IB_REEMPL.reduce((a, [r, n]) => a.replace(r, n), t);
  function ibTxt(html) {
    return String(html).split(/(<(?:[^>"']|"[^"]*"|'[^']*')*>)/).map(p => p.startsWith('<') ? p.replace(/(placeholder|title)="([^"]*)"/g, (m, a, v) => a + '="' + ibT(v) + '"') : ibT(p)).join('');
  }
  // v3.9.186: textos de Resto del País (igual que Empleado de Banco)
  const RP_REEMPL = EB_REEMPL.map(([r, n]) => [r, n.replace('Empleado de Banco', 'Resto del País')]);
  const rpT = t => RP_REEMPL.reduce((a, [r, n]) => a.replace(r, n), t);
  function rpTxt(html) {
    return String(html).split(/(<(?:[^>"']|"[^"]*"|'[^']*')*>)/).map(p => p.startsWith('<') ? p.replace(/(placeholder|title)="([^"]*)"/g, (m, a, v) => a + '="' + rpT(v) + '"') : rpT(p)).join('');
  }
  // v3.9.168: textos de Cancelación de Prendas
  const CN_REEMPL = [[/\bCopias Registrales\b/g, 'Cancelación de Prendas'], [/\bcopias registrales\b/g, 'cancelaciones de prendas'], [/\bCopia registral\b/g, 'Cancelación de prenda'], [/\bcopia registral\b/g, 'cancelación de prenda'],
    [/\bCopias\b/g, 'Cancelaciones'], [/\bcopias\b/g, 'cancelaciones'], [/\bCopia\b/g, 'Cancelación'], [/\bcopia\b/g, 'cancelación'], [/\bCOPIAS\b/g, 'CANCELACIONES']];
  const cnT = t => CN_REEMPL.reduce((a, [r, n]) => a.replace(r, n), t);
  function cnTxt(html) {
    return String(html).split(/(<(?:[^>"']|"[^"]*"|'[^']*')*>)/).map(p => p.startsWith('<') ? p.replace(/(placeholder|title)="([^"]*)"/g, (m, a, v) => a + '="' + cnT(v) + '"') : cnT(p)).join('');
  }
  // los carteles (modales) de Empleado de Banco también con sus palabras
  C2._ebModal = function (t, b, f) { return C2.seccion === 'empbanco' ? [ebTxt(t), ebTxt(b), f] : C2.seccion === 'infbanco' ? [ibTxt(t), ibTxt(b), f] : C2.seccion === 'cancel' ? [cnTxt(t), cnTxt(b), f] : C2.seccion === 'restopais' ? [rpTxt(t), rpTxt(b), f] : [t, b, f]; };
  const COP_TAR = [['resto', 'Honorario · Resto del país', '$'], ['sur', 'Honorario · Sur', '$'], ['envio', 'Envío por copia (lo paga el banco)', '$'], ['formulario', 'Formulario (precio de cada uno · van 2 por copia)', '$'], ['legalizacion', 'Legalización por copia', '$'], ['iva', 'IVA sobre el honorario', '%']];
  const COP_N_FORM = 2;
  C2.copTab = 'copias'; C2.copId = null; C2.copSel = {}; C2.copFacId = null; C2.copVerAnul = false;
  C2.copF = { q: '', estado: '', zona: '' };

  // se carga siempre (aunque el usuario no vea la sección): el Resumen del mes la usa
  async function cargarCopias() {
    const k = C2.cop;
    try {
      const [c, g, t, f, l] = await Promise.all([
        _sbAll(() => SB.from('copas_registrales').select('*').order('id')),
        SB.from('gestores').select('nombre,provincia'),
        SB.from('c2_copias_tarifas').select('*'),
        SB.from('c2_copias_facturas').select('*').order('fecha', { ascending: false }).order('id', { ascending: false }),
        _sbAll(() => SB.from('c2_copias_liq').select('*').order('copia_id'))
      ]);
      const e = c.error || t.error || f.error || l.error; if (e) throw e;
      if (C2.caja.movs.length && !('copia_id' in C2.caja.movs[0])) throw new Error('Could not find copia_id');
      k.copias = c.data || []; k.gest = g.error ? [] : (g.data || []);
      const base = () => ({ resto: 0, sur: 0, envio: 0, formulario: 0, legalizacion: 0, iva: 21 });
      k.tarAll = { copia: base(), empleado: base(), informe: base(), cancelacion: base(), restopais: base() };
      (t.data || []).forEach(x => { const z = String(x.zona), tp = z.startsWith('eb_') ? 'empleado' : z.startsWith('ib_') ? 'informe' : z.startsWith('cp_') ? 'cancelacion' : z.startsWith('rp_') ? 'restopais' : 'copia'; k.tarAll[tp][tp === 'copia' ? z : z.slice(3)] = num(x.monto) || 0; });
      k.fac = f.data || [];
      k.liq = {}; (l.data || []).forEach(x => { k.liq[String(x.copia_id)] = x; });
      k.ok = true; k.err = null;
    } catch (e) {
      const m = String(e.message || e);
      k.ok = false; k.err = /does not exist|relation|schema cache|Could not find|copia_id/i.test(m) ? 'faltaSQL' : m;
      console.warn('C2 copias:', m);
    }
  }
  C2.cargarCopias = cargarCopias;

  const copDe = id => C2.cop.copias.find(c => String(c.id) === String(id));
  // copias que están en Contabilidad: finalizadas (o que ya tienen plata cargada, por si después les sacaron la fecha)
  const ibPasos = c => { let p = c && c.pasos; try { if (typeof p === 'string') p = JSON.parse(p); } catch (e) { p = null; } return p && typeof p === 'object' ? p : {}; };
  // v3.9.190: Informes Banco entran apenas se marca "Pedido" (para cargar el pago del informe); el resto, al finalizar
  const ibPedido = c => copTipo(c) === 'informe' && !c.cancelado && !!(ibPasos(c).pedido || {}).t;
  const copEnContab = c => !!c.fecha_entregada || (copTipo(c) === 'informe' ? ibPedido(c) : !c.cancelado) ||   // v3.9.224: los otros 4 tipos entran apenas se cargan (para cargar gastos en el momento)
    !!C2.cop.liq[String(c.id)] || C2.caja.movs.some(m => m.copia_id && String(m.copia_id) === String(c.id));
  const copFac = id => C2.cop.fac.find(f => String(f.id) === String(id));
  const copMovs = id => C2.caja.movs.filter(m => !m.anulado && m.copia_id && String(m.copia_id) === String(id));
  const facMovs = id => C2.caja.movs.filter(m => !m.anulado && m.copia_factura_id && String(m.copia_factura_id) === String(id)).concat(retPs('copia_factura_id', id));   // v3.9.204: + retenciones
  function copZonaAuto(c) {
    const g = C2.cop.gest.find(x => String(x.nombre || '').trim() === String(c.gestor_interviniente || '').trim());
    const t = copNorm([c.sucursal, g && g.provincia].join(' '));
    return COP_SUR.some(p => t.includes(p)) ? 'sur' : 'resto';
  }
  // partes del cobro al banco de una copia (si ya está facturada, las que quedaron fijas en la factura)
  function copPartes(c) {
    const l = C2.cop.liq[String(c.id)] || {}, T = tarDe(copTipo(c));
    const tarifa = T[l.zona || copZonaAuto(c)] || 0;
    const honorario = l.cobro !== null && l.cobro !== undefined ? (num(l.cobro) || 0) : tarifa;
    const fijo = !!l.factura_id && l.iva !== null && l.iva !== undefined;
    const iva = fijo ? (num(l.iva) || 0) : Math.round(honorario * (T.iva || 0)) / 100;
    const envio = fijo ? (num(l.envio_cobro) || 0) : (T.envio || 0);
    const tipo = copTipo(c), fF = c.fecha_pedido || c.fecha_entregada || hoy();
    const FM = C2.feManual(l, tipo, fF);   // v3.9.181: formularios cargados → cantidad × precio del trámite
    // v3.9.185: también los del stock usados en la copia (precio de la columna de la sección), como John Deere
    const FO = C2.feCostoOp(tipo, c.id), foP = (FO.items || []).map(it => { const p = C2.fe.ok ? fePrecioForm(it.prod, tipo, fF) : null, u = p ? num(p.cobro) : null; return { prod: it.prod, cant: it.cant || 1, u }; });
    const foCobro = Math.round(foP.reduce((a, x) => a + (x.u || 0) * x.cant, 0) * 100) / 100, foSinCobro = [...new Set(foP.filter(x => x.u === null).map(x => x.prod))];
    const hayForm = !!FM.cant || foP.length > 0, formCalc = Math.round(((FM.cobro || 0) + foCobro) * 100) / 100;
    const formTxt = [FM.cant ? FM.cant + ' × ' + FM.prod : ''].concat(Object.entries(foP.reduce((a, x) => (a[x.prod] = (a[x.prod] || 0) + x.cant, a), {})).map(([p, n]) => n + ' × ' + p)).filter(Boolean).join(' + ');
    const form = fijo ? (num(l.form_cobro) || 0) : hayForm ? formCalc : COP_N_FORM * (T.formulario || 0);
    const legal = fijo ? (num(l.legal_cobro) || 0) : (T.legalizacion || 0);
    const cobra = copCobra(l, tipo), cobroM = copCobroM(l, tipo, T), reintCalc = Math.round(COP_GASTOS.reduce((a, [k]) => a + (cobra[k] ? cobroM[k] : 0), 0) * 100) / 100;
    const reint = fijo ? (num(l.reint_cobro) || 0) : reintCalc;   // v3.9.185: gastos que se le cobran al banco (sin IVA)
    return { tarifa, honorario, iva, envio, form, legal, reint, reintCalc, cobra, cobroM, hayForm, formTxt, foCobro, foSinCobro, sinPrecioForm: (FM.cant && FM.sinCobro ? [FM.prod] : []).concat(foSinCobro), fijo,
      total: Math.round((honorario + iva + envio + form + legal + reint) * 100) / 100 };
  }
  const copCobro = c => copPartes(c).total;
  function copFacCalc(f) {
    const ids = new Set(Object.values(C2.cop.liq).filter(l => String(l.factura_id) === String(f.id)).map(l => String(l.copia_id)));
    const copias = C2.cop.copias.filter(c => ids.has(String(c.id)));
    const partes = copias.map(copPartes);
    const sum = k => Math.round(partes.reduce((a, p) => a + p[k], 0) * 100) / 100;
    const P = { honorario: sum('honorario'), iva: sum('iva'), envio: sum('envio'), form: sum('form'), legal: sum('legal'), reint: sum('reint') };
    const total = sum('total');
    const movs = facMovs(f.id).filter(m => m.tipo === 'ingreso');
    const cobrado = movs.reduce((a, m) => a + (num(m.monto) || 0), 0);
    return { f, copias, P, total, movs, cobrado, saldo: Math.round((total - cobrado) * 100) / 100, cobrada: !f.anulada && movs.length > 0 && total - cobrado < 0.5 };
  }
  // modelo de una copia
  C2.copCalc = function (c) {
    const l = C2.cop.liq[String(c.id)] || {};
    const zAuto = copZonaAuto(c), zona = l.zona || zAuto;
    const P = copPartes(c), tarifa = P.tarifa, cobro = P.total;
    const ms = copMovs(c.id);
    const g = {}; let gastos = 0, gPend = 0;
    copGL(l).forEach(([k]) => {
      const ex = COP_GNOM[k] ? null : copExtras(l).find(e => e.k === k);
      const monto = ex ? num(ex.m) : num(l['gasto_' + k]);
      const pagos = ms.filter(m => m.copia_gasto === k && m.tipo === 'egreso').sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
      const pagado = pagos.reduce((a, m) => a + (num(m.monto) || 0), 0);
      const pend = monto ? Math.max(Math.round((monto - pagado) * 100) / 100, 0) : 0;
      g[k] = { monto, pagos, pagado, pend, cobra: !!P.cobra[k], cobroM: P.cobroM[k] };
      gastos += monto || 0; if (pend >= 0.5) gPend += pend;
    });
    const FO = C2.feCostoOp(copTipo(c), c.id);   // v3.9.170: formularios usados → gasto automático
    if (FO.monto) gastos += FO.monto;
    const FM = C2.feManual(l, copTipo(c), c.fecha_pedido || c.fecha_entregada);   // v3.9.179: formularios a mano (cantidad × precio)
    if (FM.monto) gastos += FM.monto;
    const f = l.factura_id ? copFac(l.factura_id) : null;
    const factura = f && !f.anulada ? f : null;
    const fc = factura ? copFacCalc(factura) : null;
    const estado = !factura ? 'sin' : fc.cobrada ? 'cobrada' : 'facturada';
    return { c, l, zona, zAuto, zonaManual: !!l.zona, tarifa, P, cobro, cobroAj: l.cobro !== null && l.cobro !== undefined && Math.abs(P.honorario - tarifa) > 0.5,
      g, gastos, gPend, ganancia: Math.round((cobro - P.iva - gastos) * 100) / 100, factura, fc, estado, movs: ms, form: FO, fm: FM };
  };
  // v3.9.191: fecha en que el banco terminó de pagar la factura (último cobro); sin cobrar = null
  const copFechaCobro = x => x.fc && x.fc.cobrada && x.fc.movs.length ? x.fc.movs.map(m => String(m.fecha)).sort().pop() : null;
  const ibParaPagar = x => x.estado === 'sin' &&   // v3.9.224: en los 5 tipos
    (!copGL(x.l).some(([k]) => x.g[k].monto) || x.gPend >= 0.5);   // v3.9.190
  const copBadge = x => x.estado === 'cobrada' ? '<span class="c2-b gr">Cobrada</span>' : x.estado === 'facturada' ? `<span class="c2-b bl">Factura ${esc(x.factura.numero)}</span>` : '<span class="c2-b am">Sin facturar</span>';
  C2.copFiltrar = function (k, v) { C2.copF[k] = v; C2.render(); };
  C2.copAbrir = function (id) { C2.copId = id; C2.render(); try { document.getElementById('v-contabilidad2').scrollIntoView({ block: 'start' }); } catch (e) {} };
  C2.verCopiaContab = function (id) { C2.ir(COP_SEC[copTipo(copDe(id))], id); };

  function vistaCopias() {
    const k = C2.cop, w = C2.puedeEscribir();
    const head = `${kicker()}<div class="c2-h1">Copias Registrales</div>
      <div class="c2-sub">Las copias entran acá apenas se cargan en Copias Registrales, para cargarles los gastos en el momento; se facturan cuando se finalizan (Prenda entregada). Cobro al banco (tarifa fija por zona) y gastos de cada copia; cuenta para el Resultado del mes cuando el banco paga la factura.${w ? '' : SOLO_LECT}</div>`;
    if (k.err === 'faltaSQL') return head + avisoSQL('Copias en Contabilidad', 'c2_copias.sql');
    if (k.err) return head + avisoCarga('Copias', k.err);
    if (!k.ok) return head + '<div class="c2-card c2-empty" style="margin-top:16px">⏳ Cargando copias…</div>';
    if (C2.copId) return vistaCopia(C2.copId);
    const tabs = `<div class="c2-tabs">${[['copias', 'Copias'], ['facturas', 'Facturas al banco'], ['abonadas', '✅ Abonadas'], ['tarifas', 'Tarifas']].map(([t, n]) => `<button class="${C2.copTab === t ? 'on' : ''}" onclick="C2.copTab='${t}';C2.render()">${n}</button>`).join('')}</div>`;
    return head + tabs + (C2.copTab === 'facturas' ? vistaCopFacturas(w) : C2.copTab === 'abonadas' ? vistaCopAbonadas(w) : C2.copTab === 'tarifas' ? vistaCopTarifas(w) : vistaCopLista(w));
  }

  // v3.9.114: el desglose (honorario, IVA, envío, formularios, legalización) se abre con un clic; por defecto, solo el total
  C2.copDesg = false;
  const botonDesg = () => `<button class="c2-desg" onclick="C2.copDesg=!C2.copDesg;C2.render()">${C2.copDesg ? '▴ Ocultar desglose' : '▾ Ver desglose (honorario, IVA, envío, formularios, legalización)'}</button>`;
  // ══ v3.9.204: ✅ ABONADAS — lo ya cobrado, por mes de cobro (igual que el Resumen del mes) ══
  C2.abMes = null; C2.abAb = null;
  const abMesBar = (n, tot, gan) => { const ym = C2.abMes || (C2.abMes = hoy().slice(0, 7)), mv = k => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + k, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
    return `<div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;align-items:center;margin:4px 0 12px"><div class="c2-sub" style="margin:0">Lo que ya se cobró completo, según el mes en que entró el cobro. La ganancia coincide con el Resumen del mes.</div>
      <div style="display:flex;gap:8px;align-items:center"><button class="c2-btn" onclick="C2.abMes='${mv(-1)}';C2.abAb=null;C2.render()">◀</button><b style="min-width:150px;text-align:center">${esc(nomMes(ym))}</b><button class="c2-btn" onclick="C2.abMes='${mv(1)}';C2.abAb=null;C2.render()">▶</button></div></div>
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))"><div class="c2-kpi"><div class="l">Abonadas en el mes</div><div class="v">${n}</div></div><div class="c2-kpi"><div class="l">Cobrado</div><div class="v">${$c(tot)}</div></div><div class="c2-kpi"><div class="l">Ganancia</div><div class="v pos">${$c(gan)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">sin IVA, menos gastos</div></div></div>`; };
  function vistaCopAbonadas(w) {
    const ym = C2.abMes || (C2.abMes = hoy().slice(0, 7));
    const xs = copsM().filter(copEnContab).map(C2.copCalc).filter(x => x.estado === 'cobrada' && String(copFechaCobro(x) || '').slice(0, 7) === ym);
    const G = {}; xs.forEach(x => { const k = String(x.factura.id); (G[k] = G[k] || { f: x.factura, fc: x.fc, ops: [] }).ops.push(x); });
    const gs = Object.values(G).map(g => Object.assign(g, { cob: g.fc.movs.map(m => String(m.fecha)).sort().pop(), tot: r2(g.ops.reduce((a, x) => a + x.cobro, 0)), gan: r2(g.ops.reduce((a, x) => a + x.ganancia, 0)) })).sort((a, b) => String(b.cob).localeCompare(String(a.cob)));
    const filas = gs.map(g => { const k = 'cf' + g.f.id, ab = C2.abAb === k;
      return `<tr class="click" onclick="C2.abAb=${ab ? 'null' : `'${k}'`};C2.render()"><td style="white-space:nowrap">${fD(g.cob)}</td><td style="font-weight:700">${esc(g.f.numero)}<div class="c2-l2">factura del ${fD(g.f.fecha)}</div></td><td>${g.ops.length} ${g.ops.length === 1 ? 'operación' : 'operaciones'} ${ab ? '▾' : '▸'}</td><td class="n" style="font-weight:700">${$c(g.tot)}</td><td class="n pos" style="font-weight:700">${$c(g.gan)}</td><td><span class="c2-b gr">Cobrada</span></td></tr>
        ${ab ? `<tr><td colspan="6" style="background:#fafaf9"><table class="c2-t"><tbody>${g.ops.map(x => `<tr class="click" onclick="C2.copAbrir('${esc(x.c.id)}')"><td><b>${esc(x.c.nombre || '—')}</b><div class="c2-l2">${esc(x.c.dominio || '—')}</div></td><td class="n">${$c(x.cobro)}</td><td class="n neg">${x.gastos ? $c(-x.gastos) : ''}</td><td class="n pos">${$c(x.ganancia)}</td><td style="text-align:right;color:var(--c2-info)">ver ›</td></tr>`).join('')}</tbody></table>
          <div class="c2-sub" style="margin-top:6px">Cobros: ${g.fc.movs.map(m => `${fD(m.fecha)} ${$c(num(m.monto) || 0)} (${esc(m.ret ? 'retención ' + RET_N[m.ret] : (cuenta(m.cuenta_id) || {}).nombre || '—')})`).join(' · ')}</div></td></tr>` : ''}`; }).join('');
    return abMesBar(xs.length, r2(xs.reduce((a, x) => a + x.cobro, 0)), r2(xs.reduce((a, x) => a + x.ganancia, 0))) + `<div class="c2-card"><h3>Facturas cobradas</h3><div class="c2-sub">Tocá una factura para ver sus operaciones.</div>
      ${gs.length ? `<div style="overflow-x:auto"><table class="c2-t ancha" style="margin-top:8px"><thead><tr><th>Cobrada</th><th>Factura</th><th>Operaciones</th><th class="n">Total banco</th><th class="n">Ganancia</th><th>Estado</th></tr></thead><tbody>${filas}</tbody></table></div>` : '<div class="c2-empty">No hay nada cobrado en ' + esc(nomMes(ym)) + '.</div>'}</div>`;
  }
  function vistaSocAbonadas(w) {
    const ym = C2.abMes || (C2.abMes = hoy().slice(0, 7)), jd = C2.socModo === 'johndeere';
    const xs = C2.soc.socs.filter(s => socTipo(s) === (jd ? 'johndeere' : 'sociedad')).filter(socEnContab).map(C2.socCalc).filter(x => x.estado === 'cobrada' && String(socFechaCobro(x) || '').slice(0, 7) === ym);
    const tot = r2(xs.reduce((a, x) => a + x.total, 0)), gan = r2(xs.reduce((a, x) => a + x.ganancia, 0));
    if (jd) {
      const G = {}; xs.forEach(x => { const k = String(x.fac.numero).trim().toLowerCase(); (G[k] = G[k] || { k, numero: x.fac.numero, fecha: x.fac.fecha, ops: [] }).ops.push(x); });
      const gs = Object.values(G).map(g => Object.assign(g, { cob: g.ops.map(socFechaCobro).sort().pop(), tot: r2(g.ops.reduce((a, x) => a + x.total, 0)), gan: r2(g.ops.reduce((a, x) => a + x.ganancia, 0)) })).sort((a, b) => String(b.cob).localeCompare(String(a.cob)));
      const filas = gs.map(g => { const k = 'jd' + g.k.replace(/[^a-z0-9]/g, ''), ab = C2.abAb === k;
        return `<tr class="click" onclick="C2.abAb=${ab ? 'null' : `'${k}'`};C2.render()"><td style="white-space:nowrap">${fD(g.cob)}</td><td style="font-weight:700">${esc(g.numero)}<div class="c2-l2">factura del ${fD(g.fecha)}</div></td><td>${g.ops.length} ${g.ops.length === 1 ? 'operación' : 'operaciones'} ${ab ? '▾' : '▸'}</td><td class="n" style="font-weight:700">${$c(g.tot)}</td><td class="n pos" style="font-weight:700">${$c(g.gan)}</td><td><span class="c2-b gr">Cobrada</span></td></tr>
          ${ab ? `<tr><td colspan="6" style="background:#fafaf9"><table class="c2-t"><tbody>${g.ops.map(x => `<tr class="click" onclick="C2.socTab='operaciones';C2.socAbrir('${esc(x.s.id)}')"><td><b>${esc(x.s.nombre_sociedad || '—')}</b>${x.s.nro_tramite ? `<div class="c2-l2">${esc(x.s.nro_tramite)}</div>` : ''}</td><td class="n">${$c(x.total)}</td><td class="n neg">${x.gastos ? $c(-x.gastos) : ''}</td><td class="n pos">${$c(x.ganancia)}</td><td style="text-align:right;color:var(--c2-info)">ver ›</td></tr>`).join('')}</tbody></table></td></tr>` : ''}`; }).join('');
      return abMesBar(xs.length, tot, gan) + `<div class="c2-card"><h3>Facturas a John Deere cobradas</h3><div class="c2-sub">Tocá una factura para ver sus operaciones.</div>
        ${gs.length ? `<div style="overflow-x:auto"><table class="c2-t ancha" style="margin-top:8px"><thead><tr><th>Cobrada</th><th>Factura</th><th>Operaciones</th><th class="n">Total</th><th class="n">Ganancia</th><th>Estado</th></tr></thead><tbody>${filas}</tbody></table></div>` : '<div class="c2-empty">No hay nada cobrado en ' + esc(nomMes(ym)) + '.</div>'}</div>`;
    }
    const filas = xs.slice().sort((a, b) => String(socFechaCobro(b)).localeCompare(String(socFechaCobro(a)))).map(x => `<tr class="click" onclick="C2.socTab='operaciones';C2.socAbrir('${esc(x.s.id)}')"><td style="white-space:nowrap">${fD(socFechaCobro(x))}</td><td><b>${esc(x.s.nombre_sociedad || '—')}</b>${x.s.cuit ? `<div class="c2-l2">CUIT ${esc(x.s.cuit)}</div>` : ''}</td><td>${esc(x.fac.numero)}<div class="c2-l2">del ${fD(x.fac.fecha)}</div></td><td class="n" style="font-weight:700">${$c(x.total)}</td><td class="n neg">${x.gastos ? $c(-x.gastos) : ''}</td><td class="n pos" style="font-weight:700">${$c(x.ganancia)}</td><td><span class="c2-b gr">Cobrada</span></td></tr>`).join('');
    return abMesBar(xs.length, tot, gan) + `<div class="c2-card"><h3>Sociedades cobradas</h3>
      ${xs.length ? `<div style="overflow-x:auto"><table class="c2-t ancha" style="margin-top:8px"><thead><tr><th>Cobrada</th><th>Sociedad</th><th>Factura</th><th class="n">Total</th><th class="n">Gastos</th><th class="n">Ganancia</th><th>Estado</th></tr></thead><tbody>${filas}</tbody></table></div>` : '<div class="c2-empty">No hay nada cobrado en ' + esc(nomMes(ym)) + '.</div>'}</div>`;
  }
  function vistaCopLista(w) {
    const f = C2.copF, xs = copsM().filter(copEnContab).map(C2.copCalc);
    const sinTar = !C2.cop.tar.resto && !C2.cop.tar.sur;
    const sinFac = xs.filter(x => x.estado === 'sin' && x.c.fecha_entregada);
    const porCobrar = facsM().filter(x => !x.anulada).map(copFacCalc).reduce((a, x) => a + Math.max(x.saldo, 0), 0);
    const gPend = xs.reduce((a, x) => a + x.gPend, 0);
    const mes = hoy().slice(0, 7);
    const delMes = xs.filter(x => String(copFechaCobro(x) || '').slice(0, 7) === mes);   // v3.9.191: cobradas este mes
    const lista = xs.filter(x => {
      if (x.estado === 'cobrada' && f.estado !== 'gpend') return false;   // v3.9.204: las cobradas van a ✅ Abonadas
      if (x.estado === 'facturada' && f.estado !== 'gpend' && f.estado !== 'facturada' && f.estado !== 'pagar') return false;   // v3.9.251: las facturadas van a Facturas al banco
      if (f.estado === 'gpend' ? !(x.gPend >= 0.5) : f.estado === 'pagar' ? !ibParaPagar(x) : (f.estado && x.estado !== f.estado)) return false;
      if (f.zona && x.zona !== f.zona) return false;
      if (f.q && ![x.c.nombre, x.c.dni, x.c.dominio, x.c.sucursal, x.c.gestor_interviniente, x.c.nro_tramite, x.factura && x.factura.numero].join(' ').toLowerCase().includes(f.q.toLowerCase())) return false;
      return true;
    }).sort((a, b) => String(b.c.fecha_entregada || b.c.fecha_pedido || '').localeCompare(String(a.c.fecha_entregada || a.c.fecha_pedido || '')));
    const sel = Object.keys(C2.copSel).filter(id => C2.copSel[id] && xs.some(x => String(x.c.id) === id && x.estado === 'sin'));
    const selTot = sel.reduce((a, id) => a + copCobro(copDe(id)), 0);
    const tot = lista.reduce((a, x) => { a.c += x.cobro; a.g += x.gastos; a.h += x.P.honorario; a.i += x.P.iva; a.e += x.P.envio; a.f += x.P.form; a.l += x.P.legal; return a; }, { c: 0, g: 0, h: 0, i: 0, e: 0, f: 0, l: 0 });
    const filas = lista.map(x => `<tr class="click" onclick="C2.copAbrir('${esc(x.c.id)}')">
        <td onclick="event.stopPropagation()" style="width:28px">${w && x.estado === 'sin' && x.c.fecha_entregada ? `<input type="checkbox" title="Para facturar"${C2.copSel[x.c.id] ? ' checked' : ''} onchange="C2.copSel['${esc(x.c.id)}']=this.checked;C2.render()">` : ''}</td>
        <td style="white-space:nowrap">${x.c.fecha_entregada ? fD(x.c.fecha_entregada) : `<span class="c2-f">${esc(x.c.estado || 'sin finalizar')}</span>`}${ibParaPagar(x) ? ' <span class="c2-b am">Para pagar</span>' : ''}</td>
        <td><div style="font-weight:700">${esc(x.c.nombre || '—')}</div><div class="c2-l2" style="font-weight:800;letter-spacing:.06em;color:#475569">${esc(x.c.dominio || '—')}</div></td>
        <td><div>${esc(x.c.sucursal || '—')}</div><div class="c2-l2">${x.c.gestor_interviniente ? esc(x.c.gestor_interviniente) + ' · ' : ''}${COP_ZONA[x.zona]}</div></td>
        <td class="n dz">${$c(x.P.honorario)}${x.cobroAj && !x.factura ? '<span class="c2-aj">ajuste</span>' : ''}</td>
        <td class="n dz">${$c(x.P.iva)}</td>
        <td class="n dz">${$c(x.P.envio)}</td>
        <td class="n dz">${$c(x.P.form)}</td>
        <td class="n dz">${$c(x.P.legal)}</td>
        <td class="n" style="font-weight:700">${$c(x.cobro)}</td>
        <td class="n neg">${x.gastos ? $c(-x.gastos) : ''}${(x.P ? x.P.reint : x.reint) ? `<div class="c2-f" style="font-size:var(--c2-fs-xs);color:var(--c2-pos)" title="Gastos que se le cobran: van sumados en el total a cobrar">se le cobra +${$c(x.P ? x.P.reint : x.reint)}</div>` : ''}</td>
        <td class="n" style="font-weight:700">${$c(x.ganancia)}</td>
        <td style="white-space:nowrap">${copBadge(x)}${w && x.estado === 'facturada' && C2.caja.ok ? ` <button class="c2-btn pri" style="padding:2px 9px" title="El banco pagó la factura ${esc(x.factura.numero)}: registra el cobro en Caja" onclick="event.stopPropagation();C2.copCobrar(${x.factura.id})">💰 Pagado</button>` : ''}${x.gPend >= 0.5 ? ` <span class="c2-b am" title="Gastos cargados que todavía no pagaste (no es pérdida: se pagan con el botón Pagar)">a pagar ${$c(x.gPend)}</span>` : ''}</td>
      </tr>`).join('');
    return `
      ${sinTar && w ? `<div class="c2-note" style="background:var(--c2-pend-bg);margin:0 0 12px">Todavía no están cargadas las tarifas del banco. <a href="#" onclick="C2.copTab='tarifas';C2.render();return false">Cargalas en Tarifas ›</a></div>` : ''}
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        ${(() => { const pp = xs.filter(ibParaPagar); return `<div class="c2-kpi c2-kpi-click${f.estado === 'pagar' ? ' on' : ''}" onclick="C2.copFiltrar('estado','${f.estado === 'pagar' ? '' : 'pagar'}')" title="Cargá lo que pagaste"><div class="l">Para pagar</div><div class="v ${pp.length ? 'neg' : ''}">${pp.length}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${C2.copModo === 'informe' ? 'informes pedidos' : 'copias'} sin pago cargado</div></div>`; })()}
        <div class="c2-kpi c2-kpi-click${f.estado === 'sin' ? ' on' : ''}" onclick="C2.copFiltrar('estado','${f.estado === 'sin' ? '' : 'sin'}')" title="Ver solo estas"><div class="l">Finalizadas sin facturar</div><div class="v">${sinFac.length}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${$c(sinFac.reduce((a, x) => a + x.cobro, 0))} a facturar</div></div>
        <div class="c2-kpi c2-kpi-click" onclick="C2.copTab='facturas';C2.render()" title="Ver facturas al banco"><div class="l">El banco te debe</div><div class="v">${$c(Math.round((porCobrar + xs.filter(x => x.estado === 'sin').reduce((a, x) => a + x.cobro, 0)) * 100) / 100)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${$c(xs.filter(x => x.estado === 'sin').reduce((a, x) => a + x.cobro, 0))} sin facturar · ${$c(porCobrar)} facturado</div></div>
        <div class="c2-kpi c2-kpi-click${f.estado === 'gpend' ? ' on' : ''}" onclick="C2.copFiltrar('estado','${f.estado === 'gpend' ? '' : 'gpend'}')" title="Ver solo estas"><div class="l">Gastos a pagar</div><div class="v" style="${gPend ? 'color:var(--c2-pend)' : ''}">${$c(gPend)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">cargados y sin pagar</div></div>
        <div class="c2-kpi c2-kpi-click" onclick="C2.abMes='${mes}';C2.copTab='abonadas';C2.render()" title="Ver las cobradas en ✅ Abonadas"><div class="l">Ganancia del mes</div><div class="v pos">${$c(delMes.reduce((a, x) => a + x.ganancia, 0))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${delMes.length} copia${delMes.length !== 1 ? 's' : ''} cobrada${delMes.length !== 1 ? 's' : ''} este mes</div></div>
      </div>
      <div class="c2-card">
        <div class="c2-fil" style="margin-top:0">
          <input id="c2-cpq" placeholder="🔍 Nombre, DNI, dominio, registro, gestor, N° factura…" value="${esc(f.q)}" oninput="C2.copF.q=this.value;clearTimeout(C2._t);C2._t=setTimeout(()=>{C2.render();const i=document.getElementById('c2-cpq');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)" style="min-width:240px">
          <select onchange="C2.copFiltrar('estado',this.value)">${[['', 'Todos los estados'], ['pagar', 'Para pagar']].concat([['sin', 'Sin facturar'], ['facturada', 'Facturadas sin cobrar'], ['gpend', 'Con gastos sin pagar']]).map(([v, t]) => `<option value="${v}"${f.estado === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
          <select onchange="C2.copFiltrar('zona',this.value)"><option value="">Todas las zonas</option>${Object.entries(COP_ZONA).map(([v, t]) => `<option value="${v}"${f.zona === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
          <button class="c2-btn" onclick="C2.copF={q:'',estado:'',zona:''};C2.render()">✕ Limpiar</button>
        </div>
        ${w && sel.length ? `<div class="c2-note" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--c2-info-bg);margin:0 0 10px">${sel.length} copia${sel.length !== 1 ? 's' : ''} tildada${sel.length !== 1 ? 's' : ''} · <b>${$c(selTot)}</b>
          <button class="c2-btn pri" onclick="C2.copFacturar()">🧾 Facturar al banco</button><button class="c2-btn" onclick="C2.copSel={};C2.render()">Destildar</button></div>`
        : w ? '<div class="c2-sub" style="margin-bottom:8px">Tildá ☑ las copias de una misma factura para facturar · tocá una fila para ver el detalle. · <a href="#" onclick="C2.copFacturarVarios();return false">🧾 Factura juntando varios tipos</a></div>' : ''}
        <div class="c2-sub" style="margin-bottom:8px">${lista.length} copia${lista.length !== 1 ? 's' : ''} · Cobro <b>${$c(tot.c)}</b> · Gastos <b class="neg">${$c(-tot.g)}</b> · Ganancia <b class="${tot.c - tot.i - tot.g < 0 ? 'neg' : 'pos'}">${$c(tot.c - tot.i - tot.g)}</b>${lista.length ? ` · ${botonDesg()}` : ''}</div>
        <div style="overflow-x:auto">
        ${lista.length ? `<table class="c2-t ancha${C2.copDesg ? '' : ' sin-desg'}"><thead><tr><th></th><th>Finalizada</th><th>Nombre · dominio</th><th>Registro · gestor · zona</th><th class="n dz">Honorario</th><th class="n dz">IVA</th><th class="n dz">Envío</th><th class="n dz">Formularios</th><th class="n dz">Legalización</th><th class="n">Total banco</th><th class="n">Gastos</th><th class="n">Ganancia</th><th>Estado</th></tr></thead><tbody>${filas}
          <tr class="tot"><td colspan="4">Total (${lista.length} copia${lista.length !== 1 ? 's' : ''})</td><td class="n dz">${$c(tot.h)}</td><td class="n dz">${$c(tot.i)}</td><td class="n dz">${$c(tot.e)}</td><td class="n dz">${$c(tot.f)}</td><td class="n dz">${$c(tot.l)}</td><td class="n">${$c(tot.c)}</td><td class="n">${tot.g ? $c(-tot.g) : ''}</td><td class="n">${$c(tot.c - tot.i - tot.g)}</td><td></td></tr></tbody></table>`
        : (xs.length ? '<div class="c2-empty">No hay copias con estos filtros.<br><a href="#" onclick="C2.copF={q:\'\',estado:\'\',zona:\'\'};C2.render();return false">✕ Limpiar filtros</a></div>' : '<div class="c2-empty">Todavía no hay copias.<br><small>Entran acá solas apenas se cargan en Copias Registrales.</small></div>')}
        </div>
      </div>`;
  }

  // ── detalle de una copia ──
  function vistaCopia(id) {
    const c = copDe(id);
    if (!c) return `<div class="c2-card c2-empty">No se encontró la copia. <button class="c2-btn" onclick="C2.copId=null;C2.render()">← Volver</button></div>`;
    const x = C2.copCalc(c), w = C2.puedeEscribir();
    const bloq = x.factura && C2.mesCerrado(x.factura.fecha);
    const paso = (ok, titulo, sub, pend) => `<li><span class="c2-dot" style="background:${ok ? 'var(--c2-pos)' : pend ? 'var(--c2-acc)' : 'var(--c2-gris2)'}"></span><div><div style="font-weight:700">${titulo}</div><div style="font-size:var(--c2-fs-sm);color:var(--muted)">${sub}</div></div></li>`;
    const filaG = ([k, n]) => {
      const g = x.g[k];
      const ult = g.pagos.length ? g.pagos[g.pagos.length - 1] : null;
      const ib = true, dif = Math.round(((g.cobroM || 0) - (g.monto || 0)) * 100) / 100;
      return `<tr><td>${n}${otrosDet(x.l, k)}${g.cobra && !ib ? ' <span class="c2-b bl" title="Se suma a la factura al banco">se le cobra al banco</span>' : ''}</td><td class="n ${g.monto ? 'neg' : ''}">${g.monto ? $c(-g.monto) : '<span class="c2-f">sin cargar</span>'}</td>${ib ? `<td class="n">${g.cobra ? (g.cobroM ? `<b class="pos">${$c(g.cobroM)}</b>${g.monto && Math.abs(dif) >= 0.5 ? `<div class="c2-f" style="font-size:var(--c2-fs-xs);color:${dif < 0 ? 'var(--c2-neg)' : 'var(--c2-pos)'}">${dif > 0 ? '+' : ''}${$c(dif)}</div>` : ''}` : '<span class="c2-f">—</span>') : '<span class="c2-f" style="font-size:var(--c2-fs-xs)">no se cobra</span>'}</td>` : ''}
        <td>${!g.monto ? '' : g.pend < 0.5 ? `<span class="c2-b gr">Pagado ${ult ? fD(ult.fecha) : ''}</span>` : `<span class="c2-b am">Pendiente ${$c(g.pend)}</span>`}</td>
        <td style="text-align:right;white-space:nowrap">${w && !bloq ? `<button class="c2-ed" title="Corregir el monto" onclick="C2.copEditarGasto('${esc(c.id)}','${k}')">✏️</button> ` : ''}${w && g.monto && g.pend >= 0.5 && C2.caja.ok ? `<button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" onclick="C2.copPagar('${esc(c.id)}','${k}')">Pagar</button>` : ''}</td></tr>`;
    };
    const gastosOk = copGL(x.l).every(([k]) => x.g[k].pend < 0.5);
    const algunGasto = copGL(x.l).some(([k]) => x.g[k].monto) || !!(x.form && x.form.monto);
    const pasos = [
      paso(!!c.fecha_entregada, 'Copia finalizada (prenda entregada)', c.fecha_entregada ? fD(c.fecha_entregada) : 'Todavía en trámite (' + esc(c.estado || 'Pedida') + ')', false),
      paso(!!x.factura, 'Facturada al banco', x.factura ? `Factura <b>${esc(x.factura.numero)}</b> del ${fD(x.factura.fecha)}` : 'Pendiente · ' + $c(x.cobro), !x.factura && !!c.fecha_entregada),
      paso(x.estado === 'cobrada', 'Cobrada', x.estado === 'cobrada' ? 'Factura cobrada ' + fD(x.fc.movs[x.fc.movs.length - 1].fecha) : x.factura ? 'Falta cobrar la factura · saldo ' + $c(x.fc.saldo) : '—', x.estado === 'facturada')
    ].concat(copGL(x.l).filter(([k]) => x.g[k].monto).map(([k, n]) => paso(x.g[k].pend < 0.5, 'Pago ' + n.toLowerCase(), x.g[k].pend < 0.5 ? 'Pagado ' + fD(x.g[k].pagos[x.g[k].pagos.length - 1].fecha) : 'Pendiente · ' + $c(x.g[k].pend), true)))
      .concat([paso(x.estado === 'cobrada' && gastosOk, 'Cerrada', 'Cuando todo lo anterior esté hecho', false)]).join('');
    const movs = x.movs.concat(x.fc ? x.fc.movs : []).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || a.id - b.id);
    const filasM = movs.map(m => { const ct = cuenta(m.cuenta_id); return `<tr><td style="white-space:nowrap">${fD(m.fecha)}</td><td>${esc(descMov(m))}${m.detalle ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(m.detalle)}</div>` : ''}</td><td>${esc(ct ? ct.nombre : '—')}</td>
      <td class="n ${m.tipo === 'ingreso' ? 'pos' : 'neg'}">${m.tipo === 'ingreso' ? '' : '−'}${$c(num(m.monto))}</td>
      <td style="text-align:right">${w && m.copia_id ? `<button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" onclick="C2.abrirAnular('${m.id}')">Anular</button>` : ''}</td></tr>`; }).join('');
    return `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div>
          <div class="c2-kick"><a href="#" onclick="C2.copId=null;C2.render();return false" style="color:inherit">← Copias Registrales</a></div>
          <div class="c2-h1">${esc(c.nombre || '—')} · ${esc(c.dominio || '—')}</div>
          <div class="c2-sub">${c.nro_tramite ? 'Trámite N° ' + esc(c.nro_tramite) + ' · ' : ''}Pedida ${fD(c.fecha_pedido)} · Registro: ${esc(c.sucursal || '—')} · Gestor: ${esc(c.gestor_interviniente || '—')}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><span class="c2-b gy">Zona: ${COP_ZONA[x.zona]}</span></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">${w && !bloq ? `<button class="c2-btn pri" onclick="C2.copEditar('${esc(c.id)}')">✏️ Cargar montos</button>` : ''}</div>
      </div>
      ${bloq ? `<div class="c2-note" style="margin-top:14px;background:var(--c2-pend-bg)">${msgCerrado(x.factura.fecha)}</div>` : ''}
      <div class="c2-franja">
        <div><div class="l">Total al banco</div><div class="v">${$c(x.cobro)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">incluye IVA ${$c(x.P.iva)}</div></div>
        <div><div class="l">Gastos</div><div class="v" style="color:var(--c2-neg)">${x.gastos ? $c(-x.gastos) : '$0'}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${x.P.reint ? 'se le cobra ' + $c(x.P.reint) : x.gPend >= 0.5 ? 'a pagar ' + $c(x.gPend) : 'pagados por nosotros'}</div></div>
        <div><div class="l">Ganancia</div><div class="v" style="color:${x.ganancia < 0 ? 'var(--c2-neg)' : 'var(--c2-pos)'}">${$c(x.ganancia)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">sin IVA</div></div>
        <div><div class="l">Estado</div><div style="margin-top:6px">${copBadge(x)}</div>${x.gPend >= 0.5 ? `<div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:4px">gastos a pagar ${$c(x.gPend)}</div>` : ''}</div>
      </div>
      <div class="c2-grid2" style="margin-top:16px">
        <div>
          <div class="c2-card">
            <h3>1 · Cuánto paga el banco</h3>
            <table class="c2-t" style="margin-top:10px"><tbody>
              <tr><td>Zona</td><td class="c2-f">${x.zonaManual ? 'elegida a mano' : 'automática (por registro / provincia del gestor)'}</td><td class="n">${COP_ZONA[x.zona]}</td></tr>
              <tr><td>Honorario ${x.cobroAj && !x.factura ? '<span class="c2-aj">ajuste</span>' : ''}</td><td class="c2-f">${x.factura ? 'fijado al facturar' : x.l.cobro !== null && x.l.cobro !== undefined ? 'corregido a mano (tarifa ' + $c(x.tarifa) + ')' : 'tarifa ' + COP_ZONA[x.zona]}</td><td class="n">${$c(x.P.honorario)}</td></tr>
              <tr><td>IVA</td><td class="c2-f">${x.P.fijo ? 'fijado al facturar' : String(C2.cop.tar.iva).replace('.', ',') + ' % del honorario'}</td><td class="n">${$c(x.P.iva)}</td></tr>
              <tr><td>Envío</td><td class="c2-f">${x.P.fijo ? 'fijado al facturar' : 'fijo por copia'}</td><td class="n">${$c(x.P.envio)}</td></tr>
              <tr><td>Formularios</td><td class="c2-f">${x.P.fijo ? 'fijado al facturar' : x.P.hayForm ? esc(x.P.formTxt) + (x.P.sinPrecioForm.length ? ' · <span class="c2-b am">falta precio</span>' : '') + ' · sin IVA' : COP_N_FORM + ' × ' + $c(C2.cop.tar.formulario) + ' (tarifa)'}</td><td class="n">${$c(x.P.form)}</td></tr>
              <tr><td>Legalización</td><td class="c2-f">${x.P.fijo ? 'fijado al facturar' : 'fija por copia'}</td><td class="n">${$c(x.P.legal)}</td></tr>
              ${x.P.reint ? `<tr><td>Gastos que se le cobran</td><td class="c2-f">${x.P.fijo ? 'fijado al facturar' : COP_GASTOS.filter(([k]) => x.g[k].cobra && x.g[k].cobroM).map(([k, n]) => gNomL(x.l, k, n) + ' ' + $c(x.g[k].cobroM)).join(' + ')} · sin IVA</td><td class="n">${$c(x.P.reint)}</td></tr>` : ''}
              <tr class="tot"><td>Total al banco</td><td class="c2-f">honorario + IVA + envío + formularios + legalización${x.P.reint ? ' + gastos' : ''}</td><td class="n">${$c(x.cobro)}</td></tr>
            </tbody></table>
          </div>
          <div class="c2-card">
            <h3>2 · Gastos de la copia</h3>
            <div class="c2-sub">Se cargan a mano con ✏️ Cargar montos y se pagan uno por uno: cada pago queda en Caja y bancos</div>
            <table class="c2-t" style="margin-top:10px"><thead><tr><th>Gasto</th><th class="n">Pagamos</th><th class="n">Le cobramos</th><th>Pago</th><th></th></tr></thead><tbody>
              ${copGL(x.l).filter(([k]) => x.g[k].monto || x.g[k].pagos.length).map(filaG).join('') || '<tr><td colspan="5" class="c2-f" style="padding:14px 10px">Todavía no hay gastos cargados.</td></tr>'}${true ? C2.feFilaGasto(x.form).replace(/(<td class="n[^"]*">[^<]*<\/td>)/, '$1<td></td>') + C2.feFilaManual(x.fm, w && !bloq, 'cop', c.id).replace(/(<td class="n[^"]*">[\s\S]*?<\/td>)/, '$1<td></td>') : C2.feFilaGasto(x.form) + C2.feFilaManual(x.fm, w && !bloq, 'cop', c.id)}
${w && !bloq ? `<tr><td colspan="5" style="padding:8px 10px"><button class="c2-btn" style="padding:4px 11px;font-size:var(--c2-fs-sm)" onclick="C2.copEditar('${esc(c.id)}')">＋ Agregar o corregir gastos</button></td></tr>` : ''}
              <tr class="tot"><td>Total gastos</td><td class="n">${$c(-x.gastos)}</td>${true ? `<td class="n pos">${x.P.reint ? $c(x.P.reint) : ''}</td>` : ''}<td colspan="2"></td></tr>
            </tbody></table>
          </div>
          <div class="c2-card">
            <h3>3 · Ganancia de este trámite</h3>
            ${(() => {   // v3.9.185: igual que John Deere, sin IVA y desglosada
              const fc = Math.round(((x.form.monto || 0) + (x.fm.monto || 0)) * 100) / 100, gc = Math.round(copGL(x.l).reduce((a, [k]) => a + (x.g[k].cobra ? x.g[k].monto || 0 : 0), 0) * 100) / 100;
              const nos = copGL(x.l).filter(([k]) => !x.g[k].cobra && x.g[k].monto), rr = v => Math.round(v * 100) / 100;
              const sg = v => `<td class="n ${v < 0 ? 'neg' : v > 0 ? 'pos' : ''}">${v > 0 ? '+' : ''}${$c(v)}</td>`;
              return `<table class="c2-t" style="margin-top:10px"><tbody>
              <tr><td>Honorario <span class="c2-f" style="font-size:var(--c2-fs-xs)">(sin IVA)</span></td>${sg(x.P.honorario)}</tr>
              ${x.P.envio ? `<tr><td>Envío <span class="c2-f" style="font-size:var(--c2-fs-xs)">(monto fijo que paga el banco)</span></td>${sg(x.P.envio)}</tr>` : ''}
              ${x.P.legal ? `<tr><td>Legalización <span class="c2-f" style="font-size:var(--c2-fs-xs)">(monto fijo que paga el banco)</span></td>${sg(x.P.legal)}</tr>` : ''}
              ${x.P.form || fc ? `<tr><td>Formularios <div class="c2-f" style="font-size:var(--c2-fs-xs)">cobrado ${$c(x.P.form)} − costo ${$c(fc)}</div></td>${sg(rr(x.P.form - fc))}</tr>` : ''}
              ${x.P.reint || gc ? `<tr><td>Gastos que se le cobran al banco <div class="c2-f" style="font-size:var(--c2-fs-xs)">cobrado ${$c(x.P.reint)} − pagado ${$c(gc)}${Math.abs(x.P.reint - gc) < 0.5 ? ' · se compensan' : ''}</div></td>${sg(rr(x.P.reint - gc))}</tr>` : ''}
              ${nos.map(([k, n]) => `<tr><td>Gasto ${n.toLowerCase()} <span class="c2-f" style="font-size:var(--c2-fs-xs)">(lo pagamos nosotros)</span></td>${sg(-x.g[k].monto)}</tr>`).join('')}
              <tr class="tot"><td>Ganancia</td><td class="n">${$c(x.ganancia)}</td></tr>
            </tbody></table><div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:6px">El IVA (${$c(x.P.iva)}) no cuenta como ganancia: se le paga a AFIP.</div>`;
            })()}
            ${!algunGasto ? '<div class="c2-note" style="margin-top:10px;background:var(--c2-pend-bg)">Todavía no hay gastos cargados: la ganancia es todo el cobro.</div>' : ''}
            ${x.l.obs ? `<div class="c2-note" style="margin-top:10px">${esc(x.l.obs)}</div>` : ''}
          </div>
        </div>
        <div>
          ${(() => { const fb = C2.feBloque(copTipo(x.c), x.c.id, (x.g.escribania || {}).monto || 0); return fb ? `<details class="c2-mas"><summary>Formularios y escribanía</summary>${fb}</details>` : ''; })()}
          <details class="c2-mas"><summary>Recorrido del dinero</summary><div class="c2-card"><h3>Recorrido del dinero</h3><ul class="c2-tl">${pasos}</ul></div></details>
          <details class="c2-mas"><summary>Movimientos en Caja <span class="c2-f" style="font-weight:600;margin-left:auto;margin-right:8px">${movs.length}</span></summary><div class="c2-card"><h3>Movimientos en Caja</h3>
            ${movs.length ? `<table class="c2-t" style="margin-top:8px"><tbody>${filasM}</tbody></table>` : '<div class="c2-sub" style="margin-top:6px">Todavía no hay movimientos de esta copia.</div>'}
            ${x.fc && x.fc.movs.length ? '<div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:6px">El cobro es de toda la factura (se anula desde Facturas al banco o Caja).</div>' : ''}
          </div></details>
        </div>
      </div>`;
  }

  // ── cargar zona, cobro y gastos ──
  C2.copEditar = function (id) {
    if (!C2.puedeEscribir()) return;
    const c = copDe(id); if (!c) return;
    const x = C2.copCalc(c);
    if (x.factura && C2.mesCerrado(x.factura.fecha)) { toast(msgCerrado(x.factura.fecha), 'warn'); return; }
    const T0 = tarDe(copTipo(c)), cDef = k => x.factura || x.g[k].monto || x.l['gasto_' + k] !== null && x.l['gasto_' + k] !== undefined ? null : k === 'envio' ? T0.costo_envio : k === 'legalizacion' ? T0.costo_legalizacion : k === 'registro' && copTipo(c) === 'informe' ? T0.costo_informe : null;   // v3.9.191: «nos sale» de Tarifas
    const inp0 = (k, n) => `<label class="c2m-l">${n}<input type="text" inputmode="decimal" id="c2cp-${k}" value="${cDef(k) ? fmtIn(cDef(k)) : fmtIn(x.g[k].monto)}" placeholder="$ 0">${x.g[k].pagado ? `<span class="c2-f" style="font-size:var(--c2-fs-xs);font-weight:400">ya pagado ${$c(x.g[k].pagado)}</span>` : ''}</label>`;
    const ibM = true, gc0 = (x.l.gastos_cobro && typeof x.l.gastos_cobro === 'object') ? x.l.gastos_cobro : {};
    const cm = k => !ibM ? '' : `<label class="c2m-l" id="c2cp-cmw-${k}" style="margin-top:6px${x.P.cobra[k] ? '' : ';display:none'}">Le cobramos al banco<input type="text" inputmode="decimal" id="c2cp-cm-${k}" value="${gc0[k] !== undefined && gc0[k] !== null ? fmtIn(num(gc0[k])) : ''}" placeholder="${k === 'registro' && tarDe(copTipo(c)).informe ? 'vacío = precio del informe (' + $c(tarDe(copTipo(c)).informe) + ')' : 'vacío = lo mismo que pagamos'}"${x.factura ? ' disabled' : ''}></label>`;   // v3.9.190
    const inp = (k, n) => `<div>${inp0(k, n)}<label class="c2m-chk" style="margin-top:6px;font-size:var(--c2-fs-xs);cursor:pointer"><input type="checkbox" id="c2cp-cb-${k}"${x.P.cobra[k] ? ' checked' : ''}${x.factura ? ' disabled' : ''} onchange="C2.copCbPrev()"> Se le cobra al banco</label>${cm(k)}</div>`;   // v3.9.185
    C2.modal('✏️ ' + esc(c.dominio || '') + ' · ' + esc(c.nombre || ''), `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Zona<select id="c2cp-zona">
          <option value=""${!x.zonaManual ? ' selected' : ''}>Automática (${COP_ZONA[x.zAuto]})</option>
          ${Object.entries(COP_ZONA).map(([v, t]) => `<option value="${v}"${x.zonaManual && x.l.zona === v ? ' selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="c2m-l">Honorario${x.factura ? ' (ya facturada)' : ''}<input type="text" inputmode="decimal" id="c2cp-cobro" value="${x.l.cobro !== null && x.l.cobro !== undefined ? fmtIn(num(x.l.cobro)) : ''}" placeholder="vacío = tarifa (${$c(x.tarifa)})"${x.factura ? ' disabled' : ''}></label>
        ${C2.feCampo(x.l, copTipo(c), c.fecha_pedido || c.fecha_entregada, !!x.factura)}
        <div style="grid-column:1/-1"><table class="c2m-tg"><thead><tr><th>Gasto</th><th>Pagamos</th><th style="text-align:center">¿Se cobra al banco?</th><th>Le cobramos</th></tr></thead><tbody>
          ${COP_GASTOS.map(([k, n]) => `<tr><td><b>${k === 'otros' ? 'Otros' : n}</b>${x.g[k].pagado ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">ya pagado ${$c(x.g[k].pagado)}</div>` : ''}</td>
            <td><input type="text" inputmode="decimal" id="c2cp-${k}" value="${cDef(k) ? fmtIn(cDef(k)) : fmtIn(x.g[k].monto)}" placeholder="$ 0"></td>
            <td style="text-align:center"><input type="checkbox" id="c2cp-cb-${k}"${x.P.cobra[k] ? ' checked' : ''}${x.factura ? ' disabled' : ''} onchange="C2.copCbPrev()" style="width:18px;height:18px"></td>
            <td><span id="c2cp-cmw-${k}"${x.P.cobra[k] ? '' : ' style="display:none"'}><input type="text" inputmode="decimal" id="c2cp-cm-${k}" value="${gc0[k] !== undefined && gc0[k] !== null ? fmtIn(num(gc0[k])) : ''}" placeholder="${k === 'registro' && tarDe(copTipo(c)).informe ? 'vacío = precio del informe (' + $c(tarDe(copTipo(c)).informe) + ')' : '= pagamos'}" title="Vacío = le cobramos lo mismo que pagamos"${x.factura ? ' disabled' : ''}></span></td></tr>${k === 'otros' ? `<tr><td colspan="4">${otrosCampo('c2cp', x.l)}</td></tr>` : ''}`).join('')}
        </tbody></table>
          <div id="c2cp-extras" style="margin-top:8px;display:flex;flex-direction:column;gap:6px">${copExtras(x.l).map(e => C2._copExFila(e.k, e.n, e.m, x.g[e.k] ? x.g[e.k].pagado : 0)).join('')}</div>
          <button class="c2-btn" type="button" style="margin-top:6px;padding:4px 11px;font-size:var(--c2-fs-sm)" onclick="C2.copExAgregar()">＋ Agregar otro gasto</button></div>
        <div id="c2cp-cbprev" class="c2-note" style="grid-column:1/-1;margin:0;font-size:var(--c2-fs-sm)"></div>
        <label class="c2m-l" style="grid-column:1/-1">Observaciones<textarea id="c2cp-obs" rows="2">${esc(x.l.obs || '')}</textarea></label>
      </div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Los gastos se pagan después, uno por uno, con el botón Pagar (queda en Caja y bancos).</div>`,
      `<button class="c2-btn pri" onclick="C2.copGuardar('${esc(c.id)}')">Guardar</button>`);
    C2.feManPrev();
    COP_GASTOS.forEach(([k]) => { ['c2cp-', 'c2cp-cm-'].forEach(pf => { const i = document.getElementById(pf + k); if (i && i.addEventListener) i.addEventListener('input', C2.copCbPrev); }); }); C2.copCbPrev();
    { const d = document.getElementById('c2cp-otros-det'); if (d && d.addEventListener) d.addEventListener('change', () => { otrosArreglar('c2cp'); C2.copCbPrev(); }); }   // v3.9.189
  };
  C2._copExFila = (k, n, m, pagado) => `<div data-cpx="${esc(k)}" style="display:grid;grid-template-columns:1fr 150px auto;gap:8px;align-items:center"><input type="text" id="c2cp-xn-${esc(k)}" value="${esc(n || '')}" placeholder="¿Qué es? (ej. 2do informe)"><input type="text" inputmode="decimal" id="c2cp-xm-${esc(k)}" value="${m ? fmtIn(num(m)) : ''}" placeholder="$ 0" style="text-align:right">${pagado ? `<span class="c2-f" style="font-size:var(--c2-fs-xs)">pagado ${$c(pagado)}</span>` : `<button class="c2-ed" type="button" title="Quitar" onclick="this.parentNode.remove()">✕</button>`}</div>`;
  C2.copExAgregar = function () {
    const box = document.getElementById('c2cp-extras'); if (!box) return;
    const k = 'x' + Date.now().toString(36);
    box.insertAdjacentHTML('beforeend', C2._copExFila(k, '', null, 0));
    const i = document.getElementById('c2cp-xn-' + k); if (i) i.focus();
  };
  C2.copCbPrev = function () {   // v3.9.185: suma de los gastos tildados
    const el = document.getElementById('c2cp-cbprev'); if (!el) return;
    COP_GASTOS.forEach(([k]) => { const w = document.getElementById('c2cp-cmw-' + k), cb = document.getElementById('c2cp-cb-' + k); if (w && cb) w.style.display = cb.checked ? '' : 'none'; });   // v3.9.190
    const xs = COP_GASTOS.filter(([k]) => { const c = document.getElementById('c2cp-cb-' + k); return c && c.checked; }).map(([k, n]) => { const cmI = document.getElementById('c2cp-cm-' + k), t = cmI ? String(cmI.value || '').trim() : '', ph = cmI ? String(cmI.placeholder || '') : ''; const inf = /precio del informe \(([^)]*)\)/.exec(ph); return [n, t ? numIn(t) || 0 : inf ? numIn(inf[1]) || 0 : numIn(String(val('c2cp-' + k) || '').trim()) || 0]; }).filter(([, v]) => v);
    const t = xs.reduce((a, [, v]) => a + v, 0);
    el.innerHTML = xs.length ? `🧾 Se le cobran al banco: ${xs.map(([n, v]) => n + ' ' + $c(v)).join(' + ')} = <b>${$c(t)}</b> <span class="c2-f">(se suman a la factura, sin IVA)</span>` : 'Tildá los gastos que se le cobran al banco: se suman a la factura. Los demás quedan solo como gasto nuestro.';
  };
  C2.copGuardar = async function (id) {
    if (!C2.puedeEscribir()) return;
    const c = copDe(id); if (!c) return;
    const x = C2.copCalc(c);
    let cambiosCm = null;
    const row = { copia_id: String(c.id), zona: val('c2cp-zona') || null, obs: String(val('c2cp-obs') || '').trim() || null, actualizado_por: quien(), updated_at: new Date().toISOString() };
    if (!x.factura) {
      const t = String(val('c2cp-cobro') || '').trim();
      row.cobro = t ? numIn(t) : null;
      if (t && (row.cobro === null || row.cobro < 0)) return mErr('El honorario no es válido');
    }
    { const e = feCampoLeer(row); if (e) return mErr(e); }   // v3.9.181
    otrosArreglar('c2cp');   // v3.9.189
    for (const [k, n] of COP_GASTOS) {
      const t = String(val('c2cp-' + k) || '').trim();
      const v = t ? numIn(t) : null;
      if (t && (v === null || v < 0)) return mErr('El gasto ' + n.toLowerCase() + ' no es válido');
      if ((v || 0) < x.g[k].pagado - 0.5) return mErr(`El gasto ${n.toLowerCase()} no puede ser menor a lo ya pagado (${$c(x.g[k].pagado)}). Anulá el pago primero.`);
      row['gasto_' + k] = v;
    }
    row.gasto_otros_det = String(val('c2cp-otros-det') || '').trim() || null;   // v3.9.188
    {   // v3.9.251: gastos extra
      const ex = [];
      for (const el of document.querySelectorAll('#c2cp-extras [data-cpx]')) {
        const k = el.getAttribute('data-cpx'), n = String(val('c2cp-xn-' + k) || '').trim().replace(/\s+/g, ' '), t = String(val('c2cp-xm-' + k) || '').trim(), v = t ? numIn(t) : null, pag = x.g[k] ? x.g[k].pagado : 0;
        if (!n && !t && !pag) continue;
        if (!n) return mErr('Poné qué es el gasto extra (ej. 2do informe)');
        if (t && (v === null || v < 0)) return mErr('El monto de «' + n + '» no es válido');
        if ((v || 0) < pag - 0.5) return mErr(`«${n}» no puede ser menor a lo ya pagado (${$c(pag)}). Anulá el pago primero.`);
        ex.push({ k, n, m: v });
      }
      const quita = copExtras(x.l).filter(e => (x.g[e.k] || {}).pagado && !ex.some(z => z.k === e.k));
      if (quita.length) return mErr('No se puede quitar «' + quita[0].n + '»: ya tiene pagos');
      if (JSON.stringify(ex) !== JSON.stringify(copExtras(x.l).map(e => ({ k: e.k, n: e.n, m: e.m === undefined ? null : e.m })))) row.gastos_extra = ex.length ? ex : null;
    }
    if (!x.factura && document.getElementById('c2cp-cm-gestor')) {   // v3.9.190: Le cobramos (solo Informes)
      const o = {}, ant0 = (x.l.gastos_cobro && typeof x.l.gastos_cobro === 'object') ? x.l.gastos_cobro : {};
      for (const [k, n] of COP_GASTOS) { const t = String(val('c2cp-cm-' + k) || '').trim(); if (!t) continue; const v = numIn(t); if (v === null || v < 0) return mErr('Lo que le cobramos por ' + n.toLowerCase() + ' no es válido'); o[k] = v; }
      if (JSON.stringify(o) !== JSON.stringify(Object.fromEntries(Object.entries(ant0).filter(([, v]) => v !== null && v !== '').map(([k, v]) => [k, num(v)])))) { row.gastos_cobro = Object.keys(o).length ? o : null; cambiosCm = COP_GASTOS.map(([k, n]) => o[k] !== undefined ? n + ' ' + $c(o[k]) : null).filter(Boolean).join(', ') || 'como lo pagado'; }
    }
    if (!x.factura && document.getElementById('c2cp-cb-gestor')) {   // v3.9.185
      const o = {}; COP_GASTOS.forEach(([k]) => { o[k] = !!(document.getElementById('c2cp-cb-' + k) || {}).checked; });
      if (COP_GASTOS.some(([k]) => o[k] !== !!x.P.cobra[k])) row.gastos_cobra = o;
    }
    const ant = x.l, cambios = Object.keys(row).filter(k => !['actualizado_por', 'updated_at', 'copia_id', 'gastos_cobra', 'gastos_cobro', 'gastos_extra'].includes(k) && String(ant[k] ?? '') !== String(row[k] ?? '') && !(num(ant[k]) !== null && num(ant[k]) === num(row[k])))
      .map(k => ({ campo: 'contabilidad · ' + (k === 'gasto_otros_det' ? 'detalle de otros' : k.replace('gasto_', 'gasto ')), ant: ant[k] ?? null, nuevo: row[k] }));
    if (cambiosCm) cambios.push({ campo: 'contabilidad · le cobramos al banco', ant: null, nuevo: cambiosCm });   // v3.9.190
    if ('gastos_extra' in row) cambios.push({ campo: 'contabilidad · gastos extra', ant: copExtras(x.l).map(e => e.n + ' ' + (e.m || 0)).join(', ') || null, nuevo: (row.gastos_extra || []).map(e => e.n + ' ' + (e.m || 0)).join(', ') || 'ninguno' });
    if (row.gastos_cobra) cambios.push({ campo: 'contabilidad · se le cobra al banco', ant: COP_GASTOS.filter(([k]) => x.P.cobra[k]).map(([, n]) => n).join(', ') || null, nuevo: COP_GASTOS.filter(([k]) => row.gastos_cobra[k]).map(([, n]) => n).join(', ') || 'ninguno' });
    if (!cambios.length) { C2.cerrarModal(); return; }
    bloquear(true); mErr('');
    const res = await SB.from('c2_copias_liq').upsert(row, { onConflict: 'copia_id' });
    if (res.error) { bloquear(false); return mErr(/gastos_extra/.test(errTxt(res.error)) ? 'Falta correr sql/gastos_extra_banco.sql en Supabase' : 'Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('copas_registrales', c.id, cambios);
    C2.cerrarModal(); toast('Montos guardados ✓', 'ok');
    await cargarCopias(); C2.render();
  };

  // ── corregir el monto de UN gasto (✏️ de la fila) ──
  C2.copEditarGasto = function (id, k) {
    if (!C2.puedeEscribir()) return;
    const c = copDe(id); if (!c) return;
    const x = C2.copCalc(c), g = x.g[k];
    if (x.factura && C2.mesCerrado(x.factura.fecha)) { toast(msgCerrado(x.factura.fecha), 'warn'); return; }
    C2.modal('✏️ Gasto ' + copGN(x.l, k).toLowerCase() + ' · ' + esc(c.dominio || ''), `
      <label class="c2m-l">Monto del gasto ${copGN(x.l, k).toLowerCase()}<input type="text" inputmode="decimal" id="c2cg-m" value="${fmtIn(g.monto)}" placeholder="$ 0 (vacío = sin gasto)"></label>
      ${g.pagado ? `<div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Ya hay pagado <b>${$c(g.pagado)}</b> en Caja. El monto no puede ser menor a eso: si el pago estuvo mal, anulalo primero en Movimientos en Caja (abajo a la derecha).</div>` : ''}`,
      `<button class="c2-btn pri" onclick="C2.copGuardarGasto('${esc(c.id)}','${k}')">Guardar</button>`);
    setTimeout(() => { const i = document.getElementById('c2cg-m'); if (i) i.select(); }, 40);
  };
  C2.copGuardarGasto = async function (id, k) {
    if (!C2.puedeEscribir()) return;
    const c = copDe(id); if (!c) return;
    const g = C2.copCalc(c).g[k];
    const t = String(val('c2cg-m') || '').trim(), v = t ? numIn(t) : null;
    if (t && (v === null || v < 0)) return mErr('El monto no es válido');
    if ((v || 0) < g.pagado - 0.5) return mErr(`No puede ser menor a lo ya pagado (${$c(g.pagado)}). Anulá el pago primero.`);
    if ((g.monto || null) === (v || null)) { C2.cerrarModal(); return; }
    bloquear(true); mErr('');
    const lx = C2.copCalc(c).l, upd = COP_GNOM[k] ? { ['gasto_' + k]: v } : { gastos_extra: copExtras(lx).map(e => e.k === k ? Object.assign({}, e, { m: v }) : e) };
    const res = await SB.from('c2_copias_liq').upsert(Object.assign({ copia_id: String(c.id), actualizado_por: quien(), updated_at: new Date().toISOString() }, upd), { onConflict: 'copia_id' });
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('copas_registrales', c.id, [{ campo: 'contabilidad · gasto ' + copGN(C2.copCalc(c).l, k).toLowerCase(), ant: g.monto, nuevo: v }]);
    C2.cerrarModal(); toast('Gasto corregido ✓', 'ok');
    await cargarCopias(); C2.render();
  };

  // ── pagar un gasto (egreso en Caja) ──
  C2.copPagar = function (id, k) {
    if (!C2.puedeEscribir()) return;
    const c = copDe(id); if (!c) return;
    const x = C2.copCalc(c), g = x.g[k];
    C2.modal('Pagar ' + copGN(x.l, k).toLowerCase() + ' · ' + esc(c.dominio || ''), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">${esc(c.nombre || '')} · ${esc(copGN(x.l, k))}${k === 'gestor' && c.gestor_interviniente ? ' (' + esc(c.gestor_interviniente) + ')' : ''} · pendiente <b>${$c(g.pend)}</b></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Monto<input type="text" inputmode="decimal" id="c2cp-m" value="${fmtIn(g.pend)}"></label>
        <label class="c2m-l">Fecha<input type="date" id="c2cp-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Cuenta<select id="c2cp-c">${optCuentas('')}</select></label>
        <label class="c2m-l">Detalle<input type="text" id="c2cp-d" value="${esc(copGN(x.l, k) + ' · ' + (c.dominio || '') + (k === 'gestor' && c.gestor_interviniente ? ' · ' + c.gestor_interviniente : ''))}"></label>
      </div>`,
      `<button class="c2-btn pri" onclick="C2.copConfirmarPago('${esc(c.id)}','${k}')">Registrar pago</button>`);
  };
  C2.copConfirmarPago = async function (id, k) {
    if (!C2.puedeEscribir()) return;
    const c = copDe(id); if (!c) return;
    const g = C2.copCalc(c).g[k];
    const monto = numIn(val('c2cp-m')), fecha = val('c2cp-f'), cta = val('c2cp-c');
    if (!monto || monto <= 0) return mErr('El monto tiene que ser mayor a cero');
    if (monto > g.pend + 0.5) return mErr('El monto supera lo pendiente (' + $c(g.pend) + '). Si el gasto fue mayor, corregilo con ✏️ Cargar montos.');
    const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    bloquear(true); mErr('');
    const res = await SB.from('c2_movimientos').insert({ fecha, tipo: 'egreso', cuenta_id: Number(cta), monto, detalle: String(val('c2cp-d') || '').trim() || null, creado_por: quien(), copia_id: String(c.id), copia_gasto: k });
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('copas_registrales', c.id, [{ campo: 'contabilidad · pago ' + copGN(C2.copCalc(c).l, k).toLowerCase(), ant: null, nuevo: monto + ' · ' + ((cuenta(cta) || {}).nombre || '') }]);
    C2.cerrarModal(); toast('Pago registrado en Caja ✓', 'ok');
    await cargarCaja(); C2.render();
  };

  // ── facturar varias copias juntas ──
  C2.copFacturar = function () {
    if (!C2.puedeEscribir()) return;
    const xs = Object.keys(C2.copSel).filter(id => C2.copSel[id]).map(copDe).filter(c => c && c.fecha_entregada && copTipo(c) === C2.copModo).map(C2.copCalc).filter(x => x.estado === 'sin');
    if (!xs.length) { toast('Tildá las copias que van en la factura', 'warn'); return; }
    const sinP = [...new Set(xs.flatMap(x => x.P.sinPrecioForm))];   // v3.9.181/185
    if (sinP.length) { toast('Falta el precio de ' + sinP.join(', ') + ' para ' + COP_NOM[C2.copModo] + ' en Contabilidad → Formularios', 'warn'); return; }
    const tot = xs.reduce((a, x) => a + x.cobro, 0), sumP = k => xs.reduce((a, x) => a + x.P[k], 0);
    const sinCobro = xs.filter(x => !x.P.honorario).length;
    C2.modal('🧾 Facturar al banco', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">N° de factura<input type="text" id="c2cf-n" placeholder="Ej.: 0001-00001234"></label>
        <label class="c2m-l">Fecha de la factura<input type="date" id="c2cf-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l" style="grid-column:1/-1">Observaciones<input type="text" id="c2cf-o"></label>
      </div>
      <div style="overflow-x:auto"><table class="c2-t" style="margin-top:12px"><thead><tr><th>Dominio</th><th>Nombre</th><th class="n">Honorario</th><th class="n">IVA</th><th class="n">Envío</th><th class="n">Formularios</th><th class="n">Legalización</th><th class="n">Gastos</th><th class="n">Total</th></tr></thead><tbody>${xs.map(x => `<tr><td style="font-weight:800">${esc(x.c.dominio || '—')}</td><td>${esc(x.c.nombre || '')}</td><td class="n">${$c(x.P.honorario)}</td><td class="n">${$c(x.P.iva)}</td><td class="n">${$c(x.P.envio)}</td><td class="n">${$c(x.P.form)}${x.P.hayForm ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(x.P.formTxt)}</div>` : ''}</td><td class="n">${$c(x.P.legal)}</td><td class="n">${x.P.reint ? $c(x.P.reint) + `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${COP_GASTOS.filter(([k]) => x.g[k].cobra && x.g[k].cobroM).map(([k, n]) => gNomL(x.l, k, n)).join(', ')}</div>` : ''}</td><td class="n" style="font-weight:700">${$c(x.cobro)}</td></tr>`).join('')}
        <tr class="tot"><td colspan="2">Total (${xs.length} copia${xs.length !== 1 ? 's' : ''})</td><td class="n">${$c(sumP('honorario'))}</td><td class="n">${$c(sumP('iva'))}</td><td class="n">${$c(sumP('envio'))}</td><td class="n">${$c(sumP('form'))}</td><td class="n">${$c(sumP('legal'))}</td><td class="n">${sumP('reint') ? $c(sumP('reint')) : ''}</td><td class="n">${$c(tot)}</td></tr></tbody></table></div>
      ${sinCobro ? `<div class="c2-note" style="margin-top:10px;background:var(--c2-pend-bg)">${sinCobro} copia${sinCobro !== 1 ? 's tienen' : ' tiene'} honorario $0: revisá las Tarifas antes de facturar.</div>` : ''}
      ${(() => { const sg0 = xs.filter(x => !copGL(x.l).some(([k]) => x.g[k].monto)); return sg0.length ? `<div class="c2-note" style="margin-top:10px;background:var(--c2-pend-bg)">⚠️ ${sg0.length === 1 ? 'Esta operación no tiene' : sg0.length + ' operaciones no tienen'} ningún gasto cargado: <b>${sg0.map(x => esc(x.c.dominio || x.c.nombre || '—')).join(', ')}</b>. Si hay gastos que se le cobran al banco, cargalos antes con ✏️ Cargar montos: al facturar quedan fijos.</div>` : ''; })()}
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Al facturar quedan fijos honorario, IVA, envío, formularios, legalización y gastos que se le cobran de cada una. La ganancia cuenta en el mes en que el banco paga la factura.</div>`,
      `<button class="c2-btn pri" onclick="C2.copConfirmarFactura()">Facturar</button>`);
  };
  C2.copConfirmarFactura = async function () {
    if (!C2.puedeEscribir()) return;
    const numero = String(val('c2cf-n') || '').trim(), fecha = val('c2cf-f'), obs = String(val('c2cf-o') || '').trim() || null;
    if (!numero) return mErr('Poné el número de factura');
    if (!fecha) return mErr('Poné la fecha');
    if (fecha > hoy()) return mErr('La fecha no puede ser futura');
    if (C2.mesCerrado(fecha)) return mErr(msgCerrado(fecha));
    if (facsM().some(f => !f.anulada && String(f.numero).trim().toLowerCase() === numero.toLowerCase())) return mErr('Ya existe una factura con ese número');
    const xs = Object.keys(C2.copSel).filter(id => C2.copSel[id]).map(copDe).filter(c => c && c.fecha_entregada && copTipo(c) === C2.copModo).map(C2.copCalc).filter(x => x.estado === 'sin');
    if (!xs.length) return mErr('No hay copias sin facturar tildadas');
    bloquear(true); mErr('');
    const rf = await SB.from('c2_copias_facturas').insert(Object.assign({ numero, fecha, obs, creado_por: quien() }, C2.copModo !== 'copia' ? { tipo: C2.copModo } : {})).select().single();
    if (rf.error) { bloquear(false); return mErr('Error: ' + errTxt(rf.error)); }
    const ahora = new Date().toISOString();
    const rows = xs.map(x => ({ copia_id: String(x.c.id), factura_id: rf.data.id, cobro: x.P.honorario, iva: x.P.iva, envio_cobro: x.P.envio, form_cobro: x.P.form, legal_cobro: x.P.legal, reint_cobro: x.P.reint || null, actualizado_por: quien(), updated_at: ahora }));
    const rl = await SB.from('c2_copias_liq').upsert(rows, { onConflict: 'copia_id' });
    if (rl.error) { bloquear(false); await cargarCopias(); return mErr('La factura se creó pero no se pudieron asignar las copias: ' + rl.error.message); }
    if (typeof registrarHistorial === 'function') xs.forEach(x => registrarHistorial('copas_registrales', x.c.id, [{ campo: 'contabilidad · factura', ant: null, nuevo: numero + ' · ' + x.cobro }]));
    C2.cerrarModal(); C2.copSel = {}; toast('Factura ' + numero + ' cargada ✓', 'ok');
    await cargarCopias(); C2.copTab = 'facturas'; C2.copFacId = rf.data.id; C2.render();
  };

  // ── facturas ──
  function vistaCopFacturas(w) {
    const fs = facsM().filter(f => C2.copVerAnul || !f.anulada).map(copFacCalc).filter(x => !x.cobrada);   // v3.9.204: las cobradas van a ✅ Abonadas
    const act = fs.filter(x => !x.f.anulada);
    const mes = hoy().slice(0, 7);
    const delMes = act.filter(x => String(x.f.fecha).slice(0, 7) === mes);
    const nAnul = facsM().filter(f => f.anulada).length;
    const filas = fs.map(x => {
      const ab = String(C2.copFacId) === String(x.f.id);
      const st = x.f.anulada ? ' style="opacity:.5;text-decoration:line-through"' : '';
      const est = x.f.anulada ? '<span class="c2-b re" style="text-decoration:none">Anulada</span>' : x.cobrada ? '<span class="c2-b gr">Cobrada</span>' : x.cobrado ? '<span class="c2-b am">Cobro parcial</span>' : '<span class="c2-b am">Sin cobrar</span>';
      const det = !ab ? '' : `<tr><td colspan="12" style="background:#fafaf9">
        ${x.f.anulada ? `<div class="c2-sub">Anulada por ${esc(x.f.anulada_por || '—')}: ${esc(x.f.motivo_anulacion || '')}</div>` : ''}
        ${x.f.obs ? `<div class="c2-sub">${esc(x.f.obs)}</div>` : ''}
        <div style="overflow-x:auto"><table class="c2-t" style="min-width:720px"><thead><tr><th>Dominio</th><th>Nombre</th><th class="n">Honorario</th><th class="n">IVA</th><th class="n">Envío</th><th class="n">Formularios</th><th class="n">Legalización</th><th class="n">Total</th></tr></thead><tbody>${x.copias.map(c => { const p = copPartes(c); return `<tr class="click" onclick="C2.copAbrir('${esc(c.id)}')"><td style="font-weight:800">${esc(c.dominio || '—')}</td><td>${esc(c.nombre || '')}</td><td class="n">${$c(p.honorario)}</td><td class="n">${$c(p.iva)}</td><td class="n">${$c(p.envio)}</td><td class="n">${$c(p.form)}</td><td class="n">${$c(p.legal)}</td><td class="n" style="font-weight:700">${$c(p.total)}</td></tr>`; }).join('') || '<tr><td colspan="8" class="c2-f">Sin copias</td></tr>'}
          ${x.copias.length ? `<tr class="tot"><td colspan="2">Total factura (${x.copias.length} copia${x.copias.length !== 1 ? 's' : ''})</td><td class="n">${$c(x.P.honorario)}</td><td class="n">${$c(x.P.iva)}</td><td class="n">${$c(x.P.envio)}</td><td class="n">${$c(x.P.form)}</td><td class="n">${$c(x.P.legal)}</td><td class="n">${$c(x.total)}</td></tr>` : ''}</tbody></table></div>
        ${x.movs.length ? `<div class="c2-sub" style="margin-top:8px">Cobros: ${x.movs.map(m => `${fD(m.fecha)} ${$c(num(m.monto))} (${esc(m.ret ? 'retención ' + RET_N[m.ret] : (cuenta(m.cuenta_id) || {}).nombre || '—')})${w ? ` <a href="#" onclick="C2.abrirAnular('${m.id}');return false">anular</a>` : ''}`).join(' · ')}</div>` : ''}
        ${w && !x.f.anulada ? `<div style="display:flex;gap:8px;margin-top:10px">${x.saldo >= 0.5 && C2.caja.ok ? `<button class="c2-btn pri" onclick="C2.copCobrar(${x.f.id})">💰 Registrar cobro</button>` : ''}${!x.movs.length ? `<button class="c2-btn" style="color:var(--c2-neg);border-color:var(--c2-neg-line)" onclick="C2.copAnularFac(${x.f.id})">Anular factura</button>` : ''}</div>` : ''}
      </td></tr>`;
      return `<tr class="click" onclick="C2.copFacId=${ab ? 'null' : x.f.id};C2.render()">
        <td${st}>${fD(x.f.fecha)}</td><td style="font-weight:700"${st}>${esc(x.f.numero)}</td><td${st}>${x.copias.length}</td>
        <td class="n dz"${st}>${$c(x.P.honorario)}</td><td class="n dz"${st}>${$c(x.P.iva)}</td><td class="n dz"${st}>${$c(x.P.envio)}</td><td class="n dz"${st}>${$c(x.P.form)}</td><td class="n dz"${st}>${$c(x.P.legal)}</td>
        <td class="n" style="font-weight:700"${st}>${$c(x.total)}</td><td class="n pos"${st}>${x.cobrado ? $c(x.cobrado) : ''}</td><td class="n"${st}>${!x.f.anulada && x.saldo >= 0.5 ? $c(x.saldo) : ''}</td><td>${est} ${ab ? '▴' : '▾'}</td></tr>${det}`;
    }).join('');
    return `
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        <div class="c2-kpi"><div class="l">Facturado este mes</div><div class="v">${$c(delMes.reduce((a, x) => a + x.total, 0))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${delMes.length} factura${delMes.length !== 1 ? 's' : ''}</div></div>
        <div class="c2-kpi"><div class="l">Por cobrar al banco</div><div class="v">${$c(act.reduce((a, x) => a + Math.max(x.saldo, 0), 0))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${act.filter(x => !x.cobrada).length} sin cobrar del todo</div></div>
      </div>
      <div class="c2-card">
        <div class="c2-sub" style="margin-bottom:8px">Tocá una factura para ver sus copias y registrar el cobro. Las facturas se arman desde la pestaña Copias.${fs.length ? ' · ' + botonDesg() : ''}${nAnul ? ` <label style="margin-left:10px;cursor:pointer"><input type="checkbox"${C2.copVerAnul ? ' checked' : ''} onchange="C2.copVerAnul=this.checked;C2.render()"> ver anuladas (${nAnul})</label>` : ''}</div>
        <div style="overflow-x:auto">
        ${fs.length ? `<table class="c2-t${C2.copDesg ? '' : ' sin-desg'}" style="min-width:${C2.copDesg ? 1080 : 720}px"><thead><tr><th>Fecha</th><th>N° factura</th><th>Copias</th><th class="n dz">Honorario</th><th class="n dz">IVA</th><th class="n dz">Envío</th><th class="n dz">Formularios</th><th class="n dz">Legalización</th><th class="n">Total</th><th class="n">Cobrado</th><th class="n">Saldo</th><th>Estado</th></tr></thead><tbody>${filas}</tbody></table>`
        : '<div class="c2-empty">Todavía no hay facturas.<br><small>Se arman en la pestaña Copias: tildá las copias y tocá 🧾 Facturar al banco.</small></div>'}
        </div>
      </div>`;
  }
  C2.copCobrar = function (facId) {
    if (!C2.puedeEscribir()) return;
    const f = copFac(facId); if (!f) return;
    const x = copFacCalc(f);
    C2.modal('💰 Cobro factura ' + esc(f.numero), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">${x.copias.length} copia${x.copias.length !== 1 ? 's' : ''} · total ${$c(x.total)} · saldo <b>${$c(x.saldo)}</b></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Monto cobrado<input type="text" inputmode="decimal" id="c2cc-m" value="${fmtIn(x.saldo)}"></label>
        <label class="c2m-l">Fecha<input type="date" id="c2cc-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Cuenta<select id="c2cc-c">${optCuentas('')}</select></label>
        <label class="c2m-l">Detalle<input type="text" id="c2cc-d" value="${esc('Cobro factura ' + f.numero + ' · copias registrales')}"></label>
      </div>${retBloque('c2cc', x.saldo, 'c2cc-m')}`,
      `<button class="c2-btn pri" onclick="C2.copConfirmarCobro(${f.id})">Registrar cobro</button>`);
  };
  C2.copConfirmarCobro = async function (facId) {
    if (!C2.puedeEscribir()) return;
    const f = copFac(facId); if (!f) return;
    const x = copFacCalc(f);
    const monto = numIn(val('c2cc-m')) || 0, fecha = val('c2cc-f'), cta = val('c2cc-c');
    const R = retLeer('c2cc'), ce = retChequeo(R); if (ce) return mErr(ce);   // v3.9.204: retenciones
    if (monto < 0 || (!(monto > 0) && !R.tot)) return mErr('El monto tiene que ser mayor a cero');
    if (monto + R.tot > x.saldo + 0.5) return mErr('Lo cobrado más las retenciones supera el saldo de la factura (' + $c(x.saldo) + ')');
    const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    bloquear(true); mErr('');
    const er = await retGuardar(R.rows, fecha, { copia_factura_id: f.id }, 'Retención · factura ' + f.numero + ' · Banco');
    if (er) { bloquear(false); return mErr('Error: ' + errTxt(er)); }
    if (monto > 0) { const res = await SB.from('c2_movimientos').insert({ fecha, tipo: 'ingreso', cuenta_id: Number(cta), monto, detalle: String(val('c2cc-d') || '').trim() || null, creado_por: quien(), copia_factura_id: f.id });
      if (res.error) { bloquear(false); await cargarRet(); return mErr('Error: ' + errTxt(res.error)); } }
    C2.cerrarModal(); toast(monto > 0 ? 'Cobro registrado en Caja ✓' : 'Retenciones guardadas ✓', 'ok');
    await cargarCaja(); C2.render();
  };
  C2.copAnularFac = function (facId) {
    if (!C2.puedeEscribir()) return;
    const f = copFac(facId); if (!f) return;
    if (C2.mesCerrado(f.fecha)) { toast(msgCerrado(f.fecha), 'warn'); return; }
    if (facMovs(f.id).length) { toast('La factura tiene cobros: anulalos primero', 'warn'); return; }
    C2.modal('Anular factura ' + esc(f.numero), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">Las copias de esta factura vuelven a quedar <b>sin facturar</b>. La factura no se borra: queda anulada.</div>
      <label class="c2m-l">Motivo (obligatorio)<input type="text" id="c2ca-mot" placeholder="Ej.: número mal cargado"></label>`,
      `<button class="c2-btn" style="background:var(--c2-neg);border-color:var(--c2-neg);color:#fff" onclick="C2.copConfirmarAnularFac(${f.id})">Anular</button>`);
  };
  C2.copConfirmarAnularFac = async function (facId) {
    if (!C2.puedeEscribir()) return;
    const mot = String(val('c2ca-mot') || '').trim();
    if (mot.length < 3) return mErr('Escribí el motivo');
    bloquear(true); mErr('');
    const r1 = await SB.from('c2_copias_facturas').update({ anulada: true, anulada_por: quien(), anulada_at: new Date().toISOString(), motivo_anulacion: mot }).eq('id', facId).eq('anulada', false);
    if (r1.error) { bloquear(false); return mErr('Error: ' + errTxt(r1.error)); }
    const r2 = await SB.from('c2_copias_liq').update({ factura_id: null, actualizado_por: quien(), updated_at: new Date().toISOString() }).eq('factura_id', facId);
    if (r2.error) toast('La factura quedó anulada pero no se liberaron las copias: ' + r2.error.message, 'warn');
    C2.cerrarModal(); toast('Factura anulada', 'ok');
    await cargarCopias(); C2.render();
  };

  // ── tarifas ──
  const COP_COSTO = ['envio', 'formulario', 'legalizacion', 'informe'];   // v3.9.191: en Tarifas, lo que nos sale cada uno
  const copTarList = () => C2.copModo === 'informe' ? COP_TAR.concat([['informe', 'Precio del informe (se le cobra al banco por el gasto Registro)', '$']]) : COP_TAR;   // v3.9.190
  function vistaCopTarifas(w) {
    const T = C2.cop.tar, ej = z => { const h = T[z] || 0, iva = Math.round(h * (T.iva || 0)) / 100; return h + iva + (T.envio || 0) + COP_N_FORM * (T.formulario || 0) + (T.legalizacion || 0); };
    return `<div class="c2-card" style="max-width:680px">
      <h3>Lo que paga el banco por cada copia</h3>
      <div class="c2-sub">Cobro de una copia = honorario de su zona + IVA (sobre el honorario) + envío + ${COP_N_FORM} formularios + legalización.<br>Sur = Neuquén, Río Negro, Chubut, Santa Cruz y Tierra del Fuego. La zona sale del registro o de la provincia del gestor (se puede cambiar a mano en la copia).<br>Los cambios afectan solo a las copias que todavía no se facturaron.</div>
      <table class="c2-t" style="margin-top:10px"><tbody>
        <tr><th></th><th class="n">Le cobramos al banco</th><th class="n">Nos sale</th><th class="n">Ganancia</th></tr>
        ${copTarList().map(([z, n, u]) => { const inS = 'max-width:140px;text-align:right;border:1.5px solid var(--line);border-radius:8px;padding:6px 9px', co = COP_COSTO.includes(z), cz = 'costo_' + z, gan = Math.round(((T[z] || 0) - (T[cz] || 0)) * 100) / 100;
          return `<tr><td style="font-weight:700">${n}</td><td class="n">${w ? `<input type="text" inputmode="decimal" id="c2ct-${z}" value="${u === '%' ? String(T[z] ?? '').replace('.', ',') : fmtIn(T[z])}" placeholder="${u === '%' ? '21' : '$ 0'}" style="${inS}">${u === '%' ? ' %' : ''}` : (u === '%' ? String(T[z]).replace('.', ',') + ' %' : $c(T[z]))}</td>
          <td class="n">${!co ? '' : w ? `<input type="text" inputmode="decimal" id="c2ct-${cz}" value="${fmtIn(T[cz])}" placeholder="$ 0" style="${inS}">` : $c(T[cz] || 0)}</td>
          <td class="n">${co && (T[z] || T[cz]) ? `<b class="${gan < 0 ? 'neg' : 'pos'}">${$c(gan)}</b>` : ''}</td></tr>`; }).join('')}
      </tbody></table>
      <div class="c2-sub" style="margin-top:8px">«Nos sale» se usa de entrada en ✏️ Cargar montos: el gasto de envío y de legalización${C2.copModo === 'informe' ? ' y el Registro (informe)' : ''} vienen cargados con ese monto (se puede cambiar). El formulario es de referencia: el costo real sale del stock usado.</div>
      <div class="c2-note" style="margin-top:12px">Hoy una copia cobra: <b>${$c(ej('resto'))}</b> en Resto del país · <b>${$c(ej('sur'))}</b> en Sur (más los gastos que se le cobran)</div>
      <h3 style="margin-top:18px">Gastos que se le cobran al banco</h3>
      <div class="c2-sub">Los tildados vienen marcados de entrada en cada operación (en cada una se pueden cambiar). Se suman a la factura sin IVA${C2.copModo === 'informe' ? ' (por lo que cargues en «Le cobramos»; si no, por lo pagado y el Registro por el precio del informe)' : ' (por lo que cargues en «Le cobramos»; si no, por lo pagado)'}; los demás quedan solo como gasto nuestro.</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:10px">${COP_GASTOS.map(([k, n]) => `<label style="display:flex;align-items:center;gap:6px;font-weight:700;cursor:pointer"><input type="checkbox" id="c2ct-cb-${k}"${copCobraDef(C2.copModo)[k] ? ' checked' : ''}${w ? '' : ' disabled'}> ${n}</label>`).join('')}</div>
      ${w ? '<div style="margin-top:12px"><button class="c2-btn pri" onclick="C2.copGuardarTarifas()">Guardar</button></div>' : ''}
    </div>`;
  }
  C2.copGuardarTarifas = async function () {
    if (!C2.puedeEscribir()) return;
    const rows = [];
    for (const [z, n, u] of copTarList()) {
      const t = String(val('c2ct-' + z) || '').trim(), v = t ? numIn(t) : 0;
      if (v === null || v < 0 || (u === '%' && v > 100)) { toast(n + ': el valor no es válido', 'warn'); return; }
      rows.push({ zona: TAR_PRE(C2.copModo) + z, monto: v, actualizado_por: quien(), updated_at: new Date().toISOString() });
      if (COP_COSTO.includes(z) && document.getElementById('c2ct-costo_' + z)) {   // v3.9.191: lo que nos sale
        const tc = String(val('c2ct-costo_' + z) || '').trim(), vc = tc ? numIn(tc) : 0;
        if (vc === null || vc < 0) { toast(n + ' (nos sale): el valor no es válido', 'warn'); return; }
        rows.push({ zona: TAR_PRE(C2.copModo) + 'costo_' + z, monto: vc, actualizado_por: quien(), updated_at: new Date().toISOString(), _n: n + ' · nos sale' });
      }
    }
    const kz = r => r.zona.replace(/^(eb|ib|cp|rp)_/, '');
    const cambios = rows.filter(r => Math.abs((C2.cop.tar[kz(r)] || 0) - r.monto) > 0.004);
    if (document.getElementById('c2ct-cb-gestor')) {   // v3.9.185: gastos que se le cobran (de entrada)
      const def = copCobraDef(C2.copModo);
      COP_GASTOS.forEach(([k, n]) => { const v = document.getElementById('c2ct-cb-' + k).checked; if (v !== def[k] || C2.cop.tar['cobra_' + k] === undefined) { const r = { zona: TAR_PRE(C2.copModo) + 'cobra_' + k, monto: v ? 1 : 0, actualizado_por: quien(), updated_at: new Date().toISOString() }; rows.push(r); if (v !== def[k]) cambios.push(Object.assign({}, r, { _cb: n })); } });
    }
    if (!cambios.length) { toast('No hay cambios', 'ok'); return; }
    const res = await SB.from('c2_copias_tarifas').upsert(rows.map(r => { const o = Object.assign({}, r); delete o._n; return o; }), { onConflict: 'zona' });
    if (res.error) { toast('Error: ' + errTxt(res.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_copias_tarifas', 'tarifas', cambios.map(r => ({ campo: (C2.copModo !== 'copia' ? COP_NOM[C2.copModo] + ' · ' : '') + (r._cb ? 'Se le cobra al banco · ' + r._cb : (r._n || (copTarList().find(x => x[0] === kz(r)) || [, r.zona])[1])), ant: r._cb ? !r.monto : C2.cop.tar[kz(r)] || 0, nuevo: r._cb ? !!r.monto : r.monto })));
    toast('Tarifas guardadas ✓', 'ok');
    await cargarCopias(); C2.render();
  };

  // ── para el Resumen del mes: copias facturadas en el mes ──
  function copiasMes(ym, tipo) {   // v3.9.123: tipo 'copia' (por defecto) o 'empleado'
    const CP = { n: 0, cobro: 0, iva: 0, gastos: 0, resultado: 0 };
    if (!C2.cop.ok) return CP;
    C2.cop.copias.filter(c => copTipo(c) === (tipo || 'copia')).map(C2.copCalc).filter(x => String(copFechaCobro(x) || '').slice(0, 7) === ym).forEach(x => { CP.n++; CP.cobro += x.cobro; CP.iva += x.P.iva; CP.gastos += x.gastos; });   // v3.9.191: cuenta cuando el banco paga
    CP.resultado = CP.cobro - CP.iva - CP.gastos;   // v3.9.184: el IVA no es ganancia
    return CP;
  }

  // ══════════════════════════════════════════════════════════════
  // v3.9.120 — SOCIEDADES (SQL c2_sociedades.sql)
  // Cada operación de Sociedades se le factura al CLIENTE (no al banco): UNA factura por operación.
  // Cobro = HONORARIO (se carga a mano en cada operación) + IVA (% de Configuración, 21 % por defecto).
  // Al facturar quedan fijos honorario e IVA. Por ahora el IVA suma a la ganancia (más adelante: sistema de IVA).
  // Entran a Contabilidad DESDE QUE SE CARGAN (fecha de la operación >= "desde" de Configuración: se empieza por las nuevas).
  // Gastos (gestor, registro, escribanía, envío, legalización): a mano y se pagan uno por uno en Caja
  // (c2_movimientos.soc_id + soc_gasto). El cobro de la factura entra a Caja con soc_id sin soc_gasto.
  // Cuenta para el Resultado del mes desde la FECHA DE LA FACTURA (cobro − gastos).
  // Ven y cargan: admin, malvarez, tolcese y rol Administración (permLegacy 'contab.sociedades'; o Usuarios → 🔐 Permisos).
  // ══════════════════════════════════════════════════════════════
  const SOC_GASTOS = [['gestor', 'Gestor'], ['registro', 'Registro'], ['escribania', 'Escribanía'], ['envio', 'Envío'], ['legalizacion', 'Legalización'], ['otros', 'Otros']];   // v3.9.188: + Otros
  const SOC_GNOM = Object.fromEntries(SOC_GASTOS);
  C2.soc = { ok: false, err: null, socs: [], liq: {}, cfg: { iva: 21, desde: '', jd_desde: '' } };
  C2.socModo = 'sociedad';   // v3.9.138: 'sociedad' | 'johndeere'
  const socTipo = s => s && s.tipo === 'johndeere' ? 'johndeere' : 'sociedad';
  const socDesdeDe = t => (t === 'johndeere' ? C2.soc.cfg.jd_desde : C2.soc.cfg.desde) || '';
  const socDesdeM = () => socDesdeDe(C2.socModo);
  C2.socTab = 'operaciones'; C2.socId = null;
  C2.socF = { q: '', estado: '' };

  async function cargarSociedades() {
    const k = C2.soc;
    try {
      const [s, l, c] = await Promise.all([
        _sbAll(() => SB.from('sociedades').select('*').order('id')),
        _sbAll(() => SB.from('c2_soc_liq').select('*').order('sociedad_id')),
        SB.from('c2_soc_config').select('*')
      ]);
      const e = s.error || l.error || c.error; if (e) throw e;
      if (C2.caja.movs.length && !('soc_id' in C2.caja.movs[0])) throw new Error('Could not find soc_id');
      k.socs = s.data || [];
      k.liq = {}; (l.data || []).forEach(x => { k.liq[String(x.sociedad_id)] = x; });
      k.cfg = { iva: 21, desde: '', jd_desde: '' };
      (c.data || []).forEach(x => { if (x.clave === 'iva') { const v = num(x.valor); k.cfg.iva = v === null ? 21 : v; } else k.cfg[x.clave] = x.valor || ''; });
      k.ok = true; k.err = null;
    } catch (e) {
      const m = String(e.message || e);
      k.ok = false; k.err = /does not exist|relation|schema cache|Could not find|soc_id/i.test(m) ? 'faltaSQL' : m;
      console.warn('C2 sociedades:', m);
    }
  }
  C2.cargarSociedades = cargarSociedades;

  const socDe = id => C2.soc.socs.find(s => String(s.id) === String(id));
  const socMovs = id => C2.caja.movs.filter(m => !m.anulado && m.soc_id && String(m.soc_id) === String(id)).concat(retPs('soc_id', id));   // v3.9.204: + retenciones
  // en Contabilidad: cargadas desde la fecha de arranque (o que ya tienen plata cargada)
  // v3.9.136: una cancelada (no avanzó) solo queda si ya tiene factura o plata cargada
  const socEnContab = s => !!C2.soc.liq[String(s.id)] || socMovs(s.id).length > 0 || (!s.cancelado && socTipo(s) === 'johndeere') || (!s.cancelado && !!socDesdeDe(socTipo(s)) && String(s.fecha || '').slice(0, 10) >= socDesdeDe(socTipo(s)));   // v3.9.161: John Deere entra apenas se crea   // v3.9.138: desde propio de John Deere
  const socFin = s => !!(s.prenda_fecha_envio && s.prenda_fecha_entrega);
  const socEstOp = s => socFin(s) ? 'Finalizada' : s.cancelado ? 'Cancelada' : s.fecha && String(s.fecha).slice(0, 10) < hoy() ? 'En trámite' : 'Iniciada';
  const socOpBadge = s => { const e = socEstOp(s); return `<span class="c2-b ${e === 'Finalizada' ? 'gr' : e === 'Cancelada' ? 're' : e === 'En trámite' ? 'bl' : 'gy'}">${e === 'Cancelada' ? '🚫 Cancelada' : e}</span>`; };
  const r2 = v => Math.round(v * 100) / 100;

  // v3.9.163: JOHN DEERE — honorario según el tipo de trámite (tarifa en Configuración, c2_soc_config 'jd_hon_<tipo>')
  const JD_TR = (typeof window !== 'undefined' && window.JD_TRAMITES) || [['reinscripcion', 'Reinscripción de prenda'], ['leasing_caba', 'Leasing en CABA'], ['inscripcion_prenda', 'Inscripción de unidad c/ inscripción de prenda'], ['transferencia', 'Transferencia'], ['otros', 'Otros']];
  const jdTrNom = k => (JD_TR.find(t => t[0] === k) || [0, ''])[1];
  const jdTarifa = k => k ? num(C2.soc.cfg['jd_hon_' + k]) || 0 : 0;
  // v3.9.182: gastos que se le cobran a John Deere (reintegro, sin IVA). De entrada: los de Tarifas (jd_cobra); en cada operación se cambian.
  const jdCobraDef = () => { const d = String(C2.soc.cfg.jd_cobra || '').split(',').filter(Boolean), o = {}; SOC_GASTOS.forEach(([k]) => o[k] = d.includes(k)); return o; };
  const jdCobra = l => { const o = jdCobraDef(), g = l && l.gastos_cobra && typeof l.gastos_cobra === 'object' ? l.gastos_cobra : null; if (g) SOC_GASTOS.forEach(([k]) => { if (k in g) o[k] = !!g[k]; }); return o; };
  // modelo de una operación
  C2.socCalc = function (s) {
    const l = C2.soc.liq[String(s.id)] || {};
    const facturada = !!l.fac_numero;
    const honMan = num(l.honorario);
    const honTar = socTipo(s) === 'johndeere' ? jdTarifa(s.tipo_tramite) : 0;
    const honAuto = !facturada && !honMan && honTar > 0;   // sin honorario a mano: usa la tarifa del tipo de trámite
    const honorario = honMan || (honAuto ? honTar : 0);
    const ivaFijo = facturada && l.iva !== null && l.iva !== undefined;
    const iva = ivaFijo ? (num(l.iva) || 0) : Math.round(honorario * (C2.soc.cfg.iva || 0)) / 100;
    const FM = C2.feManual(l, socTipo(s), s.fecha);   // v3.9.179/181: formularios → se cobra cantidad × precio (factura) y se gasta cantidad × costo
    const esJd = socTipo(s) === 'johndeere';
    const FO = C2.feCostoOp(esJd ? ['johndeere', 'sociedad'] : 'sociedad', s.id);   // v3.9.170: formularios usados → gasto automático · v3.9.180: John Deere propio
    // v3.9.183: en John Deere los formularios del stock también se le cobran (precio de la columna John Deere)
    const foP = esJd ? (FO.items || []).map(it => { const p = C2.fe.ok ? fePrecioForm(it.prod, 'johndeere', s.fecha || hoy()) : null, u = p ? num(p.cobro) : null; return { prod: it.prod, cant: it.cant || 1, u }; }) : [];
    const foCobro = r2(foP.reduce((a, x) => a + (x.u || 0) * x.cant, 0)), foSinCobro = [...new Set(foP.filter(x => x.u === null).map(x => x.prod))];
    const formCalc = r2((FM.cobro || 0) + foCobro);
    const formCobro = facturada ? (num(l.form_cobro) || 0) : formCalc;
    let total = r2(honorario + iva + formCobro);
    const ms = socMovs(s.id);
    const cobros = ms.filter(m => !m.soc_gasto && m.tipo === 'ingreso').sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    const cobrado = cobros.reduce((a, m) => a + (num(m.monto) || 0), 0);
    let saldo = r2(total - cobrado);
    const g = {}; let gastos = 0, gPend = 0;
    const cobra = esJd ? jdCobra(l) : {};
    const gcM = l.gastos_cobro && typeof l.gastos_cobro === 'object' ? l.gastos_cobro : {};   // v3.9.223: lo que le cobramos a JD por cada gasto (vacío = lo que pagamos)
    SOC_GASTOS.forEach(([k]) => {
      const monto = num(l['gasto_' + k]);
      const pagos = ms.filter(m => m.soc_gasto === k && m.tipo === 'egreso').sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
      const pagado = pagos.reduce((a, m) => a + (num(m.monto) || 0), 0);
      const pend = monto ? Math.max(r2(monto - pagado), 0) : 0;
      const cmV = gcM[k] !== undefined && gcM[k] !== null && gcM[k] !== '' ? num(gcM[k]) : null;
      g[k] = { monto, pagos, pagado, pend, cobra: !!cobra[k], cobroM: cmV !== null ? cmV : monto || 0, cobroMan: cmV !== null };
      gastos += monto || 0; if (pend >= 0.5) gPend += pend;
    });
    const reintCalc = r2(SOC_GASTOS.reduce((a, [k]) => a + (g[k].cobra ? g[k].cobroM || 0 : 0), 0));
    const reint = !esJd ? 0 : facturada ? (num(l.reint_cobro) || 0) : reintCalc;   // v3.9.182: se suma a la factura de John Deere
    if (reint) { total = r2(total + reint); saldo = r2(total - cobrado); }
    if (FO.monto) gastos += FO.monto;
    if (FM.monto) gastos += FM.monto;
    const estado = !facturada ? 'sin' : cobros.length && saldo < 0.5 ? 'cobrada' : 'facturada';
    // v3.9.183: John Deere · ganancia sin IVA (el IVA no es nuestro) y aviso si la factura se hizo sin formularios ni gastos
    const ganancia = r2(total - iva - gastos);   // v3.9.184: sin IVA en todas
    const faltaFac = esJd && facturada && !cobros.length && (l.form_cobro === null || l.form_cobro === undefined) && (l.reint_cobro === null || l.reint_cobro === undefined) ? r2(formCalc + reintCalc) : 0;
    const formTxt = [FM.cant ? FM.cant + ' × ' + FM.prod : ''].concat(Object.entries(foP.reduce((a, x) => (a[x.prod] = (a[x.prod] || 0) + x.cant, a), {})).map(([p, n]) => n + ' × ' + p)).filter(Boolean).join(' + ');
    return { form: FO, fm: FM, formCobro, formCalc, foCobro, foSinCobro, formTxt, reint, reintCalc, faltaFac, cobra, s, l, honorario, honAuto, honTar, iva, ivaFijo, total, facturada, fac: facturada ? { numero: l.fac_numero, fecha: l.fac_fecha } : null, cobros, cobrado, saldo,
      g, gastos, gPend, ganancia, estado, fin: socFin(s), movs: ms };
  };
  const socBadge = x => x.estado === 'cobrada' ? '<span class="c2-b gr">Cobrada</span>' : x.estado === 'facturada' ? (x.cobrado ? `<span class="c2-b am">Cobro parcial · ${esc(x.fac.numero)}</span>` : `<span class="c2-b bl">Factura ${esc(x.fac.numero)}</span>`) : '<span class="c2-b am">Sin facturar</span>';
  C2.socFiltrar = function (k, v) { C2.socF[k] = v; C2.render(); };
  C2.socAbrir = function (id) { C2.socId = id; C2.render(); try { document.getElementById('v-contabilidad2').scrollIntoView({ block: 'start' }); } catch (e) {} };
  C2.verSocContab = function (id) { C2.ir(socTipo(socDe(id)) === 'johndeere' ? 'johndeere' : 'sociedades', id); };

  function vistaSociedades() {
    const k = C2.soc, w = C2.puedeEscribir();
    const head = `${kicker()}<div class="c2-h1">Sociedades</div>
      <div class="c2-sub">Cada operación se le factura al cliente: honorario + IVA. Entran acá desde que se cargan en Sociedades${socDesdeM() ? ' (desde el ' + fD(socDesdeM()) + ')' : ''}; cuentan para el Resultado del mes desde la fecha de la factura.${w ? '' : SOLO_LECT}</div>`;
    if (k.err === 'faltaSQL') return head + avisoSQL('Sociedades en Contabilidad', 'c2_sociedades.sql');
    if (k.err) return head + avisoCarga('Sociedades', k.err);
    if (!k.ok) return head + '<div class="c2-card c2-empty" style="margin-top:16px">⏳ Cargando sociedades…</div>';
    if (C2.socId) return vistaSoc(C2.socId);
    if (C2.socModo === 'johndeere') {   // v3.9.172: John Deere se ve y funciona como Empleado de Banco
      const tj = `<div class="c2-tabs">${[['operaciones', 'Operaciones'], ['facturas', 'Facturas a John Deere'], ['abonadas', '✅ Abonadas'], ['config', 'Tarifas']].map(([t, n]) => `<button class="${C2.socTab === t ? 'on' : ''}" onclick="C2.socTab='${t}';C2.render()">${n}</button>`).join('')}</div>`;
      return head + tj + (C2.socTab === 'config' ? vistaSocConfig(w) : C2.socTab === 'facturas' ? vistaJdFacturas(w) : C2.socTab === 'abonadas' ? vistaSocAbonadas(w) : vistaJdLista(w));
    }
    const tabs = `<div class="c2-tabs">${[['operaciones', 'Operaciones'], ['abonadas', '✅ Abonadas'], ['config', 'Configuración']].map(([t, n]) => `<button class="${C2.socTab === t ? 'on' : ''}" onclick="C2.socTab='${t}';C2.render()">${n}</button>`).join('')}</div>`;
    return head + tabs + (C2.socTab === 'config' ? vistaSocConfig(w) : C2.socTab === 'abonadas' ? vistaSocAbonadas(w) : vistaSocLista(w));
  }

  function vistaSocLista(w) {
    const f = C2.socF, xs = C2.soc.socs.filter(s => socTipo(s) === C2.socModo).filter(socEnContab).map(C2.socCalc);
    const sinFac = xs.filter(x => x.estado === 'sin' && x.fin);
    const porCobrar = xs.filter(x => x.facturada).reduce((a, x) => a + Math.max(x.saldo, 0), 0);
    const gPend = xs.reduce((a, x) => a + x.gPend, 0);
    const mes = hoy().slice(0, 7);
    const delMes = xs.filter(x => String(socFechaCobro(x) || '').slice(0, 7) === mes);   // v3.9.197: cobradas este mes
    const sinHon = xs.filter(x => !x.honorario).length;
    const lista = xs.filter(x => {
      if (x.estado === 'cobrada' && f.estado !== 'gpend') return false;   // v3.9.204: las cobradas van a ✅ Abonadas
      if (f.estado === 'gpend' ? !(x.gPend >= 0.5) : f.estado === 'sinhon' ? !!x.honorario : f.estado === 'fin' ? !(x.estado === 'sin' && x.fin) : (f.estado && x.estado !== f.estado)) return false;
      if (f.q && ![x.s.nro_tramite, x.s.nombre_sociedad, x.s.cuit, x.s.gestor, x.s.comercial, x.s.concesionario, x.s.localidad, x.fac && x.fac.numero].join(' ').toLowerCase().includes(f.q.toLowerCase())) return false;
      return true;
    }).sort((a, b) => String(b.s.fecha || '').localeCompare(String(a.s.fecha || '')) || String(b.s.id).localeCompare(String(a.s.id)));
    const tot = lista.reduce((a, x) => { a.h += x.honorario; a.i += x.iva; a.c += x.total; a.g += x.gastos; return a; }, { h: 0, i: 0, c: 0, g: 0 });
    const jd = C2.socModo === 'johndeere', selOk = x => x.estado === 'sin' && x.honorario > 0;   // v3.9.170: John Deere se factura junto, como Empleado de Banco
    const sel = jd ? xs.filter(x => C2.socSel[x.s.id] && selOk(x)) : [];
    const filas = lista.map(x => `<tr class="click" onclick="C2.socAbrir('${esc(x.s.id)}')">${jd ? `
        <td onclick="event.stopPropagation()" style="width:28px">${w && selOk(x) ? `<input type="checkbox" title="Para facturar"${C2.socSel[x.s.id] ? ' checked' : ''} onchange="C2.socSel['${esc(x.s.id)}']=this.checked;C2.render()">` : ''}</td>` : ''}
        <td style="white-space:nowrap">${fD(x.s.fecha)}</td>
        <td style="font-weight:700">${esc(x.s.nombre_sociedad || '—')}${x.s.nro_tramite ? `<div class="c2-f" style="font-weight:700;font-size:var(--c2-fs-xs);color:#1d4ed8">${esc(x.s.nro_tramite)}</div>` : ''}${socTipo(x.s) === 'johndeere' ? `<div class="c2-f" style="font-weight:400;font-size:var(--c2-fs-xs)">${x.s.tipo_tramite ? esc(jdTrNom(x.s.tipo_tramite)) : 'sin tipo de trámite'}</div>` : ''}<div class="c2-l2" style="white-space:nowrap">CUIT ${esc(x.s.cuit || '—')}</div></td>
        <td><div>${esc(x.s.gestor || '—')}</div><div style="margin-top:3px">${socOpBadge(x.s)}</div></td>
        <td class="n">${x.honorario ? $c(x.honorario) : '<span class="c2-f">sin cargar</span>'}</td>
        <td class="n">${$c(x.iva)}</td>
        <td class="n" style="font-weight:700">${$c(x.total)}</td>
        <td class="n neg">${x.gastos ? $c(-x.gastos) : ''}${(x.P ? x.P.reint : x.reint) ? `<div class="c2-f" style="font-size:var(--c2-fs-xs);color:var(--c2-pos)" title="Gastos que se le cobran: van sumados en el total a cobrar">se le cobra +${$c(x.P ? x.P.reint : x.reint)}</div>` : ''}</td>
        <td class="n" style="font-weight:700">${$c(x.ganancia)}</td>
        <td style="white-space:nowrap">${socBadge(x)}${w && x.estado === 'facturada' && C2.caja.ok ? ` <button class="c2-btn pri" style="padding:2px 9px" title="Registra el cobro de la factura ${esc(x.fac.numero)} en Caja" onclick="event.stopPropagation();C2.socPagado('${esc(x.s.id)}')">💰 Pagado</button>` : ''}${x.gPend >= 0.5 ? ` <span class="c2-b am" title="Gastos cargados que todavía no pagaste (no es pérdida: se pagan con el botón Pagar)">a pagar ${$c(x.gPend)}</span>` : ''}</td>
      </tr>`).join('');
    const limpiar = `C2.socF={q:'',estado:''};C2.render()`;
    return `
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        <div class="c2-kpi c2-kpi-click${f.estado === 'fin' ? ' on' : ''}" onclick="C2.socFiltrar('estado','${f.estado === 'fin' ? '' : 'fin'}')" title="Ver solo estas"><div class="l">Finalizadas sin facturar</div><div class="v">${sinFac.length}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${$c(sinFac.reduce((a, x) => a + x.total, 0))} a facturar</div></div>
        <div class="c2-kpi c2-kpi-click${f.estado === 'facturada' ? ' on' : ''}" onclick="C2.socFiltrar('estado','${f.estado === 'facturada' ? '' : 'facturada'}')" title="Ver solo estas"><div class="l">Facturado sin cobrar</div><div class="v">${$c(porCobrar)}</div></div>
        <div class="c2-kpi c2-kpi-click${f.estado === 'gpend' ? ' on' : ''}" onclick="C2.socFiltrar('estado','${f.estado === 'gpend' ? '' : 'gpend'}')" title="Ver solo estas"><div class="l">Gastos a pagar</div><div class="v" style="${gPend ? 'color:var(--c2-pend)' : ''}">${$c(gPend)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">cargados y sin pagar</div></div>
        <div class="c2-kpi"><div class="l">Ganancia del mes</div><div class="v pos">${$c(delMes.reduce((a, x) => a + x.ganancia, 0))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${delMes.length} cobrada${delMes.length !== 1 ? 's' : ''} este mes</div></div>
      </div>
      ${sinHon && w ? `<div class="c2-note" style="background:var(--c2-pend-bg);margin:0 0 12px">${sinHon} operaci${sinHon !== 1 ? 'ones no tienen' : 'ón no tiene'} el honorario cargado. <a href="#" onclick="C2.socFiltrar('estado','sinhon');return false">Ver cuáles ›</a></div>` : ''}
      <div class="c2-card">
        <div class="c2-fil" style="margin-top:0">
          <input id="c2-soq" placeholder="🔍 Sociedad, CUIT, gestor, comercial, N° factura…" value="${esc(f.q)}" oninput="C2.socF.q=this.value;clearTimeout(C2._t);C2._t=setTimeout(()=>{C2.render();const i=document.getElementById('c2-soq');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)" style="min-width:240px">
          <select onchange="C2.socFiltrar('estado',this.value)">${[['', 'Todos los estados'], ['sin', 'Sin facturar'], ['fin', 'Finalizadas sin facturar'], ['sinhon', 'Sin honorario cargado'], ['facturada', 'Facturadas sin cobrar'], ['gpend', 'Con gastos sin pagar']].map(([v, t]) => `<option value="${v}"${f.estado === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
          <button class="c2-btn" onclick="${limpiar}">✕ Limpiar</button>
        </div>
        ${w && jd && sel.length ? `<div class="c2-note" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--c2-info-bg);margin:0 0 10px">${sel.length} operaci${sel.length !== 1 ? 'ones tildadas' : 'ón tildada'} · <b>${$c(sel.reduce((a, x) => a + x.total, 0))}</b>
          <button class="c2-btn pri" onclick="C2.jdFacturar()">🧾 Facturar a John Deere</button><button class="c2-btn" onclick="C2.socSel={};C2.render()">Destildar</button></div>`
        : w ? `<div class="c2-sub" style="margin-bottom:8px">${jd ? 'Para facturar: tildá las operaciones que van en la misma factura y tocá 🧾 Facturar a John Deere. Cuando John Deere paga, tocá 💰 Pagado. Tocá una fila para cargar el honorario y los gastos.' : 'Tocá una operación para cargar el honorario y los gastos y facturarla al cliente. Cuando paga, tocá 💰 Pagado. · <a href="#" onclick="C2.socFacturarVarios(\'sociedad\');return false">🧾 Facturar varias juntas (mismo cliente)</a>'}</div>` : ''}
        <div class="c2-sub" style="margin-bottom:8px">${lista.length} operaci${lista.length !== 1 ? 'ones' : 'ón'} · Total <b>${$c(tot.c)}</b> · Gastos <b class="neg">${$c(-tot.g)}</b> · Ganancia <b class="${tot.c - tot.i - tot.g < 0 ? 'neg' : 'pos'}">${$c(tot.c - tot.i - tot.g)}</b></div>
        <div style="overflow-x:auto">
        ${lista.length ? `<table class="c2-t ancha"><thead><tr>${jd ? '<th></th>' : ''}<th>Cargada</th><th>Sociedad · CUIT</th><th>Gestor · operación</th><th class="n">Honorario</th><th class="n">IVA</th><th class="n">Total cliente</th><th class="n">Gastos</th><th class="n">Ganancia</th><th>Estado</th></tr></thead><tbody>${filas}
          <tr class="tot"><td colspan="${jd ? 4 : 3}">Total (${lista.length} operaci${lista.length !== 1 ? 'ones' : 'ón'})</td><td class="n">${$c(tot.h)}</td><td class="n">${$c(tot.i)}</td><td class="n">${$c(tot.c)}</td><td class="n">${tot.g ? $c(-tot.g) : ''}</td><td class="n">${$c(tot.c - tot.i - tot.g)}</td><td></td></tr></tbody></table>`
        : (xs.length ? `<div class="c2-empty">No hay operaciones con estos filtros.<br><a href="#" onclick="${limpiar};return false">✕ Limpiar filtros</a></div>` : `<div class="c2-empty">Todavía no hay operaciones de Sociedades${socDesdeM() ? ' cargadas desde el ' + fD(socDesdeM()) : ''}.<br><small>Entran acá solas apenas se cargan en Sociedades → ＋ Nueva operación.</small></div>`)}
        </div>
      </div>`;
  }

  // ── detalle de una operación ──
  function vistaSoc(id) {
    const s = socDe(id);
    if (!s) return `<div class="c2-card c2-empty">No se encontró la operación. <button class="c2-btn" onclick="C2.socId=null;C2.render()">← Volver</button></div>`;
    const x = C2.socCalc(s), w = C2.puedeEscribir();
    const bloq = x.facturada && C2.mesCerrado(x.fac.fecha);
    const paso = (ok, titulo, sub, pend) => `<li><span class="c2-dot" style="background:${ok ? 'var(--c2-pos)' : pend ? 'var(--c2-acc)' : 'var(--c2-gris2)'}"></span><div><div style="font-weight:700">${titulo}</div><div style="font-size:var(--c2-fs-sm);color:var(--muted)">${sub}</div></div></li>`;
    const filaG = ([k, n]) => {
      const g = x.g[k], ult = g.pagos.length ? g.pagos[g.pagos.length - 1] : null;
      return `<tr><td>${n}${otrosDet(x.l, k)}${g.cobra ? ` <span class="c2-b bl" title="Se suma a la factura de John Deere">se le cobra a JD${g.cobroMan ? ' ' + $c(g.cobroM) : ''}</span>` : ''}</td><td class="n ${g.monto ? 'neg' : ''}">${g.monto ? $c(-g.monto) : '<span class="c2-f">sin cargar</span>'}</td>
        <td>${!g.monto ? '' : g.pend < 0.5 ? `<span class="c2-b gr">Pagado ${ult ? fD(ult.fecha) : ''}</span>` : `<span class="c2-b am">Pendiente ${$c(g.pend)}</span>`}</td>
        <td style="text-align:right;white-space:nowrap">${w && !bloq ? `<button class="c2-ed" title="Corregir el monto" onclick="C2.socEditarGasto('${esc(s.id)}','${k}')">✏️</button> ` : ''}${w && g.monto && g.pend >= 0.5 && C2.caja.ok ? `<button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" onclick="C2.socPagar('${esc(s.id)}','${k}')">Pagar</button>` : ''}</td></tr>`;
    };
    const gastosOk = SOC_GASTOS.every(([k]) => x.g[k].pend < 0.5);
    const algunGasto = SOC_GASTOS.some(([k]) => x.g[k].monto) || !!(x.form && x.form.monto) || !!(x.fm && x.fm.monto);
    const pasos = [
      paso(true, 'Operación cargada', fD(s.fecha) + (s.comercial ? ' · comercial ' + esc(s.comercial) : ''), false),
      paso(x.fin, 'Prenda finalizada', x.fin ? 'Enviada ' + fD(s.prenda_fecha_envio) + ' · entregada ' + fD(s.prenda_fecha_entrega) : socEstOp(s), false),
      paso(!!x.honorario, 'Honorario cargado', x.honorario ? $c(x.honorario) + ' + IVA ' + $c(x.iva) : 'Falta cargar cuánto se le cobra al cliente', !x.honorario),
      paso(x.facturada, 'Facturada al cliente', x.facturada ? `Factura <b>${esc(x.fac.numero)}</b> del ${fD(x.fac.fecha)}` : 'Pendiente · ' + $c(x.total), !x.facturada && !!x.honorario),
      paso(x.estado === 'cobrada', 'Cobrada', x.estado === 'cobrada' ? 'Cobrada ' + fD(x.cobros[x.cobros.length - 1].fecha) : x.facturada ? 'Falta cobrar · saldo ' + $c(x.saldo) : '—', x.estado === 'facturada')
    ].concat(SOC_GASTOS.filter(([k]) => x.g[k].monto).map(([k, n]) => paso(x.g[k].pend < 0.5, 'Pago ' + n.toLowerCase(), x.g[k].pend < 0.5 ? 'Pagado ' + fD(x.g[k].pagos[x.g[k].pagos.length - 1].fecha) : 'Pendiente · ' + $c(x.g[k].pend), true)))
      .concat([paso(x.estado === 'cobrada' && gastosOk, 'Cerrada', 'Cuando todo lo anterior esté hecho', false)]).join('');
    const movs = x.movs.slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)) || a.id - b.id);
    const filasM = movs.map(m => { const ct = cuenta(m.cuenta_id); return `<tr><td style="white-space:nowrap">${fD(m.fecha)}</td><td>${esc(descMov(m))}${m.detalle ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(m.detalle)}</div>` : ''}</td><td>${esc(ct ? ct.nombre : '—')}</td>
      <td class="n ${m.tipo === 'ingreso' ? 'pos' : 'neg'}">${m.tipo === 'ingreso' ? '' : '−'}${$c(num(m.monto))}</td>
      <td style="text-align:right">${w ? `<button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" onclick="C2.abrirAnular('${m.id}')">Anular</button>` : ''}</td></tr>`; }).join('');
    const ivaTxt = String(C2.soc.cfg.iva).replace('.', ',') + ' % del honorario';
    return `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div>
          <div class="c2-kick"><a href="#" onclick="C2.socId=null;C2.render();return false" style="color:inherit">← Sociedades</a></div>
          <div class="c2-h1">${esc(s.nombre_sociedad || '—')}</div>
          <div class="c2-sub">${s.nro_tramite ? 'N° ' + esc(s.nro_tramite) + ' · ' : ''}${socTipo(s) === 'johndeere' ? '<b>' + esc(s.tipo_tramite ? jdTrNom(s.tipo_tramite) : 'Sin tipo de trámite') + '</b> · ' : ''}CUIT ${esc(s.cuit || '—')} · Cargada ${fD(s.fecha)} · Gestor: ${esc(s.gestor || '—')}${s.concesionario ? ' · Concesionario: ' + esc(s.concesionario) : ''}${s.localidad ? ' · ' + esc(s.localidad) : ''}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${socOpBadge(s)}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">${w && !bloq ? `<button class="c2-btn" onclick="C2.socEditar('${esc(s.id)}')">✏️ Cargar montos</button>` : ''}${w && !x.facturada && x.honorario ? `<button class="c2-btn pri" onclick="C2.socFacturar('${esc(s.id)}')">🧾 Facturar al cliente</button>` : ''}</div>
      </div>
      ${bloq ? `<div class="c2-note" style="margin-top:14px;background:var(--c2-pend-bg)">${msgCerrado(x.fac.fecha)}</div>` : ''}
      <div class="c2-franja">
        <div><div class="l">${socTipo(x.s) === 'johndeere' ? 'Total a John Deere' : 'Total al cliente'}</div><div class="v">${x.honorario ? $c(x.total) : '<span style="font-size:var(--c2-fs);color:var(--muted)">sin honorario</span>'}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">incluye IVA ${$c(x.iva)}</div></div>
        <div><div class="l">Gastos</div><div class="v" style="color:var(--c2-neg)">${x.gastos ? $c(-x.gastos) : '$0'}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${x.reint ? 'se le cobra ' + $c(x.reint) : x.gPend >= 0.5 ? 'a pagar ' + $c(x.gPend) : 'pagados por nosotros'}</div></div>
        <div><div class="l">Ganancia</div><div class="v" style="color:${x.ganancia < 0 ? 'var(--c2-neg)' : 'var(--c2-pos)'}">${$c(x.ganancia)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">sin IVA</div></div>
        <div><div class="l">Estado</div><div style="margin-top:6px">${socBadge(x)}</div>${x.gPend >= 0.5 ? `<div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:4px">gastos a pagar ${$c(x.gPend)}</div>` : ''}</div>
      </div>
      <div class="c2-grid2" style="margin-top:16px">
        <div>
          <div class="c2-card">
            <h3>1 · Cuánto paga el cliente</h3>
            <table class="c2-t" style="margin-top:10px"><tbody>
              <tr><td>Honorario</td><td class="c2-f">${x.facturada ? 'fijado al facturar' : x.honAuto ? 'tarifa de ' + esc(jdTrNom(s.tipo_tramite)) : 'se carga a mano'}</td><td class="n">${x.honorario ? $c(x.honorario) : '<span class="c2-f">sin cargar</span>'}</td></tr>
              <tr><td>IVA</td><td class="c2-f">${x.ivaFijo ? 'fijado al facturar' : ivaTxt}</td><td class="n">${$c(x.iva)}</td></tr>
              ${x.formCobro || (!x.facturada && (x.fm.cant || x.foCobro)) ? `<tr><td>Formularios</td><td class="c2-f">${x.facturada ? 'fijado al facturar' : esc(x.formTxt) + (x.fm.sinCobro || x.foSinCobro.length ? ' · <span class="c2-b am">falta precio</span>' : '')} · sin IVA</td><td class="n">${$c(x.formCobro)}</td></tr>` : ''}
              ${x.reint ? `<tr><td>Gastos que se le cobran</td><td class="c2-f">${x.facturada ? 'fijado al facturar' : SOC_GASTOS.filter(([k]) => x.g[k].cobra && x.g[k].cobroM).map(([k, n]) => gNomL(x.l, k, n) + ' ' + $c(x.g[k].cobroM)).join(' + ')} · sin IVA</td><td class="n">${$c(x.reint)}</td></tr>` : ''}
              <tr class="tot"><td>${socTipo(x.s) === 'johndeere' ? 'Total a John Deere' : 'Total al cliente'}</td><td class="c2-f">honorario + IVA${x.formCobro ? ' + formularios' : ''}${x.reint ? ' + gastos' : ''}</td><td class="n">${$c(x.total)}</td></tr>
              ${x.faltaFac >= 0.5 ? `<tr><td colspan="3"><div class="c2-note" style="background:var(--c2-pend-bg);margin:4px 0">⚠️ Esta factura se hizo antes de sumar formularios y gastos: le faltan <b>${$c(x.faltaFac)}</b> (${[x.formCalc ? 'formularios ' + $c(x.formCalc) : '', x.reintCalc ? SOC_GASTOS.filter(([k]) => x.g[k].cobra && x.g[k].cobroM).map(([k, n]) => gNomL(x.l, k, n.toLowerCase()) + ' ' + $c(x.g[k].cobroM)).join(', ') : ''].filter(Boolean).join(', ')}). Para sumarlos: <b>Anular factura</b> y volvé a facturar (podés usar el mismo número).</div></td></tr>` : ''}
            </tbody></table>
            ${x.facturada ? `<table class="c2-t" style="margin-top:12px"><tbody>
              <tr><td>Factura</td><td class="n" style="font-weight:700">${esc(x.fac.numero)} · ${fD(x.fac.fecha)}</td></tr>
              <tr><td>Cobrado</td><td class="n pos">${$c(x.cobrado)}</td></tr>
              <tr class="tot"><td>Saldo a cobrar</td><td class="n">${$c(Math.max(x.saldo, 0))}</td></tr></tbody></table>
              ${w ? `<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">${x.saldo >= 0.5 && C2.caja.ok ? `<button class="c2-btn pri" onclick="C2.socCobrar('${esc(s.id)}')">💰 Registrar cobro</button>` : ''}${!x.cobros.length && !bloq ? `<button class="c2-btn" style="color:var(--c2-neg);border-color:var(--c2-neg-line)" onclick="C2.socAnularFac('${esc(s.id)}')">Anular factura</button>` : ''}</div>` : ''}`
            : !x.honorario && w ? '<div class="c2-note" style="margin-top:10px;background:var(--c2-pend-bg)">Cargá el honorario con ✏️ Cargar montos para poder facturar.</div>' : ''}
          </div>
          <div class="c2-card">
            <h3>2 · Gastos de la operación</h3>
            <div class="c2-sub">Se cargan a mano y se pagan uno por uno: cada pago queda en Caja y bancos</div>
            <table class="c2-t" style="margin-top:10px"><thead><tr><th>Gasto</th><th class="n">Monto</th><th>Pago</th><th></th></tr></thead><tbody>
              ${SOC_GASTOS.filter(([k]) => x.g[k].monto || x.g[k].pagos.length).map(filaG).join('') || '<tr><td colspan="4" class="c2-f" style="padding:14px 10px">Todavía no hay gastos cargados.</td></tr>'}${C2.feFilaGasto(x.form)}${C2.feFilaManual(x.fm, w && !bloq, 'soc', s.id)}
              ${w && !bloq ? `<tr><td colspan="4" style="padding:8px 10px"><button class="c2-btn" style="padding:4px 11px;font-size:var(--c2-fs-sm)" onclick="C2.socEditar('${esc(s.id)}')">＋ Agregar o corregir gastos</button></td></tr>` : ''}
              <tr class="tot"><td>Total gastos</td><td class="n">${$c(-x.gastos)}</td><td colspan="2"></td></tr>
            </tbody></table>
          </div>
          <div class="c2-card">
            <h3>3 · Ganancia de ${socTipo(x.s) === 'johndeere' ? 'este trámite' : 'la operación'}</h3>
            ${socTipo(x.s) === 'johndeere' ? (() => {   // v3.9.183: sin IVA, desglosada
              const fc = r2((x.form.monto || 0) + (x.fm.monto || 0)), gc = r2(SOC_GASTOS.reduce((a, [k]) => a + (x.g[k].cobra ? x.g[k].monto || 0 : 0), 0));
              const nos = SOC_GASTOS.filter(([k]) => !x.g[k].cobra && x.g[k].monto);
              const sg = v => `<td class="n ${v < 0 ? 'neg' : v > 0 ? 'pos' : ''}">${v > 0 ? '+' : ''}${$c(v)}</td>`;
              return `<table class="c2-t" style="margin-top:10px"><tbody>
              <tr><td>Honorario <span class="c2-f" style="font-size:var(--c2-fs-xs)">(sin IVA)</span></td>${sg(x.honorario)}</tr>
              ${x.formCobro || fc ? `<tr><td>Formularios <div class="c2-f" style="font-size:var(--c2-fs-xs)">cobrado ${$c(x.formCobro)} − costo ${$c(fc)}</div></td>${sg(r2(x.formCobro - fc))}</tr>` : ''}
              ${x.reint || gc ? `<tr><td>Gastos que se le cobran a John Deere <div class="c2-f" style="font-size:var(--c2-fs-xs)">cobrado ${$c(x.reint)} − pagado ${$c(gc)}${Math.abs(x.reint - gc) < 0.5 ? ' · se compensan' : ''}</div></td>${sg(r2(x.reint - gc))}</tr>` : ''}
              ${nos.map(([k, n]) => `<tr><td>Gasto ${n.toLowerCase()} <span class="c2-f" style="font-size:var(--c2-fs-xs)">(lo pagamos nosotros)</span></td>${sg(-x.g[k].monto)}</tr>`).join('')}
              <tr class="tot"><td>Ganancia</td><td class="n">${$c(x.ganancia)}</td></tr>
            </tbody></table><div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:6px">El IVA (${$c(x.iva)}) no cuenta como ganancia: se le paga a AFIP.</div>`;
            })() : `<table class="c2-t" style="margin-top:10px"><tbody>
              <tr><td>Total al cliente <span class="c2-f" style="font-size:var(--c2-fs-xs)">(incluye IVA ${$c(x.iva)})</span></td><td class="n pos">${$c(x.total)}</td></tr>
              ${x.iva ? `<tr><td>IVA <span class="c2-f" style="font-size:var(--c2-fs-xs)">(se le paga a AFIP, no es ganancia)</span></td><td class="n neg">${$c(-x.iva)}</td></tr>` : ''}
              <tr><td>Gastos</td><td class="n neg">${$c(-x.gastos)}</td></tr>
              <tr class="tot"><td>Ganancia</td><td class="n">${$c(x.ganancia)}</td></tr>
            </tbody></table>`}
            ${!algunGasto ? '<div class="c2-note" style="margin-top:10px;background:var(--c2-pend-bg)">Todavía no hay gastos cargados: la ganancia es todo el cobro.</div>' : ''}
            ${x.l.obs ? `<div class="c2-note" style="margin-top:10px">${esc(x.l.obs)}</div>` : ''}
          </div>
        </div>
        <div>
          ${(() => { const fb = C2.feBloque(socTipo(x.s) === 'johndeere' ? ['johndeere', 'sociedad'] : 'sociedad', x.s.id, (x.g.escribania || {}).monto || 0); return fb ? `<details class="c2-mas"><summary>Formularios y escribanía</summary>${fb}</details>` : ''; })()}
          <details class="c2-mas"><summary>Recorrido del dinero</summary><div class="c2-card"><h3>Recorrido del dinero</h3><ul class="c2-tl">${pasos}</ul></div></details>
          <details class="c2-mas"><summary>Movimientos en Caja <span class="c2-f" style="font-weight:600;margin-left:auto;margin-right:8px">${movs.length}</span></summary><div class="c2-card"><h3>Movimientos en Caja</h3>
            ${movs.length ? `<table class="c2-t" style="margin-top:8px"><tbody>${filasM}</tbody></table>` : '<div class="c2-sub" style="margin-top:6px">Todavía no hay movimientos de esta operación.</div>'}
          </div></details>
        </div>
      </div>`;
  }

  // ── cargar honorario y gastos ──
  C2.socEditar = function (id) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const x = C2.socCalc(s);
    if (x.facturada && C2.mesCerrado(x.fac.fecha)) { toast(msgCerrado(x.fac.fecha), 'warn'); return; }
    const inp = (k, n) => `<label class="c2m-l">${n}<input type="text" inputmode="decimal" id="c2so-${k}" value="${fmtIn(x.g[k].monto)}" placeholder="$ 0">${x.g[k].pagado ? `<span class="c2-f" style="font-size:var(--c2-fs-xs);font-weight:400">ya pagado ${$c(x.g[k].pagado)}</span>` : ''}</label>`;
    const jd = socTipo(s) === 'johndeere';   // v3.9.163
    const inpJ = (k, n) => !jd ? inp(k, n) : `<div>${inp(k, n)}<label class="c2m-chk" style="margin-top:6px;font-size:var(--c2-fs-xs);cursor:pointer"><input type="checkbox" id="c2so-cb-${k}"${x.cobra[k] ? ' checked' : ''}${x.facturada ? ' disabled' : ''} onchange="C2.socCbPrev()"> Se le cobra a John Deere</label></div>`;   // v3.9.182
    C2.modal('✏️ ' + esc(s.nombre_sociedad || ''), `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        ${jd ? `<label class="c2m-l" style="grid-column:1/-1">Tipo de trámite<select id="c2so-tr"${x.facturada ? ' disabled' : ''} onchange="C2.socTrCambio()"><option value="">— Seleccioná —</option>${JD_TR.map(([k, n]) => `<option value="${k}"${s.tipo_tramite === k ? ' selected' : ''}>${esc(n)}${jdTarifa(k) ? ' · ' + $c(jdTarifa(k)) : ''}</option>`).join('')}</select></label>` : ''}
        <label class="c2m-l" style="grid-column:1/-1">Honorario (sin IVA)${x.facturada ? ' · ya facturada' : ''}<input type="text" inputmode="decimal" id="c2so-hon" value="${x.honorario && !x.honAuto ? fmtIn(x.honorario) : ''}" placeholder="${jd && x.honTar ? 'Tarifa: ' + fmtIn(x.honTar) : '$ 0'}"${x.facturada ? ' disabled' : ''}>
          <span class="c2-f" style="font-size:var(--c2-fs-xs);font-weight:400">${jd ? 'Vacío = la tarifa del tipo de trámite (se cambia en ⚙️ Configuración). ' : ''}Se le suma el IVA (${String(C2.soc.cfg.iva).replace('.', ',')} %) al facturar.</span></label>
        ${C2.feCampo(x.l, socTipo(s), s.fecha, x.facturada)}
        <div style="grid-column:1/-1"><table class="c2m-tg"><thead><tr><th>Gasto</th><th>Pagamos</th>${jd ? '<th style="text-align:center">¿Se cobra a JD?</th><th>Le cobramos</th>' : ''}</tr></thead><tbody>
          ${SOC_GASTOS.map(([k, n]) => `<tr><td${k === 'otros' ? ' style="border-bottom:none"' : ''}><b>${k === 'otros' ? 'Otros' : n}</b>${x.g[k].pagado ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">ya pagado ${$c(x.g[k].pagado)}</div>` : ''}</td>
            <td${k === 'otros' ? ' style="border-bottom:none"' : ''}><input type="text" inputmode="decimal" id="c2so-${k}" value="${fmtIn(x.g[k].monto)}" placeholder="$ 0"></td>
            ${jd ? `<td style="text-align:center${k === 'otros' ? ';border-bottom:none' : ''}"><input type="checkbox" id="c2so-cb-${k}"${x.cobra[k] ? ' checked' : ''}${x.facturada ? ' disabled' : ''} onchange="C2.socCbPrev()" style="width:18px;height:18px"></td>
            <td${k === 'otros' ? ' style="border-bottom:none"' : ''}><span id="c2so-cmw-${k}"${x.cobra[k] ? '' : ' style="visibility:hidden"'}><input type="text" inputmode="decimal" id="c2so-cm-${k}" value="${x.g[k].cobroMan ? fmtIn(x.g[k].cobroM) : ''}" placeholder="= pagamos" title="Vacío = le cobramos lo mismo que pagamos"${x.facturada ? ' disabled' : ''}></span></td>` : ''}</tr>${k === 'otros' ? `<tr><td colspan="${jd ? 4 : 2}">${otrosCampo('c2so', x.l)}</td></tr>` : ''}`).join('')}
        </tbody></table></div>
        ${jd ? '<div id="c2so-cbprev" class="c2-note" style="grid-column:1/-1;margin:0;font-size:var(--c2-fs-sm)"></div>' : ''}
        <label class="c2m-l" style="grid-column:1/-1">Observaciones<textarea id="c2so-obs" rows="2">${esc(x.l.obs || '')}</textarea></label>
      </div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Los gastos se pagan después, uno por uno, con el botón Pagar (queda en Caja y bancos).</div>`,
      `<button class="c2-btn pri" onclick="C2.socGuardar('${esc(s.id)}')">Guardar</button>`);
    C2.feManPrev();
    if (jd) { SOC_GASTOS.forEach(([k]) => { ['c2so-', 'c2so-cm-'].forEach(pf => { const i = document.getElementById(pf + k); if (i) i.addEventListener('input', C2.socCbPrev); }); }); C2.socCbPrev(); }
    { const d = document.getElementById('c2so-otros-det'); if (d && d.addEventListener) d.addEventListener('change', () => { otrosArreglar('c2so'); if (jd) C2.socCbPrev(); }); }   // v3.9.189
  };
  C2.socCbPrev = function () {   // v3.9.182: suma de los gastos tildados
    const el = document.getElementById('c2so-cbprev'); if (!el) return;
    SOC_GASTOS.forEach(([k]) => { const w = document.getElementById('c2so-cmw-' + k), cb = document.getElementById('c2so-cb-' + k); if (w && cb) w.style.visibility = cb.checked ? '' : 'hidden'; });   // v3.9.223
    const xs = SOC_GASTOS.filter(([k]) => { const c = document.getElementById('c2so-cb-' + k); return c && c.checked; }).map(([k, n]) => { const t = String(val('c2so-cm-' + k) || '').trim(); return [n, t ? numIn(t) || 0 : numIn(String(val('c2so-' + k) || '').trim()) || 0]; });
    const t = xs.reduce((a, [, v]) => a + v, 0);
    el.innerHTML = xs.length ? `🧾 Se le cobran a John Deere: ${xs.map(([n, v]) => n + ' ' + $c(v)).join(' + ')} = <b>${$c(t)}</b> <span class="c2-f">(se suman a la factura, sin IVA)</span>` : 'Tildá los gastos que se le cobran a John Deere: se suman a la factura. Los demás quedan solo como gasto nuestro.';
  };
  C2.socTrCambio = function () {   // v3.9.163: muestra la tarifa del tipo elegido
    const k = val('c2so-tr'), i = document.getElementById('c2so-hon'); if (i) i.placeholder = jdTarifa(k) ? 'Tarifa: ' + fmtIn(jdTarifa(k)) : '$ 0';
  };
  C2.socGuardar = async function (id) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const x = C2.socCalc(s);
    if (socTipo(s) === 'johndeere' && !x.facturada && document.getElementById('c2so-tr')) {   // v3.9.163: tipo de trámite (va en la operación)
      const tr = val('c2so-tr') || null;
      if (tr !== (s.tipo_tramite || null)) {
        const r = await SB.from('sociedades').update({ tipo_tramite: tr, updated_at: new Date().toISOString() }).eq('id', s.id);
        if (r.error) return mErr(/tipo_tramite/.test(errTxt(r.error)) ? 'Falta correr jd_tramites.sql en Supabase' : 'Error: ' + errTxt(r.error));
        if (typeof registrarHistorial === 'function') registrarHistorial('sociedades', s.id, [{ campo: 'Tipo de trámite', ant: jdTrNom(s.tipo_tramite) || null, nuevo: jdTrNom(tr) || null }]);
        s.tipo_tramite = tr;
      }
    }
    const row = { sociedad_id: String(s.id), obs: String(val('c2so-obs') || '').trim() || null, actualizado_por: quien(), updated_at: new Date().toISOString() };
    if (!x.facturada) {
      const t = String(val('c2so-hon') || '').trim();
      row.honorario = t ? numIn(t) : null;
      if (t && (row.honorario === null || row.honorario < 0)) return mErr('El honorario no es válido');
    }
    { const e = feCampoLeer(row); if (e) return mErr(e); }   // v3.9.181
    otrosArreglar('c2so');   // v3.9.189
    for (const [k, n] of SOC_GASTOS) {
      const t = String(val('c2so-' + k) || '').trim(), v = t ? numIn(t) : null;
      if (t && (v === null || v < 0)) return mErr('El gasto ' + n.toLowerCase() + ' no es válido');
      if ((v || 0) < x.g[k].pagado - 0.5) return mErr(`El gasto ${n.toLowerCase()} no puede ser menor a lo ya pagado (${$c(x.g[k].pagado)}). Anulá el pago primero.`);
      row['gasto_' + k] = v;
    }
    row.gasto_otros_det = String(val('c2so-otros-det') || '').trim() || null;   // v3.9.188
    let cambiosCm = null;
    if (socTipo(s) === 'johndeere' && !x.facturada && document.getElementById('c2so-cm-gestor')) {   // v3.9.223: Le cobramos a JD (vacío = lo que pagamos)
      const o = {}, ant0 = (x.l.gastos_cobro && typeof x.l.gastos_cobro === 'object') ? x.l.gastos_cobro : {};
      for (const [k, n] of SOC_GASTOS) { const t = String(val('c2so-cm-' + k) || '').trim(); if (!t) continue; const v = numIn(t); if (v === null || v < 0) return mErr('Lo que le cobramos por ' + n.toLowerCase() + ' no es válido'); o[k] = v; }
      if (JSON.stringify(o) !== JSON.stringify(Object.fromEntries(Object.entries(ant0).filter(([, v]) => v !== null && v !== '').map(([k, v]) => [k, num(v)])))) { row.gastos_cobro = Object.keys(o).length ? o : null; cambiosCm = SOC_GASTOS.map(([k, n]) => o[k] !== undefined ? n + ' ' + $c(o[k]) : null).filter(Boolean).join(', ') || 'como lo pagado'; }
    }
    if (socTipo(s) === 'johndeere' && !x.facturada && document.getElementById('c2so-cb-gestor')) {   // v3.9.182
      const o = {}; SOC_GASTOS.forEach(([k]) => { o[k] = !!(document.getElementById('c2so-cb-' + k) || {}).checked; });
      if (SOC_GASTOS.some(([k]) => o[k] !== !!x.cobra[k])) row.gastos_cobra = o;
    }
    const ant = x.l, cambios = Object.keys(row).filter(k => !['actualizado_por', 'updated_at', 'sociedad_id', 'gastos_cobra', 'gastos_cobro'].includes(k) && String(ant[k] ?? '') !== String(row[k] ?? '') && !(num(ant[k]) !== null && num(ant[k]) === num(row[k])))
      .map(k => ({ campo: 'contabilidad · ' + (k === 'gasto_otros_det' ? 'detalle de otros' : k.replace('gasto_', 'gasto ')), ant: ant[k] ?? null, nuevo: row[k] }));
    if (cambiosCm) cambios.push({ campo: 'contabilidad · le cobramos a JD', ant: null, nuevo: cambiosCm });
    if (row.gastos_cobra) cambios.push({ campo: 'contabilidad · se le cobra a JD', ant: SOC_GASTOS.filter(([k]) => x.cobra[k]).map(([, n]) => n).join(', ') || null, nuevo: SOC_GASTOS.filter(([k]) => row.gastos_cobra[k]).map(([, n]) => n).join(', ') || 'ninguno' });
    if (!cambios.length) { C2.cerrarModal(); return; }
    bloquear(true); mErr('');
    const res = await SB.from('c2_soc_liq').upsert(row, { onConflict: 'sociedad_id' });
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('sociedades', s.id, cambios);
    C2.cerrarModal(); toast('Montos guardados ✓', 'ok');
    await cargarSociedades(); C2.render();
  };

  // ── corregir UN gasto (✏️ de la fila) ──
  C2.socEditarGasto = function (id, k) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const x = C2.socCalc(s), g = x.g[k];
    if (x.facturada && C2.mesCerrado(x.fac.fecha)) { toast(msgCerrado(x.fac.fecha), 'warn'); return; }
    C2.modal('✏️ Gasto ' + SOC_GNOM[k].toLowerCase() + ' · ' + esc(s.nombre_sociedad || ''), `
      <label class="c2m-l">Monto del gasto ${SOC_GNOM[k].toLowerCase()}<input type="text" inputmode="decimal" id="c2sg-m" value="${fmtIn(g.monto)}" placeholder="$ 0 (vacío = sin gasto)"></label>
      ${g.pagado ? `<div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Ya hay pagado <b>${$c(g.pagado)}</b> en Caja. El monto no puede ser menor a eso: si el pago estuvo mal, anulalo primero en Movimientos en Caja.</div>` : ''}`,
      `<button class="c2-btn pri" onclick="C2.socGuardarGasto('${esc(s.id)}','${k}')">Guardar</button>`);
    setTimeout(() => { const i = document.getElementById('c2sg-m'); if (i) i.select(); }, 40);
  };
  C2.socGuardarGasto = async function (id, k) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const g = C2.socCalc(s).g[k];
    const t = String(val('c2sg-m') || '').trim(), v = t ? numIn(t) : null;
    if (t && (v === null || v < 0)) return mErr('El monto no es válido');
    if ((v || 0) < g.pagado - 0.5) return mErr(`No puede ser menor a lo ya pagado (${$c(g.pagado)}). Anulá el pago primero.`);
    if ((g.monto || null) === (v || null)) { C2.cerrarModal(); return; }
    bloquear(true); mErr('');
    const res = await SB.from('c2_soc_liq').upsert({ sociedad_id: String(s.id), ['gasto_' + k]: v, actualizado_por: quien(), updated_at: new Date().toISOString() }, { onConflict: 'sociedad_id' });
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('sociedades', s.id, [{ campo: 'contabilidad · gasto ' + SOC_GNOM[k].toLowerCase(), ant: g.monto, nuevo: v }]);
    C2.cerrarModal(); toast('Gasto corregido ✓', 'ok');
    await cargarSociedades(); C2.render();
  };

  // ── pagar un gasto (egreso en Caja) ──
  C2.socPagar = function (id, k) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const g = C2.socCalc(s).g[k];
    C2.modal('💸 Pagar ' + SOC_GNOM[k].toLowerCase() + ' · ' + esc(s.nombre_sociedad || ''), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">${SOC_GNOM[k]}${k === 'gestor' && s.gestor ? ' (' + esc(s.gestor) + ')' : ''} · pendiente <b>${$c(g.pend)}</b></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Monto<input type="text" inputmode="decimal" id="c2sp-m" value="${fmtIn(g.pend)}"></label>
        <label class="c2m-l">Fecha<input type="date" id="c2sp-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Cuenta<select id="c2sp-c">${optCuentas('')}</select></label>
        <label class="c2m-l">Detalle<input type="text" id="c2sp-d" value="${esc(SOC_GNOM[k] + ' · ' + (s.nombre_sociedad || '') + (k === 'gestor' && s.gestor ? ' · ' + s.gestor : ''))}"></label>
      </div>`,
      `<button class="c2-btn pri" onclick="C2.socConfirmarPago('${esc(s.id)}','${k}')">Registrar pago</button>`);
  };
  C2.socConfirmarPago = async function (id, k) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const g = C2.socCalc(s).g[k];
    const monto = numIn(val('c2sp-m')), fecha = val('c2sp-f'), cta = val('c2sp-c');
    if (!monto || monto <= 0) return mErr('El monto tiene que ser mayor a cero');
    if (monto > g.pend + 0.5) return mErr('El monto supera lo pendiente (' + $c(g.pend) + '). Si el gasto fue mayor, corregilo con ✏️.');
    const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    bloquear(true); mErr('');
    const res = await SB.from('c2_movimientos').insert({ fecha, tipo: 'egreso', cuenta_id: Number(cta), monto, detalle: String(val('c2sp-d') || '').trim() || null, creado_por: quien(), soc_id: String(s.id), soc_gasto: k });
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('sociedades', s.id, [{ campo: 'contabilidad · pago ' + SOC_GNOM[k].toLowerCase(), ant: null, nuevo: monto + ' · ' + ((cuenta(cta) || {}).nombre || '') }]);
    C2.cerrarModal(); toast('Pago registrado en Caja ✓', 'ok');
    await cargarCaja(); C2.render();
  };

  // ── facturar al cliente (una factura por operación) ──
  C2.socFacturar = function (id) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const x = C2.socCalc(s);
    if (x.facturada) { toast('Ya está facturada', 'warn'); return; }
    if (!x.honorario) { toast('Cargá el honorario antes de facturar', 'warn'); return; }
    if (x.fm.cant && x.fm.sinCobro) { toast('Falta el precio de ' + x.fm.prod + ' en Contabilidad → Formularios', 'warn'); return; }
    C2.modal('🧾 Facturar al cliente · ' + esc(s.nombre_sociedad || ''), `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">N° de factura<input type="text" id="c2sf-n" placeholder="Ej.: 0001-00001234"></label>
        <label class="c2m-l">Fecha de la factura<input type="date" id="c2sf-f" value="${hoy()}" max="${hoy()}"></label>
      </div>
      <table class="c2-t" style="margin-top:12px"><tbody>
        <tr><td>Honorario</td><td class="n">${$c(x.honorario)}</td></tr>
        <tr><td>IVA ${String(C2.soc.cfg.iva).replace('.', ',')} %</td><td class="n">${$c(x.iva)}</td></tr>
        ${x.formCobro ? `<tr><td>Formularios (${x.fm.cant} × ${esc(x.fm.prod)})</td><td class="n">${$c(x.formCobro)}</td></tr>` : ''}
        <tr class="tot"><td>Total de la factura</td><td class="n">${$c(x.total)}</td></tr></tbody></table>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Al facturar quedan fijos el honorario y el IVA. La ganancia cuenta en el mes de la fecha de la factura.</div>`,
      `<button class="c2-btn pri" onclick="C2.socConfirmarFactura('${esc(s.id)}')">Facturar</button>`);
  };
  C2.socConfirmarFactura = async function (id) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const x = C2.socCalc(s);
    const numero = String(val('c2sf-n') || '').trim(), fecha = val('c2sf-f');
    if (!numero) return mErr('Poné el número de factura');
    if (!fecha) return mErr('Poné la fecha');
    if (fecha > hoy()) return mErr('La fecha no puede ser futura');
    if (C2.mesCerrado(fecha)) return mErr(msgCerrado(fecha));
    if (Object.values(C2.soc.liq).some(l => l.fac_numero && String(l.sociedad_id) !== String(s.id) && String(l.fac_numero).trim().toLowerCase() === numero.toLowerCase())) return mErr('Ya hay otra operación con ese número de factura');
    if (x.facturada) return mErr('Ya está facturada');
    bloquear(true); mErr('');
    const res = await SB.from('c2_soc_liq').upsert({ sociedad_id: String(s.id), honorario: x.honorario, iva: x.iva, form_cobro: x.formCobro || null, fac_numero: numero, fac_fecha: fecha, actualizado_por: quien(), updated_at: new Date().toISOString() }, { onConflict: 'sociedad_id' });
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('sociedades', s.id, [{ campo: 'contabilidad · factura', ant: null, nuevo: numero + ' · ' + x.total }]);
    C2.cerrarModal(); toast('Factura ' + numero + ' cargada ✓', 'ok');
    await cargarSociedades(); C2.render();
  };

  // ── v3.9.172: JOHN DEERE con la misma pantalla que Empleado de Banco (Operaciones · Facturas a John Deere · Tarifas) ──
  const jdFinF = s => s.prenda_fecha_entrega || null;
  const jdFacs = () => socGrupos('johndeere');
  function socGrupos(tipo) {   // facturas = operaciones agrupadas por N° de factura (John Deere; Sociedades desde v3.9.212)
    const G = {};
    if (!C2.soc.ok) return [];
    C2.soc.socs.filter(s => socTipo(s) === tipo).map(C2.socCalc).filter(x => x.facturada).forEach(x => {
      const k = String(x.fac.numero).trim().toLowerCase();
      const g = G[k] = G[k] || { numero: x.fac.numero, fecha: x.fac.fecha, ops: [], h: 0, i: 0, total: 0, cobrado: 0, saldo: 0, movs: [] };
      g.ops.push(x); g.h += x.honorario; g.i += x.iva; g.total += x.total; g.cobrado += x.cobrado; g.saldo += Math.max(x.saldo, 0); g.movs = g.movs.concat(x.cobros);
      if (String(x.fac.fecha) > String(g.fecha)) g.fecha = x.fac.fecha;
    });
    return Object.values(G).map(g => Object.assign(g, { total: r2(g.total), saldo: r2(g.saldo), cobrada: g.saldo < 0.5 && g.cobrado > 0 })).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || String(b.numero).localeCompare(String(a.numero)));
  }
  C2.jdFacK = null;
  function vistaJdLista(w) {
    const f = C2.socF, xs = C2.soc.socs.filter(s => socTipo(s) === 'johndeere').filter(socEnContab).map(C2.socCalc);
    const sinTar = !JD_TR.some(([k]) => jdTarifa(k));
    const sinFac = xs.filter(x => x.estado === 'sin' && x.fin);
    const porCobrar = xs.filter(x => x.facturada).reduce((a, x) => a + Math.max(x.saldo, 0), 0);
    const gPend = xs.reduce((a, x) => a + x.gPend, 0);
    const mes = hoy().slice(0, 7), delMes = xs.filter(x => String(socFechaCobro(x) || '').slice(0, 7) === mes);   // v3.9.197: cobradas este mes
    const lista = xs.filter(x => {
      if (x.estado === 'cobrada' && f.estado !== 'gpend') return false;   // v3.9.204: las cobradas van a ✅ Abonadas
      if (f.estado === 'gpend' ? !(x.gPend >= 0.5) : f.estado === 'sinhon' ? !!x.honorario : (f.estado && x.estado !== f.estado)) return false;
      if (f.q && ![x.s.nro_tramite, x.s.nombre_sociedad, x.s.cuit, x.s.gestor, jdTrNom(x.s.tipo_tramite), x.fac && x.fac.numero].join(' ').toLowerCase().includes(f.q.toLowerCase())) return false;
      return true;
    }).sort((a, b) => String(jdFinF(b.s) || b.s.fecha || '').localeCompare(String(jdFinF(a.s) || a.s.fecha || '')) || String(b.s.id).localeCompare(String(a.s.id)));
    const sel = xs.filter(x => C2.socSel[x.s.id] && x.estado === 'sin');
    const tot = lista.reduce((a, x) => { a.h += x.honorario; a.i += x.iva; a.c += x.total; a.g += x.gastos; return a; }, { h: 0, i: 0, c: 0, g: 0 });
    const sinHon = xs.filter(x => x.estado === 'sin' && !x.honorario).length;
    const filas = lista.map(x => `<tr class="click" onclick="C2.socAbrir('${esc(x.s.id)}')">
        <td onclick="event.stopPropagation()" style="width:28px">${w && x.estado === 'sin' ? `<input type="checkbox" title="Para facturar"${C2.socSel[x.s.id] ? ' checked' : ''} onchange="C2.socSel['${esc(x.s.id)}']=this.checked;C2.render()">` : ''}</td>
        <td style="white-space:nowrap">${jdFinF(x.s) ? fD(jdFinF(x.s)) : '<span class="c2-f">sin finalizar</span>'}</td>
        <td style="font-weight:700">${esc(x.s.nombre_sociedad || '—')}${x.s.nro_tramite ? `<div class="c2-f" style="font-weight:700;font-size:var(--c2-fs-xs);color:#1d4ed8">${esc(x.s.nro_tramite)}</div>` : ''}<div class="c2-l2" style="white-space:nowrap">CUIT ${esc(x.s.cuit || '—')}</div></td>
        <td><div>${x.s.tipo_tramite ? esc(jdTrNom(x.s.tipo_tramite)) : '<span class="c2-f">sin tipo</span>'}</div><div class="c2-l2">${esc(x.s.gestor || '—')}</div></td>
        <td class="n dz">${x.honorario ? $c(x.honorario) : '<span class="c2-f">sin cargar</span>'}${x.honAuto ? '<span class="c2-aj" title="Tarifa del tipo de trámite">tarifa</span>' : ''}</td>
        <td class="n dz">${$c(x.iva)}</td>
        <td class="n" style="font-weight:700">${x.total ? $c(x.total) : '<span class="c2-f">sin honorario</span>'}</td>
        <td class="n neg">${x.gastos ? $c(-x.gastos) : ''}${(x.P ? x.P.reint : x.reint) ? `<div class="c2-f" style="font-size:var(--c2-fs-xs);color:var(--c2-pos)" title="Gastos que se le cobran: van sumados en el total a cobrar">se le cobra +${$c(x.P ? x.P.reint : x.reint)}</div>` : ''}</td>
        <td class="n" style="font-weight:700">${$c(x.ganancia)}</td>
        <td style="white-space:nowrap">${socBadge(x)}${w && x.estado === 'facturada' && C2.caja.ok ? ` <button class="c2-btn pri" style="padding:2px 9px" title="John Deere pagó la factura ${esc(x.fac.numero)}: registra el cobro en Caja" onclick="event.stopPropagation();C2.socPagado('${esc(x.s.id)}')">💰 Pagado</button>` : ''}${x.gPend >= 0.5 ? ` <span class="c2-b am" title="Gastos cargados que todavía no pagaste (no es pérdida: se pagan con el botón Pagar)">a pagar ${$c(x.gPend)}</span>` : ''}</td>
      </tr>`).join('');
    const limpiar = `C2.socF={q:'',estado:''};C2.render()`;
    return `
      ${sinTar && w ? `<div class="c2-note" style="background:var(--c2-pend-bg);margin:0 0 12px">Todavía no están cargadas las tarifas de John Deere. <a href="#" onclick="C2.socTab='config';C2.render();return false">Cargalas en Tarifas ›</a></div>` : ''}
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        <div class="c2-kpi c2-kpi-click${f.estado === 'sin' ? ' on' : ''}" onclick="C2.socFiltrar('estado','${f.estado === 'sin' ? '' : 'sin'}')" title="Ver solo estas"><div class="l">Finalizadas sin facturar</div><div class="v">${sinFac.length}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${$c(sinFac.reduce((a, x) => a + x.total, 0))} a facturar</div></div>
        <div class="c2-kpi c2-kpi-click" onclick="C2.socTab='facturas';C2.render()" title="Ver facturas a John Deere"><div class="l">John Deere te debe</div><div class="v">${$c(r2(porCobrar + xs.filter(x => x.estado === 'sin').reduce((a, x) => a + x.total, 0)))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${$c(xs.filter(x => x.estado === 'sin').reduce((a, x) => a + x.total, 0))} sin facturar · ${$c(porCobrar)} facturado</div></div>
        <div class="c2-kpi c2-kpi-click${f.estado === 'gpend' ? ' on' : ''}" onclick="C2.socFiltrar('estado','${f.estado === 'gpend' ? '' : 'gpend'}')" title="Ver solo estas"><div class="l">Gastos a pagar</div><div class="v" style="${gPend ? 'color:var(--c2-pend)' : ''}">${$c(gPend)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">cargados y sin pagar</div></div>
        <div class="c2-kpi"><div class="l">Ganancia del mes</div><div class="v pos">${$c(delMes.reduce((a, x) => a + x.ganancia, 0))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${delMes.length} operaci${delMes.length !== 1 ? 'ones cobradas' : 'ón cobrada'} este mes</div></div>
      </div>
      <div class="c2-card">
        <div class="c2-fil" style="margin-top:0">
          <input id="c2-soq" placeholder="🔍 Cliente, CUIT, gestor, tipo de trámite, N° factura…" value="${esc(f.q)}" oninput="C2.socF.q=this.value;clearTimeout(C2._t);C2._t=setTimeout(()=>{C2.render();const i=document.getElementById('c2-soq');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)">
          <select onchange="C2.socFiltrar('estado',this.value)">${[['', 'Todos los estados'], ['sin', 'Sin facturar'], ['sinhon', 'Sin honorario'], ['facturada', 'Facturadas sin cobrar'], ['gpend', 'Con gastos sin pagar']].map(([v, t]) => `<option value="${v}"${f.estado === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
          <button class="c2-btn" onclick="${limpiar}">✕ Limpiar</button>
        </div>
        ${w && sel.length ? `<div class="c2-note" style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;background:var(--c2-info-bg);margin:0 0 10px">${sel.length} operaci${sel.length !== 1 ? 'ones tildadas' : 'ón tildada'} · <b>${$c(sel.reduce((a, x) => a + x.total, 0))}</b>
          <button class="c2-btn pri" onclick="C2.jdFacturar()">🧾 Facturar a John Deere</button><button class="c2-btn" onclick="C2.socSel={};C2.render()">Destildar</button></div>`
        : w ? '<div class="c2-sub" style="margin-bottom:8px">Tildá ☑ las operaciones de una misma factura para facturar · tocá una fila para ver el detalle.</div>' : ''}
        ${sinHon && w ? `<div class="c2-sub" style="margin-bottom:8px">⚠️ ${sinHon} sin honorario: cargá la tarifa en <a href="#" onclick="C2.socTab='config';C2.render();return false">Tarifas</a> (según el tipo de trámite) o tocá la fila para cargarlo a mano.</div>` : ''}
        <div class="c2-sub" style="margin-bottom:8px">${lista.length} operaci${lista.length !== 1 ? 'ones' : 'ón'} · Cobro <b>${$c(tot.c)}</b> · Gastos <b class="neg">${$c(-tot.g)}</b> · Ganancia <b class="${tot.c - tot.i - tot.g < 0 ? 'neg' : 'pos'}">${$c(tot.c - tot.i - tot.g)}</b> · <button class="c2-desg" onclick="C2.copDesg=!C2.copDesg;C2.render()">${C2.copDesg ? '▴ Ocultar desglose' : '▾ Ver desglose (honorario, IVA)'}</button></div>
        <div style="overflow-x:auto">
        ${lista.length ? `<table class="c2-t ancha${C2.copDesg ? '' : ' sin-desg'}"><thead><tr><th></th><th>Finalizada</th><th>Nombre · CUIT</th><th>Trámite · gestor</th><th class="n dz">Honorario</th><th class="n dz">IVA</th><th class="n">Total John Deere</th><th class="n">Gastos</th><th class="n">Ganancia</th><th>Estado</th></tr></thead><tbody>${filas}
          <tr class="tot"><td colspan="4">Total (${lista.length} operaci${lista.length !== 1 ? 'ones' : 'ón'})</td><td class="n dz">${$c(tot.h)}</td><td class="n dz">${$c(tot.i)}</td><td class="n">${$c(tot.c)}</td><td class="n">${tot.g ? $c(-tot.g) : ''}</td><td class="n">${$c(tot.c - tot.i - tot.g)}</td><td></td></tr></tbody></table>`
        : (xs.length ? `<div class="c2-empty">No hay operaciones con estos filtros.<br><a href="#" onclick="${limpiar};return false">✕ Limpiar filtros</a></div>` : `<div class="c2-empty">Todavía no hay operaciones de John Deere${socDesdeM() ? ' cargadas desde el ' + fD(socDesdeM()) : ''}.</div>`)}
        </div>
      </div>`;
  }
  function vistaJdFacturas(w) {
    const fs = jdFacs().filter(g => !g.cobrada), mes = hoy().slice(0, 7), delMes = fs.filter(g => String(g.fecha).slice(0, 7) === mes);   // v3.9.204: las cobradas van a ✅ Abonadas
    const filas = fs.map(g => {
      const k = String(g.numero).trim().toLowerCase(), ab = C2.jdFacK === k;
      const est = g.cobrada ? '<span class="c2-b gr">Cobrada</span>' : g.cobrado ? '<span class="c2-b am">Cobro parcial</span>' : '<span class="c2-b am">Sin cobrar</span>';
      const det = !ab ? '' : `<tr><td colspan="9" style="background:#fafaf9">
        <div style="overflow-x:auto"><table class="c2-t" style="min-width:640px"><thead><tr><th>Nombre</th><th>Tipo de trámite</th><th class="n">Honorario</th><th class="n">IVA</th><th class="n">Total</th><th class="n">Saldo</th></tr></thead><tbody>
          ${g.ops.map(x => `<tr class="click" onclick="C2.socTab='operaciones';C2.socAbrir('${esc(x.s.id)}')"><td style="font-weight:700">${esc(x.s.nombre_sociedad || '—')}${x.s.nro_tramite ? ' · ' + esc(x.s.nro_tramite) : ''}</td><td>${esc(jdTrNom(x.s.tipo_tramite) || '—')}</td><td class="n">${$c(x.honorario)}</td><td class="n">${$c(x.iva)}</td><td class="n">${$c(x.total)}</td><td class="n">${x.saldo >= 0.5 ? $c(x.saldo) : ''}</td></tr>`).join('')}
          <tr class="tot"><td colspan="2">Total factura (${g.ops.length} operaci${g.ops.length !== 1 ? 'ones' : 'ón'})</td><td class="n">${$c(g.h)}</td><td class="n">${$c(g.i)}</td><td class="n">${$c(g.total)}</td><td class="n">${g.saldo >= 0.5 ? $c(g.saldo) : ''}</td></tr></tbody></table></div>
        ${g.movs.length ? `<div class="c2-sub" style="margin-top:8px">Cobros: ${g.movs.map(m => `${fD(m.fecha)} ${$c(num(m.monto))} (${esc(m.ret ? 'retención ' + RET_N[m.ret] : (cuenta(m.cuenta_id) || {}).nombre || '—')})${w ? ` <a href="#" onclick="C2.abrirAnular('${m.id}');return false">anular</a>` : ''}`).join(' · ')}</div>` : ''}
        ${w ? `<div style="display:flex;gap:8px;margin-top:10px">${g.saldo >= 0.5 && C2.caja.ok ? `<button class="c2-btn pri" onclick="C2.socPagado('${esc(g.ops[0].s.id)}')">💰 Pagado</button>` : ''}${!g.movs.length ? `<button class="c2-btn" style="color:var(--c2-neg);border-color:var(--c2-neg-line)" onclick="C2.jdAnularFac('${esc(g.ops[0].s.id)}')">Anular factura</button>` : ''}</div>` : ''}
      </td></tr>`;
      return `<tr class="click" onclick="C2.jdFacK=${ab ? 'null' : `'${esc(k).replace(/'/g, '')}'`};C2.render()">
        <td>${fD(g.fecha)}</td><td style="font-weight:700">${esc(g.numero)}</td><td>${g.ops.length}</td>
        <td class="n dz">${$c(g.h)}</td><td class="n dz">${$c(g.i)}</td>
        <td class="n" style="font-weight:700">${$c(g.total)}</td><td class="n pos">${g.cobrado ? $c(g.cobrado) : ''}</td><td class="n">${g.saldo >= 0.5 ? $c(g.saldo) : ''}</td><td style="white-space:nowrap">${est}${w && g.saldo >= 0.5 && C2.caja.ok ? ` <button class="c2-btn pri" style="padding:2px 9px" onclick="event.stopPropagation();C2.socPagado('${esc(g.ops[0].s.id)}')">💰 Pagado</button>` : ''} ${ab ? '▴' : '▾'}</td></tr>${det}`;
    }).join('');
    return `
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        <div class="c2-kpi"><div class="l">Facturado este mes</div><div class="v">${$c(delMes.reduce((a, g) => a + g.total, 0))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${delMes.length} factura${delMes.length !== 1 ? 's' : ''}</div></div>
        <div class="c2-kpi"><div class="l">Por cobrar a John Deere</div><div class="v">${$c(fs.reduce((a, g) => a + g.saldo, 0))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${fs.filter(g => !g.cobrada).length} sin cobrar del todo</div></div>
      </div>
      <div class="c2-card">
        <div class="c2-sub" style="margin-bottom:8px">Tocá una factura para ver sus operaciones y registrar el cobro. Las facturas se arman desde la pestaña Operaciones. · <button class="c2-desg" onclick="C2.copDesg=!C2.copDesg;C2.render()">${C2.copDesg ? '▴ Ocultar desglose' : '▾ Ver desglose (honorario, IVA)'}</button></div>
        <div style="overflow-x:auto">
        ${fs.length ? `<table class="c2-t${C2.copDesg ? '' : ' sin-desg'}" style="min-width:720px"><thead><tr><th>Fecha</th><th>N° factura</th><th>Operaciones</th><th class="n dz">Honorario</th><th class="n dz">IVA</th><th class="n">Total</th><th class="n">Cobrado</th><th class="n">Saldo</th><th>Estado</th></tr></thead><tbody>${filas}</tbody></table>`
        : '<div class="c2-empty">Todavía no hay facturas.<br><small>Se arman en la pestaña Operaciones: tildá las operaciones y tocá 🧾 Facturar a John Deere.</small></div>'}
        </div>
      </div>`;
  }
  // anular una factura de John Deere entera (todas sus operaciones; solo si no tiene cobros)
  C2.jdAnularFac = function (id) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const x = C2.socCalc(s); if (!x.facturada) return;
    const g = jdFacs().find(f => String(f.numero).trim().toLowerCase() === String(x.fac.numero).trim().toLowerCase()); if (!g) return;
    if (g.movs.length) { toast('La factura tiene cobros: anulalos primero', 'warn'); return; }
    if (C2.mesCerrado(g.fecha)) { toast(msgCerrado(g.fecha), 'warn'); return; }
    C2.modal('Anular factura ' + esc(g.numero), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">Las ${g.ops.length} operaciones de esta factura vuelven a quedar <b>sin facturar</b>. Queda registrado en el historial.</div>
      <label class="c2m-l">Motivo (obligatorio)<input type="text" id="c2ja-mot" placeholder="Ej.: número mal cargado"></label>`,
      `<button class="c2-btn" style="background:var(--c2-neg);border-color:var(--c2-neg);color:#fff" onclick="C2.jdConfirmarAnular('${esc(id)}')">Anular</button>`);
  };
  C2.jdConfirmarAnular = async function (id) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const x = C2.socCalc(s), mot = String(val('c2ja-mot') || '').trim();
    if (mot.length < 3) return mErr('Escribí el motivo');
    const g = jdFacs().find(f => String(f.numero).trim().toLowerCase() === String(x.fac.numero).trim().toLowerCase());
    if (!g) return mErr('No se encontró la factura');
    if (g.movs.length) return mErr('La factura tiene cobros: anulalos primero');
    bloquear(true); mErr('');
    const res = await SB.from('c2_soc_liq').update({ fac_numero: null, fac_fecha: null, iva: null, actualizado_por: quien(), updated_at: new Date().toISOString() }).in('sociedad_id', g.ops.map(o => String(o.s.id)));
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') g.ops.forEach(o => registrarHistorial('sociedades', o.s.id, [{ campo: 'contabilidad · factura anulada', ant: g.numero + ' · ' + g.fecha, nuevo: 'motivo: ' + mot }]));
    C2.cerrarModal(); C2.jdFacK = null; toast('Factura anulada', 'ok');
    await cargarSociedades(); C2.render();
  };

  // ── v3.9.170: John Deere: varias operaciones en una misma factura ──
  C2.socSel = {};
  C2.jdFacturar = function () {
    if (!C2.puedeEscribir()) return;
    const tod = C2.soc.socs.filter(s => C2.socSel[s.id]).map(C2.socCalc).filter(x => x.estado === 'sin');
    const sinH = tod.filter(x => !(x.honorario > 0));
    if (sinH.length) { toast(sinH.length + ' de las tildadas no tiene' + (sinH.length > 1 ? 'n' : '') + ' honorario: cargá la tarifa en Tarifas o el honorario en la operación', 'warn'); return; }
    const xs = tod;
    if (!xs.length) { toast('Tildá al menos una operación', 'warn'); return; }
    const sinP = [...new Set(xs.flatMap(x => (x.fm.cant && x.fm.sinCobro ? [x.fm.prod] : []).concat(x.foSinCobro)))];
    if (sinP.length) { toast('Falta el precio John Deere de ' + sinP.join(', ') + ' en Contabilidad → Formularios', 'warn'); return; }
    const t = xs.reduce((a, x) => ({ h: a.h + x.honorario, i: a.i + x.iva, f: a.f + x.formCobro, r: a.r + x.reint, c: a.c + x.total }), { h: 0, i: 0, f: 0, r: 0, c: 0 });
    C2.modal('🧾 Facturar a John Deere', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">N° de factura<input type="text" id="c2jf-n" placeholder="Ej.: 0001-00001234"></label>
        <label class="c2m-l">Fecha de la factura<input type="date" id="c2jf-f" value="${hoy()}" max="${hoy()}"></label>
      </div>
      <table class="c2-t" style="margin-top:12px"><thead><tr><th>Operación</th><th class="n">Honorario</th><th class="n">IVA</th><th class="n">Formularios</th><th class="n">Gastos</th><th class="n">Total</th></tr></thead><tbody>
        ${xs.map(x => `<tr><td>${esc(x.s.nombre_sociedad || '—')}${x.s.nro_tramite ? ' · ' + esc(x.s.nro_tramite) : ''}</td><td class="n">${$c(x.honorario)}</td><td class="n">${$c(x.iva)}</td><td class="n">${x.formCobro ? $c(x.formCobro) + `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(x.formTxt)}</div>` : ''}</td><td class="n">${x.reint ? $c(x.reint) + `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${SOC_GASTOS.filter(([k]) => x.g[k].cobra && x.g[k].cobroM).map(([k, n]) => gNomL(x.l, k, n)).join(', ')}</div>` : ''}</td><td class="n">${$c(x.total)}</td></tr>`).join('')}
        <tr class="tot"><td>Total de la factura</td><td class="n">${$c(t.h)}</td><td class="n">${$c(t.i)}</td><td class="n">${t.f ? $c(t.f) : ''}</td><td class="n">${t.r ? $c(t.r) : ''}</td><td class="n">${$c(t.c)}</td></tr></tbody></table>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Al facturar quedan fijos el honorario, el IVA, los formularios y los gastos que se le cobran de cada operación. La ganancia cuenta en el mes de la fecha de la factura.</div>`,
      `<button class="c2-btn pri" onclick="C2.jdConfirmarFactura()">Facturar</button>`);
  };
  C2.jdConfirmarFactura = async function () {
    if (!C2.puedeEscribir()) return;
    const xs = C2.soc.socs.filter(s => C2.socSel[s.id]).map(C2.socCalc).filter(x => x.estado === 'sin' && x.honorario > 0);
    const numero = String(val('c2jf-n') || '').trim(), fecha = val('c2jf-f');
    if (!xs.length) return mErr('No hay operaciones para facturar');
    if (!numero) return mErr('Poné el número de factura');
    if (!fecha) return mErr('Poné la fecha');
    if (fecha > hoy()) return mErr('La fecha no puede ser futura');
    if (C2.mesCerrado(fecha)) return mErr(msgCerrado(fecha));
    const ids = new Set(xs.map(x => String(x.s.id)));
    if (Object.values(C2.soc.liq).some(l => l.fac_numero && !ids.has(String(l.sociedad_id)) && String(l.fac_numero).trim().toLowerCase() === numero.toLowerCase())) return mErr('Ya hay otra factura con ese número');
    bloquear(true); mErr('');
    const rows = xs.map(x => ({ sociedad_id: String(x.s.id), honorario: x.honorario, iva: x.iva, form_cobro: x.formCobro || null, reint_cobro: x.reint || null, fac_numero: numero, fac_fecha: fecha, actualizado_por: quien(), updated_at: new Date().toISOString() }));
    const res = await SB.from('c2_soc_liq').upsert(rows, { onConflict: 'sociedad_id' });
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') xs.forEach(x => registrarHistorial('sociedades', x.s.id, [{ campo: 'contabilidad · factura', ant: null, nuevo: numero + ' · ' + x.total }]));
    C2.socSel = {}; C2.cerrarModal(); toast('Factura ' + numero + ' cargada (' + xs.length + ' operaci' + (xs.length !== 1 ? 'ones' : 'ón') + ') ✓', 'ok');
    await cargarSociedades(); C2.render();
  };
  // 💰 Pagado desde la lista: si la factura tiene varias operaciones (John Deere), se cobra la factura entera
  C2.socPagado = function (id) {
    const s = socDe(id); if (!s) return;
    const x = C2.socCalc(s); if (!x.facturada) return;
    const grupo = C2.soc.socs.filter(o => socTipo(o) === socTipo(s)).map(C2.socCalc).filter(o => o.facturada && o.saldo >= 0.5 && String(o.fac.numero).trim().toLowerCase() === String(x.fac.numero).trim().toLowerCase());
    if (grupo.length <= 1) return C2.socCobrar(id);
    const tot = grupo.reduce((a, o) => a + o.saldo, 0);
    C2.modal('💰 Pagado · factura ' + esc(x.fac.numero), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">La factura tiene ${grupo.length} operaciones · saldo <b>${$c(tot)}</b>. Se registra un cobro en Caja por cada operación.</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Fecha<input type="date" id="c2sg-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Cuenta<select id="c2sg-c">${optCuentas('')}</select></label>
      </div>
      <table class="c2-t" style="margin-top:10px"><tbody>${grupo.map(o => `<tr><td>${esc(o.s.nombre_sociedad || '—')}</td><td class="n">${$c(o.saldo)}</td></tr>`).join('')}<tr class="tot"><td>Total</td><td class="n">${$c(tot)}</td></tr></tbody></table>
      ${retBloque('c2sg', tot, '')}`,
      `<button class="c2-btn pri" onclick="C2.socConfirmarPagado('${esc(s.id)}')">Registrar cobro</button>`);
  };
  C2.socConfirmarPagado = async function (id) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const x = C2.socCalc(s), fecha = val('c2sg-f'), cta = val('c2sg-c');
    const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    const grupo = C2.soc.socs.filter(o => socTipo(o) === socTipo(s)).map(C2.socCalc).filter(o => o.facturada && o.saldo >= 0.5 && String(o.fac.numero).trim().toLowerCase() === String(x.fac.numero).trim().toLowerCase());
    if (!grupo.length) return mErr('No queda saldo por cobrar');
    const R = retLeer('c2sg'), ce = retChequeo(R); if (ce) return mErr(ce);   // v3.9.204: retenciones, repartidas entre las operaciones
    const totG = r2(grupo.reduce((a, o) => a + o.saldo, 0)); if (R.tot > totG + 0.5) return mErr('Las retenciones superan el saldo de la factura (' + $c(totG) + ')');
    const rep = retRepartir(R.rows, grupo.map(o => o.saldo)), allR = [];
    grupo.forEach((o, i) => rep[i].forEach(r => allR.push(Object.assign({}, r, { soc_id: String(o.s.id) }))));
    const neto = grupo.map((o, i) => r2(o.saldo - rep[i].reduce((a, r) => a + r.monto, 0)));
    bloquear(true); mErr('');
    const er = await retGuardar(allR, fecha, {}, 'Retención · factura ' + x.fac.numero + ' · ' + (socTipo(s) === 'johndeere' ? 'John Deere' : (s.nombre_sociedad || 'Sociedades')));
    if (er) { bloquear(false); return mErr('Error: ' + errTxt(er)); }
    const filasC = grupo.map((o, i) => ({ fecha, tipo: 'ingreso', cuenta_id: Number(cta), monto: neto[i], detalle: 'Cobro factura ' + o.fac.numero + ' · ' + (o.s.nombre_sociedad || ''), creado_por: quien(), soc_id: String(o.s.id) })).filter(m => m.monto >= 0.01);
    if (filasC.length) { const res = await SB.from('c2_movimientos').insert(filasC);
      if (res.error) { bloquear(false); await cargarRet(); return mErr('Error: ' + errTxt(res.error)); } }
    if (typeof registrarHistorial === 'function') grupo.forEach((o, i) => registrarHistorial('sociedades', o.s.id, [{ campo: 'contabilidad · cobro', ant: null, nuevo: neto[i] + ' · ' + ((cuenta(cta) || {}).nombre || '') + (rep[i].length ? ' · retenciones ' + r2(rep[i].reduce((a, r) => a + r.monto, 0)) : '') }]));
    C2.cerrarModal(); toast('Cobro registrado en Caja ✓', 'ok');
    await cargarCaja(); C2.render();
  };

  // ── cobrar la factura (ingreso en Caja; puede ser en partes) ──
  C2.socCobrar = function (id) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const x = C2.socCalc(s);
    C2.modal('💰 Cobro factura ' + esc(x.fac.numero), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">${esc(s.nombre_sociedad || '')} · total ${$c(x.total)} · saldo <b>${$c(x.saldo)}</b></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Monto cobrado<input type="text" inputmode="decimal" id="c2sc-m" value="${fmtIn(x.saldo)}"></label>
        <label class="c2m-l">Fecha<input type="date" id="c2sc-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Cuenta<select id="c2sc-c">${optCuentas('')}</select></label>
        <label class="c2m-l">Detalle<input type="text" id="c2sc-d" value="${esc('Cobro factura ' + x.fac.numero + ' · ' + (s.nombre_sociedad || ''))}"></label>
      </div>${retBloque('c2sc', x.saldo, 'c2sc-m')}`,
      `<button class="c2-btn pri" onclick="C2.socConfirmarCobro('${esc(s.id)}')">Registrar cobro</button>`);
  };
  C2.socConfirmarCobro = async function (id) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const x = C2.socCalc(s);
    const monto = numIn(val('c2sc-m')) || 0, fecha = val('c2sc-f'), cta = val('c2sc-c');
    const R = retLeer('c2sc'), ce = retChequeo(R); if (ce) return mErr(ce);   // v3.9.204: retenciones
    if (monto < 0 || (!(monto > 0) && !R.tot)) return mErr('El monto tiene que ser mayor a cero');
    if (monto + R.tot > x.saldo + 0.5) return mErr('Lo cobrado más las retenciones supera el saldo de la factura (' + $c(x.saldo) + ')');
    const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    bloquear(true); mErr('');
    const er = await retGuardar(R.rows, fecha, { soc_id: String(s.id) }, 'Retención · factura ' + x.fac.numero + ' · ' + (s.nombre_sociedad || ''));
    if (er) { bloquear(false); return mErr('Error: ' + errTxt(er)); }
    if (monto > 0) { const res = await SB.from('c2_movimientos').insert({ fecha, tipo: 'ingreso', cuenta_id: Number(cta), monto, detalle: String(val('c2sc-d') || '').trim() || null, creado_por: quien(), soc_id: String(s.id) });
      if (res.error) { bloquear(false); await cargarRet(); return mErr('Error: ' + errTxt(res.error)); } }
    if (typeof registrarHistorial === 'function') registrarHistorial('sociedades', s.id, [{ campo: 'contabilidad · cobro', ant: null, nuevo: monto + ' · ' + ((cuenta(cta) || {}).nombre || '') }]);
    C2.cerrarModal(); toast('Cobro registrado en Caja ✓', 'ok');
    await cargarCaja(); C2.render();
  };

  // ── anular la factura (solo si no tiene cobros) ──
  C2.socAnularFac = function (id) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const x = C2.socCalc(s);
    if (!x.facturada) return;
    if (C2.mesCerrado(x.fac.fecha)) { toast(msgCerrado(x.fac.fecha), 'warn'); return; }
    if (x.cobros.length) { toast('La factura tiene cobros: anulalos primero', 'warn'); return; }
    C2.modal('Anular factura ' + esc(x.fac.numero), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">La operación vuelve a quedar <b>sin facturar</b> y se puede corregir el honorario. Queda registrado en el historial.</div>
      <label class="c2m-l">Motivo (obligatorio)<input type="text" id="c2sa-mot" placeholder="Ej.: número mal cargado"></label>`,
      `<button class="c2-btn" style="background:var(--c2-neg);border-color:var(--c2-neg);color:#fff" onclick="C2.socConfirmarAnularFac('${esc(s.id)}')">Anular</button>`);
  };
  C2.socConfirmarAnularFac = async function (id) {
    if (!C2.puedeEscribir()) return;
    const s = socDe(id); if (!s) return;
    const x = C2.socCalc(s);
    const mot = String(val('c2sa-mot') || '').trim();
    if (mot.length < 3) return mErr('Escribí el motivo');
    if (x.cobros.length) return mErr('La factura tiene cobros: anulalos primero');
    bloquear(true); mErr('');
    const res = await SB.from('c2_soc_liq').update({ fac_numero: null, fac_fecha: null, iva: null, actualizado_por: quien(), updated_at: new Date().toISOString() }).eq('sociedad_id', String(s.id));
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('sociedades', s.id, [{ campo: 'contabilidad · factura anulada', ant: x.fac.numero + ' · ' + x.fac.fecha, nuevo: 'motivo: ' + mot }]);
    C2.cerrarModal(); toast('Factura anulada', 'ok');
    await cargarSociedades(); C2.render();
  };

  // ── configuración: IVA y desde cuándo se toman las operaciones ──
  function vistaSocConfig(w) {
    const T = C2.soc.cfg;
    return `<div class="c2-card" style="max-width:680px">
      <h3>Configuración de Sociedades</h3>
      <div class="c2-sub">El honorario se carga a mano en cada operación; acá va el IVA que se le suma (es el mismo para Sociedades y John Deere) y desde qué fecha de carga entran las operaciones a Contabilidad.<br>Cambiar el IVA afecta solo a las operaciones que todavía no se facturaron.</div>
      <table class="c2-t" style="margin-top:10px"><tbody>
        <tr><td style="font-weight:700">IVA sobre el honorario</td><td class="n">${w ? `<input type="text" inputmode="decimal" id="c2sx-iva" value="${String(T.iva ?? '').replace('.', ',')}" placeholder="21" style="max-width:120px;text-align:right;border:1.5px solid var(--line);border-radius:8px;padding:6px 9px"> %` : String(T.iva).replace('.', ',') + ' %'}</td></tr>
        <tr><td style="font-weight:700">Tomar operaciones cargadas desde</td><td class="n">${w ? `<input type="date" id="c2sx-desde" value="${esc(socDesdeM())}" style="border:1.5px solid var(--line);border-radius:8px;padding:6px 9px">` : fD(socDesdeM())}</td></tr>
      </tbody></table>
      ${C2.socModo === 'johndeere' ? `<h3 style="margin-top:18px">Honorario por tipo de trámite</h3>
      <div class="c2-sub">Sin IVA. Se usa solo en las operaciones que no tienen el honorario cargado a mano; al facturar queda fijo. Cambiarlo afecta solo a las que todavía no se facturaron.</div>
      <table class="c2-t" style="margin-top:10px"><tbody>${JD_TR.map(([k, n]) => `<tr><td style="font-weight:700">${esc(n)}</td><td class="n">${w ? `<input type="text" inputmode="decimal" id="c2sx-jd-${k}" value="${jdTarifa(k) ? fmtIn(jdTarifa(k)) : ''}" placeholder="$ 0" style="max-width:140px;text-align:right;border:1.5px solid var(--line);border-radius:8px;padding:6px 9px">` : (jdTarifa(k) ? $c(jdTarifa(k)) : '—')}</td></tr>`).join('')}</tbody></table>` : ''}
      ${C2.socModo === 'johndeere' ? `<h3 style="margin-top:18px">Gastos que se le cobran a John Deere</h3>
      <div class="c2-sub">Los tildados vienen marcados de entrada en cada operación nueva (en cada una se pueden cambiar). Se suman a la factura sin IVA; los demás quedan solo como gasto nuestro.</div>
      <div style="display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:10px">${SOC_GASTOS.map(([k, n]) => `<label style="display:flex;align-items:center;gap:6px;font-weight:700;cursor:pointer"><input type="checkbox" id="c2sx-cb-${k}"${jdCobraDef()[k] ? ' checked' : ''}${w ? '' : ' disabled'}> ${n}</label>`).join('')}</div>` : ''}
      ${w ? '<div style="margin-top:12px"><button class="c2-btn pri" onclick="C2.socGuardarConfig()">Guardar</button></div>' : ''}
    </div>`;
  }
  C2.socGuardarConfig = async function () {
    if (!C2.puedeEscribir()) return;
    const t = String(val('c2sx-iva') || '').trim(), iva = t ? numIn(t) : 0, desde = val('c2sx-desde') || '';
    if (iva === null || iva < 0 || iva > 100) { toast('El IVA no es válido', 'warn'); return; }
    if (!desde) { toast('Poné desde qué fecha se toman las operaciones', 'warn'); return; }
    const ahora = new Date().toISOString();
    const kd = C2.socModo === 'johndeere' ? 'jd_desde' : 'desde';   // v3.9.138
    const rows = [{ clave: 'iva', valor: String(iva), actualizado_por: quien(), updated_at: ahora }, { clave: kd, valor: desde, actualizado_por: quien(), updated_at: ahora }];
    const cambios = [];
    if (Math.abs((C2.soc.cfg.iva || 0) - iva) > 0.004) cambios.push({ campo: 'IVA sociedades', ant: C2.soc.cfg.iva, nuevo: iva });
    if (socDesdeM() !== desde) cambios.push({ campo: (kd === 'jd_desde' ? 'John Deere' : 'Sociedades') + ' desde', ant: socDesdeM(), nuevo: desde });
    if (C2.socModo === 'johndeere') for (const [k, n] of JD_TR) {   // v3.9.163: tarifas por tipo de trámite
      const t = String(val('c2sx-jd-' + k) || '').trim(), v = t ? numIn(t) : 0;
      if (v === null || v < 0) { toast('El honorario de ' + n + ' no es válido', 'warn'); return; }
      if (Math.abs(jdTarifa(k) - v) > 0.004) { cambios.push({ campo: 'Honorario JD ' + n, ant: jdTarifa(k) || null, nuevo: v || null }); rows.push({ clave: 'jd_hon_' + k, valor: v ? String(v) : '', actualizado_por: quien(), updated_at: ahora }); }
    }
    if (C2.socModo === 'johndeere' && document.getElementById('c2sx-cb-gestor')) {   // v3.9.182: gastos que se le cobran (de entrada)
      const nv = SOC_GASTOS.filter(([k]) => document.getElementById('c2sx-cb-' + k).checked).map(([k]) => k).join(','), av = String(C2.soc.cfg.jd_cobra || '');
      if (nv !== av) { cambios.push({ campo: 'Gastos que se le cobran a JD', ant: av || null, nuevo: nv || 'ninguno' }); rows.push({ clave: 'jd_cobra', valor: nv, actualizado_por: quien(), updated_at: ahora }); }
    }
    if (!cambios.length) { toast('No hay cambios', 'ok'); return; }
    const res = await SB.from('c2_soc_config').upsert(rows, { onConflict: 'clave' });
    if (res.error) { toast('Error: ' + errTxt(res.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_soc_config', 'config', cambios);
    toast('Configuración guardada ✓', 'ok');
    await cargarSociedades(); C2.render();
  };

  // ── para el Resumen del mes: operaciones facturadas en el mes ──
  // v3.9.197: una operación es ganancia cuando está COBRADA (fecha del último cobro de la factura), igual que Banco
  const socFechaCobro = x => x.estado === 'cobrada' && x.cobros.length ? String(x.cobros[x.cobros.length - 1].fecha) : null;
  function sociedadesMes(ym, tipo) {
    const SO = { n: 0, cobro: 0, iva: 0, gastos: 0, resultado: 0 };
    if (!C2.soc.ok) return SO;
    C2.soc.socs.filter(s => socTipo(s) === (tipo || 'sociedad')).map(C2.socCalc).filter(x => String(socFechaCobro(x) || '').slice(0, 7) === ym).forEach(x => { SO.n++; SO.cobro += x.total; SO.iva += x.iva; SO.gastos += x.gastos; });
    SO.resultado = SO.cobro - SO.iva - SO.gastos;   // v3.9.183/184: sin IVA
    return SO;
  }


  // ══════════════════════════════════════════════════════════════
  // v3.9.138 — JOHN DEERE en Contabilidad
  // Usa las mismas pantallas que Sociedades (tabla sociedades con tipo = 'johndeere'), pero se le factura a JOHN DEERE.
  // "Desde" propio (c2_soc_config 'jd_desde'); el IVA es el mismo de Sociedades.
  // ══════════════════════════════════════════════════════════════
  const JD_TXT = [
    [/← Sociedades/g, '← John Deere'],
    [/<div class="c2-h1">Sociedades<\/div>/g, '<div class="c2-h1">John Deere</div>'],
    [/se le factura al cliente/g, 'se le factura a John Deere'],
    [/se cargan en Sociedades/g, 'se cargan en John Deere'],
    [/Facturar al cliente/g, 'Facturar a John Deere'],
    [/Facturada al cliente/g, 'Facturada a John Deere'],
    [/Cuánto paga el cliente/g, 'Cuánto paga John Deere'],
    [/Total al cliente/g, 'Total a John Deere'],
    [/Total cliente/g, 'Total John Deere'],
    [/se le cobra al cliente/g, 'se le cobra a John Deere'],
    [/facturarla al cliente/g, 'facturarla a John Deere'],
    [/Configuración de Sociedades/g, 'Configuración de John Deere'],
    [/operaciones de Sociedades/g, 'operaciones de John Deere'],
    [/🔍 Sociedad, CUIT/g, '🔍 Cliente, CUIT'],
    [/<th>Sociedad<\/th>/g, '<th>Cliente</th>'],
    [/Cobro factura /g, 'Cobro factura John Deere ']
  ];
  const jdTxt = h => JD_TXT.reduce((s, [a, b]) => s.replace(a, b), String(h || ''));
  C2._jdModal = (t, h, b) => C2.seccion === 'johndeere' ? [jdTxt(t), jdTxt(h), jdTxt(b)] : [t, h, b];

  // ══════════════════════════════════════════════════════════════
  // v3.9.138 — ACUERDOS DE DEUDAS VIEJAS
  // Cada acuerdo: acreedor, total y cuotas con vencimiento (c2_acuerdos + c2_acuerdo_cuotas).
  // Pagar una cuota = egreso en Caja y bancos (c2_movimientos.acuerdo_cuota_id).
  // No cuenta como gasto del mes (es deuda vieja): no entra en el Resultado del mes.
  // ══════════════════════════════════════════════════════════════
  C2.acu = { ok: false, err: null, acs: [], cuotas: [] };
  C2.acuId = null; C2.acuF = { q: '', estado: 'activos' };
  async function cargarAcuerdos() {
    const k = C2.acu;
    try {
      const [a, c] = await Promise.all([
        _sbAll(() => SB.from('c2_acuerdos').select('*').order('id')),
        _sbAll(() => SB.from('c2_acuerdo_cuotas').select('*').order('acuerdo_id').order('nro'))
      ]);
      const e = a.error || c.error; if (e) throw e;
      if (C2.caja.movs.length && !('acuerdo_cuota_id' in C2.caja.movs[0])) throw new Error('Could not find acuerdo_cuota_id');
      k.acs = a.data || []; k.cuotas = c.data || []; k.ok = true; k.err = null;
    } catch (e) {
      const m = String(e.message || e);
      k.ok = false; k.err = /does not exist|relation|schema cache|Could not find/i.test(m) ? 'faltaSQL' : m;
      console.warn('C2 acuerdos:', m);
    }
  }
  const acuDe = id => C2.acu.acs.find(a => String(a.id) === String(id));
  const acuCuota = id => C2.acu.cuotas.find(q => String(q.id) === String(id));
  function acuCuotaCalc(q) {
    const pagos = C2.caja.movs.filter(m => !m.anulado && m.tipo === 'egreso' && m.acuerdo_cuota_id && String(m.acuerdo_cuota_id) === String(q.id)).sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    const monto = num(q.monto) || 0, sinCaja = !!q.pagada_sin_caja;   // v3.9.158: pago viejo, marcado como pagado sin movimiento en Caja
    const pagado = sinCaja ? monto : r2(pagos.reduce((s, m) => s + (num(m.monto) || 0), 0)), saldo = r2(monto - pagado);
    const pagada = saldo < 0.5, vencida = !pagada && String(q.vence) < hoy();
    return { q, monto, pagos, pagado, saldo: Math.max(saldo, 0), pagada, vencida, sinCaja, estado: pagada ? 'pagada' : vencida ? 'vencida' : pagado > 0 ? 'parcial' : 'pendiente' };
  }
  C2.acuCalc = function (a) {
    const cs = C2.acu.cuotas.filter(q => String(q.acuerdo_id) === String(a.id)).sort((x, y) => x.nro - y.nro).map(acuCuotaCalc);
    const total = num(a.total) || cs.reduce((s, c) => s + c.monto, 0);
    const pagado = r2(cs.reduce((s, c) => s + c.pagado, 0)), saldo = r2(cs.reduce((s, c) => s + c.saldo, 0));
    const venc = cs.filter(c => c.vencida), prox = cs.find(c => !c.pagada) || null;
    const estado = a.cancelado ? 'baja' : saldo < 0.5 ? 'pagado' : venc.length ? 'atrasado' : 'aldia';
    return { a, cs, total, pagado, saldo, venc, vencido: r2(venc.reduce((s, c) => s + c.saldo, 0)), prox, nPag: cs.filter(c => c.pagada).length, estado };
  };
  const ACU_EST = { aldia: ['bl', 'Al día'], atrasado: ['re', 'Con cuotas vencidas'], pagado: ['gr', 'Pagado'], baja: ['gy', 'Dado de baja'] };
  const acuBadge = x => `<span class="c2-b ${ACU_EST[x.estado][0]}">${ACU_EST[x.estado][1]}</span>`;
  const cuoBadge = c => c.sinCaja ? `<span class="c2-b gr" title="${esc(c.q.pagada_sin_caja_obs || 'Pago viejo, sin movimiento en Caja')}">Pagada · pago viejo (sin Caja)</span>` : c.pagada ? `<span class="c2-b gr">Pagada ${c.pagos.length ? fD(c.pagos[c.pagos.length - 1].fecha) : ''}</span>` : c.vencida ? `<span class="c2-b re">Vencida ${dias(c.q.vence)} d</span>` : c.pagado > 0 ? `<span class="c2-b am">Parcial · falta ${$c(c.saldo)}</span>` : '<span class="c2-b gy">Pendiente</span>';
  C2.acuAbrir = function (id) { C2.acuId = id; C2.render(); try { document.getElementById('v-contabilidad2').scrollIntoView({ block: 'start' }); } catch (e) {} };

  function vistaAcuerdos() {
    const k = C2.acu, w = C2.puedeEscribir() && C2.caja.ok;
    const head = `${kicker()}<div class="c2-h1">Acuerdos de deudas</div>
      <div class="c2-sub">Acuerdos de pago de deudas viejas de la empresa: acreedor, total y cuotas con vencimiento. Cada pago de cuota sale de Caja y bancos. No cuenta como gasto del mes (es deuda vieja).${C2.puedeEscribir() ? '' : SOLO_LECT}</div>`;
    if (C2.caja.err) return head + avisoCarga('Caja y bancos', C2.caja.err);
    if (k.err === 'faltaSQL') return head + avisoSQL('los Acuerdos', 'contab_138.sql');
    if (k.err) return head + avisoCarga('los Acuerdos', k.err);
    if (!k.ok) return head + '<div class="c2-card c2-empty" style="margin-top:16px">⏳ Cargando acuerdos…</div>';
    if (C2.acuId) return vistaAcuerdo(C2.acuId, w);
    const xs = k.acs.map(C2.acuCalc), act = xs.filter(x => x.estado !== 'baja');
    const mes = hoy().slice(0, 7), f = C2.acuF;
    const cuotasAll = act.flatMap(x => x.cs.map(c => ({ x, c })));
    const venceMes = cuotasAll.filter(o => !o.c.pagada && !o.c.vencida && String(o.c.q.vence).slice(0, 7) === mes);
    const pagMes = C2.caja.movs.filter(m => !m.anulado && m.acuerdo_cuota_id && String(m.fecha).slice(0, 7) === mes).reduce((s, m) => s + (num(m.monto) || 0), 0);
    const lista = xs.filter(x => (f.estado === 'activos' ? x.estado === 'aldia' || x.estado === 'atrasado' : !f.estado || x.estado === f.estado)
      && (!f.q || [x.a.acreedor, x.a.concepto, x.a.obs].join(' ').toLowerCase().includes(f.q.toLowerCase())))
      .sort((a, b) => (b.estado === 'atrasado') - (a.estado === 'atrasado') || String((a.prox || { q: {} }).q.vence || '9').localeCompare(String((b.prox || { q: {} }).q.vence || '9')));
    const prox = cuotasAll.filter(o => !o.c.pagada).sort((a, b) => String(a.c.q.vence).localeCompare(String(b.c.q.vence))).slice(0, 12);
    const btnPagar = (o, txt) => w ? `<button class="c2-btn pri" style="padding:3px 10px;font-size:var(--c2-fs-sm)" onclick="event.stopPropagation();C2.acuPagar(${o.c.q.id})">${txt || 'Pagar'}</button>` : '';
    const filas = lista.map(x => `<tr class="click" onclick="C2.acuAbrir(${x.a.id})">
        <td style="font-weight:700">${esc(x.a.acreedor)}${x.a.concepto ? `<div class="c2-f" style="font-size:var(--c2-fs-xs);font-weight:400">${esc(x.a.concepto)}</div>` : ''}</td>
        <td style="white-space:nowrap">${fD(x.a.fecha)}</td>
        <td class="n">${x.nPag}/${x.cs.length}</td>
        <td class="n">${$c(x.total)}</td>
        <td class="n pos">${$c(x.pagado)}</td>
        <td class="n" style="font-weight:700">${$c(x.saldo)}</td>
        <td style="white-space:nowrap">${x.prox ? `${fD(x.prox.q.vence)} · ${$c(x.prox.saldo)}` : '—'}</td>
        <td>${acuBadge(x)}${x.vencido >= 0.5 ? ` <span class="c2-b re">vencido ${$c(x.vencido)}</span>` : ''}</td>
      </tr>`).join('');
    const kp = (l, v, cls, sub, fe) => `<div class="c2-kpi${fe !== undefined ? ' c2-kpi-click' + (f.estado === fe ? ' on' : '') : ''}"${fe !== undefined ? ` onclick="C2.acuF.estado='${f.estado === fe ? 'activos' : fe}';C2.render()"` : ''}><div class="l">${l}</div><div class="v ${cls || ''}">${v}</div>${sub ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${sub}</div>` : ''}</div>`;
    return head + `
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        ${kp('Deuda pendiente', $c(act.reduce((s, x) => s + x.saldo, 0)), 'neg', act.filter(x => x.saldo >= 0.5).length + ' acuerdos activos')}
        ${kp('Cuotas vencidas sin pagar', $c(act.reduce((s, x) => s + x.vencido, 0)), act.some(x => x.vencido >= 0.5) ? 'neg' : '', act.reduce((s, x) => s + x.venc.length, 0) + ' cuotas', 'atrasado')}
        ${kp('Vence este mes', $c(venceMes.reduce((s, o) => s + o.c.saldo, 0)), '', venceMes.length + ' cuota' + (venceMes.length !== 1 ? 's' : ''))}
        ${kp('Pagado este mes', $c(pagMes), 'pos', 'sale de Caja y bancos')}
      </div>
      ${w ? '<div style="margin:0 0 14px"><button class="c2-btn pri" onclick="C2.acuNuevo()">➕ Nuevo acuerdo</button></div>' : ''}
      <div class="c2-grid2">
        <div class="c2-card">
          <div class="c2-fil" style="margin-top:0">
            <input id="c2-acq" placeholder="🔍 Acreedor, concepto…" value="${esc(f.q)}" oninput="C2.acuF.q=this.value;clearTimeout(C2._t);C2._t=setTimeout(()=>{C2.render();const i=document.getElementById('c2-acq');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)" style="min-width:200px">
            <select onchange="C2.acuF.estado=this.value;C2.render()">${[['activos', 'Activos'], ['atrasado', 'Con cuotas vencidas'], ['pagado', 'Pagados'], ['baja', 'Dados de baja'], ['', 'Todos']].map(([v, t]) => `<option value="${v}"${f.estado === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
          </div>
          <div style="overflow-x:auto">${lista.length ? `<table class="c2-t ancha"><thead><tr><th>Acreedor</th><th>Acuerdo</th><th class="n">Cuotas</th><th class="n">Total</th><th class="n">Pagado</th><th class="n">Falta</th><th>Próxima cuota</th><th>Estado</th></tr></thead><tbody>${filas}</tbody></table>`
            : `<div class="c2-empty">${xs.length ? 'No hay acuerdos con este filtro.' : 'Todavía no hay acuerdos cargados.' + (w ? '<br><br><button class="c2-btn pri" onclick="C2.acuNuevo()">➕ Cargar el primero</button>' : '')}</div>`}</div>
        </div>
        <div class="c2-card"><h3>Próximos vencimientos</h3><div class="c2-sub">Las cuotas sin pagar, primero las vencidas</div>
          ${prox.length ? `<table class="c2-t" style="margin-top:8px"><tbody>${prox.map(o => `<tr class="click" onclick="C2.acuAbrir(${o.x.a.id})"><td style="white-space:nowrap">${fD(o.c.q.vence)}</td><td>${esc(o.x.a.acreedor)} <span class="c2-f" style="font-size:var(--c2-fs-xs)">cuota ${o.c.q.nro}/${o.x.cs.length}</span><div>${cuoBadge(o.c)}</div></td><td class="n" style="font-weight:700">${$c(o.c.saldo)}</td><td style="text-align:right">${btnPagar(o)}</td></tr>`).join('')}</tbody></table>` : '<div class="c2-empty">✅ No hay cuotas pendientes.</div>'}
        </div>
      </div>`;
  }

  function vistaAcuerdo(id, w) {
    const a = acuDe(id);
    if (!a) return `<div class="c2-card c2-empty">No se encontró el acuerdo. <button class="c2-btn" onclick="C2.acuId=null;C2.render()">← Volver</button></div>`;
    const x = C2.acuCalc(a), cerrado = f => C2.mesCerrado(f);
    const filas = x.cs.map(c => `<tr>
        <td class="n">${c.q.nro}</td>
        <td style="white-space:nowrap">${fD(c.q.vence)}</td>
        <td class="n">${$c(c.monto)}</td>
        <td class="n pos">${c.pagado ? $c(c.pagado) : ''}</td>
        <td>${cuoBadge(c)}</td>
        <td style="text-align:right;white-space:nowrap">${w && !c.pagada && x.estado !== 'baja' ? `<button class="c2-ed" title="Cambiar vencimiento o monto" onclick="C2.acuEditarCuota(${c.q.id})">✏️</button> <button class="c2-btn pri" style="padding:3px 10px;font-size:var(--c2-fs-sm)" onclick="C2.acuPagar(${c.q.id})">💸 Pagar</button> <button class="c2-btn" style="padding:3px 10px;font-size:var(--c2-fs-sm)" title="Ya se pagó antes: queda pagada sin movimiento en Caja" onclick="C2.acuPagoViejo(${c.q.id},true)">Pago viejo</button>` : w && c.sinCaja ? `<button class="c2-ed" title="Deshacer: volver a dejarla sin pagar" onclick="C2.acuPagoViejo(${c.q.id},false)">↩</button>` : ''}</td>
      </tr>`).join('');
    const movs = x.cs.flatMap(c => c.pagos.map(m => ({ m, c }))).sort((p, q) => String(p.m.fecha).localeCompare(String(q.m.fecha)));
    const filasM = movs.map(({ m, c }) => { const ct = cuenta(m.cuenta_id); return `<tr><td style="white-space:nowrap">${fD(m.fecha)}</td><td>Cuota ${c.q.nro}${m.detalle ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(m.detalle)}</div>` : ''}</td><td>${esc(ct ? ct.nombre : '—')}</td><td class="n neg">−${$c(num(m.monto))}</td>
      <td style="text-align:right">${w && !cerrado(m.fecha) ? `<button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" onclick="C2.abrirAnular('${m.id}')">Anular</button>` : ''}</td></tr>`; }).join('');
    return `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div>
          <div class="c2-kick"><a href="#" onclick="C2.acuId=null;C2.render();return false" style="color:inherit">← Acuerdos de deudas</a></div>
          <div class="c2-h1">${esc(a.acreedor)}</div>
          <div class="c2-sub">${a.concepto ? esc(a.concepto) + ' · ' : ''}Acuerdo del ${fD(a.fecha)} · ${x.cs.length} cuota${x.cs.length !== 1 ? 's' : ''}${a.creado_por ? ' · cargó ' + esc(a.creado_por) : ''}</div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">${acuBadge(x)}${x.vencido >= 0.5 ? `<span class="c2-b re">Vencido ${$c(x.vencido)}</span>` : ''}</div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">${w ? `<button class="c2-btn" onclick="C2.acuEditar(${a.id})">✏️ Editar</button><button class="c2-btn" onclick="C2.acuMontos(${a.id})">💲 Modificar montos</button>${x.estado === 'baja' ? `<button class="c2-btn" onclick="C2.acuBaja(${a.id},false)">↩️ Reactivar</button>` : x.saldo >= 0.5 ? `<button class="c2-btn" onclick="C2.acuBaja(${a.id},true)">Dar de baja</button>` : ''}${!x.pagado ? `<button class="c2-btn" style="color:var(--c2-neg);border-color:var(--c2-neg-line)" onclick="C2.acuBorrar(${a.id})">🗑 Borrar</button>` : ''}` : ''}</div>
      </div>
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin-top:14px">
        <div class="c2-kpi"><div class="l">Total del acuerdo</div><div class="v">${$c(x.total)}</div></div>
        <div class="c2-kpi"><div class="l">Pagado</div><div class="v pos">${$c(x.pagado)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${x.nPag} de ${x.cs.length} cuotas</div></div>
        <div class="c2-kpi"><div class="l">Falta pagar</div><div class="v ${x.saldo >= 0.5 ? 'neg' : ''}">${$c(x.saldo)}</div></div>
        <div class="c2-kpi"><div class="l">Próxima cuota</div><div class="v">${x.prox ? $c(x.prox.saldo) : '—'}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${x.prox ? 'vence ' + fD(x.prox.q.vence) : 'no quedan'}</div></div>
      </div>
      ${a.obs ? `<div class="c2-note" style="margin-bottom:12px">${esc(a.obs)}</div>` : ''}
      <div class="c2-grid2">
        <div class="c2-card"><h3>Cuotas</h3>
          <table class="c2-t" style="margin-top:8px"><thead><tr><th class="n">N°</th><th>Vence</th><th class="n">Monto</th><th class="n">Pagado</th><th>Estado</th><th></th></tr></thead><tbody>${filas}
            <tr class="tot"><td colspan="2">Total</td><td class="n">${$c(x.cs.reduce((s, c) => s + c.monto, 0))}</td><td class="n">${$c(x.pagado)}</td><td colspan="2"></td></tr></tbody></table>
          ${Math.abs(x.cs.reduce((s, c) => s + c.monto, 0) - x.total) >= 0.5 ? `<div class="c2-note" style="margin-top:10px;background:var(--c2-pend-bg)">Ojo: la suma de las cuotas no da el total del acuerdo (${$c(x.total)}).</div>` : ''}
        </div>
        <div class="c2-card"><h3>Pagos en Caja</h3>
          ${movs.length ? `<table class="c2-t" style="margin-top:8px"><tbody>${filasM}</tbody></table>` : '<div class="c2-sub" style="margin-top:6px">Todavía no hay pagos de este acuerdo.</div>'}
        </div>
      </div>`;
  }

  // ── alta de un acuerdo: arma las cuotas iguales, una por mes ──
  C2.acuNuevo = function () {
    if (!C2.puedeEscribir()) return;
    if (C2.acu.err === 'faltaSQL') { toast('Falta correr contab_138.sql en Supabase', 'warn'); return; }
    C2.modal('➕ Nuevo acuerdo de deuda', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l" style="grid-column:1/-1">Acreedor (a quién se le debe)<input type="text" id="c2ac-acr" placeholder="Ej.: AFIP, Rentas, proveedor…" autocomplete="off"></label>
        <label class="c2m-l" style="grid-column:1/-1">Concepto (opcional)<input type="text" id="c2ac-con" placeholder="Ej.: plan de pagos IIBB 2024"></label>
        <label class="c2m-l">Total a pagar<input type="text" inputmode="decimal" id="c2ac-tot" placeholder="$ 0" oninput="C2.acuPrev()"></label>
        <label class="c2m-l">Cantidad de cuotas<input type="number" id="c2ac-n" min="1" max="120" value="1" oninput="C2.acuPrev()"></label>
        <label class="c2m-l">Fecha del acuerdo<input type="date" id="c2ac-f" value="${hoy()}"></label>
        <label class="c2m-l">Vence la primera cuota<input type="date" id="c2ac-v1" value="${hoy()}" oninput="C2.acuPrev()"></label>
        <label class="c2m-l" style="grid-column:1/-1">Observaciones<textarea id="c2ac-obs" rows="2"></textarea></label>
      </div>
      <div id="c2ac-prev" class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Las cuotas se arman iguales y vencen una por mes. Después se puede cambiar el vencimiento o el monto de cada una.</div>`,
      `<button class="c2-btn pri" onclick="C2.acuGuardarNuevo()">Guardar</button>`);
  };
  const sumarMes = (f, n) => { const [y, m, d] = String(f).slice(0, 10).split('-').map(Number); const ult = new Date(y, m - 1 + n + 1, 0).getDate(); const x = new Date(y, m - 1 + n, Math.min(d, ult)); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const armarCuotas = (total, n, v1) => { const base = Math.floor(total / n * 100) / 100; return Array.from({ length: n }, (_, i) => ({ nro: i + 1, vence: sumarMes(v1, i), monto: i === n - 1 ? r2(total - base * (n - 1)) : base })); };
  C2.acuPrev = function () {
    const t = numIn(val('c2ac-tot')), n = Number(val('c2ac-n')) || 0, v1 = val('c2ac-v1'), e = document.getElementById('c2ac-prev');
    if (!e || !t || n < 1 || !v1) return;
    const cs = armarCuotas(t, n, v1);
    e.innerHTML = `${n} cuota${n !== 1 ? 's' : ''} de <b>${$c(cs[0].monto)}</b>${cs[n - 1].monto !== cs[0].monto ? ` (la última ${$c(cs[n - 1].monto)})` : ''} · primera ${fD(cs[0].vence)} · última ${fD(cs[n - 1].vence)}`;
  };
  C2.acuGuardarNuevo = async function () {
    if (!C2.puedeEscribir()) return;
    const acr = String(val('c2ac-acr') || '').trim(), con = String(val('c2ac-con') || '').trim(), tot = numIn(val('c2ac-tot')), n = Number(val('c2ac-n')) || 0;
    const fecha = val('c2ac-f'), v1 = val('c2ac-v1'), obs = String(val('c2ac-obs') || '').trim();
    if (acr.length < 2) return mErr('Poné a quién se le debe');
    if (!tot || tot <= 0) return mErr('El total tiene que ser mayor a cero');
    if (!Number.isInteger(n) || n < 1 || n > 120) return mErr('La cantidad de cuotas tiene que ser entre 1 y 120');
    if (!fecha || !v1) return mErr('Poné la fecha del acuerdo y el vencimiento de la primera cuota');
    bloquear(true); mErr('');
    const r = await SB.from('c2_acuerdos').insert({ acreedor: acr, concepto: con || null, total: tot, cuotas: n, fecha, obs: obs || null, creado_por: quien() }).select().single();
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    const rc = await SB.from('c2_acuerdo_cuotas').insert(armarCuotas(tot, n, v1).map(c => ({ ...c, acuerdo_id: r.data.id })));
    if (rc.error) { await SB.from('c2_acuerdos').delete().eq('id', r.data.id); bloquear(false); return mErr('Error al armar las cuotas: ' + errTxt(rc.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_acuerdos', r.data.id, [{ campo: 'acuerdo nuevo', ant: null, nuevo: acr + ' · ' + tot + ' en ' + n + ' cuotas' }]);
    C2.cerrarModal(); toast('Acuerdo guardado ✓', 'ok');
    await cargarAcuerdos(); C2.acuId = r.data.id; C2.render();
  };
  C2.acuEditar = function (id) {
    if (!C2.puedeEscribir()) return;
    const a = acuDe(id); if (!a) return;
    C2.modal('✏️ Editar acuerdo', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l" style="grid-column:1/-1">Acreedor<input type="text" id="c2ae-acr" value="${esc(a.acreedor)}"></label>
        <label class="c2m-l" style="grid-column:1/-1">Concepto<input type="text" id="c2ae-con" value="${esc(a.concepto || '')}"></label>
        <label class="c2m-l">Total del acuerdo<input type="text" inputmode="decimal" id="c2ae-tot" value="${fmtIn(num(a.total))}"></label>
        <label class="c2m-l">Fecha del acuerdo<input type="date" id="c2ae-f" value="${esc(String(a.fecha).slice(0, 10))}"></label>
        <label class="c2m-l" style="grid-column:1/-1">Observaciones<textarea id="c2ae-obs" rows="2">${esc(a.obs || '')}</textarea></label>
      </div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Las cuotas se corrigen una por una con ✏️ en la tabla de cuotas.</div>`,
      `<button class="c2-btn pri" onclick="C2.acuGuardarEdit(${a.id})">Guardar</button>`);
  };
  C2.acuGuardarEdit = async function (id) {
    const a = acuDe(id); if (!a || !C2.puedeEscribir()) return;
    const row = { acreedor: String(val('c2ae-acr') || '').trim(), concepto: String(val('c2ae-con') || '').trim() || null, total: numIn(val('c2ae-tot')), fecha: val('c2ae-f'), obs: String(val('c2ae-obs') || '').trim() || null };
    if (row.acreedor.length < 2) return mErr('Poné a quién se le debe');
    if (!row.total || row.total <= 0) return mErr('El total tiene que ser mayor a cero');
    if (!row.fecha) return mErr('Poné la fecha del acuerdo');
    const cambios = Object.keys(row).filter(k => String(a[k] ?? '') !== String(row[k] ?? '') && !(num(a[k]) !== null && num(a[k]) === num(row[k]))).map(k => ({ campo: 'acuerdo · ' + k, ant: a[k] ?? null, nuevo: row[k] }));
    if (!cambios.length) { C2.cerrarModal(); return; }
    bloquear(true); mErr('');
    const r = await SB.from('c2_acuerdos').update({ ...row, actualizado_por: quien(), updated_at: new Date().toISOString() }).eq('id', id);
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_acuerdos', id, cambios);
    C2.cerrarModal(); toast('Acuerdo modificado ✓', 'ok'); await cargarAcuerdos(); C2.render();
  };
  // v3.9.160: modificar los montos de todas las cuotas juntas (y el total del acuerdo)
  C2.acuMontos = function (id) {
    if (!C2.puedeEscribir()) return;
    const a = acuDe(id); if (!a) return;
    const x = C2.acuCalc(a);
    const filas = x.cs.map(c => `<tr><td class="n">${c.q.nro}</td><td style="white-space:nowrap">${fD(c.q.vence)}</td><td>${c.pagada ? (c.sinCaja ? 'Pago viejo' : 'Pagada') : c.pagado ? 'Parcial ' + $c(c.pagado) : 'Falta pagar'}</td>
      <td class="n"><input type="text" inputmode="decimal" class="c2am-m${c.pagada ? '' : ' pend'}" data-q="${c.q.id}" data-min="${c.sinCaja ? 0 : c.pagado}" value="${fmtIn(c.monto)}" style="width:120px;text-align:right" oninput="C2.acuMontosTot()"></td></tr>`).join('');
    C2.modal('💲 Modificar montos · ' + esc(a.acreedor), `
      <div style="display:flex;gap:8px;align-items:flex-end;flex-wrap:wrap;margin-bottom:10px">
        <label class="c2m-l" style="flex:1;min-width:180px">Mismo monto para todas las que faltan pagar<input type="text" inputmode="decimal" id="c2am-todas" placeholder="Ej: 60.000"></label>
        <button class="c2-btn" onclick="const v=document.getElementById('c2am-todas').value;document.querySelectorAll('.c2am-m.pend').forEach(i=>i.value=v);C2.acuMontosTot()">Aplicar</button>
      </div>
      <div style="max-height:46vh;overflow:auto"><table class="c2-t"><thead><tr><th class="n">N°</th><th>Vence</th><th>Estado</th><th class="n">Monto</th></tr></thead><tbody>${filas}</tbody></table></div>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px">
        <label style="display:flex;gap:6px;align-items:center;font-size:var(--c2-fs-sm)"><input type="checkbox" id="c2am-tot" checked> Que el total del acuerdo sea la suma de las cuotas</label>
        <b id="c2am-suma"></b></div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:6px">Total actual del acuerdo: ${$c(x.total)}. Una cuota con pagos en Caja no puede quedar por debajo de lo pagado.</div>`,
      `<button class="c2-btn pri" onclick="C2.acuGuardarMontos(${a.id})">Guardar</button>`);
    C2.acuMontosTot();
  };
  C2.acuMontosTot = function () {
    const t = [...document.querySelectorAll('.c2am-m')].reduce((s, i) => s + (numIn(i.value) || 0), 0), e = document.getElementById('c2am-suma');
    if (e) e.textContent = 'Suma de las cuotas: ' + $c(t);
  };
  C2.acuGuardarMontos = async function (id) {
    const a = acuDe(id); if (!a || !C2.puedeEscribir()) return;
    const ins = [...document.querySelectorAll('.c2am-m')], cambios = [];
    for (const i of ins) {
      const q = acuCuota(i.dataset.q), m = numIn(i.value);
      if (!m || m <= 0) return mErr('Cuota ' + q.nro + ': el monto tiene que ser mayor a cero');
      if (m < (num(i.dataset.min) || 0) - 0.5) return mErr('Cuota ' + q.nro + ': no puede ser menor a lo ya pagado en Caja (' + $c(num(i.dataset.min)) + ')');
      if (Math.abs(m - (num(q.monto) || 0)) >= 0.005) cambios.push({ q, m });
    }
    const suma = Math.round(ins.reduce((s, i) => s + (numIn(i.value) || 0), 0) * 100) / 100;
    const nuevoTot = document.getElementById('c2am-tot').checked && Math.abs(suma - (num(a.total) || 0)) >= 0.005 ? suma : null;
    if (!cambios.length && nuevoTot === null) { C2.cerrarModal(); return; }
    bloquear(true); mErr('');
    for (const { q, m } of cambios) {
      const r = await SB.from('c2_acuerdo_cuotas').update({ monto: m }).eq('id', q.id);
      if (r.error) { bloquear(false); return mErr('Error en la cuota ' + q.nro + ': ' + errTxt(r.error)); }
    }
    if (nuevoTot !== null) {
      const r = await SB.from('c2_acuerdos').update({ total: nuevoTot, actualizado_por: quien(), updated_at: new Date().toISOString() }).eq('id', id);
      if (r.error) { bloquear(false); return mErr('Error en el total: ' + errTxt(r.error)); }
    }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_acuerdos', id, cambios.map(({ q, m }) => ({ campo: 'cuota ' + q.nro + ' · monto', ant: num(q.monto), nuevo: m })).concat(nuevoTot !== null ? [{ campo: 'acuerdo · total', ant: num(a.total), nuevo: nuevoTot }] : []));
    C2.cerrarModal(); toast('Montos modificados ✓', 'ok'); await cargarAcuerdos(); C2.render();
  };
  C2.acuEditarCuota = function (qid) {
    if (!C2.puedeEscribir()) return;
    const q = acuCuota(qid); if (!q) return;
    const c = acuCuotaCalc(q);
    C2.modal('✏️ Cuota ' + q.nro, `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Vence<input type="date" id="c2aq-v" value="${esc(String(q.vence).slice(0, 10))}"></label>
        <label class="c2m-l">Monto<input type="text" inputmode="decimal" id="c2aq-m" value="${fmtIn(c.monto)}"></label>
      </div>
      ${c.pagado ? `<div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Ya hay pagado ${$c(c.pagado)}: el monto no puede ser menor.</div>` : ''}`,
      `<button class="c2-btn pri" onclick="C2.acuGuardarCuota(${q.id})">Guardar</button>`);
  };
  C2.acuGuardarCuota = async function (qid) {
    const q = acuCuota(qid); if (!q || !C2.puedeEscribir()) return;
    const c = acuCuotaCalc(q), v = val('c2aq-v'), m = numIn(val('c2aq-m'));
    if (!v) return mErr('Poné el vencimiento');
    if (!m || m <= 0) return mErr('El monto tiene que ser mayor a cero');
    if (m < c.pagado - 0.5) return mErr('No puede ser menor a lo ya pagado (' + $c(c.pagado) + ')');
    bloquear(true); mErr('');
    const r = await SB.from('c2_acuerdo_cuotas').update({ vence: v, monto: m }).eq('id', qid);
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_acuerdos', q.acuerdo_id, [{ campo: 'cuota ' + q.nro, ant: String(q.vence).slice(0, 10) + ' · ' + num(q.monto), nuevo: v + ' · ' + m }]);
    C2.cerrarModal(); toast('Cuota modificada ✓', 'ok'); await cargarAcuerdos(); C2.render();
  };
  // v3.9.158: marcar una cuota como PAGO VIEJO (pagada antes, no genera movimiento en Caja) o deshacerlo
  C2.acuPagoViejo = async function (qid, si) {
    if (!C2.puedeEscribir()) return;
    const q = acuCuota(qid); if (!q) return;
    const c = acuCuotaCalc(q);
    if (si && c.pagos.length) { toast('Esa cuota ya tiene pagos en Caja', 'warn'); return; }
    if (!confirm(si ? `¿Marcar la cuota ${q.nro} (${$c(c.monto)}) como pagada? Es un pago viejo: NO se crea movimiento en Caja.` : `¿Volver a dejar la cuota ${q.nro} sin pagar?`)) return;
    const upd = si ? { pagada_sin_caja: hoy(), pagada_sin_caja_obs: 'Pago viejo · marcado por ' + quien() } : { pagada_sin_caja: null, pagada_sin_caja_obs: null };
    const { error } = await SB.from('c2_acuerdo_cuotas').update(upd).eq('id', qid);
    if (error) { toast('No se guardó: ' + errTxt(error), 'er'); return; }
    Object.assign(q, upd); toast(si ? 'Cuota marcada como pagada (sin Caja) ✓' : 'Listo ✓', 'ok'); C2.render();
  };
  C2.acuPagar = function (qid) {
    if (!C2.puedeEscribir()) return;
    if (!C2.caja.ok) { toast('Caja y bancos no está disponible', 'er'); return; }
    const q = acuCuota(qid), a = q && acuDe(q.acuerdo_id); if (!a) return;
    const c = acuCuotaCalc(q);
    C2.modal('💸 Pagar cuota ' + q.nro + ' · ' + esc(a.acreedor), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">Vence ${fD(q.vence)} · falta <b>${$c(c.saldo)}</b></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Monto<input type="text" inputmode="decimal" id="c2ap-m" value="${fmtIn(c.saldo)}"></label>
        <label class="c2m-l">Fecha<input type="date" id="c2ap-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Cuenta<select id="c2ap-c">${optCuentas(C2._ultCuenta || '')}</select></label>
        <label class="c2m-l">Detalle<input type="text" id="c2ap-d" value="${esc('Acuerdo ' + a.acreedor + ' · cuota ' + q.nro)}"></label>
      </div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Queda como egreso en Caja y bancos. No suma como gasto del mes.</div>`,
      `<button class="c2-btn pri" onclick="C2.acuConfirmarPago(${q.id})">Registrar pago</button>`);
  };
  C2.acuConfirmarPago = async function (qid) {
    const q = acuCuota(qid), a = q && acuDe(q.acuerdo_id); if (!a || !C2.puedeEscribir()) return;
    const c = acuCuotaCalc(q), monto = numIn(val('c2ap-m')), fecha = val('c2ap-f'), cta = val('c2ap-c');
    if (!monto || monto <= 0) return mErr('El monto tiene que ser mayor a cero');
    if (monto > c.saldo + 0.5) return mErr('El monto supera lo que falta de la cuota (' + $c(c.saldo) + '). Si cambió, corregí la cuota con ✏️.');
    const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    bloquear(true); mErr('');
    const r = await SB.from('c2_movimientos').insert({ fecha, tipo: 'egreso', cuenta_id: Number(cta), monto, detalle: String(val('c2ap-d') || '').trim() || null, creado_por: quien(), acuerdo_cuota_id: q.id });
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_acuerdos', a.id, [{ campo: 'pago cuota ' + q.nro, ant: null, nuevo: monto + ' · ' + ((cuenta(cta) || {}).nombre || '') }]);
    C2._ultCuenta = cta; C2.cerrarModal(); toast('Pago registrado en Caja ✓', 'ok');
    await cargarCaja(); C2.render();
  };
  C2.acuBaja = async function (id, baja) {
    const a = acuDe(id); if (!a || !C2.puedeEscribir()) return;
    const r = await SB.from('c2_acuerdos').update({ cancelado: !!baja, actualizado_por: quien(), updated_at: new Date().toISOString() }).eq('id', id);
    if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_acuerdos', id, [{ campo: 'acuerdo', ant: baja ? 'activo' : 'de baja', nuevo: baja ? 'de baja' : 'activo' }]);
    toast(baja ? 'Acuerdo dado de baja' : 'Acuerdo reactivado', 'ok'); await cargarAcuerdos(); C2.render();
  };
  C2.acuBorrar = function (id) {
    const a = acuDe(id); if (!a || !C2.puedeEscribir()) return;
    if (typeof borrarOPedir === 'function' && !borrarOPedir('acuerdo', id, a.acreedor || '')) return;   // v3.9.165: solo admin borra
    C2.modal('🗑 Borrar acuerdo', `<div style="font-size:var(--c2-fs)">Se borra el acuerdo con <b>${esc(a.acreedor)}</b> y sus cuotas. Solo se puede porque todavía no tiene pagos.</div>`,
      `<button class="c2-btn" style="background:var(--c2-neg);border-color:var(--c2-neg);color:#fff" onclick="C2.acuConfirmarBorrar(${a.id})">Borrar</button>`);
  };
  C2.acuConfirmarBorrar = async function (id) {
    if (ME?.rol !== 'admin') return;   // v3.9.165
    const a = acuDe(id); if (!a || !C2.puedeEscribir()) return;
    if (C2.acuCalc(a).pagado > 0) return mErr('Tiene pagos: anulalos primero');
    bloquear(true);
    const r = await SB.from('c2_acuerdos').delete().eq('id', id);
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_acuerdos', id, [{ campo: 'acuerdo borrado', ant: a.acreedor + ' · ' + a.total, nuevo: null }]);
    C2.cerrarModal(); toast('Acuerdo borrado', 'ok'); C2.acuId = null; await cargarAcuerdos(); C2.render();
  };

  // ══════════════════════════════════════════════════════════════
  // v3.9.138 — SOCIOS Y OFICINA · v3.9.142: separados. La OFICINA se lleva en Gastos → 🏢 Oficina; en SOCIOS queda la
  // ganancia del mes y lo que retira o se le paga personalmente a cada socio. Misma tabla c2_socios_gastos (socio 'oficina' | 'gustavo' | 'terce').
  // Gastos de Gustavo, de Terce y de la Oficina por mes (alquiler, expensas, servicios, autos, rentas, municipalidad…).
  // Se marcan pagados: pagando desde Caja (egreso con socio_gasto_id) o "pagado por fuera" (pagado_fecha).
  // Reparto del mes: 50 % de la ganancia a cada socio − la mitad de los gastos de la Oficina − sus propios gastos.
  // No cuentan como gasto de la empresa (no entran en el Resultado del mes): se descuentan de lo que le toca a cada socio.
  // ══════════════════════════════════════════════════════════════
  const SOCIOS = [['gustavo', 'Gustavo'], ['terce', 'Terce']];
  const SOCIO_NOM = { gustavo: 'Gustavo', terce: 'Terce', oficina: 'Oficina' };
  const SG_RUBROS_SOC = ['Retiro de dinero', 'Pago personal', 'Alquiler', 'Expensas', 'Luz', 'Gas', 'Agua', 'Internet y teléfono', 'Autos', 'Rentas', 'Municipalidad', 'Deudas', 'Otros'];   // v3.9.142
  const sgGrupo = of => of ? [['oficina', 'Oficina']] : SOCIOS;   // v3.9.142: qué se ve en cada pantalla
  const sgEnOf = () => C2.seccion === 'gastos';
  const SOCIO_PCT = 50;
  const SG_RUBROS = ['Alquiler', 'Expensas', 'Luz', 'Gas', 'Agua', 'Internet y teléfono', 'Autos', 'Rentas', 'Municipalidad', 'Deudas', 'Otros'];
  C2.sg = { ok: false, err: null, items: [] };
  C2.sgMes = hoy().slice(0, 7); C2.sgTab = 'reparto';
  async function cargarSocios() {
    const k = C2.sg;
    const verSoc = C2.puedeSeccion('socios'), verOf = C2.puedeSeccion('gastos');   // v3.9.142: la Oficina la ve quien ve Gastos
    if (!verSoc && !verOf) { k.ok = false; k.err = null; k.items = []; return; }
    try {
      const r = await _sbAll(() => SB.from('c2_socios_gastos').select('*').order('periodo').order('id'));
      if (r.error) throw r.error;
      if (C2.caja.movs.length && !('socio_gasto_id' in C2.caja.movs[0])) throw new Error('Could not find socio_gasto_id');
      k.items = (r.data || []).filter(g => verSoc || g.socio === 'oficina'); k.ok = true; k.err = null;
    } catch (e) {
      const m = String(e.message || e);
      k.ok = false; k.err = /does not exist|relation|schema cache|Could not find/i.test(m) ? 'faltaSQL' : m;
      console.warn('C2 socios:', m);
    }
  }
  const sgDe = id => C2.sg.items.find(g => String(g.id) === String(id));
  C2.sgCalc = function (g) {
    const pagos = C2.caja.movs.filter(m => !m.anulado && m.tipo === 'egreso' && m.socio_gasto_id && String(m.socio_gasto_id) === String(g.id));
    const monto = num(g.monto) || 0, pagado = r2(pagos.reduce((s, m) => s + (num(m.monto) || 0), 0));
    const fuera = !!g.pagado_fecha, ok = fuera || monto - pagado < 0.5;
    const falta = ok ? 0 : r2(monto - pagado), vencido = !ok && !!g.vence && String(g.vence) < hoy();
    return { g, monto, pagos, pagado, fuera, ok, falta, vencido, fPago: fuera ? g.pagado_fecha : pagos.length ? pagos[pagos.length - 1].fecha : null };
  };
  const sgDelMes = ym => C2.sg.items.filter(g => !g.anulado && g.periodo === ym).map(C2.sgCalc);
  C2.sgIrMes = function (d) { const [y, m] = C2.sgMes.split('-').map(Number); const x = new Date(y, m - 1 + d, 1); C2.sgMes = x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); C2.render(); };
  // ganancia del mes para el reparto: la del cierre si el mes está cerrado, si no la calculada al momento
  const sgGanancia = ym => { const c = cierreDe(ym); return c && c.estado === 'cerrado' && c.foto ? { v: num(c.foto.resultado) || 0, cerrado: true } : { v: C2.fotoMes(ym).resultado, cerrado: false }; };
  C2.sgReparto = function (ym) {
    const xs = sgDelMes(ym), G = sgGanancia(ym);
    const tot = s => r2(xs.filter(x => x.g.socio === s).reduce((a, x) => a + x.monto, 0));
    const of = tot('oficina');
    const socio = s => { const parte = r2(G.v * SOCIO_PCT / 100), mitadOf = r2(of / 2), propios = tot(s); return { parte, mitadOf, propios, queda: r2(parte - mitadOf - propios) }; };
    return { ym, G, oficina: of, gustavo: socio('gustavo'), terce: socio('terce'), xs };
  };

  function vistaSocios() {
    const k = C2.sg, w = C2.puedeEscribir() && C2.caja.ok;
    const ym = C2.sgMes;
    const head = `${kicker()}<div class="c2-h1">Socios</div>
      <div class="c2-sub">La ganancia del mes y lo que retira o se le paga personalmente a cada socio. A cada uno le toca el ${SOCIO_PCT} % de la ganancia (después de los gastos de la Oficina, que se llevan en Gastos → 🏢 Oficina) menos lo que retiró o se le pagó.${C2.puedeEscribir() ? '' : SOLO_LECT}</div>`;
    if (C2.caja.err) return head + avisoCarga('Caja y bancos', C2.caja.err);
    if (k.err === 'faltaSQL') return head + avisoSQL('Socios', 'contab_138.sql');
    if (k.err) return head + avisoCarga('Socios', k.err);
    if (!k.ok) return head + '<div class="c2-card c2-empty" style="margin-top:16px">⏳ Cargando…</div>';
    const tabs = `<div class="c2-tabs">${[['reparto', 'Ganancia y reparto'], ['gastos', 'Retiros y pagos']].map(([t, n]) => `<button class="${C2.sgTab === t ? 'on' : ''}" onclick="C2.sgTab='${t}';C2.render()">${n}</button>`).join('')}</div>`;
    return head + tabs + sgNav(ym) + (C2.sgTab === 'reparto' ? vistaSgReparto(ym) : vistaSgGastos(ym, w, false));
  }
  function sgNav(ym) {
    return `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 0 12px">
        <button class="c2-btn" onclick="C2.sgIrMes(-1)">‹</button><b style="font-size:var(--c2-fs-lg);min-width:150px;text-align:center">${esc(nomMes(ym))}</b><button class="c2-btn" onclick="C2.sgIrMes(1)">›</button>
        ${ym !== hoy().slice(0, 7) ? `<button class="c2-btn" onclick="C2.sgMes='${hoy().slice(0, 7)}';C2.render()">Este mes</button>` : ''}
        ${C2.mesCerrado(ym + '-01') ? '<span class="c2-b gy">mes cerrado</span>' : ''}</div>`;
  }
  // v3.9.142: Gastos → 🏢 Oficina (los gastos de la oficina, mes a mes, con pagar desde Caja)
  function vistaGastosOficina(w) {
    const k = C2.sg, ym = C2.sgMes;
    if (k.err === 'faltaSQL') return avisoSQL('los gastos de la Oficina', 'contab_138.sql');
    if (k.err) return avisoCarga('Oficina', k.err);
    if (!k.ok) return '<div class="c2-card c2-empty" style="margin-top:16px">⏳ Cargando…</div>';
    return `<div class="c2-sub" style="margin:2px 0 6px">Alquiler, expensas, servicios y demás gastos de la oficina, mes a mes. Se descuentan de la ganancia antes de repartir: la mitad a cada socio (se ve en Fin de mes → Socios).</div>` + sgNav(ym) + vistaSgGastos(ym, w && C2.caja.ok, true);
  }

  function vistaSgGastos(ym, w, of) {
    const grupo = sgGrupo(of), ids = grupo.map(x => x[0]);
    const xs = sgDelMes(ym).filter(x => ids.includes(x.g.socio));
    const ant = mesAnterior(ym), hayAnt = C2.sg.items.some(g => !g.anulado && g.periodo === ant && ids.includes(g.socio));
    const tot = arr => arr.reduce((a, x) => a + x.monto, 0), falta = arr => arr.reduce((a, x) => a + x.falta, 0);
    const card = ([s, n]) => {
      const l = xs.filter(x => x.g.socio === s).sort((a, b) => (a.ok - b.ok) || String(a.g.vence || '9').localeCompare(String(b.g.vence || '9')) || a.g.rubro.localeCompare(b.g.rubro));
      const filas = l.map(x => `<tr${x.ok ? ' style="opacity:.75"' : ''}>
          <td><b>${esc(x.g.rubro)}</b>${x.g.detalle ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(x.g.detalle)}</div>` : ''}${x.g.alias ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">🏦 ${esc(x.g.alias)}</div>` : ''}</td>
          <td style="white-space:nowrap">${x.g.vence ? fD(x.g.vence) : '<span class="c2-f">—</span>'}</td>
          <td class="n" style="font-weight:700">${$c(x.monto)}</td>
          <td>${x.ok ? `<span class="c2-b gr" title="${x.fuera ? 'Marcado pagado por ' + esc(x.g.pagado_por || '—') + ' (sin Caja)' : 'Pagado desde Caja'}">✓ Pagado ${x.fPago ? fD(x.fPago) : ''}${x.fuera ? ' · fuera de Caja' : ''}</span>` : x.vencido ? `<span class="c2-b re">Vencido</span>` : x.pagado ? `<span class="c2-b am">Falta ${$c(x.falta)}</span>` : '<span class="c2-b am">A pagar</span>'}</td>
          <td style="text-align:right;white-space:nowrap">${w ? (x.ok
            ? (x.fuera ? `<button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" title="Volver a dejarlo como pendiente" onclick="C2.sgMarcar(${x.g.id},false)">↩️</button>` : '')
            : `<button class="c2-btn pri" style="padding:3px 9px;font-size:var(--c2-fs-sm)" title="Pagar desde una cuenta de Caja y bancos" onclick="C2.sgPagar(${x.g.id})">💸 Pagar</button> <button class="c2-btn" style="padding:3px 9px;font-size:var(--c2-fs-sm)" title="Marcar pagado sin que salga de Caja (lo pagó el socio, por fuera)" onclick="C2.sgMarcar(${x.g.id},true)">✓</button>`)
            + ` <button class="c2-ed" title="Editar" onclick="C2.sgEditar(${x.g.id})">✏️</button>` : ''}</td>
        </tr>`).join('');
      return `<div class="c2-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><h3>${n}</h3>${w ? `<button class="c2-btn" style="padding:3px 10px;font-size:var(--c2-fs-sm)" onclick="C2.sgNuevo('${s}')">＋ ${of ? 'Gasto' : 'Cargar'}</button>` : ''}</div>
          <div class="c2-sub">Total <b>${$c(tot(l))}</b> · falta pagar <b class="${falta(l) >= 0.5 ? 'neg' : ''}">${$c(falta(l))}</b>${s === 'oficina' ? ` · a cada socio ${$c(tot(l) / 2)}` : ''}</div>
          ${l.length ? `<div style="overflow-x:auto"><table class="c2-t" style="margin-top:8px"><thead><tr><th>Gasto</th><th>Vence</th><th class="n">Monto</th><th>Estado</th><th></th></tr></thead><tbody>${filas}</tbody></table></div>` : `<div class="c2-empty" style="padding:14px">Sin gastos cargados en ${esc(nomMes(ym))}.</div>`}
        </div>`;
    };
    const venc = xs.filter(x => x.vencido);
    return `
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr))">
        <div class="c2-kpi"><div class="l">Total del mes</div><div class="v">${$c(tot(xs))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${xs.length} ${of ? 'gasto' + (xs.length !== 1 ? 's' : '') : 'movimiento' + (xs.length !== 1 ? 's' : '')}</div></div>
        <div class="c2-kpi"><div class="l">Ya pagado</div><div class="v pos">${$c(tot(xs) - falta(xs))}</div></div>
        <div class="c2-kpi"><div class="l">Falta pagar</div><div class="v ${falta(xs) >= 0.5 ? 'neg' : ''}">${$c(falta(xs))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${xs.filter(x => !x.ok).length} sin pagar</div></div>
        <div class="c2-kpi"><div class="l">Vencidos</div><div class="v ${venc.length ? 'neg' : ''}">${$c(falta(venc))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${venc.length} ${of ? 'gasto' : 'movimiento'}${venc.length !== 1 ? 's' : ''}</div></div>
      </div>
      ${w ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:0 0 14px"><button class="c2-btn pri" onclick="C2.sgNuevo('${of ? 'oficina' : ''}')">➕ ${of ? 'Nuevo gasto de oficina' : 'Nuevo retiro o pago'}</button>${hayAnt ? `<button class="c2-btn" onclick="C2.sgCopiar()">📋 Copiar los de ${esc(nomMes(ant))}</button>` : ''}</div>` : ''}
      <div class="c2-sub" style="margin:0 0 10px">${of ? '💸 Pagar = sale de una cuenta de Caja y bancos. ✓ = se pagó por fuera (no toca Caja). En los dos casos se descuenta de la ganancia antes del reparto.' : '💸 Pagar = sale de una cuenta de Caja y bancos (el retiro o el pago al socio). ✓ = se pagó por fuera (no toca Caja). En los dos casos se descuenta de lo que le toca a ese socio en el reparto.'}</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:14px">${grupo.map(card).join('')}</div>`;
  }

  function vistaSgReparto(ym) {
    const R = C2.sgReparto(ym);
    const col = s => R[s];
    const fila = (t, k, cls, sub) => `<tr><td>${t}${sub ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${sub}</div>` : ''}</td><td class="n ${cls || ''}">${$c(col('gustavo')[k] * (cls === 'neg' ? -1 : 1))}</td><td class="n ${cls || ''}">${$c(col('terce')[k] * (cls === 'neg' ? -1 : 1))}</td></tr>`;
    const det = s => R.xs.filter(x => x.g.socio === s).sort((a, b) => b.monto - a.monto).map(x => `<tr><td>${esc(x.g.rubro)}${x.g.detalle ? ' · <span class="c2-f">' + esc(x.g.detalle) + '</span>' : ''}</td><td class="n">${$c(x.monto)}</td><td>${x.ok ? '<span class="c2-b gr">pagado</span>' : '<span class="c2-b am">a pagar</span>'}</td></tr>`).join('') || '<tr><td colspan="3" class="c2-f">Sin gastos</td></tr>';
    return `
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        <div class="c2-kpi${C2.puedeSeccion('resumen') ? ' c2-kpi-click' : ''}"${C2.puedeSeccion('resumen') ? ` onclick="C2.resMes='${ym}';C2.ir('resumen')" title="Ver de dónde sale la ganancia (Resumen del mes)"` : ''}><div class="l">Ganancia del mes</div><div class="v ${R.G.v < 0 ? 'neg' : 'pos'}">${$c(R.G.v)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${R.G.cerrado ? 'del cierre del mes' : 'calculada hoy · el mes no está cerrado'}${C2.puedeSeccion('resumen') ? ` · <a href="#" onclick="event.stopPropagation();C2.resMes='${ym}';C2.ir('resumen');return false">ver de dónde sale</a>` : ''}</div></div>
        <div class="c2-kpi"><div class="l">Gastos de la Oficina</div><div class="v neg">${$c(R.oficina)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${$c(R.oficina / 2)} a cada socio · <a href="#" onclick="C2.gastTab='oficina';C2.ir('gastos');return false">ver en Gastos</a></div></div>
        <div class="c2-kpi" style="border-color:var(--c2-acc)"><div class="l">Le queda a Gustavo</div><div class="v ${R.gustavo.queda < 0 ? 'neg' : 'pos'}">${$c(R.gustavo.queda)}</div></div>
        <div class="c2-kpi" style="border-color:var(--c2-acc)"><div class="l">Le queda a Terce</div><div class="v ${R.terce.queda < 0 ? 'neg' : 'pos'}">${$c(R.terce.queda)}</div></div>
      </div>
      <div class="c2-card" style="max-width:760px">
        <h3>Reparto de ${esc(nomMes(ym))}</h3>
        <table class="c2-t" style="margin-top:8px"><thead><tr><th></th><th class="n">Gustavo</th><th class="n">Terce</th></tr></thead><tbody>
          ${fila(SOCIO_PCT + ' % de la ganancia del mes', 'parte', 'pos', 'Resultado del mes de Contabilidad (Resumen del mes)')}
          ${fila('Mitad de los gastos de la Oficina', 'mitadOf', 'neg', 'Gastos → 🏢 Oficina')}
          ${fila('Lo que retiró o se le pagó', 'propios', 'neg', 'Lo cargado a cada socio en Retiros y pagos')}
          <tr class="tot"><td>Le queda</td><td class="n">${$c(R.gustavo.queda)}</td><td class="n">${$c(R.terce.queda)}</td></tr>
        </tbody></table>
        <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Cuentan todos los gastos del mes, pagados o no. ${R.G.cerrado ? '' : 'La ganancia puede cambiar hasta que se cierre el mes en Cierres de mes.'}</div>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:14px">
        ${SOCIOS.map(([s, n]) => `<div class="c2-card"><h3>${n} · retiros y pagos</h3><table class="c2-t" style="margin-top:8px"><tbody>${det(s)}</tbody></table></div>`).join('')}
      </div>`;
  }

  C2.sgNuevo = function (socio, id) {
    if (!C2.puedeEscribir()) return;
    if (C2.sg.err === 'faltaSQL') { toast('Falta correr contab_138.sql en Supabase', 'warn'); return; }
    const g = id ? sgDe(id) : null, s = g ? g.socio : socio;
    const x = g ? C2.sgCalc(g) : null;
    const of = g ? g.socio === 'oficina' : (s === 'oficina' || sgEnOf());   // v3.9.142
    const RUB = of ? SG_RUBROS : SG_RUBROS_SOC;
    C2.modal(g ? (of ? '✏️ Editar gasto de oficina' : '✏️ Editar retiro o pago') : (of ? '➕ Gasto de la Oficina' : '➕ Retiro o pago de ' + (s ? SOCIO_NOM[s] : 'un socio')), `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        ${of ? '<input type="hidden" id="c2sg-s" value="oficina">' : `<label class="c2m-l">Socio<select id="c2sg-s" onchange="C2.sgAliasSocio()">${SOCIOS.map(([k, n]) => `<option value="${k}"${s === k ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`}
        <label class="c2m-l">Mes<input type="month" id="c2sg-p" value="${esc(g ? g.periodo : C2.sgMes)}"></label>
        <label class="c2m-l">${of ? 'Rubro' : 'Qué es'}<select id="c2sg-r">${RUB.concat(g && !RUB.includes(g.rubro) ? [g.rubro] : []).map(r => `<option${g && g.rubro === r ? ' selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
        <label class="c2m-l">Detalle (opcional)<input type="text" id="c2sg-d" value="${esc(g ? g.detalle || '' : '')}" placeholder="Ej.: auto Hilux, depto, cuota 3/12…"></label>
        <label class="c2m-l">Monto<input type="text" inputmode="decimal" id="c2sg-m" value="${g ? fmtIn(num(g.monto)) : ''}" placeholder="$ 0"></label>
        <label class="c2m-l">Vence (opcional)<input type="date" id="c2sg-v" value="${esc(g && g.vence ? String(g.vence).slice(0, 10) : '')}"></label>
        ${of ? '' : `<label class="c2m-l" style="grid-column:1/-1">Alias o CBU a donde se transfiere<input type="text" id="c2sg-a" value="${esc(g ? g.alias || '' : sgAliasUlt(s))}" placeholder="Ej.: terce.olcese.mp" oninput="this.dataset.manual='1'"><span class="c2-f" style="font-size:var(--c2-fs-xs);font-weight:400">viene con el último alias que se usó para ese socio</span></label>`}
      </div>
      ${x && x.pagado ? `<div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Ya hay pagado ${$c(x.pagado)} desde Caja: el monto no puede ser menor.</div>` : ''}`,
      `${g && !(x && x.pagado) ? `<button class="c2-btn" style="color:var(--c2-neg);border-color:var(--c2-neg-line)" onclick="C2.sgBorrar(${g.id})">🗑 Borrar</button>` : ''}<button class="c2-btn pri" onclick="C2.sgGuardar(${g ? g.id : 'null'})">Guardar</button>`);
  };
  // v3.9.240: alias de cada socio (se recuerda el último que se usó)
  function sgAliasUlt(s) { const g = C2.sg.items.filter(x => x.socio === s && x.alias && !x.anulado).sort((a, b) => b.id - a.id)[0]; return g ? g.alias : ''; }
  C2.sgAliasSocio = function () { const a = document.getElementById('c2sg-a'); if (a && !a.dataset.manual) a.value = sgAliasUlt(val('c2sg-s')); };
  C2.sgEditar = id => C2.sgNuevo('', id);
  C2.sgGuardar = async function (id) {
    if (!C2.puedeEscribir()) return;
    const row = { socio: val('c2sg-s'), periodo: val('c2sg-p'), rubro: val('c2sg-r'), detalle: String(val('c2sg-d') || '').trim() || null, monto: numIn(val('c2sg-m')), vence: val('c2sg-v') || null };
    if (document.getElementById('c2sg-a')) { const al = String(val('c2sg-a') || '').trim() || null; if (al || (id && (sgDe(id) || {}).alias)) row.alias = al; }   // v3.9.240
    if (!SOCIO_NOM[row.socio]) return mErr('Elegí de qué socio es');
    if (!/^\d{4}-\d{2}$/.test(row.periodo || '')) return mErr('Elegí el mes');
    if (!row.monto || row.monto <= 0) return mErr('El monto tiene que ser mayor a cero');
    const g = id ? sgDe(id) : null;
    if (g) { const x = C2.sgCalc(g); if (row.monto < x.pagado - 0.5) return mErr('No puede ser menor a lo ya pagado (' + $c(x.pagado) + ')'); }
    bloquear(true); mErr('');
    const ahora = new Date().toISOString();
    const r = g ? await SB.from('c2_socios_gastos').update({ ...row, actualizado_por: quien(), updated_at: ahora }).eq('id', id)
      : await SB.from('c2_socios_gastos').insert({ ...row, creado_por: quien() });
    if (r.error) { bloquear(false); return mErr(/alias/.test(errTxt(r.error)) ? 'Para guardar el alias falta correr sql/vacaciones_pagos_alias.sql en Supabase' : 'Error: ' + errTxt(r.error)); }
    if (g && typeof registrarHistorial === 'function') registrarHistorial('c2_socios_gastos', id, Object.keys(row).filter(k => String(g[k] ?? '') !== String(row[k] ?? '') && !(num(g[k]) !== null && num(g[k]) === num(row[k]))).map(k => ({ campo: 'socios · ' + k, ant: g[k] ?? null, nuevo: row[k] })));
    C2.cerrarModal(); toast(g ? 'Modificado ✓' : 'Cargado ✓', 'ok');
    if (!g) C2.sgMes = row.periodo;
    await cargarSocios(); C2.render();
  };
  C2.sgBorrar = async function (id) {
    const g = sgDe(id); if (!g || !C2.puedeEscribir()) return;
    if (typeof borrarOPedir === 'function' && !borrarOPedir('socio_gasto', id, [g.rubro, g.monto].filter(Boolean).join(' · '))) return;   // v3.9.165: solo admin borra
    if (C2.sgCalc(g).pagado) return mErr('Tiene pagos en Caja: anulalos primero');
    bloquear(true);
    const r = await SB.from('c2_socios_gastos').update({ anulado: true, actualizado_por: quien(), updated_at: new Date().toISOString() }).eq('id', id);
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_socios_gastos', id, [{ campo: 'socios · borrado', ant: SOCIO_NOM[g.socio] + ' · ' + g.rubro + ' · ' + g.monto, nuevo: null }]);
    C2.cerrarModal(); toast('Gasto borrado', 'ok'); await cargarSocios(); C2.render();
  };
  C2.sgMarcar = async function (id, pagado) {
    const g = sgDe(id); if (!g || !C2.puedeEscribir()) return;
    const r = await SB.from('c2_socios_gastos').update({ pagado_fecha: pagado ? hoy() : null, pagado_por: pagado ? quien() : null, actualizado_por: quien(), updated_at: new Date().toISOString() }).eq('id', id);
    if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_socios_gastos', id, [{ campo: 'socios · pagado por fuera', ant: pagado ? null : g.pagado_fecha, nuevo: pagado ? hoy() : null }]);
    toast(pagado ? 'Marcado como pagado ✓' : 'Vuelve a quedar pendiente', 'ok'); await cargarSocios(); C2.render();
  };
  C2.sgPagar = function (id) {
    const g = sgDe(id); if (!g || !C2.puedeEscribir()) return;
    if (!C2.caja.ok) { toast('Caja y bancos no está disponible', 'er'); return; }
    const x = C2.sgCalc(g);
    C2.modal('💸 Pagar · ' + SOCIO_NOM[g.socio] + ' · ' + esc(g.rubro), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">${esc(nomMes(g.periodo))}${g.detalle ? ' · ' + esc(g.detalle) : ''} · falta <b>${$c(x.falta)}</b></div>
      ${g.alias ? `<div class="c2-note" style="margin:0 0 10px">🏦 Transferir a: <b>${esc(g.alias)}</b></div>` : ''}
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Monto<input type="text" inputmode="decimal" id="c2sgp-m" value="${fmtIn(x.falta)}"></label>
        <label class="c2m-l">Fecha<input type="date" id="c2sgp-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Cuenta<select id="c2sgp-c">${optCuentas(C2._ultCuenta || '')}</select></label>
        <label class="c2m-l">Detalle<input type="text" id="c2sgp-d" value="${esc(SOCIO_NOM[g.socio] + ' · ' + g.rubro + (g.detalle ? ' · ' + g.detalle : ''))}"></label>
      </div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">${g.socio === 'oficina' ? 'Sale de Caja y bancos. Se descuenta de la ganancia antes del reparto (mitad cada socio).' : 'Sale de Caja y bancos. Se descuenta de lo que le toca a ' + SOCIO_NOM[g.socio] + ' en el reparto del mes.'}</div>`,
      `<button class="c2-btn pri" onclick="C2.sgConfirmarPago(${g.id})">Registrar pago</button>`);
  };
  C2.sgConfirmarPago = async function (id) {
    const g = sgDe(id); if (!g || !C2.puedeEscribir()) return;
    const x = C2.sgCalc(g), monto = numIn(val('c2sgp-m')), fecha = val('c2sgp-f'), cta = val('c2sgp-c');
    if (!monto || monto <= 0) return mErr('El monto tiene que ser mayor a cero');
    if (monto > x.falta + 0.5) return mErr('El monto supera lo que falta (' + $c(x.falta) + '). Si cambió, corregí el gasto con ✏️.');
    const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    bloquear(true); mErr('');
    const r = await SB.from('c2_movimientos').insert({ fecha, tipo: 'egreso', cuenta_id: Number(cta), monto, detalle: String(val('c2sgp-d') || '').trim() || null, creado_por: quien(), socio_gasto_id: g.id });
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_socios_gastos', g.id, [{ campo: 'socios · pago', ant: null, nuevo: monto + ' · ' + ((cuenta(cta) || {}).nombre || '') }]);
    C2._ultCuenta = cta; C2.cerrarModal(); toast('Pago registrado en Caja ✓', 'ok');
    await cargarCaja(); C2.render();
  };
  C2.sgCopiar = function () {
    if (!C2.puedeEscribir()) return;
    const ym = C2.sgMes, ant = mesAnterior(ym), ids = sgGrupo(sgEnOf()).map(x => x[0]);   // v3.9.142: solo los de esta pantalla
    const yaHay = new Set(sgDelMes(ym).map(x => [x.g.socio, x.g.rubro, (x.g.detalle || '').toLowerCase()].join('|')));
    const nuevos = C2.sg.items.filter(g => !g.anulado && g.periodo === ant && ids.includes(g.socio) && !yaHay.has([g.socio, g.rubro, (g.detalle || '').toLowerCase()].join('|')));
    if (!nuevos.length) { toast('Los gastos de ' + nomMes(ant) + ' ya están en ' + nomMes(ym), 'ok'); return; }
    C2._sgCopia = nuevos.map(g => ({ periodo: ym, socio: g.socio, rubro: g.rubro, detalle: g.detalle, monto: num(g.monto), vence: g.vence ? sumarMes(g.vence, 1) : null, creado_por: quien() }));
    C2.modal('📋 Copiar ' + (sgEnOf() ? 'gastos de oficina' : 'retiros y pagos') + ' de ' + esc(nomMes(ant)), `<div style="font-size:var(--c2-fs);margin-bottom:8px">Se cargan en <b>${esc(nomMes(ym))}</b> ${nuevos.length} gasto${nuevos.length !== 1 ? 's' : ''}, sin pagar, con el vencimiento un mes después. Después podés corregir los montos.</div>
      <table class="c2-t"><tbody>${C2._sgCopia.map(g => `<tr><td>${SOCIO_NOM[g.socio]}</td><td>${esc(g.rubro)}${g.detalle ? ' · ' + esc(g.detalle) : ''}</td><td class="n">${$c(g.monto)}</td></tr>`).join('')}</tbody></table>`,
      `<button class="c2-btn pri" onclick="C2.sgConfirmarCopia()">Copiar</button>`);
  };
  C2.sgConfirmarCopia = async function () {
    if (!C2.puedeEscribir() || !C2._sgCopia) return;
    bloquear(true); mErr('');
    const r = await SB.from('c2_socios_gastos').insert(C2._sgCopia);
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    C2._sgCopia = null; C2.cerrarModal(); toast('Gastos copiados ✓', 'ok'); await cargarSocios(); C2.render();
  };

  // ══════════════════════════════════════════════════════════════
  // v3.9.138 — COBRAR Y PAGAR DE TODO EL NEGOCIO
  // Junta lo pendiente de cobrar y de pagar de todas las áreas en una sola lista.
  // El detalle de la Comer (por agencia, gestor, banco y "pasar a caja") sigue en la pestaña Comer.
  // ══════════════════════════════════════════════════════════════
  C2.cpVista = 'todo';
  C2.cpF2 = { tipo: '', area: '', q: '', venc: false };
  C2.pendTodo = function () {
    const out = [];
    const add = (area, tipo, quien, det, monto, fecha, ir, extra) => { if (!(monto >= 0.5)) return; const d = fecha ? String(fecha).slice(0, 10) : ''; out.push(Object.assign({ area, tipo, quien: quien || '—', det: det || '', monto: r2(monto), fecha: d, dias: dias(d), ir }, extra || {})); };
    const q = s => String(s).replace(/'/g, "\\'");
    // Comer
    try {
      C2.pendientes().filter(p => p.tab !== 'pasar').forEach(p => add('Comer', p.vinculo === 'retribucion' || p.vinculo === 'liquidacion' ? 'cobrar' : 'pagar', p.grupo,
        (VINC[p.vinculo] ? VINC[p.vinculo].t : p.vinculo) + ' · ' + (p.x.r.nombrecliente || '—'), p.monto, p.desde, `C2.ir('liquidacion','${q(p.x.r.id)}')`, { pk: 'com|' + p.x.r.id + '|' + p.vinculo }));
    } catch (e) { console.warn('pendTodo comer', e); }
    // Copias Registrales y Empleado de Banco
    if (C2.cop.ok) {
      try {
        C2.cop.fac.filter(f => !f.anulada).map(copFacCalc).filter(x => x.saldo >= 0.5).forEach(x => add(COP_NOM[facTipo(x.f)], 'cobrar', 'Banco', 'Factura ' + (x.f.numero || '—') + ' sin cobrar', x.saldo, x.f.fecha,
          `C2.copTab='facturas';C2.ir('${COP_SEC[facTipo(x.f)]}')`));
        C2.cop.copias.filter(copEnContab).map(C2.copCalc).forEach(x => {
          const area = COP_NOM[copTipo(x.c)], ir = `C2.verCopiaContab('${q(x.c.id)}')`;
          if (x.estado === 'sin' && x.c.fecha_entregada) add(area, 'cobrar', 'Banco', 'Falta facturar · ' + (x.c.nombre || x.c.dominio || '—'), x.cobro, x.c.fecha_entregada, ir, { facturar: true });
          copGL(x.l).forEach(([k, n]) => { if (x.g[k].pend >= 0.5) add(area, 'pagar', k === 'gestor' ? x.c.gestor_interviniente || 'Gestor' : n, 'Gasto ' + n.toLowerCase() + ' · ' + (x.c.nombre || x.c.dominio || '—'), x.g[k].pend, x.c.fecha_entregada, ir, { pg: 'cop|' + x.c.id + '|' + k }); });
        });
      } catch (e) { console.warn('pendTodo copias', e); }
    }
    // Sociedades y John Deere
    if (C2.soc.ok) {
      try {
        C2.soc.socs.filter(socEnContab).map(C2.socCalc).forEach(x => {
          const jd = socTipo(x.s) === 'johndeere', area = jd ? 'John Deere' : 'Sociedades', ir = `C2.verSocContab('${q(x.s.id)}')`, nom = x.s.nombre_sociedad || '—';
          if (x.facturada && x.saldo >= 0.5) add(area, 'cobrar', jd ? 'John Deere' : nom, 'Factura ' + x.fac.numero + ' sin cobrar' + (jd ? ' · ' + nom : ''), x.saldo, x.fac.fecha, ir);
          if (!x.facturada && x.fin && x.honorario) add(area, 'cobrar', jd ? 'John Deere' : nom, 'Falta facturar' + (jd ? ' · ' + nom : ''), x.total, x.s.prenda_fecha_entrega, ir, { facturar: true });
          SOC_GASTOS.forEach(([k, n]) => { if (x.g[k].pend >= 0.5) { const espera = jd && k === 'gestor' && x.estado !== 'cobrada';   // v3.9.251: a la gestora de John Deere se le paga cuando JD pagó la factura
            add(area, 'pagar', k === 'gestor' ? x.s.gestor || 'Gestor' : n, 'Gasto ' + n.toLowerCase() + ' · ' + nom + (espera ? ' · espera que John Deere pague la factura' : ''), x.g[k].pend, x.s.fecha, ir, { pg: 'soc|' + x.s.id + '|' + k, sinAuto: espera }); } });
        });
      } catch (e) { console.warn('pendTodo soc', e); }
    }
    // v3.9.201: facturas hechas a mano sin cobrar
    if (C2.fac.ok && C2.caja.ok) {
      try { facTodas().filter(o => o.manual && !o.anulada && o.saldo >= 0.5).forEach(o => add('Facturas', 'cobrar', o.cliente, 'Factura ' + o.numero + ' sin cobrar', o.saldo, o.fecha, `C2.ir('facturas');C2.facVer('${o.key}')`)); } catch (e) { console.warn('pendTodo facturas', e); }
    }
    // Córdoba: efectivo entregado que todavía no entró a caja
    if (C2.caja.cba && C2.caja.cba.ok) {
      try {
        const conEF = new Set(C2.caja.movs.filter(m => !m.anulado && m.cba_tramite_id && cbaEsEF(m)).map(m => String(m.cba_tramite_id)));
        C2.caja.cba.tram.filter(cbaEnContab).filter(t => !t.ef_no && !t.ef_cerrado && (num(t.ef_monto) || 0) > 0 && !conEF.has(String(t.id)))
          .forEach(t => add('Córdoba', 'cobrar', t.agencia || t.registro || 'Córdoba', 'Efectivo sin ingresar a caja · ' + (t.dominio || t.comprador || t.tramite || '—'), num(t.ef_monto), t.ingreso_oficina, `C2.cbaFicha('${q(t.id)}')`));
        // v3.9.242: ficha de Contabilidad → gastos a pagar (por concepto) y lo que falta cobrar
        if (C2.caja.cba.liqOk) C2.caja.cba.tram.filter(t => cbaEnContab(t) && !t.cancelado && cbaLiq(t.id)).forEach(t => {
          const y = C2.cbaCalc(t), nom = t.dominio || t.comprador || '—';
          y.G.filter(g => g.pend >= 0.5).forEach(g => add('Córdoba', 'pagar', (g.con || {}).nombre || 'Gasto', 'Gasto ' + ((g.con || {}).nombre || '').toLowerCase() + ' · ' + nom, g.pend, g.f || t.ingreso_oficina, `C2.cbaFicha('${q(t.id)}')`, { vence: !!g.f, sinAuto: !g.f, pk: 'cba|' + t.id + '|' + g.cid, pagar: `C2.cbaPagar(${t.id},${g.cid})` }));
          if (y.falta >= 0.5 && !t.pagado) add('Córdoba', 'cobrar', t.agencia || t.comprador || 'Córdoba', 'Falta cobrar · ' + nom, y.falta, t.ingreso_oficina, `C2.cbaFicha('${q(t.id)}')`);
        });
      } catch (e) { console.warn('pendTodo cba', e); }
    }
    // Sueldos
    if (C2.sue.ok) {
      try {
        C2.sue.liq.filter(l => !l.anulado).map(liqCalc).filter(x => x.saldo !== null && x.saldo >= 0.5).forEach(x => add('Sueldos', 'pagar', sueNom(x), (x.l.tipo === 'vacaciones' ? 'Vacaciones' + (x.l.dias ? ' ' + x.l.dias + ' días' : '') + ' · ' : 'Sueldo ') + nomMes(x.l.periodo), x.saldo, x.l.vence ? String(x.l.vence).slice(0, 10) : finMes(x.l.periodo), `C2.sueTab='liquidaciones';C2.ir('sueldos')`, { pk: 'sue|' + x.l.id, vence: !!x.l.vence, pagar: `C2.sueAbrirPago(${x.l.id})` }));
      } catch (e) { console.warn('pendTodo sueldos', e); }
    }
    // Acuerdos de deudas
    if (C2.acu.ok) {
      C2.acu.acs.filter(a => !a.cancelado).map(C2.acuCalc).forEach(x => x.cs.filter(c => !c.pagada).forEach(c => add('Acuerdos', 'pagar', x.a.acreedor, 'Cuota ' + c.q.nro + '/' + x.cs.length + (x.a.concepto ? ' · ' + x.a.concepto : ''), c.saldo, c.q.vence, `C2.acuId=${x.a.id};C2.ir('acuerdos')`, { vence: true, pk: 'acu|' + c.q.id })));
    }
    // Oficina (Gastos → Oficina) y Socios · v3.9.142: separados
    if (C2.sg.ok) {
      C2.sg.items.filter(g => !g.anulado && (g.socio === 'oficina' ? C2.puedeSeccion('gastos') : C2.puedeSeccion('socios'))).map(C2.sgCalc).filter(x => !x.ok).forEach(x => add(x.g.socio === 'oficina' ? 'Oficina' : 'Socios', 'pagar', SOCIO_NOM[x.g.socio], x.g.rubro + (x.g.detalle ? ' · ' + x.g.detalle : '') + ' · ' + nomMes(x.g.periodo), x.falta, x.g.vence || (x.g.periodo + '-01'), (x.g.socio === 'oficina' ? `C2.sgMes='${x.g.periodo}';C2.gastTab='oficina';C2.ir('gastos')` : `C2.sgMes='${x.g.periodo}';C2.sgTab='gastos';C2.ir('socios')`), { vence: !!x.g.vence, pk: 'sg|' + x.g.id, fp: x.g.vence ? String(x.g.vence).slice(0, 10) : String(x.g.created_at || '').slice(0, 10) || x.g.periodo + '-01', pagar: `C2.sgPagar(${x.g.id})`, alias: x.g.alias || '' }));
    }
    out.forEach(p => { p.vencido = p.tipo === 'pagar' && p.vence && p.fecha && p.fecha < hoy(); });
    // v3.9.231: clave de cada "a pagar" (para programarle fecha de pago) y su fecha programada
    out.forEach(p => { if (p.tipo !== 'pagar') { delete p.pk; return; } if (!p.pk && p.pg) p.pk = p.pg; const pr = p.pk && progDe(p.pk); if (pr) { p.prog = String(pr.fecha).slice(0, 10); p.progVenc = p.prog < hoy(); } });
    return out;
  };

  // v3.9.200: pagar varios gastos de operaciones juntos (un movimiento de Caja por cada gasto, igual que el botón Pagar)
  C2.cpPgSel = {};
  C2.cpPgTildar = function (k, on) { if (on) C2.cpPgSel[k] = true; else delete C2.cpPgSel[k]; C2.render(); };
  const _pgItems = () => Object.keys(C2.cpPgSel).map(key => {
    const [t, id, k] = key.split('|');
    if (t === 'cop') { const c = copDe(id); if (!c) return null; const xc = C2.copCalc(c), g = xc.g[k]; return g && g.pend >= 0.5 ? { key, t, id, k, nom: copGN(xc.l, k), quien: c.nombre || '', ref: c.dominio || '', pend: g.pend, det: copGN(xc.l, k) + ' · ' + (c.dominio || '') + (k === 'gestor' && c.gestor_interviniente ? ' · ' + c.gestor_interviniente : '') } : null; }
    if (t === 'soc') { const s = socDe(id); if (!s) return null; const g = C2.socCalc(s).g[k]; return g && g.pend >= 0.5 ? { key, t, id, k, nom: SOC_GNOM[k], quien: s.nombre_sociedad || '', ref: s.cuit || '', pend: g.pend, det: SOC_GNOM[k] + ' · ' + (s.nombre_sociedad || '') + (k === 'gestor' && s.gestor ? ' · ' + s.gestor : '') } : null; }
    return null;
  }).filter(Boolean);
  C2.cpPagarVarios = function () {
    if (!C2.puedeEscribir()) return;
    const xs = _pgItems(); if (!xs.length) { toast('Tildá los gastos que querés pagar', 'warn'); return; }
    const tot = xs.reduce((a, x) => a + x.pend, 0);
    C2.modal('💸 Pagar ' + xs.length + ' gasto' + (xs.length !== 1 ? 's' : '') + ' juntos', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Fecha del pago<input type="date" id="c2pv-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Cuenta de donde sale<select id="c2pv-c">${optCuentas('')}</select></label>
      </div>
      <div style="overflow-x:auto"><table class="c2-t" style="margin-top:12px"><thead><tr><th>Gasto</th><th>Operación</th><th class="n">Monto</th></tr></thead><tbody>
        ${xs.map(x => `<tr><td style="font-weight:700">${esc(x.nom)}</td><td>${esc(x.quien)}<div class="c2-l2">${esc(x.ref)}</div></td><td class="n">${$c(x.pend)}</td></tr>`).join('')}
        <tr class="tot"><td colspan="2">Total</td><td class="n">${$c(tot)}</td></tr></tbody></table></div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Se paga lo pendiente completo de cada gasto. En Caja queda un egreso por cada uno (igual que con el botón Pagar), así cada operación muestra su gasto pagado. Para pagar solo una parte, usá el botón Pagar de esa operación.</div>`,
      `<button class="c2-btn pri" onclick="C2.cpConfirmarVarios()">Pagar ${$c(tot)}</button>`);
  };
  C2.cpConfirmarVarios = async function () {
    if (!C2.puedeEscribir()) return;
    const xs = _pgItems(); if (!xs.length) return mErr('No hay gastos pendientes tildados');
    const fecha = val('c2pv-f'), cta = val('c2pv-c');
    const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    bloquear(true); mErr('');
    const rows = xs.map(x => Object.assign({ fecha, tipo: 'egreso', cuenta_id: Number(cta), monto: r2(x.pend), detalle: x.det, creado_por: quien() }, x.t === 'cop' ? { copia_id: String(x.id), copia_gasto: x.k } : { soc_id: String(x.id), soc_gasto: x.k }));
    const res = await SB.from('c2_movimientos').insert(rows);
    if (res.error) { bloquear(false); return mErr('Error: ' + errTxt(res.error)); }
    if (typeof registrarHistorial === 'function') xs.forEach(x => registrarHistorial(x.t === 'cop' ? 'copas_registrales' : 'sociedades', x.id, [{ campo: 'contabilidad · pago ' + x.nom.toLowerCase(), ant: null, nuevo: r2(x.pend) + ' · ' + ((cuenta(cta) || {}).nombre || '') }]));
    C2.cerrarModal(); C2.cpPgSel = {}; toast(xs.length + ' pago' + (xs.length !== 1 ? 's' : '') + ' registrado' + (xs.length !== 1 ? 's' : '') + ' en Caja ✓', 'ok');
    await cargarCaja(); C2.render();
  };
  // v3.9.231: 📅 programar fecha de pago a lo tildado (queda en Pagos del día y en el Calendario ese día)
  C2.cpProgramar = function (claves) {
    if (!C2.puedeEscribir()) return;
    if (!C2.pp.ok) { toast(C2.pp.err === 'faltaSQL' ? 'Falta correr pagos_programados.sql en Supabase' : 'No se pudieron leer los pagos programados', 'warn'); return; }
    const ks = claves || Object.keys(C2.cpPgSel), T = C2.pendTodo().filter(p => p.pk && ks.includes(p.pk));
    if (!T.length) { toast('Tildá lo que querés programar', 'warn'); return; }
    C2._progKs = T.map(p => p.pk);
    const f0 = T.length === 1 && T[0].prog ? T[0].prog : manana();
    C2.modal('📅 Programar pago · ' + T.length + (T.length !== 1 ? ' pendientes' : ' pendiente'), `
      <label class="c2m-l" style="max-width:220px">Fecha en que se va a pagar<input type="date" id="c2pr-f" value="${f0}"></label>
      <div style="overflow-x:auto"><table class="c2-t" style="margin-top:12px"><thead><tr><th>Área</th><th>A quién / qué</th><th class="n">Monto</th><th>Hoy</th></tr></thead><tbody>
        ${T.map(p => `<tr><td>${esc(p.area)}</td><td><b>${esc(p.quien)}</b><div class="c2-l2">${esc(p.det)}</div></td><td class="n">${$c(p.monto)}</td><td style="white-space:nowrap">${p.prog ? fD(p.prog) : '—'}</td></tr>`).join('')}
        <tr class="tot"><td colspan="2">Total</td><td class="n">${$c(T.reduce((a, p) => a + p.monto, 0))}</td><td></td></tr></tbody></table></div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Ese día aparecen en <b>Pagos del día</b> y en el <b>Calendario de pagos</b>. Los de Banco, Sociedades y John Deere se pagan ahí mismo; los demás (sueldos, acuerdos, oficina, Comer) te llevan a su pantalla para pagarlos. Si pasa la fecha y no se pagan, siguen en Cobrar y pagar con una alerta.</div>`,
      `<button class="c2-btn pri" onclick="C2.cpProgGuardar()">📅 Programar</button>`);
  };
  C2.cpProgGuardar = async function () {
    if (!C2.puedeEscribir()) return;
    const fecha = val('c2pr-f'); if (!fecha) return mErr('Poné la fecha');
    const ks = C2._progKs || [], T = C2.pendTodo().filter(p => p.pk && ks.includes(p.pk)); if (!T.length) return mErr('No hay pendientes para programar');
    bloquear(true); mErr('');
    const ahora = new Date().toISOString();
    const rows = T.map(p => ({ clave: p.pk, fecha, area: p.area, quien: p.quien, detalle: p.det, monto: r2(p.monto), creado_por: quien(), actualizado_por: quien(), updated_at: ahora }));
    const r = await SB.from('c2_pagos_prog').upsert(rows, { onConflict: 'clave' });
    if (r.error) { bloquear(false); return mErr(/c2_pagos_prog/.test(errTxt(r.error)) ? 'Falta correr pagos_programados.sql en Supabase' : 'Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') T.forEach(p => registrarHistorial('c2_pagos_prog', p.pk, [{ campo: 'pago programado', ant: p.prog || null, nuevo: fecha + ' · ' + p.area + ' · ' + p.det + ' · ' + r2(p.monto) }]));
    C2.cerrarModal(); C2.cpPgSel = {}; toast(T.length + (T.length !== 1 ? ' pagos programados' : ' pago programado') + ' para el ' + fD(fecha) + ' ✓', 'ok');
    await cargarProg(); C2.render();
  };
  C2.cpDesprogramar = async function (claves) {
    if (!C2.puedeEscribir() || !C2.pp.ok) return;
    const ks = (claves || Object.keys(C2.cpPgSel)).filter(k => progDe(k)); if (!ks.length) return;
    if (!confirm('¿Sacarle la fecha de pago a ' + ks.length + (ks.length !== 1 ? ' pendientes' : ' pendiente') + '? Siguen en Cobrar y pagar.')) return;
    const r = await SB.from('c2_pagos_prog').delete().in('clave', ks);
    if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') ks.forEach(k => registrarHistorial('c2_pagos_prog', k, [{ campo: 'pago programado · sin fecha', ant: (progDe(k) || {}).fecha || null, nuevo: null }]));
    if (!claves) C2.cpPgSel = {}; toast('Listo, sin fecha de pago', 'ok'); await cargarProg(); C2.render();
  };
  // pagar uno programado desde Pagos del día / Calendario: Banco, Sociedades y John Deere se pagan ahí; el resto va a su pantalla
  C2.progPagar = function (k) {
    const x = progPend().concat(autoPend()).find(z => z.r.clave === k); if (!x) { toast('Ya no está pendiente', 'ok'); cargarProg().then(() => C2.render()); return; }
    { const a = apDeProg(x); if (!apEstado(a.clave, a.fecha, a.monto).ok) { apFalta(); return; } }   // v3.9.236
    if (x.p.pg) { C2.cpPgSel = {}; C2.cpPgSel[x.p.pg] = true; C2.cpPagarVarios(); return; }
    if (x.p.pagar) { try { (new Function(x.p.pagar))(); return; } catch (e) { /* sigue abajo */ } }   // v3.9.240: pagar ahí mismo
    try { (new Function(x.p.ir))(); } catch (e) { toast('No se pudo abrir: ' + (e.message || e), 'er'); }
  };
  function vistaCPTodo() {
    const todos = C2.pendTodo(), f = C2.cpF2;
    const fil = todos.filter(p => (!f.tipo || p.tipo === f.tipo) && (!f.area || p.area === f.area) && (!f.venc || p.vencido)
      && (!f.q || [p.area, p.quien, p.det].join(' ').toLowerCase().includes(f.q.toLowerCase())));
    const S = arr => arr.reduce((a, p) => a + p.monto, 0);
    const cob = todos.filter(p => p.tipo === 'cobrar'), pag = todos.filter(p => p.tipo === 'pagar'), venc = todos.filter(p => p.vencido);
    const porArea = tipo => { const o = {}; todos.filter(p => p.tipo === tipo).forEach(p => { const a = o[p.area] = o[p.area] || { area: p.area, n: 0, t: 0 }; a.n++; a.t += p.monto; }); return Object.values(o).sort((a, b) => b.t - a.t); };
    const filaArea = (tipo, a) => `<tr class="click${f.area === a.area && f.tipo === tipo ? ' on' : ''}" onclick="C2.cpF2.area=${f.area === a.area && f.tipo === tipo ? "''" : `'${a.area}'`};C2.cpF2.tipo=${f.area === a.area && f.tipo === tipo ? "''" : `'${tipo}'`};C2.render()"><td style="font-weight:700">${esc(a.area)}</td><td class="n c2-f">${a.n}</td><td class="n ${tipo === 'cobrar' ? 'pos' : 'neg'}" style="font-weight:700">${$c(a.t)}</td></tr>`;
    const caja = C2.caja.ok ? C2.caja.cuentas.filter(c => c.activa).reduce((s, c) => s + C2.saldoCuenta(c), 0) : null;
    const colDias = p => p.dias === null ? '<span class="c2-f">—</span>' : p.vence ? (p.dias > 0 ? `<span class="c2-b re">vencido ${p.dias} d</span>` : `<span class="c2-b gy">en ${-p.dias} d</span>`) : `<span class="c2-b ${p.dias > 30 ? 're' : p.dias > 10 ? 'am' : 'gy'}">${p.dias} d</span>`;
    const lista = fil.slice().sort((a, b) => (b.vencido - a.vencido) || String(a.fecha || '9').localeCompare(String(b.fecha || '9')));
    const MAX = 300;
    const wPg = C2.puedeEscribir() && C2.caja.ok, hayPg = wPg && lista.some(p => p.pk);   // v3.9.231: se tilda todo lo «a pagar» (para pagar juntos o programar fecha)
    const vivos = new Set(todos.filter(p => p.pk).map(p => p.pk)); Object.keys(C2.cpPgSel).forEach(k => { if (!vivos.has(k)) delete C2.cpPgSel[k]; });
    const selPg = todos.filter(p => p.pk && C2.cpPgSel[p.pk]), selPagables = selPg.filter(p => p.pg), progVenc = todos.filter(p => p.progVenc);
    const filas = lista.slice(0, MAX).map(p => `<tr class="click" onclick="${esc(p.ir)}">${hayPg ? `<td onclick="event.stopPropagation()" style="width:28px">${p.pk ? `<input type="checkbox"${C2.cpPgSel[p.pk] ? ' checked' : ''} onchange="C2.cpPgTildar('${esc(p.pk)}',this.checked)" title="Tildar para pagar junto con otros o programarle fecha de pago" style="width:17px;height:17px">` : ''}</td>` : ''}
        <td style="white-space:nowrap">${fD(p.fecha)}</td><td>${colDias(p)}</td>
        <td><span class="c2-b ${p.tipo === 'cobrar' ? 'gr' : 're'}">${p.tipo === 'cobrar' ? (p.facturar ? 'a facturar' : 'a cobrar') : 'a pagar'}</span></td>
        <td>${esc(p.area)}</td><td style="font-weight:700">${esc(p.quien)}</td><td>${esc(p.det)}${p.prog ? (p.progVenc ? `<div><span class="c2-b re" title="Se programó para pagar ese día y todavía no se pagó">⚠️ Programado ${fD(p.prog)} · no se pagó</span></div>` : `<div><span class="c2-b gy" title="Fecha de pago programada">📅 Se paga el ${fD(p.prog)}</span></div>`) : ''}</td>
        <td class="n ${p.tipo === 'cobrar' ? 'pos' : 'neg'}" style="font-weight:700">${$c(p.monto)}</td><td style="text-align:right;color:var(--c2-info)">ver ›</td></tr>`).join('');
    const areas = [...new Set(todos.map(p => p.area))].sort();
    const limpiar = `C2.cpF2={tipo:'',area:'',q:'',venc:false};C2.render()`;
    return `
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        <div class="c2-kpi c2-kpi-click${f.tipo === 'cobrar' && !f.area ? ' on' : ''}" onclick="C2.cpF2.tipo='${f.tipo === 'cobrar' && !f.area ? '' : 'cobrar'}';C2.cpF2.area='';C2.render()"><div class="l">Falta cobrar</div><div class="v pos">${$c(S(cob))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${cob.length} pendientes${cob.some(p => p.facturar) ? ' · ' + $c(S(cob.filter(p => p.facturar))) + ' sin facturar' : ''}</div></div>
        <div class="c2-kpi c2-kpi-click${f.tipo === 'pagar' && !f.area ? ' on' : ''}" onclick="C2.cpF2.tipo='${f.tipo === 'pagar' && !f.area ? '' : 'pagar'}';C2.cpF2.area='';C2.render()"><div class="l">Falta pagar</div><div class="v neg">${$c(S(pag))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${pag.length} pendientes</div></div>
        <div class="c2-kpi c2-kpi-click${f.venc ? ' on' : ''}" onclick="C2.cpF2.venc=${!f.venc};C2.render()"><div class="l">Pagos vencidos</div><div class="v ${venc.length ? 'neg' : ''}">${$c(S(venc))}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${venc.length} con vencimiento pasado</div></div>
        <div class="c2-kpi" style="border-color:var(--c2-acc)"><div class="l">Cobrar − pagar</div><div class="v ${S(cob) - S(pag) < 0 ? 'neg' : 'pos'}">${$c(S(cob) - S(pag))}</div>${caja !== null ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">hoy en cuentas ${$c(caja)}</div>` : ''}</div>
      </div>
      <div class="c2-grid2">
        <div class="c2-card"><h3>💰 A cobrar, por área</h3>${porArea('cobrar').length ? `<table class="c2-t" style="margin-top:8px"><tbody>${porArea('cobrar').map(a => filaArea('cobrar', a)).join('')}<tr class="tot"><td>Total</td><td class="n">${cob.length}</td><td class="n">${$c(S(cob))}</td></tr></tbody></table>` : '<div class="c2-empty">✅ Nada por cobrar.</div>'}</div>
        <div class="c2-card"><h3>💸 A pagar, por área</h3>${porArea('pagar').length ? `<table class="c2-t" style="margin-top:8px"><tbody>${porArea('pagar').map(a => filaArea('pagar', a)).join('')}<tr class="tot"><td>Total</td><td class="n">${pag.length}</td><td class="n">${$c(S(pag))}</td></tr></tbody></table>` : '<div class="c2-empty">✅ Nada por pagar.</div>'}</div>
      </div>
      <div class="c2-card">
        <div class="c2-fil" style="margin-top:0">
          <input id="c2-cp2q" placeholder="🔍 Quién, detalle, área…" value="${esc(f.q)}" oninput="C2.cpF2.q=this.value;clearTimeout(C2._t);C2._t=setTimeout(()=>{C2.render();const i=document.getElementById('c2-cp2q');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)" style="min-width:220px">
          <select onchange="C2.cpF2.tipo=this.value;C2.render()">${[['', 'Cobrar y pagar'], ['cobrar', 'Solo a cobrar'], ['pagar', 'Solo a pagar']].map(([v, t]) => `<option value="${v}"${f.tipo === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
          <select onchange="C2.cpF2.area=this.value;C2.render()"><option value="">Todas las áreas</option>${areas.map(a => `<option${f.area === a ? ' selected' : ''}>${esc(a)}</option>`).join('')}</select>
          <label class="c2-kick" style="display:flex;gap:5px;align-items:center"><input type="checkbox"${f.venc ? ' checked' : ''} onchange="C2.cpF2.venc=this.checked;C2.render()"> solo vencidos</label>
          <button class="c2-btn" onclick="${limpiar}">✕ Limpiar</button>
          <span class="c2-kick">${lista.length} pendiente${lista.length !== 1 ? 's' : ''} · cobrar ${$c(S(fil.filter(p => p.tipo === 'cobrar')))} · pagar ${$c(S(fil.filter(p => p.tipo === 'pagar')))}</span>
        </div>
        <div class="c2-sub" style="margin-bottom:8px">Tocá una fila para ir a cargarlo en su sección. Días = desde la fecha (liquidado, factura, entrega) o hasta el vencimiento.</div>
        ${progVenc.length ? `<div class="c2-note" style="background:var(--c2-neg-bg);margin:0 0 8px">⚠️ <b>${progVenc.length} pago${progVenc.length !== 1 ? 's' : ''} programado${progVenc.length !== 1 ? 's' : ''} que no se pag${progVenc.length !== 1 ? 'aron' : 'ó'}</b> (${$c(S(progVenc))}). Están marcados en la lista: pagalos o cambiales la fecha.</div>` : ''}
        ${C2.pp.err === 'faltaSQL' && hayPg ? `<div class="c2-note" style="margin:0 0 8px">Para programar fechas de pago falta correr <b>sql/pagos_programados.sql</b>.</div>` : ''}
        ${hayPg ? `<div class="c2-note" style="margin:0 0 8px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">${selPg.length ? `<b>${selPg.length} tildado${selPg.length !== 1 ? 's' : ''} · ${$c(S(selPg))}</b>${C2.pp.ok ? `<button class="c2-btn pri" onclick="C2.cpProgramar()">📅 Programar pago</button>` : ''}${selPagables.length ? `<button class="c2-btn${C2.pp.ok ? '' : ' pri'}" onclick="C2.cpPagarVarios()" title="Paga ahora los gastos de Banco, Sociedades y John Deere tildados">💸 Pagar ahora${selPagables.length !== selPg.length ? ' (' + selPagables.length + ')' : ''}</button>` : ''}${selPg.some(p => p.prog) ? `<button class="c2-btn" onclick="C2.cpDesprogramar()">✕ Sacar fecha</button>` : ''}<button class="c2-btn" onclick="C2.cpPgSel={};C2.render()">Destildar</button>` : `<span>Tildá lo que vas a pagar y tocá <b>📅 Programar pago</b> para que figure en Pagos del día y en el Calendario ese día. Los gastos de Banco, Sociedades y John Deere también se pueden <b>pagar ahora</b> todos juntos.</span>`}</div>` : ''}
        <div style="overflow-x:auto">${lista.length ? `<table class="c2-t ancha"><thead><tr>${hayPg ? '<th></th>' : ''}<th>Fecha</th><th>Días</th><th></th><th>Área</th><th>Quién</th><th>Detalle</th><th class="n">Monto</th><th></th></tr></thead><tbody>${filas}</tbody></table>${lista.length > MAX ? `<div class="c2-sub" style="margin-top:8px">Se muestran los primeros ${MAX}. Usá los filtros para ver el resto.</div>` : ''}`
          : `<div class="c2-empty">✅ No hay nada pendiente${f.tipo || f.area || f.q || f.venc ? ' con estos filtros. <a href="#" onclick="' + limpiar + ';return false">✕ Limpiar</a>' : '.'}</div>`}</div>
      </div>`;
  }

  // ══════════════════════════════════════════════════════════════
  // v3.9.138 — GASTOS: pestaña Resumen (mes elegido vs. el anterior, por categoría y últimos 6 meses)
  // ══════════════════════════════════════════════════════════════
  C2.gastMes = hoy().slice(0, 7);
  C2.gastComp = false;   // v3.9.198: comparar con el mes anterior (se elige)
  const mesCorto = ym => { const t = new Date(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)) - 1, 1).toLocaleDateString('es-AR', { month: 'short' }).replace('.', ''); return t.charAt(0).toUpperCase() + t.slice(1) + ' ' + ym.slice(2, 4); };
  C2.gastIrMes = function (d) { const [y, m] = C2.gastMes.split('-').map(Number); const x = new Date(y, m - 1 + d, 1); C2.gastMes = x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0'); C2.render(); };
  C2.gastVerCat = function (id, ym) { C2.gastF = { desde: ym ? ym + '-01' : '', hasta: ym ? finMes(ym) : '', cuenta: '', cat: id ? [String(id)] : [], tipo: '', q: '', anulados: false }; C2.gastTab = 'movimientos'; C2.render(); };
  function vistaGastosResumen(w) {
    const k = C2.caja, ym = C2.gastMes, ant = mesAnterior(ym);
    const meses = [5, 4, 3, 2, 1, 0].map(i => { let x = ym; for (let j = 0; j < i; j++) x = mesAnterior(x); return x; });
    const act = k.movs.filter(m => esGasto(m) && !m.anulado);
    const neto = (ym2, cat) => act.filter(m => mesDe(m.fecha) === ym2 && (cat === undefined || String(m.gasto_cat_id) === String(cat))).reduce((s, m) => s + (m.tipo === 'egreso' ? 1 : -1) * (num(m.monto) || 0), 0);
    const egr = ym2 => act.filter(m => mesDe(m.fecha) === ym2 && m.tipo === 'egreso').reduce((s, m) => s + (num(m.monto) || 0), 0);
    const ing = ym2 => act.filter(m => mesDe(m.fecha) === ym2 && m.tipo === 'ingreso').reduce((s, m) => s + (num(m.monto) || 0), 0);
    const eM = egr(ym), eA = egr(ant), prom = meses.slice(0, 5).reduce((s, x) => s + egr(x), 0) / 5;
    const varP = eA ? Math.round((eM - eA) / eA * 100) : null;
    const cats = k.gcat.map(g => ({ g, m: neto(ym, g.id), a: neto(ant, g.id), hist: meses.map(x => neto(x, g.id)) })).filter(o => o.hist.some(v => Math.abs(v) >= 0.5) || o.a)
      .sort((x, y) => y.m - x.m || y.a - x.a);
    const max = Math.max(1, ...cats.map(o => Math.max(o.m, o.a)));
    const barras = cats.filter(o => o.m > 0 || (C2.gastComp && o.a > 0)).map(o => {
      const dif = o.m - o.a;
      return `<div class="c2-gbar" onclick="C2.gastVerCat('${o.g.id}','${ym}')" title="Ver los movimientos de ${esc(o.g.nombre)} en ${esc(nomMes(ym))}">
        <div class="c2-gbar-l"><b>${esc(o.g.nombre)}</b><span class="c2-f">${$c(o.m)}${o.a && C2.gastComp ? ` <span class="${dif > 0.5 ? 'neg' : dif < -0.5 ? 'pos' : ''}" style="font-size:var(--c2-fs-xs)">${dif > 0.5 ? '▲' : dif < -0.5 ? '▼' : '='} ${$c(Math.abs(dif))}</span>` : ''}</span></div>
        <div class="c2-gbar-t"><i style="width:${Math.max(0, o.m) / max * 100}%"></i></div>
        ${C2.gastComp ? `<div class="c2-gbar-t ant"><i style="width:${Math.max(0, o.a) / max * 100}%"></i></div>` : ''}</div>`;
    }).join('');
    const tabla = `<table class="c2-t ancha"><thead><tr><th>Categoría</th>${meses.map(x => `<th class="n">${esc(mesCorto(x))}</th>`).join('')}<th class="n">Promedio</th></tr></thead><tbody>
      ${cats.map(o => `<tr class="click" onclick="C2.gastVerCat('${o.g.id}','')"><td style="font-weight:700">${esc(o.g.nombre)}${o.g.activo ? '' : ' <span class="c2-f">(inactiva)</span>'}</td>${o.hist.map((v, i) => `<td class="n${i === 5 ? '" style="font-weight:700' : ''}">${Math.abs(v) >= 0.5 ? $c(v) : '<span class="c2-f">—</span>'}</td>`).join('')}<td class="n c2-f">${$c(o.hist.reduce((s, v) => s + v, 0) / 6)}</td></tr>`).join('')}
      <tr class="tot"><td>Total gastado (neto)</td>${meses.map(x => `<td class="n">${$c(neto(x))}</td>`).join('')}<td class="n">${$c(meses.reduce((s, x) => s + neto(x), 0) / 6)}</td></tr></tbody></table>`;
    const ult = act.filter(m => mesDe(m.fecha) === ym).sort((a, b) => (num(b.monto) || 0) - (num(a.monto) || 0)).slice(0, 8);
    return `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:4px 0 12px">
        <button class="c2-btn" onclick="C2.gastIrMes(-1)">‹</button><b style="font-size:var(--c2-fs-lg);min-width:150px;text-align:center">${esc(nombreMes(ym))}</b><button class="c2-btn" onclick="C2.gastIrMes(1)">›</button>
        ${ym !== hoy().slice(0, 7) ? `<button class="c2-btn" onclick="C2.gastMes='${hoy().slice(0, 7)}';C2.render()">Este mes</button>` : ''}
        <label class="c2m-chk" style="cursor:pointer;margin-left:6px;font-size:var(--c2-fs-sm);font-weight:700"><input type="checkbox"${C2.gastComp ? ' checked' : ''} onchange="C2.gastComp=this.checked;C2.render()"> Comparar con ${esc(nombreMes(ant))}</label>
        <span style="flex:1"></span>${w ? '<button class="c2-btn pri" onclick="C2.abrirGasto()">➕ Nuevo gasto</button>' : ''}
      </div>
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        <div class="c2-kpi c2-kpi-click" onclick="C2.gastVerCat('','${ym}')" title="Ver los movimientos del mes"><div class="l">Gastado en ${esc(nombreMes(ym))}</div><div class="v neg">${$c(eM)}</div>${ing(ym) ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">ingresos ${$c(ing(ym))} · neto ${$c(eM - ing(ym))}</div>` : ''}</div>
        ${!C2.gastComp ? '' : `<div class="c2-kpi"><div class="l">${esc(nombreMes(ant))}</div><div class="v">${$c(eA)}</div>${varP !== null ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)"><span class="${varP > 0 ? 'neg' : 'pos'}">${varP > 0 ? '▲ +' : '▼ '}${varP} %</span> este mes</div>` : ''}</div>`}
        <div class="c2-kpi"><div class="l">Promedio 5 meses anteriores</div><div class="v">${$c(prom)}</div>${prom ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">este mes ${eM > prom ? 'arriba' : 'abajo'} ${$c(Math.abs(eM - prom))}</div>` : ''}</div>
        <div class="c2-kpi"><div class="l">Categoría más alta</div><div class="v" style="font-size:var(--c2-fs-lg)">${cats[0] && cats[0].m > 0 ? esc(cats[0].g.nombre) : '—'}</div>${cats[0] && cats[0].m > 0 ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${$c(cats[0].m)} · ${eM ? Math.round(cats[0].m / eM * 100) : 0} % del mes</div>` : ''}</div>
      </div>
      <div class="c2-grid2">
        <div class="c2-card"><h3>Por categoría</h3><div class="c2-sub">${C2.gastComp ? `Barra oscura = ${esc(nombreMes(ym))} · barra clara = ${esc(nombreMes(ant))}. ` : ''}Tocá una para ver sus movimientos.</div>
          <div style="margin-top:10px">${barras || '<div class="c2-empty">Sin gastos en estos dos meses.</div>'}</div></div>
        <div class="c2-card"><h3>Los más grandes del mes</h3>
          ${ult.length ? `<table class="c2-t" style="margin-top:8px"><tbody>${ult.map(m => { const g = gcat(m.gasto_cat_id); return `<tr><td style="white-space:nowrap">${fD(m.fecha)}</td><td><b>${esc(g ? g.nombre : '—')}</b>${m.detalle ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(m.detalle)}</div>` : ''}</td><td class="n ${m.tipo === 'ingreso' ? 'pos' : 'neg'}">${m.tipo === 'ingreso' ? '+' : ''}${$c(num(m.monto))}</td></tr>`; }).join('')}</tbody></table>` : '<div class="c2-empty">Sin gastos este mes.</div>'}
        </div>
      </div>
      ${gastosSueldos(ym, ant)}
      <div class="c2-card"><h3>Últimos 6 meses</h3><div class="c2-sub">Gasto neto por categoría (egresos − ingresos). Tocá una fila para ver todos sus movimientos.</div>
        <div style="overflow-x:auto;margin-top:8px">${cats.length ? tabla : '<div class="c2-empty">Todavía no hay gastos cargados.</div>'}</div></div>`;
  }

  // ── entrada ──
  C2.init = function () {
    C2.solo = window._c2Solo || null; window._c2Solo = null;   // v3.9.168: 'empleados' = se abrió desde el Panel → Administración → Empleados (solo esa pantalla)
    if (C2.solo === 'empleados') { if (!C2.puedeEmpleados()) { toast('No tenés permisos para acceder a esta sección', 'warn'); return; } C2.seccion = 'empleados'; C2.empId = null; if (window._c2EmpTab) { C2.empTab = window._c2EmpTab; window._c2EmpTab = null; } }
    else if (!C2.puede()) { toast('No tenés permisos para acceder a esta sección', 'warn'); return; }
    C2.render();
    C2.cargar(true);
  };

  // ══════════════════════════════════════════════════════════════
  // v3.9.167 — 🗓️ PAGOS DEL DÍA (lo que arma Mariano), 📅 CALENDARIO DE PAGOS y 🧾 IVA DEL MES
  // c2_pagos: cada cosa a pagar con su fecha. Lo pagado sale de Caja y bancos (c2_movimientos.pago_id) o lo paga Terce.
  // c2_no_tocar: plata de clientes que no se puede usar (se calcula sola por operación + lo que se agrega a mano).
  // c2_iva: comprobantes de ventas y compras. SQL: pagos_iva.sql
  // ══════════════════════════════════════════════════════════════
  C2.pg = { ok: false, err: null, items: [], nt: [], iva: [], dia: null, cal: null, ivaMes: null };
  // v3.9.231: 📅 pagos programados desde Cobrar y pagar (tabla c2_pagos_prog, ver sql/pagos_programados.sql)
  C2.pp = { ok: false, err: null, items: [] };
  async function cargarProg() {
    try { const r = await SB.from('c2_pagos_prog').select('*').order('fecha'); if (r.error) throw r.error; C2.pp.items = r.data || []; C2.pp.ok = true; C2.pp.err = null; }
    catch (e) { C2.pp.ok = false; C2.pp.err = /c2_pagos_prog|does not exist|schema cache/i.test(errTxt(e)) ? 'faltaSQL' : e; C2.pp.items = []; }
  }
  function progDe(k) { return C2.pp.ok ? C2.pp.items.find(x => x.clave === k) : null; }
  // programados que siguen sin pagar: [{ r: fila programada, p: pendiente de Cobrar y pagar }]
  function progPend() {
    if (!C2.pp.ok || !C2.pp.items.length) return [];
    let T = []; try { T = C2.pendTodo(); } catch (e) { return []; }
    const by = {}; T.forEach(p => { if (p.pk) by[p.pk] = p; });
    return C2.pp.items.map(r => ({ r, p: by[r.clave], f: String(r.fecha).slice(0, 10) })).filter(x => x.p);
  }
  C2.progPend = progPend;
  // v3.9.240: todo lo «a pagar» aparece solo en Pagos del día, el día que vence (o el día que se cargó). Lo programado manda.
  const AUTO_DESDE = '2026-12-01';   // lo anterior sigue igual: se programa desde Cobrar y pagar
  function autoPend() {
    let T = []; try { T = C2.pendTodo(); } catch (e) { return []; }
    return T.filter(p => p.tipo === 'pagar' && p.pk && !p.prog && !p.sinAuto).map(p => ({ r: { clave: p.pk }, p, f: String(p.fp || p.fecha || '').slice(0, 10), auto: true })).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x.f) && x.f >= AUTO_DESDE);
  }
  C2.autoPend = autoPend;
  async function cargarPagos() {
    const k = C2.pg;
    try {
      const [a, b, c] = await Promise.all([
        _sbAll(() => SB.from('c2_pagos').select('*').order('fecha').order('id')),
        SB.from('c2_no_tocar').select('*').order('id'),
        _sbAll(() => SB.from('c2_iva').select('*').order('fecha').order('id'))
      ]);
      const e = a.error || b.error || c.error; if (e) throw e;
      k.items = a.data || []; k.nt = b.data || []; k.iva = c.data || []; k.ok = true; k.err = null;
    } catch (e) { k.ok = false; k.err = e; }
    await cargarProg();   // v3.9.231
    await cargarAprob();  // v3.9.236
  }
  // ══ v3.9.236: ✅ APROBACIÓN DE PAGOS (solo Terce = tolcese y Gustavo = golcese; lo controla la base) ══
  // Sin aprobar no se puede pagar. Si cambia la fecha o el monto después de aprobado, hay que aprobarlo de nuevo.
  C2.ap = { ok: false, err: null, items: [], sel: {} };
  const AP_USR = { tolcese: 'Terce', golcese: 'Gustavo', admin: 'Administrador' };   // v3.9.237: el Administrador también aprueba
  const esAprobador = () => !!(ME && AP_USR[String(ME.usr || '').toLowerCase()]);
  async function cargarAprob() {
    try { const r = await SB.from('c2_pagos_aprob').select('*'); if (r.error) throw r.error; C2.ap.items = r.data || []; C2.ap.ok = true; C2.ap.err = null; }
    catch (e) { C2.ap.ok = false; C2.ap.err = /c2_pagos_aprob|does not exist|schema cache/i.test(errTxt(e)) ? 'faltaSQL' : e; C2.ap.items = []; }
  }
  // estado de aprobación de un pago: { ok, cambio, por, at }
  function apEstado(clave, fecha, monto) {
    if (!C2.ap.ok) return { ok: true, sinSQL: true };
    const a = C2.ap.items.find(x => x.clave === clave);
    if (!a) return { ok: false };
    const igual = String(a.fecha).slice(0, 10) === String(fecha).slice(0, 10) && Math.abs((num(a.monto) || 0) - (num(monto) || 0)) < 0.5;
    return { ok: igual, cambio: !igual, por: AP_USR[String(a.aprobado_por).toLowerCase()] || a.aprobado_por, at: a.aprobado_at };
  }
  const apDePago = p => ({ clave: 'pg|' + p.id, fecha: String(p.fecha).slice(0, 10), monto: r2(num(p.monto) || 0) });
  const apDeProg = x => ({ clave: 'pp|' + x.r.clave, fecha: x.f, monto: r2(x.p.monto) });
  const apBadge = e => e.sinSQL ? '' : e.ok ? `<div><span class="c2-b gr" title="Aprobado el ${e.at ? fD(String(e.at).slice(0, 10)) : ''}">✅ Aprobó ${esc(e.por)}</span></div>`
    : e.cambio ? `<div><span class="c2-b re" title="Se cambió la fecha o el monto después de aprobarlo">⚠️ Cambió · falta aprobar</span></div>` : `<div><span class="c2-b am">⏳ Falta aprobar</span></div>`;
  const apFalta = () => toast('Falta que lo apruebe Terce, Gustavo o el Administrador', 'warn');
  C2.apTildar = function (k, on) { if (on) C2.ap.sel[k] = true; else delete C2.ap.sel[k]; C2.render(); };
  C2.apAprobar = async function (aprobar) {
    if (!esAprobador()) { toast('Solo Terce, Gustavo o el Administrador pueden aprobar pagos', 'warn'); return; }
    const vivos = {}; C2.pg.items.filter(p => p.estado !== 'descartado').forEach(p => { const a = apDePago(p); vivos[a.clave] = a; });
    progPend().concat(autoPend()).forEach(x => { const a = apDeProg(x); vivos[a.clave] = a; });   // v3.9.243: también lo que entra solo (antes no se podía aprobar)
    const its = Object.keys(C2.ap.sel).map(k => vivos[k]).filter(Boolean);
    if (!its.length) { toast('Tildá los pagos', 'warn'); return; }
    const r = await SB.rpc('c2_aprobar_pagos', { p_items: its, p_aprobar: !!aprobar });
    if (r.error) { toast(/c2_aprobar_pagos/.test(errTxt(r.error)) ? 'Falta correr pagos_aprobacion.sql en Supabase' : 'Error: ' + errTxt(r.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') its.forEach(a => registrarHistorial('c2_pagos_aprob', a.clave, [{ campo: aprobar ? 'pago aprobado' : 'aprobación quitada', ant: null, nuevo: a.fecha + ' · ' + a.monto }]));
    C2.ap.sel = {}; toast(its.length + (its.length !== 1 ? ' pagos ' : ' pago ') + (aprobar ? 'aprobado' + (its.length !== 1 ? 's' : '') + ' ✓' : 'sin aprobación'), 'ok');
    await cargarAprob(); C2.render();
  };
  const enDias = n => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const manana = () => { const d = new Date(); d.setDate(d.getDate() + 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const masUnMes = f => { const [y, m, d] = String(f).slice(0, 10).split('-').map(Number); const ult = new Date(y, m + 1, 0).getDate(); const x = new Date(y, m, Math.min(d, ult)); return x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'); };
  const pgDe = id => C2.pg.items.find(x => String(x.id) === String(id));
  const pgMovs = id => C2.caja.movs.filter(m => !m.anulado && String(m.pago_id || '') === String(id));
  C2.pgCalc = function (p) {
    const ms = pgMovs(p.id), pagadoCaja = ms.reduce((a, m) => a + (num(m.monto) || 0), 0);
    const terce = num(p.pagado_terce) || 0, monto = num(p.monto) || 0;
    const transf = ms.filter(m => (cuenta(m.cuenta_id) || {}).tipo !== 'efectivo').reduce((a, m) => a + (num(m.monto) || 0), 0);
    const falta = p.estado === 'pagado' ? 0 : Math.max(Math.round((monto - pagadoCaja - terce) * 100) / 100, 0);   // v3.9.176: 'pagado' = histórico cargado ya pagado
    const estado = p.estado === 'descartado' ? 'descartado' : falta < 0.5 ? 'pagado' : (pagadoCaja + terce) > 0 ? 'parcial' : 'pendiente';
    return { p, monto, ms, pagadoCaja, transf, efectivo: pagadoCaja - transf, terce, falta, estado, vencido: estado !== 'pagado' && estado !== 'descartado' && String(p.fecha) < hoy() };
  };
  const pgBadge = x => x.estado === 'pagado' ? '<span class="c2-b gr">Pagado</span>' : x.estado === 'descartado' ? '<span class="c2-b gy">Descartado</span>' : x.vencido ? '<span class="c2-b re">Vencido</span>' : x.estado === 'parcial' ? '<span class="c2-b am">Pago parcial</span>' : '<span class="c2-b bl">A pagar</span>';
  const pgPuede = () => C2.puedeEscribir();

  // ── plata de clientes que no se puede tocar ──
  C2.noTocar = function () {
    const ex = new Set(C2.pg.nt.filter(x => x.tipo === 'excluir' && x.activo).map(x => x.ref));
    const ops = {};
    C2.caja.movs.filter(m => !m.anulado && (m.soc_id || m.cba_tramite_id)).forEach(m => {
      const ref = m.soc_id ? 'soc:' + m.soc_id : 'cba:' + m.cba_tramite_id;
      const o = ops[ref] || (ops[ref] = { ref, ing: 0, egr: 0 });
      if (m.tipo === 'ingreso') o.ing += num(m.monto) || 0; else if (m.tipo === 'egreso') o.egr += num(m.monto) || 0;
    });
    const L = Object.values(ops).map(o => {
      let nom = '—', sub = '', fact = 0;
      if (o.ref.startsWith('soc:')) {
        const s = C2.soc.socs.find(x => 'soc:' + x.id === o.ref);
        if (s) { nom = s.nombre_sociedad || '—'; sub = (s.tipo === 'johndeere' ? 'John Deere' : 'Sociedad') + (s.nro_tramite ? ' · ' + s.nro_tramite : ''); const x = C2.socCalc(s); if (x.facturada) fact = x.total; }
      } else {
        const t = cbaT(o.ref.slice(4)); if (t) { nom = t.comprador || t.dominio || '—'; sub = 'Córdoba · ' + (t.dominio || '') + (t.nro_tramite ? ' · ' + t.nro_tramite : ''); }
      }
      const saldo = Math.round((o.ing - o.egr - fact) * 100) / 100;
      return { ...o, nom, sub, fact, saldo, excl: ex.has(o.ref) };
    }).filter(o => o.saldo >= 0.5).sort((a, b) => b.saldo - a.saldo);
    const man = C2.pg.nt.filter(x => x.tipo === 'manual' && x.activo);
    const total = L.filter(o => !o.excl).reduce((a, o) => a + o.saldo, 0) + man.reduce((a, x) => a + (num(x.monto) || 0), 0);
    return { L, man, total: Math.round(total * 100) / 100 };
  };

  // ── 🗓️ PAGOS DEL DÍA ──
  // ══ v3.9.252: 📧 FOTO CONTABLE para el mail diario (tabla c2_foto_contable · función mail-contable) ══
  // Lo que necesita los cálculos del sistema (pendientes, Pagos del día, resultado del mes, retiros de socios, semana por área)
  // se guarda una vez por día (se pisa durante el día) cuando alguien tiene Contabilidad abierta. Saldos y movimientos los lee el mail directo de la base.
  const fotoArea = m => m.solicitud_id ? 'Comercializadora' : (String(descMov(m)).split(' · ')[0] || '—').replace(/^Pagos$/, 'Pagos del día');
  const fotoSemana = (desde, hasta) => {
    const A = {}; let ing = 0, egr = 0;
    C2.caja.movs.filter(m => !m.anulado && (m.tipo === 'ingreso' || m.tipo === 'egreso') && String(m.fecha) >= desde && String(m.fecha) <= hasta).forEach(m => {
      const v = num(m.monto) || 0, a = fotoArea(m), o = A[a] || (A[a] = [0, 0]);
      if (m.tipo === 'ingreso') { o[0] += v; ing += v; } else { o[1] += v; egr += v; }
    });
    Object.values(A).forEach(o => { o[0] = r2(o[0]); o[1] = r2(o[1]); });
    return { desde, hasta, ing: r2(ing), egr: r2(egr), areas: A };
  };
  C2.fotoContable = function () {
    const hoyF = hoy(), en7 = enDias(7), ym = hoyF.slice(0, 7);
    const sumD = (f, n) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    const apTxt = e => e.sinSQL ? '' : e.ok ? 'aprobado' : e.cambio ? 'cambió' : 'falta aprobar';
    const ps = C2.puedeSeccion; C2.puedeSeccion = () => true;   // la foto es de toda la empresa, aunque el que la abre vea menos
    try {
      // descripciones de los movimientos recientes (el mail las usa para los de hoy)
      const desde8 = sumD(hoyF, -8), desc = {};
      C2.caja.movs.filter(m => String(m.fecha) >= desde8 || String(m.created_at || '').slice(0, 10) >= desde8 || String(m.anulado_at || '').slice(0, 10) >= desde8).forEach(m => { try { desc[m.id] = descMov(m); } catch (e) { } });
      // Pagos del día: vencidos + próximos 7 días (lo cargado a mano + lo programado + lo «a pagar» automático)
      const pagos = [];
      if (C2.pg.ok) C2.pg.items.filter(p => p.estado !== 'descartado' && String(p.fecha) <= en7).map(C2.pgCalc).filter(x => x.falta >= 0.5)
        .forEach(x => { const a = apDePago(x.p); pagos.push({ f: String(x.p.fecha).slice(0, 10), area: 'Pagos del día', quien: x.p.a_quien || '', det: x.p.detalle || '', monto: r2(x.falta), ap: apTxt(apEstado(a.clave, a.fecha, a.monto)) }); });
      progPend().concat(autoPend()).filter(x => x.f <= en7).forEach(x => { const a = apDeProg(x), pk = String((x.p && x.p.pk) || ''); pagos.push({ f: x.f, area: x.p.area, quien: x.p.quien, det: x.p.det, monto: r2(x.p.monto), ap: apTxt(apEstado(a.clave, a.fecha, a.monto)), ref: /^cba\|/.test(pk) ? 'cba:' + pk.split('|')[1] : null }); });
      pagos.sort((a, b) => a.f.localeCompare(b.f) || b.monto - a.monto);
      // lo que falta cobrar, por área (y lo de más de 30 días)
      const T = C2.pendTodo(), lim30 = sumD(hoyF, -30), cobrar = {}, viejas = [];
      T.filter(p => p.tipo === 'cobrar').forEach(p => { const o = cobrar[p.area] || (cobrar[p.area] = { n: 0, monto: 0, n30: 0, m30: 0 }); o.n++; o.monto = r2(o.monto + p.monto);
        if (p.fecha && p.fecha < lim30) { o.n30++; o.m30 = r2(o.m30 + p.monto); viejas.push({ area: p.area, quien: p.quien, det: p.det, monto: r2(p.monto), f: p.fecha }); } });
      viejas.sort((a, b) => b.monto - a.monto);
      const sinFecha = T.filter(p => p.tipo === 'pagar' && p.sinAuto).length;
      // resultado del mes (igual que Resumen del mes) y el del mes anterior para comparar
      const res = F => F ? { mes: F.mes, total: r2(F.resultado), areas: [['Comercializadora (ganancia cobrada)', F.ops.gananciaCobrada], ['Copias Registrales', F.copias.resultado], ['Empleado de Banco', F.empbanco.resultado], ['Informes Banco', F.infbanco.resultado],
        ['Cancelación de Prendas', F.cancel.resultado], ['Resto del País', F.restopais.resultado], ['Sociedades', F.sociedades.resultado], ['John Deere', F.johndeere.resultado], ['Trámites Córdoba', F.tramites.resultado],
        ['Formularios y escribanía', F.formesc.resultado], ['Facturas propias', F.facprop.resultado], ['Gastos', F.gastos.total], ['Sueldos (costo empresa)', -F.sueldos.costo], ['Impuesto a las Ganancias', -F.ganancias.pagado], ['Retenciones IIBB', -F.ganancias.iibb]]
        .map(([n, v]) => [n, r2(num(v) || 0)]).filter(x => Math.abs(x[1]) >= 0.5) } : null;
      let rMes = null, rAnt = null; try { rMes = res(C2.fotoMes(ym)); } catch (e) { console.warn('foto mes', e); }
      const ymAnt = sumD(ym + '-01', -1).slice(0, 7); try { rAnt = res(C2.fotoMes(ymAnt)); } catch (e) { }
      // retiros y pagos de socios del mes
      const socios = (C2.sg && C2.sg.items ? C2.sg.items : []).filter(g => !g.anulado && g.socio !== 'oficina' && String(g.periodo) === ym).map(C2.sgCalc)
        .map(x => ({ socio: SOCIO_NOM[x.g.socio] || x.g.socio, rubro: x.g.rubro || '', det: x.g.detalle || '', monto: r2(x.monto), pagado: r2(x.pagado), falta: r2(x.falta) }));
      // semana actual (lunes a hoy) contra los mismos días de la semana anterior
      const dw = (new Date(hoyF + 'T12:00:00').getDay() + 6) % 7, lun = sumD(hoyF, -dw);
      const semana = { act: fotoSemana(lun, hoyF), ant: fotoSemana(sumD(lun, -7), sumD(hoyF, -7)) };
      let nt = 0, ntCubre = 0;
      try {
        const N = C2.noTocar(); nt = r2(N.total || 0);
        // v3.9.254: los gastos de un trámite que el cliente ya pagó están dentro de «no se puede tocar»: no se restan dos veces
        const resta = {}; N.L.filter(o => !o.excl).forEach(o => { resta[o.ref] = o.saldo; });
        pagos.forEach(p => { if (p.ref && resta[p.ref] > 0) { const c = Math.min(p.monto, resta[p.ref]); resta[p.ref] -= c; p.cubre = r2(c); ntCubre += c; } });
        ntCubre = r2(ntCubre);
      } catch (e) { }
      return { v: 1, ntCubre, dia: hoyF, tomada: new Date().toISOString(), cargado: C2._cargadoAt || null, usuario: quien(), desc, pagos, noTocar: nt, cobrar, viejas: viejas.slice(0, 20), esperan: sinFecha, mes: rMes, mesAnt: rAnt, socios, semana };
    } finally { C2.puedeSeccion = ps; }
  };
  C2.fotoGuardar = async function () {
    try {
      if (!C2.cargado || !C2.caja.ok || C2.cargando) return;
      if (!C2._cargadoAt || Date.now() - Date.parse(C2._cargadoAt) > 3 * 3600e3) return;   // datos viejos (pestaña abierta de hace rato): no pisa la foto
      // si el que la abre no ve Socios, igual la foto lleva los retiros (solo van a la foto, que leen Terce, Gustavo y admin)
      let sgBk = null;
      if (!C2.sg.ok) { const q = await _sbAll(() => SB.from('c2_socios_gastos').select('*').order('periodo').order('id')); if (!q.error) { sgBk = { ok: C2.sg.ok, err: C2.sg.err, items: C2.sg.items }; Object.assign(C2.sg, { ok: true, err: null, items: q.data || [] }); } }
      let F; try { F = C2.fotoContable(); } finally { if (sgBk) Object.assign(C2.sg, sgBk); }
      const r = await SB.rpc('c2_foto_guardar', { p_dia: F.dia, p_datos: F });
      if (r.error && !/c2_foto|does not exist|schema cache/i.test(errTxt(r.error))) console.warn('foto contable', r.error);
    } catch (e) { console.warn('foto contable', e); }
  };
  if (!C2._fotoTimer) C2._fotoTimer = setInterval(() => { if (document.visibilityState !== 'hidden') C2.fotoGuardar(); }, 15 * 60e3);
  function vistaPagos() {
    if (!C2.pg.ok) return kicker() + '<div class="c2-h1">Pagos del día</div>' + (C2.pg.err ? (/c2_pagos|c2_no_tocar|c2_iva|pago_id/.test(errTxt(C2.pg.err)) ? avisoSQL('Pagos', 'pagos_iva.sql') : avisoCarga('los pagos', C2.pg.err)) : '');
    const w = pgPuede(), dia = C2.pg.dia || (C2.pg.dia = manana());
    const L = C2.pg.items.filter(p => String(p.fecha) === dia && p.estado !== 'descartado').map(C2.pgCalc);
    const venc = C2.pg.items.filter(p => String(p.fecha) < dia && p.estado !== 'descartado').map(C2.pgCalc).filter(x => x.falta >= 0.5);
    // v3.9.231: lo programado desde Cobrar y pagar para ese día (y lo de días anteriores que no se pagó)
    const PR = progPend().concat(autoPend()), prDia = PR.filter(x => x.f === dia), prVenc = PR.filter(x => x.f < dia), prTot = a => a.reduce((t, x) => t + x.p.monto, 0);
    const verCaja = C2.caja.ok && C2.puedeSeccion('caja');
    const ctas = verCaja ? C2.caja.cuentas.filter(c => c.activa) : [];
    const bancos = ctas.filter(c => c.tipo !== 'efectivo').reduce((a, c) => a + C2.saldoCuenta(c), 0), efvo = ctas.filter(c => c.tipo === 'efectivo').reduce((a, c) => a + C2.saldoCuenta(c), 0);
    const NT = C2.noTocar(), aPagar = L.concat(venc).reduce((a, x) => a + x.falta, 0) + prTot(prDia) + prTot(prVenc);
    const disp = bancos + efvo - NT.total - aPagar;
    const tot = L.reduce((a, x) => ({ m: a.m + x.monto, t: a.t + x.transf, e: a.e + x.efectivo, te: a.te + x.terce, f: a.f + x.falta }), { m: 0, t: 0, e: 0, te: 0, f: 0 });
    tot.m += prTot(prDia); tot.f += prTot(prDia);
    const kq = k => esc(k).replace(/'/g, "\\'");
    const filaPr = (x, v) => { const a = apDeProg(x), ae = apEstado(a.clave, a.fecha, a.monto); return `<tr${v ? ' style="background:var(--c2-neg-bg)"' : ''}>${chk(a, true)}<td>${v ? fD(x.f) + '<br>' : ''}<b>${x.auto ? '' : '📅 '}${esc(x.p.quien)}</b><div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(x.p.area)} · ${esc(x.p.det)}${x.auto ? '' : ' · programado en Cobrar y pagar'}</div></td>
      <td class="n">${$c(x.p.monto)}</td><td class="n">—</td><td class="n">—</td><td class="n">—</td><td class="n" style="font-weight:800">${$c(x.p.monto)}</td><td style="font-size:var(--c2-fs-xs)">${x.p.alias ? '🏦 ' + esc(x.p.alias) : ''}</td>
      <td>${v ? '<span class="c2-b re">Vencido</span>' : x.auto ? '<span class="c2-b bl">A pagar</span>' : '<span class="c2-b am">Programado</span>'}${apBadge(ae)}</td>
      <td class="n" style="white-space:nowrap">${w ? `${ae.ok ? `<button class="c2-btn pri" style="padding:4px 10px" onclick="C2.progPagar('${kq(x.r.clave)}')">${x.p.pg || x.p.pagar ? '💸 Pagar' : 'Ir a pagar ›'}</button> ` : ''}<button class="c2-btn" style="padding:4px 8px" title="${x.auto ? 'Programarle otra fecha' : 'Cambiar la fecha o sacarla'}" onclick="C2.cpProgramar(['${kq(x.r.clave)}'])">📅</button>` : ''}</td></tr>`; };
    const apr = esAprobador() && C2.ap.ok;
    const chk = (a, pend) => apr ? `<td style="width:28px">${pend ? `<input type="checkbox"${C2.ap.sel[a.clave] ? ' checked' : ''} onchange="C2.apTildar('${esc(a.clave).replace(/'/g, "\\'")}',this.checked)" title="Tildar para aprobar" style="width:17px;height:17px">` : ''}</td>` : '';
    const fila = x => { const a = apDePago(x.p), ae = apEstado(a.clave, a.fecha, a.monto), pend = x.falta >= 0.5; return `<tr${x.vencido ? ' style="background:var(--c2-neg-bg)"' : ''}>${chk(a, pend)}<td>${x.vencido ? fD(x.p.fecha) + '<br>' : ''}<b>${esc(x.p.detalle)}</b>${x.p.a_quien ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(x.p.a_quien)}</div>` : ''}${x.p.obs ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(x.p.obs)}</div>` : ''}</td>
      <td class="n">${$c(x.monto)}</td><td class="n">${x.transf ? $c(x.transf) : '—'}</td><td class="n">${x.efectivo ? $c(x.efectivo) : '—'}</td><td class="n">${x.terce ? $c(x.terce) : '—'}</td><td class="n" style="font-weight:800">${x.falta >= 0.5 ? $c(x.falta) : '—'}</td>
      <td style="font-size:var(--c2-fs-xs)">${esc(x.p.cuenta_ref || '')}</td><td>${pgBadge(x)}${pend ? apBadge(ae) : ''}</td>
      <td class="n" style="white-space:nowrap">${w && pend && ae.ok ? `<button class="c2-btn pri" style="padding:4px 10px" onclick="C2.pgPagar(${x.p.id})">💸 Pagar</button>` : ''}${w ? ` <button class="c2-btn" style="padding:4px 8px" onclick="C2.pgEditar(${x.p.id})">✏️</button>` : ''}</td></tr>`; };
    return `${kicker()}<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div><div class="c2-h1">Pagos del día</div><div class="c2-sub">Lo que hay que pagar ese día: lo cargado acá y todo lo «a pagar» del sistema (retiros de socios, oficina, sueldos y vacaciones, cuotas, gastos) el día que vence o, si no tiene vencimiento, el día que se cargó. Al pagar queda en Caja y bancos; lo que paga Terce de su bolsillo no toca Caja.</div></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><button class="c2-btn" onclick="C2.pgDia(-1)">◀</button><input type="date" value="${dia}" onchange="C2.pg.dia=this.value;C2.render()" style="border:1.5px solid var(--line);border-radius:8px;padding:6px 9px"><button class="c2-btn" onclick="C2.pgDia(1)">▶</button>
          ${w ? `<button class="c2-btn pri" onclick="C2.pgNuevo('${dia}')">＋ Agregar gasto</button>` : ''}</div></div>
      ${verCaja ? `<div class="c2-kpis">
        <div class="c2-kpi"><div class="l">Saldo en bancos</div><div class="v">${$c(bancos)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${ctas.filter(c => c.tipo !== 'efectivo').map(c => esc(c.nombre.replace(/ GOLCESE GROUP SAS/i, '')) + ' ' + $c(C2.saldoCuenta(c))).join('<br>')}</div></div>
        <div class="c2-kpi"><div class="l">Efectivo</div><div class="v">${$c(efvo)}</div></div>
        <div class="c2-kpi"><div class="l">No se puede tocar</div><div class="v" style="color:var(--c2-neg)">${$c(NT.total)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">plata de clientes · <a href="#" onclick="C2.pg.verNT=!C2.pg.verNT;C2.render();return false">${C2.pg.verNT ? 'ocultar' : 'ver detalle'}</a></div></div>
        <div class="c2-kpi"><div class="l">A pagar${venc.length ? ' (con vencidos)' : ''}</div><div class="v" style="color:var(--c2-pend)">${$c(aPagar)}</div></div>
        <div class="c2-kpi" style="border-color:${disp < 0 ? 'var(--c2-neg)' : 'var(--c2-pos)'}"><div class="l">Disponible</div><div class="v" style="color:${disp < 0 ? 'var(--c2-neg)' : 'var(--c2-pos)'}">${$c(disp)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">bancos + efectivo − no tocar − a pagar</div></div>
      </div>` : ''}
      ${verCaja && C2.pg.verNT ? vistaNoTocar(NT, w) : ''}
      ${venc.length + prVenc.length ? `<div class="c2-note" style="background:var(--c2-neg-bg);margin:0 0 12px">⏰ ${venc.length + prVenc.length} pago${venc.length + prVenc.length === 1 ? '' : 's'} de días anteriores sin pagar (${$c(venc.reduce((a, x) => a + x.falta, 0) + prTot(prVenc))}). Están arriba en rojo.</div>` : ''}
      ${(() => { const pendAp = venc.concat(L).filter(x => x.falta >= 0.5).map(x => { const a = apDePago(x.p); return apEstado(a.clave, a.fecha, a.monto); }).concat(prVenc.concat(prDia).map(x => { const a = apDeProg(x); return apEstado(a.clave, a.fecha, a.monto); })).filter(e => !e.ok && !e.sinSQL).length;
        const nSel = Object.keys(C2.ap.sel).length;
        return C2.ap.err === 'faltaSQL' ? `<div class="c2-note" style="margin:0 0 12px">Para aprobar pagos falta correr <b>sql/pagos_aprobacion.sql</b>.</div>`
          : apr ? `<div class="c2-note" style="margin:0 0 12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap">${nSel ? `<b>${nSel} tildado${nSel !== 1 ? 's' : ''}</b><button class="c2-btn pri" onclick="C2.apAprobar(true)">✅ Aprobar</button><button class="c2-btn" onclick="C2.apAprobar(false)">✕ Quitar aprobación</button><button class="c2-btn" onclick="C2.ap.sel={};C2.render()">Destildar</button>` : `<span>${pendAp ? `<b>${pendAp} pago${pendAp !== 1 ? 's' : ''} sin aprobar.</b> ` : ''}Tildá los pagos y tocá <b>✅ Aprobar</b>. Sin tu aprobación no se pueden pagar.</span>`}</div>`
          : pendAp ? `<div class="c2-note" style="background:var(--c2-pend-bg);margin:0 0 12px">⏳ ${pendAp} pago${pendAp !== 1 ? 's' : ''} sin aprobar: hasta que Terce, Gustavo o el Administrador ${pendAp !== 1 ? 'los aprueben' : 'lo apruebe'} no se ${pendAp !== 1 ? 'pueden' : 'puede'} pagar.</div>` : ''; })()}
      <div class="c2-card"><h3>${esc(diaNom(dia))}</h3>
        ${L.length || venc.length || prDia.length || prVenc.length ? `<div style="overflow-x:auto"><table class="c2-t" style="margin-top:8px"><thead><tr>${apr ? '<th></th>' : ''}<th>Gasto</th><th class="n">A abonar</th><th class="n">Transferencia</th><th class="n">Efectivo</th><th class="n">Paga Terce</th><th class="n">Falta pagar</th><th>Cuenta</th><th>Estado</th><th></th></tr></thead><tbody>
          ${venc.map(fila).join('')}${prVenc.map(x => filaPr(x, true)).join('')}${L.map(fila).join('')}${prDia.map(x => filaPr(x, false)).join('')}
          <tr class="tot">${apr ? '<td></td>' : ''}<td>Total del día</td><td class="n">${$c(tot.m)}</td><td class="n">${$c(tot.t)}</td><td class="n">${$c(tot.e)}</td><td class="n">${$c(tot.te)}</td><td class="n">${$c(tot.f)}</td><td colspan="3"></td></tr></tbody></table></div>`
        : `<div class="c2-f" style="padding:14px 0">No hay nada cargado para este día.${w ? ' Tocá ＋ Agregar gasto.' : ''}</div>`}
      </div>`;
  }
  const DIAS_N = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const diaNom = f => { const d = new Date(String(f).slice(0, 10) + 'T12:00:00'); return (DIAS_N[d.getDay()] || '').replace(/^./, c => c.toUpperCase()) + ' ' + fD(f) + (f === hoy() ? ' · hoy' : f === manana() ? ' · mañana' : ''); };
  C2.pgDia = function (n) { const d = new Date((C2.pg.dia || manana()) + 'T12:00:00'); d.setDate(d.getDate() + n); C2.pg.dia = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); C2.render(); };
  function vistaNoTocar(NT, w) {
    return `<div class="c2-card" style="margin-bottom:12px"><h3>Plata de clientes que no se puede tocar</h3>
      <div class="c2-sub">Sale sola de la plata de cada trámite (Sociedades, John Deere y Córdoba): lo que entregó el cliente menos lo gastado (y, si ya se le facturó, menos la factura). Si una ya es plata nuestra, tocá “No contar”. Abajo podés sumar otras cosas a mano (un cheque, una deuda).</div>
      <table class="c2-t" style="margin-top:8px"><thead><tr><th>Cliente</th><th class="n">Entregó</th><th class="n">Gastado</th><th class="n">Facturado</th><th class="n">Saldo</th><th></th></tr></thead><tbody>
      ${NT.L.map(o => `<tr${o.excl ? ' style="opacity:.5"' : ''}><td><b>${esc(o.nom)}</b><div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(o.sub)}</div></td><td class="n">${$c(o.ing)}</td><td class="n">${$c(o.egr)}</td><td class="n">${o.fact ? $c(o.fact) : '—'}</td><td class="n" style="font-weight:800">${$c(o.saldo)}</td>
        <td class="n">${w ? `<button class="c2-btn" style="padding:3px 9px" onclick="C2.ntExcluir('${esc(o.ref)}',${o.excl ? 'false' : 'true'})">${o.excl ? 'Volver a contar' : 'No contar'}</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="6" class="c2-f">Ninguna operación tiene plata de clientes sin usar.</td></tr>'}
      ${NT.man.map(x => `<tr><td><b>${esc(x.detalle || '—')}</b><div class="c2-f" style="font-size:var(--c2-fs-xs)">agregado a mano</div></td><td colspan="3"></td><td class="n" style="font-weight:800">${$c(num(x.monto))}</td><td class="n">${w ? `<button class="c2-btn" style="padding:3px 9px" onclick="C2.ntQuitar(${x.id})">Quitar</button>` : ''}</td></tr>`).join('')}
      <tr class="tot"><td>Total que no se puede tocar</td><td colspan="3"></td><td class="n">${$c(NT.total)}</td><td></td></tr></tbody></table>
      ${w ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><input id="c2nt-d" placeholder="Ej.: cheque Grand Vin (vence 30/12)" style="flex:1;min-width:200px;border:1.5px solid var(--line);border-radius:8px;padding:7px 10px"><input id="c2nt-m" inputmode="decimal" placeholder="$ 0" style="width:130px;border:1.5px solid var(--line);border-radius:8px;padding:7px 10px;text-align:right"><button class="c2-btn" onclick="C2.ntAgregar()">＋ Agregar</button></div>` : ''}</div>`;
  }
  C2.ntExcluir = async function (ref, si) {
    if (!pgPuede()) return;
    const ya = C2.pg.nt.find(x => x.tipo === 'excluir' && x.ref === ref);
    const r = ya ? await SB.from('c2_no_tocar').update({ activo: si }).eq('id', ya.id) : await SB.from('c2_no_tocar').insert({ tipo: 'excluir', ref, activo: true, creado_por: quien() });
    if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
    await cargarPagos(); C2.render();
  };
  C2.ntAgregar = async function () {
    if (!pgPuede()) return;
    const d = String(val('c2nt-d') || '').trim(), m = numIn(val('c2nt-m'));
    if (!d || !m || m <= 0) { toast('Poné qué es y el monto', 'warn'); return; }
    const r = await SB.from('c2_no_tocar').insert({ tipo: 'manual', detalle: d, monto: m, creado_por: quien() });
    if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_no_tocar', 'manual', [{ campo: 'no tocar · agregado', ant: null, nuevo: d + ' · ' + m }]);
    await cargarPagos(); C2.render();
  };
  C2.ntQuitar = async function (id) {
    if (!pgPuede() || !confirm('¿Quitar de la plata que no se puede tocar?')) return;
    const r = await SB.from('c2_no_tocar').update({ activo: false }).eq('id', id);
    if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
    await cargarPagos(); C2.render();
  };

  // ── alta / edición de un pago ──
  C2.pgNuevo = function (fecha) { C2.pgEditar(null, fecha); };
  C2.pgEditar = function (id, fecha, fijo) {
    if (!pgPuede()) return;
    const p = id ? pgDe(id) : null, x = p ? C2.pgCalc(p) : null;
    C2.modal(p ? '✏️ ' + esc(p.detalle) : '＋ Gasto a pagar', `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l" style="grid-column:1/-1">Qué es *<input type="text" id="c2pg-d" value="${esc(p ? p.detalle : '')}" placeholder="Ej.: expensas oficina / honorarios Alicia"></label>
        <label class="c2m-l">Fecha de pago *<input type="date" id="c2pg-f" value="${esc(p ? p.fecha : (fecha || manana()))}"></label>
        <label class="c2m-l">A abonar *<input type="text" inputmode="decimal" id="c2pg-m" value="${p ? fmtIn(num(p.monto)) : ''}" placeholder="$ 0"></label>
        <label class="c2m-l">A quién<input type="text" id="c2pg-q" value="${esc(p ? p.a_quien || '' : '')}" placeholder="Ej.: Ecogas"></label>
        <label class="c2m-l">Cuenta / CBU / alias<input type="text" id="c2pg-c" value="${esc(p ? p.cuenta_ref || '' : '')}"></label>
        <label class="c2m-l">Se repite<select id="c2pg-r"><option value="no">No, es una sola vez</option><option value="mensual"${(p && p.repite === 'mensual') || (!p && fijo) ? ' selected' : ''}>Todos los meses (al pagarlo se agenda el del mes que viene)</option></select></label>
        <label class="c2m-l">Lo paga Terce de su bolsillo<input type="text" inputmode="decimal" id="c2pg-t" value="${p && num(p.pagado_terce) ? fmtIn(num(p.pagado_terce)) : ''}" placeholder="$ 0"></label>
        <label class="c2m-l" style="grid-column:1/-1">Observación<input type="text" id="c2pg-o" value="${esc(p ? p.obs || '' : '')}" placeholder="Ej.: ver con Gustavo"></label>
        ${!x || !x.pagadoCaja ? `<label style="grid-column:1/-1;display:flex;gap:6px;align-items:center;font-size:var(--c2-fs-sm)"><input type="checkbox" id="c2pg-h"${p && p.estado === 'pagado' ? ' checked' : ''}> Ya está pagado (histórico: queda registrado y no mueve Caja)</label>` : ''}
      </div>
      ${x && x.pagadoCaja ? `<div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Ya tiene ${$c(x.pagadoCaja)} pagados en Caja.</div>` : ''}`,
      `${p && x && !x.pagadoCaja ? `<button class="c2-btn" style="color:var(--c2-neg);border-color:var(--c2-neg-line)" onclick="C2.pgDescartar(${p.id})">Descartar</button>` : ''}<button class="c2-btn pri" onclick="C2.pgGuardar(${p ? p.id : 'null'})">Guardar</button>`);
  };
  C2.pgGuardar = async function (id) {
    if (!pgPuede()) return;
    const p = id ? pgDe(id) : null;
    const row = { detalle: String(val('c2pg-d') || '').trim(), fecha: val('c2pg-f'), monto: numIn(val('c2pg-m')), a_quien: String(val('c2pg-q') || '').trim() || null, cuenta_ref: String(val('c2pg-c') || '').trim() || null,
      repite: val('c2pg-r') === 'mensual' ? 'mensual' : 'no', pagado_terce: numIn(val('c2pg-t')) || 0, obs: String(val('c2pg-o') || '').trim() || null };
    if (document.getElementById('c2pg-h')) row.estado = val('c2pg-h') ? 'pagado' : 'pendiente';   // v3.9.176
    if (!row.detalle) return mErr('Poné qué es');
    if (!row.fecha) return mErr('Poné la fecha de pago');
    if (row.monto === null || row.monto < 0) return mErr('El monto no es válido');
    if (row.pagado_terce < 0) return mErr('Lo que paga Terce no es válido');
    if (p) { const x = C2.pgCalc(p); if (row.monto + 0.5 < x.pagadoCaja + row.pagado_terce) return mErr('El monto no puede ser menor a lo ya pagado (' + $c(x.pagadoCaja + row.pagado_terce) + ')'); }
    bloquear(true); mErr('');
    const r = p ? await SB.from('c2_pagos').update({ ...row, actualizado_por: quien(), updated_at: new Date().toISOString() }).eq('id', p.id)
      : await SB.from('c2_pagos').insert({ ...row, creado_por: quien() }).select().single();
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_pagos', p ? p.id : (r.data && r.data.id), p ? [{ campo: 'pago · editado', ant: p.detalle + ' · ' + p.monto, nuevo: row.detalle + ' · ' + row.monto }] : [{ campo: 'pago · nuevo', ant: null, nuevo: row.fecha + ' · ' + row.detalle + ' · ' + row.monto }]);
    if (p && p.repite === 'mensual' && row.pagado_terce !== (num(p.pagado_terce) || 0)) await pgSiguiente({ ...p, ...row });
    C2.cerrarModal(); toast('Guardado ✓', 'ok'); await cargarPagos(); C2.render();
  };
  C2.pgDescartar = async function (id) {
    if (!pgPuede() || !confirm('¿Descartar este gasto? No se paga y sale de la lista.')) return;
    const r = await SB.from('c2_pagos').update({ estado: 'descartado', actualizado_por: quien(), updated_at: new Date().toISOString() }).eq('id', id);
    if (r.error) return mErr('Error: ' + errTxt(r.error));
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_pagos', id, [{ campo: 'pago · descartado', ant: null, nuevo: (pgDe(id) || {}).detalle || '' }]);
    C2.cerrarModal(); toast('Descartado', 'ok'); await cargarPagos(); C2.render();
  };
  // si se repite todos los meses y quedó pagado: agenda el del mes que viene (una sola vez)
  async function pgSiguiente(p) {
    if (p.repite !== 'mensual') return;
    await cargarCaja(); await cargarPagos();
    const x = C2.pgCalc(pgDe(p.id) || p); if (x.falta >= 0.5) return;
    const sig = masUnMes(p.fecha);
    if (C2.pg.items.some(q => q.id !== p.id && q.detalle === p.detalle && String(q.fecha) === sig)) return;
    await SB.from('c2_pagos').insert({ fecha: sig, detalle: p.detalle, a_quien: p.a_quien, monto: p.monto, cuenta_ref: p.cuenta_ref, repite: 'mensual', obs: p.obs, creado_por: quien() });
  }
  C2.pgPagar = function (id) {
    if (!pgPuede()) return;
    const p = pgDe(id); if (!p) return; const x = C2.pgCalc(p);
    { const a = apDePago(p); if (!apEstado(a.clave, a.fecha, a.monto).ok) { apFalta(); return; } }   // v3.9.236
    const cats = C2.caja.gcat.filter(c => c.activa !== false);
    C2.modal('💸 Pagar · ' + esc(p.detalle), `
      <div style="font-size:var(--c2-fs);margin-bottom:10px">${esc(diaNom(p.fecha))}${p.a_quien ? ' · ' + esc(p.a_quien) : ''} · falta <b>${$c(x.falta)}</b></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Monto<input type="text" inputmode="decimal" id="c2pp-m" value="${fmtIn(x.falta)}"></label>
        <label class="c2m-l">Fecha<input type="date" id="c2pp-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Sale de (transferencia o efectivo)<select id="c2pp-c">${optCuentas(C2._ultCuenta || '')}</select></label>
        <label class="c2m-l">Categoría de gasto<select id="c2pp-g"><option value="">— Sin categoría (no suma en Gastos) —</option>${cats.map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('')}</select></label>
        <label class="c2m-l" style="grid-column:1/-1">Detalle<input type="text" id="c2pp-d" value="${esc(p.detalle + (p.a_quien ? ' · ' + p.a_quien : ''))}"></label>
      </div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Queda en Caja y bancos. Si lo paga Terce de su bolsillo, cargalo con ✏️ en “Lo paga Terce”.${p.repite === 'mensual' ? ' Cuando queda pagado entero, se agenda el del mes que viene.' : ''}</div>`,
      `<button class="c2-btn pri" onclick="C2.pgConfirmarPago(${p.id})">Registrar pago</button>`);
  };
  C2.pgConfirmarPago = async function (id) {
    if (!pgPuede()) return;
    const p = pgDe(id); if (!p) return; const x = C2.pgCalc(p);
    const monto = numIn(val('c2pp-m')), fecha = val('c2pp-f'), cta = val('c2pp-c'), cat = val('c2pp-g');
    if (!monto || monto <= 0) return mErr('El monto tiene que ser mayor a cero');
    if (monto > x.falta + 0.5) return mErr('El monto supera lo que falta (' + $c(x.falta) + ')');
    const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    bloquear(true); mErr('');
    const r = await SB.from('c2_movimientos').insert({ fecha, tipo: 'egreso', cuenta_id: Number(cta), monto, detalle: String(val('c2pp-d') || '').trim() || null, creado_por: quien(), pago_id: p.id, gasto_cat_id: cat ? Number(cat) : null });
    if (r.error) { bloquear(false); return mErr(/pago_id/.test(errTxt(r.error)) ? 'Falta correr pagos_iva.sql en Supabase' : 'Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_pagos', p.id, [{ campo: 'pago · pagado', ant: null, nuevo: monto + ' · ' + ((cuenta(cta) || {}).nombre || '') }]);
    C2._ultCuenta = cta; C2.cerrarModal(); toast('Pago registrado en Caja ✓', 'ok');
    await cargarCaja(); await pgSiguiente(p); await cargarPagos(); C2.render();
  };

  // ── 📅 CALENDARIO DE PAGOS ──
  function vistaCalendario() {
    if (!C2.pg.ok) return kicker() + '<div class="c2-h1">Calendario de pagos</div>' + (C2.pg.err ? (/c2_pagos|pago_id/.test(errTxt(C2.pg.err)) ? avisoSQL('Pagos', 'pagos_iva.sql') : avisoCarga('los pagos', C2.pg.err)) : '');
    const w = pgPuede(), ym = C2.pg.cal || (C2.pg.cal = hoy().slice(0, 7));
    const [y, m] = ym.split('-').map(Number), primero = new Date(y, m - 1, 1), dias = new Date(y, m, 0).getDate(), off = (primero.getDay() + 6) % 7;
    const delMes = C2.pg.items.filter(p => String(p.fecha).slice(0, 7) === ym && p.estado !== 'descartado').map(C2.pgCalc);
    const porDia = {}; delMes.forEach(x => { (porDia[String(x.p.fecha).slice(8, 10)] = porDia[String(x.p.fecha).slice(8, 10)] || []).push(x); });
    const tot = delMes.reduce((a, x) => ({ m: a.m + x.monto, f: a.f + x.falta }), { m: 0, f: 0 });
    // v3.9.231: lo programado desde Cobrar y pagar (sin pagar todavía)
    const PR = progPend(), prMes = PR.filter(x => x.f.slice(0, 7) === ym), prDia = {}, kq = k => esc(k).replace(/'/g, "\\'");
    prMes.forEach(x => { (prDia[x.f.slice(8, 10)] = prDia[x.f.slice(8, 10)] || []).push(x); tot.m += x.p.monto; tot.f += x.p.monto; });
    // v3.9.176: los pagos fijos (todos los meses) se ven programados en los meses que todavía no están agendados
    const fijos = pgFijos(), prog = {};
    fijos.forEach(p => { let f = String(p.fecha).slice(0, 10), g = 0; while (f.slice(0, 7) < ym && g++ < 120) f = masUnMes(f); if (f.slice(0, 7) === ym && f > String(p.fecha).slice(0, 10)) (prog[f.slice(8, 10)] = prog[f.slice(8, 10)] || []).push({ p, f }); });
    const totProg = Object.values(prog).flat().reduce((a, x) => a + (num(x.p.monto) || 0), 0);
    // vacaciones (secundario): quién no está cada día
    const vacDia = f => (C2.vac && C2.vac.ok ? C2.vac.items : []).filter(v => String(v.desde) <= f && String(v.hasta) >= f).map(v => sEmpl(v.empleado_id)).filter(Boolean);
    const prox = C2.pg.items.filter(p => p.estado !== 'descartado' && String(p.fecha) <= enDias(7)).map(C2.pgCalc).filter(x => x.falta >= 0.5).sort((a, b) => String(a.p.fecha).localeCompare(String(b.p.fecha)));
    let celdas = ''; for (let i = 0; i < off; i++) celdas += '<div class="c2cal-d vacio"></div>';
    for (let d = 1; d <= dias; d++) {
      const dd = String(d).padStart(2, '0'), f = ym + '-' + dd, xs = porDia[dd] || [];
      celdas += `<div class="c2cal-d${f === hoy() ? ' hoy' : ''}"${w ? ` ondblclick="C2.pgNuevo('${f}')"` : ''}><div class="c2cal-n"><span>${d}</span>${w ? `<a href="#" title="Agregar un pago este día" onclick="C2.pgNuevo('${f}');return false">＋</a>` : ''}</div>
        ${xs.map(x => `<div class="c2cal-i ${x.estado === 'pagado' ? 'ok' : x.vencido ? 'mal' : 'pend'}" title="${esc(x.p.detalle)} · ${$c(x.monto)}" onclick="${x.falta >= 0.5 && w ? `C2.pgPagar(${x.p.id})` : w ? `C2.pgEditar(${x.p.id})` : ''}">${x.estado === 'pagado' ? '✓ ' : ''}${x.p.repite === 'mensual' ? '🔁 ' : ''}${esc(x.p.detalle)}<b>${$c(x.monto)}</b></div>`).join('')}
        ${(prDia[dd] || []).map(x => `<div class="c2cal-i ${x.f < hoy() ? 'mal' : 'pend'}" title="Programado en Cobrar y pagar: ${esc(x.p.area)} · ${esc(x.p.quien)} · ${esc(x.p.det)} · ${$c(x.p.monto)}"${w ? ` onclick="C2.progPagar('${kq(x.r.clave)}')"` : ''}>📅 ${esc(x.p.quien)}<b>${$c(x.p.monto)}</b></div>`).join('')}
        ${(prog[dd] || []).map(x => `<div class="c2cal-i prog" title="Pago fijo programado: ${esc(x.p.detalle)} · ${$c(num(x.p.monto))}${w ? ' · tocá para agendarlo' : ''}"${w ? ` onclick="C2.pgProgramar(${x.p.id},'${x.f}')"` : ''}>🔁 ${esc(x.p.detalle)}<b>${$c(num(x.p.monto))}</b></div>`).join('')}
        ${vacDia(f).map(e => `<div class="c2cal-v" title="${esc(e.nombre)} de vacaciones">🏖️ ${esc(String(e.nombre).split(' ')[0])}</div>`).join('')}</div>`;
    }
    return `${kicker()}<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div><div class="c2-h1">Calendario de pagos</div><div class="c2-sub">Vencimientos y gastos con su fecha. Tocá uno para pagarlo (queda en Caja y bancos). Verde: pagado · amarillo: a pagar · rojo: vencido.</div></div>
        <div style="display:flex;gap:8px;align-items:center"><button class="c2-btn" onclick="C2.pgMes('cal',-1)">◀</button><b style="min-width:150px;text-align:center">${esc(nomMes(ym))}</b><button class="c2-btn" onclick="C2.pgMes('cal',1)">▶</button>${w ? `<button class="c2-btn pri" onclick="C2.pgNuevo()">＋ Vencimiento</button>` : ''}</div></div>
      <div class="c2-kpis" style="grid-template-columns:repeat(3,1fr)">
        <div class="c2-kpi"><div class="l">A pagar en ${esc(nomMes(ym))}</div><div class="v">${$c(tot.m)}</div>${totProg ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">+ ${$c(totProg)} de pagos fijos sin agendar</div>` : ''}</div>
        <div class="c2-kpi"><div class="l">Falta pagar</div><div class="v" style="color:var(--c2-pend)">${$c(tot.f)}</div></div>
        <div class="c2-kpi"><div class="l">Próximos 7 días (y vencidos)</div><div class="v" style="color:${prox.some(x => x.vencido) || PR.some(x => x.f < hoy()) ? 'var(--c2-neg)' : 'inherit'}">${$c(prox.reduce((a, x) => a + x.falta, 0) + PR.filter(x => x.f <= enDias(7)).reduce((a, x) => a + x.p.monto, 0))}</div></div>
      </div>
      <div class="c2-card"><div class="c2cal">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(d => `<div class="c2cal-h">${d}</div>`).join('')}${celdas}</div>
        <div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:8px">📅 programado desde Cobrar y pagar · 🔁 pago fijo de todos los meses (punteado = programado, tocalo para agendarlo) · 🏖️ quién está de vacaciones ese día</div></div>
      <div class="c2-card" style="margin-top:12px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><h3 style="margin:0">🔁 Pagos fijos de todos los meses</h3>${w ? '<button class="c2-btn pri" onclick="C2.pgEditar(null,null,true)">＋ Pago fijo (luz, agua, alquiler…)</button>' : ''}</div>
        <div class="c2-sub" style="margin-top:4px">Se ven en el calendario todos los meses. Para cargar los meses que ya pagaste, agregalos con “Ya está pagado (histórico)”.</div>
        ${fijos.length ? `<table class="c2-t" style="margin-top:8px"><thead><tr><th>Qué es</th><th>A quién</th><th>Día</th><th class="n">Monto</th><th>Último agendado</th><th></th></tr></thead><tbody>${fijos.map(p => { const x = C2.pgCalc(p); return `<tr><td><b>${esc(p.detalle)}</b></td><td>${esc(p.a_quien || '—')}</td><td>${Number(String(p.fecha).slice(8, 10))} de cada mes</td><td class="n">${$c(num(p.monto))}</td><td style="white-space:nowrap">${fD(p.fecha)} ${pgBadge(x)}</td><td class="n">${w ? `<button class="c2-btn" style="padding:3px 9px" onclick="C2.pgEditar(${p.id})">✏️</button>` : ''}</td></tr>`; }).join('')}</tbody></table>` : '<div class="c2-empty" style="margin-top:8px">Todavía no hay pagos fijos. Cargá luz, agua, alquiler, internet… con “＋ Pago fijo”.</div>'}</div>
      ${prox.length ? `<div class="c2-card" style="margin-top:12px"><h3>Próximos 7 días y vencidos</h3><table class="c2-t" style="margin-top:8px"><tbody>${prox.map(x => `<tr${x.vencido ? ' style="background:var(--c2-neg-bg)"' : ''}><td style="white-space:nowrap">${fD(x.p.fecha)}</td><td><b>${esc(x.p.detalle)}</b>${x.p.a_quien ? ' · ' + esc(x.p.a_quien) : ''}</td><td>${pgBadge(x)}</td><td class="n" style="font-weight:800">${$c(x.falta)}</td><td class="n">${w ? `<button class="c2-btn pri" style="padding:4px 10px" onclick="C2.pgPagar(${x.p.id})">💸 Pagar</button>` : ''}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
  }
  // el último agendado de cada pago fijo (por nombre)
  function pgFijos() {
    const m = {}; C2.pg.items.filter(p => p.repite === 'mensual' && p.estado !== 'descartado').forEach(p => { const k = String(p.detalle).trim().toLowerCase(); if (!m[k] || String(p.fecha) > String(m[k].fecha)) m[k] = p; });
    return Object.values(m).sort((a, b) => String(a.fecha).slice(8, 10).localeCompare(String(b.fecha).slice(8, 10)) || String(a.detalle).localeCompare(String(b.detalle), 'es'));
  }
  C2.pgProgramar = async function (id, fecha) {
    if (!pgPuede()) return;
    const p = pgDe(id); if (!p) return;
    if (!confirm('¿Agendar “' + p.detalle + '” para el ' + fD(fecha) + ' por ' + $c(num(p.monto)) + '?')) return;
    const r = await SB.from('c2_pagos').insert({ fecha, detalle: p.detalle, a_quien: p.a_quien, monto: p.monto, cuenta_ref: p.cuenta_ref, repite: 'mensual', obs: p.obs, creado_por: quien() }).select().single();
    if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_pagos', r.data && r.data.id, [{ campo: 'pago · agendado (fijo)', ant: null, nuevo: fecha + ' · ' + p.detalle + ' · ' + p.monto }]);
    toast('Agendado ✓ (podés cambiar el monto con ✏️)', 'ok'); await cargarPagos(); C2.render();
  };
  C2.pgMes = function (k, n) { const [y, m] = (C2.pg[k] || hoy().slice(0, 7)).split('-').map(Number); const d = new Date(y, m - 1 + n, 1); C2.pg[k] = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); C2.render(); };

  // ── 🧾 IVA DEL MES ──
  function ivaDeApp(ym) {   // facturas que ya se hicieron en la app (Sociedades / John Deere y Copias / Empleado / Informes)
    const out = [];
    if (C2.soc.ok) C2.soc.socs.map(C2.socCalc).filter(x => x.facturada && String(x.fac.fecha).slice(0, 7) === ym && x.iva).forEach(x => out.push({ origen: 'soc:' + x.s.id, fecha: String(x.fac.fecha).slice(0, 10), razon_social: x.s.tipo === 'johndeere' ? 'JOHN DEERE · ' + (x.s.nombre_sociedad || '') : (x.s.nombre_sociedad || '—'), comprobante: x.fac.numero, iva: x.iva }));
    if (C2.fac.ok) C2.fac.items.filter(f => !f.anulada && String(f.fecha).slice(0, 7) === ym && (num(f.iva) || 0)).forEach(f => out.push({ origen: 'facm:' + f.id, fecha: String(f.fecha).slice(0, 10), razon_social: f.cliente, comprobante: f.numero, iva: num(f.iva) }));   // v3.9.201
    if (C2.rf.ok) C2.rf.items.filter(f => !f.anulada && String(f.fecha).slice(0, 7) === ym && (num(f.iva) || 0)).forEach(f => out.push({ origen: 'retf:' + f.id, fecha: String(f.fecha).slice(0, 10), razon_social: 'Retribución ' + bancoDisplay(f.banco), comprobante: f.numero, iva: num(f.iva) }));   // v3.9.211
    if (C2.cop.ok) C2.cop.fac.filter(f => !f.anulada && String(f.fecha).slice(0, 7) === ym).map(copFacCalc).filter(x => x.P.iva).forEach(x => out.push({ origen: 'copfac:' + x.f.id, fecha: String(x.f.fecha).slice(0, 10), razon_social: (x.f.tipo === 'varios' ? 'Banco · varios' : COP_NOM[facTipo(x.f)] || 'Copias') + (x.f.banco ? ' · ' + bancoDisplay(x.f.banco) : ''), comprobante: x.f.numero, iva: x.P.iva }));
    return out;
  }
  // v3.9.203: IVA de un mes = lo cargado a mano + las facturas de la app (solas, mes de la factura) + el IVA de los gastos de Caja
  const IVA_DESDE = '2026-12';   // desde acá se calcula el IVA pendiente que muestra Caja
  function ivaMesCalc(ym) {
    const delMes = (C2.pg.ok ? C2.pg.iva : []).filter(x => String(x.fecha).slice(0, 7) === ym);
    const ya = new Set((C2.pg.ok ? C2.pg.iva : []).map(x => x.origen).filter(Boolean));
    const auto = ivaDeApp(ym).filter(x => !ya.has(x.origen)).map(x => Object.assign({}, x, { auto: true }));
    const ms = C2.caja.ok ? C2.caja.movs.filter(m => !m.anulado && String(m.fecha).slice(0, 7) === ym) : [];
    const deCaja = ms.filter(m => m.tipo === 'egreso' && (num(m.iva_compra) || 0) > 0).map(m => ({ auto: true, fecha: String(m.fecha).slice(0, 10), razon_social: m.iva_proveedor || m.detalle || ((gcat(m.gasto_cat_id) || {}).nombre) || 'Gasto', comprobante: m.iva_comprobante, iva: num(m.iva_compra), obs: 'cargado en Caja · ' + ((cuenta(m.cuenta_id) || {}).nombre || '') }));
    const V = delMes.filter(x => x.tipo === 'venta').concat(auto), Co = delMes.filter(x => x.tipo === 'compra').concat(deCaja);
    const pagos = C2.caja.ok ? C2.caja.movs.filter(m => !m.anulado && m.tipo === 'egreso' && m.iva_pago_mes === ym) : [];
    const S = L => r2(L.reduce((a, x) => a + (num(x.iva !== undefined ? x.iva : x.monto) || 0), 0));
    const tv = S(V), tc = S(Co), pagado = r2(pagos.reduce((a, m) => a + (num(m.monto) || 0), 0));
    const Rt = retMes(ym, 'iva').slice().sort((a, b) => String(a.fecha).localeCompare(String(b.fecha))), tr = retSum(Rt);   // v3.9.204: retenciones de IVA del mes
    return { V, Co, Rt, pagos, tv, tc, tr, neto: r2(tv - tc - tr), pagado, falta: r2(Math.max(0, tv - tc - tr - pagado)) };
  }
  C2.ivaPendiente = function () {   // IVA que falta pagar desde IVA_DESDE hasta este mes (el saldo a favor de un mes se descuenta del siguiente)
    let acc = 0; const hasta = hoy().slice(0, 7);
    for (let m = IVA_DESDE; m <= hasta; m = mesSiguiente(m)) { const x = ivaMesCalc(m); acc = acc + x.neto - x.pagado; }
    return r2(Math.max(0, acc));
  };
  const mesSiguiente = ym => { const [y, mo] = ym.split('-').map(Number); const d = new Date(y, mo, 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
  // v3.9.203: en Caja, cuánto de la plata es tuya de verdad: total − IVA a pagar − Ganancias a pagar (solo se muestra, no mueve plata)
  function cajaDisponible(total) {
    let iva = 0, gan = 0;
    try { if (C2.pg.ok) iva = C2.ivaPendiente(); } catch (e) { iva = 0; }
    try { if (C2.fac.ok) { const an = hoy().slice(0, 4), T = facTodas(); const c = ganCorresponde(T, an + '-01-01', an + '-12-31').reduce((a, x) => a + x.v, 0); const p = C2.caja.movs.filter(m => !m.anulado && m.tipo === 'egreso' && m.imp_ganancias && String(m.fecha).slice(0, 4) === an).concat(ganRetPagos(an)).reduce((a, m) => a + (num(m.monto) || 0), 0); gan = r2(Math.max(0, c - p)); } } catch (e) { gan = 0; }
    if (!(iva >= 0.5) && !(gan >= 0.5)) return '';
    const d = r2(total - iva - gan);
    return `<div class="c2-cta tot" style="background:#f0fdf4;border-color:#bbf7d0" title="Total en cuentas menos el IVA y el Impuesto a las Ganancias que falta pagar. Solo se muestra: no mueve plata."><div class="l">Disponible de verdad</div><div class="v ${d < 0 ? 'neg' : 'pos'}">${$c(d)}</div>
      <div class="c2-f" style="font-size:var(--c2-fs-xs)">${iva >= 0.5 ? `<a href="#" onclick="C2.ir('iva');return false">IVA a pagar ${$c(iva)}</a>` : ''}${iva >= 0.5 && gan >= 0.5 ? ' · ' : ''}${gan >= 0.5 ? `<a href="#" onclick="C2.ir('ganancias');return false">Ganancias ${$c(gan)}</a>` : ''}</div></div>`;
  }
  function vistaIva() {
    if (!C2.pg.ok) return kicker() + '<div class="c2-h1">IVA del mes</div>' + (C2.pg.err ? (/c2_iva|c2_pagos/.test(errTxt(C2.pg.err)) ? avisoSQL('IVA', 'pagos_iva.sql') : avisoCarga('el IVA', C2.pg.err)) : '');
    const w = C2.puedeEscribir(), ym = C2.pg.ivaMes || (C2.pg.ivaMes = hoy().slice(0, 7));
    const X = ivaMesCalc(ym), V = X.V, Co = X.Co, tv = X.tv, tc = X.tc;
    const sinCol = C2.caja.ok && C2.caja.movs.length && !('iva_pago_mes' in C2.caja.movs[0]), wp = w && C2.caja.ok && !sinCol;
    const ya = new Set(C2.pg.iva.map(x => x.origen).filter(Boolean)), faltan = ivaDeApp(ym).filter(x => !ya.has(x.origen));
    const tabla = (tipo, L) => `<div class="c2-card"><h3>IVA ${tipo === 'venta' ? 'ventas' : 'compras'} · ${esc(nomMes(ym))}</h3>
      <table class="c2-t" style="margin-top:8px"><thead><tr><th>Fecha</th><th>Razón social</th><th>Comprobante</th><th class="n">IVA</th><th></th></tr></thead><tbody>
      ${L.map(x => `<tr><td style="white-space:nowrap">${fD(x.fecha)}</td><td><b>${esc(x.razon_social)}</b>${x.obs ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(x.obs)}</div>` : ''}${x.origen ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">${x.auto ? 'factura de la app · automático' : 'de la app'}</div>` : ''}</td><td>${esc(x.comprobante || '—')}</td><td class="n">${$c(num(x.iva))}</td><td class="n">${w && x.id && !x.auto ? `<button class="c2-btn" style="padding:3px 8px" onclick="C2.ivaBorrar(${x.id})">✕</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="c2-f">Sin comprobantes.</td></tr>'}
      <tr class="tot"><td colspan="3">Total</td><td class="n">${$c(L.reduce((a, x) => a + (num(x.iva) || 0), 0))}</td><td></td></tr></tbody></table>
      ${w ? `<div style="display:grid;grid-template-columns:130px 1fr 110px 120px auto;gap:6px;margin-top:10px"><input type="date" id="c2iv-f-${tipo}" value="${ym === hoy().slice(0, 7) ? hoy() : ym + '-01'}" style="border:1.5px solid var(--line);border-radius:8px;padding:6px 8px"><input id="c2iv-r-${tipo}" placeholder="Razón social" style="border:1.5px solid var(--line);border-radius:8px;padding:6px 8px"><input id="c2iv-c-${tipo}" placeholder="FC N°" style="border:1.5px solid var(--line);border-radius:8px;padding:6px 8px"><input id="c2iv-i-${tipo}" inputmode="decimal" placeholder="IVA $" style="border:1.5px solid var(--line);border-radius:8px;padding:6px 8px;text-align:right"><button class="c2-btn" onclick="C2.ivaAgregar('${tipo}')">＋</button></div>` : ''}</div>`;
    return `${kicker()}<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
        <div><div class="c2-h1">IVA del mes</div><div class="c2-sub">IVA de lo que facturamos (ventas) menos el de lo que nos facturan (compras). Las facturas de la app entran solas en el mes de la factura, y el IVA de los gastos cargados en Caja entra solo en IVA compras.</div></div>
        <div style="display:flex;gap:8px;align-items:center"><button class="c2-btn" onclick="C2.pgMes('ivaMes',-1)">◀</button><b style="min-width:150px;text-align:center">${esc(nomMes(ym))}</b><button class="c2-btn" onclick="C2.pgMes('ivaMes',1)">▶</button></div></div>
      ${sinCol ? avisoSQL('el IVA automático', 'iva_auto.sql') : ''}
      <div class="c2-kpis" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr))">
        <div class="c2-kpi"><div class="l">IVA ventas</div><div class="v">${$c(tv)}</div></div>
        <div class="c2-kpi"><div class="l">IVA compras</div><div class="v">${$c(tc)}</div></div>
        ${X.tr ? `<div class="c2-kpi"><div class="l">Retenciones de IVA</div><div class="v">${$c(X.tr)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">ya te lo retuvieron al cobrar</div></div>` : ''}
        <div class="c2-kpi" style="border-color:${X.neto > 0 ? 'var(--c2-neg)' : 'var(--c2-pos)'}"><div class="l">${X.neto >= 0 ? 'IVA a pagar del mes' : 'Saldo a favor'}</div><div class="v" style="color:${X.neto > 0 ? 'var(--c2-neg)' : 'var(--c2-pos)'}">${$c(Math.abs(X.neto))}</div>${X.tr ? `<div class="c2-f" style="font-size:var(--c2-fs-xs)">ventas − compras − retenciones</div>` : ''}</div>
      </div>
      ${X.neto > 0 || X.pagado ? `<div class="c2-card" style="margin:0 0 12px;display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap"><div><b>Pago a ARCA del IVA de ${esc(nomMes(ym))}</b><div class="c2-sub" style="margin:2px 0 0">${X.pagado ? `Pagado ${$c(X.pagado)}${X.falta >= 0.5 ? ' · falta ' + $c(X.falta) : ' · al día 👌'}` : 'Todavía no se registró el pago'}. Se descuenta de Caja y no resta ganancia (el IVA no es tuyo).</div>
        ${X.pagos.length ? `<table class="c2-t" style="margin-top:6px"><tbody>${X.pagos.map(p => `<tr><td style="white-space:nowrap">${fD(p.fecha)}</td><td>${esc((cuenta(p.cuenta_id) || {}).nombre || '—')}</td><td class="n neg" style="font-weight:700">${$c(num(p.monto) || 0)}</td><td>${wp ? `<button class="c2-btn" style="padding:3px 10px;font-size:var(--c2-fs-sm)" onclick="C2.abrirAnular(${p.id})">Anular</button>` : ''}</td></tr>`).join('')}</tbody></table>` : ''}</div>
        ${wp && X.falta >= 0.5 ? `<button class="c2-btn pri" onclick="C2.ivaPagar('${ym}')">💸 Registrar pago de IVA</button>` : ''}</div>` : ''}
      <div class="c2-grid2" style="grid-template-columns:repeat(auto-fit,minmax(340px,1fr))">${tabla('venta', V)}${tabla('compra', Co)}</div>
      ${X.Rt.length ? `<div class="c2-card"><h3>🧾 Retenciones de IVA · ${esc(nomMes(ym))}</h3><div class="c2-sub">Lo que te retuvieron al cobrar las facturas. Se resta del IVA a pagar del mes en que cobraste.</div>
        <table class="c2-t" style="margin-top:8px"><thead><tr><th>Fecha</th><th>Factura</th><th>Certificado</th><th class="n">Retenido</th></tr></thead><tbody>${X.Rt.map(r => `<tr><td style="white-space:nowrap">${fD(r.fecha)}</td><td>${esc(String(r.detalle || '').replace(/^Retención · /, ''))}</td><td>${esc(r.certificado || '—')}</td><td class="n" style="font-weight:700">${$c(num(r.monto) || 0)}</td></tr>`).join('')}
        <tr class="tot"><td colspan="3">Total</td><td class="n">${$c(X.tr)}</td></tr></tbody></table></div>` : ''}`;
  }
  C2.ivaPagar = function (ym) {   // v3.9.203
    if (!C2.puedeEscribir() || !C2.caja.ok) return;
    const X = ivaMesCalc(ym);
    C2.modal('💸 Pago de IVA · ' + esc(nomMes(ym)), `
      <div style="margin-bottom:10px">IVA ventas ${$c(X.tv)} − IVA compras ${$c(X.tc)}${X.tr ? ' − retenciones ' + $c(X.tr) : ''}${X.pagado ? ' − ya pagado ' + $c(X.pagado) : ''} = <b>${$c(X.falta)}</b></div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
        <label class="c2m-l">Monto pagado<input type="text" inputmode="decimal" id="c2ip-m" value="${fmtIn(X.falta)}"></label>
        <label class="c2m-l">Fecha del pago<input type="date" id="c2ip-f" value="${hoy()}" max="${hoy()}"></label>
        <label class="c2m-l">Cuenta de donde sale<select id="c2ip-c">${optCuentas('')}</select></label>
        <label class="c2m-l">Detalle<input type="text" id="c2ip-d" value="${esc('Pago IVA ' + nomMes(ym))}"></label>
      </div>
      <div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:8px">Queda en Caja como egreso. No resta ganancia: el IVA es plata que se cobra para ARCA.</div>`,
      `<button class="c2-btn pri" onclick="C2.ivaConfirmarPago('${ym}')">Registrar pago</button>`);
  };
  C2.ivaConfirmarPago = async function (ym) {
    if (!C2.puedeEscribir()) return;
    const monto = numIn(val('c2ip-m')), fecha = val('c2ip-f'), cta = val('c2ip-c');
    if (!monto || monto <= 0) return mErr('El monto tiene que ser mayor a cero');
    const ef = validarFechaCuenta(fecha, cta); if (ef) return mErr(ef);
    bloquear(true); mErr('');
    const r = await SB.from('c2_movimientos').insert({ fecha, tipo: 'egreso', cuenta_id: Number(cta), monto, detalle: String(val('c2ip-d') || '').trim() || 'Pago IVA ' + nomMes(ym), creado_por: quien(), iva_pago_mes: ym });
    if (r.error) { bloquear(false); return mErr('Error: ' + errTxt(r.error)); }
    C2.cerrarModal(); toast('Pago de IVA registrado en Caja ✓', 'ok'); await cargarCaja(); C2.render();
  };
  C2.ivaAgregar = async function (tipo) {
    if (!C2.puedeEscribir()) return;
    const fecha = val('c2iv-f-' + tipo), rs = String(val('c2iv-r-' + tipo) || '').trim(), comp = String(val('c2iv-c-' + tipo) || '').trim() || null, iva = numIn(val('c2iv-i-' + tipo));
    if (!fecha || !rs || iva === null) { toast('Completá fecha, razón social e IVA', 'warn'); return; }
    const r = await SB.from('c2_iva').insert({ tipo, fecha, razon_social: rs, comprobante: comp, iva, creado_por: quien() });
    if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_iva', tipo, [{ campo: 'IVA ' + tipo + ' · nuevo', ant: null, nuevo: fecha + ' · ' + rs + ' · ' + iva }]);
    C2.pg.ivaMes = fecha.slice(0, 7); await cargarPagos(); C2.render();
  };
  C2.ivaTraer = async function () {
    if (!C2.puedeEscribir()) return;
    const ya = new Set(C2.pg.iva.map(x => x.origen).filter(Boolean)), L = ivaDeApp(C2.pg.ivaMes).filter(x => !ya.has(x.origen));
    if (!L.length) return;
    const r = await SB.from('c2_iva').insert(L.map(x => ({ tipo: 'venta', fecha: x.fecha, razon_social: x.razon_social, comprobante: x.comprobante, iva: Math.round(x.iva * 100) / 100, origen: x.origen, creado_por: quien() })));
    if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
    toast(L.length + ' factura' + (L.length === 1 ? '' : 's') + ' agregada' + (L.length === 1 ? '' : 's') + ' ✓', 'ok'); await cargarPagos(); C2.render();
  };
  C2.ivaBorrar = async function (id) {
    if (!C2.puedeEscribir()) return;
    const x = C2.pg.iva.find(y => y.id === id); if (!x) return;
    if (typeof borrarOPedir === 'function' && !borrarOPedir('iva', id, x.razon_social + ' · ' + (x.comprobante || '') + ' · ' + x.iva)) return;
    if (!confirm('¿Sacar este comprobante del IVA?')) return;
    const r = await SB.from('c2_iva').delete().eq('id', id);
    if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_iva', id, [{ campo: 'IVA · borrado', ant: x.razon_social + ' · ' + x.iva, nuevo: null }]);
    await cargarPagos(); C2.render();
  };


  // ══════════════════════════════════════════════════════════════
  // v3.9.168 — 👥 EMPLEADOS: ficha de cada uno (datos, vacaciones y pagos históricos). Solo Administración.
  // Usa los mismos empleados que Sueldos (c2_empleados, con más datos) y c2_vacaciones. SQL: cancelacion_empleados.sql
  // Se abre desde Contabilidad → Costos → Empleados, o desde el Panel → Administración → Empleados (solo esta pantalla).
  // ══════════════════════════════════════════════════════════════
  C2.vac = { ok: false, err: null, items: [] };
  C2.aus = { ok: false, err: null, items: [] };   // v3.9.214: licencias y ausencias (c2_ausencias · SQL ausencias.sql)
  C2.empId = null; C2.empFTab = 'datos'; C2.empF = { q: '', inact: false }; C2.empTab = 'lista'; C2.calMes = null; C2.usrs = { ok: false, items: [] };   // v3.9.175
  async function cargarVacaciones() {
    const k = C2.vac;
    try { const r = await SB.from('c2_vacaciones').select('*').order('desde', { ascending: false }); if (r.error) throw r.error; k.items = r.data || []; k.ok = true; k.err = null; }
    catch (e) { k.ok = false; k.err = e; }
    try { const r = await SB.from('c2_ausencias').select('*').order('desde', { ascending: false }); if (r.error) throw r.error; C2.aus.items = r.data || []; C2.aus.ok = true; C2.aus.err = null; }   // v3.9.214
    catch (e) { C2.aus.ok = false; C2.aus.err = e; C2.aus.items = []; }
    try { if (typeof _rpc === 'function') { C2.usrs.items = (await _rpc('usuarios_listar')) || []; C2.usrs.ok = true; } } catch (e) { C2.usrs.ok = false; }   // v3.9.175
  }
  const _empNivel = () => { const n = typeof permNivel === 'function' ? permNivel('admin.empleados') : null; return n === null ? (typeof permLegacy === 'function' ? permLegacy(ME, 'admin.empleados') : 'no') : n; };
  C2.puedeEmpleados = () => _empNivel() !== 'no';
  const empEdita = () => _empNivel() === 'editar';
  const anios = (desde, hasta) => { if (!desde) return null; const a = new Date(String(desde).slice(0, 10) + 'T12:00:00'), b = hasta ? new Date(String(hasta).slice(0, 10) + 'T12:00:00') : new Date(); let n = b.getFullYear() - a.getFullYear(); if (b.getMonth() < a.getMonth() || (b.getMonth() === a.getMonth() && b.getDate() < a.getDate())) n--; return n; };
  const antTxt = (desde, hasta) => { const n = anios(desde, hasta); return n === null ? '—' : n < 1 ? 'menos de 1 año' : n + ' año' + (n === 1 ? '' : 's'); };
  // días por ley (LCT art. 150): hasta 5 años 14 · hasta 10 años 21 · hasta 20 años 28 · más 35. Se calcula a fin del año del período.
  const diasLey = (ingreso, periodo) => { if (!ingreso) return 14; const n = anios(ingreso, periodo + '-12-31'); return n === null || n < 5 ? 14 : n < 10 ? 21 : n < 20 ? 28 : 35; };
  const diasCorr = (e, periodo) => num(e.vac_desde) && Number(periodo) < num(e.vac_desde) ? 0 : num(e.dias_vacaciones) || diasLey(e.fecha_ingreso, periodo);   // v3.9.176: antes de vac_desde no corresponden
  C2.empCalc = function (e) {
    const per = new Date().getFullYear();
    const vacs = C2.vac.items.filter(v => String(v.empleado_id) === String(e.id));
    const tomados = p => vacs.filter(v => Number(v.periodo || String(v.desde).slice(0, 4)) === p).reduce((a, v) => a + (num(v.dias) || 0), 0);
    const liqs = C2.sue.liq.filter(l => String(l.empleado_id) === String(e.id) && !l.anulado);
    const pagos = C2.caja.movs.filter(m => !m.anulado && m.sueldo_liq_id && liqs.some(l => String(l.id) === String(m.sueldo_liq_id))).sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || b.id - a.id);
    const corr = diasCorr(e, per), tom = tomados(per);
    return { e, per, vacs, tomados, corr, tom, quedan: corr - tom, liqs, pagos, ultPago: pagos[0] || null, totalPagado: pagos.reduce((a, m) => a + (num(m.monto) || 0), 0) };
  };

  // ══ v3.9.214: LICENCIAS Y AUSENCIAS (decisiones del dueño 12/12/2026) ══
  // Solo administración las carga. No descuentan sueldo: Sueldos avisa al liquidar (faltas, días sin goce, llegadas tarde).
  // [clave, nombre, emoji, días que da la ley (o null), con goce por defecto, grupo]
  const AUS_TIPOS = [
    ['enfermedad', 'Enfermedad', '🤒', null, true, 'Licencias'], ['examen', 'Examen', '📝', 2, true, 'Licencias'],
    ['matrimonio', 'Matrimonio', '💍', 10, true, 'Licencias'], ['nacimiento', 'Nacimiento de un hijo', '👶', 2, true, 'Licencias'],
    ['fallecimiento', 'Fallecimiento de un familiar', '🕯️', 3, true, 'Licencias'], ['mudanza', 'Mudanza', '📦', 1, true, 'Licencias'],
    ['falta_aviso', 'Falta con aviso', '⚠️', 1, false, 'Faltas'], ['falta_sin_aviso', 'Falta sin aviso', '❌', 1, false, 'Faltas'], ['tarde', 'Llegada tarde', '⏰', 0, true, 'Faltas'],
    ['sin_goce', 'Día sin goce de sueldo', '💤', 1, false, 'Permisos'], ['permiso', 'Permiso especial', '🗂️', 1, true, 'Permisos']
  ];
  const ausT = k => AUS_TIPOS.find(t => t[0] === k) || [k, k, '🩺', null, true, ''];
  const AUS_LEY = { examen: 'por ley: 2 días corridos por examen (hasta 10 por año)', matrimonio: 'por ley: 10 días corridos', nacimiento: 'por ley: 2 días corridos', fallecimiento: 'por ley: 3 días (cónyuge, hijos o padres) · 1 día (hermano)', enfermedad: 'por ley: 3 meses pagos por año (6 si tiene cargas de familia); con 5 o más años de antigüedad, el doble' };
  const ausDe = id => C2.aus.items.filter(a => String(a.empleado_id) === String(id));
  const ausHoy = (id, f) => ausDe(id).find(a => a.tipo !== 'tarde' && String(a.desde) <= f && String(a.hasta) >= f);
  const ausSinCert = a => a.tipo === 'enfermedad' && !a.certificado;
  const ausTxt = a => a.tipo === 'tarde' ? (a.minutos ? a.minutos + ' min' : 'tarde') : a.dias + ' día' + (a.dias === 1 ? '' : 's');
  const ausResumen = L => {   // "4 días · 2 tardes"
    const d = L.filter(a => a.tipo !== 'tarde').reduce((s, a) => s + (num(a.dias) || 0), 0), t = L.filter(a => a.tipo === 'tarde').length;
    return [d ? d + ' día' + (d === 1 ? '' : 's') : '', t ? t + ' tarde' + (t === 1 ? '' : 's') : ''].filter(Boolean).join(' · ');
  };
  const sumDias = (f, n) => { const d = new Date(f + 'T12:00:00'); d.setDate(d.getDate() + n); return ymd(d); };
  // estado de hoy: [texto, clase del badge]
  function estadoHoy(e) {
    const h = hoy();
    if (e.activo === false) return ['ya no trabaja', 'gy'];
    const v = C2.vac.items.find(x => String(x.empleado_id) === String(e.id) && String(x.desde) <= h && String(x.hasta) >= h);
    if (v) return ['🏖️ De vacaciones hasta el ' + fD(v.hasta), 'bl'];
    const a = ausHoy(e.id, h);
    if (a) { const t = ausT(a.tipo); return [t[2] + ' ' + t[1] + (a.hasta > h ? ' hasta el ' + fD(a.hasta) : ' (hoy)'), t[5] === 'Faltas' ? 're' : 'am']; }
    return ['Trabajando', 'gr'];
  }
  const EMP_CLAVE = [['dni', 'DNI'], ['cuil', 'CUIL'], ['fecha_nacimiento', 'fecha de nacimiento'], ['telefono', 'teléfono'], ['domicilio', 'domicilio'], ['contacto_emergencia', 'contacto de emergencia'], ['obra_social', 'obra social'], ['fecha_ingreso', 'fecha de ingreso']];
  const fichaFaltan = e => EMP_CLAVE.filter(([k]) => e[k] === null || e[k] === undefined || String(e[k]).trim() === '').map(([, t]) => t);

  // "Esta semana": quién está afuera, quién sale, quién vuelve, cumpleaños, aniversarios y lo que falta cargar
  function empSemana(act) {
    const h = hoy(), fin = sumDias(h, 6), y = Number(h.slice(0, 4)), out = [];
    const nom = e => `<a href="#" onclick="C2.empVer(${e.id});return false"><b>${esc(e.nombre)}</b></a>`;
    act.forEach(e => {
      const v = C2.vac.items.filter(x => String(x.empleado_id) === String(e.id)).concat(ausDe(e.id).filter(a => a.tipo !== 'tarde'));
      v.forEach(x => {
        const t = x.tipo ? ausT(x.tipo) : ['vac', 'vacaciones', '🏖️'], qu = x.tipo ? t[1].toLowerCase() : 'vacaciones';
        if (String(x.desde) > h && String(x.desde) <= fin) out.push({ f: String(x.desde), txt: `🛫 ${nom(e)} sale el ${fD(x.desde)} · ${t[2]} ${esc(qu)} hasta el ${fD(x.hasta)}` });
        if (String(x.desde) < String(x.hasta) && String(x.desde) <= h && String(x.hasta) >= h && String(x.hasta) < fin) out.push({ f: sumDias(String(x.hasta), 1), txt: `↩️ ${nom(e)} vuelve el ${fD(sumDias(String(x.hasta), 1))} · ${t[2]} ${esc(qu)}` });
      });
      if (e.fecha_nacimiento) [y, y + 1].map(a => cumpleEn(e.fecha_nacimiento, a)).filter(f => f >= h && f <= fin).forEach(f => out.push({ f, txt: `🎂 ${nom(e)} cumple ${anios(e.fecha_nacimiento, f)} el ${f === h ? 'día de hoy' : fD(f)}` }));
      if (e.fecha_ingreso) [y, y + 1].map(a => cumpleEn(e.fecha_ingreso, a)).filter(f => f >= h && f <= fin && anios(e.fecha_ingreso, f) >= 1).forEach(f => out.push({ f, txt: `🎉 ${nom(e)} cumple ${anios(e.fecha_ingreso, f)} año${anios(e.fecha_ingreso, f) === 1 ? '' : 's'} en la empresa el ${fD(f)}` }));
    });
    out.sort((a, b) => a.f.localeCompare(b.f));
    const fuera = act.map(e => [e, estadoHoy(e)]).filter(([, s]) => s[0] !== 'Trabajando');
    const sinCert = C2.aus.items.filter(a => ausSinCert(a) && String(a.desde) >= sumDias(h, -60)).map(a => [sEmpl(a.empleado_id), a]).filter(([e]) => e);
    const incompl = act.filter(e => fichaFaltan(e).length);
    const pc = proxCumple();
    const lin = t => `<div style="padding:5px 0;border-top:1px solid var(--line)">${t}</div>`;
    return `<div class="c2-card" style="margin-bottom:12px"><h3>📌 Esta semana</h3>
      ${fuera.length ? lin('Hoy no están: ' + fuera.map(([e, s]) => `${nom(e)} <span class="c2-b ${s[1]}">${esc(s[0])}</span>`).join(' · ')) : lin('✅ Hoy están todos trabajando.')}
      ${out.map(x => lin(x.txt)).join('')}
      ${!out.length && pc ? lin(`🎂 Próximo cumpleaños: ${nom(pc.e)} el ${fD(pc.f)}`) : ''}
      ${sinCert.length ? lin(`📄 Enfermedad sin certificado: ${sinCert.map(([e, a]) => `${nom(e)} (${fD(a.desde)})`).join(' · ')}`) : ''}
      ${incompl.length ? lin(`⚠️ <b>${incompl.length} ficha${incompl.length === 1 ? '' : 's'} incompleta${incompl.length === 1 ? '' : 's'}</b>${empEdita() ? ' · tocá para completar' : ''}: <span style="display:inline-flex;gap:6px;flex-wrap:wrap;vertical-align:middle">${incompl.map(e => `<button class="c2-btn" style="padding:2px 9px;font-size:var(--c2-fs-sm)" title="Falta: ${esc(fichaFaltan(e).join(', '))}" onclick="${empEdita() ? `C2.empEditar(${e.id})` : `C2.empVer(${e.id})`}">✏️ ${esc(String(e.nombre).split(' ')[0])} <span class="c2-f">(${fichaFaltan(e).length})</span></button>`).join('')}</span>`) : ''}
    </div>`;
  }

  // v3.9.216 — 📚 MANUALES por área (solo administradores). Los PDF están en la carpeta privada "manuales" de la base:
  // solo se abren con sesión de administrador (SQL manuales.sql). Cada link vale 10 minutos.
  const manEsAdmin = () => !!ME && ME.rol === 'admin';
  const MANUALES = window.OLYAR_MANUALES || [];   // v3.9.217: la lista vive en sistema.js (también la usa Mi cuenta)
  function vistaManuales() {
    return `<div class="c2-card" style="padding:18px">
      <div style="font-weight:800;font-size:var(--c2-fs-lg,16px)">📚 Manuales por área</div>
      <div class="c2-sub" style="margin:4px 0 14px">Un manual paso a paso de cada área, con imágenes y datos inventados. Los administradores ven todos. A cada empleado le tildás los suyos en su ficha → 🔐 Acceso, y los ve en su tarjeta 🙋 Mi espacio del Panel.</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:10px">
      ${MANUALES.map(([k, ic, t, d]) => `<button class="c2-btn" style="display:flex;gap:10px;align-items:center;text-align:left;padding:12px 14px;height:auto" onclick="C2.manAbrir('${k}')">
        <span style="font-size:22px">${ic}</span><span><b>${esc(t)}</b><br><span class="c2-f" style="font-size:var(--c2-fs-xs,12px);font-weight:400">${esc(d)}</span></span></button>`).join('')}
      </div></div>`;
  }
  C2.manAbrir = function (k) { if (manEsAdmin() && typeof abrirManual === 'function') abrirManual(k); };   // v3.9.217


  function vistaEmpleados() {
    const solo = C2.solo === 'empleados';
    const head = `${solo ? '<div class="c2-kick">Administración</div>' : kicker()}<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap">
      <div><div class="c2-h1">Empleados</div><div class="c2-sub">La ficha de cada empleado: sus datos, las vacaciones y todo lo que se le pagó. Los sueldos se liquidan y se pagan en Sueldos; acá se ven juntos.</div></div>
      ${empEdita() && !C2.empId ? '<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="c2-btn" onclick="C2.ausNueva(null)">🩺 Cargar ausencia</button><button class="c2-btn" onclick="C2.vacNueva(null)">🏖️ Cargar vacaciones</button><button class="c2-btn pri" onclick="C2.empEditar(null)">＋ Nuevo empleado</button></div>' : ''}</div>`;
    if (!C2.sue.ok) return head + (C2.sue.err ? avisoCarga('los empleados', C2.sue.err) : '');
    if (!C2.vac.ok && C2.vac.err) return head + (/c2_vacaciones/.test(errTxt(C2.vac.err)) ? avisoSQL('Empleados', 'cancelacion_empleados.sql') : avisoCarga('las vacaciones', C2.vac.err));
    if (C2.empId) return vistaEmpleado(C2.empId);
    const tabs = solo ? '' : `<div class="c2-tabs" style="margin:4px 0 12px">${[['lista', '👥 Empleados'], ['cal', '📅 Calendario']].concat(manEsAdmin() ? [['ped', '📥 Pedidos' + pedBadge()], ['man', '📚 Manuales'], ['usr', '🔐 Usuarios y permisos']] : []).map(([k, t]) => `<button class="${(C2.empTab || 'lista') === k ? 'on' : ''}" onclick="${k === 'usr' ? "showV('usuarios')" : `C2.empTab='${k}';C2.render()`}">${t}</button>`).join('')}</div>`;
    if (C2.empTab === 'cal') return head + tabs + vistaCalEmpleados();
    if (C2.empTab === 'man' && manEsAdmin()) return head + tabs + vistaManuales();
    if (C2.empTab === 'ped' && manEsAdmin()) return head + tabs + vistaPedidos();   // v3.9.218
    const f = C2.empF;
    const L = C2.sue.empl.filter(e => f.inact || e.activo !== false).filter(e => !f.q || [e.nombre, e.dni, e.cuil, e.puesto].join(' ').toLowerCase().includes(f.q.toLowerCase())).map(C2.empCalc)
      .sort((a, b) => (b.e.activo !== false) - (a.e.activo !== false) || String(a.e.nombre).localeCompare(String(b.e.nombre), 'es'));
    const act = C2.sue.empl.filter(e => e.activo !== false && !e.prueba).map(C2.empCalc);   // v3.9.234: la ficha de prueba no cuenta
    const h = hoy(), anioAct = h.slice(0, 4), mesAct = h.slice(0, 7);
    const est = act.map(x => estadoHoy(x.e));
    const ausMes = C2.aus.items.filter(a => String(a.desde).slice(0, 7) === mesAct && act.some(x => String(x.e.id) === String(a.empleado_id)));
    return head + tabs + `<div class="c2-kpis" style="grid-template-columns:repeat(4,1fr)">
        <div class="c2-kpi"><div class="l">Empleados activos</div><div class="v">${act.length}</div></div>
        <div class="c2-kpi"><div class="l">No están hoy</div><div class="v">${est.filter(s => s[0] !== 'Trabajando').length}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${est.filter(s => s[1] === 'bl').length} de vacaciones · ${est.filter(s => s[0] !== 'Trabajando' && s[1] !== 'bl').length} con licencia o falta</div></div>
        <div class="c2-kpi"><div class="l">Vacaciones ${new Date().getFullYear()}: días que quedan</div><div class="v">${act.reduce((a, x) => a + Math.max(x.quedan, 0), 0)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">entre todos los activos</div></div>
        <div class="c2-kpi"><div class="l">Ausencias de ${nomMes(mesAct)}</div><div class="v">${ausMes.length}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${ausResumen(ausMes) || 'ninguna'}</div></div>
      </div>
      ${empSemana(act.map(x => x.e))}
      <div class="c2-card"><div class="c2-fil" style="margin-top:0">
        <input id="c2-empq" placeholder="🔍 Nombre, DNI, CUIL, puesto…" value="${esc(f.q)}" oninput="C2.empF.q=this.value;clearTimeout(C2._t);C2._t=setTimeout(()=>{C2.render();const i=document.getElementById('c2-empq');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length)}},250)">
        <label style="display:flex;align-items:center;gap:6px;font-size:var(--c2-fs-sm)"><input type="checkbox"${f.inact ? ' checked' : ''} onchange="C2.empF.inact=this.checked;C2.render()"> Ver también los que ya no trabajan</label></div>
      ${L.length ? `<div style="overflow-x:auto"><table class="c2-t" style="min-width:760px"><thead><tr><th>Empleado</th><th>Antigüedad</th><th>Hoy</th><th class="n">Vacaciones ${new Date().getFullYear()}</th><th>Ausencias ${new Date().getFullYear()}</th><th>Ficha</th></tr></thead><tbody>
        ${L.map(x => { const st = estadoHoy(x.e), A = ausDe(x.e.id).filter(a => String(a.desde).slice(0, 4) === anioAct), fsa = A.filter(a => a.tipo === 'falta_sin_aviso').length, fal = fichaFaltan(x.e);
          return `<tr class="click" onclick="C2.empVer(${x.e.id})"${x.e.activo === false ? ' style="opacity:.55"' : ''}>
          <td><b>${esc(x.e.nombre)}</b>${x.e.prueba ? ' <span class="c2-b gy" title="Ficha de prueba: no cuenta en los números">🧪 prueba</span>' : ''}<div class="c2-f" style="font-size:var(--c2-fs-xs)">${esc(x.e.puesto || 'sin puesto')}${sCen(x.e.centro_id) ? ' · <span title="Centro de costo">🏢 ' + esc(sCen(x.e.centro_id).nombre) + '</span>' : ' · <span title="Asignalo en Editar" style="color:var(--c2-pend)">sin centro de costo</span>'}</div></td>
          <td style="white-space:nowrap">${antTxt(x.e.fecha_ingreso, x.e.fecha_egreso)}<div class="c2-f" style="font-size:var(--c2-fs-xs)">${x.e.fecha_ingreso ? 'desde ' + fD(x.e.fecha_ingreso) : 'sin fecha de ingreso'}</div></td>
          <td><span class="c2-b ${st[1]}">${esc(st[0])}</span></td>
          <td class="n" style="white-space:nowrap">${x.e.activo === false ? '—' : `<b style="color:${x.quedan > 0 ? 'var(--c2-pos)' : 'var(--muted)'}">quedan ${Math.max(x.quedan, 0)}</b><div class="c2-f" style="font-size:var(--c2-fs-xs)">tomó ${x.tom} de ${x.corr}</div>`}</td>
          <td style="white-space:nowrap">${A.length ? esc(ausResumen(A)) + (fsa ? ` <span class="c2-b re">${fsa} sin aviso</span>` : '') + (A.some(ausSinCert) ? ' <span class="c2-b am" title="Enfermedad sin certificado">📄</span>' : '') : '<span style="color:var(--muted)">—</span>'}</td>
          <td style="white-space:nowrap">${fal.length ? `<span class="c2-b am" title="Falta: ${esc(fal.join(', '))}">⚠️ falta${fal.length === 1 ? '' : 'n'} ${fal.length} dato${fal.length === 1 ? '' : 's'}</span>` : '<span class="c2-b gr">✓ completa</span>'}</td></tr>`; }).join('')}</tbody></table></div>`
      : '<div class="c2-empty">No hay empleados cargados.' + (empEdita() ? ' Tocá ＋ Nuevo empleado.' : '') + '</div>'}</div>`;
  }
  C2.empVer = function (id, tab) { C2.empId = id; C2.empFTab = tab || 'datos'; C2.render(); window.scrollTo(0, 0); };
  function vistaEmpleado(id) {
    const e = sEmpl(id);
    const volver = `<div class="c2-kick"><a href="#" onclick="C2.empId=null;C2.render();return false" style="color:inherit">← Empleados</a></div>`;
    if (!e) return volver + '<div class="c2-card c2-empty">No se encontró el empleado.</div>';
    const x = C2.empCalc(e), w = empEdita(), emp = sEmp(e.empresa_id), cen = sCen(e.centro_id);
    const dato = (t, v) => `<div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${t}</div><div style="font-weight:700">${v || '<span style="color:var(--muted);font-weight:400">—</span>'}</div></div>`;
    const grid = h => `<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px 16px;margin-top:10px">${h}</div>`;
    const edad = anios(e.fecha_nacimiento);
    // vacaciones por período: desde el año de ingreso (máx. los últimos 5) hasta este año
    const yIni = Math.max(e.fecha_ingreso ? Number(String(e.fecha_ingreso).slice(0, 4)) : x.per, x.per - 4);
    const pers = []; for (let p = x.per; p >= yIni; p--) pers.push(p);
    const filasVac = x.vacs.map(v => `<tr><td style="white-space:nowrap">${fD(v.desde)} → ${fD(v.hasta)}</td><td class="n">${v.dias}</td><td>${v.periodo || String(v.desde).slice(0, 4)}</td><td>${esc(v.obs || '')}</td>
      <td class="n" style="white-space:nowrap">${w ? `<button class="c2-btn" style="padding:2px 8px" title="Cambiar fechas" onclick="C2.vacNueva(${e.id},null,${v.id})">✏️</button> <button class="c2-btn" style="padding:2px 8px" onclick="C2.vacBorrar(${v.id})">✕</button>` : ''}</td></tr>`).join('');
    const porAnio = {}; x.pagos.forEach(m => { const y = String(m.fecha).slice(0, 4); porAnio[y] = (porAnio[y] || 0) + (num(m.monto) || 0); });
    const liqDe = m => x.liqs.find(l => String(l.id) === String(m.sueldo_liq_id));
    const ft = C2.empFTab || 'datos', st = estadoHoy(e), faltan = fichaFaltan(e);
    const tabsF = `<div class="c2-tabs" style="margin:14px 0 12px">${[['datos', '👤 Datos'], ['trabajo', '💼 Trabajo'], ['vac', '🏖️ Vacaciones y licencias'], ['pagos', '💸 Pagos']].concat(manEsAdmin() ? [['acceso', '🔐 Acceso']] : []).map(([k, t]) => `<button class="${ft === k ? 'on' : ''}" onclick="C2.empFTab='${k}';C2.render()">${t}</button>`).join('')}</div>`;
    const secDatos = `${faltan.length ? `<div class="c2-note" style="background:var(--c2-pend-bg);margin-bottom:12px">⚠️ Ficha incompleta: falta ${esc(faltan.join(', '))}.${w ? ` <a href="#" onclick="C2.empEditar(${e.id});return false">Completar ›</a>` : ''}</div>` : ''}
        <div class="c2-card"><h3>Datos personales</h3>${grid(dato('DNI', esc(e.dni)) + dato('CUIL', esc(e.cuil)) + dato('Nacimiento', e.fecha_nacimiento ? fD(e.fecha_nacimiento) + (edad !== null ? ' · ' + edad + ' años' : '') : '') + dato('Teléfono', esc(e.telefono)) + dato('Email', esc(e.email)) + dato('Domicilio', esc(e.domicilio)) + dato('Contacto de emergencia', esc(e.contacto_emergencia)) + dato('Obra social', esc(e.obra_social)))}</div>`;
    const secTrabajo = `<div class="c2-grid2" style="grid-template-columns:repeat(auto-fit,minmax(340px,1fr))">
        <div class="c2-card"><h3>Trabajo</h3>${grid(dato('Puesto', esc(e.puesto)) + dato('Empresa', esc(emp ? emp.nombre : '')) + dato('Centro de costo', esc(C2.sueRepTxt(e))) + dato('Ingreso', fD(e.fecha_ingreso)) + (e.fecha_egreso ? dato('Egreso', fD(e.fecha_egreso)) : '') + dato('Sueldo', num(e.sueldo) ? $c(num(e.sueldo)) : '') + dato('CBU / alias', esc(e.cbu)) + dato('Días de vacaciones por año', num(e.dias_vacaciones) ? e.dias_vacaciones + ' (a mano)' : diasLey(e.fecha_ingreso, x.per) + ' (por ley)'))}
          ${e.observaciones ? `<div class="c2-sub" style="margin-top:10px">${esc(e.observaciones)}</div>` : ''}</div>
        <div class="c2-card"><h3>Usuario del sistema</h3>${usrFicha(e)}</div>
        <div class="c2-card"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><h3 style="margin:0">🕘 Horario de trabajo</h3>${w ? `<button class="c2-btn" onclick="C2.horChico(${e.id})">✏️ Horario</button>` : ''}</div>${horFicha(e)}</div>
      </div>`;
    const secVac = `<div class="c2-card"><h3>🏖️ Vacaciones</h3>
        <table class="c2-t" style="margin-top:8px"><thead><tr><th>Año</th><th class="n">Le corresponden</th><th class="n">Tomados</th><th class="n">Quedan</th></tr></thead><tbody>
          ${pers.map(p => { const c = diasCorr(e, p), t = x.tomados(p);
            if (num(e.vac_desde) && p < num(e.vac_desde)) return `<tr title="Antes de empezar a contar en el sistema: se muestran los días tomados de ese período, sin saldo"><td><b>${p}</b></td><td class="n c2-f">—</td><td class="n">${t || 0}</td><td class="n c2-f">—</td></tr>`;   // v3.9.254
            return `<tr><td><b>${p}</b></td><td class="n">${c}</td><td class="n">${t}</td><td class="n" style="font-weight:800;color:${c - t > 0 ? 'var(--c2-pos)' : 'inherit'}">${c - t}</td></tr>`; }).join('')}</tbody></table>
        <div style="overflow-x:auto;margin-top:12px">${x.vacs.length ? `<table class="c2-t"><thead><tr><th>Fechas</th><th class="n">Días</th><th>Año</th><th>Observación</th><th></th></tr></thead><tbody>${filasVac}</tbody></table>` : '<div class="c2-sub">Todavía no tiene vacaciones cargadas.</div>'}</div></div>` + ausFicha(e, w);
    const secPagos = `<div class="c2-card"><div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap"><h3>💸 Pagos históricos</h3>${C2.puedeSeccion('sueldos') && !C2.solo ? `<a href="#" onclick="C2.sueEmpl=${e.id};C2.ir('sueldos');return false">Ver sus liquidaciones en Sueldos ›</a>` : ''}</div>
        ${Object.keys(porAnio).length ? `<div class="c2-sub" style="margin-top:4px">${Object.keys(porAnio).sort().reverse().map(y => `${y}: <b>${$c(porAnio[y])}</b>`).join(' · ')}</div>` : ''}
        <div style="overflow-x:auto;margin-top:8px">${x.pagos.length ? `<table class="c2-t" style="min-width:620px"><thead><tr><th>Fecha</th><th>Qué se pagó</th><th>Cuenta</th><th>Medio</th><th class="n">Monto</th></tr></thead><tbody>
          ${x.pagos.map(m => { const l = liqDe(m); return `<tr><td style="white-space:nowrap">${fD(m.fecha)}</td><td>${l ? esc(nomMes(l.periodo) + ' · ' + sueTipo(l.tipo)) : '—'}</td><td>${esc(m.ret ? 'retención ' + RET_N[m.ret] : (cuenta(m.cuenta_id) || {}).nombre || '—')}</td><td>${esc(m.medio || '')}</td><td class="n" style="font-weight:700">${$c(num(m.monto))}</td></tr>`; }).join('')}</tbody></table>`
          : '<div class="c2-sub">No hay pagos registrados. Los pagos se cargan en Contabilidad → Sueldos.</div>'}</div></div>`;
    return volver + `<div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;align-items:flex-end">
        <div><div class="c2-h1">${esc(e.nombre)} <span class="c2-b ${st[1]}" style="font-size:var(--c2-fs-sm);vertical-align:middle">${esc(st[0])}</span></div>
        <div class="c2-sub">${esc(e.puesto || 'sin puesto cargado')} · ${esc(emp ? emp.nombre : 'sin empresa')} · antigüedad ${antTxt(e.fecha_ingreso, e.fecha_egreso)}</div></div>
        ${w ? `<div style="display:flex;gap:8px;flex-wrap:wrap"><button class="c2-btn" onclick="C2.empEditar(${e.id})">✏️ Editar ficha</button><button class="c2-btn" onclick="C2.ausNueva(${e.id})">🩺 Cargar ausencia</button><button class="c2-btn pri" onclick="C2.vacNueva(${e.id})">🏖️ Cargar vacaciones</button></div>` : ''}
      </div>
      <div class="c2-kpis" style="grid-template-columns:repeat(4,1fr)">
        <div class="c2-kpi"><div class="l">Vacaciones ${x.per}</div><div class="v">${x.corr} días</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${num(e.dias_vacaciones) ? 'cargado a mano' : 'por ley según antigüedad'}</div></div>
        <div class="c2-kpi"><div class="l">Tomados ${x.per}</div><div class="v">${x.tom}</div></div>
        <div class="c2-kpi"><div class="l">Le quedan</div><div class="v" style="color:${x.quedan > 0 ? 'var(--c2-pos)' : x.quedan < 0 ? 'var(--c2-neg)' : 'inherit'}">${x.quedan}</div></div>
        <div class="c2-kpi"><div class="l">Total pagado (histórico)</div><div class="v">${$c(x.totalPagado)}</div><div class="c2-f" style="font-size:var(--c2-fs-xs)">${x.pagos.length} pago${x.pagos.length === 1 ? '' : 's'}</div></div>
      </div>
      ${tabsF}${ft === 'trabajo' ? secTrabajo : ft === 'vac' ? secVac : ft === 'pagos' ? secPagos : ft === 'acceso' && manEsAdmin() ? accesoFicha(e) : secDatos}`;
  }

  // ══ v3.9.218: 📥 PEDIDOS de los empleados (solo admins) — SQL pedidos_empleados.sql ══
  // Cada empleado pide desde 🙋 Mi espacio. Acá se contesta (chat), se aprueba o se rechaza.
  // Al aprobar vacaciones o un día, la base los carga solos en la ficha y en el calendario.
  C2.ped = { ok: false, cargando: false, err: null, items: [], msj: {}, filtro: 'pend', abierto: null };
  const pedNecesita = p => p.estado === 'pendiente' || (p.ult_emp_at && (!p.visto_adm_at || p.ult_emp_at > p.visto_adm_at));
  function pedBadge() { const n = C2.ped.ok ? C2.ped.items.filter(pedNecesita).length : (window._pedPend || 0); return n ? ` <span style="background:#dc2626;color:#fff;border-radius:10px;padding:0 7px;font-size:11px;font-weight:800">${n}</span>` : ''; }
  async function cargarPedidos() {
    if (C2.ped.cargando) return; C2.ped.cargando = true;
    try {
      const r = await SB.from('emp_pedidos').select('*').order('creado_at', { ascending: false }).limit(300);
      if (r.error) throw r.error;
      C2.ped.items = r.data || []; C2.ped.msj = {};
      if (C2.ped.items.length) { const m = await SB.from('emp_pedidos_msj').select('*').in('pedido_id', C2.ped.items.map(p => p.id)).order('creado_at'); (m.data || []).forEach(x => (C2.ped.msj[x.pedido_id] = C2.ped.msj[x.pedido_id] || []).push(x)); }
      C2.ped.ok = true; C2.ped.err = null;
      window._pedPend = C2.ped.items.filter(pedNecesita).length; if (typeof miEspBadges === 'function') miEspBadges();
    } catch (e) { C2.ped.err = e; C2.ped.ok = false; }
    C2.ped.cargando = false;
  }
  C2.pedAlAviso = async function () { await cargarPedidos(); if (C2.solo === 'empleados' && C2.empTab === 'ped') C2.render(); };
  function vistaPedidos() {
    if (!C2.ped.ok) { if (!C2.ped.cargando && !C2.ped.err) cargarPedidos().then(() => C2.render()); return C2.ped.err ? (/emp_pedidos/.test(errTxt(C2.ped.err)) ? avisoSQL('Pedidos', 'pedidos_empleados.sql') : avisoCarga('los pedidos', C2.ped.err)) : '<div class="c2-card c2-empty">⏳ Cargando pedidos…</div>'; }
    const f = C2.ped.filtro, todos = C2.ped.items, nec = todos.filter(pedNecesita);
    const L = f === 'pend' ? nec : f === 'res' ? todos.filter(p => !pedNecesita(p)) : todos;
    const nomE = id => { const e = sEmpl(id); return e ? e.nombre : 'Empleado #' + id; };
    const filtros = [['pend', '🔴 Para resolver (' + nec.length + ')'], ['res', '✔️ Resueltos'], ['todos', 'Todos']].map(([k, t]) => `<button class="c2-btn${f === k ? ' pri' : ''}" onclick="C2.ped.filtro='${k}';C2.render()">${t}</button>`).join(' ');
    const card = p => {
      const st = PED_EST[p.estado] || [p.estado, '#334155', '#e2e8f0'], ab = C2.ped.abierto === p.id, msjs = C2.ped.msj[p.id] || [];
      const msjNuevo = p.ult_emp_at && (!p.visto_adm_at || p.ult_emp_at > p.visto_adm_at) && msjs.some(m => !m.de_admin);
      const e = sEmpl(p.empleado_id), q = e ? C2.empCalc(e).quedan : null;
      return `<div class="c2-card" style="margin-bottom:10px;${pedNecesita(p) ? 'border:2px solid #f59e0b' : ''}">
        <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;cursor:pointer" onclick="C2.pedAbrir(${p.id})">
          <div><div style="font-weight:900">${esc(nomE(p.empleado_id))}</div>
            <div style="font-weight:700;margin-top:2px">${esc(pedResumen(p))}</div>
            <div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:2px">Pedido el ${fD(String(p.creado_at).slice(0, 10))}${msjs.length ? ' · 💬 ' + msjs.length : ''}${msjNuevo ? ' · <b style="color:#dc2626">mensaje nuevo</b>' : ''}${p.resuelto_por ? ' · resolvió ' + esc(p.resuelto_por) : ''}</div>
            ${p.motivo ? `<div style="margin-top:6px">${esc(p.motivo)}</div>` : ''}
            ${p.tipo === 'vacaciones' ? `<div class="c2-f" style="font-size:var(--c2-fs-sm);margin-top:6px;${p.excede ? 'color:#b45309;font-weight:700' : ''}">${p.excede ? '⚠️ Pide más días de los que le quedaban (' + (p.quedaban ?? 0) + ').' : 'Le quedaban ' + (p.quedaban ?? '—') + ' días al pedir.'}${q !== null ? ' Hoy le quedan ' + q + ' de ' + new Date().getFullYear() + '.' : ''}</div>` : ''}</div>
          <span style="white-space:nowrap;font-size:12px;font-weight:700;color:${st[1]};background:${st[2]};border-radius:10px;padding:3px 9px">${st[0]}</span></div>
        ${ab ? pedChatHTML(p, msjs, ME.usr, 'C2.pedEnviar') + (p.estado === 'pendiente' ? `<div style="display:flex;gap:8px;justify-content:flex-end;margin-top:10px"><button class="c2-btn" onclick="C2.pedResolver(${p.id},false)">❌ Rechazar</button><button class="c2-btn pri" onclick="C2.pedResolver(${p.id},true)">✅ Aprobar${p.tipo === 'vacaciones' ? ' y cargar vacaciones' : p.tipo === 'dia' ? ' y cargar el día' : ''}</button></div>` : '') : `<div style="font-size:var(--c2-fs-sm);color:var(--c2-acc,#1d6fce);margin-top:6px;cursor:pointer" onclick="C2.pedAbrir(${p.id})">${p.estado === 'pendiente' ? 'Responder / aprobar ›' : 'Ver conversación ›'}</div>`}</div>`;
    };
    return `<div class="c2-card" style="padding:14px 16px"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
        <div><b>📥 Pedidos de los empleados</b><div class="c2-sub">Los piden desde 🙋 Mi espacio. Vacaciones y días: con una semana de anticipación. Al aprobar, se cargan solos en la ficha y en el calendario. Los adelantos se pagan después en Sueldos, como siempre.</div></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">${filtros} <button class="c2-btn" onclick="C2.ped.ok=false;C2.render()">🔄</button></div></div></div>
      ${L.length ? L.map(card).join('') : `<div class="c2-card c2-empty">${f === 'pend' ? 'No hay pedidos para resolver 🎉' : 'No hay pedidos.'}</div>`}`;
  }
  C2.pedAbrir = async function (id) {
    C2.ped.abierto = C2.ped.abierto === id ? null : id; C2.render();
    const p = C2.ped.items.find(x => x.id === id);
    if (C2.ped.abierto && p && p.ult_emp_at && (!p.visto_adm_at || p.ult_emp_at > p.visto_adm_at)) {
      await SB.rpc('pedido_visto', { p_id: id }); p.visto_adm_at = new Date().toISOString();
      window._pedPend = C2.ped.items.filter(pedNecesita).length; if (typeof miEspBadges === 'function') miEspBadges(); C2.render();
    }
  };
  C2.pedEnviar = async function (id) {
    const i = document.getElementById('ped-txt-' + id); const t = (i && i.value || '').trim(); if (!t) return;
    const p = C2.ped.items.find(x => x.id === id); i.disabled = true;
    const { error } = await SB.rpc('pedido_msj', { p_id: id, p_texto: t });
    if (error) { i.disabled = false; toast('No se pudo enviar: ' + error.message, 'er'); return; }
    if (p) pedAvisar(p.usr);
    C2.ped.abierto = id; await cargarPedidos(); C2.render();
  };
  C2.pedResolver = async function (id, aprobar) {
    const p = C2.ped.items.find(x => x.id === id); if (!p) return;
    let nota = null;
    if (aprobar) { if (!confirm('¿Aprobar: ' + pedResumen(p) + '?' + (p.tipo === 'vacaciones' || p.tipo === 'dia' ? '\nSe carga solo en su ficha y en el calendario.' : ''))) return; nota = prompt('Mensaje para el empleado (opcional):', '') || null; }
    else { nota = prompt('¿Por qué lo rechazás? (lo va a leer el empleado)', ''); if (nota === null) return; if (!nota.trim()) { toast('Escribí el motivo del rechazo', 'warn'); return; } }
    const { error } = await SB.rpc('pedido_resolver', { p_id: id, p_aprobar: aprobar, p_nota: nota });
    if (error) { toast(error.message, 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('emp_pedidos', id, [{ campo: 'Pedido', ant: 'pendiente', nuevo: (aprobar ? 'aprobado' : 'rechazado') + ' · ' + pedResumen(p) }]);
    pedAvisar(p.usr);
    toast(aprobar ? 'Pedido aprobado ✓' + (p.tipo === 'vacaciones' || p.tipo === 'dia' ? ' Ya está en su ficha y en el calendario.' : '') : 'Pedido rechazado', 'ok');
    await cargarPedidos(); if (p.tipo === 'vacaciones' || p.tipo === 'dia') { try { await cargarVacaciones(); } catch (e) {} } C2.render();
  };

  // ══ v3.9.219: usuario del sistema al dar de alta un empleado (decisión del dueño 13/12: siempre; sugerido; clave al azar; perfil) ══
  const _sinAcento = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '');
  function empUsrSugerido(nombre) {
    const p = _sinAcento(nombre).toLowerCase().replace(/[^a-z\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
    if (!p.length) return '';
    let base = p.length > 1 ? p[0][0] + p[p.length - 1] : p[0];
    base = base.slice(0, 20); let u = base, i = 2;
    const usados = new Set((C2.usrs.items || []).map(x => String(x.usr).toLowerCase()));
    while (usados.has(u)) u = base + (i++);
    return u;
  }
  function empClave() {
    const L = 'abcdefghjkmnpqrstuvwxyz', N = '23456789', a = new Uint32Array(8); crypto.getRandomValues(a);
    return [0, 1, 2, 3].map(i => L[a[i] % L.length]).join('') + '-' + [4, 5, 6, 7].map(i => N[a[i] % N.length]).join('');
  }
  function empUsrCampos() {
    return `<div style="grid-column:1/-1;border:1.5px solid var(--c2-acc,#1d6fce);border-radius:10px;padding:10px 12px;margin-top:4px">
      <div style="font-weight:800">🔐 Usuario para entrar al sistema</div>
      <div class="c2-f" style="font-size:var(--c2-fs-xs);margin:2px 0 8px">Se crea junto con la ficha. La clave la arma el sistema y te la muestra una sola vez para que se la pases; después él la cambia en Mi cuenta.</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px 12px">
        <label class="c2m-l">Usuario *<input type="text" id="c2em-nusr" autocomplete="off" placeholder="se sugiere con el nombre" oninput="this.dataset.manual='1'"></label>
        <label class="c2m-l">Tipo de usuario<select id="c2em-nrol"><option value="user">👤 Usuario</option><option value="usuario_presupuestos">👤+ Usuario + Presupuestos</option><option value="usuario_administracion">👤+ Usuario + Administración</option><option value="presupuestos">📄 Solo presupuestos</option><option value="administracion">🏢 Administración</option></select></label>
        <label class="c2m-l" style="grid-column:1/-1">Perfil de permisos<select id="c2em-nperf"><option value="">— sin perfil (los das después en 🔐 Acceso) —</option></select></label>
      </div></div>`;
  }
  async function empUsrPerfiles() {
    const nom = document.getElementById('c2em-nombre'), u = document.getElementById('c2em-nusr');
    if (nom && u) nom.addEventListener('input', () => { if (u.dataset.manual !== '1') u.value = empUsrSugerido(nom.value); });
    try { if (typeof _permCargarListas === 'function') await _permCargarListas(); } catch (e) {}
    const sel = document.getElementById('c2em-nperf'), L = (typeof PERM_PERFILES !== 'undefined' && PERM_PERFILES) || [];
    if (sel) L.forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = '🧩 ' + p.nombre; sel.appendChild(o); });
  }
  async function empUsrCrear(nombre) {
    const usr = String(val('c2em-nusr') || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(usr)) throw new Error('El usuario tiene que tener entre 3 y 30 letras o números, sin espacios ni acentos');
    if ((C2.usrs.items || []).some(x => String(x.usr).toLowerCase() === usr)) throw new Error('Ya existe el usuario ' + usr + '. Elegí otro.');
    const pwd = empClave(), rol = val('c2em-nrol') || 'user', perf = val('c2em-nperf');
    try { await _rpc('usuario_crear', { p_usr: usr, p_nom: nombre, p_pwd: pwd, p_rol: rol }); }
    catch (er) { throw new Error('No se pudo crear el usuario: ' + (er.message || er)); }
    if (perf) { try { await _rpc('usuario_permisos', { p_usr: usr, p_perfil_id: Number(perf), p_permisos: {} }); } catch (er) { toast('Se creó el usuario pero no se le aplicó el perfil: ' + (er.message || er), 'warn'); } }
    if (typeof registrarHistorial === 'function') registrarHistorial('usuarios', usr, [{ campo: 'Usuario · nuevo', ant: null, nuevo: 'creado desde el alta del empleado ' + nombre + ' · ' + rol + (perf ? ' · perfil ' + perf : '') }]);
    return { usr, pwd };
  }
  function empUsrMostrar(nombre, u) {
    C2.modal('🔐 Usuario de ' + esc(nombre), `<div style="font-size:var(--c2-fs-sm)">Pasale estos datos. <b>La clave no se vuelve a mostrar.</b> Cuando entre, que la cambie en Mi cuenta.</div>
      <div style="background:#f1f5f9;border-radius:10px;padding:14px;margin-top:10px;font-size:16px;line-height:1.8">Usuario: <b>${esc(u.usr)}</b><br>Clave: <b style="font-family:monospace;font-size:18px">${esc(u.pwd)}</b></div>
      <div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:8px">Entra en tolcese.github.io/grupo-olyar-v3. Los manuales y permisos se ajustan en su ficha → 🔐 Acceso.</div>`,
      `<button class="c2-btn" onclick="navigator.clipboard&&navigator.clipboard.writeText('Usuario: ${esc(u.usr)}\\nClave: ${esc(u.pwd)}').then(()=>toast('Copiado ✓','ok'))">📋 Copiar</button> <button class="c2-btn pri" onclick="C2.cerrarModal()">Listo, ya lo anoté</button>`);
  }
  // Para un empleado que ya existe y no tiene usuario: 🔐 Acceso → ＋ Crear usuario
  C2.empUsrNuevo = function (id) {
    const e = sEmpl(id); if (!e || e.usr || !manEsAdmin()) return;
    C2.modal('＋ Usuario para ' + esc(e.nombre), `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">${empUsrCampos()}</div>`, `<button class="c2-btn pri" onclick="C2.empUsrNuevoGuardar(${e.id})">Crear usuario</button>`);
    const u = document.getElementById('c2em-nusr'); if (u) u.value = empUsrSugerido(e.nombre);
    empUsrPerfiles();
  };
  C2.empUsrNuevoGuardar = async function (id) {
    const e = sEmpl(id); if (!e) return;
    bloquear(true); mErr('');
    let nu; try { nu = await empUsrCrear(e.nombre); } catch (er) { bloquear(false); return mErr(er.message || String(er)); }
    const r = await SB.from('c2_empleados').update({ usr: nu.usr }).eq('id', id);
    if (r.error) { bloquear(false); return mErr('Se creó el usuario ' + nu.usr + ' (clave ' + nu.pwd + ') pero no se unió a la ficha: ' + errTxt(r.error)); }
    await cargarSueldos(); try { await cargarVacaciones(); } catch (x) {} C2.render();
    empUsrMostrar(e.nombre, nu);
  };
  // v3.9.217: 🔐 Acceso en la ficha (solo admins): su usuario, sus permisos y qué manuales ve
  function accesoFicha(e) {
    const u = e.usr ? (C2.usrs.items || []).find(x => x.usr === e.usr) : null;
    const tiene = new Set(Array.isArray(e.manuales) ? e.manuales : []);
    const usrCard = `<div class="c2-card"><h3>Usuario del sistema</h3>${e.usr
      ? `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-top:8px"><div><b>${esc(u ? u.nom || e.usr : e.usr)}</b> <span class="c2-f">@${esc(e.usr)}${u && u.rol ? ' · ' + esc(u.rol) : ''}</span></div>
          <button class="c2-btn pri" onclick="C2.empPermisos(${e.id})">🔐 Permisos</button></div>
        <div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:6px">Para crear usuarios, cambiar la clave o borrarlos: <a href="#" onclick="showV('usuarios');return false">Usuarios y permisos ›</a></div>`
      : `<div class="c2-sub" style="margin-top:6px">Este empleado no tiene usuario para entrar al sistema.</div><div style="margin-top:8px"><button class="c2-btn pri" onclick="C2.empUsrNuevo(${e.id})">＋ Crear usuario</button> <span class="c2-f" style="font-size:var(--c2-fs-xs)">o elegí uno que ya exista en ✏️ Editar ficha</span></div>`}</div>`;
    const manCard = `<div class="c2-card" style="margin-top:12px"><h3>📚 Manuales que ve</h3>
      <div class="c2-sub" style="margin:4px 0 10px">Tildá los de su trabajo. Los ve en su tarjeta 🙋 Mi espacio del Panel${e.usr ? '' : ' (necesita tener usuario)'}.</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:6px 14px">${MANUALES.map(([k, ic, t]) => `<label style="display:flex;gap:8px;align-items:center;font-size:var(--c2-fs-sm)"><input type="checkbox" class="c2-empman" value="${k}"${tiene.has(k) ? ' checked' : ''}> ${ic} ${esc(t)}</label>`).join('')}</div>
      <div style="margin-top:12px"><button class="c2-btn pri" onclick="C2.empManGuardar(${e.id})">Guardar manuales</button></div></div>`;
    return usrCard + manCard;
  }
  C2.empPermisos = function (id) {
    const e = sEmpl(id); if (!e || !e.usr || !manEsAdmin()) return;
    window._permVolverEmp = id;
    if (typeof abrirPermisosUsuario === 'function') abrirPermisosUsuario(e.usr);
  };
  C2.empManGuardar = async function (id) {
    const e = sEmpl(id); if (!e || !manEsAdmin()) return;
    const nuevos = [...document.querySelectorAll('.c2-empman')].filter(x => x.checked).map(x => x.value);
    const ant = Array.isArray(e.manuales) ? e.manuales : [];
    const r = await SB.from('c2_empleados').update({ manuales: nuevos }).eq('id', id);
    if (r.error) { toast(/manuales/.test(errTxt(r.error)) ? 'Falta correr manuales_empleados.sql en Supabase' : 'Error: ' + errTxt(r.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_empleados', id, [{ campo: 'Empleado · manuales', ant: ant.join(', ') || null, nuevo: nuevos.join(', ') || null }]);
    toast('Manuales de ' + nomCorto(e) + ' guardados ✓', 'ok');
    await cargarSueldos(); C2.render();
  };
  // v3.9.214: tarjeta de licencias y ausencias en la ficha
  function ausFicha(e, w) {
    if (!C2.aus.ok) return `<div class="c2-card" style="margin-top:12px"><h3>🩺 Licencias y ausencias</h3><div class="c2-sub">${C2.aus.err && /c2_ausencias/.test(errTxt(C2.aus.err)) ? 'Falta correr <code>sql/ausencias.sql</code> en Supabase.' : 'No se pudieron cargar las ausencias.'}</div></div>`;
    const L = ausDe(e.id).slice().sort((a, b) => String(b.desde).localeCompare(String(a.desde)) || b.id - a.id);
    const y = hoy().slice(0, 4), Y = L.filter(a => String(a.desde).slice(0, 4) === y);
    const porTipo = {}; Y.forEach(a => { (porTipo[a.tipo] = porTipo[a.tipo] || []).push(a); });
    const fil = L.map(a => { const t = ausT(a.tipo);
      return `<tr><td style="white-space:nowrap">${a.desde === a.hasta ? fD(a.desde) : fD(a.desde) + ' → ' + fD(a.hasta)}</td><td>${t[2]} ${esc(t[1])}</td><td class="n">${esc(ausTxt(a))}</td>
        <td>${a.con_goce ? '<span class="c2-b gr">con goce</span>' : '<span class="c2-b re">sin goce</span>'}</td>
        <td>${a.certificado ? `<a data-dl="1" href="#" onclick="C2.sueVerAdj('${esc(a.certificado)}');return false">📄 ver</a>` : ausSinCert(a) ? '<span class="c2-b am">falta certificado</span>' : '<span style="color:var(--muted)">—</span>'}</td>
        <td>${esc(a.obs || '')}</td>
        <td class="n" style="white-space:nowrap">${w ? `<button class="c2-btn" style="padding:2px 8px" title="Cambiar" onclick="C2.ausNueva(${e.id},null,${a.id})">✏️</button> <button class="c2-btn" style="padding:2px 8px" title="Borrar" onclick="C2.ausBorrar(${a.id})">🗑️</button>` : ''}</td></tr>`; }).join('');
    return `<div class="c2-card" style="margin-top:12px"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center;flex-wrap:wrap"><h3 style="margin:0">🩺 Licencias y ausencias</h3>${w ? `<button class="c2-btn pri" onclick="C2.ausNueva(${e.id})">🩺 Cargar ausencia</button>` : ''}</div>
      <div class="c2-sub" style="margin-top:6px">${Y.length ? `En ${y}: ` + Object.keys(porTipo).map(k => { const t = ausT(k); return `${t[2]} ${esc(t[1])}: <b>${esc(ausResumen(porTipo[k]))}</b>`; }).join(' · ') : `Sin ausencias en ${y}.`}</div>
      <div style="overflow-x:auto;margin-top:10px">${L.length ? `<table class="c2-t" style="min-width:640px"><thead><tr><th>Fechas</th><th>Tipo</th><th class="n">Días</th><th>Sueldo</th><th>Certificado</th><th>Observación</th><th></th></tr></thead><tbody>${fil}</tbody></table>` : '<div class="c2-sub">Todavía no tiene ausencias cargadas.</div>'}</div>
      <div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:8px">Las faltas, los días sin goce y las llegadas tarde aparecen como aviso en Sueldos al liquidar el mes. El descuento lo decidís vos.</div></div>`;
  }
  C2.ausNueva = function (id, desde, aid) {
    if (!empEdita()) return;
    if (!C2.aus.ok) { toast('Falta correr sql/ausencias.sql en Supabase', 'warn'); return; }
    const e = id ? sEmpl(id) : null; if (id && !e) return;
    const ax = aid ? C2.aus.items.find(z => String(z.id) === String(aid)) : null;
    const tp = ax ? ax.tipo : 'enfermedad', d0 = ax ? ax.desde : (desde || hoy());
    const acts = C2.sue.empl.filter(z => z.activo !== false).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
    const grupos = [...new Set(AUS_TIPOS.map(t => t[5]))];
    C2.modal((ax ? '✏️ Cambiar ausencia' : '🩺 Cargar ausencia') + (e ? ' · ' + esc(e.nombre) : ''), `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
      ${e ? '' : `<label class="c2m-l" style="grid-column:1/-1">Empleado *<select id="c2au-e"><option value="">— elegí quién —</option>${acts.map(z => `<option value="${z.id}">${esc(z.nombre)}</option>`).join('')}</select></label>`}
      <label class="c2m-l" style="grid-column:1/-1">Tipo *<select id="c2au-t" onchange="C2.ausTipo(true)">${grupos.map(g => `<optgroup label="${g}">${AUS_TIPOS.filter(t => t[5] === g).map(t => `<option value="${t[0]}"${t[0] === tp ? ' selected' : ''}>${t[2]} ${t[1]}</option>`).join('')}</optgroup>`).join('')}</select></label>
      <label class="c2m-l">Desde *<input type="date" id="c2au-d" value="${esc(d0)}" onchange="C2.ausDias()"></label>
      <label class="c2m-l" id="c2au-hl">Hasta *<input type="date" id="c2au-h" value="${esc(ax ? ax.hasta : d0)}" onchange="C2.ausDias()"></label>
      <label class="c2m-l" id="c2au-nl">Días *<input type="text" inputmode="numeric" id="c2au-n" value="${ax ? ax.dias : ''}"></label>
      <label class="c2m-l" id="c2au-ml">Minutos tarde *<input type="text" inputmode="numeric" id="c2au-m" value="${ax && ax.minutos ? ax.minutos : ''}" placeholder="Ej.: 20"></label>
      <label style="display:flex;gap:6px;align-items:center;font-size:var(--c2-fs-sm);grid-column:1/-1"><input type="checkbox" id="c2au-g"${!ax || ax.con_goce ? ' checked' : ''}> Con goce de sueldo (se paga)</label>
      <label class="c2m-l" style="grid-column:1/-1" id="c2au-fl"><span id="c2au-ft">Certificado (foto o PDF, hasta 10 MB)</span>${ax && ax.certificado ? ` · <a data-dl="1" href="#" onclick="C2.sueVerAdj('${esc(ax.certificado)}');return false">ver el cargado</a>` : ''}<input type="file" id="c2au-f" accept="image/*,application/pdf"></label>
      <label class="c2m-l" style="grid-column:1/-1">Observación<input type="text" id="c2au-o" value="${esc(ax ? ax.obs || '' : '')}" placeholder="Ej.: gripe / examen de Derecho Civil / fallecimiento del padre"></label></div>
      <div class="c2-f" id="c2au-q" style="font-size:var(--c2-fs-sm);margin-top:8px"></div>`,
      `<button class="c2-btn pri" onclick="C2.ausGuardar(${e ? e.id : 'null'}${ax ? ',' + ax.id : ''})">Guardar</button>`);
    C2.ausTipo(!ax);
  };
  // muestra/oculta campos según el tipo; con def=true pone los valores sugeridos
  C2.ausTipo = function (def) {
    const t = ausT(val('c2au-t')), tarde = t[0] === 'tarde', sh = (id, v) => { const el = document.getElementById(id); if (el) el.style.display = v ? '' : 'none'; };
    sh('c2au-hl', !tarde); sh('c2au-nl', !tarde); sh('c2au-ml', tarde);
    const ft = document.getElementById('c2au-ft'); if (ft) ft.textContent = t[0] === 'enfermedad' ? 'Certificado médico (foto o PDF, hasta 10 MB)' : 'Comprobante (opcional, foto o PDF, hasta 10 MB)';
    if (def) {
      const g = document.getElementById('c2au-g'); if (g) g.checked = t[4];
      const d = val('c2au-d'), hh = document.getElementById('c2au-h');
      if (d && hh && t[3]) hh.value = sumDias(d, t[3] - 1); else if (d && hh && (!hh.value || hh.value < d)) hh.value = d;
      C2.ausDias();
    }
    const q = document.getElementById('c2au-q'); if (q) q.textContent = (AUS_LEY[t[0]] ? AUS_LEY[t[0]][0].toUpperCase() + AUS_LEY[t[0]].slice(1) + '. ' : '') + (tarde ? '' : 'Los días se cuentan corridos; podés cambiarlos.');
  };
  C2.ausDias = function () { const d = val('c2au-d'), h = document.getElementById('c2au-h'), n = document.getElementById('c2au-n'); if (!d || !h || !n) return; if (!h.value || h.value < d) h.value = d; n.value = Math.round((new Date(h.value + 'T12:00:00') - new Date(d + 'T12:00:00')) / 86400000) + 1; };
  C2.ausGuardar = async function (id, aid) {
    if (!empEdita()) return;
    if (!id) { id = Number(val('c2au-e')) || null; if (!id) return mErr('Elegí el empleado'); }
    const tipo = val('c2au-t'), tarde = tipo === 'tarde', desde = val('c2au-d'), hasta = tarde ? desde : val('c2au-h');
    const dias = tarde ? 0 : Math.round(Number(val('c2au-n'))), minutos = tarde ? Math.round(Number(val('c2au-m'))) : null;
    if (!desde || !hasta) return mErr('Poné las fechas');
    if (hasta < desde) return mErr('"Hasta" no puede ser antes que "Desde"');
    if (!tarde && (!dias || dias <= 0)) return mErr('Poné la cantidad de días');
    if (tarde && (!minutos || minutos <= 0)) return mErr('Poné cuántos minutos llegó tarde');
    if (!sueArchivoOk('c2au-f')) return mErr('El archivo pesa más de 10 MB');
    const ax = aid ? C2.aus.items.find(z => String(z.id) === String(aid)) : null;
    bloquear(true); mErr('');
    let cert = ax ? ax.certificado || null : null;
    try { const pth = await sueSubir('c2au-f', 'certificados/' + id); if (pth) cert = pth; }
    catch (er) { bloquear(false); return mErr('No se pudo subir el archivo: ' + (er.message || er)); }
    const fila = { tipo, desde, hasta, dias, minutos, con_goce: !!val('c2au-g'), certificado: cert, obs: String(val('c2au-o') || '').trim() || null };
    const r = ax ? await SB.from('c2_ausencias').update(fila).eq('id', ax.id) : await SB.from('c2_ausencias').insert({ empleado_id: id, ...fila, creado_por: quien() });
    if (r.error) { bloquear(false); return mErr(/c2_ausencias/.test(errTxt(r.error)) ? 'Falta correr sql/ausencias.sql en Supabase' : 'Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_ausencias', id, [{ campo: ax ? 'Ausencia · cambiada' : 'Ausencia · nueva', ant: ax ? ax.tipo + ' ' + ax.desde + ' → ' + ax.hasta : null, nuevo: tipo + ' ' + desde + ' → ' + hasta + (tarde ? ' · ' + minutos + ' min' : ' · ' + dias + ' días') }]);
    C2.cerrarModal(); toast(ax ? 'Ausencia cambiada ✓' : 'Ausencia cargada ✓', 'ok');
    await cargarVacaciones(); if (C2.empId) C2.empFTab = 'vac'; C2.render();
  };
  C2.ausBorrar = async function (aid) {
    if (!empEdita()) return;
    const a = C2.aus.items.find(z => String(z.id) === String(aid)); if (!a) return;
    const t = ausT(a.tipo);
    if (typeof borrarOPedir === 'function' && !borrarOPedir('ausencias', aid, t[1] + ' · ' + fD(a.desde) + (a.hasta !== a.desde ? ' → ' + fD(a.hasta) : ''))) return;
    if (!confirm('¿Borrar esta ausencia (' + t[1] + ' del ' + fD(a.desde) + ')?')) return;
    const r = await SB.from('c2_ausencias').delete().eq('id', aid);
    if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_ausencias', a.empleado_id, [{ campo: 'Ausencia · borrada', ant: a.tipo + ' ' + a.desde + ' → ' + a.hasta, nuevo: null }]);
    await cargarVacaciones(); C2.render();
  };

  // v3.9.254: reparto del sueldo entre centros de costo (hasta 3) · el puesto propone el centro
  const _nrm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const centroDePuesto = p => { const n = _nrm(p); if (!n) return null; const L = C2.sue.cen.filter(c => c.activo !== false);
    return (L.find(c => _nrm(c.nombre) === n) || L.find(c => n.startsWith(_nrm(c.nombre)) || _nrm(c.nombre).startsWith(n)) || {}).id || null; };
  function empRepCampos(e) {
    const R = C2.sueRep(e), filas = [0, 1, 2].map(i => { const x = R[i] || {};
      return `<div style="display:grid;grid-template-columns:1fr 90px;gap:6px;margin-top:${i ? 6 : 0}px"><select id="c2em-rep${i}" onchange="C2.empRepSuma()"><option value="">${i ? '— otro centro (opcional) —' : '— sin centro —'}</option>${C2.sue.cen.filter(c => c.activo !== false || String(c.id) === String(x.c || '')).map(c => `<option value="${c.id}"${String(c.id) === String(x.c || '') ? ' selected' : ''}>${esc(c.nombre)}</option>`).join('')}</select>
        <input type="text" inputmode="decimal" id="c2em-repp${i}" placeholder="%" value="${x.c ? String(x.p).replace('.', ',') : ''}" oninput="C2.empRepSuma()"></div>`; }).join('');
    return `<label class="c2m-l" style="grid-column:1/-1">Centro de costo (si trabaja para varias áreas, repartí el sueldo en %)${filas}<span class="c2-f" id="c2em-repsuma" style="font-size:var(--c2-fs-xs);font-weight:400">Con un solo centro no hace falta el %: va al 100 %.</span></label>`;
  }
  function empRepLeer() {
    const L = []; for (let i = 0; i < 3; i++) { const c = val('c2em-rep' + i), t = String(val('c2em-repp' + i) || '').trim(); if (!c) continue; const p = t ? numIn(t) : null; L.push({ c: Number(c), p }); }
    if (new Set(L.map(x => x.c)).size !== L.length) return { err: 'Elegiste el mismo centro de costo dos veces', L: [] };
    if (L.length === 1 && (L[0].p === null || L[0].p === 0)) L[0].p = 100;
    if (L.some(x => x.p === null || !(x.p > 0) || x.p > 100)) return { err: 'Poné el % de cada centro de costo (entre 1 y 100)', L: [] };
    const tot = Math.round(L.reduce((a, x) => a + x.p, 0) * 100) / 100;
    if (L.length && Math.abs(tot - 100) > 0.01) return { err: 'Los % de los centros de costo tienen que sumar 100 (ahora suman ' + String(tot).replace('.', ',') + ')', L: [] };
    return { L: L.map(x => ({ c: x.c, p: Math.round(x.p * 100) / 100 })) };
  }
  C2.empRepSuma = function () {
    const o = document.getElementById('c2em-repsuma'); if (!o) return;
    let n = 0, tot = 0; for (let i = 0; i < 3; i++) { if (!val('c2em-rep' + i)) continue; n++; tot += numIn(String(val('c2em-repp' + i) || '')) || 0; }
    o.innerHTML = n <= 1 ? 'Con un solo centro no hace falta el %: va al 100 %.' : `Suman <b style="color:${Math.abs(tot - 100) > 0.01 ? 'var(--c2-neg)' : 'var(--c2-pos)'}">${String(Math.round(tot * 100) / 100).replace('.', ',')} %</b> (tienen que sumar 100).`;
  };
  C2.empPuestoCambio = function () {   // si todavía no eligió centro, el puesto lo propone
    const s0 = document.getElementById('c2em-rep0'); if (!s0 || s0.value || val('c2em-rep1')) return;
    const c = centroDePuesto(val('c2em-puesto')); if (c) { s0.value = String(c); C2.empRepSuma(); }
  };
  const EMP_CAMPOS = [['nombre', 'Nombre y apellido *', 'text'], ['dni', 'DNI', 'text'], ['cuil', 'CUIL', 'text'], ['fecha_nacimiento', 'Fecha de nacimiento', 'date'],
    ['telefono', 'Teléfono', 'text'], ['email', 'Email', 'text'], ['domicilio', 'Domicilio', 'text'], ['contacto_emergencia', 'Contacto de emergencia (nombre y teléfono)', 'text'],
    ['obra_social', 'Obra social', 'text'], ['puesto', 'Puesto', 'text'], ['fecha_ingreso', 'Fecha de ingreso', 'date'], ['fecha_egreso', 'Fecha de egreso (si ya no trabaja)', 'date'],
    ['sueldo', 'Sueldo', 'num'], ['cbu', 'CBU / alias', 'text'], ['dias_vacaciones', 'Días de vacaciones por año (vacío = por ley)', 'int']];
  C2.empEditar = function (id) {
    if (!empEdita()) return;
    const e = id ? sEmpl(id) : null;
    const opt = (L, sel, ph) => `<option value="">${ph}</option>` + L.map(x => `<option value="${x.id}"${String(x.id) === String(sel || '') ? ' selected' : ''}>${esc(x.nombre)}</option>`).join('');
    C2.modal(e ? '✏️ Ficha de ' + esc(e.nombre) : '＋ Nuevo empleado', `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
      ${EMP_CAMPOS.map(([k, t, tp]) => `<label class="c2m-l"${k === 'nombre' || k === 'domicilio' || k === 'contacto_emergencia' ? ' style="grid-column:1/-1"' : ''}>${t}<input type="${tp === 'date' ? 'date' : 'text'}"${tp === 'num' || tp === 'int' ? ' inputmode="decimal"' : ''} id="c2em-${k}"${k === 'puesto' ? ' onchange="C2.empPuestoCambio()"' : ''} value="${esc(e ? (tp === 'num' ? fmtIn(num(e[k])) : e[k] ?? '') : '')}"></label>`).join('')}
      <label class="c2m-l">Empresa<select id="c2em-empresa_id">${opt(C2.sue.emp, e && e.empresa_id, '— sin empresa —')}</select></label>
      ${C2.sue.empl.some(x => 'centros' in x) ? empRepCampos(e) : `<label class="c2m-l">Centro de costo<select id="c2em-centro_id">${opt(C2.sue.cen, e && e.centro_id, '— sin centro —')}</select></label>`}
      ${C2.usrs.ok && (e || !manEsAdmin()) ? `<label class="c2m-l" style="grid-column:1/-1">Usuario del sistema (para el calendario y el cumpleaños)<select id="c2em-usr"><option value="">— sin usuario —</option>${C2.usrs.items.map(u => `<option value="${esc(u.usr)}"${e && e.usr === u.usr ? ' selected' : ''}>${esc(u.nom || u.usr)} (${esc(u.usr)})</option>`).join('')}</select></label>` : ''}
      ${!e && manEsAdmin() ? empUsrCampos() : ''}
      <label class="c2m-l" style="grid-column:1/-1">Observaciones<input type="text" id="c2em-observaciones" value="${esc(e ? e.observaciones || '' : '')}"></label>
      <label style="display:flex;gap:6px;align-items:center;font-size:var(--c2-fs-sm)"><input type="checkbox" id="c2em-activo"${!e || e.activo !== false ? ' checked' : ''}> Trabaja actualmente</label>
      ${C2.sue.empl.some(x => 'prueba' in x) ? `<label style="display:flex;gap:6px;align-items:center;font-size:var(--c2-fs-sm)" title="Se sigue viendo en la lista pero no cuenta en activos, vacaciones, sueldos ni avisos"><input type="checkbox" id="c2em-prueba"${e && e.prueba ? ' checked' : ''}> 🧪 Ficha de prueba (no cuenta en los números)</label>` : ''}</div>`,
      `<button class="c2-btn pri" onclick="C2.empGuardar(${e ? e.id : 'null'})">Guardar</button>`);
    if (!e && manEsAdmin()) empUsrPerfiles();
  };
  C2.empGuardar = async function (id) {
    if (!empEdita()) return;
    const row = {};
    EMP_CAMPOS.forEach(([k, , tp]) => { const v = String(val('c2em-' + k) || '').trim(); row[k] = !v ? null : tp === 'num' ? numIn(v) : tp === 'int' ? Math.round(Number(v)) || null : v; });
    row.empresa_id = val('c2em-empresa_id') ? Number(val('c2em-empresa_id')) : null;
    if (document.getElementById('c2em-rep0')) { const r = empRepLeer(); if (r.err) return mErr(r.err); row.centros = r.L.length ? r.L : null; row.centro_id = r.L.length ? r.L.slice().sort((a, b) => b.p - a.p)[0].c : null; }   // v3.9.254
    else row.centro_id = val('c2em-centro_id') ? Number(val('c2em-centro_id')) : null;
    row.observaciones = String(val('c2em-observaciones') || '').trim() || null;
    row.activo = !!val('c2em-activo');
    if (document.getElementById('c2em-prueba')) row.prueba = !!val('c2em-prueba');   // v3.9.234
    if (document.getElementById('c2em-usr')) row.usr = val('c2em-usr') || null;   // v3.9.175
    if (!row.nombre) return mErr('Poné el nombre');
    { const m = emplNomChequeo(row.nombre, id); if (m) return mErr(m); }   // v3.9.233
    if (row.fecha_egreso && row.fecha_ingreso && row.fecha_egreso < row.fecha_ingreso) return mErr('La fecha de egreso no puede ser anterior al ingreso');
    bloquear(true); mErr('');
    const e = id ? sEmpl(id) : null;
    let nuevoUsr = null;   // v3.9.219: el alta de un empleado (admin) crea su usuario
    if (!e && manEsAdmin() && document.getElementById('c2em-nusr')) {
      try { nuevoUsr = await empUsrCrear(row.nombre); } catch (er) { bloquear(false); return mErr(er.message || String(er)); }
      row.usr = nuevoUsr.usr;
    }
    const r = e ? await SB.from('c2_empleados').update(row).eq('id', id) : await SB.from('c2_empleados').insert({ ...row, creado_por: quien() }).select().single();
    if (r.error && nuevoUsr) { bloquear(false); return mErr('Se creó el usuario ' + nuevoUsr.usr + ' (clave ' + nuevoUsr.pwd + ') pero no la ficha: ' + errTxt(r.error) + '. Anotá la clave y volvé a guardar eligiendo ese usuario.'); }
    if (r.error) { bloquear(false); return mErr(/\busr\b/.test(errTxt(r.error)) ? 'Falta correr empleados_calendario.sql en Supabase' : /dni|telefono|puesto|dias_vacaciones|fecha_egreso/.test(errTxt(r.error)) ? 'Falta correr cancelacion_empleados.sql en Supabase' : 'Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_empleados', id || (r.data && r.data.id), e ? Object.keys(row).filter(k => String(e[k] ?? '') !== String(row[k] ?? '')).map(k => ({ campo: 'Empleado · ' + k, ant: e[k] ?? null, nuevo: row[k] })) : [{ campo: 'Empleado · nuevo', ant: null, nuevo: row.nombre }]);
    C2.cerrarModal(); toast('Ficha guardada ✓', 'ok');
    await cargarSueldos(); if (!e && r.data) C2.empId = r.data.id; C2.render();
    if (nuevoUsr) { try { await cargarVacaciones(); } catch (x) {} empUsrMostrar(row.nombre, nuevoUsr); }
  };
  C2.vacNueva = function (id, desde, vid) {
    if (!empEdita()) return;
    const e = id ? sEmpl(id) : null; if (id && !e) return;
    const vx = vid ? C2.vac.items.find(x => String(x.id) === String(vid)) : null;   // v3.9.176: editar
    if (vx) desde = vx.desde;
    const acts = C2.sue.empl.filter(x => x.activo !== false).sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
    C2.modal((vx ? '✏️ Cambiar vacaciones' : '🏖️ Vacaciones') + (e ? ' · ' + esc(e.nombre) : ''), `<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 12px">
      ${e ? '' : `<label class="c2m-l" style="grid-column:1/-1">Empleado *<select id="c2va-e" onchange="C2.vacEmp()"><option value="">— elegí quién se va —</option>${acts.map(x => `<option value="${x.id}">${esc(x.nombre)} · le quedan ${C2.empCalc(x).quedan}</option>`).join('')}</select></label>`}
      <label class="c2m-l">Desde *<input type="date" id="c2va-d" value="${esc(desde || '')}" onchange="C2.vacDias()"></label>
      <label class="c2m-l">Hasta *<input type="date" id="c2va-h" value="${esc(vx ? vx.hasta : '')}" onchange="C2.vacDias()"></label>
      <label class="c2m-l">Días *<input type="text" inputmode="numeric" id="c2va-n" value="${vx ? vx.dias : ''}" placeholder="se calcula (corridos)" oninput="C2.vacCalc()"></label>
      <label class="c2m-l">De las vacaciones del año<input type="text" inputmode="numeric" id="c2va-p" value="${vx ? (vx.periodo || String(vx.desde).slice(0, 4)) : new Date().getFullYear()}"></label>
      <label class="c2m-l" style="grid-column:1/-1">Observación<input type="text" id="c2va-o" value="${esc(vx ? vx.obs || '' : '')}" placeholder="Ej.: adelanto de las del año que viene"></label></div>
      <div class="c2-f" id="c2va-q" style="font-size:var(--c2-fs-sm);margin-top:8px">${e ? `Le quedan ${C2.empCalc(e).quedan} días de ${new Date().getFullYear()}. ` : ''}Las vacaciones son días corridos.</div>
      <label style="display:flex;gap:8px;align-items:center;margin-top:10px;font-size:var(--c2-fs-sm)"><input type="checkbox" id="c2va-liq" ${vx && !vacLiq(vx.id) ? '' : 'checked'} onchange="C2.vacCalc()" style="width:17px;height:17px"> 💸 Liquidar el pago de las vacaciones</label>
      <div class="c2-note" id="c2va-plata" style="margin-top:6px;font-size:var(--c2-fs-sm)"></div>`,
      `<button class="c2-btn pri" onclick="C2.vacGuardar(${e ? e.id : 'null'}${vx ? ',' + vx.id : ''})">Guardar</button>`);
    C2._vacEmpl = e ? e.id : null; C2.vacCalc();
  };
  // v3.9.240: plata de las vacaciones = días × sueldo ÷ 25, se paga el día hábil anterior a que se vaya
  const vacLiq = vid => C2.sue.liq.find(l => !l.anulado && String(l.vacacion_id || '') === String(vid));
  const vacMonto = (e, dias) => e && num(e.sueldo) && dias > 0 ? Math.round(dias * num(e.sueldo) / 25 * 100) / 100 : 0;
  function vacFechaPago(desde) { const d = new Date(String(desde).slice(0, 10) + 'T12:00:00'); do { d.setDate(d.getDate() - 1); } while (d.getDay() === 0 || d.getDay() === 6); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  C2.vacCalc = function () {
    const box = document.getElementById('c2va-plata'); if (!box) return;
    const e = sEmpl(C2._vacEmpl || val('c2va-e')), dias = Math.round(Number(val('c2va-n'))) || 0, d = val('c2va-d'), liq = !!val('c2va-liq');
    if (!liq) { box.innerHTML = 'No se liquida: no va a aparecer para pagar.'; return; }
    if (!e) { box.innerHTML = 'Elegí el empleado para ver cuánto hay que pagarle.'; return; }
    if (!num(e.sueldo)) { box.innerHTML = '⚠️ ' + esc(e.nombre) + ' no tiene sueldo cargado: no se puede calcular. Cargalo en la ficha (Trabajo).'; return; }
    if (!dias) { box.innerHTML = 'Poné los días para ver cuánto hay que pagarle.'; return; }
    box.innerHTML = `💸 A pagar <b>${$c(vacMonto(e, dias))}</b> · ${dias} días × (sueldo ${$c(num(e.sueldo))} ÷ 25 = ${$c(num(e.sueldo) / 25)})${d ? `<br>Aparece en Pagos del día del <b>${fD(vacFechaPago(d))}</b> (día hábil antes de que se vaya) para aprobar y pagar.` : ''}`;
  };
  // crea, actualiza o anula la liquidación de vacaciones en Sueldos. Devuelve un aviso ('' si salió bien).
  async function vacLiquidar(empId, v, liquidar) {
    const e = sEmpl(empId), ya = vacLiq(v.id);
    if (ya && liqCalc(ya).pag > 0) return ya && Math.abs(num(ya.neto) - vacMonto(e, v.dias)) > 0.5 ? ' · la liquidación ya tiene pagos: corregila a mano en Sueldos' : '';
    if (!liquidar || !e || !num(e.sueldo)) {
      if (!ya) return liquidar && e && !num(e.sueldo) ? ' · no se liquidó: no tiene sueldo cargado' : '';
      const r = await SB.from('c2_sueldo_liq').update({ anulado: true, anulado_por: quien(), anulado_at: new Date().toISOString(), motivo_anulacion: 'Vacaciones sin liquidar' }).eq('id', ya.id);
      return r.error ? ' · no se pudo anular la liquidación (' + errTxt(r.error) + ')' : '';
    }
    if (!e.empresa_id) return ' · no se liquidó: el empleado no tiene empresa (CUIT empleador)';
    const per = String(v.desde).slice(0, 7);
    if (C2.mesCerrado && C2.mesCerrado(per + '-01')) return ' · no se liquidó: ' + nomMes(per) + ' está cerrado';
    const monto = vacMonto(e, v.dias), obs = `Vacaciones ${v.dias} días × sueldo ${montoTxt(num(e.sueldo))} ÷ 25 · se va el ${fD(v.desde)}`;
    const row = { periodo: per, haberes: monto, descuentos: 0, neto: monto, dias: v.dias, vence: vacFechaPago(v.desde), observaciones: obs };
    const r = ya ? await SB.from('c2_sueldo_liq').update({ ...row, modificado_por: quien(), modificado_at: new Date().toISOString() }).eq('id', ya.id)
      : await SB.from('c2_sueldo_liq').insert({ ...row, empleado_id: Number(empId), tipo: 'vacaciones', empresa_id: Number(e.empresa_id), centro_id: e.centro_id ? Number(e.centro_id) : null, cargas: 0, revision: 'ok', vacacion_id: v.id, creado_por: quien() });
    if (r.error) return /vence|vacacion_id/.test(errTxt(r.error)) ? ' · para liquidarlas falta correr sql/vacaciones_pagos_alias.sql' : ' · no se pudo liquidar (' + errTxt(r.error) + ')';
    return '';
  }
  C2.vacEmp = function () { const e = sEmpl(val('c2va-e')), q = document.getElementById('c2va-q'); if (q) q.textContent = (e ? `Le quedan ${C2.empCalc(e).quedan} días de ${new Date().getFullYear()}. ` : '') + 'Las vacaciones son días corridos.'; C2.vacCalc(); };
  C2.vacDias = function () { const d = val('c2va-d'), h = val('c2va-h'), n = document.getElementById('c2va-n'); if (d && h && h >= d && n) n.value = Math.round((new Date(h + 'T12:00:00') - new Date(d + 'T12:00:00')) / 86400000) + 1; C2.vacCalc(); };
  C2.vacGuardar = async function (id, vid) {
    if (!empEdita()) return;
    if (!id) { id = Number(val('c2va-e')) || null; if (!id) return mErr('Elegí el empleado'); }
    const desde = val('c2va-d'), hasta = val('c2va-h'), dias = Math.round(Number(val('c2va-n'))), periodo = Math.round(Number(val('c2va-p'))) || Number(String(desde).slice(0, 4));
    if (!desde || !hasta) return mErr('Poné desde y hasta');
    if (hasta < desde) return mErr('"Hasta" no puede ser antes que "Desde"');
    if (!dias || dias <= 0) return mErr('Poné la cantidad de días');
    bloquear(true); mErr('');
    const vx = vid ? C2.vac.items.find(x => String(x.id) === String(vid)) : null;
    const fila = { desde, hasta, dias, periodo, obs: String(val('c2va-o') || '').trim() || null }, liquidar = !!val('c2va-liq');
    const r = vx ? await SB.from('c2_vacaciones').update(fila).eq('id', vx.id).select().single() : await SB.from('c2_vacaciones').insert({ empleado_id: id, ...fila, creado_por: quien() }).select().single();
    if (r.error) { bloquear(false); return mErr(/c2_vacaciones/.test(errTxt(r.error)) ? 'Falta correr cancelacion_empleados.sql en Supabase' : 'Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_vacaciones', id, [{ campo: vx ? 'Vacaciones · cambiadas' : 'Vacaciones · nuevas', ant: vx ? vx.desde + ' → ' + vx.hasta + ' · ' + vx.dias + ' días' : null, nuevo: desde + ' → ' + hasta + ' · ' + dias + ' días' }]);
    const vRow = r.data || (vx ? { ...vx, ...fila } : null), aviso = vRow && C2.sue.ok ? await vacLiquidar(id, vRow, liquidar) : '';   // v3.9.240
    C2.cerrarModal(); toast((vx ? 'Vacaciones cambiadas ✓' : 'Vacaciones cargadas ✓') + (liquidar && !aviso && vRow ? ' · el pago quedó en Pagos del día del ' + fD(vacFechaPago(desde)) : '') + aviso, aviso ? 'warn' : 'ok'); C2.calMes = String(desde).slice(0, 7); await Promise.all([cargarVacaciones(), C2.sue.ok ? cargarSueldos() : null]); C2.render();
  };
  C2.vacBorrar = async function (vid) {
    if (!empEdita()) return;
    const v = C2.vac.items.find(x => String(x.id) === String(vid)); if (!v) return;
    if (typeof borrarOPedir === 'function' && !borrarOPedir('vacaciones', vid, fD(v.desde) + ' → ' + fD(v.hasta) + ' · ' + v.dias + ' días')) return;
    if (!confirm('¿Borrar estas vacaciones?')) return;
    const r = await SB.from('c2_vacaciones').delete().eq('id', vid);
    if (r.error) { toast('Error: ' + errTxt(r.error), 'er'); return; }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_vacaciones', v.empleado_id, [{ campo: 'Vacaciones · borradas', ant: v.desde + ' → ' + v.hasta, nuevo: null }]);
    // v3.9.240: si tenía el pago liquidado y no se pagó nada, se anula
    const lq = C2.sue.ok && vacLiq(vid);
    if (lq) { if (liqCalc(lq).pag > 0) toast('Ojo: el pago de esas vacaciones ya tiene pagos. Revisalo en Sueldos.', 'warn'); else await SB.from('c2_sueldo_liq').update({ anulado: true, anulado_por: quien(), anulado_at: new Date().toISOString(), motivo_anulacion: 'Se borraron las vacaciones' }).eq('id', lq.id); }
    await Promise.all([cargarVacaciones(), lq ? cargarSueldos() : null]); C2.render();
  };


  // ══════════════════════════════════════════════════════════════
  // v3.9.175 — 📅 CALENDARIO de Empleados (vacaciones y cumpleaños) + usuario del sistema de cada uno
  // Las contraseñas están cifradas: nadie las puede ver. Un administrador de usuarios puede poner una nueva (usuario_clave).
  // SQL: empleados_calendario.sql
  // ══════════════════════════════════════════════════════════════
  function empNav() {
    const t = C2.empId ? 'lista' : (C2.empTab || 'lista');
    return `<div class="c2-ng"><button onclick="volverAlPanelPrincipal()"><span>← Panel</span></button>
      <button class="${t === 'lista' ? 'on' : ''}" onclick="C2.empId=null;C2.empTab='lista';C2.render()"><span>👥 Empleados</span></button>
      <button class="${t === 'cal' ? 'on' : ''}" onclick="C2.empId=null;C2.empTab='cal';C2.render()"><span>📅 Calendario</span></button>${manEsAdmin() ? `
      <button class="${t === 'ped' ? 'on' : ''}" onclick="C2.empId=null;C2.empTab='ped';C2.render()"><span>📥 Pedidos${pedBadge()}</span></button>
      <button class="${t === 'man' ? 'on' : ''}" onclick="C2.empId=null;C2.empTab='man';C2.render()"><span>📚 Manuales</span></button>
      <button onclick="showV('usuarios')"><span>🔐 Usuarios y permisos</span></button>` : ''}</div>`;
  }
  const nomCorto = e => { const p = String(e.nombre || '').trim().split(/\s+/); return p[0] || '—'; };
  const ymd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  // fecha del cumpleaños en un año dado (29/2 cae el 28/2 en los años no bisiestos)
  const cumpleEn = (nac, y) => { const [, m, d] = String(nac).slice(0, 10).split('-').map(Number); const ult = new Date(y, m, 0).getDate(); return y + '-' + String(m).padStart(2, '0') + '-' + String(Math.min(d, ult)).padStart(2, '0'); };
  function proxCumple() {
    const h = hoy(), y = Number(h.slice(0, 4));
    const L = C2.sue.empl.filter(e => e.activo !== false && !e.prueba && e.fecha_nacimiento).map(e => { let f = cumpleEn(e.fecha_nacimiento, y); if (f < h) f = cumpleEn(e.fecha_nacimiento, y + 1); return { e, f, dias: Math.round((new Date(f + 'T12:00:00') - new Date(h + 'T12:00:00')) / 86400000) }; });
    return L.sort((a, b) => a.dias - b.dias)[0] || null;
  }
  // un color fijo por empleado (por orden de id), para reconocerlo en el calendario
  const CAL_COL = [['#dbeafe', '#1e40af'], ['#dcfce7', '#166534'], ['#fef3c7', '#92400e'], ['#fce7f3', '#9d174d'], ['#ede9fe', '#5b21b6'], ['#cffafe', '#155e75'], ['#ffedd5', '#9a3412'], ['#e2e8f0', '#334155']];
  const calCol = id => { const ids = C2.sue.empl.map(e => Number(e.id)).sort((a, b) => a - b); const i = ids.indexOf(Number(id)); return CAL_COL[(i < 0 ? 0 : i) % CAL_COL.length]; };
  C2.calMover = function (n) {
    if (n === 0) { C2.calMes = hoy().slice(0, 7); C2.render(); return; }
    const [y, m] = (C2.calMes || hoy().slice(0, 7)).split('-').map(Number); const d = new Date(y, m - 1 + n, 1);
    C2.calMes = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); C2.render();
  };
  function vistaCalEmpleados() {
    const ym = C2.calMes || hoy().slice(0, 7), [y, m] = ym.split('-').map(Number), w = empEdita(), h = hoy();
    const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
    const primero = new Date(y, m - 1, 1), ini = new Date(primero); ini.setDate(1 - ((primero.getDay() + 6) % 7));   // arranca el lunes
    const dias = []; for (let i = 0; i < 42; i++) { const d = new Date(ini); d.setDate(ini.getDate() + i); dias.push(d); if (i >= 34 && d.getMonth() !== m - 1 && d.getDay() === 0) break; }
    const vacs = C2.vac.items, emp = id => sEmpl(id);
    const enDia = f => {
      const out = [];
      vacs.filter(v => String(v.desde) <= f && String(v.hasta) >= f).forEach(v => { const e = emp(v.empleado_id); if (e) out.push({ t: 'vac', e, v }); });
      C2.aus.items.filter(a => String(a.desde) <= f && String(a.hasta) >= f).forEach(a => { const e = emp(a.empleado_id); if (e) out.push({ t: 'aus', e, a }); });   // v3.9.214
      C2.sue.empl.filter(e => e.activo !== false && e.fecha_nacimiento && cumpleEn(e.fecha_nacimiento, Number(f.slice(0, 4))) === f).forEach(e => out.push({ t: 'cum', e }));
      return out;
    };
    const chip = x => { const [bg, fg] = calCol(x.e.id);
      if (x.t === 'aus') { const t = ausT(x.a.tipo); return `<div class="c2-calc" style="background:#f1f5f9;color:#334155;border-color:#cbd5e1" onclick="event.stopPropagation();C2.empVer(${x.e.id},'vac')" title="${esc(x.e.nombre)} · ${esc(t[1])} · ${esc(ausTxt(x.a))}">${t[2]} ${esc(nomCorto(x.e))}</div>`; }
      return x.t === 'cum'
        ? `<div class="c2-calc" style="background:#fff7ed;color:#9a3412;border-color:#fdba74" onclick="event.stopPropagation();C2.empVer(${x.e.id})" title="Cumpleaños de ${esc(x.e.nombre)}">🎂 ${esc(nomCorto(x.e))}</div>`
        : `<div class="c2-calc" style="background:${bg};color:${fg}" onclick="event.stopPropagation();C2.empVer(${x.e.id})" title="${esc(x.e.nombre)} · vacaciones ${fD(x.v.desde)} → ${fD(x.v.hasta)} (${x.v.dias} días)">🏖️ ${esc(nomCorto(x.e))}</div>`; };
    const celdas = dias.map(d => { const f = ymd(d), fuera = d.getMonth() !== m - 1, it = enDia(f);
      return `<div class="c2-cald${fuera ? ' fuera' : ''}${f === h ? ' hoy' : ''}${w ? ' click' : ''}"${w ? ` onclick="C2.vacNueva(null,'${f}')" title="Cargar vacaciones desde el ${fD(f)}"` : ''}><div class="n">${d.getDate()}</div>${it.map(chip).join('')}</div>`; }).join('');
    // lo que pasa este mes, en texto
    const finMes = ymd(new Date(y, m, 0)), iniMes = ym + '-01';
    const delMes = [
      ...C2.aus.items.filter(a => String(a.desde) <= finMes && String(a.hasta) >= iniMes && emp(a.empleado_id)).map(a => { const t = ausT(a.tipo); return { f: String(a.desde), txt: `${t[2]} <b>${esc(emp(a.empleado_id).nombre)}</b> · ${esc(t[1].toLowerCase())} ${a.desde === a.hasta ? 'el ' + fD(a.desde) : fD(a.desde) + ' → ' + fD(a.hasta)} · ${esc(ausTxt(a))}${a.con_goce ? '' : ' · sin goce'}${a.obs ? ' · ' + esc(a.obs) : ''}` }; }),   // v3.9.214
      ...vacs.filter(v => String(v.desde) <= finMes && String(v.hasta) >= iniMes).map(v => ({ f: String(v.desde), txt: `🏖️ <b>${esc((emp(v.empleado_id) || {}).nombre || '—')}</b> · vacaciones ${fD(v.desde)} → ${fD(v.hasta)} · ${v.dias} días${v.obs ? ' · ' + esc(v.obs) : ''}` })),
      ...C2.sue.empl.filter(e => e.activo !== false && e.fecha_nacimiento).map(e => ({ e, f: cumpleEn(e.fecha_nacimiento, y) })).filter(x => x.f.slice(0, 7) === ym).map(x => ({ f: x.f, txt: `🎂 <b>${esc(x.e.nombre)}</b> · cumpleaños el ${fD(x.f)}${anios(x.e.fecha_nacimiento, x.f) !== null ? ' · cumple ' + anios(x.e.fecha_nacimiento, x.f) : ''}` }))
    ].sort((a, b) => a.f.localeCompare(b.f));
    const sinNac = C2.sue.empl.filter(e => e.activo !== false && !e.fecha_nacimiento);
    return `<div class="c2-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap">
          <div style="display:flex;align-items:center;gap:8px"><button class="c2-btn" onclick="C2.calMover(-1)" title="Mes anterior">‹</button><h3 style="margin:0;min-width:170px;text-align:center">${MESES[m - 1]} ${y}</h3><button class="c2-btn" onclick="C2.calMover(1)" title="Mes siguiente">›</button>${ym !== h.slice(0, 7) ? '<button class="c2-btn" onclick="C2.calMover(0)">Hoy</button>' : ''}</div>
          ${w ? '<span style="display:flex;gap:8px"><button class="c2-btn" onclick="C2.ausNueva(null)">🩺 Cargar ausencia</button><button class="c2-btn pri" onclick="C2.vacNueva(null)">🏖️ Cargar vacaciones</button></span>' : ''}
        </div>
         <div class="c2-sub" style="margin-top:6px">🏖️ vacaciones · 🤒 licencias y faltas · 🎂 cumpleaños. ${w ? 'Tocá un día para cargar vacaciones desde esa fecha; tocá un nombre para ver su ficha.' : 'Tocá un nombre para ver su ficha.'}</div>
        <div class="c2-cal">${['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'].map(x => `<div class="c2-calh">${x}</div>`).join('')}${celdas}</div>
        <div style="margin-top:12px">${delMes.length ? delMes.map(x => `<div style="padding:5px 0;border-top:1px solid var(--line)">${x.txt}</div>`).join('') : '<div class="c2-sub">No hay vacaciones, ausencias ni cumpleaños este mes.</div>'}</div>
        ${sinNac.length ? `<div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:10px">Sin fecha de nacimiento cargada (no aparecen sus cumpleaños): ${sinNac.map(e => `<a href="#" onclick="C2.empVer(${e.id});return false">${esc(nomCorto(e))}</a>`).join(', ')}</div>` : ''}
      </div>`;
  }
  // usuario del sistema en la ficha
  const puedeClaves = () => { if (!ME) return false; if (ME.usr === 'admin') return true; const n = typeof permNivel === 'function' ? permNivel('sistema.usuarios') : null; return n === null ? ME.rol === 'admin' : n === 'editar'; };
  function usrFicha(e) {
    const u = e.usr ? C2.usrs.items.find(x => x.usr === e.usr) : null;
    const fila = (t, v) => `<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-top:1px solid var(--line)"><span class="c2-f">${t}</span><span style="font-weight:700;text-align:right">${v}</span></div>`;
    if (!e.usr) return `<div class="c2-sub" style="margin-top:8px">No tiene un usuario asignado.${empEdita() ? ' Elegilo en ✏️ Editar ficha.' : ''}</div>`;
    return `<div style="margin-top:8px">${fila('Usuario', `<code>${esc(e.usr)}</code>`)}${fila('Nombre en el sistema', esc(u ? u.nom : '—'))}
      ${fila('Contraseña', '🔒 cifrada (nadie la puede ver)')}${fila('Último ingreso', u && u.last_seen ? fD(String(u.last_seen).slice(0, 10)) + ' ' + String(new Date(u.last_seen).toTimeString()).slice(0, 5) : '—')}
      ${u && u.activo === false ? fila('Estado', '<span class="c2-b gy">usuario desactivado</span>') : ''}
      ${e.pase_hasta && new Date(e.pase_hasta) > new Date() ? fila('Pase de emergencia', '🔓 hasta las ' + String(new Date(e.pase_hasta).toTimeString()).slice(0, 5)) : ''}
      ${puedeClaves() ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"><button class="c2-btn" onclick="C2.empClave('${esc(e.usr)}')">🔑 Poner contraseña nueva</button><button class="c2-btn" title="Puede entrar aunque esté fuera de horario o de vacaciones" onclick="C2.empPase('${esc(e.usr)}')">🔓 Dejar entrar 2 h</button></div>` : ''}</div>`;
  }
  C2.empClave = function (usr) {
    if (!puedeClaves()) return;
    C2.modal('🔑 Contraseña nueva · ' + esc(usr), `<div class="c2-sub" style="margin-bottom:10px">Las contraseñas están cifradas y no se pueden ver. Acá le ponés una nueva; después se la pasás a la persona y la puede cambiar en Mi cuenta. Si estaba con el sistema abierto, va a tener que volver a entrar.</div>
      <div style="display:grid;gap:10px"><label class="c2m-l">Contraseña nueva *<input type="password" id="c2cl-a" autocomplete="new-password"></label>
      <label class="c2m-l">Repetila *<input type="password" id="c2cl-b" autocomplete="new-password"></label></div>`,
      `<button class="c2-btn pri" onclick="C2.empClaveGuardar('${esc(usr)}')">Guardar contraseña</button>`);
  };
  C2.empClaveGuardar = async function (usr) {
    if (!puedeClaves()) return;
    const a = String(val('c2cl-a') || ''), b = String(val('c2cl-b') || '');
    if (a.length < 4) return mErr('Tiene que tener al menos 4 caracteres');
    if (a !== b) return mErr('Las dos no coinciden');
    bloquear(true); mErr('');
    try { await _rpc('usuario_clave', { p_usr: usr, p_nueva: a }); }
    catch (e) { bloquear(false); return mErr(/usuario_clave/.test(String(e.message || e)) ? 'Falta correr empleados_calendario.sql en Supabase' : 'Error: ' + (e.message || e)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('usuarios', usr, [{ campo: 'Contraseña', ant: null, nuevo: 'cambiada por ' + quien() }]);
    C2.cerrarModal(); toast('Contraseña nueva guardada ✓', 'ok');
  };


  // ══════════════════════════════════════════════════════════════
  // v3.9.176 — 🕘 HORARIO DE TRABAJO por día (c2_empleados.horarios = {"1":["08:30","17:30"], … "7":…}; 1 = lunes).
  // Sin horario cargado = puede entrar a cualquier hora. Con horario: fuera de esas horas, o de vacaciones, la base no lo deja entrar
  // (función _acceso_bloqueo en login / sesion_validar / sesion_ok). SQL: empleados_acceso.sql
  // ══════════════════════════════════════════════════════════════
  const DIAS_SEM = [['1', 'Lunes'], ['2', 'Martes'], ['3', 'Miércoles'], ['4', 'Jueves'], ['5', 'Viernes'], ['6', 'Sábado'], ['7', 'Domingo']];
  const horDe = e => { const h = e && e.horarios; return h && typeof h === 'object' && Object.keys(h).length ? h : null; };
  function horFicha(e) {
    const h = horDe(e);
    if (!h) return `<div class="c2-sub" style="margin-top:8px">Sin horario: puede entrar al sistema a cualquier hora.${e.usr ? '' : ' (Además no tiene usuario asignado.)'}</div>`;
    return `<div style="font-weight:800;margin-top:8px">${esc(horResumen(h))}</div><table class="c2-t" style="margin-top:6px"><tbody>${DIAS_SEM.map(([k, n]) => { const r = h[k]; return `<tr><td>${n}</td><td class="n" style="font-weight:700">${r && r[0] && r[1] ? esc(r[0]) + ' a ' + esc(r[1]) : '<span style="color:var(--muted);font-weight:400">no trabaja</span>'}</td></tr>`; }).join('')}</tbody></table>
      <div class="c2-f" style="font-size:var(--c2-fs-xs);margin-top:6px">${e.usr ? 'Fuera de este horario, y cuando está de vacaciones, no puede entrar al sistema.' : 'Asignale un usuario para que el horario limite su ingreso.'}</div>`;
  }
  C2.horEditar = function (id) {
    if (!empEdita()) return;
    const e = sEmpl(id); if (!e) return;
    const h = horDe(e) || { 1: ['08:30', '17:30'], 2: ['08:30', '17:30'], 3: ['08:30', '17:30'], 4: ['08:30', '17:30'], 5: ['08:30', '17:30'] };
    const inp = 'style="border:1.5px solid var(--line);border-radius:8px;padding:6px 8px"';
    C2.modal('🕘 Horario · ' + esc(e.nombre), `<div class="c2-sub" style="margin-bottom:10px">Marcá los días que trabaja y de qué hora a qué hora. Fuera de ese horario el sistema no lo deja entrar (y si está adentro, lo saca).</div>
      <table class="c2-t"><tbody>${DIAS_SEM.map(([k, n]) => { const r = h[k]; return `<tr><td><label style="display:flex;gap:6px;align-items:center"><input type="checkbox" id="c2ho-on-${k}"${r ? ' checked' : ''}> ${n}</label></td>
        <td><input type="time" id="c2ho-d-${k}" value="${esc(r ? r[0] : '08:30')}" ${inp}></td><td>a</td><td><input type="time" id="c2ho-h-${k}" value="${esc(r ? r[1] : '17:30')}" ${inp}></td></tr>`; }).join('')}</tbody></table>`,
      `${horDe(e) ? `<button class="c2-btn" onclick="C2.horGuardar(${e.id},true)">Quitar horario (entra siempre)</button>` : ''}<button class="c2-btn pri" onclick="C2.horGuardar(${e.id})">Guardar</button>`);
  };
  C2.horGuardar = async function (id, quitar) {
    if (!empEdita()) return;
    const e = sEmpl(id); if (!e) return;
    let h = null;
    if (!quitar) {
      h = {};
      for (const [k, n] of DIAS_SEM) {
        if (!val('c2ho-on-' + k)) continue;
        const d = val('c2ho-d-' + k), a = val('c2ho-h-' + k);
        if (!d || !a) return mErr('Poné las dos horas del ' + n.toLowerCase());
        if (a <= d) return mErr('El ' + n.toLowerCase() + ' la hora de salida tiene que ser después de la de entrada');
        h[k] = [d, a];
      }
      if (!Object.keys(h).length) return mErr('Marcá al menos un día, o usá “Quitar horario”');
    }
    return horGuardarObj(id, h, quitar);
  };
  async function horGuardarObj(id, h, quitar) {
    const e = sEmpl(id); if (!e) return;
    bloquear(true); mErr('');
    const r = await SB.from('c2_empleados').update({ horarios: h }).eq('id', id);
    if (r.error) { bloquear(false); return mErr(/horarios/.test(errTxt(r.error)) ? 'Falta correr empleados_acceso.sql en Supabase' : 'Error: ' + errTxt(r.error)); }
    if (typeof registrarHistorial === 'function') registrarHistorial('c2_empleados', id, [{ campo: 'Empleado · horario', ant: JSON.stringify(horDe(e)), nuevo: JSON.stringify(h) }]);
    C2.cerrarModal(); toast(quitar ? 'Horario quitado ✓' : 'Horario guardado ✓', 'ok'); await cargarSueldos(); C2.render();
  }
  // v3.9.177: editor CHICO de horario: días con botoncitos + una sola franja (entra / sale). "Distinto por día" abre el detallado.
  const DIA_L = { 1: 'L', 2: 'M', 3: 'X', 4: 'J', 5: 'V', 6: 'S', 7: 'D' }, DIA_C = { 1: 'Lun', 2: 'Mar', 3: 'Mié', 4: 'Jue', 5: 'Vie', 6: 'Sáb', 7: 'Dom' };
  const hhmm = t => String(t || '').replace(/^0(\d):/, '$1:');
  // "Lun a Vie 8:30–17:30 · Sáb 9:00–13:00"
  function horResumen(h) {
    if (!h) return '';
    const g = []; for (let d = 1; d <= 7; d++) { const r = h[d] || h[String(d)]; const k = r ? r[0] + '-' + r[1] : null; const u = g[g.length - 1]; if (k && u && u.k === k && u.b === d - 1) u.b = d; else if (k) g.push({ k, a: d, b: d, r }); }
    return g.map(x => (x.a === x.b ? DIA_C[x.a] : x.b - x.a === 1 ? DIA_C[x.a] + ' y ' + DIA_C[x.b] : DIA_C[x.a] + ' a ' + DIA_C[x.b]) + ' ' + hhmm(x.r[0]) + '–' + hhmm(x.r[1])).join(' · ');
  }
  C2.horChico = function (id) {
    if (!empEdita()) return;
    const e = sEmpl(id); if (!e) return;
    const h = horDe(e), rs = h ? Object.values(h) : [];
    const varios = new Set(rs.map(r => r.join('-'))).size > 1;
    if (varios) return C2.horEditar(id);   // ya tiene franjas distintas: va directo al detallado
    const r0 = rs[0] || ['08:30', '17:30'], on = d => h ? !!(h[d] || h[String(d)]) : d <= 5;
    const inp = 'style="border:1.5px solid var(--line);border-radius:8px;padding:6px 8px;font-size:var(--c2-fs)"';
    C2.modal('🕘 ' + esc(e.nombre), `<div class="c2-sub" style="margin-bottom:10px">Días y horario en que puede usar el sistema.</div>
      <div style="display:flex;gap:5px;flex-wrap:wrap">${[1, 2, 3, 4, 5, 6, 7].map(d => `<label class="c2-hdia" title="${DIA_C[d]}"><input type="checkbox" id="c2hc-${d}"${on(d) ? ' checked' : ''}><span>${DIA_L[d]}</span></label>`).join('')}</div>
      <div style="display:flex;gap:6px;margin:8px 0 12px;flex-wrap:wrap">${[['Lun a Vie', [1, 2, 3, 4, 5]], ['Lun a Sáb', [1, 2, 3, 4, 5, 6]], ['Todos', [1, 2, 3, 4, 5, 6, 7]]].map(([t, L]) => `<button class="c2-btn" style="padding:3px 10px;font-size:var(--c2-fs-sm)" onclick="[1,2,3,4,5,6,7].forEach(d=>{document.getElementById('c2hc-'+d).checked=${JSON.stringify(L)}.includes(d)})">${t}</button>`).join('')}</div>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><span class="c2-f">Entra</span><input type="time" id="c2hc-d" value="${esc(r0[0])}" ${inp}><span class="c2-f">Sale</span><input type="time" id="c2hc-h" value="${esc(r0[1])}" ${inp}></div>
      <div style="margin-top:12px;font-size:var(--c2-fs-sm)"><a href="#" onclick="C2.horEditar(${e.id});return false">Horario distinto por día →</a></div>`,
      `${h ? `<button class="c2-btn" onclick="C2.horGuardar(${e.id},true)">Sin horario</button>` : ''}<button class="c2-btn pri" onclick="C2.horGuardarChico(${e.id})">Guardar</button>`);
  };
  C2.horGuardarChico = function (id) {
    const d = val('c2hc-d'), a = val('c2hc-h'), dias = [1, 2, 3, 4, 5, 6, 7].filter(x => val('c2hc-' + x));
    if (!dias.length) return mErr('Marcá al menos un día, o usá “Sin horario”');
    if (!d || !a) return mErr('Poné la hora de entrada y de salida');
    if (a <= d) return mErr('La salida tiene que ser después de la entrada');
    const h = {}; dias.forEach(x => { h[x] = [d, a]; });
    return horGuardarObj(id, h);
  };


  // v3.9.178: pase de emergencia desde la ficha (usuario_pase, solo administrador de usuarios)
  C2.empPase = async function (usr) {
    if (!puedeClaves()) return;
    if (typeof semPase === 'function') { await semPase(usr, 120); await cargarSueldos(); C2.render(); }
  };

})();

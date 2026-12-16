// v3.9.209: código de Reportes y gráficos (antes estaba adentro de index.html). Se carga desde index.html con ?v=versión.

let chartTorta = null;
let chartBarras = null;

function showRepTab(tab) {
  if (!['solicitudes-hoy', 'solicitudes-ayer'].includes(tab)) _TB.tab = tab;   // v3.9.155
  ['tablero','bancosconc','trabadas','torta','barras','comisiones','prendas-pend','solicitudes-hoy','solicitudes-ayer','conversion-conc','listado-prendas','financiamiento','brecha'].forEach(t => {
    document.getElementById('rep-'+t).style.display = t===tab ? '' : 'none';
    const btn = document.getElementById('tab-'+t);
    if (btn) {
      btn.style.borderBottomColor = t===tab ? 'var(--blue)' : 'transparent';
      btn.style.color = t===tab ? 'var(--blue)' : 'var(--muted)';
      btn.style.fontWeight = t===tab ? '700' : '600';
    }
  });
  if (tab === 'tablero') renderTablero();
  else if (tab === 'bancosconc') renderBancosConc();
  else if (tab === 'trabadas') renderPrendasTrabadas();
  else if (tab === 'prendas-pend') renderPrendasPendientes();
  else if (tab === 'solicitudes-hoy') renderSolicitudesHoy();
  else if (tab === 'solicitudes-ayer') renderSolicitudesAyer();
  else if (tab === 'conversion-conc') renderConversionConc();
  else if (tab === 'listado-prendas') renderListadoPrendas();
  else if (tab === 'financiamiento') { poblarFiltroFinBancos(); renderFinanciamiento(); }
  else if (tab === 'brecha') renderBrecha();
  else setTimeout(renderReportes, 50);
}

async function exportBrechaExcel() {
  if (typeof soloAdminDescarga === 'function' && !soloAdminDescarga()) return;   // v3.9.253: solo el administrador descarga
  const rows = [...document.querySelectorAll('#brecha-tbody tr')];
  if (!rows.length) { toast('Sin datos para exportar', 'warn'); return; }

  if (!window.XLSX) {
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
      s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  const fBanco   = document.getElementById('brecha-banco')?.value || '';
  const fUmbral  = document.getElementById('brecha-umbral')?.value || '';
  const fDesde   = document.getElementById('brecha-desde')?.value || '';
  const fHasta   = document.getElementById('brecha-hasta')?.value || '';
  const mon = v => v ? '$' + Number(v).toLocaleString('es-AR') : '—';

  let data = window._brechaData || [];

  const exportRows = data.map(r => ({
    'Cliente':         r.nombrecliente || '—',
    'DNI':             r.dni || '—',
    'Banco':           r.banco || '—',
    'Concesionaria':   r.concesionaria || '—',
    'Fecha':           r.fecha || r.fechaReg || '—',
    'Valor auto ($)':  r._veh || 0,
    'Importe banco ($)': r._imp || 0,
    'Brecha ($)':      Math.round(r._brecha) || 0,
    '% Faltante':      parseFloat(r._pct.toFixed(2)) || 0,
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(exportRows);
  ws['!cols'] = [
    {wch:28},{wch:12},{wch:14},{wch:24},{wch:12},
    {wch:16},{wch:18},{wch:16},{wch:12}
  ];
  XLSX.utils.book_append_sheet(wb, ws, 'Brecha');
  const fecha = hoyLocal();
  XLSX.writeFile(wb, `Brecha_Financiamiento_${fecha}.xlsx`);
}

let _brechaSort = { col: 'fecha', dir: -1 };

function sortBrecha(col) {
  if (_brechaSort.col === col) _brechaSort.dir *= -1;
  else { _brechaSort.col = col; _brechaSort.dir = 1; }
  renderBrecha();
}

function renderBrecha() {
  const tbody   = document.getElementById('brecha-tbody');
  const empty   = document.getElementById('brecha-empty');
  const countEl = document.getElementById('brecha-count');
  if (!tbody) return;

  const selBanco = document.getElementById('brecha-banco');
  if (selBanco && selBanco.options.length === 1) {
    const bancos = [...new Set(RECORDS.filter(r => (r.estado||'').toUpperCase()==='APROBADO').map(r=>r.banco).filter(Boolean))].sort();
    bancos.forEach(b => { const o = document.createElement('option'); o.value = b; o.textContent = b; selBanco.appendChild(o); });
  }

  const fBanco   = document.getElementById('brecha-banco')?.value || '';
  const fUmbral  = parseFloat(document.getElementById('brecha-umbral')?.value || '') || null;
  const fDesde   = document.getElementById('brecha-desde')?.value || '';
  const fHasta   = document.getElementById('brecha-hasta')?.value || '';
  const fAgrup   = document.getElementById('brecha-agrup')?.value || 'banco';
  const mon = v => v ? '$' + Math.round(Number(v)).toLocaleString('es-AR') : '—';
  const pctColor = p => p <= 20 ? '#059669' : p <= 25 ? '#d97706' : '#dc2626';

  let data = RECORDS.filter(r => {
    if ((r.estado||'').toUpperCase() !== 'APROBADO') return false;
    const veh = parseFloat(String(r.vehiculo||0).replace(/[$,.]/g,'')) || 0;
    const imp = parseFloat(String(r.importe||0).replace(/[$,.]/g,'')) || 0;
    return veh > 0 && imp > 0;
  }).map(r => {
    const veh    = parseFloat(String(r.vehiculo||0).replace(/[$,.]/g,'')) || 0;
    const imp    = parseFloat(String(r.importe||0).replace(/[$,.]/g,'')) || 0;
    const brecha = veh - imp;
    const pct    = (brecha / veh) * 100;
    return { ...r, _veh: veh, _imp: imp, _brecha: brecha, _pct: pct };
  });

  if (fBanco)  data = data.filter(r => r.banco === fBanco);
  if (fUmbral) data = data.filter(r => r._pct <= fUmbral);
  if (fDesde)  data = data.filter(r => (r.fecha || r.fechaReg || '') >= fDesde);
  if (fHasta)  data = data.filter(r => (r.fecha || r.fechaReg || '') <= fHasta);

  const col = _brechaSort.col;
  const dir = _brechaSort.dir;
  data.sort((a, b) => {
    const ga = (fAgrup === 'banco' ? a.banco : a.concesionaria) || '';
    const gb = (fAgrup === 'banco' ? b.banco : b.concesionaria) || '';
    const gCmp = ga.localeCompare(gb, 'es');
    if (gCmp !== 0) return gCmp;
    if (col === 'fecha')         return String(a.fecha||a.fechaReg||'').localeCompare(String(b.fecha||b.fechaReg||'')) * dir;
    if (col === 'cliente')       return String(a.nombrecliente||'').localeCompare(String(b.nombrecliente||''), 'es') * dir;
    if (col === 'banco')         return String(a.banco||'').localeCompare(String(b.banco||''), 'es') * dir;
    if (col === 'concesionaria') return String(a.concesionaria||'').localeCompare(String(b.concesionaria||''), 'es') * dir;
    if (col === 'vehiculo')      return (a._veh - b._veh) * dir;
    if (col === 'importe')       return (a._imp - b._imp) * dir;
    if (col === 'brecha')        return (a._brecha - b._brecha) * dir;
    if (col === 'pct')           return (a._pct - b._pct) * dir;
    return 0;
  });

  ['fecha','cliente','banco','concesionaria','vehiculo','importe','brecha','pct'].forEach(c => {
    const el = document.getElementById('bsort-'+c);
    if (el) el.textContent = col === c ? (dir === 1 ? ' ↑' : ' ↓') : '';
  });

  if (countEl) countEl.textContent = data.length + ' registro' + (data.length !== 1 ? 's' : '');
  window._brechaData = data;

  if (!data.length) { tbody.innerHTML = ''; empty.style.display = ''; return; }
  empty.style.display = 'none';

  const grupos = {};
  data.forEach(r => {
    const key = fAgrup === 'banco' ? (r.banco || '—') : (r.concesionaria || '—');
    if (!grupos[key]) grupos[key] = [];
    grupos[key].push(r);
  });

  let html = '';
  Object.entries(grupos).forEach(([grupo, regs]) => {
    const totalVeh    = regs.reduce((s, r) => s + r._veh, 0);
    const totalImp    = regs.reduce((s, r) => s + r._imp, 0);
    const totalBrecha = regs.reduce((s, r) => s + r._brecha, 0);
    const avgPct      = totalVeh > 0 ? (totalBrecha / totalVeh) * 100 : 0;

    html += `<tr style="background:var(--surface);border-bottom:2px solid var(--line)">
      <td colspan="7" style="padding:8px 12px;font-weight:700;font-size:13px">
        ${fAgrup === 'banco' ? colorBanco(grupo) : '🏢 ' + grupo}
        <span style="font-weight:400;color:var(--muted);font-size:12px;margin-left:8px">${regs.length} solicitud${regs.length !== 1 ? 'es' : ''}</span>
      </td></tr>`;

    regs.forEach(r => {
      html += `<tr style="border-bottom:1px solid var(--line)" onmouseenter="this.style.background='#f8fafc'" onmouseleave="this.style.background=''">
        <td style="padding:8px 12px;font-weight:600">${r.nombrecliente||'—'}</td>
        <td style="padding:8px 12px">${r.banco ? colorBanco(r.banco) : '—'}</td>
        <td style="padding:8px 12px;font-size:12px;color:var(--ink2)">${r.concesionaria||'—'}</td>
        <td style="padding:8px 12px;text-align:right;font-family:monospace">${mon(r._veh)}</td>
        <td style="padding:8px 12px;text-align:right;font-family:monospace">${mon(r._imp)}</td>
        <td style="padding:8px 12px;text-align:right;font-family:monospace;font-weight:600">${mon(r._brecha)}</td>
        <td style="padding:8px 12px;text-align:right;font-weight:700;color:${pctColor(r._pct)}">${r._pct.toFixed(1)}%</td>
      </tr>`;
    });

    html += `<tr style="background:#e8f4fd;border-bottom:3px solid var(--line)">
      <td colspan="3" style="padding:8px 12px;font-weight:700;font-size:12px;color:var(--ink2)">Subtotal ${grupo}</td>
      <td style="padding:8px 12px;text-align:right;font-family:monospace;font-weight:700">${mon(totalVeh)}</td>
      <td style="padding:8px 12px;text-align:right;font-family:monospace;font-weight:700">${mon(totalImp)}</td>
      <td style="padding:8px 12px;text-align:right;font-family:monospace;font-weight:700">${mon(totalBrecha)}</td>
      <td style="padding:8px 12px;text-align:right;font-weight:700;color:${pctColor(avgPct)}">${avgPct.toFixed(1)}%</td>
    </tr>`;
  });

  tbody.innerHTML = html;
}

function poblarFiltroFinBancos() {
  const sel = document.getElementById('fin-banco');
  if (!sel || sel.options.length > 1) return;
  const bancos = [...new Set(RECORDS.filter(r => (r.estado||'').toUpperCase()==='APROBADO').map(r => r.banco).filter(Boolean))].sort();
  bancos.forEach(b => { const o = document.createElement('option'); o.value = b; o.textContent = b; sel.appendChild(o); });
}

async function exportarFinanciamientoPDF() {
  if (typeof soloAdminDescarga === 'function' && !soloAdminDescarga()) return;   // v3.9.253: solo el administrador descarga
  const data = window._finData || [];
  if (!data.length) return alert('Primero cargá la sección % Financiamiento');

  // Cargar jsPDF y autoTable
  if (!window.jspdf) {
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
      s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }
  if (!window.jspdf?.jsPDF?.API?.autoTable) {
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js';
      s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const mon  = v => v ? '$' + Math.round(parseFloat(String(v).replace(/[$,]/g,''))).toLocaleString('es-AR') : '—';
  const fmtD = v => v ? v.split('-').reverse().join('/') : '—';

  const head = [['Fecha','Cliente','Concesionaria','Banco','Tipo','Año','Valor veh.','Importe','% Real','%Banco','Diferencia']];
  const body = data.map(r => {
    const imp = parseFloat(String(r.importe||0).replace(/[$,]/g,''))||0;
    const veh = parseFloat(String(r.vehiculo||0).replace(/[$,]/g,''))||0;
    const pctReal = (imp && veh) ? ((imp/veh)*100).toFixed(1)+'%' : '—';
    const bancoUp = (r.banco||'').toUpperCase();
    const tipoUp  = (r.tipocta||'').toUpperCase();
    const anioStr = String(r.anio||'').toUpperCase().replace(/\s/g,'');
    const es0km   = anioStr.includes('0KM');
    let pctConf = null;
    if (es0km) {
      const p = PCT_CACHE.find(p => p.banco.toUpperCase()===bancoUp && p.tipo_cta.toUpperCase()===tipoUp && p.condicion==='0KM');
      if (p) pctConf = p.porcentaje;
    } else {
      const anioVeh = parseInt(anioStr);
      if (anioVeh) {
        const antiguedad = new Date().getFullYear() - anioVeh;
        const todos = PCT_CACHE.filter(p => p.banco.toUpperCase()===bancoUp && p.tipo_cta.toUpperCase()===tipoUp && p.condicion==='USADO' && p.anios_antiguedad!=null);
        const cands = todos.filter(p => p.anios_antiguedad<=antiguedad);
        if (cands.length) pctConf = cands.reduce((a,b)=>b.anios_antiguedad>a.anios_antiguedad?b:a).porcentaje;
        else if (todos.length) pctConf = todos.reduce((a,b)=>a.anios_antiguedad<b.anios_antiguedad?a:b).porcentaje;
      }
    }
    const pctRealNum = (imp && veh) ? parseFloat(((imp/veh)*100).toFixed(1)) : null;
    const diff = (pctRealNum !== null && pctConf !== null) ? (pctRealNum - pctConf).toFixed(1) : '—';
    return [
      fmtD(r.fecha), r.nombrecliente||'—', r.concesionaria||'—', r.banco||'—',
      r.tipocta||'—', r.anio||'—', mon(r.vehiculo), mon(r.importe),
      pctReal, pctConf !== null ? pctConf+'%' : '—',
      diff !== '—' ? (parseFloat(diff)>0?'+':'')+diff+'%' : '—'
    ];
  });

  doc.setFontSize(13);
  doc.text('% Financiamiento — ' + new Date().toLocaleDateString('es-AR'), 14, 14);
  doc.autoTable({
    head, body,
    startY: 20,
    styles: { fontSize: 7, cellPadding: 2 },
    headStyles: { fillColor: [29, 111, 206], textColor: 255, fontStyle: 'bold' },
    alternateRowStyles: { fillColor: [245, 247, 250] },
    columnStyles: {
      0: {cellWidth: 18}, 1: {cellWidth: 30}, 2: {cellWidth: 28},
      3: {cellWidth: 18}, 4: {cellWidth: 10}, 5: {cellWidth: 12},
      6: {cellWidth: 22}, 7: {cellWidth: 22},
      8: {cellWidth: 12}, 9: {cellWidth: 12}, 10: {cellWidth: 14}
    }
  });

  const fecha = hoyLocal();
  doc.save(`Financiamiento_${fecha}.pdf`);
}

async function exportarFinanciamientoExcel() {
  if (typeof soloAdminDescarga === 'function' && !soloAdminDescarga()) return;   // v3.9.253: solo el administrador descarga
  const tbody = document.getElementById('fin-tbody');
  if (!tbody || !tbody.querySelectorAll('tr').length) return alert('No hay datos para exportar');

  // Replicar los mismos filtros que renderFinanciamiento
  const banco     = document.getElementById('fin-banco')?.value || '';
  const condicion = document.getElementById('fin-condicion')?.value || '';
  const tipo      = document.getElementById('fin-tipo')?.value || '';
  const desde     = document.getElementById('fin-desde')?.value || '';
  const hasta     = document.getElementById('fin-hasta')?.value || '';

  let data = window._finData || [];
  if (!data.length) return alert('Primero cargá la sección % Financiamiento');

  const mon  = v => v ? Math.round(parseFloat(String(v).replace(/[$,]/g,''))).toLocaleString('es-AR') : '';
  const fmtD = v => v ? v.split('-').reverse().join('/') : '';

  const rows = data.map(r => {
    const imp = parseFloat(String(r.importe||0).replace(/[$,]/g,''))||0;
    const veh = parseFloat(String(r.vehiculo||0).replace(/[$,]/g,''))||0;
    const pctReal = (imp && veh) ? ((imp/veh)*100).toFixed(1) : '';

    const bancoUp = (r.banco||'').toUpperCase();
    const tipoUp  = (r.tipocta||'').toUpperCase();
    const anioStr = String(r.anio||'').toUpperCase().replace(/\s/g,'');
    const es0km   = anioStr.includes('0KM');
    let pctConf = '';
    if (es0km) {
      const p = PCT_CACHE.find(p => p.banco.toUpperCase()===bancoUp && p.tipo_cta.toUpperCase()===tipoUp && p.condicion==='0KM');
      if (p) pctConf = p.porcentaje;
    } else {
      const anioVeh = parseInt(anioStr);
      if (anioVeh) {
        const antiguedad = new Date().getFullYear() - anioVeh;
        const todosUsadoF = PCT_CACHE.filter(p => p.banco.toUpperCase()===bancoUp && p.tipo_cta.toUpperCase()===tipoUp && p.condicion==='USADO' && p.anios_antiguedad!=null);
        const candidatos = todosUsadoF.filter(p => p.anios_antiguedad<=antiguedad);
        if (candidatos.length) pctConf = candidatos.reduce((a,b)=>b.anios_antiguedad>a.anios_antiguedad?b:a).porcentaje;
        else if (todosUsadoF.length) pctConf = todosUsadoF.reduce((a,b)=>a.anios_antiguedad<b.anios_antiguedad?a:b).porcentaje;
      }
    }
    const diff = (pctReal && pctConf !== '') ? (parseFloat(pctReal) - parseFloat(pctConf)).toFixed(1) : '';

    return {
      'Fecha': fmtD(r.fecha),
      'Cliente': r.nombrecliente||'',
      'Concesionaria': r.concesionaria||'',
      'Banco': r.banco||'',
      'Tipo CTA': r.tipocta||'',
      'Año/Condición': r.anio||'',
      'Valor Vehículo': mon(r.vehiculo),
      'Importe Prestado': mon(r.importe),
      '% Real': pctReal ? pctReal+'%' : '',
      '%Banco': pctConf !== '' ? pctConf+'%' : '',
      'Diferencia': diff !== '' ? (parseFloat(diff)>0?'+':'')+diff+'%' : ''
    };
  });

  if (!window.XLSX) {
    await new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js';
      s.onload = res; s.onerror = rej;
      document.head.appendChild(s);
    });
  }

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] = [{wch:10},{wch:22},{wch:20},{wch:10},{wch:6},{wch:8},{wch:14},{wch:14},{wch:8},{wch:8},{wch:10}];
  XLSX.utils.book_append_sheet(wb, ws, '% Financiamiento');
  const fecha = hoyLocal();
  XLSX.writeFile(wb, `Financiamiento_${fecha}.xlsx`);
}

async function renderFinanciamiento() {
  const tbody    = document.getElementById('fin-tbody');
  const empty    = document.getElementById('fin-empty');
  const countEl  = document.getElementById('fin-count');
  if (!tbody) return;

  // Fetch fresco desde Supabase
  tbody.innerHTML = '<tr><td colspan="11" style="padding:20px;text-align:center;color:var(--muted)"><span class="spinner"></span> Actualizando...</td></tr>';
  let registros = RECORDS;
  try {
    const { data: freshRecs } = await SB.from('solicitudes').select('*').in('estado', ['APROBADO']);
    if (freshRecs && freshRecs.length) {
      registros = freshRecs.map(r => ({
        id: r.id, nombrecliente: r.nombrecliente, banco: r.banco,
        concesionaria: r.concesionaria, tipocta: r.tipocta, anio: r.anio,
        importe: r.importe, vehiculo: r.vehiculo, fecha: r.fecha, estado: r.estado
      }));
    }
  } catch(e) {}

  const banco    = document.getElementById('fin-banco')?.value || '';
  const condicion = document.getElementById('fin-condicion')?.value || '';
  const tipo     = document.getElementById('fin-tipo')?.value || '';
  const desde    = document.getElementById('fin-desde')?.value || '';
  const hasta    = document.getElementById('fin-hasta')?.value || '';

  let data = registros.filter(r => (r.estado||'').toUpperCase() === 'APROBADO');
  data.sort((a, b) => (b.fecha||'').localeCompare(a.fecha||''));
  if (banco)    data = data.filter(r => (r.banco||'').toUpperCase() === banco.toUpperCase());
  if (tipo)     data = data.filter(r => (r.tipocta||'').toUpperCase() === tipo.toUpperCase());
  if (condicion === '0KM') data = data.filter(r => String(r.anio||'').toUpperCase().replace(/\s/g,'').includes('0KM'));
  if (condicion === 'USADO') data = data.filter(r => !String(r.anio||'').toUpperCase().replace(/\s/g,'').includes('0KM') && r.anio);
  if (desde)    data = data.filter(r => r.fecha && r.fecha >= desde);
  if (hasta)    data = data.filter(r => r.fecha && r.fecha <= hasta);
  window._finData = data; // guardar para exportar (con filtros aplicados)

  countEl.textContent = data.length + ' registro' + (data.length !== 1 ? 's' : '');

  if (!data.length) { tbody.innerHTML = ''; empty.style.display = ''; return; }
  empty.style.display = 'none';

  const mon  = v => v ? '$' + Math.round(parseFloat(String(v).replace(/[$,]/g,''))).toLocaleString('es-AR') : '—';
  const fmtD = v => v ? v.split('-').reverse().join('/') : '—';

  tbody.innerHTML = data.map(r => {
    const imp = parseFloat(String(r.importe||0).replace(/[$,]/g,''))||0;
    const veh = parseFloat(String(r.vehiculo||0).replace(/[$,]/g,''))||0;
    const pctReal = (imp && veh) ? ((imp/veh)*100).toFixed(1) : null;

    // % configurado
    const bancoUp = (r.banco||'').toUpperCase();
    const tipoUp  = (r.tipocta||'').toUpperCase();
    const anioStr = String(r.anio||'').toUpperCase().replace(/\s/g,'');
    const es0km   = anioStr.includes('0KM');
    let pctConf = null;
    if (es0km) {
      const p = PCT_CACHE.find(p => p.banco.toUpperCase()===bancoUp && p.tipo_cta.toUpperCase()===tipoUp && p.condicion==='0KM');
      if (p) pctConf = p.porcentaje;
    } else {
      const anioVeh = parseInt(anioStr);
      if (anioVeh) {
        const antiguedad = new Date().getFullYear() - anioVeh;
        const todosUsadoF = PCT_CACHE.filter(p => p.banco.toUpperCase()===bancoUp && p.tipo_cta.toUpperCase()===tipoUp && p.condicion==='USADO' && p.anios_antiguedad!=null);
        const candidatos = todosUsadoF.filter(p => p.anios_antiguedad<=antiguedad);
        if (candidatos.length) pctConf = candidatos.reduce((a,b)=>b.anios_antiguedad>a.anios_antiguedad?b:a).porcentaje;
        else if (todosUsadoF.length) pctConf = todosUsadoF.reduce((a,b)=>a.anios_antiguedad<b.anios_antiguedad?a:b).porcentaje;
      }
    }

    const diff = (pctReal && pctConf) ? (parseFloat(pctReal) - pctConf).toFixed(1) : null;
    const diffColor = diff === null ? 'var(--muted)' : parseFloat(diff) > 0 ? 'var(--green)' : parseFloat(diff) < 0 ? 'var(--red)' : 'var(--ink)';

    return `<tr style="border-bottom:1px solid var(--line)" onmouseenter="this.style.background='var(--surface)'" onmouseleave="this.style.background=''">
      <td style="padding:6px 8px;font-size:13px;white-space:nowrap">${fmtD(r.fecha)}</td>
      <td style="padding:6px 8px;font-weight:700;font-size:13px">${r.nombrecliente||'—'}</td>
      <td style="padding:6px 8px;font-size:13px">${r.concesionaria||'—'}</td>
      <td style="padding:6px 8px;font-size:13px;white-space:nowrap">${colorBanco(r.banco)}</td>
      <td style="padding:6px 8px;font-size:13px">${r.tipocta||'—'}</td>
      <td style="padding:6px 8px;font-size:13px">${r.anio||'—'}</td>
      <td style="padding:6px 8px;text-align:right;font-family:monospace;font-size:13px">${mon(r.vehiculo)}</td>
      <td style="padding:6px 8px;text-align:right;font-family:monospace;font-size:13px">${mon(r.importe)}</td>
      <td style="padding:6px 8px;text-align:right;font-weight:700;color:var(--blue);font-size:13px">${pctReal ? pctReal+'%' : '—'}</td>
      <td style="padding:6px 8px;text-align:right;font-size:13px;color:var(--muted)">${pctConf ? pctConf+'%' : '—'}</td>
      <td style="padding:6px 8px;text-align:right;font-weight:700;font-size:13px;color:${diffColor}">${diff !== null ? (parseFloat(diff)>0?'+':'')+diff+'%' : '—'}</td>
    </tr>`;
  }).join('');
}

function renderListadoPrendas() {
  const tbody   = document.getElementById('rep-prendas-tbody');
  const empty   = document.getElementById('rep-prendas-empty');
  const countEl = document.getElementById('rep-prendas-count');
  const filtro  = document.getElementById('rep-prendas-filtro-estado')?.value || '';
  if (!tbody) return;

  const fmtD = v => { if (!v) return '—'; const p = String(v).split('-'); return p.length===3 ? p[2]+'/'+p[1]+'/'+p[0] : v; };
  const val  = v => v || '—';

  // Determinar estado prenda de cada registro
  let data = RECORDS.filter(r => r.gestorAsignado);

  data = data.map(r => {
    let estadoPrend, estadoColor;
    if (r.prendaRechazada) {
      estadoPrend = 'Rechazada'; estadoColor = 'var(--red)';
    } else {
      var _est = prendaEstadoNuevo(r);
      if (_est === 'entregada')        { estadoPrend = 'Entregada';    estadoColor = 'var(--purple)'; }
      else if (_est === 'no_entregada'){ estadoPrend = 'No entregada'; estadoColor = 'var(--blue)';   }
      else                             { estadoPrend = 'En curso';     estadoColor = 'var(--muted)';  }
    }
    return { ...r, estadoPrend, estadoColor };
  });

  if (filtro === 'pendiente') data = data.filter(r => r.estadoPrend === 'En curso');
  else if (filtro === 'finalizada') data = data.filter(r => r.estadoPrend === 'No entregada');
  else if (filtro === 'entregada') data = data.filter(r => r.estadoPrend === 'Entregada');
  else if (filtro === 'rechazada') data = data.filter(r => r.estadoPrend === 'Rechazada');

  if (countEl) countEl.textContent = data.length + ' prenda' + (data.length !== 1 ? 's' : '');

  if (!data.length) { tbody.innerHTML = ''; empty.style.display = ''; return; }
  empty.style.display = 'none';

  tbody.innerHTML = data.map((r, i) => `
    <tr style="border-bottom:1px solid var(--line)" onmouseenter="this.style.background='var(--surface)'" onmouseleave="this.style.background=''">
      <td style="padding:9px 12px;color:var(--muted);font-size:11px">${i+1}</td>
      <td style="padding:9px 12px;font-weight:700">${val(r.nombrecliente)}</td>
      <td style="padding:9px 12px;font-family:monospace">${val(r.dni)}</td>
      <td style="padding:9px 12px;font-weight:600">${colorBanco(r.banco)}</td>
      <td style="padding:9px 12px;color:var(--blue)">${val(r.gestorAsignado)}</td>
      <td style="padding:9px 12px;font-weight:700;color:${r.estadoColor}">${r.estadoPrend}</td>
      <td style="padding:9px 12px">${fmtD(etFechaPaso(r,'enviada_casa_central') || r.finalizada)}</td>
      <td style="padding:9px 12px">${fmtD(etFechaPaso(r,'prenda_entregada') || r.fechaEntregada)}</td>
    </tr>
  `).join('');
}

function imprimirListadoPrendas() {
  const filtro = document.getElementById('rep-prendas-filtro-estado')?.value || '';
  const _lblP = { pendiente:'En curso', finalizada:'No entregadas', entregada:'Entregadas', rechazada:'Rechazadas' };
  const titulo = filtro ? `Prendas - ${_lblP[filtro] || filtro}` : 'Listado de prendas';
  const hoy = new Date().toLocaleDateString('es-AR');
  const fmtD = v => { if (!v) return '—'; const p = String(v).split('-'); return p.length===3 ? p[2]+'/'+p[1]+'/'+p[0] : v; };
  const val  = v => v || '—';

  let data = RECORDS.filter(r => r.gestorAsignado).map(r => {
    let estadoPrend;
    if (r.prendaRechazada)  estadoPrend = 'Rechazada';
    else {
      var _est = prendaEstadoNuevo(r);
      if (_est === 'entregada')         estadoPrend = 'Entregada';
      else if (_est === 'no_entregada') estadoPrend = 'No entregada';
      else                              estadoPrend = 'En curso';
    }
    return { ...r, estadoPrend };
  });

  if (filtro === 'pendiente')  data = data.filter(r => r.estadoPrend === 'En curso');
  else if (filtro === 'finalizada') data = data.filter(r => r.estadoPrend === 'No entregada');
  else if (filtro === 'entregada')  data = data.filter(r => r.estadoPrend === 'Entregada');
  else if (filtro === 'rechazada')  data = data.filter(r => r.estadoPrend === 'Rechazada');

  const rows = data.map((r, i) => `
    <tr>
      <td>${i+1}</td>
      <td><b>${val(r.nombrecliente)}</b></td>
      <td>${val(r.dni)}</td>
      <td>${colorBanco(r.banco)}</td>
      <td>${val(r.gestorAsignado)}</td>
      <td><b>${r.estadoPrend}</b></td>
      <td>${fmtD(etFechaPaso(r,'enviada_casa_central') || r.finalizada)}</td>
      <td>${fmtD(etFechaPaso(r,'prenda_entregada') || r.fechaEntregada)}</td>
    </tr>`).join('');

  const html = `<html><head><title>${titulo}</title>
    <style>
      @media print { body{margin:0} @page{margin:1.5cm;size:A4 landscape} }
      body{font-family:Arial,sans-serif;padding:32px;font-size:11px;color:#000}
      h2{font-size:16px;margin-bottom:4px}
      .sub{font-size:11px;color:#666;margin-bottom:20px}
      table{width:100%;border-collapse:collapse}
      th{background:#f0f0f0;padding:7px 10px;text-align:left;font-size:10px;text-transform:uppercase;border-bottom:2px solid #ccc}
      td{padding:7px 10px;border-bottom:1px solid #eee}
    </style></head>
    <body>
      <h2>Gestoria Gustavo Olcese SRL — ${titulo}</h2>
      <div class="sub">Fecha de impresión: ${hoy} · Total: ${data.length} prenda${data.length!==1?'s':''}</div>
      <table>
        <thead><tr><th>#</th><th>Cliente</th><th>DNI</th><th>Banco</th><th>Gestor</th><th>Estado</th><th>F. Finalizada</th><th>F. Entregada</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </body></html>`;

  const win = window.open('','_blank','width=900,height=700');
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 300);
}

// ── GENERADOR DE PDF ──────────────────────────────────────
let PDF_IMAGENES = []; // [{id, dataUrl, nombre}]
let PDF_DRAG_IDX = null;

// Escuchar Ctrl+V cuando se está en la sección genpdf
document.addEventListener('paste', e => {
  const vGenpdf = document.getElementById('v-genpdf');
  if (!vGenpdf || vGenpdf.style.display === 'none') return;
  const items = e.clipboardData?.items;
  if (!items) return;
  Array.from(items).forEach((item, i) => {
    if (!item.type.startsWith('image/')) return;
    const file = item.getAsFile();
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      PDF_IMAGENES.push({ id: Date.now() + i, dataUrl: ev.target.result, nombre: 'imagen_pegada_' + (PDF_IMAGENES.length + 1) + '.png' });
      pdfRenderGrid();
      toast('Imagen pegada ✓', 'ok');
    };
    reader.readAsDataURL(file);
  });
});

function pdfAgregarArchivos(files) {
  Array.from(files).forEach(file => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = e => {
      PDF_IMAGENES.push({ id: Date.now() + Math.random(), dataUrl: e.target.result, nombre: file.name });
      pdfRenderGrid();
    };
    reader.readAsDataURL(file);
  });
}

function pdfDrop(e) {
  e.preventDefault();
  document.getElementById('pdf-dropzone').style.borderColor = 'var(--line)';
  document.getElementById('pdf-dropzone').style.background = '';
  pdfAgregarArchivos(e.dataTransfer.files);
}

function pdfRenderGrid() {
  const grid = document.getElementById('pdf-grid');
  const wrap = document.getElementById('pdf-preview-wrap');
  const opts = document.getElementById('pdf-options');
  const count = document.getElementById('pdf-count');
  count.textContent = PDF_IMAGENES.length;
  wrap.style.display = PDF_IMAGENES.length ? '' : 'none';
  opts.style.display = PDF_IMAGENES.length ? '' : 'none';

  grid.innerHTML = PDF_IMAGENES.map((img, i) => `
    <div draggable="true" data-idx="${i}"
      ondragstart="PDF_DRAG_IDX=${i};this.style.opacity='.4'"
      ondragend="this.style.opacity='1'"
      ondragover="event.preventDefault()"
      ondrop="pdfReorder(${i})"
      style="position:relative;background:var(--surface);border:1.5px solid var(--line);border-radius:8px;overflow:hidden;cursor:grab">
      <img src="${img.dataUrl}" style="width:100%;height:100px;object-fit:cover;display:block">
      <div style="padding:4px 6px;font-size:10px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${i+1}. ${img.nombre}</div>
      <button onclick="pdfEliminar(${i})" style="position:absolute;top:4px;right:4px;background:rgba(0,0,0,.5);color:#fff;border:none;border-radius:50%;width:20px;height:20px;cursor:pointer;font-size:11px;line-height:20px;padding:0">✕</button>
    </div>`).join('');
}

function pdfReorder(toIdx) {
  if (PDF_DRAG_IDX === null || PDF_DRAG_IDX === toIdx) return;
  const item = PDF_IMAGENES.splice(PDF_DRAG_IDX, 1)[0];
  PDF_IMAGENES.splice(toIdx, 0, item);
  PDF_DRAG_IDX = null;
  pdfRenderGrid();
}

function pdfEliminar(idx) {
  PDF_IMAGENES.splice(idx, 1);
  pdfRenderGrid();
}

function pdfLimpiar() {
  PDF_IMAGENES = [];
  pdfRenderGrid();
}

async function pdfGenerar() {
  if (!PDF_IMAGENES.length) return alert('Agregá al menos una imagen');
  const btn = document.getElementById('pdf-btn-generar');
  btn.disabled = true;
  btn.textContent = '⏳ Generando...';

  try {
    // Cargar jsPDF si no está
    if (!window.jspdf) {
      await new Promise((res, rej) => {
        const s = document.createElement('script');
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js';
        s.onload = res; s.onerror = rej;
        document.head.appendChild(s);
      });
    }

    const { jsPDF } = window.jspdf;
    const orientacion = document.getElementById('pdf-orientacion').value;
    const tamano = document.getElementById('pdf-tamano').value;
    const nombre = (document.getElementById('pdf-nombre').value || 'documento').trim();
    const doc = new jsPDF({ orientation: orientacion, unit: 'mm', format: tamano });

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 10;

    for (let i = 0; i < PDF_IMAGENES.length; i++) {
      if (i > 0) doc.addPage();
      const img = new Image();
      img.src = PDF_IMAGENES[i].dataUrl;
      await new Promise(res => { img.onload = res; });

      const ratio = img.width / img.height;
      const maxW = pageW - margin * 2;
      const maxH = pageH - margin * 2;
      let w = maxW;
      let h = w / ratio;
      if (h > maxH) { h = maxH; w = h * ratio; }
      const x = (pageW - w) / 2;
      const y = (pageH - h) / 2;

      const fmt = PDF_IMAGENES[i].dataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(PDF_IMAGENES[i].dataUrl, fmt, x, y, w, h);
    }

    doc.save(nombre + '.pdf');
  } catch(e) {
    alert('Error al generar el PDF: ' + e.message);
  }

  btn.disabled = false;
  btn.textContent = '📥 Generar y descargar PDF';
}
// ── FIN GENERADOR DE PDF ───────────────────────────────────

let _xlsFilaId = 0;

function xlsFmt(el) {
  // Sin formateo automático — el usuario escribe libremente
}

function xlsCelda(content, align, extra) {
  return `<td contenteditable="true"
    style="padding:8px 14px;border-bottom:1px solid var(--line);border-right:1px solid var(--line);text-align:${align||'left'};outline:none;min-width:80px;cursor:text;${extra||''}"
    onkeydown="xlsNav(event,this)"
    onfocus="xlsSelect(this)"
    onblur="this.style.background=''">${content}</td>`;
}

function xlsNav(e, td) {
  if (e.key === 'Tab') {
    e.preventDefault();
    const cells = Array.from(document.querySelectorAll('#xls-tbody td[contenteditable]'));
    const idx = cells.indexOf(td);
    const next = cells[idx + (e.shiftKey ? -1 : 1)];
    if (next) next.focus();
  }
  if (e.key === 'Enter') {
    e.preventDefault();
    const cells = Array.from(document.querySelectorAll('#xls-tbody td[contenteditable]'));
    const idx = cells.indexOf(td);
    // Avanzar 3 celdas (siguiente fila, misma columna)
    const col = idx % 3;
    const nextRow = cells[idx - col + 3 + col];
    if (nextRow) nextRow.focus();
  }
}

function xlsSelect(td) {
  td.style.background = '#ebf8ff';
  td.style.outline = '2px solid var(--blue)';
  const range = document.createRange();
  range.selectNodeContents(td);
  window.getSelection().removeAllRanges();
  window.getSelection().addRange(range);
}

function xlsAgregarFila(sol='', cuotas='', cuota='') {
  const tbody = document.getElementById('xls-tbody');
  const id = ++_xlsFilaId;
  const tr = document.createElement('tr');
  tr.id = 'xls-fila-' + id;
  tr.innerHTML =
    xlsCelda(sol, 'left') +
    xlsCelda(cuotas, 'center') +
    xlsCelda(cuota, 'left') +
    `<td style="padding:4px 8px;border-bottom:1px solid var(--line);text-align:center">
      <button onclick="document.getElementById('xls-fila-${id}').remove()"
        style="background:none;border:none;cursor:pointer;color:var(--muted);font-size:15px;line-height:1">✕</button>
    </td>`;
  tbody.appendChild(tr);
}

function xlsLimpiar() {
  document.getElementById('xls-credito').textContent = '';
  document.getElementById('xls-tbody').innerHTML = '';
  _xlsFilaId = 0;
}

function initCalcTabla() {
  const _tb = document.getElementById('xls-tbody'); // v3.9.65: la tabla ya no está en la pantalla; sin esto daba error al abrir Calculadores
  if (_tb && _tb.children.length === 0) {
    [12, 18, 24, 36, 48, 60].forEach(c => xlsAgregarFila('', c, ''));
  }
}

// ── CENTRAL DE DEUDORES BCRA ────────────────────────────
// v3.9.05: consulta vía Supabase Edge Function "bcra-deudores" (el navegador no puede
// llamar directo a la API del BCRA: CORS/certificado). Si la función no existe, intenta directo.
async function _bcraConsultar(cuit) {
  const directo = `https://api.bcra.gob.ar/centraldedeudores/v1.0/Deudas/${cuit}`;
  let errEdge = '';
  try {
    const r = await fetch(`${SUPABASE_URL}/functions/v1/bcra-deudores?cuit=${cuit}`, {
      headers: { apikey: SUPABASE_ANON, Authorization: 'Bearer ' + SUPABASE_ANON }
    });
    const j = await r.json().catch(() => null);
    const noExiste = r.status === 404 && j && j.code === 'NOT_FOUND' && /function/i.test(j.message || '');
    if (j && !noExiste) return { ok: r.ok, status: r.status, json: j };
    errEdge = noExiste ? 'función no publicada' : ('respuesta ' + r.status);
  } catch(e) { errEdge = e.message; }
  try {
    const r = await fetch(directo);
    const j = await r.json();
    return { ok: r.ok, status: r.status, json: j };
  } catch(e) {
    throw new Error('Edge: ' + errEdge + ' · Directo: ' + e.message);
  }
}

async function consultarCentralDeudores() {
  const cuit = document.getElementById('cd-cuit').value.trim().replace(/\D/g,'');
  const loading = document.getElementById('cd-loading');
  const error   = document.getElementById('cd-error');
  const result  = document.getElementById('cd-resultado');
  const btn     = document.getElementById('cd-btn');

  if (!cuit || cuit.length < 10) {
    error.textContent = 'Ingresá un CUIT/CUIL válido (11 dígitos)';
    error.style.display = '';
    result.style.display = 'none';
    return;
  }

  error.style.display = 'none';
  result.style.display = 'none';
  loading.style.display = '';
  btn.disabled = true;

  try {
    const res = await _bcraConsultar(cuit);
    const json = res.json || {};

    if (!res.ok || !json.results) {
      error.textContent = json.errorMessages?.[0] || 'No se encontraron datos para ese CUIT';
      error.style.display = '';
      loading.style.display = 'none';
      btn.disabled = false;
      return;
    }

    const r = json.results;
    const periodos = r.periodos || [];
    const situMax  = periodos.length ? Math.max(...periodos.flatMap(p => (p.entidades||[]).map(e => e.situacion || 1))) : 1;
    const colorSit = [,'#22c55e','#84cc16','#f59e0b','#ef4444','#991b1b','#1e1b4b'][Math.min(situMax,5)] || '#6b7280';
    const labelSit = ['','Situación 1 — Normal','Situación 2 — Riesgo bajo','Situación 3 — Riesgo medio','Situación 4 — Alto riesgo','Situación 5 — Irrecuperable','Situación 6 — Irrecuperable por disposición técnica'][Math.min(situMax,6)] || 'Sin datos';

    const htmlPeriodos = periodos.slice(0,6).map(p => {
      const ents = (p.entidades || []).map(e =>
        `<tr style="border-bottom:1px solid var(--line)">
          <td style="padding:6px 10px;font-size:12px">${e.entidad||'—'}</td>
          <td style="padding:6px 10px;font-size:12px;text-align:center"><span style="font-weight:700;color:${['','#22c55e','#84cc16','#f59e0b','#ef4444','#991b1b'][Math.min(e.situacion||1,5)]}">${e.situacion||1}</span></td>
          <td style="padding:6px 10px;font-size:12px;text-align:right">$${(e.monto||0).toLocaleString('es-AR')}</td>
        </tr>`).join('');
      return `<div style="margin-bottom:14px">
        <div style="font-size:12px;font-weight:700;color:var(--muted);margin-bottom:6px">${p.periodo||''}</div>
        <table style="width:100%;border-collapse:collapse">
          <thead><tr style="background:var(--surface)">
            <th style="padding:5px 10px;font-size:10px;text-align:left;color:var(--muted)">Entidad</th>
            <th style="padding:5px 10px;font-size:10px;text-align:center;color:var(--muted)">Sit.</th>
            <th style="padding:5px 10px;font-size:10px;text-align:right;color:var(--muted)">Monto</th>
          </tr></thead>
          <tbody>${ents}</tbody>
        </table>
      </div>`;
    }).join('');

    result.innerHTML = `
      <div style="display:flex;align-items:center;gap:12px;padding:14px 16px;background:${colorSit}18;border:1.5px solid ${colorSit};border-radius:10px;margin-bottom:16px">
        <div style="font-size:28px">🏦</div>
        <div>
          <div style="font-size:11px;color:var(--muted);font-weight:700;text-transform:uppercase">Situación crediticia</div>
          <div style="font-size:15px;font-weight:800;color:${colorSit}">${labelSit}</div>
          <div style="font-size:11px;color:var(--muted);margin-top:2px">CUIT: ${cuit} · Períodos encontrados: ${periodos.length}</div>
        </div>
      </div>
      ${htmlPeriodos || '<div style="color:var(--muted);font-size:13px">Sin deudas registradas</div>'}`;
    result.style.display = '';
  } catch(e) {
    error.textContent = 'Error al conectar con la API del BCRA. Intentá nuevamente. (' + (e.message || e) + ')';
    error.style.display = '';
  }
  loading.style.display = 'none';
  btn.disabled = false;
}
// ── FIN CENTRAL DE DEUDORES ─────────────────────────────

function renderConversionConc() {
  const tbody  = document.getElementById('rep-conv-tbody');
  const empty  = document.getElementById('rep-conv-empty');
  const countEl = document.getElementById('rep-conv-count');
  if (!tbody) return;

  // Agrupar por concesionaria
  const mapa = {};
  RECORDS.forEach(r => {
    const conc = r.concesionaria || 'Sin concesionaria';
    const estado = (r.estado || '').toUpperCase();
    if (estado !== 'APROBADO' && estado !== 'AVANZA') return;
    if (!mapa[conc]) mapa[conc] = { aprobadas: 0, avanza: 0 };
    if (estado === 'APROBADO') mapa[conc].aprobadas++;
    if (estado === 'AVANZA')   mapa[conc].avanza++;
  });

  const data = Object.entries(mapa)
    .map(([conc, v]) => ({ conc, aprobadas: v.aprobadas, avanza: v.avanza, total: v.aprobadas + v.avanza }))
    .sort((a, b) => b.total - a.total);

  if (countEl) countEl.textContent = data.length + ' concesionaria' + (data.length !== 1 ? 's' : '');

  if (!data.length) { tbody.innerHTML = ''; empty.style.display = ''; return; }
  empty.style.display = 'none';

  tbody.innerHTML = data.map((d, i) => {
    const pct = d.total > 0 ? Math.round(d.avanza / d.total * 100) : 0;
    const color = pct >= 70 ? 'var(--green)' : pct >= 40 ? 'var(--blue)' : 'var(--red)';
    return `
    <tr style="border-bottom:1px solid var(--line)" onmouseenter="this.style.background='var(--surface)'" onmouseleave="this.style.background=''">
      <td style="padding:9px 12px;color:var(--muted);font-size:11px">${i+1}</td>
      <td style="padding:9px 12px;font-weight:700">${d.conc}</td>
      <td style="padding:9px 12px;text-align:center;font-family:monospace">${d.aprobadas}</td>
      <td style="padding:9px 12px;text-align:center;font-family:monospace;font-weight:700;color:var(--blue)">${d.avanza}</td>
      <td style="padding:9px 12px;text-align:center;font-weight:700;color:${color}">${pct}%</td>
    </tr>`;
  }).join('');
}

function abrirModalWAIdx(idx) {
  const d = window._waData && window._waData[idx];
  if (!d) return;
  abrirModalWA(d.conc, d.tel, d.msg);
}

function abrirModalWA(conc, tel, msg) {
  const concData = CONC_CACHE.find(c => c.nombre === conc);
  const grupoLink = concData?.whatsapp_grupo || '';
  document.getElementById('wa-conc-nombre').textContent = conc;
  document.getElementById('wa-tel').value = tel;
  document.getElementById('wa-msg').value = msg;
  // Mostrar/ocultar botón WhatsApp individual según si hay teléfono
  const btnWA = document.querySelector('#wa-modal-overlay button[onclick="enviarWhatsApp()"]');
  if (btnWA) btnWA.style.display = tel ? '' : 'none';
  // Mostrar/ocultar botón grupo
  const btnGrupo = document.getElementById('wa-btn-grupo');
  if (btnGrupo) {
    btnGrupo.style.display = grupoLink ? '' : 'none';
    btnGrupo.onclick = () => enviarWhatsAppGrupo(grupoLink);
  }
  const el = document.getElementById('wa-modal-overlay');
  el.style.display = 'flex';
  requestAnimationFrame(() => el.classList.add('open'));
}

function cerrarModalWA() {
  const el = document.getElementById('wa-modal-overlay');
  el.classList.remove('open');
  setTimeout(() => el.style.display = 'none', 200);
}

function enviarWhatsApp() {
  let tel = document.getElementById('wa-tel').value.trim().replace(/\D/g,'');
  const msg = document.getElementById('wa-msg').value.trim();
  if (!tel) return alert('Ingresá un número de teléfono');
  if (!msg) return alert('El mensaje no puede estar vacío');
  if (!tel.startsWith('54')) tel = '54' + tel;
  const url = `https://wa.me/${tel}?text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank');
  cerrarModalWA();
}

async function enviarWhatsAppGrupo(link) {
  const msg = document.getElementById('wa-msg').value.trim();
  if (!msg) return alert('El mensaje no puede estar vacío');
  try {
    await navigator.clipboard.writeText(msg);
    cerrarModalWA();
    setTimeout(() => {
      window.open(link, '_blank');
      toast('Mensaje copiado — pegalo en el grupo con Ctrl+V', 'in');
    }, 300);
  } catch(e) {
    alert('No se pudo copiar automáticamente. Copiá el mensaje manualmente y abrí el grupo.');
    window.open(link, '_blank');
  }
}

async function copiarMensajeWA() {
  const msg = document.getElementById('wa-msg').value.trim();
  if (!msg) return alert('El mensaje no puede estar vacío');
  try {
    await navigator.clipboard.writeText(msg);
    toast('Mensaje copiado al portapapeles', 'in');
  } catch(e) {
    alert('No se pudo copiar. Seleccioná el texto manualmente.');
  }
}

function renderSolicitudesAyer() {
  const tbody   = document.getElementById('rep-ayer-tbody');
  const empty   = document.getElementById('rep-ayer-empty');
  const countEl = document.getElementById('rep-ayer-count');
  const fechaEl = document.getElementById('rep-ayer-fecha');
  if (!tbody) return;

  const ymd = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
  const dmy = s => s ? s.split('-').reverse().join('/') : '—';

  // Rango: por defecto desde el día hábil anterior hasta ayer (el lunes agarra viernes/sábado/domingo)
  let desde = document.getElementById('rep-ayer-desde')?.value || '';
  let hasta = document.getElementById('rep-ayer-hasta')?.value || '';
  if (!desde && !hasta) {
    const ayer = new Date(); ayer.setDate(ayer.getDate() - 1);
    const pb   = new Date(); pb.setDate(pb.getDate() - 1);
    while (pb.getDay() === 0 || pb.getDay() === 6) pb.setDate(pb.getDate() - 1);
    desde = ymd(pb); hasta = ymd(ayer);
    const dEl = document.getElementById('rep-ayer-desde'); if (dEl) dEl.value = desde;
    const hEl = document.getElementById('rep-ayer-hasta'); if (hEl) hEl.value = hasta;
  } else {
    desde = desde || hasta; hasta = hasta || desde;
    if (desde > hasta) { const t = desde; desde = hasta; hasta = t; }
  }
  if (fechaEl) fechaEl.textContent = (desde === hasta) ? dmy(desde) : (dmy(desde) + ' → ' + dmy(hasta));

  const enRango = r => [r.fechaReg, r.fecha].filter(Boolean).map(x => String(x).slice(0,10)).some(d => d >= desde && d <= hasta);

  // Una fila por cada BANCO APROBADO de cada solicitud en rango (si hay varios aprobados, van todos)
  const filas = [];
  RECORDS.forEach(r => {
    if (!enRango(r)) return;
    const aprob = getBancos(r).filter(b => (b.estado||'').toUpperCase() === 'APROBADO');
    if (aprob.length) {
      aprob.forEach(b => filas.push({ r, banco: b.banco || r.banco || '', importe: (b.importe!=null && b.importe!=='') ? b.importe : r.importe }));
    } else if ((r.estado||'').toUpperCase() === 'APROBADO') {
      filas.push({ r, banco: r.banco || '', importe: r.importe });
    }
  });

  // Poblar selects de filtro desde el set base
  const bancosSet = new Set(filas.map(f => f.banco).filter(Boolean));
  const concSet   = new Set(filas.map(f => f.r.concesionaria).filter(Boolean));
  const fillSel = (id, label, set, cur) => { const s=document.getElementById(id); if(!s) return; const opts=[...set].sort(); s.innerHTML='<option value="">'+label+'</option>'+opts.map(v=>`<option>${v}</option>`).join(''); if(opts.includes(cur)) s.value=cur; };
  const fB = document.getElementById('rep-ayer-banco')?.value || '';
  const fC = document.getElementById('rep-ayer-conce')?.value || '';
  fillSel('rep-ayer-banco','Todos los bancos', bancosSet, fB);
  fillSel('rep-ayer-conce','Todas las concesionarias', concSet, fC);

  let data = filas.slice();
  if (fB) data = data.filter(f => f.banco === fB);
  if (fC) data = data.filter(f => (f.r.concesionaria||'') === fC);
  // Filtro por importe (v3.9.00): mínimo / máximo sobre el importe del banco aprobado
  const _iMin = parseMoneda(document.getElementById('rep-ayer-imp-min')?.value || '');
  const _iMax = parseMoneda(document.getElementById('rep-ayer-imp-max')?.value || '');
  if (_iMin || _iMax) data = data.filter(f => {
    const v = parseFloat(String(f.importe||0).replace(/[$,]/g,'')) || 0;
    if (_iMin && v < _iMin) return false;
    if (_iMax && v > _iMax) return false;
    return true;
  });

  if (countEl) countEl.textContent = data.length + ' aprobaci' + (data.length !== 1 ? 'ones' : 'ón');

  const btnsDiv = document.getElementById('rep-ayer-wa-btns');
  if (!data.length) { tbody.innerHTML=''; empty.style.display=''; if(btnsDiv) btnsDiv.innerHTML=''; return; }
  empty.style.display = 'none';

  const mon = v => (v!=null && v!=='') ? '$' + Number(String(v).replace(/[$,]/g,'')).toLocaleString('es-AR') : '—';
  const val = v => v || '—';

  // Agrupar por concesionaria (solicitudes únicas) para los botones de WhatsApp
  const porConc = {}; const vistos = {};
  data.forEach(f => {
    const conc = f.r.concesionaria || 'Sin concesionaria';
    porConc[conc] = porConc[conc] || [];
    const k = conc + '|' + f.r.id;
    if (!vistos[k]) { porConc[conc].push(f.r); vistos[k] = 1; }
  });

  tbody.innerHTML = data.map((f, i) => { const r = f.r; return `
    <tr style="border-bottom:1px solid var(--line)" onmouseenter="this.style.background='var(--surface)'" onmouseleave="this.style.background=''">
      <td style="padding:9px 12px;color:var(--muted);font-size:11px">${i+1}</td>
      <td style="padding:9px 12px;font-weight:700">${val(r.nombrecliente)}</td>
      <td style="padding:9px 12px;font-family:monospace">${val(r.dni)}</td>
      <td style="padding:9px 12px;font-weight:600">${colorBanco(f.banco)}</td>
      <td style="padding:9px 12px">${val(r.concesionaria)}</td>
      <td style="padding:9px 12px;font-family:monospace">${mon(f.importe)}</td>
      <td style="padding:9px 12px;color:var(--muted)">${val(r.usuario)}</td>
    </tr>`; }).join('');

  if (btnsDiv) {
    window._waData = {};
    btnsDiv.innerHTML = Object.entries(porConc).map(([conc, regs], idx) => {
      const concData = CONC_CACHE.find(c => c.nombre === conc);
      const tel = concData?.telefono || '';
      const apellidos = [...new Set(regs.map(r => (r.nombrecliente||'').trim().split(' ')[0]))].join(', ');
      const msg = 'Hola! Te escribo por la propuestas de los créditos de ' + apellidos + ' Queríamos saber si le resultó interesante el monto o si le falta mas dinero para llegar?';
      window._waData[idx] = { conc, tel, msg };
      return '<button class="btn btn-s" style="background:#25d366;color:#fff;border-color:#25d366;font-size:12px" onclick="abrirModalWAIdx(' + idx + ')">📱 WhatsApp ' + conc + '</button>';
    }).join('');
  }
}

function resetFiltrosAyer() {
  ['rep-ayer-desde','rep-ayer-hasta','rep-ayer-banco','rep-ayer-conce','rep-ayer-imp-min','rep-ayer-imp-max'].forEach(id=>{const el=document.getElementById(id);if(el)el.value='';});
  renderSolicitudesAyer();
}

function renderSolicitudesHoy() {
  const tbody = document.getElementById('rep-hoy-tbody');
  const empty = document.getElementById('rep-hoy-empty');
  const countEl = document.getElementById('rep-hoy-count');
  const fechaEl = document.getElementById('rep-hoy-fecha');
  if (!tbody) return;

  const hoy = new Date().toISOString().slice(0, 10);
  const fmtHoy = hoy.split('-').reverse().join('/');
  if (fechaEl) fechaEl.textContent = fmtHoy;

  const data = RECORDS.filter(r => r.fechaReg === hoy || r.fecha === hoy);

  if (countEl) countEl.textContent = data.length + ' solicitud' + (data.length !== 1 ? 'es' : '');

  if (!data.length) {
    tbody.innerHTML = '';
    empty.style.display = '';
    document.getElementById('rep-hoy-paginacion').style.display = 'none';
    return;
  }
  empty.style.display = 'none';

  const POR_PAG = 10;
  window._hoyData = data;
  if (window._hoyPag === undefined) window._hoyPag = 0;
  window._hoyPag = Math.min(window._hoyPag, Math.floor((data.length - 1) / POR_PAG));

  const totalPags = Math.ceil(data.length / POR_PAG);
  const inicio = window._hoyPag * POR_PAG;
  const pagData = data.slice(inicio, inicio + POR_PAG);

  const pagDiv = document.getElementById('rep-hoy-paginacion');
  pagDiv.style.display = totalPags > 1 ? 'flex' : 'none';
  document.getElementById('rep-hoy-pag-info').textContent = `Página ${window._hoyPag + 1} de ${totalPags}`;
  document.getElementById('rep-hoy-prev').disabled = window._hoyPag === 0;
  document.getElementById('rep-hoy-next').disabled = window._hoyPag >= totalPags - 1;

  const mon = v => v ? '$' + Number(String(v).replace(/[$,]/g,'')).toLocaleString('es-AR') : '—';
  const val = v => v || '—';

  tbody.innerHTML = pagData.map((r, i) => `
    <tr style="border-bottom:1px solid var(--line)" onmouseenter="this.style.background='var(--surface)'" onmouseleave="this.style.background=''">
      <td style="padding:9px 12px;color:var(--muted);font-size:11px">${inicio + i + 1}</td>
      <td style="padding:9px 12px;font-weight:700">${val(r.nombrecliente)}</td>
      <td style="padding:9px 12px;font-family:monospace">${val(r.dni)}</td>
      <td style="padding:9px 12px;font-weight:600">${colorBanco(r.banco)}</td>
      <td style="padding:9px 12px">${val(r.concesionaria)}</td>
      <td style="padding:9px 12px">${r.estado ? `<span class="badge b-${(r.estado||'').toLowerCase()}"><span class="bd"></span>${r.estado}</span>` : '—'}</td>
      <td style="padding:9px 12px;font-family:monospace">${mon(r.importe)}</td>
      <td style="padding:9px 12px;color:var(--muted)">${val(r.usuario)}</td>
    </tr>
  `).join('');
}

function cambiarPagHoy(dir) {
  window._hoyPag = (window._hoyPag || 0) + dir;
  renderSolicitudesHoy();
}

function renderPrendasPendientes() {
  const q = (document.getElementById('rep-pend-srch')?.value || '').toLowerCase();

  // Prendas = registros con gestor asignado donde al menos uno de los 3 campos no está completo, + rechazadas
  // Excluir las que ya tienen fecha_pago_banco (ya fueron cobradas)
  let data = RECORDS.filter(r => {
    if (!r.gestorAsignado || !r.gestorAsignado.trim()) return false;
    const contData = CONT_DATA[r.id] || {};
    if (contData.fechaPagoBanco) return false; // Ya cobrada — excluir
    if ((r.estado||'').toUpperCase().trim() !== 'AVANZA') return false; // Solo AVANZA
    if (r.creditoEstado === 'Cancelado' || r.creditoEstado === 'Reversado') return false; // Excluir canceladas/reversadas
    if (r.prendaRechazada) return true; // Rechazadas siempre incluidas
    return prendaEstadoNuevo(r) !== 'entregada'; // Pendiente = prenda no entregada todavía
  });

  if (q) data = data.filter(r =>
    [r.nombrecliente, r.banco, r.concesionaria, r.provincia, r.gestorAsignado].some(v => (v||'').toLowerCase().includes(q))
  );

  const count = document.getElementById('rep-pend-count');
  const tbody = document.getElementById('rep-pend-tbody');
  const empty = document.getElementById('rep-pend-empty');

  count.textContent = data.length + ' registro' + (data.length !== 1 ? 's' : '');

  if (!data.length) {
    tbody.innerHTML = '';
    empty.style.display = '';
    return;
  }
  empty.style.display = 'none';

  const fmtD = v => { if (!v) return '—'; const p=v.split('-'); return p.length===3?p[2]+'/'+p[1]+'/'+p[0]:v; };
  const calcDiasAvanza = r => {
    if ((r.estado||'').toUpperCase() !== 'AVANZA') return '—';
    if (!r.fecha) return '—';
    const desde = new Date(r.fecha);
    const hoy = new Date();
    desde.setHours(0,0,0,0); hoy.setHours(0,0,0,0);
    const dias = Math.floor((hoy - desde) / 86400000);
    const color = dias >= 40 ? '#dc2626' : dias >= 15 ? '#d97706' : '#059669';
    return `<span style="font-weight:800;color:${color}">${dias}d</span>`;
  };

  tbody.innerHTML = data.map((r, i) => `
    <tr style="border-bottom:1px solid var(--line);cursor:pointer;background:${r.prendaRechazada?'#fff5f5':''}" onmouseover="this.style.background='var(--surface)'" onmouseout="this.style.background='${r.prendaRechazada?'#fff5f5':''}'" onclick="openPanel('${r.id}')">
      <td style="padding:8px 10px;color:var(--muted);font-size:11px">${i+1}</td>
      <td style="padding:8px 10px;font-weight:700;white-space:nowrap">${r.nombrecliente||'—'}${r.prendaRechazada?' <span style="font-size:10px;background:#fee2e2;color:#dc2626;padding:2px 6px;border-radius:4px;font-weight:600">RECHAZADA</span>':''}</td>
      <td style="padding:8px 10px;font-weight:600">${colorBanco(r.banco)}</td>
      <td style="padding:8px 10px">${r.concesionaria||'—'}</td>
      <td style="padding:8px 10px;color:var(--blue);font-weight:600">${r.gestorAsignado||'—'}</td>
      <td style="padding:8px 10px">${(()=>{var idx=etUltimoPaso(r);return idx<0?'<span style="color:var(--muted);font-size:11px">Sin iniciar</span>':'<span style="color:var(--blue);font-weight:600;font-size:11px">'+ET_PASOS[idx][1]+'</span>';})()}</td>
      <td style="padding:8px 10px">${r.estado ? `<span class="badge b-${r.estado.toLowerCase()}"><span class="bd"></span>${r.estado}</span>` : '—'}</td>
      <td style="padding:8px 10px;text-align:center">${calcDiasAvanza(r)}</td>
    </tr>`).join('');
}

// v3.9.30: fecha en que cada solicitud pasó a AVANZA (de historial_cambios). Se usa la ÚLTIMA vez.
// Si no hay historial (se cargó directo en AVANZA o es anterior al historial) se usa la fecha de solicitud.
var _avanzaFechas = null, _avanzaFechasCargando = false;
async function _cargarFechasAvanza() {
  if (_avanzaFechasCargando) return;
  _avanzaFechasCargando = true;
  try {
    const { data, error } = await _sbAll(() => SB.from('historial_cambios')
      .select('entidad_id,valor_nuevo,created_at')
      .eq('entidad', 'solicitud').eq('campo', 'estado').ilike('valor_nuevo', 'avanza')
      .order('created_at').order('entidad_id'));
    if (error) console.error('Historial AVANZA:', error);
    const m = {};
    (data || []).forEach(x => {
      if (String(x.valor_nuevo || '').toUpperCase().trim() !== 'AVANZA' || !x.created_at) return;
      const id = String(x.entidad_id);
      if (!m[id] || x.created_at > m[id]) m[id] = x.created_at;
    });
    _avanzaFechas = m;
  } catch (e) { console.error('Historial AVANZA:', e); _avanzaFechas = {}; }
  _avanzaFechasCargando = false;
  try { renderReportes(); } catch (e) {}
  _tabRefrescar();   // v3.9.155
}
// Mes (yyyy-mm, hora Argentina) en que la solicitud pasó a AVANZA; si no hay dato, mes de la solicitud
function _mesAvanza(r) {
  const iso = _avanzaFechas && _avanzaFechas[String(r.id)];
  if (iso) {
    const d = new Date(iso);
    if (!isNaN(d)) return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }
  return (r.fecha || '').slice(0, 7);
}

// ══════════════════════════════════════════════════════════════
// v3.9.155: TABLERO COMERCIAL (Reportes → 🧭 Resumen · 🏦 Bancos y concesionarias · 📌 Prendas)
// Todo sale de RECORDS (solicitudes), CONT_DATA (comisión) y _avanzaFechas (cuándo pasó a AVANZA).
// ══════════════════════════════════════════════════════════════
const _TB = { ym: null, concTodas: false, concQ: '', prQ: '', prColor: '' };
const _TB_MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const _TB_MESL = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const _tbEsc = v => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const _tbMes = ym => { const [y, m] = ym.split('-'); return _TB_MES[+m - 1] + ' ' + y; };
const _tbMesL = ym => { const [y, m] = ym.split('-'); return _TB_MESL[+m - 1] + ' ' + y; };
const _tbPrev = ym => { let [y, m] = ym.split('-').map(Number); m--; if (!m) { m = 12; y--; } return y + '-' + String(m).padStart(2, '0'); };
const _tbN = n => Number(n || 0).toLocaleString('es-AR');
const _tbPesos = n => '$' + Math.round(n || 0).toLocaleString('es-AR');
const _tbPct = (a, b) => b ? Math.round(a * 100 / b) : null;
const _tbEst = r => String(r.estado || '').toUpperCase().trim();
function _tbISO(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function _tbFechaAvanza(r) {
  const iso = _avanzaFechas && _avanzaFechas[String(r.id)];
  if (iso) { const d = new Date(iso); if (!isNaN(d)) return _tbISO(d); }
  return String(r.fecha || '').slice(0, 10);
}
function _tbFechaLiq(r) {
  if (r.creditoEstado === 'Cancelado' || r.creditoEstado === 'Reversado') return '';
  let m = {}; try { m = r.creditoEstadoFechas ? JSON.parse(r.creditoEstadoFechas) : {}; } catch (e) {}
  let f = m['Liquidado'] || '';
  if (!f && (r.creditoEstado === 'Liquidado' || r.creditoEstado === 'Pagado')) f = m['Pagado'] || r.creditoEstadoFecha || '';
  return String(f || '').slice(0, 10);
}
function _tbCom(r) { const c = (typeof CONT_DATA !== 'undefined' && CONT_DATA[r.id]) || {}; return parseFloat(String(c.comLukaya || '0').replace(/[$,]/g, '')) || 0; }
// ¿la fecha f (yyyy-mm-dd) cae en el mes ym (y hasta el día hd, si se pide)?
const _tbEn = (f, ym, hd) => !!f && f.slice(0, 7) === ym && (!hd || +f.slice(8, 10) <= hd);

function _tbStats(ym, hd) {
  const s = { entraron: 0, aprob: 0, rech: 0, avanza: 0, liq: 0, com: 0 };
  RECORDS.forEach(r => {
    const e = _tbEst(r);
    if (_tbEn(String(r.fecha || ''), ym, hd)) {
      s.entraron++;
      if (e === 'APROBADO' || e === 'AVANZA') s.aprob++; else if (e === 'RECHAZADO') s.rech++;
    }
    if (e === 'AVANZA' && _tbEn(_tbFechaAvanza(r), ym, hd)) { s.avanza++; s.com += _tbCom(r); }
    if (_tbEn(_tbFechaLiq(r), ym, hd)) s.liq++;
  });
  s.pctAprob = _tbPct(s.aprob, s.aprob + s.rech);
  return s;
}
function _tbMeses() {
  const set = new Set([hoyLocal().slice(0, 7)]);
  RECORDS.forEach(r => { const f = String(r.fecha || ''); if (/^\d{4}-\d{2}/.test(f)) set.add(f.slice(0, 7)); });
  return [...set].sort().reverse();
}
function _tbSelector() {
  const ms = _tbMeses(); if (!_TB.ym || !ms.includes(_TB.ym)) _TB.ym = ms[0];
  return `<div class="tb-per"><span>Período</span><select onchange="_TB.ym=this.value;_tabRefrescar()">${ms.map(m => `<option value="${m}"${m === _TB.ym ? ' selected' : ''}>${_tbMes(m)}${m === hoyLocal().slice(0, 7) ? ' (en curso)' : ''}</option>`).join('')}</select></div>`;
}
// comparación justa: si el mes está en curso, se compara contra el mes anterior hasta el mismo día
function _tbComparacion(ym) {
  const hoy = hoyLocal(), enCurso = ym === hoy.slice(0, 7), hd = enCurso ? +hoy.slice(8, 10) : 0;
  return { hd, prev: _tbPrev(ym), txt: enCurso ? `vs. ${_tbMesL(_tbPrev(ym))} al día ${hd}` : `vs. ${_tbMesL(_tbPrev(ym))}` };
}
function _tbVar(a, b, pts) {
  if (b === null || b === undefined || a === null) return '<span class="tb-var">—</span>';
  if (pts) { const d = a - b; return `<span class="tb-var ${d > 0 ? 'up' : d < 0 ? 'dn' : ''}">${d > 0 ? '▲ +' : d < 0 ? '▼ ' : '= '}${d} pts</span>`; }
  if (!b) return a ? '<span class="tb-var up">▲ nuevo</span>' : '<span class="tb-var">—</span>';
  const p = Math.round((a - b) * 100 / b);
  return `<span class="tb-var ${p > 0 ? 'up' : p < 0 ? 'dn' : ''}">${p > 0 ? '▲ +' : p < 0 ? '▼ ' : '= '}${p}%</span>`;
}
const _tbAyuda = t => `<span class="tb-q" title="${_tbEsc(t)}">?</span>`;

function renderTablero() {
  const el = document.getElementById('rep-tablero'); if (!el) return;
  if (!RECORDS.length) { el.innerHTML = '<div class="card" style="color:var(--muted)">Cargando solicitudes…</div>'; return; }
  if (_avanzaFechas === null) _cargarFechasAvanza();
  const sel = _tbSelector(), ym = _TB.ym, cmp = _tbComparacion(ym);
  const A = _tbStats(ym), B = _tbStats(cmp.prev, cmp.hd);
  const kpi = (lbl, val, v, ayuda, sub) => `<div class="tb-kpi"><div class="tb-kl">${lbl} ${_tbAyuda(ayuda)}</div><div class="tb-kv">${val}</div><div class="tb-ks">${v} ${sub ? '· ' + sub : ''}</div></div>`;
  // embudo: las solicitudes que ENTRARON en el mes, ¿hasta dónde llegaron?
  const coh = RECORDS.filter(r => _tbEn(String(r.fecha || ''), ym));
  const f1 = coh.length, f2 = coh.filter(r => ['APROBADO', 'AVANZA'].includes(_tbEst(r))).length;
  const f3 = coh.filter(r => _tbEst(r) === 'AVANZA').length, f4 = coh.filter(r => _tbEst(r) === 'AVANZA' && _tbFechaLiq(r)).length;
  const paso = (lbl, n, base, ayuda, col) => `<div class="tb-fr"><div class="tb-fl">${lbl} ${_tbAyuda(ayuda)}</div><div class="tb-fb"><i style="width:${f1 ? Math.max(1.5, n * 100 / f1) : 0}%;background:${col}"></i></div><div class="tb-fn"><b>${_tbN(n)}</b>${base !== null ? `<small>${_tbPct(n, base) ?? 0}% del paso anterior</small>` : ''}</div></div>`;
  // tendencia 12 meses
  const ms = _tbMeses().slice(0, 12).reverse(), T = ms.map(m => ({ m, s: _tbStats(m) }));
  const maxE = Math.max(1, ...T.map(x => x.s.entraron));
  const enCurso = ym === hoyLocal().slice(0, 7);
  el.innerHTML = `<div class="tb">
    <div class="tb-top">${sel}<div class="tb-nota">Números de <b>${_tbMesL(ym)}</b>${enCurso ? ' (mes en curso)' : ''}, comparados ${cmp.txt}.</div></div>
    <div class="tb-kpis">
      ${kpi('Solicitudes que entraron', _tbN(A.entraron), _tbVar(A.entraron, B.entraron), 'Solicitudes con fecha de solicitud en el mes.')}
      ${kpi('Aprobación', A.pctAprob === null ? '—' : A.pctAprob + '%', _tbVar(A.pctAprob, B.pctAprob, true), 'De las solicitudes del mes que ya tienen respuesta: aprobadas (incluye las que avanzaron) sobre aprobadas + rechazadas.', `${_tbN(A.aprob)} aprob. / ${_tbN(A.rech)} rech.`)}
      ${kpi('Pasaron a Avanza', _tbN(A.avanza), _tbVar(A.avanza, B.avanza), 'Operaciones que pasaron a AVANZA en el mes (por la fecha en que cambiaron a Avanza).')}
      ${kpi('Créditos liquidados', _tbN(A.liq), _tbVar(A.liq, B.liq), 'Créditos que el banco liquidó en el mes (fecha de Liquidado en Prendas → Crédito). No cuenta cancelados ni reversados.')}
      ${kpi('Comisión LUKAYA', _tbPesos(A.com), _tbVar(A.com, B.com), 'Suma de la comisión LUKAYA de las operaciones que pasaron a Avanza en el mes.')}
    </div>
    <div class="tb-dos">
      <div class="card tb-card"><h3>Embudo de ${_tbMesL(ym)}</h3>
        <div class="tb-sub">Las solicitudes que <b>entraron</b> en el mes, ¿hasta dónde llegaron?${enCurso ? ' Las de este mes todavía se están procesando: el embudo se completa con los días.' : ''}</div>
        ${paso('Entraron', f1, null, 'Solicitudes con fecha en el mes.', '#94a3b8')}
        ${paso('Aprobadas', f2, f1, 'Aprobadas por al menos un banco (incluye las que avanzaron).', '#059669')}
        ${paso('Avanzaron', f3, f2, 'El cliente siguió adelante con el crédito (estado AVANZA).', '#7c3aed')}
        ${paso('Liquidadas', f4, f3, 'El banco ya liquidó el crédito.', '#0891b2')}
        ${f1 && f2 ? `<div class="tb-concl">De cada 100 solicitudes, <b>${_tbPct(f2, f1)}</b> se aprueban y <b>${Math.round(f3 * 100 / f1 * 10) / 10}</b> terminan en una operación.</div>` : ''}
      </div>
      <div class="card tb-card"><h3>Últimos 12 meses</h3><div class="tb-sub">Tocá un mes para verlo arriba.</div>
        <table class="tb-t"><thead><tr><th>Mes</th><th>Entraron</th><th class="n">Aprob.</th><th class="n">Avanza</th><th class="n">Liquid.</th><th class="n">Comisión</th></tr></thead><tbody>
        ${T.map(x => `<tr class="${x.m === ym ? 'on' : ''}" onclick="_TB.ym='${x.m}';_tabRefrescar()" style="cursor:pointer"><td>${_tbMes(x.m)}</td><td><div class="tb-mini"><i style="width:${x.s.entraron * 100 / maxE}%"></i><span>${_tbN(x.s.entraron)}</span></div></td><td class="n">${x.s.pctAprob === null ? '—' : x.s.pctAprob + '%'}</td><td class="n">${_tbN(x.s.avanza)}</td><td class="n">${_tbN(x.s.liq)}</td><td class="n">${_tbPesos(x.s.com)}</td></tr>`).join('')}
        </tbody></table>
        <div class="tb-acc"><button data-dl="1" class="btn btn-s" onclick="_tbExcel(this.closest('.tb-card').querySelector('table'),'Tablero_12_meses')">📊 Excel</button></div>
      </div>
    </div>
    <details class="tb-como"><summary>¿Cómo se calcula cada número?</summary>
      <ul><li><b>Entraron / Aprobación / Embudo:</b> por la fecha de la solicitud.</li>
      <li><b>Pasaron a Avanza y Comisión:</b> por la fecha en que la operación cambió a AVANZA (si no hay registro del cambio, la fecha de la solicitud).</li>
      <li><b>Liquidados:</b> por la fecha de “Liquidado” del crédito.</li>
      <li>En el mes en curso, la comparación es contra el mes anterior <b>hasta el mismo día</b>, para que sea pareja.</li></ul></details>
  </div>`;
}

function renderBancosConc() {
  const el = document.getElementById('rep-bancosconc'); if (!el) return;
  if (!RECORDS.length) { el.innerHTML = '<div class="card" style="color:var(--muted)">Cargando solicitudes…</div>'; return; }
  const sel = _tbSelector(), ym = _TB.ym, cmp = _tbComparacion(ym);
  const del = RECORDS.filter(r => _tbEn(String(r.fecha || ''), ym));
  // bancos: cada banco al que se mandó la solicitud
  const B = {};
  del.forEach(r => getBancos(r).forEach(b => {
    const bn = String(b.banco || '').toUpperCase().trim(); if (!bn) return;
    const e = String(b.estado || '').toUpperCase().trim();
    const x = B[bn] || (B[bn] = { env: 0, ap: 0, re: 0, av: 0, liq: 0 });
    x.env++; if (e === 'APROBADO' || e === 'AVANZA') x.ap++; if (e === 'RECHAZADO') x.re++;
    if (e === 'AVANZA') { x.av++; if (_tbFechaLiq(r)) x.liq++; }
  }));
  const orden = bancosMatrizCols().map(x => x.toUpperCase());
  const bks = Object.keys(B).sort((a, b) => (orden.indexOf(a) + 1 || 99) - (orden.indexOf(b) + 1 || 99) || B[b].env - B[a].env);
  const tot = bks.reduce((t, k) => { Object.keys(B[k]).forEach(c => t[c] = (t[c] || 0) + B[k][c]); return t; }, {});
  const barra = p => p === null ? '—' : `<div class="tb-pbar"><i style="width:${p}%;background:${p >= 60 ? '#059669' : p >= 35 ? '#d97706' : '#dc2626'}"></i><span>${p}%</span></div>`;
  // concesionarias: este período vs el anterior
  const agr = (lista) => { const m = {}; lista.forEach(r => { const k = String(r.concesionaria || '').trim().toUpperCase() || '(SIN CONCESIONARIA)'; const x = m[k] || (m[k] = { nom: String(r.concesionaria || '').trim() || 'Sin concesionaria', n: 0, ap: 0, re: 0, av: 0 }); x.n++; const e = _tbEst(r); if (e === 'APROBADO' || e === 'AVANZA') x.ap++; if (e === 'RECHAZADO') x.re++; if (e === 'AVANZA') x.av++; }); return m; };
  const C = agr(del), P = agr(RECORDS.filter(r => _tbEn(String(r.fecha || ''), cmp.prev, cmp.hd)));
  const bajaron = Object.keys(P).filter(k => P[k].n >= 4 && (!C[k] || C[k].n <= P[k].n / 2)).sort((a, b) => P[b].n - P[a].n);
  let filas = Object.keys(C).sort((a, b) => C[b].n - C[a].n || C[b].av - C[a].av);
  const q = _TB.concQ.trim().toUpperCase(); if (q) filas = filas.filter(k => k.includes(q));
  const totalF = filas.length; if (!_TB.concTodas && !q) filas = filas.slice(0, 20);
  el.innerHTML = `<div class="tb">
    <div class="tb-top">${sel}<div class="tb-nota">Solicitudes de <b>${_tbMesL(ym)}</b> (por fecha de solicitud).</div></div>
    <div class="card tb-card"><h3>🏦 Por banco</h3><div class="tb-sub">Cada solicitud se cuenta en cada banco al que se mandó. “Aprobación” = aprobadas sobre respondidas.</div>
      <table class="tb-t"><thead><tr><th>Banco</th><th class="n">Enviadas</th><th class="n">Aprobadas</th><th class="n">Rechazadas</th><th>Aprobación</th><th class="n">Avanzaron</th><th class="n">Liquidadas</th></tr></thead><tbody>
      ${bks.map(k => { const x = B[k]; return `<tr><td>${colorBanco(k)}</td><td class="n">${_tbN(x.env)}</td><td class="n">${_tbN(x.ap)}</td><td class="n">${_tbN(x.re)}</td><td>${barra(_tbPct(x.ap, x.ap + x.re))}</td><td class="n"><b>${_tbN(x.av)}</b></td><td class="n">${_tbN(x.liq)}</td></tr>`; }).join('') || '<tr><td colspan="7" style="color:var(--muted)">Sin solicitudes en el período</td></tr>'}
      ${bks.length ? `<tr class="tot"><td>Total</td><td class="n">${_tbN(tot.env)}</td><td class="n">${_tbN(tot.ap)}</td><td class="n">${_tbN(tot.re)}</td><td>${barra(_tbPct(tot.ap, tot.ap + tot.re))}</td><td class="n">${_tbN(tot.av)}</td><td class="n">${_tbN(tot.liq)}</td></tr>` : ''}
      </tbody></table>
      <div class="tb-acc"><button data-dl="1" class="btn btn-s" onclick="_tbExcel(this.closest('.tb-card').querySelector('table'),'Bancos_${ym}')">📊 Excel</button></div>
    </div>
    ${bajaron.length ? `<div class="card tb-card tb-alerta"><h3>🔻 Concesionarias que bajaron mucho</h3><div class="tb-sub">Mandaban 4 o más y ahora mandan la mitad o menos (${cmp.txt}). Puede valer un llamado.</div>
      <div class="tb-chips">${bajaron.slice(0, 12).map(k => `<span><b>${_tbEsc(P[k].nom)}</b> ${P[k].n} → ${C[k] ? C[k].n : 0}</span>`).join('')}</div></div>` : ''}
    <div class="card tb-card"><h3>🏢 Por concesionaria</h3><div class="tb-sub">Quién manda más y quién convierte mejor. “Conversión” = de lo que mandó, cuánto terminó en operación (Avanza).</div>
      <div class="tb-fil"><input placeholder="🔍 Buscar concesionaria…" value="${_tbEsc(_TB.concQ)}" oninput="_TB.concQ=this.value;clearTimeout(window._tbT);window._tbT=setTimeout(()=>{renderBancosConc();const i=document.querySelector('#rep-bancosconc .tb-fil input');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}},250)"></div>
      <table class="tb-t"><thead><tr><th>#</th><th>Concesionaria</th><th class="n">Solicitudes</th><th class="n">vs. antes</th><th>Aprobación</th><th class="n">Avanzaron</th><th class="n">Conversión</th></tr></thead><tbody>
      ${filas.map((k, i) => { const x = C[k], p = P[k] ? P[k].n : 0; return `<tr><td class="tb-gr">${i + 1}</td><td><b>${_tbEsc(x.nom)}</b></td><td class="n">${_tbN(x.n)}</td><td class="n">${_tbVar(x.n, p)}</td><td>${barra(_tbPct(x.ap, x.ap + x.re))}</td><td class="n"><b>${_tbN(x.av)}</b></td><td class="n">${x.n ? _tbPct(x.av, x.n) + '%' : '—'}</td></tr>`; }).join('') || '<tr><td colspan="7" style="color:var(--muted)">Sin resultados</td></tr>'}
      </tbody></table>
      <div class="tb-acc">${!q && totalF > 20 ? `<button class="btn btn-s" onclick="_TB.concTodas=!_TB.concTodas;renderBancosConc()">${_TB.concTodas ? 'Ver solo las 20 primeras' : 'Ver las ' + totalF}</button>` : ''}<button data-dl="1" class="btn btn-s" onclick="_tbExcel(this.closest('.tb-card').querySelector('table'),'Concesionarias_${ym}')">📊 Excel</button></div>
    </div>
  </div>`;
}

// v3.9.205: prendas ya cargadas con fechas de Estado de trámite que no cierran (para corregirlas)
function _etFechasMalCard() {
  const M = RECORDS.filter(r => r.etPasos && r.creditoEstado !== 'Cancelado' && r.creditoEstado !== 'Reversado')
    .map(r => ({ r, m: etFechasMal(r) })).filter(x => x.m.length)
    .sort((a, b) => String(b.r.fecha || '').localeCompare(String(a.r.fecha || '')));
  if (!M.length) return '';
  return `<div class="card tb-card tb-alerta"><h3>📅 Fechas que no cierran (${_tbN(M.length)})</h3><div class="tb-sub">Prendas con un paso de Estado de trámite anterior a la fecha de la solicitud, con fecha futura o con pasos desordenados. Tocá una para abrirla y corregirla.</div>
    <table class="tb-t"><thead><tr><th>Cliente</th><th>Banco</th><th>Gestor</th><th>Solicitud</th><th>Qué pasa</th></tr></thead><tbody>
    ${M.map(x => `<tr style="cursor:pointer" onclick="openPanel('${_tbEsc(x.r.id)}')"><td><b>${_tbEsc(x.r.nombrecliente || '—')}</b></td><td>${colorBanco(x.r.banco)}</td><td>${_tbEsc(x.r.gestorAsignado || '—')}</td><td>${_tbEsc(fmtFechaSoc(x.r.fecha))}</td><td>${x.m.map(_tbEsc).join('<br>')}</td></tr>`).join('')}
    </tbody></table>
    <div class="tb-acc"><button data-dl="1" class="btn btn-s" onclick="_tbExcel(this.closest('.tb-card').querySelector('table'),'Fechas_que_no_cierran')">📊 Excel</button></div>
  </div>`;
}
function renderPrendasTrabadas() {
  const el = document.getElementById('rep-trabadas'); if (!el) return;
  if (!RECORDS.length) { el.innerHTML = '<div class="card" style="color:var(--muted)">Cargando solicitudes…</div>'; return; }
  if (_avanzaFechas === null) _cargarFechasAvanza();
  const hoy = new Date(hoyLocal() + 'T00:00:00');
  const dias = f => { if (!f) return null; const d = new Date(String(f).slice(0, 10) + 'T00:00:00'); return isNaN(d) ? null : Math.max(0, Math.round((hoy - d) / 86400000)); };
  const L = RECORDS.filter(r => _tbEst(r) === 'AVANZA' && r.creditoEstado !== 'Cancelado' && r.creditoEstado !== 'Reversado' && prendaEstadoNuevo(r) !== 'entregada').map(r => {
    const i = etUltimoPaso(r), fp = i >= 0 ? etFechaPaso(r, ET_PASOS[i][0]) : '', fa = _tbFechaAvanza(r);
    const quieta = dias(fp || fa), total = dias(fa);
    const color = r.prendaRechazada || quieta > 20 ? 'rojo' : quieta >= 8 ? 'amarillo' : 'verde';
    return { r, paso: i >= 0 ? ET_PASOS[i][1] : 'Sin iniciar', fp: fp || fa, quieta, total, color };
  }).sort((a, b) => (b.quieta ?? -1) - (a.quieta ?? -1));
  const cnt = { rojo: 0, amarillo: 0, verde: 0 }; L.forEach(x => cnt[x.color]++);
  const porPaso = {}; L.forEach(x => porPaso[x.paso] = (porPaso[x.paso] || 0) + 1);
  const pasosOrd = ['Sin iniciar'].concat(ET_PASOS.map(p => p[1])).filter(p => porPaso[p]);
  const maxP = Math.max(1, ...Object.values(porPaso));
  const porGest = {}; L.filter(x => x.color === 'rojo').forEach(x => { const g = String(x.r.gestorAsignado || '').trim() || 'Sin gestor'; porGest[g] = (porGest[g] || 0) + 1; });
  let ver = L; if (_TB.prColor) ver = ver.filter(x => x.color === _TB.prColor);
  const q = _TB.prQ.trim().toLowerCase(); if (q) ver = ver.filter(x => [x.r.nombrecliente, x.r.banco, x.r.concesionaria, x.r.gestorAsignado, x.paso].some(v => String(v || '').toLowerCase().includes(q)));
  const fd = f => f ? f.slice(8, 10) + '/' + f.slice(5, 7) + '/' + f.slice(0, 4) : '—';
  const sem = { rojo: ['#dc2626', '#fee2e2', 'Más de 20 días sin movimiento (o rechazada)'], amarillo: ['#d97706', '#fef3c7', 'Entre 8 y 20 días sin movimiento'], verde: ['#059669', '#dcfce7', 'Se movió en la última semana'] };
  const chip = c => `<button class="tb-sem ${_TB.prColor === c ? 'on' : ''}" style="--c:${sem[c][0]};--b:${sem[c][1]}" onclick="_TB.prColor=_TB.prColor==='${c}'?'':'${c}';renderPrendasTrabadas()"><b>${cnt[c]}</b><span>${sem[c][2]}</span></button>`;
  el.innerHTML = `<div class="tb">
    <div class="tb-top"><div class="tb-nota">Operaciones en <b>Avanza</b> cuya prenda todavía no figura entregada (sin canceladas ni reversadas): <b>${_tbN(L.length)}</b>. “Sin movimiento” = días desde el último paso cargado en Estado de trámite.</div></div>
    <div class="tb-sems">${chip('rojo')}${chip('amarillo')}${chip('verde')}</div>
    <div class="tb-dos">
      <div class="card tb-card"><h3>¿En qué paso están?</h3>
        ${pasosOrd.map(p => `<div class="tb-fr"><div class="tb-fl">${_tbEsc(p)}</div><div class="tb-fb"><i style="width:${porPaso[p] * 100 / maxP}%;background:#2563eb"></i></div><div class="tb-fn"><b>${porPaso[p]}</b></div></div>`).join('') || '<div style="color:var(--muted)">No hay prendas pendientes 🎉</div>'}
      </div>
      <div class="card tb-card"><h3>🔴 Trabadas por gestor</h3><div class="tb-sub">Cuántas en rojo tiene cada uno.</div>
        ${Object.keys(porGest).sort((a, b) => porGest[b] - porGest[a]).map(g => `<div class="tb-fr"><div class="tb-fl">${_tbEsc(g)}</div><div class="tb-fb"><i style="width:${porGest[g] * 100 / Math.max(...Object.values(porGest))}%;background:#dc2626"></i></div><div class="tb-fn"><b>${porGest[g]}</b></div></div>`).join('') || '<div style="color:var(--muted)">Ninguna en rojo 👌</div>'}
      </div>
    </div>
    ${_etFechasMalCard()}
    <div class="card tb-card"><h3>Lista${_TB.prColor ? ' · ' + sem[_TB.prColor][2].toLowerCase() : ''}</h3><div class="tb-sub">Ordenadas de la más quieta a la más reciente. Tocá una para abrirla.</div>
      <div class="tb-fil"><input placeholder="🔍 Cliente, banco, concesionaria, gestor o paso…" value="${_tbEsc(_TB.prQ)}" oninput="_TB.prQ=this.value;clearTimeout(window._tbT);window._tbT=setTimeout(()=>{renderPrendasTrabadas();const i=document.querySelector('#rep-trabadas .tb-fil input');if(i){i.focus();i.setSelectionRange(i.value.length,i.value.length);}},250)"></div>
      <table class="tb-t"><thead><tr><th></th><th>Cliente</th><th>Banco</th><th>Concesionaria</th><th>Gestor</th><th>Último paso</th><th>Desde</th><th class="n">Sin movimiento</th><th class="n">Desde Avanza</th></tr></thead><tbody>
      ${ver.map(x => `<tr style="cursor:pointer" onclick="openPanel('${_tbEsc(x.r.id)}')"><td><span class="tb-dot" style="background:${sem[x.color][0]}"></span></td><td><b>${_tbEsc(x.r.nombrecliente || '—')}</b>${x.r.prendaRechazada ? ' <span class="tb-rech">RECHAZADA</span>' : ''}</td><td>${colorBanco(x.r.banco)}</td><td>${_tbEsc(x.r.concesionaria || '—')}</td><td>${_tbEsc(x.r.gestorAsignado || 'Sin gestor')}</td><td>${_tbEsc(x.paso)}</td><td>${fd(x.fp)}${x.fp > hoyLocal() ? ' <span class="tb-rech" title="La fecha cargada es posterior a hoy: revisala">FECHA FUTURA</span>' : ''}</td><td class="n"><b style="color:${sem[x.color][0]}">${x.quieta === null ? '—' : x.quieta + (x.quieta === 1 ? ' día' : ' días')}</b></td><td class="n">${x.total === null ? '—' : x.total + (x.total === 1 ? ' día' : ' días')}</td></tr>`).join('') || '<tr><td colspan="9" style="color:var(--muted)">Sin resultados</td></tr>'}
      </tbody></table>
      <div class="tb-acc"><button data-dl="1" class="btn btn-s" onclick="_tbExcel(this.closest('.tb-card').querySelector('table'),'Prendas_pendientes')">📊 Excel</button></div>
    </div>
  </div>`;
}

async function _tbExcel(t, nombre) {
  if (typeof soloAdminDescarga === 'function' && !soloAdminDescarga()) return;   // v3.9.253: solo el administrador descarga
  try {
    if (!window.XLSX) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js'; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    const tx = c => String(c.textContent || '').replace(/\s+/g, ' ').trim();
    const num = v => { if (/^\$?-?[\d.]+(,\d+)?%?$/.test(v) && /\d/.test(v)) { const n = Number(v.replace(/[$%.]/g, '').replace(',', '.')); return isNaN(n) ? v : n; } return v; };
    const aoa = [...t.rows].map(r => [...r.cells].map(c => num(tx(c))));
    const ws = XLSX.utils.aoa_to_sheet(aoa); ws['!cols'] = aoa[0].map((h, i) => ({ wch: Math.min(40, Math.max(10, ...aoa.map(f => String(f[i] ?? '').length + 2))) }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Datos'); XLSX.writeFile(wb, 'LUKAYA_' + nombre + '_' + hoyLocal() + '.xlsx');
  } catch (e) { toast('No se pudo armar el Excel: ' + (e.message || e), 'er'); }
}
// ══ v3.9.221 · v3.9.228: 🗂️ REPORTE POR ÁREA (sección propia del inicio) ══
// Lo que hay que mirar en cada área. Plazo: 7 días sin movimiento (decisión del dueño 14/12/2026).
// Cada caso se puede tildar como hecho: queda tachado ese día (para todos) y, si sigue pendiente, mañana vuelve a aparecer.
// Qué tarjetas ve cada uno: Usuarios → Permisos → Seguimiento (sin tildar nada = las áreas donde ya trabaja).
const EA_DIAS = 7;
const _EA = { cargando: false, err: null, datos: null, at: null, usr: null, hechos: {}, faltaSQL: false, items: [], abiertas: {} };
const EA_AREAS = [
  ['comercial', '🚗 Comercial', 'seg.comercial'], ['sociedades', '🏛️ Sociedades', 'seg.sociedades'], ['johndeere', '🚜 John Deere', 'seg.johndeere'],
  ['cordoba', '📍 Córdoba', 'seg.cordoba'], ['copia', '📋 Copias Registrales', 'seg.copias'], ['empleado', '🏦 Empleado de Banco', 'seg.empbanco'],
  ['informe', '🧾 Informes de Banco', 'seg.infbanco'], ['cancelacion', '🔓 Cancelación de Prendas', 'seg.cancel'], ['restopais', '🗺️ Resto del País', 'seg.restopais'],
  ['contab', '💼 Contabilidad', 'seg.contab'], ['empleados', '👥 Empleados', 'seg.empleados']];
const EA_COP = ['copia', 'empleado', 'informe', 'cancelacion', 'restopais'];
function _eaVe(area) {
  if (!ME) return false; if (ME.rol === 'admin') return true;
  const a = EA_AREAS.find(x => x[0] === area); if (!a) return false;
  try { const n = permNivel(a[2]); return (n === null ? permLegacy(ME, a[2]) : n) !== 'no'; } catch (e) { console.warn('reporte por área · permiso ' + area + ':', e); return false; }
}
function _eaVeAlguna() { return EA_AREAS.some(a => _eaVe(a[0])); }
const _eaDias = f => {
  if (!f) return null; let s = String(f).trim();
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); if (m) s = m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
  const d = new Date(s.slice(0, 10) + 'T12:00:00'); if (isNaN(d)) return null;
  return Math.max(0, Math.round((new Date(hoyLocal() + 'T12:00:00') - d) / 86400000));
};
const _eaYmd = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const _eaF = f => { if (!f) return ''; let s = String(f).trim(); const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/); return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : s.slice(0, 10); };
// carga un módulo que se baja aparte (cordoba.js, contabilidad2.js) sin abrir su pantalla
function _eaScript(id, archivo, listo, vista) {
  return new Promise(res => {
    if (listo()) return res(true);
    const ya = document.getElementById(id);
    const fin = () => {
      // si mientras tanto alguien abrió esa pantalla, que arranque
      const v = document.getElementById(vista); if (v && v.style.display !== 'none') { try { if (id === 'cba-script') CBA.init(); else C2.init(); } catch (e) {} }
      res(listo());
    };
    if (ya) { ya.addEventListener('load', () => res(listo())); ya.addEventListener('error', () => res(false)); return; }
    const s = document.createElement('script'); s.id = id;
    s.src = archivo + '?v=' + encodeURIComponent(window.OLYAR_VER || Date.now());
    s.onload = fin; s.onerror = () => { s.remove(); res(false); };
    document.head.appendChild(s);
  });
}
const _eaEspera = async (fn, ms) => { const t0 = Date.now(); while (!fn() && Date.now() - t0 < (ms || 20000)) await new Promise(r => setTimeout(r, 250)); return fn(); };
// lleva a una pantalla y, cuando el módulo está listo, ejecuta fn
function _eaCuando(cond, fn) { _eaEspera(cond, 8000).then(ok => { if (ok) { try { fn(); } catch (e) { console.warn('reporte por área:', e); } } }); }

// tildes de hoy (tabla seg_hechos, ver sql/seguimiento_hechos.sql)
async function _eaHechos() {
  try {
    const r = await SB.from('seg_hechos').select('area,clave,usr,creado_at').eq('dia', hoyLocal());
    if (r.error) throw r.error;
    const H = {}; (r.data || []).forEach(x => { H[x.area + '|' + x.clave] = x; }); _EA.hechos = H; _EA.faltaSQL = false;
  } catch (e) { _EA.hechos = {}; _EA.faltaSQL = /seg_hechos|does not exist|schema cache/i.test(String(e.message || e)); if (!_EA.faltaSQL) console.warn('reporte por área · tildes:', e); }
}
async function _eaTilde(i) {
  const it = _EA.items[i]; if (!it) return;
  if (_EA.faltaSQL) { toast('Falta preparar la base para los tildes (seguimiento_hechos.sql)', 'warn'); return; }
  const k = it.area + '|' + it.k, ya = !!_EA.hechos[k];
  try {
    const r = await SB.rpc('seg_tildar', { p_area: it.area, p_clave: it.k, p_hecho: !ya });
    if (r.error) throw r.error;
    if (ya) delete _EA.hechos[k]; else _EA.hechos[k] = { area: it.area, clave: it.k, usr: ME && ME.usr, creado_at: new Date().toISOString() };
    renderEstadoAreas();
  } catch (e) { toast('No se pudo guardar el tilde: ' + (e.message || e), 'er'); }
}
function _eaVerTodos(id) { _EA.abiertas[id] = !_EA.abiertas[id]; renderEstadoAreas(); }

async function _eaCargar() {
  if (_EA.cargando) return; _EA.cargando = true; _EA.err = null;
  const A = {}, prueba = async (k, fn) => { if (!_eaVe(k)) { A[k] = { sinPermiso: true }; return; } try { A[k] = await fn(); } catch (e) { console.warn('reporte por área · ' + k + ':', e); A[k] = { err: String(e.message || e) }; } };
  try {
    await _eaHechos();
    if (_eaVe('comercial') && !RECORDS.length) await _eaEspera(() => RECORDS.length, 15000);
    if (_eaVe('comercial') && _avanzaFechas === null) { try { await _cargarFechasAvanza(); } catch (e) {} }

    // 🚗 Comercial: cuotas que vencen hoy, solicitudes del día hábil anterior y prendas en curso sin movimiento
    await prueba('comercial', async () => {
      const hoy = hoyLocal(), err = {};
      let cuotas = [];
      try {
        if (!CUOTAS_CACHE.length && !CREDITOS_CACHE.length) await loadCreditos();
        const cred = {}; CREDITOS_CACHE.forEach(c => cred[c.id] = c);
        cuotas = CUOTAS_CACHE.filter(q => q.estado !== 'Pagada' && _eaF(q.vencimiento) === hoy && (cred[q.creditoId] || {}).estado !== 'Cancelado')
          .map(q => ({ k: 'q' + q.id, txt: (cred[q.creditoId] || {}).cliente || '—', sub: 'Cuota ' + (q.nro || '') + ' · ' + _tbPesos(Number(q.monto) || 0) }));
      } catch (e) { err.cuotas = String(e.message || e); }
      // mismo rango que "Solicitudes del día anterior": del día hábil anterior hasta ayer (el lunes agarra viernes a domingo)
      const ay = new Date(); ay.setDate(ay.getDate() - 1); const pb = new Date(); pb.setDate(pb.getDate() - 1);
      while (pb.getDay() === 0 || pb.getDay() === 6) pb.setDate(pb.getDate() - 1);
      const desde = _eaYmd(pb), hasta = _eaYmd(ay);
      const sols = RECORDS.filter(r => [r.fechaReg, r.fecha].filter(Boolean).map(_eaF).some(d => d >= desde && d <= hasta))
        .map(r => ({ k: 's' + r.id, id: r.id, abre: 'sol', txt: r.nombrecliente || '—', sub: [r.banco, _tbEst(r) || 'CARGADO'].filter(Boolean).join(' · ') }));
      const pren = RECORDS.filter(r => _tbEst(r) === 'AVANZA' && r.creditoEstado !== 'Cancelado' && r.creditoEstado !== 'Reversado' && prendaEstadoNuevo(r) !== 'entregada').map(r => {
        const i = etUltimoPaso(r), fp = i >= 0 ? etFechaPaso(r, ET_PASOS[i][0]) : '', d = _eaDias(fp || _tbFechaAvanza(r));
        return { k: 'p' + r.id, id: r.id, abre: 'sol', txt: r.nombrecliente || '—', sub: (r.prendaRechazada ? 'Rechazada · ' : '') + (i >= 0 ? ET_PASOS[i][1] : 'Sin iniciar'), dias: d, rech: !!r.prendaRechazada };
      }).filter(x => x.rech || (x.dias || 0) > EA_DIAS);
      return { secs: [
        { t: '💳 Cuotas que vencen hoy', L: cuotas, vacio: 'No vence ninguna cuota hoy.', err: err.cuotas, peso: 'amarillo' },
        { t: '📋 Solicitudes del ' + (desde === hasta ? desde.split('-').reverse().join('/') : desde.split('-').reverse().join('/') + ' al ' + hasta.split('-').reverse().join('/')) + ' para ver', L: sols, vacio: 'No hay solicitudes de ese día.', peso: 'amarillo' },
        { t: '📌 Prendas en curso sin movimiento (más de ' + EA_DIAS + ' días)', L: pren, vacio: 'Ninguna prenda trabada.', peso: 'rojo' }] };
    });

    // 🏛️ Sociedades y 🚜 John Deere: abiertas sin movimiento
    if (_eaVe('sociedades') || _eaVe('johndeere')) {
      try { if (!SOC_TODAS.length) { const m = SOC_MODO; await loadSociedades(); try { socModo(m); } catch (e) {} } } catch (e) { console.warn('reporte por área · sociedades:', e); }
      ['sociedades', 'johndeere'].forEach(t => {
        if (!_eaVe(t)) { A[t] = { sinPermiso: true }; return; }
        try {
          const ST = SOC_TODAS.filter(r => (r.tipo === 'johndeere') === (t === 'johndeere'));
          const ab = ST.filter(_socAbierta);
          const L = ab.map(r => ({ k: 'so' + r.id, txt: r.nombreSociedad || '—', sub: [r.nroTramite, r.gestor].filter(Boolean).join(' · '), dias: _socDias(_socUltMov(r)) })).filter(x => (x.dias || 0) > EA_DIAS);
          A[t] = { abiertos: ab.length, sinCobrar: ST.filter(r => _socFin(r) && !r.pagado).length, secs: [{ t: 'Sin movimiento hace más de ' + EA_DIAS + ' días', L, vacio: 'Ninguna trabada.', peso: 'rojo' }] };
        } catch (e) { A[t] = { err: String(e.message || e) }; }
      });
    } else { A.sociedades = { sinPermiso: true }; A.johndeere = { sinPermiso: true }; }

    // 📍 Córdoba (cordoba.js)
    await prueba('cordoba', async () => {
      const ok = await _eaScript('cba-script', 'cordoba.js', () => window.CBA && typeof CBA.resumen === 'function', 'v-cordoba');
      if (!ok) throw new Error('No se pudo cargar cordoba.js');
      if (!CBA.ok) { if (CBA.cargando) await _eaEspera(() => !CBA.cargando); else await CBA.cargar(true); }
      if (!CBA.ok) throw new Error(CBA.err === 'faltaSQL' ? 'falta la tabla de Córdoba' : (CBA.err || 'no cargó'));
      const R = CBA.resumen(), ab = R.ab || [];
      const L = ab.map(x => ({ k: 'cb' + x.id, txt: x.txt, sub: x.sub, dias: x.dias })).filter(x => (x.dias || 0) > EA_DIAS);
      return { abiertos: R.abiertos, sinCobrar: R.term, secs: [{ t: 'Sin movimiento hace más de ' + EA_DIAS + ' días', L, vacio: 'Ningún trámite trabado.', peso: 'rojo' }] };
    });

    // 📋 Copias, Empleado de Banco, Informes, Cancelación y Resto del País (una tarjeta por tipo)
    if (EA_COP.some(t => _eaVe(t))) {
      let errC = null; try { if (!COPAS_CACHE.length) await loadCopas(); } catch (e) { errC = String(e.message || e); }
      EA_COP.forEach(t => {
        if (!_eaVe(t)) { A[t] = { sinPermiso: true }; return; }
        if (errC) { A[t] = { err: errC }; return; }
        const CP = COPAS_CACHE.filter(c => (c.tipo || 'copia') === t), ab = CP.filter(c => !c.fechaEntregada && !c.cancelado);
        const L = ab.map(c => { const u = copaUltimoEstado(c); return { k: 'c' + c.id, txt: c.nombre || '—', sub: [u.estado, String(c.gestor || '').trim()].filter(Boolean).join(' · '), dias: _eaDias(u.fecha || c.fechaPedido) }; }).filter(x => (x.dias || 0) > EA_DIAS);
        A[t] = { abiertos: ab.length, sinCobrar: CP.filter(c => c.fechaEntregada && !c.pagado).length, secs: [{ t: 'Sin movimiento hace más de ' + EA_DIAS + ' días', L, vacio: 'Nada trabado.', peso: 'rojo' }] };
      });
    } else EA_COP.forEach(t => A[t] = { sinPermiso: true });

    // 💼 Contabilidad (contabilidad2.js): facturas a cobrar, facturas vencidas, pagos y vencimientos atrasados
    await prueba('contab', async () => {
      const ok = await _eaScript('c2-script', 'contabilidad2.js', () => window.C2 && typeof C2.resumenPend === 'function', 'v-contabilidad2');
      if (!ok) throw new Error('No se pudo cargar contabilidad2.js');
      if (!C2.cargado) { if (C2.cargando) await _eaEspera(() => !C2.cargando, 60000); else await C2.cargar(); }
      if (!C2.cargado) throw new Error('no cargaron los datos contables');
      return C2.resumenPend();
    });

    // 👥 Empleados: pedidos para resolver (pendientes o con mensaje sin leer)
    await prueba('empleados', async () => {
      const r = await SB.from('emp_pedidos').select('id,estado,tipo,empleado_id,creado_at,ult_emp_at,visto_adm_at').order('creado_at', { ascending: false }).limit(300);
      if (r.error) throw r.error;
      const nec = (r.data || []).filter(p => p.estado === 'pendiente' || (p.ult_emp_at && (!p.visto_adm_at || p.ult_emp_at > p.visto_adm_at)));
      return { secs: [{ t: 'Pedidos para resolver', L: nec.map(p => ({ k: 'e' + p.id, txt: 'Pedido de ' + (p.tipo || 'empleado'), dias: _eaDias(p.creado_at) })), vacio: 'No hay pedidos.', peso: 'amarillo' }] };
    });

    _EA.datos = A; _EA.at = new Date();
  } catch (e) { _EA.err = String(e.message || e); }
  _EA.cargando = false;
}

// a dónde lleva cada área
// v3.9.227: el reporte está en su propia sección; antes de ir a una pantalla de Comercializadora se pasa a ese módulo (menú y barra de arriba)
function _eaCom() { if (window._modoPrincipal !== 'comercializadora') { window._modoPrincipal = 'comercializadora'; try { aplicarModoSidebar('comercializadora'); } catch (e) {} } }
const _EA_IR = {
  prendas: () => { _eaCom(); if (_puedeReportes()) { _repModo = 'full'; showV('reportes'); showRepTab('trabadas'); } else openPrendas(); },
  solicitudes: () => { _eaCom(); showRepDia(); },
  creditos: () => { _eaCom(); showV('creditos'); try { showCredTab('cuotas'); } catch (e) {} },
  comercial: () => irAModoPrincipal('comercializadora'),
  sociedades: () => { window._socTab2 = 'trab'; irAModoPrincipal('sociedades'); },
  johndeere: () => { window._socTab2 = 'trab'; irAModoPrincipal('johndeere'); },
  cordoba: t => { abrirCordoba(); _eaCuando(() => window.CBA && typeof CBA.irTab === 'function' && CBA.ok, () => CBA.irTab(t || 'trab')); },
  copia: () => abrirCopas('curso', 'copia'), empleado: () => abrirCopas('curso', 'empleado'), informe: () => abrirCopas('curso', 'informe'),
  cancelacion: () => abrirCopas('curso', 'cancelacion'), restopais: () => abrirCopas('curso', 'restopais'),
  contab: sec => { abrirContabilidad2(); _eaCuando(() => window.C2 && typeof C2.ir === 'function', () => C2.ir(sec || 'facturas')); },
  empleados: () => { window._c2EmpTab = 'ped'; abrirEmpleados(); }
};
function showRepDia() { _repModo = _puedeReportes() ? 'full' : 'deldia'; showV('reportes'); try { showRepTab('solicitudes-ayer'); } catch (e) {} }
function _eaIr(area, sub) { try { _EA_IR[area](sub); } catch (e) { toast('No se pudo abrir esa área: ' + (e.message || e), 'er'); } }

async function renderEstadoAreas(forzar) {
  const el = document.getElementById('rep-areas'); if (!el) return;
  if (!_eaVeAlguna()) { el.innerHTML = '<div class="card" style="color:var(--muted)">No tenés permiso en ninguna de las áreas de este reporte.</div>'; return; }
  if (_EA.usr !== (ME && ME.usr)) { _EA.datos = null; _EA.usr = ME && ME.usr; }   // otro usuario, otro reporte
  if (_EA.datos && _EA.at && _eaYmd(_EA.at) !== hoyLocal()) _EA.datos = null;   // cambió el día: los tildes de ayer ya no valen
  if (forzar || (!_EA.datos && !_EA.cargando)) {
    el.innerHTML = '<div class="card" style="color:var(--muted)">⏳ Revisando las áreas… (Contabilidad puede tardar unos segundos)</div>';
    await _eaCargar();
  } else if (_EA.cargando) { el.innerHTML = '<div class="card" style="color:var(--muted)">⏳ Revisando las áreas…</div>'; return; }
  const vis = document.getElementById('v-areas'); if (!vis || vis.style.display === 'none') return;   // v3.9.227: sección propia
  if (_EA.err) { el.innerHTML = `<div class="card" style="color:var(--red)">No se pudo armar el reporte: ${_tbEsc(_EA.err)} <button class="btn btn-s" onclick="renderEstadoAreas(true)">🔄 Reintentar</button></div>`; return; }
  const A = _EA.datos || {}, E = _tbEsc, H = _EA.hechos || {};
  _EA.items = [];
  const col = { rojo: ['#dc2626', '#fee2e2'], amarillo: ['#d97706', '#fef3c7'], verde: ['#059669', '#dcfce7'], gris: ['#64748b', '#f1f5f9'] };
  const diasTxt = d => d === null || d === undefined ? '' : d === 0 ? 'hoy' : d + ' día' + (d === 1 ? '' : 's');
  const hora = d => { const x = new Date(d); return isNaN(x) ? '' : String(x.getHours()).padStart(2, '0') + ':' + String(x.getMinutes()).padStart(2, '0'); };
  // una lista con casilla para tildar cada caso; los tildados van al final, tachados
  const lista = (area, s, idL) => {
    if (s.err) return `<div class="tb-sub" style="margin:6px 0 0;color:var(--red)">No se pudo leer: ${E(s.err)}</div>`;
    const L = (s.L || []).map(x => Object.assign({}, x, { h: H[area + '|' + x.k] }));
    if (!L.length) return `<div class="tb-sub" style="margin:4px 0 0">${E(s.vacio || 'Nada.')}</div>`;
    L.sort((a, b) => (!!a.h - !!b.h) || ((b.dias ?? -1) - (a.dias ?? -1)));
    const todos = !!_EA.abiertas[idL], ver = todos ? L : L.slice(0, 6);
    const filas = ver.map(x => {
      const i = _EA.items.push({ area, k: x.k }) - 1;
      const abre = x.abre === 'sol' && x.id ? ` style="cursor:pointer" onclick="event.stopPropagation();openPanel('${E(x.id)}')"` : '';
      return `<tr${x.h ? ' style="opacity:.55"' : ''}><td style="width:26px;padding-right:0"><input type="checkbox" ${x.h ? 'checked' : ''} title="Marcar como hecho por hoy" onclick="event.stopPropagation();_eaTilde(${i})" style="width:17px;height:17px;cursor:pointer"></td>
        <td${abre}><b${x.h ? ' style="text-decoration:line-through"' : ''}>${E(x.txt)}</b>${x.sub ? `<div class="tb-sub" style="margin:0">${E(x.sub)}</div>` : ''}${x.h ? `<div class="tb-sub" style="margin:0;color:#059669">✓ hecho por ${E(x.h.usr || '')} ${hora(x.h.creado_at)}</div>` : ''}</td>
        <td class="n" style="white-space:nowrap">${x.rech ? 'rechazada' : diasTxt(x.dias)}</td></tr>`;
    }).join('');
    const mas = L.length > 6 ? `<tr><td colspan="3" class="tb-sub"><a href="#" onclick="event.preventDefault();event.stopPropagation();_eaVerTodos('${idL}')">${todos ? 'Ver menos' : 'Ver los ' + L.length}</a></td></tr>` : '';
    return `<table class="tb-t" style="margin-top:4px"><tbody>${filas}${mas}</tbody></table>`;
  };
  const link = (area, sub, t) => `<button class="btn btn-s" style="margin:4px 6px 0 0" onclick="event.stopPropagation();_eaIr('${area}'${sub ? `,'${sub}'` : ''})">${t} ›</button>`;
  const cards = [];
  const card = (area, o) => {
    const x = A[area] || {}; if (x.sinPermiso) return;
    const tit = (EA_AREAS.find(a => a[0] === area) || [, area])[1];
    const secs = x.secs || [];
    // pendientes = sin tildar; el color sale de la sección más grave con pendientes
    let n = 0, color = 'verde';
    secs.forEach(s => { const p = (s.L || []).filter(y => !H[area + '|' + y.k]).length; n += p; if (p && s.peso === 'rojo') color = 'rojo'; else if (p && color === 'verde') color = 'amarillo'; });
    if (o && o.color) color = o.color;
    if (o && o.n !== undefined) n = o.n;
    if (x.err) color = 'gris';
    const c = col[color] || col.gris;
    cards.push({ color, n, err: !!x.err, html: `<div class="card tb-card" style="border-left:5px solid ${c[0]}">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px">
        <h3 style="margin:0;cursor:pointer" onclick="_eaIr('${area}')">${tit}</h3>
        <span style="background:${c[1]};color:${c[0]};border-radius:999px;padding:2px 10px;font-weight:800;font-size:13px;white-space:nowrap">${x.err ? '⚠️' : n}</span>
      </div>
      ${x.err ? `<div class="tb-sub" style="margin:4px 0 0">No se pudo leer: ${E(x.err)}</div>` : ''}
      ${!x.err && o && o.txt ? `<div class="tb-sub" style="margin:4px 0 0">${o.txt}</div>` : ''}
      ${x.err ? '' : (o && o.extra || '')}
      ${x.err ? '' : secs.map((s, j) => `<div style="margin-top:10px"><div style="font-size:12px;font-weight:700;color:var(--ink)">${E(s.t)}</div>${lista(area, s, area + j)}</div>`).join('')}
      <div style="margin-top:10px">${(o && o.links) || link(area, '', 'Ir al área')}</div>
    </div>` });
  };
  const cobrar = (x, t) => x.sinCobrar ? ` ${t} sin cobrar: <b>${_tbN(x.sinCobrar)}</b>.` : '';
  card('comercial', { links: link('solicitudes', '', 'Solicitudes del día anterior') + link('prendas', '', 'Prendas') + link('creditos', '', 'Cuotas') });
  ['sociedades', 'johndeere'].forEach(t => { const x = A[t] || {}; card(t, { txt: `Abiertas: <b>${_tbN(x.abiertos || 0)}</b>.${cobrar(x, 'Finalizadas')}` }); });
  { const x = A.cordoba || {}; card('cordoba', { txt: `Trámites abiertos: <b>${_tbN(x.abiertos || 0)}</b>.${cobrar(x, 'Terminados')}`, links: link('cordoba', 'trab', 'Ver trabados') + (x.sinCobrar ? link('cordoba', 'term', 'Pendientes de pago') : '') }); }
  EA_COP.forEach(t => { const x = A[t] || {}; card(t, { txt: `En curso: <b>${_tbN(x.abiertos || 0)}</b>.${cobrar(x, 'Terminadas')}` }); });
  { const x = A.contab || {};
    if (!x.sinPermiso && !x.err) {
      const nv = x.nav || {}, fac = x.fac || [], venc = fac.filter(f => f.vencida), saldo = fac.reduce((s, f) => s + (f.saldo || 0), 0), saldoV = venc.reduce((s, f) => s + (f.saldo || 0), 0);
      const nn = k => (nv[k] && nv[k].n) || 0;
      x.secs = [{ t: '🧾 Facturas vencidas sin cobrar', L: venc.map(f => ({ k: 'f' + (f.id || f.numero || ''), txt: (f.cliente || '—') + (f.numero ? ' · Fact. ' + f.numero : ''), sub: (f.area || '') + ' · ' + _tbPesos(f.saldo || 0), dias: f.diasVenc })), vacio: 'Ninguna vencida.', peso: 'rojo' }];
      const pv = x.secs[0].L.filter(y => !H['contab|' + y.k]).length;
      const fila = (t, v, sec) => `<div class="tb-fr" style="cursor:pointer" onclick="event.stopPropagation();_eaIr('contab','${sec}')"><div class="tb-fl">${t}</div><div class="tb-fn"><b>${v}</b></div></div>`;
      card('contab', { n: pv + nn('pagos') + nn('acuerdos'), color: (pv + nn('pagos') + nn('calendario') + nn('acuerdos')) ? 'rojo' : fac.length ? 'amarillo' : 'verde',
        txt: `Facturas a cobrar: <b>${_tbN(fac.length)}</b> por <b>${_tbPesos(saldo)}</b>${venc.length ? ` (vencidas: ${_tbPesos(saldoV)})` : ''}.`,
        extra: `<div style="margin-top:8px">
          ${fila('🗓️ Pagos de hoy o vencidos sin pagar', _tbN(nn('pagos')), 'pagos')}
          ${fila('📅 Vencimientos pasados sin pagar', _tbN(nn('calendario')), 'calendario')}
          ${fila('🤝 Cuotas de acuerdos vencidas', _tbN(nn('acuerdos')), 'acuerdos')}
          ${fila('⚖️ Cosas pendientes de cobrar o pagar', _tbN(nn('cobrarpagar')), 'cobrarpagar')}
        </div>`,
        links: link('contab', 'facturas', 'Facturas') + link('contab', 'pagos', 'Pagos del día') + link('contab', 'cobrarpagar', 'Cobrar y pagar') });
    } else card('contab', {});
  }
  { const x = A.empleados || {}; if (x.err && /emp_pedidos|does not exist|schema cache/i.test(x.err)) x.err = 'todavía no está la tabla de pedidos'; card('empleados', { links: link('empleados', '', 'Ver pedidos') }); }

  const ord = { rojo: 0, amarillo: 1, gris: 2, verde: 3 };
  cards.sort((a, b) => (ord[a.color] ?? 2) - (ord[b.color] ?? 2));
  const pend = cards.filter(c => !c.err).reduce((s, c) => s + (c.n || 0), 0), conPend = cards.filter(c => !c.err && c.n).length;
  const hecho = Object.keys(H).length;
  el.innerHTML = `<div class="tb">
    ${_EA.faltaSQL ? '<div class="card" style="border-left:5px solid #d97706;color:#92400e">Para poder tildar casos como hechos falta preparar la base (archivo <b>seguimiento_hechos.sql</b>). Mientras tanto el reporte se ve igual, sin tildes.</div>' : ''}
    <div class="tb-top"><div class="tb-nota">${pend ? `Hoy hay <b>${_tbN(pend)}</b> casos para mirar en <b>${conPend}</b> de ${cards.length} áreas.` : 'No hay nada pendiente.'}${hecho ? ` Ya tildaron <b>${_tbN(hecho)}</b> hoy.` : ''} Plazo: <b>${EA_DIAS} días</b> sin movimiento. Tildá ☑ lo que ya hiciste: queda tachado hoy y, si sigue pendiente, mañana vuelve.</div>
      <div><span class="tb-sub" style="margin-right:8px">Revisado ${_EA.at ? hora(_EA.at) : ''}</span><button class="btn btn-s" onclick="renderEstadoAreas(true)">🔄 Actualizar</button></div></div>
    <div class="tb-sems">
      <span class="tb-sem" style="--c:${col.rojo[0]};--b:${col.rojo[1]}"><b>${cards.filter(c => c.color === 'rojo').length}</b><span>Áreas con casos de más de ${EA_DIAS} días</span></span>
      <span class="tb-sem" style="--c:${col.amarillo[0]};--b:${col.amarillo[1]}"><b>${cards.filter(c => c.color === 'amarillo').length}</b><span>Áreas con cosas para mirar</span></span>
      <span class="tb-sem" style="--c:${col.verde[0]};--b:${col.verde[1]}"><b>${cards.filter(c => c.color === 'verde').length}</b><span>Áreas al día</span></span>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:14px">${cards.map(c => c.html).join('')}</div>
  </div>`;
}

// vuelve a dibujar la pestaña nueva que esté a la vista
function _tabRefrescar() {
  const vis = id => { const e = document.getElementById(id); return e && e.style.display !== 'none'; };
  if (!vis('v-reportes')) return;
  try { if (vis('rep-tablero')) renderTablero(); else if (vis('rep-bancosconc')) renderBancosConc(); else if (vis('rep-trabadas')) renderPrendasTrabadas(); } catch (e) { console.warn('tablero:', e); }
}
let _repMasAb = false;
function _repMasToggle(v) { _repMasAb = v === undefined ? !_repMasAb : v; const r = document.getElementById('rep-mas-row'); if (r) r.style.display = _repMasAb ? 'flex' : 'none'; const b = document.getElementById('tab-mas'); if (b) b.textContent = _repMasAb ? '➖ Menos' : '➕ Más reportes'; }

function renderReportes() {
  if (!RECORDS.length) return;
  if (_avanzaFechas === null) _cargarFechasAvanza();

  // ── TORTA: total por estado ──
  const estados = {APROBADO:0, RECHAZADO:0, AVANZA:0};
  RECORDS.forEach(r => {
    const e = (r.estado||'').toUpperCase();
    if (estados[e] !== undefined) estados[e]++;
  });

  if (chartTorta) chartTorta.destroy();
  chartTorta = new Chart(document.getElementById('chart-torta'), {
    type: 'doughnut',
    data: {
      labels: ['Aprobados', 'Rechazados', 'Avanza'],
      datasets: [{
        data: [estados.APROBADO, estados.RECHAZADO, estados.AVANZA],
        backgroundColor: ['#059669','#dc2626','#7c3aed'],
        borderWidth: 2,
        borderColor: '#fff'
      }]
    },
    options: {
      responsive: true,
      plugins: {
        legend: { position: 'bottom' },
        tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${ctx.raw} registros` } }
      }
    }
  });

  // ── BARRAS: por mes (con selector de banco) ──
  const _selB = document.getElementById('rep-barras-banco');
  if (_selB && _selB.options.length <= 1) {
    bancosMatrizCols().forEach(bn => { const o=document.createElement('option'); o.value=bn; o.textContent=bancoDisplay(bn); _selB.appendChild(o); });
  }
  const bancoSel = (_selB && _selB.value || '').toUpperCase().trim();

  const meses = {};
  RECORDS.forEach(r => {
    if (!r.fecha) return;
    let e;
    if (bancoSel) {
      const b = getBancos(r).find(x => (x.banco||'').toUpperCase().trim() === bancoSel);
      if (!b) return;
      e = (b.estado||'').toUpperCase();
    } else {
      e = (r.estado||'').toUpperCase();
    }
    if (!['APROBADO','RECHAZADO','AVANZA'].includes(e)) return;
    // v3.9.30: AVANZA va al mes en que pasó a AVANZA; aprobados/rechazados al mes de la solicitud
    const mes = e === 'AVANZA' ? _mesAvanza(r) : r.fecha.slice(0,7); // yyyy-mm
    if (!mes) return;
    if (!meses[mes]) meses[mes] = {APROBADO:0, RECHAZADO:0, AVANZA:0, LIQUIDADO:0};
    meses[mes][e]++;
  });
  // v3.9.31: Liquidados = créditos HOY en estado Liquidado, en el mes de su fecha de Liquidado (Prendas → Crédito)
  RECORDS.forEach(r => {
    if (r.creditoEstado !== 'Liquidado') return;
    if (bancoSel) {
      const bs = getBancos(r);
      const b = bs.find(x => (x.banco||'').toUpperCase().trim() === bancoSel);
      if (!b) return;
      const bAv = bs.find(x => (x.estado||'').toUpperCase() === 'AVANZA');
      if (bAv && (bAv.banco||'').toUpperCase().trim() !== bancoSel) return; // el crédito es de otro banco
    }
    let f = '';
    try { const m = r.creditoEstadoFechas ? JSON.parse(r.creditoEstadoFechas) : {}; f = m['Liquidado'] || ''; } catch(e) {}
    if (!f) f = r.creditoEstadoFecha || '';
    const mes = String(f).slice(0,7);
    if (!/^\d{4}-\d{2}$/.test(mes)) return; // sin fecha de liquidación: no se puede ubicar
    if (!meses[mes]) meses[mes] = {APROBADO:0, RECHAZADO:0, AVANZA:0, LIQUIDADO:0};
    meses[mes].LIQUIDADO++;
  });

  // ── TABLA resumen por banco (totales, contando banco por banco) ──
  (function(){
    const cont = document.getElementById('rep-barras-tabla'); if(!cont) return;
    const resumen = {};
    RECORDS.forEach(r => {
      getBancos(r).forEach(b => {
        const bn = (b.banco||'').toUpperCase().trim(); if(!bn) return;
        const e = (b.estado||'').toUpperCase();
        if(!resumen[bn]) resumen[bn] = {APROBADO:0,RECHAZADO:0,AVANZA:0};
        if(resumen[bn][e]!==undefined) resumen[bn][e]++;
      });
    });
    const orden = bancosMatrizCols().map(x=>x.toUpperCase());
    const otros = Object.keys(resumen).filter(b => !orden.includes(b)).sort();
    const filas = orden.filter(b=>resumen[b]).concat(otros);
    const tot = {APROBADO:0,RECHAZADO:0,AVANZA:0};
    let h = '<table style="width:100%;border-collapse:collapse;font-size:13px"><thead><tr style="color:var(--muted)">'
      + '<th style="text-align:left;padding:8px 10px;border-bottom:1.5px solid var(--line)">Banco</th>'
      + '<th style="text-align:center;padding:8px 10px;border-bottom:1.5px solid var(--line)">Aprobado</th>'
      + '<th style="text-align:center;padding:8px 10px;border-bottom:1.5px solid var(--line)">Rechazado</th>'
      + '<th style="text-align:center;padding:8px 10px;border-bottom:1.5px solid var(--line)">Avanza</th>'
      + '<th style="text-align:center;padding:8px 10px;border-bottom:1.5px solid var(--line)">Total</th></tr></thead><tbody>';
    filas.forEach(bn => {
      const d = resumen[bn] || {APROBADO:0,RECHAZADO:0,AVANZA:0};
      const t = d.APROBADO+d.RECHAZADO+d.AVANZA;
      tot.APROBADO+=d.APROBADO; tot.RECHAZADO+=d.RECHAZADO; tot.AVANZA+=d.AVANZA;
      h += '<tr><td style="padding:8px 10px;border-bottom:0.5px solid var(--line)">'+colorBanco(bn)+'</td>'
        + '<td style="text-align:center;border-bottom:0.5px solid var(--line)">'+d.APROBADO+'</td>'
        + '<td style="text-align:center;border-bottom:0.5px solid var(--line)">'+d.RECHAZADO+'</td>'
        + '<td style="text-align:center;border-bottom:0.5px solid var(--line)">'+d.AVANZA+'</td>'
        + '<td style="text-align:center;border-bottom:0.5px solid var(--line);font-weight:800">'+t+'</td></tr>';
    });
    const tt = tot.APROBADO+tot.RECHAZADO+tot.AVANZA;
    h += '<tr style="font-weight:800"><td style="padding:8px 10px">TOTAL</td>'
      + '<td style="text-align:center">'+tot.APROBADO+'</td>'
      + '<td style="text-align:center">'+tot.RECHAZADO+'</td>'
      + '<td style="text-align:center">'+tot.AVANZA+'</td>'
      + '<td style="text-align:center">'+tt+'</td></tr></tbody></table>';
    cont.innerHTML = h;
  })();

  const labels = Object.keys(meses).sort().map(m => {
    const [y,mo] = m.split('-');
    const nombres = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
    return nombres[parseInt(mo)-1] + ' ' + y;
  });
  const keys = Object.keys(meses).sort();

  // ── COMISIONES POR MES ──
  const desde = document.getElementById('rep-desde')?.value || '';
  const hasta = document.getElementById('rep-hasta')?.value || '';

  let dataComis = RECORDS.filter(r => (r.estado||'').toUpperCase() === 'AVANZA');
  if (desde) dataComis = dataComis.filter(r => r.fecha && r.fecha >= desde);
  if (hasta) dataComis = dataComis.filter(r => r.fecha && r.fecha <= hasta);

  const mesesC = {};
  dataComis.forEach(r => {
    const mes = (r.fecha||'').slice(0,7);
    if (!mes) return;
    const c = CONT_DATA[r.id] || {};
    const val = parseFloat(String(c.comLukaya||'0').replace(/[$,]/g,'')) || 0;
    mesesC[mes] = (mesesC[mes]||0) + val;
  });

  const keysC = Object.keys(mesesC).sort();
  const nombresM = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
  const labelsC = keysC.map(m => { const [y,mo]=m.split('-'); return nombresM[parseInt(mo)-1]+' '+y; });
  const totalComis = dataComis.reduce((s,r) => {
    const c = CONT_DATA[r.id] || {};
    return s + (parseFloat(String(c.comLukaya||'0').replace(/[$,]/g,'')) || 0);
  }, 0);
  const repTotal = document.getElementById('rep-total');
  if (repTotal) repTotal.textContent = 'Total: $'+totalComis.toLocaleString('es-AR',{minimumFractionDigits:2,maximumFractionDigits:2});

  if (window.chartComisiones) window.chartComisiones.destroy();
  window.chartComisiones = new Chart(document.getElementById('chart-comisiones'), {
    type: 'bar',
    data: {
      labels: labelsC,
      datasets: [{
        label: 'Comisiones ($)',
        data: keysC.map(k=>mesesC[k]),
        backgroundColor: '#f59e0b',
        borderRadius: 6
      }]
    },
    options: {
      responsive: true,
      scales: {
        y: { beginAtZero:true, ticks: { callback: v=>'$'+Number(v).toLocaleString('es-AR') } }
      },
      plugins: {
        legend: { display:false },
        tooltip: { callbacks: { label: ctx=>' $'+ctx.raw.toLocaleString('es-AR',{minimumFractionDigits:2}) } }
      }
    }
  });

  if (chartBarras) chartBarras.destroy();
  chartBarras = new Chart(document.getElementById('chart-barras'), {
    type: 'bar',
    data: {
      labels,
      datasets: [
        { label: 'Aprobados',  data: keys.map(k=>meses[k].APROBADO),  backgroundColor: '#059669' },
        { label: 'Rechazados', data: keys.map(k=>meses[k].RECHAZADO), backgroundColor: '#dc2626' },
        { label: 'Avanza',     data: keys.map(k=>meses[k].AVANZA),    backgroundColor: '#7c3aed' },
        { label: 'Liquidados', data: keys.map(k=>meses[k].LIQUIDADO||0), backgroundColor: '#0891b2' }
      ]
    },
    options: {
      responsive: true,
      scales: {
        x: { stacked: false },
        y: { beginAtZero: true, ticks: { stepSize: 1 } }
      },
      plugins: { legend: { position: 'bottom' } }
    }
  });
}

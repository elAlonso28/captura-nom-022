{
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const PERS = ['Ing. Adrián Camacho Escalante', 'Ing. Elizabeth Castillo González', 'Ing. Elvia Yaneth Acosta Olivarría', 'Ing. Jaryela Michelle Ramírez Oleta', 'Ing. Jesús Alonso Robles Ramírez'];
const T = {
  ree: { tab: 'Electrodos', t: 'Reconocimiento inicial de electrodos', f: 'OAL-F-013', uno: 'electrodo' },
  res: { tab: 'Resistencia', t: 'Resistencia de la red de puesta a tierra', f: 'OAL-F-014', uno: 'medición' },
  con: { tab: 'Continuidad', t: 'Evaluación de la continuidad', f: 'OAL-F-015', uno: 'punto' },
  hum: { tab: 'Humedad', t: 'Evaluación de la humedad relativa', f: 'OAL-F-016', uno: 'toma' }
};
const { calc, num, REF } = K022;
const n2 = x => x.toFixed(2), valor = v => v < 1 ? '&lt;1.0' : n2(v);
const hoy = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
const nid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* ---------- Datos: primero en el teléfono, luego en la nube ---------- */
// R[id] = {e: id del estudio (null si es un estudio), d: datos, p: pendiente de subir, x: borrado, r: revisión}
const KEY = 'captura-nom022';
let R = {}, db = null, nube = 'abriendo', fallo = '', localOk = true;
const borr = {}; // registros nuevos todavía sin capturar
try { R = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { localOk = false; }
const local = () => { try { localStorage.setItem(KEY, JSON.stringify(R)); localOk = true; } catch { localOk = false; } };
const ests = () => Object.entries(R).filter(([, r]) => !r.e && !r.x).map(([id, r]) => ({ id, ...r.d })).sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || (b.cre || 0) - (a.cre || 0));
const regs = (e, t) => Object.entries(R).filter(([, r]) => r.e === e && !r.x && (!t || r.d.t === t)).map(([id, r]) => ({ id, ...r.d })).sort(K022.orden);
let tm, subiendo = false;
function tocar(id) {
  if (borr[id]) { R[id] = borr[id]; delete borr[id]; }
  const r = R[id]; r.p = 1; r.r = (r.r || 0) + 1; local(); estado(); clearTimeout(tm); tm = setTimeout(subir, 1000);
}
const borrar = id => { if (R[id]) { R[id].x = 1; tocar(id); if (nube === 'no') { delete R[id]; local(); } } };
async function subir() {
  if (!db || subiendo) return;
  subiendo = true; fallo = '';
  for (const [id, r] of Object.entries(R)) if (r.p) {
    const v = r.r;
    try {
      const doc = db.doc(r.e ? `estudios/${r.e}/hojas/${id}` : `estudios/${id}`);
      await (r.x ? doc.delete() : doc.set(JSON.parse(JSON.stringify(r.d))));
      if (R[id] === r && r.r === v) { if (r.x) delete R[id]; else r.p = 0; }
    } catch (e) {
      fallo = e.code === 'invalid_argument' ? 'Sin permiso para guardar en la nube' : e.code === 'quota_exceeded' ? 'Nube llena: borra estudios viejos' : 'Sin conexión, guardado en el teléfono';
      if (e.code !== 'invalid_argument') break;
    }
  }
  subiendo = false; local(); estado();
  if (Object.values(R).some(r => r.p)) { clearTimeout(tm); tm = setTimeout(subir, fallo ? 15000 : 800); }
}
function estado() {
  const p = Object.values(R).filter(r => r.p).length;
  $('#est').textContent = !localOk && nube !== 'si' ? 'Este navegador no permite guardar. Descarga antes de cerrar.'
    : nube === 'no' ? 'Guardado solo en este teléfono'
    : p ? `${fallo || 'Guardado en el teléfono'} (${p} por subir)`
    : nube === 'abriendo' ? 'Conectando…' : nube === 'tarda' ? 'Sin conexión. Se muestra lo guardado' : 'Todo guardado';
}
const escribiendo = () => !!document.activeElement?.matches('input:not([type=radio]),select,textarea');
function llega(snap, e) {
  const vistos = new Set(); let cambio = false;
  for (const d of snap.docs) {
    vistos.add(d.id); const r = R[d.id];
    if (r?.p) continue;
    const j = JSON.stringify(d.data());
    if (!r || JSON.stringify(r.d) !== j) { R[d.id] = { e, d: JSON.parse(j), p: 0, r: r?.r || 0 }; cambio = true; }
  }
  if (!snap.metadata.fromCache) {
    for (const [id, r] of Object.entries(R)) if (r.e === e && !r.p && !vistos.has(id)) { delete R[id]; cambio = true; }
    nube = 'si';
  }
  estado();
  if (cambio) { local(); if (!escribiendo()) pinta(true); }
}
const subs = {};
function oir(e) {
  if (!db || subs[e || '-']) return;
  subs[e || '-'] = db.collection(e ? `estudios/${e}/hojas` : 'estudios').onSnapshot(s => llega(s, e), () => { delete subs[e || '-']; nube = 'tarda'; estado(); });
}
const oye = () => { const a = ruta()[1]; oir(null); if (a && !borr[a]) oir(a); };
addEventListener('online', subir);

/* ---------- Campos ---------- */
const corto = (k, l, x = '', v = '', m = 1) => `<div class="${m ? 'm' : ''}"><label for="c-${k}">${l}</label><input id="c-${k}" data-k="${k}" value="${esc(v)}" autocomplete="off" ${x}></div>`;
const dec = 'inputmode="decimal"';
const sel = (k, l, ops, v) => `<div><label for="c-${k}">${l}</label><select id="c-${k}" data-k="${k}"><option value="">Elegir…</option>${ops.map(o => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
const seg = (k, l, ops, v) => `<fieldset><legend>${l}</legend><div class="seg">${ops.map((o, i) => `<label><input type="radio" id="c-${k}${i}" name="${k}" data-k="${k}" value="${o}"${o === v ? ' checked' : ''}><span>${o}</span></label>`).join('')}</div></fieldset>`;
const area = (k, l, v) => `<div><label for="c-${k}">${l}</label><textarea id="c-${k}" data-k="${k}">${esc(v)}</textarea></div>`;

let instala = null; // aviso de instalación de Chrome

/* ---------- Vistas ---------- */
const ruta = () => (location.hash.slice(1) || 'inicio').split('-');
function pinta(mismo) {
  const [v, a, b, c] = ruta(), y = scrollY, abierto = $('details')?.open, navx = $('nav')?.scrollLeft;
  oye();
  app.innerHTML = v === 'd' ? datos(a) : v === 'e' ? estudio(a, b) : v === 'h' ? hoja(a, b, c) : inicio();
  if (mismo && abierto && $('details')) $('details').open = true;
  const n = $('nav'); if (n) { n.scrollLeft = navx || 0; const s = n.querySelector('[aria-current]'); if (s) n.scrollLeft = s.offsetLeft - n.clientWidth / 2 + s.offsetWidth / 2; }
  if (v === 'h') c === 'res' ? vivo() : avisos();
  scrollTo(0, mismo ? y : 0);
}
const noesta = () => `<h1>${nube === 'abriendo' ? 'Cargando…' : 'No se encontró'}</h1><p>Si no aparece, puede que se haya borrado o que falte conexión.</p><a class="btn" href="#inicio">Ver estudios</a>`;

function inicio() {
  const l = ests();
  return `<h1>Estudios NOM-022</h1><p class="mut">Electrodos, resistencia, continuidad y humedad relativa</p>
  ${l.length ? `<ul class="lista">${l.map(e => `<li><a href="#e-${e.id}-ree"><span style="grid-column:span 2"><strong>${esc(e.empresa || 'Empresa sin nombre')}</strong><small>${esc([e.ot, e.planta, e.lugar].filter(Boolean).join(' · '))}</small></span><span class="v"><small>${esc(e.fecha)}</small></span></a></li>`).join('')}</ul>`
  : `<div class="vacio"><svg viewBox="0 0 420 190" role="img" aria-label="Medidor conectado a un electrodo enterrado"><rect y="92" width="420" height="98" fill="#8a6a4a"/><rect y="92" width="420" height="10" fill="#92d050"/><g stroke="currentColor" stroke-width="3" fill="none"><path d="M60 78V34H120M230 78Q230 34 180 34M350 78Q340 20 180 26"/></g><rect x="118" y="12" width="64" height="44" rx="5" fill="#2f383b"/><rect x="126" y="19" width="48" height="18" fill="#cfe8b4"/><circle cx="150" cy="46" r="5" fill="#92d050"/><g fill="#e3e6e5"><rect x="54" y="74" width="12" height="100" rx="5"/><rect x="225" y="74" width="10" height="52" rx="4"/><rect x="345" y="74" width="10" height="52" rx="4"/></g></svg><p>Aún no hay estudios. Crea el primero con los datos de la orden de trabajo y después agrega los electrodos.</p></div>`}
  <div class="acts"><button class="pri" data-a="nuevo" type="button">Nuevo estudio</button>${instala ? '<button data-a="instalar" type="button">Instalar en este teléfono</button>' : ''}</div>`;
}
function datos(id) {
  const r = R[id] || borr[id]; if (!r || r.x) return noesta(); const e = r.d;
  return `<h1>Datos generales</h1><p class="mut">Se escriben una vez y pasan a los cuatro formatos.</p><h2>Datos generales de la empresa</h2><div class="g">
  ${corto('ot', 'OT', 'placeholder="KLA-000"', e.ot)}${corto('fecha', 'Fecha', 'type="date"', e.fecha)}${corto('empresa', 'Empresa', '', e.empresa, 0)}${corto('planta', 'Planta', '', e.planta, 0)}${corto('lugar', 'Lugar (ciudad y estado)', '', e.lugar, 0)}
  ${sel('elaboro', 'Elaboró', PERS, e.elaboro)}${sel('reviso', 'Revisó', PERS, e.reviso)}${area('obs', 'Observaciones del reconocimiento (OAL-F-013)', e.obs)}</div>
  <div class="acts"><a class="btn pri" href="#e-${id}-ree" data-a="abrir">Continuar</a>${R[id] ? '<button class="del" type="button" data-a="delest">Borrar estudio</button>' : ''}</div>`;
}
function estudio(id, t) {
  const r = R[id]; if (!r || r.x) return noesta();
  if (!T[t] && t !== 'fin') t = 'ree';
  const e = r.d, l = regs(id, t), nav = [...Object.entries(T).map(([k, x]) => [k, x.tab]), ['fin', 'Resultados']];
  const cuerpo = t === 'fin' ? fin(id) : `<h2>${T[t].t} <span style="white-space:nowrap">(${T[t].f})</span></h2>${l.length ? `<ul class="lista">${l.map(x => fila(id, x)).join('')}</ul>` : '<p>Sin registros en este formato.</p>'}
    <div class="acts"><button class="pri" type="button" data-a="agrega" data-t="${t}">Agregar ${T[t].uno}</button>${l.length ? `<button type="button" data-a="baja" data-t="${t}">Descargar Excel</button>` : ''}</div>`;
  return `<h1>${esc(e.empresa || 'Empresa sin nombre')}</h1><p class="mut">${esc([e.ot, e.planta, e.lugar].filter(Boolean).join(' · '))}</p><a class="btn txt" href="#d-${id}">Editar datos generales</a>
  <nav aria-label="Formatos">${nav.map(([k, n]) => `<a href="#e-${id}-${k}"${k === t ? ' aria-current="page"' : ''}>${n}</a>`).join('')}</nav>${cuerpo}`;
}
function fila(e, x) {
  let v = '';
  if (x.t === 'res') { const k = calc(x); v = k.valor === undefined ? '<small>Incompleta</small>' : `${valor(k.valor)} Ω<small class="${k.crit === 'Cumple' ? 'ok' : 'bad'}">${k.crit || 'Falta tipo'}</small>`; }
  if (x.t === 'con') v = x.existe ? `<span class="${x.existe === 'Sí' ? 'ok' : 'bad'}">${x.existe === 'Sí' ? 'Continuidad' : 'Sin continuidad'}</span>` : '<small>Sin dato</small>';
  if (x.t === 'hum') v = num(x.hr) === null ? '<small>Sin dato</small>' : `${esc(x.hr)} %HR`;
  if (x.t === 'ree') v = `<small>${esc([x.tipo, x.cond].filter(Boolean).join(', '))}</small>`;
  return `<li><a href="#h-${e}-${x.id}-${x.t}"><b>${esc(x.no || '–')}</b><span><strong>${esc(x.ident || x.ubic || 'Sin identificar')}</strong><small>${esc([x.area, x.ident && x.ubic].filter(Boolean).join(' · '))}</small></span><span class="v">${v}</span></a></li>`;
}
function fin(id) {
  const l = regs(id, 'res'), con = regs(id, 'con'), h = regs(id, 'hum').map(x => num(x.hr)).filter(x => x !== null);
  return `<h2>Resistencia por electrodo</h2>${l.length ? l.map(x => {
    const k = calc(x), tope = k.lim ? Math.max(k.lim * 1.3, (k.valor || 0) * 1.02) : 1, ok = k.crit === 'Cumple';
    return `<div class="fila"><div><span><strong>${esc(x.no || '–')}. ${esc(x.ident || 'Sin identificar')}</strong><br><span class="mut">${esc(x.area)}</span></span><b>${k.valor === undefined ? 'Incompleta' : `${valor(k.valor)} ± ${n2(k.U)} Ω`}</b></div>
    ${k.crit ? `<div class="bar" aria-hidden="true"><i class="${ok ? '' : 'x'}" style="width:${Math.max(0, k.valor) / tope * 100}%"></i><u style="left:${k.lim / tope * 100}%"></u></div><span class="mut">Límite máximo permisible: ${k.lim} Ω. <span class="${ok ? 'ok' : 'bad'}">${k.crit}.</span>${k.cumple5 ? '' : ' <span class="bad">No se cumple el criterio de 5%.</span>'}</span>` : ''}</div>`;
  }).join('') : '<p>Aún no hay mediciones de resistencia.</p>'}
  <h2>Continuidad y humedad</h2><div class="res"><div><strong>${con.filter(x => x.existe === 'Sí').length} de ${con.length}</strong>puntos con continuidad</div><div><strong>${h.length ? `${Math.min(...h)} a ${Math.max(...h)}` : '–'}</strong>%HR en ${h.length} tomas</div></div>
  <div class="acts"><button class="pri" type="button" data-a="baja" data-t="ree,res,con,hum"${regs(id).length ? '' : ' disabled'}>Descargar todos los formatos</button></div><p class="mut">Los Excel salen con los nombres, sin firmas.</p>`;
}
function hoja(e, id, t) {
  const r = R[id] || borr[id]; if (!r || r.x || !T[t]) return noesta();
  const x = r.d, els = t === 'ree' ? [] : regs(e, 'ree');
  const toma = els.length ? `<div><label for="toma">Tomar datos de un electrodo</label><select id="toma"><option value="">Elegir…</option>${els.map(q => `<option value="${q.id}">${esc([q.no, q.ubic, q.area].filter(Boolean).join(' · '))}</option>`).join('')}</select></div>` : '';
  const no = corto('no', t === 'ree' || t === 'res' ? 'No. de electrodo' : 'No.', 'inputmode="numeric"', x.no), ar = corto('area', 'Área', 'list="areas"', x.area, 0), id2 = corto('ident', 'Identificación del electrodo o pararrayos', '', x.ident, 0);
  const tipo = seg('tipo', 'Tipo de electrodo', ['RPT', 'Pararrayos'], x.tipo), cond = seg('cond', 'Condición del electrodo', ['Visible', 'Ahogado'], x.cond);
  let f = '';
  if (t === 'ree') f = `<h2>Descripción del electrodo</h2><div class="g">${no}${ar}${corto('ubic', 'Ubicación', '', x.ubic, 0)}${tipo}${cond}${corto('hrm', 'Humedad relativa como medida de control', '', x.hrm, 0)}</div>
    <div id="para"${x.tipo === 'Pararrayos' ? '' : ' hidden'}><h2>Pararrayos</h2><div class="g">${corto('sis', 'Tipo de sistema de pararrayos', '', x.sis, 0)}${corto('alt', 'Altura de terminales aéreas', '', x.alt)}${corto('cob', 'Área de cobertura', '', x.cob)}</div></div>`;
  if (t === 'con') f = `<h2>Punto de continuidad</h2><div class="g">${toma}${no}${ar}${id2}${corto('ubic', 'Ubicación de continuidad (carcasa, maquinaria)', '', x.ubic, 0)}${seg('existe', '¿Existe continuidad detectable?', ['Sí', 'No'], x.existe)}</div>`;
  if (t === 'hum') f = `<h2>Toma de humedad</h2><div class="g">${toma}${no}${corto('hr', 'Lectura [%HR]', dec, x.hr)}${ar}${id2}${corto('ubic', 'Ubicación de la toma', '', x.ubic, 0)}</div>`;
  if (t === 'res') f = `<h2>Datos generales</h2><div class="g">${toma}${corto('fecha', 'Fecha', 'type="date"', x.fecha, 0)}${corto('temp', 'Temperatura ambiental [°C]', dec, x.temp)}${corto('pres', 'Presión ambiental [mmHg]', dec, x.pres)}</div>
    <h2>Instrumentos</h2><div class="g">${sel('ohm', 'Medidor (AEMC 6472, serie 150211UMDV)', ['KLA-AEMC-OH/01'], x.ohm)}${sel('dec', 'Década (AEMC BR07, serie 2616ULPJ)', ['KLA-AEMC-DECA/01'], x.dec)}</div>
    <h2>Electrodo</h2><div class="g">${no}${corto('comp', 'Compensación de cables [Ω]', dec, x.comp)}${id2}${ar}${seg('desc', '¿Se desconectó el electrodo?', ['Sí', 'No'], x.desc)}${tipo}${cond}</div>
    <h2>Lecturas</h2><table class="lec"><thead><tr><th>Ref. [m]</th><th>Distancia real [m]</th><th>Lectura [Ω]</th><th>Error [%]</th></tr></thead><tbody>${REF.map((m, i) => `<tr id="f${i}"><td>${m}</td><td><input id="c-dis${i}" data-k="dis.${i}" ${dec} autocomplete="off" aria-label="Distancia real, ${m} m" value="${esc(x.dis?.[i])}"></td><td><input id="c-lec${i}" data-k="lec.${i}" ${dec} autocomplete="off" aria-label="Lectura a ${m} m" value="${esc(x.lec?.[i])}"></td><td id="er${i}"></td></tr>`).join('')}</tbody></table>
    <button class="txt" type="button" data-a="refe">Usar las distancias de referencia</button>
    <h2>Gráfica de resistencia vs distancia [valores corregidos]</h2><div id="graf"><svg role="img" aria-label="Resistencia eléctrica vs distancia"></svg><div id="tip" hidden></div></div><div id="calc"></div>
    <details><summary>Memoria de incertidumbre (EIM-F-006)</summary><div id="mem"></div></details><h2>Observaciones</h2>${area('obs', 'Irregularidades o notas del punto', x.obs)}`;
  return `<a class="btn txt" href="#e-${e}-${t}">Volver a ${T[t].tab.toLowerCase()}</a><h1 style="margin-top:4px">${T[t].t}</h1><p class="mut">${esc([T[t].f, R[e]?.d.empresa].filter(Boolean).join(' · '))}</p>${f}
  <datalist id="areas">${[...new Set(regs(e).map(q => q.area).filter(Boolean))].map(q => `<option value="${esc(q)}">`).join('')}</datalist><p id="avi" class="bad" role="status"></p>
  <div class="acts"><button class="pri" type="button" data-a="otro">Agregar otro</button><a class="btn" href="#e-${e}-${t}">Terminar</a>${t === 'res' ? '<button type="button" data-a="uno">Descargar Excel</button>' : ''}<button class="del" type="button" data-a="delreg">Borrar</button></div>`;
}

/* ---------- Avisos, cálculo en vivo y gráfica ---------- */
const actual = () => { const [, e, id, t] = ruta(), r = R[id] || borr[id]; return { e, id, t, r, x: r?.d }; };
function avisos(mas = []) {
  const { e, id, t, x } = actual(); if (!x || !$('#avi')) return;
  const a = [...mas], nums = { temp: 'Temperatura', pres: 'Presión', comp: 'Compensación', hr: '%HR' };
  if (x.no && (t === 'ree' || t === 'res') && regs(e, t).some(q => q.id !== id && q.no === x.no)) a.push(`Ya hay otro registro con el No. ${x.no}.`);
  for (const k in nums) if (x[k] && num(x[k]) === null) a.push(`${nums[k]}: escribe solo un número.`);
  if (num(x.hr) !== null && (num(x.hr) < 0 || num(x.hr) > 100)) a.push('La humedad debe estar entre 0 y 100 %HR.');
  if ([...(x.lec || []), ...(x.dis || [])].some(v => v && num(v) === null)) a.push('Hay lecturas o distancias que no son números.');
  $('#avi').textContent = a.join(' ');
}
let pts = [];
function vivo() {
  const { x } = actual(); if (!x || !$('#calc')) return;
  const k = calc(x), m = [], z = k.err.slice(2, 5), min = z.includes(null) ? null : Math.min(...z);
  REF.forEach((_, i) => {
    $('#er' + i).textContent = i === 6 ? '' : k.err[i] === null ? '–' : k.err[i].toFixed(1);
    $('#f' + i).className = min !== null && i >= 2 && i <= 4 && k.err[i] === min ? 'z' : '';
  });
  if (k.cumple5 === false) m.push('No se cumple el criterio de 5% en la zona plana: revisa la medición.');
  if (k.cor.some(v => v !== null && v < 0)) m.push('Hay lecturas menores que la compensación de cables.');
  avisos(m);
  const falta = [k.R.includes(null) && 'las 7 lecturas', k.comp === null && 'la compensación de cables', !x.tipo && 'el tipo de electrodo'].filter(Boolean);
  const c = (v, t, cl = '') => `<div><strong class="${cl}">${v}</strong>${t}</div>`;
  $('#calc').innerHTML = `<div class="res">${c(k.valor === undefined ? '–' : valor(k.valor) + ' Ω', 'Valor obtenido')}${c(k.U === undefined ? '–' : '± ' + n2(k.U) + ' Ω', 'Incertidumbre expandida')}${c(k.cumple5 === undefined ? '–' : k.cumple5 ? 'Sí' : 'No', '¿Cumple criterio de 5%?', k.cumple5 === false ? 'bad' : '')}${c(k.crit || '–', k.lim ? `Límite máximo: ${k.lim} Ω` : 'Criterio de aceptación', k.crit === 'Cumple' ? 'ok' : k.crit ? 'bad' : '')}</div>${falta.length ? `<p class="mut">Para el resultado falta: ${falta.join(', ')}.</p>` : ''}`;
  $('#mem').innerHTML = k.u ? `<p class="mut">Lectura ${n2(k.lectura)} Ω menos compensación ${k.comp} Ω = ${n2(k.valor)} Ω</p><table><thead><tr><th>Fuente</th><th>U [Ω]</th><th>u (k=1) [Ω]</th><th>Aporte</th></tr></thead><tbody>${K022.FUENTES.map((n, i) => `<tr><td style="text-align:left;font-size:14px">${n}</td><td>${k.Ui[i].toFixed(4)}</td><td>${k.u[i].toFixed(4)}</td><td>${(k.pct[i] * 100).toFixed(1)}%</td></tr>`).join('')}</tbody></table><p class="mut">Suma u² = ${k.suma.toPrecision(4)} Ω². Combinada = ${k.uc.toFixed(4)} Ω. Expandida (k=2) = ${n2(k.U)} Ω.</p>` : '<p class="mut">Aparece al completar las 7 lecturas y la compensación.</p>';
  grafica(k);
}
const paso = (r, n) => { const p = 10 ** Math.floor(Math.log10(r / n)), f = +(r / n / p).toFixed(6); return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * p; };
function grafica(k) {
  const svg = $('#graf svg'); $('#tip').hidden = true;
  const W = svg.clientWidth || 340, H = 270, L = 62, Ri = 14, To = 34, B = 46;
  const d = k.D.map((x, i) => [x, k.cor[i]]).filter(p => p[0] !== null && p[1] !== null), xs = d.map(p => p[0]), ys = d.map(p => p[1]);
  // Ejes como los automáticos de Excel: desde 0 salvo que las lecturas sean casi iguales
  const hi = d.length ? Math.max(...ys) : 1, lo = d.length ? Math.min(...ys) : 0, dif = hi - lo;
  const low = lo < 0 ? lo * 1.05 : dif > 0 && dif / hi <= 1 / 6 ? lo - dif / 2 : 0, top = hi > 0 ? hi + (hi - low) * .05 : low < 0 ? 0 : 1;
  const sy = paso(top - low, 6), y0 = Math.floor(low / sy + 1e-9) * sy, y1 = Math.ceil(top / sy - 1e-9) * sy;
  const xm = d.length ? Math.max(...xs) : 19, xn = d.length ? Math.min(0, ...xs) : 0, sx = paso(Math.max(xm - xn, 1), 7), x0 = Math.floor(xn / sx) * sx, x1 = (Math.floor(xm / sx + 1e-9) + 1) * sx;
  const X = v => L + (v - x0) / (x1 - x0) * (W - L - Ri), Y = v => H - B - (v - y0) / (y1 - y0) * (H - To - B), dd = Math.max(2, -Math.floor(Math.log10(sy) + 1e-9));
  let g = `<text x="${W / 2}" y="17" text-anchor="middle" style="font-weight:700">Resistencia eléctrica vs distancia</text>`;
  for (let i = 0, n = Math.round((y1 - y0) / sy); i <= n; i++) { const v = y0 + i * sy; g += `<path d="M${L} ${Y(v)}H${W - Ri}" stroke="var(--line)"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${v.toFixed(dd)}</text>`; }
  for (let i = 0, n = Math.round((x1 - x0) / sx); i <= n; i++) { const v = x0 + i * sx; g += `<path d="M${X(v)} ${To}V${H - B}" stroke="var(--line)"/><text x="${X(v)}" y="${H - B + 17}" text-anchor="middle">${+v.toFixed(2)}</text>`; }
  g += `<text x="${(L + W - Ri) / 2}" y="${H - 8}" text-anchor="middle">Distancia [m]</text><text transform="translate(13 ${(To + H - B) / 2}) rotate(-90)" text-anchor="middle">Resistencia [Ω]</text>`;
  pts = d.map(p => ({ x: X(p[0]), y: Y(p[1]), d: p }));
  if (pts.length > 1) {
    let q = `M${pts[0].x} ${pts[0].y}`;
    for (let i = 0; i < pts.length - 1; i++) { const a = pts[i - 1] || pts[i], b = pts[i], c = pts[i + 1], e = pts[i + 2] || c; q += `C${b.x + (c.x - a.x) / 6} ${b.y + (c.y - a.y) / 6} ${c.x - (e.x - b.x) / 6} ${c.y - (e.y - b.y) / 6} ${c.x} ${c.y}`; }
    g += `<path d="${q}" fill="none" stroke="var(--curve)" stroke-width="2.5" stroke-linecap="round"/>`;
  }
  g += pts.map(p => `<path d="M${p.x} ${p.y - 6}l6 6-6 6-6-6z" fill="var(--curve)" stroke="var(--bg)"/>`).join('');
  if (!d.length) g += `<text x="${(L + W - Ri) / 2}" y="${(To + H - B) / 2}" text-anchor="middle" style="paint-order:stroke;stroke:var(--bg);stroke-width:8px">${k.comp === null && k.R.some(v => v !== null) ? 'Falta la compensación de cables' : 'Escribe distancias y lecturas'}</text>`;
  svg.innerHTML = g;
}
const toca = ev => {
  const tip = $('#tip'), s = ev.target.closest?.('#graf svg'); if (!tip) return;
  if (!s || !pts.length) { tip.hidden = true; return; }
  const b = s.getBoundingClientRect(), x = ev.clientX - b.left, p = pts.reduce((a, q) => Math.abs(q.x - x) < Math.abs(a.x - x) ? q : a);
  tip.textContent = `${p.d[0]} m: ${n2(p.d[1])} Ω`; tip.hidden = false;
  tip.style.left = Math.min(Math.max(p.x + 4, 62), b.width - 54) + 'px'; tip.style.top = p.y + 8 + 'px';
};
addEventListener('pointermove', toca); addEventListener('pointerdown', toca);
let an = innerWidth; addEventListener('resize', () => { if (innerWidth !== an) { an = innerWidth; if ($('#graf')) vivo(); } });

/* ---------- Acciones ---------- */
let tt; const toast = m => { const t = $('#toast'); t.textContent = m; t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, 4500); };
const pregunta = (q, si) => new Promise(ok => { const d = $('#dlg'); let v = false; $('#dq').textContent = q; $('#dsi').textContent = si; $('#dsi').onclick = () => { v = true; d.close(); }; $('#dno').onclick = () => d.close(); d.onclose = () => ok(v); d.showModal(); });
function nuevo(e, t, base = {}) {
  const id = nid(), d = { t, cre: Date.now(), ...base };
  if (t === 'ree' || t === 'res') d.no = String(Math.max(0, ...regs(e, t).map(x => num(x.no) || 0)) + 1);
  if (t === 'res') Object.assign(d, { fecha: R[e]?.d.fecha || hoy(), ohm: 'KLA-AEMC-OH/01', dec: 'KLA-AEMC-DECA/01', lec: Array(7).fill(''), dis: Array(7).fill('') });
  borr[id] = { e, d }; location.hash = `h-${e}-${id}-${t}`;
}
let plant; const plantillas = () => plant ||= fetch('plantillas.json').then(r => { if (!r.ok) throw Error(); return r.json(); }).catch(e => { plant = null; throw e; });
async function bajar(e, lista, tipos) {
  toast('Preparando Excel…');
  try {
    const P = await plantillas(), hs = K022.hojas(R[e].d, lista, tipos); let nombre, data;
    if (hs.length === 1) { nombre = hs[0].archivo; data = await K022.libro(hs[0], P); }
    else {
      const z = new JSZip(); for (const h of hs) z.file(h.archivo, await K022.libro(h, P));
      nombre = `${(R[e].d.ot || R[e].d.empresa || 'Estudio').replace(/[\\/:*?"<>|]+/g, '-')} ${tipos.length === 1 ? T[tipos[0]].f : 'NOM-022'}.zip`; data = await z.generateAsync({ type: 'uint8array' });
    }
    if (window.claude?.use) {
      const dl = await window.claude.use('downloads'); if (!dl) return toast('Esta vista no permite descargas. Abre la app en el navegador.');
      await dl.save({ filename: nombre, data });
    } else { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data])); a.download = nombre; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); }
    toast(`Listo: ${nombre}`);
  } catch (x) {
    toast(x?.code === 'declined' ? 'Descarga cancelada.' : x?.code === 'host_unavailable' ? 'La app de Claude no puede guardar aquí. Abre el enlace en Chrome o Safari.' : 'No se pudo preparar el Excel. Revisa la conexión e intenta de nuevo.');
  }
}
app.addEventListener('click', async ev => {
  const b = ev.target.closest('[data-a]'); if (!b) return;
  const a = b.dataset.a, [, e, id, t] = ruta();
  if (a === 'nuevo') { const n = nid(); borr[n] = { e: null, d: { cre: Date.now(), fecha: hoy(), ot: '', empresa: '', planta: '', lugar: '' } }; location.hash = `d-${n}`; }
  if (a === 'abrir' && !R[e]) { ev.preventDefault(); toast('Escribe al menos la OT o la empresa.'); $('#c-ot').focus(); }
  if (a === 'instalar' && instala) { const i = instala; instala = null; await i.prompt(); pinta(true); }
  if (a === 'agrega') nuevo(e, b.dataset.t);
  if (a === 'baja') bajar(e, regs(e), b.dataset.t.split(','));
  if (a === 'otro' || a === 'uno') {
    if (!R[id]) return toast('Este registro aún está vacío.'); const x = R[id].d;
    if (a === 'uno') bajar(e, [{ id, ...x }], ['res']);
    else nuevo(e, t, t === 'con' ? { no: x.no, area: x.area, ident: x.ident } : t === 'res' ? {} : { area: x.area });
  }
  if (a === 'refe') { REF.forEach((m, i) => $('#c-dis' + i).value = m); actual().x.dis = REF.map(String); tocar(id); vivo(); }
  if (a === 'delreg') { if (R[id]) { if (!await pregunta('¿Borrar este registro? No se puede recuperar.', 'Borrar registro')) return; borrar(id); } delete borr[id]; location.hash = `e-${e}-${t}`; }
  if (a === 'delest') { const l = regs(e); if (!await pregunta(`¿Borrar el estudio y sus ${l.length} registros? No se puede recuperar.`, 'Borrar estudio')) return; l.forEach(x => borrar(x.id)); borrar(e); location.hash = 'inicio'; }
});
app.addEventListener('input', ev => {
  const el = ev.target, k = el.dataset.k, [v, a, b, t] = ruta(), id = v === 'd' ? a : b, r = R[id] || borr[id]; if (!r) return;
  if (el.id === 'toma') {
    const q = R[el.value]?.d; if (!q) return;
    Object.assign(r.d, { no: q.no || '', area: q.area || '', ident: q.ubic || '' }, t === 'res' && { tipo: q.tipo || '', cond: q.cond || '' });
    tocar(id); el.blur(); pinta(true); return toast('Datos del electrodo copiados. Revisa la identificación.');
  }
  if (!k) return;
  const [c, i] = k.split('.'); if (i) (r.d[c] ||= Array(7).fill(''))[i] = el.value.trim(); else r.d[c] = el.value;
  tocar(id);
  if (k === 'tipo' && $('#para')) $('#para').hidden = el.value !== 'Pararrayos';
  if (v === 'h') t === 'res' ? vivo() : avisos();
});
app.addEventListener('keydown', ev => { // Enter baja por la columna de distancias o lecturas
  const m = ev.key === 'Enter' && /^c-(dis|lec)(\d)$/.exec(ev.target.id); if (m) { ev.preventDefault(); $(`#c-${m[1]}${+m[2] + 1}`)?.focus(); }
});
addEventListener('hashchange', () => pinta());

/* ---------- App instalada: sin internet y con almacenamiento protegido ---------- */
if (!window.claude?.use && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
  addEventListener('beforeinstallprompt', ev => { ev.preventDefault(); instala = ev; if (ruta()[0] === 'inicio') pinta(true); });
  addEventListener('appinstalled', () => { instala = null; navigator.storage?.persist?.(); toast('App instalada. Ábrela desde el icono NOM-022.'); });
  if (matchMedia('(display-mode: standalone)').matches) navigator.storage?.persist?.();
}

/* ---------- Arranque ---------- */
const arranca = s => {
  for (const [id, r] of Object.entries(s?.R || {})) if (!R[id] || (r.r || 0) >= (R[id].r || 0)) R[id] = r;
  Object.assign(borr, s?.borr); if (s?.h && s.h !== location.hash) location.hash = s.h;
  pinta(); estado(); plantillas().catch(() => {});
  if (!window.claude?.use) { nube = 'no'; return estado(); }
  const lento = setTimeout(() => { if (nube === 'abriendo') { nube = 'tarda'; estado(); } }, 12000);
  window.claude.use('db').then(x => { if (!x) { clearTimeout(lento); nube = 'no'; return estado(); } db = x; oye(); subir(); });
};
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ h: location.hash, borr, R: Object.fromEntries(Object.entries(R).filter(([, r]) => r.p)) }));
hot?.ready ? hot.ready(arranca) : arranca(hot?.data);
}

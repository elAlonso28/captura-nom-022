/* Cálculos y llenado de formatos. Réplica de las fórmulas de OAL-F-014 Rev. 2 y EIM-F-006 Rev. 1. */
const K022 = (() => {
  const COL = ['S', 'V', 'Y', 'AB', 'AE', 'AH', 'AK'], REF = [1, 4, 7, 10, 13, 16, 19];
  const FUENTES = ['Medidor de resistencias', 'Década de resistencias', 'Resolución del instrumento', 'Repetibilidad de lecturas', 'Reproducibilidad'];
  const num = v => {
    const s = String(v ?? '').trim().replace(',', '.');
    return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
  };
  // REDONDEAR de Excel: 15 cifras significativas, mitades lejos de cero
  const red = (x, d) => {
    const a = Number(Math.abs(x).toPrecision(15));
    return Math.sign(x) * Number(Math.round(Number(a.toFixed(12) + 'e' + d)) + 'e-' + d);
  };
  const limpio = x => Number(x.toPrecision(15));

  function calc(d) {
    const R = REF.map((_, i) => num(d.lec?.[i])), D = REF.map((_, i) => num(d.dis?.[i])), comp = num(d.comp);
    const err = REF.slice(0, 6).map((_, i) => R[i] === null || R[i + 1] === null || R[i] === 0 ? null : red(Math.abs((R[i + 1] - R[i]) / R[i] * 100), 1));
    const cor = R.map(r => r === null || comp === null ? null : limpio(r - comp));
    const o = { R, D, comp, err, cor, lim: d.tipo === 'RPT' ? 25 : d.tipo === 'Pararrayos' ? 10 : null };
    if (R.includes(null) || err.includes(null)) return o;
    const zona = err.slice(2, 5), min = Math.min(...zona);
    o.cumple5 = min <= 5;
    o.sel = 2 + zona.indexOf(min);
    o.lectura = R[o.sel];
    const tres = R.slice(2, 5), m = (tres[0] + tres[1] + tres[2]) / 3;
    const sd = Math.sqrt(tres.reduce((s, x) => s + (x - m) ** 2, 0) / 2);
    o.rep = sd / Math.sqrt(3);
    if (comp === null) return o;
    const v = o.valor = limpio(o.lectura - comp);
    o.Ui = [0.42 * v / 100, 0.01 * v / 100, v < 10 ? 0.01 : v < 100 ? 0.1 : 1, o.rep, 0.03082];
    o.div = [2, 2, Math.sqrt(12), 1, 1];
    o.u = o.Ui.map((x, i) => x / o.div[i]);
    o.u2 = o.u.map(x => x * x);
    o.suma = o.u2.reduce((a, b) => a + b, 0);
    o.uc = Math.sqrt(o.suma);
    o.U = red(o.uc * 2, 2);
    o.pct = o.u2.map(x => x / o.suma);
    o.rep_txt = v < 1 ? '<1.0' : v;
    if (o.lim !== null) o.crit = v < 1 ? 'Cumple' : v + o.U > o.lim ? 'No cumple' : 'Cumple';
    return o;
  }

  const serie = f => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(f || ''); return m ? Date.UTC(+m[1], m[2] - 1, +m[3]) / 864e5 + 25569 : ''; };
  const nt = v => num(v) ?? (v || '');           // número si lo es; si no, texto
  const orden = (a, b) => (num(a.no) ?? 1e9) - (num(b.no) ?? 1e9) || String(a.no || '').localeCompare(String(b.no || '')) || (a.cre || 0) - (b.cre || 0);
  const paginas = (l, n) => { const r = []; for (let i = 0; i < l.length; i += n) r.push(l.slice(i, i + n)); return r; };

  // Celdas por formato -> [{archivo, plantilla, celdas}]
  function hojas(e, regs, tipos) {
    const out = [], base = (e.ot || e.empresa || 'Estudio').trim();
    const por = t => regs.filter(r => r.t === t).sort(orden);
    const add = (tpl, sufijo, c) => out.push({ archivo: `${base} OAL-F-${tpl}${sufijo}.xlsx`.replace(/[\\/:*?"<>|]+/g, '-'), tpl, c });
    if (tipos.includes('ree')) paginas(por('ree'), 9).forEach((pg, i, t) => {
      const c = { B5: e.empresa, B6: e.planta, B7: e.lugar, I5: i + 1, I6: serie(e.fecha), I7: e.ot, C19: e.obs, A21: e.elaboro, H21: e.reviso };
      pg.forEach((r, j) => { const n = 10 + j; Object.assign(c, { ['A' + n]: nt(r.no), ['B' + n]: r.area, ['D' + n]: r.ubic, ['E' + n]: r.tipo === 'RPT' ? 'Red de Puesta a Tierra (RPT)' : r.tipo === 'Pararrayos' ? 'Pararrayos (P)' : '', ['F' + n]: r.cond, ['G' + n]: r.hrm, ['H' + n]: r.sis, ['I' + n]: r.alt, ['J' + n]: r.cob }); });
      add('013', t.length > 1 ? ` hoja ${i + 1}` : '', c);
    });
    if (tipos.includes('res')) por('res').forEach((r, i) => {
      const k = calc(r);
      const c = { G8: serie(r.fecha || e.fecha), Q8: e.ot, Z8: nt(r.temp), AI8: nt(r.pres), E10: e.empresa, Z13: r.ohm, Z16: r.dec, G19: nt(r.no), V19: r.ident, AJ19: k.comp ?? '', I21: r.area, G23: r.desc, G25: r.tipo, G27: r.cond, G45: r.obs, A50: e.elaboro, Y50: e.reviso };
      COL.forEach((L, j) => { c[L + 25] = k.D[j] ?? ''; c[L + 27] = k.R[j] ?? ''; });
      // Valores ya calculados de las fórmulas (para vistas previas que no recalculan)
      const f = { F13: r.ohm && 'AEMC', P13: r.ohm && '6472', AJ13: r.ohm && '150211UMDV', F16: r.dec && 'AEMC', P16: r.dec && 'BR07', AJ16: r.dec && '2616ULPJ', G29: k.cumple5 === undefined ? '' : k.cumple5 ? 'Sí' : 'No', AT8: k.lectura, BE8: k.comp, BP8: k.valor, AW32: k.suma, AW34: k.uc, AW36: k.uc && k.uc * 2, AW38: k.U, AN46: nt(r.no), AQ46: r.area, AX46: r.ident, BE46: k.rep_txt, BN46: k.U, BS46: k.lim, BZ46: k.crit };
      COL.slice(0, 6).forEach((L, j) => f[L + 29] = k.err[j]);
      'KLMNOPQ'.split('').forEach((L, j) => { f[L + 72] = k.D[j]; f[L + 73] = k.cor[j]; });
      if (k.u) [13, 17, 21, 25, 29].forEach((n, j) => { if (n < 29) f['AT' + n] = k.Ui[j]; f['BF' + n] = f['BR' + n] = k.u[j]; f['BX' + n] = k.u2[j]; f['BQ' + (33 + 2 * j)] = k.pct[j]; });
      add('014', ` electrodo ${r.no || 's-n ' + (i + 1)}`, c);
      Object.assign(out[out.length - 1], { f, xy: k.D.map((x, j) => [x, k.cor[j]]) });
    });
    for (const [t, tpl] of [['con', '015'], ['hum', '016']]) if (tipos.includes(t)) paginas(por(t), 13).forEach((pg, i, all) => {
      const c = { H8: serie(e.fecha), U8: e.ot, AF8: i + 1, AK8: all.length, H9: e.empresa, H11: e.planta, AB11: e.lugar, C45: e.elaboro, [t === 'con' ? 'X45' : 'Y45']: e.reviso };
      pg.forEach((r, j) => { const n = 16 + 2 * j; Object.assign(c, { ['A' + n]: nt(r.no), ['D' + n]: r.area, ['K' + n]: r.ident, ['S' + n]: r.ubic, ['AG' + n]: t === 'con' ? r.existe : nt(r.hr) }); });
      add(tpl, all.length > 1 ? ` hoja ${i + 1}` : '', c);
    });
    // nombres repetidos
    const v = {}; out.forEach(h => { const n = v[h.archivo] = (v[h.archivo] || 0) + 1; if (n > 1) h.archivo = h.archivo.replace(/\.xlsx$/, ` (${n}).xlsx`); });
    return out;
  }

  const xml = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  async function libro(h, plantillas) {
    const z = new JSZip(), p = plantillas[h.tpl];
    let s = p['xl/worksheets/sheet2.xml'];
    s = s.replace(/<c r="([A-Z]+\d+)"([^>]*?)(\/>|>(.*?)<\/c>)/gs, (todo, ref, at, _, dentro) => {
      const est = (/ s="\d+"/.exec(at) || [''])[0];
      if (ref in h.c) {
        const v = h.c[ref];
        if (v === '' || v === null || v === undefined) return `<c r="${ref}"${est}/>`;
        return typeof v === 'number' ? `<c r="${ref}"${est}><v>${v}</v></c>` : `<c r="${ref}"${est} t="inlineStr"><is><t xml:space="preserve">${xml(v)}</t></is></c>`;
      }
      if (h.f && ref in h.f && dentro) {
        const v = h.f[ref], fx = (/<f[^>]*>.*?<\/f>/s.exec(dentro) || [''])[0];
        return typeof v === 'number' ? `<c r="${ref}"${est}>${fx}<v>${v}</v></c>` : `<c r="${ref}"${est} t="str">${fx}<v>${xml(v ?? '')}</v></c>`;
      }
      return todo;
    });
    for (const [n, v] of Object.entries(p)) {
      if (v.b64) { z.file(n, v.b64, { base64: true }); continue; }
      let t = n === 'xl/worksheets/sheet2.xml' ? s : v;
      if (n === 'xl/charts/chart1.xml' && h.xy) {
        const cache = (i, fmt) => `<c:numCache><c:formatCode>${fmt}</c:formatCode><c:ptCount val="7"/>${h.xy.map((q, j) => q[i] === null ? '' : `<c:pt idx="${j}"><c:v>${q[i]}</c:v></c:pt>`).join('')}</c:numCache>`;
        t = t.replace(/(<c:xVal><c:numRef><c:f>.*?<\/c:f>)(<c:numCache>.*?<\/c:numCache>)?/s, (_, a) => a + cache(0, 'General'))
             .replace(/(<c:yVal><c:numRef><c:f>.*?<\/c:f>)(<c:numCache>.*?<\/c:numCache>)?/s, (_, a) => a + cache(1, '0.00'));
      }
      z.file(n, t);
    }
    return z.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }
  return { calc, hojas, libro, num, orden, REF, FUENTES };
})();
if (typeof module !== 'undefined') module.exports = K022;

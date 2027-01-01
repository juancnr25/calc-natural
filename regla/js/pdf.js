/* Escribe un PDF A4 sin librerías: Helvetica estándar, fotos en JPEG y croquis como trazos.
   Lo usan igual el APK y la versión web. */
const ANCHOS = [
  [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584,350,556,350,222,556,333,1000,556,556,333,1000,667,333,1000,350,611,350,350,222,222,333,333,350,556,1000,333,1000,500,333,944,350,500,667,278,333,556,556,556,556,260,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,537,333,333,333,365,556,834,834,834,611,667,667,667,667,667,667,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,500,556,556,556,556,278,278,278,278,556,556,556,556,556,556,556,549,611,556,556,556,556,500,556,500],
  [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584,350,556,350,278,556,500,1000,556,556,333,1000,667,333,1000,350,611,350,350,278,278,500,500,350,556,1000,333,1000,556,333,944,350,500,667,278,333,556,556,556,556,280,556,333,737,370,556,584,333,737,552,400,549,333,333,333,576,556,333,333,333,365,556,834,834,834,611,722,722,722,722,722,722,1000,722,667,667,667,667,278,278,278,278,722,722,778,778,778,778,778,584,778,722,722,722,722,667,667,611,556,556,556,556,556,556,889,556,556,556,556,556,278,278,278,278,611,611,611,611,611,611,611,549,611,611,611,611,611,556,611,556]
];
const ALTO = 841.89, ANCHO = 595.28, M = 56, UTIL = ANCHO - 2 * M;
const ESPECIAL = { '€': 128, '‚': 130, '„': 132, '…': 133, '‘': 145, '’': 146, '“': 147, '”': 148, '•': 149, '–': 150, '—': 151, '™': 153 };
const COLOR = { 'No cumple': '#B42318', 'No concluyente': '#8A4B00' };
const CAMBIOS = { '≥': '>=', '≤': '<=', '≈': 'aprox.', '−': '-', '→': '-', '\u00a0': ' ', '\u202f': ' ', '″': '"', '′': "'" };

/** Texto a códigos WinAnsi; lo que la fuente no tiene sale como "?". */
const codigos = (t) => [...String(t).normalize('NFC')].flatMap((c) => [...(CAMBIOS[c] ?? c)]).map((c) => { const k = c.codePointAt(0); return ESPECIAL[c] ?? (k >= 32 && k < 127 || k > 160 && k < 256 ? k : 63); });
const medir = (t, tam, negrita) => codigos(t).reduce((a, k) => a + ANCHOS[negrita ? 1 : 0][k - 32], 0) * tam / 1000;
const literal = (t) => '(' + codigos(t).map((k) => (k === 40 || k === 41 || k === 92 ? '\\' + String.fromCharCode(k) : k < 127 ? String.fromCharCode(k) : '\\' + k.toString(8))).join('') + ')';
const f = (x) => (Math.round(x * 100) / 100).toString();
const rgb = (h) => [1, 3, 5].map((i) => f(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ');

function partir(t, ancho, tam, negrita) {
  const r = [];
  let l = '';
  for (let p of String(t).split(/\s+/).filter(Boolean)) {
    while (medir(p, tam, negrita) > ancho) { // una palabra más larga que la columna se corta
      let n = p.length;
      while (n > 1 && medir(p.slice(0, n), tam, negrita) > ancho) n--;
      if (l) { r.push(l); l = ''; }
      r.push(p.slice(0, n)); p = p.slice(n);
    }
    const c = l ? l + ' ' + p : p;
    if (l && medir(c, tam, negrita) > ancho) { r.push(l); l = p; } else l = c;
  }
  if (l) r.push(l);
  return r.length ? r : [''];
}

const ESTILO = { // croquis en tinta sobre papel
  'cq-forma': { s: '#111111', w: 1.1 }, 'cq-ext': { s: '#8A9499', w: 0.5 }, 'cq-cota': { s: '#0E7490', w: 0.7 }, 'cq-aux': { s: '#6B7479', w: 0.6 }, 'cq-guia': { s: '#6B7479', w: 0.5, d: 3 },
  'cq-num': { c: '#0E7490', t: 13.5 }, 'cq-area': { c: '#111111', t: 16 }, 'cq-numaux': { c: '#6B7479', t: 12 }
};

/** bloques: los de redaccion.js, con cada ['registro', { foto:{bytes,w,h}|null, croquis:svg }, pie]. pieDePagina: texto corto. */
export function crearPDF(bloques, { titulo, autor, pieDePagina }) {
  const paginas = [], imagenes = [];
  let g, y;
  const pagina = () => { g = []; paginas.push(g); y = ALTO - M; };
  const cabe = (h) => { if (y - h < M + 14) pagina(); };
  const texto = (t, x, yy, tam, { negrita = false, color = '#111111' } = {}) => g.push(`BT /F${negrita ? 2 : 1} ${tam} Tf ${rgb(color)} rg ${f(x)} ${f(yy)} Td ${literal(t)} Tj ET`);
  const linea = (x1, y1, x2, y2, w = 0.5, c = '#C9CFD2') => g.push(`${rgb(c)} RG ${w} w ${f(x1)} ${f(y1)} m ${f(x2)} ${f(y2)} l S`);
  const parrafo = (t, { tam = 10.5, x = M, ancho = UTIL, negrita, color, alto = 1.42, despues = 6 } = {}) => {
    for (const l of partir(t, ancho, tam, negrita)) { cabe(tam * alto); y -= tam * alto; texto(l, x, y + tam * 0.28, tam, { negrita, color }); }
    y -= despues;
  };

  function croquis(svg, x, arriba, ancho) {
    const [, , vw, vh] = /viewBox="([^"]+)"/.exec(svg)[1].split(' ').map(Number), e = ancho / vw;
    g.push(`q ${f(e)} 0 0 ${f(-e)} ${f(x)} ${f(arriba)} cm`);
    for (const m of svg.matchAll(/<(path|text|circle) ([^>]*?)\/?>(?:([^<]*)<\/text>)?/g)) {
      const a = Object.fromEntries([...m[2].matchAll(/([\w-]+)="([^"]*)"/g)].map((q) => [q[1], q[2]])), k = a.class.split(' ');
      if (m[1] === 'path') {
        const s = Object.assign({}, ...k.map((c) => ESTILO[c] || {})), w = k.includes('cq-remate') ? 1.6 : s.w;
        let px = 0, py = 0, d = '';
        for (const [, o, n] of a.d.matchAll(/([MLHVlhvZ])([^MLHVlhvZ]*)/g)) {
          const v = (n.match(/-?[\d.]+/g) || []).map(Number);
          if (o === 'Z') { d += 'h '; continue; }
          if (o === 'M' || o === 'L') [px, py] = v; else if (o === 'H') px = v[0]; else if (o === 'V') py = v[0]; else if (o === 'l') { px += v[0]; py += v[1]; }
          d += `${f(px)} ${f(py)} ${o === 'M' ? 'm' : 'l'} `;
        }
        g.push(`${rgb(s.s)} RG ${f(w / e)} w [${s.d ? f(s.d / e) : ''}] 0 d ${k.includes('cq-llena') ? rgb('#E6F4F7') + ' rg ' + d + 'B' : d + 'S'}`);
      } else if (m[1] === 'circle') {
        const r = 2.2 / e, c = r * 0.5523, X = +a.cx, Y = +a.cy;
        g.push(`${rgb('#111111')} rg ${f(X + r)} ${f(Y)} m ${f(X + r)} ${f(Y + c)} ${f(X + c)} ${f(Y + r)} ${f(X)} ${f(Y + r)} c ${f(X - c)} ${f(Y + r)} ${f(X - r)} ${f(Y + c)} ${f(X - r)} ${f(Y)} c ${f(X - r)} ${f(Y - c)} ${f(X - c)} ${f(Y - r)} ${f(X)} ${f(Y - r)} c ${f(X + c)} ${f(Y - r)} ${f(X + r)} ${f(Y - c)} ${f(X + r)} ${f(Y)} c f`);
      } else {
        const s = Object.assign({}, ...k.map((c) => ESTILO[c] || {})), t = m[3].replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
        const gr = a.transform ? parseFloat(a.transform.slice(7)) * Math.PI / 180 : 0, co = Math.cos(gr), se = Math.sin(gr), w = medir(t, s.t, true);
        const dx = -w / 2, dy = s.t * 0.35, tx = +a.x + co * dx - se * dy, ty = +a.y + se * dx + co * dy;
        const pon = (modo) => `BT /F2 ${s.t} Tf ${modo} ${f(co)} ${f(se)} ${f(se)} ${f(-co)} ${f(tx)} ${f(ty)} Tm ${literal(t)} Tj ET`;
        g.push(`[] 0 d 1 1 1 RG 6 w 1 j ${pon('1 Tr')} ${rgb(s.c)} rg ${pon('0 Tr')}`);
      }
    }
    g.push('Q');
    return vh * e;
  }

  const medidas = (r) => {
    const af = r.foto ? Math.min(210, 268 * r.foto.w / r.foto.h) : 0, hf = r.foto ? af * r.foto.h / r.foto.w : 0, ac = r.foto ? UTIL - af - 20 : 330;
    const [, , vw, vh] = /viewBox="([^"]+)"/.exec(r.croquis)[1].split(' ').map(Number), hc = ac * vh / vw;
    return { af, hf, ac, hc, h: Math.max(hf, hc) };
  };
  pagina();
  const hacer = {
    titulo(t) { parrafo(t, { tam: 20, negrita: true, alto: 1.22, despues: 8 }); g.push(`${rgb('#F59E0B')} rg ${M} ${f(y)} 48 3 re f`); y -= 12; },
    pares(l) {
      const a = Math.min(130, Math.max(...l.map((x) => medir(x[0], 10, false))) + 18);
      for (const [k, v] of l) { const r = partir(v, UTIL - a, 10); cabe(r.length * 14.5); texto(k, M, y - 11, 10, { color: '#5B656A' }); for (const q of r) { y -= 14.5; texto(q, M + a, y + 3.5, 10); } }
      y -= 6;
    },
    h(t) { cabe(62); y -= 10; parrafo(t, { tam: 13, negrita: true, despues: 3 }); },
    p(t) { parrafo(t); },
    lista(l) { for (const t of l) { cabe(15); texto('•', M + 4, y - 10.5 * 1.14, 10.5); parrafo(t, { x: M + 18, ancho: UTIL - 18, despues: 3 }); } y -= 3; },
    tabla(cab, filas) {
      const n = cab.length, W = (n === 3 ? [0.44, 0.34, 0.22] : [0.27, 0.25, 0.14, 0.17, 0.17]).map((x) => x * UTIL), tam = 9.5, X = W.map((_, i) => M + W.slice(0, i).reduce((a, b) => a + b, 0));
      let nombre = '';
      const fila = (c, neg) => {
        nombre = neg ? nombre : c[0] || nombre;
        const t = c.map((x, i) => partir(x, W[i] - 8, tam, neg)); const h = Math.max(...t.map((x) => x.length)) * 12.5 + 7;
        if (y - h < M + 14) { pagina(); if (!neg) fila(cab, true); if (!c[0]) { fila([nombre, ...c.slice(1)], false); return; } }
        t.forEach((ls, i) => ls.forEach((l, k) => texto(l, X[i], y - 12 - k * 12.5, tam, { negrita: neg || (n === 5 && i === 4), color: neg ? '#5B656A' : i === 4 ? COLOR[c[4]] || '#111111' : '#111111' })));
        y -= h; linea(M, y, ANCHO - M, y, neg ? 1 : 0.5, neg ? '#111111' : '#C9CFD2');
      };
      fila(cab, true); filas.forEach((c) => fila(c, false)); y -= 8;
    },
    firma(l) {
      if (!l.length) return;
      cabe(96); y -= 54; linea(M, y, M + 200, y, 0.7, '#111111');
      for (const t of l) { y -= 13; texto(t, M, y, 9.5); } y -= 10;
    },
    registro(r, pie) {
      const conFoto = !!r.foto, { af, hf, ac, hc, h } = medidas(r);
      cabe(h + 34);
      parrafo(pie, { tam: 10, negrita: true, despues: 5 });
      if (conFoto) { imagenes.push(r.foto); g.push(`q ${f(af)} 0 0 ${f(hf)} ${M} ${f(y - hf)} cm /I${imagenes.length} Do Q`); }
      croquis(r.croquis, conFoto ? M + af + 20 : M, y - (conFoto ? (h - hc) / 2 : 0), ac);
      y -= h + 18;
    }
  };
  bloques.forEach(([t, ...a], i) => {
    const s = bloques[i + 1];
    if (t === 'h' && s?.[0] === 'registro') cabe(64 + medidas(s[1]).h); // el título no se separa de su primera foto
    hacer[t](...a);
  });

  paginas.forEach((p, i) => { g = p; const t = `Página ${i + 1} de ${paginas.length}`; linea(M, M - 8, ANCHO - M, M - 8); texto(pieDePagina, M, M - 21, 8.5, { color: '#5B656A' }); texto(t, ANCHO - M - medir(t, 8.5), M - 21, 8.5, { color: '#5B656A' }); });

  // ensamblado: todo el texto del PDF es ASCII, solo las fotos son binarias
  const partes = [], pos = [];
  let largo = 0;
  const mete = (x) => { const b = typeof x === 'string' ? Uint8Array.from(x, (c) => c.charCodeAt(0)) : x; partes.push(b); largo += b.length; };
  const obj = (n, cuerpo, datos) => { pos[n] = largo; mete(`${n} 0 obj\n${cuerpo}\n`); if (datos) { mete('stream\n'); mete(datos); mete('\nendstream\n'); } mete('endobj\n'); };
  const P0 = 6 + imagenes.length, fecha = new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14);
  mete('%PDF-1.4\n');
  obj(1, '<< /Type /Catalog /Pages 2 0 R /Lang (es-PE) >>');
  obj(2, `<< /Type /Pages /Count ${paginas.length} /Kids [${paginas.map((_, i) => `${P0 + 2 * i} 0 R`).join(' ')}] >>`);
  obj(3, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
  obj(4, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
  obj(5, `<< /Title ${literal(titulo)} /Author ${literal(autor || '')} /Creator (Regla AR) /CreationDate (D:${fecha}Z) >>`);
  imagenes.forEach((m, i) => obj(6 + i, `<< /Type /XObject /Subtype /Image /Width ${m.w} /Height ${m.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${m.bytes.length} >>`, m.bytes));
  const recursos = `<< /Font << /F1 3 0 R /F2 4 0 R >> /XObject << ${imagenes.map((_, i) => `/I${i + 1} ${6 + i} 0 R`).join(' ')} >> >>`;
  paginas.forEach((p, i) => {
    const c = p.join('\n');
    obj(P0 + 2 * i, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${ANCHO} ${ALTO}] /Resources ${recursos} /Contents ${P0 + 2 * i + 1} 0 R >>`);
    obj(P0 + 2 * i + 1, `<< /Length ${c.length} >>`, c);
  });
  const xref = largo, total = P0 + 2 * paginas.length;
  mete(`xref\n0 ${total}\n0000000000 65535 f \n` + Array.from({ length: total - 1 }, (_, i) => String(pos[i + 1]).padStart(10, '0') + ' 00000 n \n').join('') + `trailer\n<< /Size ${total} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const r = new Uint8Array(largo);
  let o = 0;
  for (const b of partes) { r.set(b, o); o += b.length; }
  return r;
}

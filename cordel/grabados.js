/* Temas de Cordel: nombre, color de papel y grabado para las lecturas sin foto. */
export const TEMAS = {
  fantasmas:      { n: 'Fantasmas y aparecidos', c: 'Fantasmas', papel: '#a9c0c9' },
  misterios:      { n: 'Misterios sin resolver', c: 'Misterios', papel: '#e6bd5a' },
  cuentos:        { n: 'Cuentos de miedo y asombro', c: 'Cuentos', papel: '#dc8470' },
  leyendas:       { n: 'Mitos y leyendas', c: 'Leyendas', papel: '#b9c78f' },
  peru:           { n: 'Perú y la selva', c: 'Perú', papel: '#8cc4a6' },
  personajes:     { n: 'Personajes insólitos', c: 'Personajes', papel: '#e6aaa3' },
  ovnis:          { n: 'Ovnis y vida extraterrestre', c: 'Ovnis', papel: '#b8b2de' },
  curiosidades:   { n: 'Curiosidades', c: 'Curiosidades', papel: '#ece2ca' },
  civilizaciones: { n: 'Civilizaciones perdidas', c: 'Civilizaciones', papel: '#dcb886' },
  ciencia:        { n: 'Ciencia asombrosa', c: 'Ciencia', papel: '#8fc7da' },
  animales:       { n: 'Animales y críptidos', c: 'Animales', papel: '#cccd7c' }
};
export const temaDe = it => TEMAS[it.k?.[0]] ? it.k[0] : 'curiosidades';

export const semilla = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export const azar = s => { let a = semilla(s); return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

const T = '#15110c';
const f1 = n => n.toFixed(1);
const rayos = (cx, cy, r1, r2, n, col, g = 0) => { let d = ''; for (let i = 0; i < n; i++) { const a = g + i / n * Math.PI * 2, w = Math.PI / n * 0.42; d += `M${f1(cx + Math.cos(a - w * .3) * r1)} ${f1(cy + Math.sin(a - w * .3) * r1)}L${f1(cx + Math.cos(a - w) * r2)} ${f1(cy + Math.sin(a - w) * r2)}L${f1(cx + Math.cos(a + w) * r2)} ${f1(cy + Math.sin(a + w) * r2)}L${f1(cx + Math.cos(a + w * .3) * r1)} ${f1(cy + Math.sin(a + w * .3) * r1)}z`; } return `<path d="${d}" fill="${col}"/>`; };
const estrella = (x, y, r, c) => `<path d="M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z" fill="${c}"/>`;
const estrellas = (R, n, c, y2 = 110) => Array.from({ length: n }, () => estrella(f1(8 + R() * 224) * 1, f1(8 + R() * y2) * 1, 2.5 + R() * 5, c)).join('');
const olas = (R, y1, y2, paso, c, amp = 4) => { let s = ''; for (let y = y1, i = 0; y < y2; y += paso, i++) { const f = R() * 30, w = 1.4 + (i % 3) * .7; let d = `M-10 ${f1(y)}`; for (let x = -10; x < 300; x += 30) d += `q7.5 ${-amp} 15 0t15 0`; s += `<path d="${d}" transform="translate(${f1(-f)} 0)" fill="none" stroke="${c}" stroke-width="${f1(w)}"/>`; } return s; };
const trazos = (R, x1, x2, y1, y2, paso, c) => { let s = ''; for (let y = y1; y < y2; y += paso) { let x = x1; while (x < x2) { const l = 14 + R() * 46; s += `M${f1(x)} ${f1(y)}h${f1(Math.min(l, x2 - x))}`; x += l + 5 + R() * 9; } } return `<path d="${s}" stroke="${c}" stroke-width="1.7" stroke-linecap="round"/>`; };

const DIBUJO = {
  fantasmas(R, P) {
    const lx = 40 + R() * 20, dos = R() > .5;
    const esp = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-34 74V-8C-34-34-18-50 0-50S34-34 34-8V74L23 62 12 75 0 62-12 75-23 62z" fill="${P}"/><path d="M-26 60V0M-17 54V26M26 60V0M17 54V26" stroke="${T}" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="-11" cy="-14" rx="5.5" ry="9" fill="${T}"/><ellipse cx="11" cy="-14" rx="5.5" ry="9" fill="${T}"/><ellipse cx="0" cy="9" rx="5" ry="8" fill="${T}"/></g>`;
    return `<rect width="240" height="180" fill="${T}"/>${trazos(R, 0, 240, 8, 120, 9, P + '55')}<circle cx="${lx}" cy="42" r="23" fill="${P}"/><circle cx="${lx + 9}" cy="37" r="19" fill="${T}"/><path d="M0 146Q60 128 120 144T240 138V180H0z" fill="${P}"/><path d="M0 156Q60 140 120 154T240 149M0 167Q60 153 120 165T240 160" stroke="${T}" stroke-width="1.8" fill="none"/>${dos ? esp(186, 92, .55) : ''}${esp(132, 82, 1)}<path d="M28 150v-30c0-8 5-12 11-12s11 4 11 12v30z" fill="${T}" stroke="${P}" stroke-width="2"/><path d="M39 116v14M34 121h10" stroke="${P}" stroke-width="2"/>`;
  },
  misterios(R, P) {
    return `<rect width="240" height="180" fill="${P}"/>${rayos(120, 90, 62, 190, 26, T, R())}<circle cx="120" cy="90" r="64" fill="${T}"/><circle cx="120" cy="90" r="57" fill="none" stroke="${P}" stroke-width="2"/><path d="M120 44a25 25 0 0 1 14 46l10 46H96l10-46a25 25 0 0 1 14-46z" fill="${P}"/><path d="M100 69q20-20 40 0q-20 18-40 0z" fill="${T}"/><circle cx="120" cy="68" r="7.5" fill="${P}"/><circle cx="120" cy="68" r="3.6" fill="${T}"/><path d="M108 104h24M106 113h28M104 122h32" stroke="${T}" stroke-width="2"/>`;
  },
  cuentos(R, P) {
    return `<rect width="240" height="180" fill="${T}"/>${rayos(120, 50, 26, 170, 22, P + '66', R())}<circle cx="120" cy="50" r="34" fill="${T}"/><path d="M120 22c13 15 17 23 17 32a17 17 0 0 1-34 0c0-9 7-14 10-19 1 6 3 8 5 9 2-6 3-13 2-22z" fill="${P}"/><path d="M120 46c5 6 6 9 6 13a6.500 6.500 0 0 1-13 0c0-4 5-7 7-13z" fill="${T}"/><path d="M106 76q14-7 28 0v46h-28z" fill="${P}"/><path d="M112 80v18M118 78v30M129 80v12" stroke="${T}" stroke-width="2"/><path d="M106 84q-5 6-3 14t5 0z" fill="${P}"/><path d="M34 128q43-16 86 2 43-18 86-2v36q-43-14-86 4-43-18-86-4z" fill="${P}"/><path d="M120 130v38" stroke="${T}" stroke-width="2.500"/><path d="M46 134q34-8 62 4M46 143q34-8 62 4M46 152q34-8 62 4M194 134q-34-8-62 4M194 143q-34-8-62 4M194 152q-34-8-62 4" stroke="${T}" stroke-width="1.800" fill="none"/>`;
  },
  leyendas(R, P) {
    const d = 'M196 150C150 172 44 168 48 128S176 118 178 88 86 78 84 54s34-30 56-22';
    return `<rect width="240" height="180" fill="${P}"/>${olas(R, 10, 180, 11, T + '40', 3)}<path d="${d}" fill="none" stroke="${T}" stroke-width="27" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${P}" stroke-width="15" stroke-dasharray="3 7"/><path d="${d}" fill="none" stroke="${T}" stroke-width="4"/><path d="M128 14q34-10 54 14-8 20-34 22-26 0-30-16z" fill="${T}"/><circle cx="154" cy="27" r="5" fill="${P}"/><circle cx="155" cy="27" r="2" fill="${T}"/><path d="M181 29q14 0 20 6m-20-6q12-4 22-8" stroke="${T}" stroke-width="3" fill="none"/><path d="M130 14q-4-12 6-14 0 8 8 10zM146 10q0-10 10-10-2 8 4 12z" fill="${T}"/>`;
  },
  peru(R, P) {
    const palma = (x, y, k) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="M-3 0Q2-40-4-78l8 0Q9-40 4 0z" fill="${P}"/>${[-155, -120, -88, -55, -20, 8, 172].map(a => `<path d="M0-78q22-15 46 6-24-8-46 2z" transform="rotate(${a} 0 -78)" fill="${P}"/>`).join('')}</g>`;
    return `<rect width="240" height="180" fill="${T}"/><circle cx="148" cy="56" r="32" fill="${P}"/><path d="M120 50h42M118 60h50M124 70h40" stroke="${T}" stroke-width="2" opacity=".8"/>${estrellas(R, 9, P, 60)}<path d="M0 118q30-22 58-14 30-20 62 0 34-16 62-2 30-12 58 4v18H0z" fill="${P}" opacity=".5"/>${palma(34, 120, .95)}${palma(212, 118, .72)}${olas(R, 126, 180, 8, P, 2.600)}<path d="M66 134q54 22 112 0-10 20-28 22H92q-18-2-26-22z" fill="${P}" stroke="${T}" stroke-width="3"/><path d="M112 140v-20q8-10 16 0v20z" fill="${P}" stroke="${T}" stroke-width="2.500"/><circle cx="120" cy="108" r="7" fill="${P}" stroke="${T}" stroke-width="2.500"/><path d="M106 105q14-14 28 0z" fill="${P}" stroke="${T}" stroke-width="2"/><path d="M132 112l22 46" stroke="${P}" stroke-width="3.500"/>`;
  },
  personajes(R, P) {
    return `<rect width="240" height="180" fill="${P}"/>${rayos(120, 100, 80, 200, 30, T + '55', R())}<path d="M80 26q40-10 80 0l-6 52H86z" fill="${T}"/><path d="M54 84q66-22 132 0-4 14-66 14T54 84z" fill="${T}"/><path d="M84 62q36-8 72 0l-1 9q-35-8-70 0z" fill="${P}"/><circle cx="146" cy="114" r="15" fill="none" stroke="${T}" stroke-width="4"/><circle cx="146" cy="114" r="4" fill="${T}"/><path d="M160 120q12 14 6 40" stroke="${T}" stroke-width="2" fill="none"/><path d="M84 112q12-10 24 0" stroke="${T}" stroke-width="4" fill="none"/><circle cx="96" cy="117" r="4" fill="${T}"/><path d="M120 138q12-12 28-4 14 8 26-6-2 24-28 24-18 0-26-10-8 10-26 10-26 0-28-24 12 14 26 6 16-8 28 4z" fill="${T}"/><path d="M112 160h16" stroke="${T}" stroke-width="3" stroke-linecap="round"/>`;
  },
  ovnis(R, P) {
    return `<rect width="240" height="180" fill="${T}"/>${estrellas(R, 14, P, 100)}<path d="M92 82L48 160h144L148 82z" fill="${P}"/><path d="M74 118h92M67 130h106M60 142h120M80 106h80" stroke="${T}" stroke-width="2.500"/><path d="M90 60q4-32 30-32t30 32z" fill="${P}"/><path d="M104 54q2-16 12-18" stroke="${T}" stroke-width="3" fill="none"/><ellipse cx="120" cy="68" rx="76" ry="19" fill="${P}"/><path d="M50 72q70 24 140 0" stroke="${T}" stroke-width="3" fill="none"/>${[72, 96, 120, 144, 168].map(x => `<circle cx="${x}" cy="${x === 120 ? 68 : x === 96 || x === 144 ? 67 : 65}" r="4" fill="${T}"/>`).join('')}<path d="M0 158h240v22H0z" fill="${P}"/><path d="M0 166h240M0 173h240" stroke="${T}" stroke-width="1.600"/><path d="M106 158v-13l14-11 14 11v13z" fill="${T}"/><path d="M116 158v-8h8v8z" fill="${P}"/>`;
  },
  curiosidades(R, P) {
    return `<rect width="240" height="180" fill="${P}"/>${olas(R, 8, 180, 10, T + '38', 3)}<g transform="rotate(${f1(-24 + R() * 14)} 120 90)"><circle cx="64" cy="90" r="36" fill="${T}"/><path d="M64 68a10 10 0 0 1 10 10 10 10 0 0 1 10 12 10 10 0 0 1-10 12 10 10 0 0 1-20 0 10 10 0 0 1-10-12 10 10 0 0 1 10-12 10 10 0 0 1 10-10z" fill="${P}"/><circle cx="64" cy="90" r="6" fill="${T}"/><path d="M98 82h114v16H98z" fill="${T}"/><path d="M104 76h8v28h-8zM118 78h5v24h-5z" fill="${T}"/><path d="M172 96h14v30h-6v-8h-4v8h-4zM194 96h14v36h-5v-10h-4v10h-5z" fill="${T}"/><path d="M130 87h70" stroke="${P}" stroke-width="2"/></g>`;
  },
  civilizaciones(R, P) {
    let e = ''; for (let i = 0; i < 6; i++) { const w = 168 - i * 25, y = 150 - i * 17; e += `<path d="M${120 - w / 2} ${y}h${w}l-7-17h${-(w - 14)}z" fill="${T}"/><path d="M${120 - w / 2 + 9} ${y - 8}h${w - 18}" stroke="${P}" stroke-width="1.500" stroke-dasharray="9 5"/>`; }
    return `<rect width="240" height="180" fill="${P}"/>${rayos(120, 44, 30, 210, 24, T + '66', R())}<circle cx="120" cy="44" r="26" fill="${P}" stroke="${T}" stroke-width="4"/>${e}<path d="M106 150l8-102h12l8 102z" fill="${P}"/>${Array.from({ length: 13 }, (_, i) => `<path d="M${f1(107 + i * .6)} ${146 - i * 7.600}h${f1(26 - i * 1.200)}" stroke="${T}" stroke-width="2"/>`).join('')}<path d="M0 150h240v30H0z" fill="${T}"/>${trazos(R, 0, 240, 158, 180, 7, P)}`;
  },
  ciencia(R, P) {
    return `<rect width="240" height="180" fill="${T}"/>${estrellas(R, 18, P, 164)}<g transform="rotate(${f1(-22 + R() * 10)} 120 90)"><path d="M26 90a94 25 0 0 1 188 0" fill="none" stroke="${P}" stroke-width="7"/><circle cx="120" cy="90" r="49" fill="${P}" stroke="${T}" stroke-width="5"/><path d="M76 72q44 10 88 0M72 84q48 10 96 0M73 98q47 10 94 0M80 112q40 9 80 0M92 124q28 7 56 0" stroke="${T}" stroke-width="2.600" fill="none"/><path d="M26 90a94 25 0 0 0 188 0" fill="none" stroke="${T}" stroke-width="15"/><path d="M26 90a94 25 0 0 0 188 0" fill="none" stroke="${P}" stroke-width="7"/></g>`;
  },
  animales(R, P) {
    const b = [['M92 96C60 104 40 88 30 112s20 30 24 18', 12], ['M100 108C80 134 50 124 44 152s26 22 26 8', 12], ['M112 114C108 144 88 142 92 168', 12], ['M128 114C132 144 152 142 148 168', 12], ['M140 108C160 134 190 124 196 152s-26 22-26 8', 12], ['M148 96C180 104 200 88 210 112s-20 30-24 18', 12]];
    return `<rect width="240" height="180" fill="${P}"/>${olas(R, 8, 180, 12, T + '40', 4)}${b.map(([d, w]) => `<path d="${d}" fill="none" stroke="${T}" stroke-width="${w}" stroke-linecap="round"/><path d="${d}" fill="none" stroke="${P}" stroke-width="3.500" stroke-dasharray=".1 8" stroke-linecap="round"/>`).join('')}<path d="M80 70c0-32 16-54 40-54s40 22 40 54c0 16-6 24-10 32-6 14-54 14-60 0-4-8-10-16-10-32z" fill="${T}"/><circle cx="104" cy="82" r="10" fill="${P}"/><circle cx="136" cy="82" r="10" fill="${P}"/><path d="M97 82h14M129 82h14" stroke="${T}" stroke-width="4"/><path d="M96 40q8-14 22-16M92 54q2-6 4-8" stroke="${P}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  },
  casa(R, P) {
    const mur = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="M0 0q-6-9-16-6 4 3 4 8-6-3-12 1 10 0 14 7 3-4 10-4 7 0 10 4 4-7 14-7-6-4-12-1 0-5 4-8Q6-9 0 0z" fill="${T}"/>`;
    return `<rect width="240" height="180" fill="${T}"/><circle cx="150" cy="70" r="58" fill="${P}"/>${mur(178, 48, 1)}${mur(196, 72, .7)}${mur(150, 34, .6)}${estrellas(R, 9, P, 60)}<path d="M0 160q50-26 120-18t120-6v44H0z" fill="${P}"/><path d="M70 150V92l-8 2 26-34 10 12V44l-4 1 13-23 13 23-4-1v36l18-22 34 34-8-1v57z" fill="${T}"/><path d="M82 96h10v14H82zM102 52h8v12h-8zM126 92h11v15h-11zM144 94h9v13h-9z" fill="${P}"/><path d="M87 96v14M82 103h10M131 92v15M126 99h11" stroke="${T}" stroke-width="1.800"/><path d="M104 150v-24q8-10 16 0v24z" fill="${P}"/><path d="M30 156v-46M30 128l-16-14M30 120l14-16M22 121l-2-12M37 112l10 2" stroke="${T}" stroke-width="4" stroke-linecap="round"/><path d="M0 170q60-12 120-8t120-8" stroke="${T}" stroke-width="2" fill="none"/>`;
  },
  calavera(R, P) {
    return `<rect width="240" height="180" fill="${P}"/>${rayos(120, 84, 66, 200, 24, T, R())}<circle cx="120" cy="86" r="70" fill="${P}"/><path d="M120 24c36 0 56 24 56 54 0 18-8 28-16 34l-2 22H82l-2-22c-8-6-16-16-16-34 0-30 20-54 56-54z" fill="${T}"/><path d="M84 134h72v14q-36 14-72 0z" fill="${T}"/><path d="M80 82q0-16 16-16t16 16-16 17-16-17zM128 82q0-16 16-16t16 16-16 17-16-17z" fill="${P}"/><circle cx="97" cy="83" r="4" fill="${T}"/><circle cx="143" cy="83" r="4" fill="${T}"/><path d="M120 98l9 18h-7l-2-5-2 5h-7z" fill="${P}"/><path d="M92 128v18M104 127v23M116 127v24M128 127v24M140 127v22M150 128v16M88 134h66" stroke="${P}" stroke-width="2.400"/><path d="M90 46q12-12 28-12" stroke="${P}" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  },
  cuervo(R, P) {
    return `<rect width="240" height="180" fill="${P}"/>${trazos(R, 0, 240, 8, 178, 9, T + '45')}<circle cx="172" cy="58" r="40" fill="${P}" stroke="${T}" stroke-width="4"/><path d="M0 146q60-14 110-6t130-12" stroke="${T}" stroke-width="10" fill="none" stroke-linecap="round"/><path d="M168 136q10-22 30-28M184 118l-4-16M60 142q-10-20-28-24M44 124l2-14" stroke="${T}" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M74 60q-22-2-40 10 22-1 32 8 2 38 30 50l-22 40 34-32q34-2 46-30 6-18-8-36-14-16-30-18-10-20-26-16-14 4-16 24z" fill="${T}"/><circle cx="86" cy="56" r="4.500" fill="${P}"/><path d="M100 84q28 0 44 24M98 96q22 2 34 20M98 108q12 2 20 12" stroke="${P}" stroke-width="2.600" fill="none" stroke-linecap="round"/><path d="M106 132v10M118 130v10" stroke="${T}" stroke-width="4"/>`;
  },
  reloj(R, P) {
    const a = R() * 30 - 15;
    return `<rect width="240" height="180" fill="${T}"/>${rayos(120, 90, 74, 200, 28, P + '77', R())}<circle cx="120" cy="90" r="72" fill="${P}"/><circle cx="120" cy="90" r="63" fill="none" stroke="${T}" stroke-width="3"/>${Array.from({ length: 12 }, (_, i) => `<path d="M120 ${i % 3 ? 34 : 32}v${i % 3 ? 8 : 15}" stroke="${T}" stroke-width="${i % 3 ? 3 : 6}" transform="rotate(${i * 30} 120 90)"/>`).join('')}<path d="M116 94l1-34 3-8 3 8 1 34z" fill="${T}" transform="rotate(${f1(-4 + a / 9)} 120 90)"/><path d="M117.500 98l1-50 1.500-7 1.500 7 1 50z" fill="${T}" transform="rotate(${f1(6 + a)} 120 90)"/><circle cx="120" cy="90" r="7" fill="${T}"/><path d="M106 120q14 12 28 0" stroke="${T}" stroke-width="3" fill="none"/>`;
  }
};
/* Los cuentos y varias leyendas no traen foto: el dibujo sale del texto o, si no hay pista, al azar. */
const PISTA = [['fantasmas', /[aá]nima|fantasm|espectr|aparec|alma/i], ['casa', /casa|castillo|convento|palacio|mansi[oó]n/i], ['calavera', /muert|calavera|cad[aá]ver|tumba|entierr|deg[oü]ll|vampir/i], ['cuervo', /cuervo|p[aá]jaro|c[oó]ndor|ave\b|monte/i], ['reloj', /reloj|hora|noche|medianoche|tiempo/i], ['leyendas', /serpiente|v[ií]bora|culebra|escuerzo|demonio|diablo/i]];
const VARIOS = { cuentos: ['cuentos', 'casa', 'calavera', 'cuervo', 'reloj', 'fantasmas', 'misterios'], fantasmas: ['fantasmas', 'casa', 'fantasmas', 'calavera'], misterios: ['misterios', 'reloj', 'misterios', 'cuervo'], leyendas: ['leyendas', 'casa', 'leyendas', 'cuervo'], curiosidades: ['curiosidades', 'reloj', 'curiosidades'] };
function motivo(it, t, R) {
  const v = VARIOS[t]; if (!v) return t;
  if (t === 'cuentos' || t === 'fantasmas') for (const [m, r] of PISTA) if (r.test(it.t) && v.includes(m)) return m;
  return v[Math.floor(R() * v.length)];
}

/** SVG del grabado, en dos tintas: papel del tema y negro. */
export function grabado(it) {
  const t = temaDe(it), R = azar(it.id), P = TEMAS[t].papel, m = motivo(it, t, R);
  return `<svg viewBox="0 0 240 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g${R() > .5 && m !== 'reloj' ? ' transform="translate(240 0) scale(-1 1)"' : ''}>${DIBUJO[m](R, P)}</g></svg>`;
}

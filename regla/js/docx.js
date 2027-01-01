/* Escribe un .docx editable con el mismo contenido del PDF. Un .docx es un ZIP con XML adentro. */
const X = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const TABLA = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n; });
const crc = (b) => { let c = -1; for (const x of b) c = TABLA[(c ^ x) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };

function zip(archivos) {
  const partes = [], indice = [];
  let o = 0;
  const num = (v, n) => Array.from({ length: n }, (_, i) => Math.floor(v / 2 ** (8 * i)) & 255), mete = (a) => { const b = a instanceof Uint8Array ? a : Uint8Array.from(a); partes.push(b); o += b.length; };
  for (const [nombre, datos] of archivos) {
    const n = new TextEncoder().encode(nombre), b = typeof datos === 'string' ? new TextEncoder().encode(datos) : datos, comun = [...num(20, 2), ...num(0x800, 2), ...num(0, 2), ...num(0, 2), ...num(0x21, 2), ...num(crc(b), 4), ...num(b.length, 4), ...num(b.length, 4), ...num(n.length, 2), ...num(0, 2)];
    indice.push([...num(0x02014b50, 4), ...num(20, 2), ...comun, ...num(0, 2), ...num(0, 2), ...num(0, 2), ...num(0, 4), ...num(o, 4), ...n]);
    mete([...num(0x04034b50, 4), ...comun, ...n]); mete(b);
  }
  const ini = o;
  indice.forEach(mete);
  mete([...num(0x06054b50, 4), 0, 0, 0, 0, ...num(indice.length, 2), ...num(indice.length, 2), ...num(o - ini, 4), ...num(ini, 4), 0, 0]);
  const r = new Uint8Array(o);
  let k = 0;
  for (const p of partes) { r.set(p, k); k += p.length; }
  return r;
}

const t = (s, rpr = '') => `<w:r>${rpr && `<w:rPr>${rpr}</w:rPr>`}<w:t xml:space="preserve">${X(s)}</w:t></w:r>`;
const p = (dentro, estilo = '', extra = '') => `<w:p><w:pPr>${estilo && `<w:pStyle w:val="${estilo}"/>`}${extra}</w:pPr>${dentro}</w:p>`;
const celda = (s, w, neg, color, aire = 40) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr>${p(t(s, (neg ? '<w:b/>' : '') + (color ? `<w:color w:val="${color}"/>` : '') + '<w:sz w:val="20"/>'), '', `<w:spacing w:before="${aire}" w:after="${aire}" w:line="240" w:lineRule="auto"/>`)}</w:tc>`;
const COLOR = { 'No cumple': 'B42318', 'No concluyente': '8A4B00' };
const ANCHO = 9026; // ancho útil en twips, A4 con márgenes de 2.54 cm

/** Cada ['registro', { foto, png }, pie] trae imágenes { bytes, w, h }. */
export function crearDOCX(bloques, { titulo, autor, pieDePagina }) {
  const medios = [];
  const imagen = (im, ext, cm) => {
    const n = medios.push([`word/media/imagen${medios.length + 1}.${ext}`, im.bytes]), cx = Math.round(cm * 360000), cy = Math.round(cx * im.h / im.w);
    return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Imagen ${n}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="Imagen ${n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="m${n}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
  };
  const borde = (v) => ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((k) => `<w:${k} w:val="${/left|right|insideV/.test(k) || !v ? 'nil' : 'single'}" w:sz="4" w:space="0" w:color="BFC6CA"/>`).join('');
  const tabla = (anchos, filas, lineas, cab) => `<w:tbl><w:tblPr><w:tblW w:w="${ANCHO}" w:type="dxa"/><w:tblBorders>${borde(lineas)}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${anchos.map((a) => `<w:gridCol w:w="${a}"/>`).join('')}</w:tblGrid>${filas.map((f, i) => `<w:tr>${cab && !i ? '<w:trPr><w:tblHeader/></w:trPr>' : ''}${f}</w:tr>`).join('')}</w:tbl>${p('', '', '<w:spacing w:after="60"/>')}`;
  const hacer = {
    titulo: (s) => p(t(s), 'Titulo'),
    pares: (l) => tabla([2200, ANCHO - 2200], l.map(([k, v]) => celda(k, 2200, false, '5B656A', 20) + celda(v, ANCHO - 2200, false, '', 20)), false),
    h: (s) => p(t(s), 'Ttulo1'),
    p: (s) => p(t(s)),
    lista: (l) => l.map((s) => p(t(s), '', '<w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="60"/>')).join(''),
    tabla: (cab, filas) => { const w = (cab.length === 3 ? [0.44, 0.34, 0.22] : [0.26, 0.24, 0.13, 0.18, 0.19]).map((x) => Math.round(x * ANCHO)); return tabla(w, [cab.map((c, i) => celda(c, w[i], true)).join(''), ...filas.map((f) => f.map((c, i) => celda(c, w[i], i === 4, i === 4 ? COLOR[c] : '')).join(''))], true, true); },
    firma: (l) => (l.length ? p(t('_'.repeat(34)), '', '<w:keepNext/><w:spacing w:before="900" w:after="0"/>') + l.map((s, i) => p(t(s), '', (i < l.length - 1 ? '<w:keepNext/>' : '') + '<w:spacing w:after="0"/>')).join('') : ''),
    registro: (r, pie) => p(t(pie, '<w:b/>'), '', '<w:keepNext/>') + p((r.foto ? imagen(r.foto, 'jpeg', Math.min(6.6, 8.5 * r.foto.w / r.foto.h)) + t('   ') : '') + imagen(r.png, 'png', r.foto ? 8.6 : 12))
  };
  const cuerpo = bloques.map(([k, ...a]) => hacer[k](...a)).join('');
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"', XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n', REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/', TIPO = 'application/vnd.openxmlformats-officedocument.wordprocessingml.';
  const campo = (c) => `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${c} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  return zip([
    ['[Content_Types].xml', `${XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpeg" ContentType="image/jpeg"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="${TIPO}document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${TIPO}styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${TIPO}numbering+xml"/><Override PartName="/word/footer1.xml" ContentType="${TIPO}footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`],
    ['_rels/.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="r1" Type="${REL}officeDocument" Target="word/document.xml"/><Relationship Id="r2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`],
    ['docProps/core.xml', `${XML}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>${X(titulo)}</dc:title><dc:creator>${X(autor || '')}</dc:creator></cp:coreProperties>`],
    ['word/_rels/document.xml.rels', `${XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="s1" Type="${REL}styles" Target="styles.xml"/><Relationship Id="s2" Type="${REL}numbering" Target="numbering.xml"/><Relationship Id="s3" Type="${REL}footer" Target="footer1.xml"/>${medios.map(([n], i) => `<Relationship Id="m${i + 1}" Type="${REL}image" Target="${n.slice(5)}"/>`).join('')}</Relationships>`],
    ['word/styles.xml', `${XML}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:lang w:val="es-PE"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Titulo"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="18" w:space="6" w:color="F59E0B"/></w:pBdr><w:spacing w:after="200"/></w:pPr><w:rPr><w:b/><w:sz w:val="40"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Ttulo1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="260" w:after="80"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="27"/></w:rPr></w:style></w:styles>`],
    ['word/numbering.xml', `${XML}<w:numbering ${NS}><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:pPr><w:ind w:left="425" w:hanging="283"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`],
    ['word/footer1.xml', `${XML}<w:ftr ${NS}>${p(t(pieDePagina + ', página ') + campo('PAGE') + t(' de ') + campo('NUMPAGES'), '', '<w:jc w:val="right"/>')}</w:ftr>`],
    ['word/document.xml', `${XML}<w:document ${NS}><w:body>${cuerpo}<w:sectPr><w:footerReference w:type="default" r:id="s3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1300" w:left="1440" w:header="708" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>`],
    ...medios
  ]);
}

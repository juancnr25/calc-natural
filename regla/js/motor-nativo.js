/* Motor del APK: la medición corre en Motor.java con ARCore y este módulo solo pasa órdenes. */
export function motorNativo() {
  const A = window.AndroidRegla;
  return {
    nativo: true,
    version: A.version(),
    async soporta() { return { ok: true }; },
    iniciar: (f) => A.iniciar(f),
    parar: () => A.parar(),
    visor: (r) => A.visor(r.x, r.y, r.width, r.height),
    ajustes: (a, cal) => A.ajustes(a.unidad, cal.factor, cal.error, a.muestras, a.volumen),
    figura: (f) => A.figura(f),
    fijar: () => A.fijar(),
    deshacer: () => A.deshacer(),
    terminar: () => A.terminar(),
    nueva: () => A.nueva(),
    foto: () => A.foto(),
    linterna: (on) => A.linterna(on),
    vibrar: (t) => A.vibrar(t),
    abrirAjustes: () => A.abrirAjustes(),
    urlFoto: (f) => (typeof f === 'string' ? '/fotos/' + f : ''),
    borrarFoto: (f) => { if (typeof f === 'string') A.borrarFoto(f); },
    compartir: (f, texto) => A.compartir(f || '', texto),
    async guardarArchivo(nombre, mime, texto) {
      const b = new TextEncoder().encode(texto);
      let s = ''; for (const x of b) s += String.fromCharCode(x);
      return A.guardarArchivo(nombre, mime, btoa(s));
    },
    listo: () => A.listo()
  };
}

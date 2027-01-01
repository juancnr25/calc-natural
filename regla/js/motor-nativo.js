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
    ajustes: (a, cal) => { A.ajustes(a.unidad, cal.factor, cal.error, a.muestras, a.volumen); A.pulgadas(a.pulgadas && a.unidad !== 'pie'); },
    ayudas: (a) => A.ayudas(a.iman, a.lupa),
    /** 0: automático, 1: seguir el plano del punto anterior, 2: tomar lo que se ve detrás. */
    plano: (m) => A.plano(m),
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
    /** datos: texto o Uint8Array. */
    async guardarArchivo(nombre, mime, datos) {
      const b = typeof datos === 'string' ? new TextEncoder().encode(datos) : datos;
      let s = '';
      for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
      return A.guardarArchivo(nombre, mime, btoa(s));
    },
    compartirArchivo: () => A.compartirArchivo(),
    abrirArchivo: () => A.abrirArchivo(),
    listo: () => A.listo()
  };
}

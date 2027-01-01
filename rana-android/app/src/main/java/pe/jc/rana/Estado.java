package pe.jc.rana;

import java.util.Random;

/** Lo que se guarda: necesidades, nivel, despensa, compras y misiones. Las reglas viven aquí para poder probarlas. */
final class Estado {
    static final String[] NOMBRES = {"Mosca", "Zancudo", "Mariquita", "Polilla", "Siquisapa", "Chicharra", "Libélula", "Saltamontes", "Mariposa morfo", "Luciérnaga", "Escarabajo rinoceronte", "Escarabajo dorado"};
    /** 0 común, 1 raro, 2 épico, 3 legendario. */
    static final int[] RAREZA = {0, 0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3};
    static final int[] PUNTOS = {10, 25, 60, 150}, SACIA = {9, 16, 28, 50}, XP_COMER = {4, 8, 15, 40};
    static final int[] PRECIO_PIEL = {0, 300, 300, 900};
    static final int MISIONES = 3;
    private static final int[][] TIPOS = { // meta y premio
            {3, 40}, {20, 50}, {6, 60}, {1, 35}, {300, 60}, {3, 35}, {8, 30}, {3, 55}};
    static final int M_ALIMENTAR = 0, M_ATRAPAR = 1, M_COMBO = 2, M_BANAR = 3, M_PUNTAJE = 4, M_TRUCOS = 5, M_MIMAR = 6, M_RAROS = 7;

    String nombre = "";
    float saciedad = 70, energia = 90, animo = 70, limpieza = 75, tamano = .28f;
    int gotas = 40, xp, nivel = 1, pieles = 1, piel, compras, record;
    final int[] puesto = {-1, -1, -1}; // cabeza, cara, espalda
    final int[] despensa = new int[Modelos.BICHOS], total = new int[Modelos.BICHOS];
    boolean durmiendo, sonido = true, vibra = true, fluido = true;
    long ultimo, dia = -1;
    final int[] mTipo = {0, 1, 6}, mVa = new int[MISIONES];
    final boolean[] mCobrada = new boolean[MISIONES];
    /** Cambia cada vez que algo visible cambia. */
    int version;
    boolean subio, misionLista;

    static int xpPara(int nivel) { return 40 + 30 * (nivel - 1); }

    /** Pasa el tiempo, con la app abierta o cerrada. Lejos de casa nada baja de 10: la rana espera, nunca se pierde. */
    void pasar(double segundos, boolean lejos) {
        float h = (float) (segundos / 3600);
        float piso = lejos ? 10 : 0;
        saciedad = bajar(saciedad, h * (durmiendo ? 3.5f : 7), piso);
        animo = bajar(animo, h * (durmiendo ? 1 : 6), piso);
        limpieza = bajar(limpieza, h * 3.3f, piso);
        if (durmiendo) energia = Math.min(100, energia + (lejos ? h * 400 : h * 3600 * .9f));
        else energia = bajar(energia, h * 5, piso);
    }
    private static float bajar(float v, float cuanto, float piso) { return v <= piso ? v : Math.max(piso, v - cuanto); }

    void volver(long ahora, long diaActual) {
        if (ultimo > 0 && ahora > ultimo) pasar((ahora - ultimo) / 1000.0, true);
        ultimo = ahora;
        nuevoDia(diaActual);
        version++;
    }

    boolean nuevoDia(long d) {
        if (d == dia) return false;
        dia = d;
        Random r = new Random(d * 7919 + 17);
        for (int i = 0; i < MISIONES; i++) {
            int t;
            boolean rep;
            do { t = r.nextInt(TIPOS.length); rep = false; for (int j = 0; j < i; j++) rep |= mTipo[j] == t; } while (rep);
            mTipo[i] = t;
            mVa[i] = 0;
            mCobrada[i] = false;
        }
        version++;
        return true;
    }
    int meta(int i) { return TIPOS[mTipo[i]][0]; }
    int premio(int i) { return TIPOS[mTipo[i]][1]; }

    /** suma: agrega al avance. Si no, se queda con el mejor valor. */
    void mision(int tipo, int valor, boolean suma) {
        for (int i = 0; i < MISIONES; i++) if (mTipo[i] == tipo && !mCobrada[i] && mVa[i] < meta(i)) {
            mVa[i] = Math.min(meta(i), suma ? mVa[i] + valor : Math.max(mVa[i], valor));
            if (mVa[i] >= meta(i)) misionLista = true;
            version++;
        }
    }
    boolean cobrar(int i) {
        if (i < 0 || i >= MISIONES || mCobrada[i] || mVa[i] < meta(i)) return false;
        mCobrada[i] = true;
        gotas += premio(i);
        ganarXp(15);
        return true;
    }

    void ganarXp(int n) {
        xp += n;
        while (xp >= xpPara(nivel)) { xp -= xpPara(nivel); nivel++; gotas += 20 + 5 * nivel; subio = true; }
        version++;
    }

    boolean llena() { return saciedad > 95; }
    /** La mosca no se agota: siempre hay algo para darle. */
    boolean tiene(int b) { return b == 0 || despensa[b] > 0; }
    void comer(int b) {
        int r = RAREZA[b];
        if (despensa[b] > 0) despensa[b]--;
        saciedad = Math.min(100, saciedad + SACIA[r]);
        animo = Math.min(100, animo + 3 + 5 * r);
        mision(M_ALIMENTAR, 1, true);
        ganarXp(XP_COMER[r]);
    }
    void atrapar(int b) {
        despensa[b] = Math.min(99, despensa[b] + 1);
        total[b]++;
        mision(M_ATRAPAR, 1, true);
        if (RAREZA[b] > 0) mision(M_RAROS, 1, true);
        version++;
    }
    /** Devuelve las gotas ganadas. */
    int cerrarCaza(int puntos, int combo) {
        int g = puntos / 10;
        gotas += g;
        record = Math.max(record, puntos);
        energia = Math.max(0, energia - 10);
        saciedad = Math.max(5, saciedad - 4);
        animo = Math.min(100, animo + 12);
        mision(M_PUNTAJE, puntos, false);
        mision(M_COMBO, combo, false);
        ganarXp(Math.min(120, puntos / 6));
        return g;
    }
    void sumarAnimo(float n) { animo = Math.min(100, animo + n); version++; }

    boolean tieneAccesorio(int a) { return (compras >> a & 1) == 1; }
    private static int lugar(int a) { return Modelos.enLaCara(a) ? 1 : Modelos.enLaEspalda(a) ? 2 : 0; }
    /** Compra si hace falta, y se lo pone o se lo quita. 0 listo, 1 faltan gotas. */
    int accesorio(int a) {
        if (a < 0 || a >= Modelos.PRECIOS.length) return 1;
        int l = lugar(a);
        if (!tieneAccesorio(a)) {
            if (gotas < Modelos.PRECIOS[a]) return 1;
            gotas -= Modelos.PRECIOS[a];
            compras |= 1 << a;
            puesto[l] = a;
        } else puesto[l] = puesto[l] == a ? -1 : a;
        version++;
        return 0;
    }
    int vestirPiel(int p) {
        if (p < 0 || p >= PRECIO_PIEL.length) return 1;
        if ((pieles >> p & 1) == 0) {
            if (gotas < PRECIO_PIEL[p]) return 1;
            gotas -= PRECIO_PIEL[p];
            pieles |= 1 << p;
        }
        piel = p;
        version++;
        return 0;
    }
    boolean triste() { return saciedad < 18 || animo < 18 || limpieza < 12; }

    /* ---------- Guardado ---------- */

    String guardar() {
        StringBuilder s = new StringBuilder();
        s.append("v=1\nnombre=").append(nombre.replace('\n', ' ')).append("\nneces=").append(saciedad).append(',').append(energia).append(',').append(animo).append(',').append(limpieza).append(',').append(tamano);
        s.append("\nnum=").append(gotas).append(',').append(xp).append(',').append(nivel).append(',').append(pieles).append(',').append(piel).append(',').append(compras).append(',').append(record);
        s.append("\npuesto=").append(lista(puesto)).append("\ndespensa=").append(lista(despensa)).append("\ntotal=").append(lista(total));
        s.append("\nop=").append(durmiendo ? 1 : 0).append(',').append(sonido ? 1 : 0).append(',').append(vibra ? 1 : 0).append(',').append(fluido ? 1 : 0);
        s.append("\ntiempo=").append(ultimo).append(',').append(dia).append("\nmtipo=").append(lista(mTipo)).append("\nmva=").append(lista(mVa)).append("\nmcob=");
        for (int i = 0; i < MISIONES; i++) s.append(i > 0 ? "," : "").append(mCobrada[i] ? 1 : 0);
        return s.append('\n').toString();
    }
    private static String lista(int[] a) {
        StringBuilder s = new StringBuilder();
        for (int i = 0; i < a.length; i++) s.append(i > 0 ? "," : "").append(a[i]);
        return s.toString();
    }

    static Estado leer(String s) {
        Estado e = new Estado();
        if (s == null) return e;
        for (String l : s.split("\n")) {
            int i = l.indexOf('=');
            if (i < 0) continue;
            String k = l.substring(0, i), v = l.substring(i + 1);
            if (k.equals("nombre")) { e.nombre = v; continue; }
            String[] p = v.split(",");
            try {
                switch (k) {
                    case "neces": e.saciedad = f(p[0]); e.energia = f(p[1]); e.animo = f(p[2]); e.limpieza = f(p[3]); e.tamano = Mat.entre(Float.parseFloat(p[4]), .1f, 2.5f); break;
                    case "num": e.gotas = n(p[0]); e.xp = n(p[1]); e.nivel = Math.max(1, n(p[2])); e.pieles = n(p[3]) | 1; e.piel = Math.min(n(p[4]), Modelos.PIELES.length - 1); e.compras = n(p[5]); e.record = n(p[6]); break;
                    case "puesto": for (int j = 0; j < 3; j++) e.puesto[j] = Math.min(Integer.parseInt(p[j]), Modelos.PRECIOS.length - 1); break;
                    case "despensa": copiar(p, e.despensa); break;
                    case "total": copiar(p, e.total); break;
                    case "op": e.durmiendo = p[0].equals("1"); e.sonido = p[1].equals("1"); e.vibra = p[2].equals("1"); e.fluido = p[3].equals("1"); break;
                    case "tiempo": e.ultimo = Long.parseLong(p[0]); e.dia = Long.parseLong(p[1]); break;
                    case "mtipo": for (int j = 0; j < MISIONES; j++) e.mTipo[j] = n(p[j]) % TIPOS.length; break;
                    case "mva": copiar(p, e.mVa); break;
                    case "mcob": for (int j = 0; j < MISIONES; j++) e.mCobrada[j] = p[j].equals("1"); break;
                    default: break;
                }
            } catch (RuntimeException x) { /* un campo dañado no borra la partida: se queda el valor inicial */ }
        }
        return e;
    }
    private static float f(String s) { float v = Float.parseFloat(s); return Float.isNaN(v) ? 50 : Mat.entre(v, 0, 100); }
    private static int n(String s) { return Math.max(0, Integer.parseInt(s)); }
    private static void copiar(String[] p, int[] a) { for (int j = 0; j < a.length && j < p.length; j++) a[j] = n(p[j]); }

    /** Lo que dibuja la interfaz. */
    String json() {
        StringBuilder s = new StringBuilder("{\"nombre\":\"");
        for (char c : nombre.toCharArray()) { if (c == '"' || c == '\\') s.append('\\'); if (c >= ' ') s.append(c); }
        s.append("\",\"sac\":").append(Math.round(saciedad)).append(",\"ene\":").append(Math.round(energia)).append(",\"ani\":").append(Math.round(animo)).append(",\"lim\":").append(Math.round(limpieza));
        s.append(",\"gotas\":").append(gotas).append(",\"xp\":").append(xp).append(",\"xpMax\":").append(xpPara(nivel)).append(",\"nivel\":").append(nivel).append(",\"record\":").append(record);
        s.append(",\"duerme\":").append(durmiendo).append(",\"sonido\":").append(sonido).append(",\"vibra\":").append(vibra).append(",\"fluido\":").append(fluido);
        s.append(",\"piel\":").append(piel).append(",\"pieles\":").append(pieles).append(",\"compras\":").append(compras).append(",\"puesto\":[").append(lista(puesto)).append("],\"despensa\":[").append(lista(despensa)).append("],\"total\":[").append(lista(total)).append("],\"misiones\":[");
        for (int i = 0; i < MISIONES; i++) s.append(i > 0 ? "," : "").append("{\"t\":").append(mTipo[i]).append(",\"va\":").append(mVa[i]).append(",\"meta\":").append(meta(i)).append(",\"premio\":").append(premio(i)).append(",\"cobrada\":").append(mCobrada[i]).append('}');
        return s.append("]}").toString();
    }
}

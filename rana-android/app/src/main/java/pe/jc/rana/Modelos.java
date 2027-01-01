package pe.jc.rana;

import java.util.ArrayList;
import java.util.List;

import static pe.jc.rana.Voxel.BRILLO;
import static pe.jc.rana.Voxel.LISO;
import static pe.jc.rana.Voxel.LUZ;

/** Todos los modelos del juego, armados con cubos. La rana sale de la lámina de JC: 31 cubos de alto. */
final class Modelos {
    private Modelos() {}

    // huesos de la rana
    static final int TORSO = 0, CABEZA = 1, MANDIBULA = 2, PARP_I = 3, PARP_D = 4, BRAZO_I = 5, ANTE_I = 6, BRAZO_D = 7, ANTE_D = 8,
            MUSLO_I = 9, PIERNA_I = 10, PIE_I = 11, MUSLO_D = 12, PIERNA_D = 13, PIE_D = 14, MANO_I = 15, MANO_D = 16, HUESOS = 17;
    static final float ALTO = 31;

    /** Verde, verde claro, mancha, vientre, patas, iris. */
    static final int[][] PIELES = {
            {0x46C40A, 0x8FE01A, 0x1F9A05, 0xFBECC5, 0xFC8A08, 0xFCAA02},   // original
            {0x1668E0, 0x39B4F5, 0x0A1F6B, 0x9FE3F7, 0x101B4A, 0xFFC21A},   // azul, como la rana dardo
            {0xE5281C, 0xFF6A45, 0x8E0B12, 0xFFD9B8, 0x1C55C9, 0xFFC21A},   // roja de patas azules
            {0xF2B705, 0xFFE25A, 0xB8730A, 0xFFF6D0, 0xE0620A, 0xE8432B}};  // dorada

    private static final int NEGRO = 0x17171E | BRILLO, BLANCO = 0xFFFFFF | BRILLO, BOCA = 0x5E0509, LENGUA = 0xEC343B;

    static List<Voxel.Pieza> rana(int piel) {
        int[] c = PIELES[piel];
        int V = c[0], VC = c[1], VO = c[2], CR = c[3], NA = c[4], AM = c[5];
        List<Voxel.Pieza> l = new ArrayList<>();

        Voxel.Pieza t = new Voxel.Pieza(TORSO, 0, -9, 1, 1);
        for (int y = 8; y < 18; y++) {
            int zb = y == 8 ? -4 : y < 15 ? -6 : y == 15 ? -5 : -4, zf = y > 8 && y < 15 ? 4 : 3, w = y == 8 || y == 17 ? 4 : 5;
            for (int x = -w; x < w; x++) for (int z = zb; z < zf; z++) {
                boolean canto = (x == -w || x == w - 1) && (z == zb || z == zf - 1);
                if (canto && w == 5) continue;
                int col = V;
                if (z >= zf - 2 && x >= -4 && x < 4) col = CR;
                else if (z < zb + 2 && mancha(x, y, 3)) col = VO;
                else if (Math.abs(x + .5f) > 4 && z > 0) col = VC;
                t.pon(x, y, z, col);
            }
        }
        l.add(t);

        Voxel.Pieza h = new Voxel.Pieza(CABEZA, 0, -17, 1, 1);
        h.caja(-9, 9, 21, 27, -5, 6, V).caja(-8, 8, 21, 27, -6, -5, V).caja(-8, 8, 27, 28, -5, 5, V).caja(-7, 7, 28, 29, -4, 2, V);
        h.caja(-10, 10, 20, 25, -5, 5, V).caja(-9, 9, 19, 21, -5, 1, V).caja(-8, 8, 20, 25, -7, -5, V);
        h.caja(-10, 10, 19, 21, -4, 4, V).caja(-9, 9, 18, 19, -5, 1, V);                                // cachetes: tapan la bisagra
        for (int x = -9; x < 9; x++) for (int y = 18; y < 21; y++) for (int z = 1; z < 5; z++) h.quita(x, y, z);
        h.caja(-9, 9, 22, 24, 5, 8, VC).caja(-8, 8, 22, 24, 8, 9, VC).caja(-6, 6, 22, 24, 9, 10, VC);   // labio de arriba
        h.caja(-10, -9, 22, 25, 2, 7, VC).caja(9, 10, 22, 25, 2, 7, VC);
        h.caja(-4, 4, 24, 25, 5, 9, VC).caja(-3, 3, 24, 25, 9, 10, V);                                 // hocico
        h.caja(-4, 4, 25, 26, 5, 7, V);
        h.pon(-3, 23, 9, VO).pon(2, 23, 9, VO);                                                       // narinas
        h.caja(-9, 9, 21, 22, 1, 8, BOCA).caja(-7, 7, 21, 22, 8, 9, BOCA).caja(-8, 8, 19, 21, 0, 1, BOCA); // paladar y fondo
        for (int x = -9; x < 9; x++) for (int y = 20; y < 29; y++) for (int z = -7; z < 5; z++)
            if (h.hay(x, y, z) && (z < -4 || y > 26) && mancha(x + 1, y + z, 4)) h.pon(x, y, z, VO);
        // ojos: marco ámbar, pupila con brillo y párpado de arriba
        Voxel.Pieza o = new Voxel.Pieza(CABEZA, 0, -17, 1, 1);
        o.caja(4, 10, 24, 29, 2, 7, AM | BRILLO);
        o.caja(4, 9, 24, 29, 7, 8, AM | BRILLO);
        o.caja(4, 8, 24, 29, 7, 8, NEGRO).caja(4, 8, 24, 29, 6, 7, NEGRO);
        o.caja(9, 10, 24, 28, 4, 6, NEGRO);
        o.caja(3, 9, 29, 30, 1, 8, VC).caja(4, 8, 30, 31, 1, 6, VC);
        o.espejo();
        o.caja(5, 7, 27, 29, 7, 8, BLANCO).caja(-7, -5, 27, 29, 7, 8, BLANCO);
        o.pon(9, 27, 5, BLANCO).pon(-10, 27, 5, BLANCO);
        l.add(h);
        l.add(o);

        Voxel.Pieza m = new Voxel.Pieza(MANDIBULA, 0, -19, 1, 1);                                     // gira atrás, en (0,19,0)
        m.caja(-5, 5, 16, 17, 0, 8, CR).caja(-6, 6, 17, 18, -1, 9, CR);
        m.caja(-8, 8, 18, 19, 0, 8, CR).caja(-9, 9, 19, 20, 1, 7, CR).caja(-9, 9, 20, 21, 1, 5, CR).caja(-9, 9, 21, 22, 1, 3, CR);
        for (int x = -7; x < 7; x++) for (int z = 0; z < 8; z++) { if (z < 7 || Math.abs(x + .5f) < 6) m.quita(x, 18, z); }
        m.caja(-7, 7, 18, 19, 0, 7, BOCA);
        for (int x = -8; x < 8; x++) for (int y = 19; y < 22; y++) for (int z = 1; z < 8; z++) m.quita(x, y, z);
        m.caja(-3, 3, 19, 20, 0, 6, LENGUA).caja(-2, 2, 19, 20, 6, 7, LENGUA);
        m.pon(-1, 19, 3, 0xD12730).pon(-1, 19, 4, 0xD12730).pon(0, 19, 3, 0xD12730).pon(0, 19, 4, 0xD12730);
        l.add(m);

        // párpados: cuelgan de (±6.5, 29, 5) y se estiran hacia abajo
        Voxel.Pieza pi = new Voxel.Pieza(PARP_I, -3.06f, 0, 0, 1.02f);
        pi.caja(0, 6, -5, 0, 0, 3, VC).caja(0, 5, -5, -4, 0, 3, 0x17171E);
        l.add(pi);
        l.add(pi.reflejada(PARP_D));

        Voxel.Pieza b = new Voxel.Pieza(BRAZO_I, -1.5f, 0, -1.5f, 1);
        b.caja(0, 3, -5, 1, 0, 3, V).caja(0, 3, -3, -1, 2, 3, VC).pon(2, -2, 0, VO).pon(2, 0, 1, VO);
        l.add(b);
        l.add(b.reflejada(BRAZO_D));
        Voxel.Pieza a = new Voxel.Pieza(ANTE_I, -1.5f, 0, -1.5f, 1);
        a.caja(0, 3, -4, 1, 0, 3, V).caja(0, 3, -2, 0, 2, 3, VC);
        l.add(a);
        l.add(a.reflejada(ANTE_D));
        Voxel.Pieza mano = new Voxel.Pieza(MANO_I, -3 * .92f, .6f, -2 * .92f, .92f);
        mano.caja(1, 5, -2, 0, 0, 4, NA).caja(0, 6, -4, -2, 1, 3, NA).caja(1, 5, -4, -2, 0, 4, NA);
        mano.caja(0, 2, -7, -4, 1, 3, NA).caja(4, 6, -7, -4, 1, 3, NA).caja(2, 4, -7, -4, 1, 3, NA).caja(5, 7, -4, -2, 2, 4, NA);
        mano.quita(1, -5, 1).quita(4, -5, 1).quita(1, -5, 2).quita(4, -5, 2).quita(1, -6, 1).quita(1, -6, 2).quita(4, -6, 1).quita(4, -6, 2).quita(1, -7, 1).quita(1, -7, 2).quita(4, -7, 1).quita(4, -7, 2);
        mano.caja(-1, 1, -7, -5, 1, 3, NA).caja(5, 7, -7, -5, 1, 3, NA);
        l.add(mano);
        l.add(mano.reflejada(MANO_D));

        Voxel.Pieza mu = new Voxel.Pieza(MUSLO_I, -2, 0, -2, 1);
        mu.caja(0, 4, -5, 1, 0, 4, V).caja(1, 3, -4, 0, 3, 4, VC).pon(3, -2, 1, VO).pon(3, -1, 2, VO).pon(1, -1, 0, VO);
        l.add(mu);
        l.add(mu.reflejada(MUSLO_D));
        Voxel.Pieza pe = new Voxel.Pieza(PIERNA_I, -1.5f, 0, -1.5f, 1);
        pe.caja(0, 3, -4, 1, 0, 3, V).caja(0, 3, -2, -1, 0, 3, VC);
        l.add(pe);
        l.add(pe.reflejada(PIERNA_D));
        Voxel.Pieza pie = new Voxel.Pieza(PIE_I, -4, 0, -2, 1);
        pie.caja(2, 6, -2, 0, 0, 4, NA).caja(1, 7, -2, 0, 3, 5, NA);
        pie.caja(0, 2, -2, 0, 4, 8, NA).caja(3, 5, -2, 0, 5, 9, NA).caja(6, 8, -2, 0, 4, 8, NA);
        l.add(pie);
        l.add(pie.reflejada(PIE_D));
        return l;
    }

    private static boolean mancha(int x, int y, int semilla) {
        int a = Math.floorDiv(x, 2), b = Math.floorDiv(y, 2);
        return Voxel.azar(a, b, semilla) > .62f;
    }

    /* ---------- Accesorios: van en coordenadas de la rana de pie ---------- */

    static final String[] ACCESORIOS = {"flor", "sombrero", "casco", "lentes", "mochila", "corona"};
    static final int[] PRECIOS = {60, 120, 150, 200, 260, 600};
    static boolean enLaCara(int a) { return a == 3; }
    static boolean enLaEspalda(int a) { return a == 4; }

    static List<Voxel.Pieza> accesorio(int cual) {
        List<Voxel.Pieza> l = new ArrayList<>();
        Voxel.Pieza p = new Voxel.Pieza(cual == 4 ? TORSO : CABEZA, 0, cual == 4 ? -9 : -17, 1, 1);
        switch (cual) {
            case 0: { // flor de ayahuma
                Voxel.Pieza f = new Voxel.Pieza(CABEZA, -7.2f, 13.6f, 3.2f, 1.35f);
                f.caja(-2, 3, 0, 1, -2, 3, 0xF0367A).caja(-3, 4, 0, 1, -1, 2, 0xF0367A).caja(-1, 2, 0, 1, -3, 4, 0xF0367A);
                f.caja(-1, 2, 1, 2, -1, 2, 0xFF7BAA).caja(0, 1, 1, 3, 0, 1, 0xFFD23C).pon(-3, 0, 2, 0x2E9E2E).pon(3, 0, -2, 0x2E9E2E);
                l.add(f);
                return l;
            }
            case 1: // sombrero de paja
                p.caja(-4, 4, 29, 31, -5, 3, 0xB98A34);
                disco(p, 31, 10.4f, 0xE9C46A, 0xD9A93F);
                disco(p, 32, 6.3f, 0xB3261E, 0xB3261E);
                disco(p, 33, 6.3f, 0xE9C46A, 0xD9A93F);
                disco(p, 34, 6.0f, 0xE9C46A, 0xD9A93F);
                disco(p, 35, 4.6f, 0xE9C46A, 0xD9A93F);
                break;
            case 2: // casco de obra
                p.caja(-4, 4, 29, 31, -6, 4, 0xD9A300);
                disco(p, 31, 9.2f, 0xFFC400, 0xFFC400);
                p.caja(-5, 5, 31, 32, 8, 11, 0xFFC400);
                disco(p, 32, 8.4f, 0xFFC400, 0xFFC400);
                disco(p, 33, 8.0f, 0xFFC400, 0xFFC400);
                disco(p, 34, 7.2f, 0xFFC400, 0xFFC400);
                disco(p, 35, 5.6f, 0xFFC400, 0xFFC400);
                p.caja(-1, 1, 33, 37, -6, 7, 0xFFDD55).caja(-1, 1, 36, 37, -6, -4, 0xFFDD55);
                for (int y = 33; y < 37; y++) for (int z = -8; z < 8; z++) if (y == 36 && Math.abs(z + .5f) > 5) p.quita(-1, y, z).quita(0, y, z);
                break;
            case 3: // lentes oscuros
                p.caja(2, 10, 24, 29, 8, 9, 0x101014 | BRILLO).caja(10, 11, 27, 28, 0, 9, 0x101014 | BRILLO).caja(0, 2, 27, 28, 8, 9, 0x101014 | BRILLO);
                p.espejo();
                p.pon(4, 27, 8, 0x7FD8FF | BRILLO).pon(5, 26, 8, 0x7FD8FF | BRILLO).pon(-8, 27, 8, 0x7FD8FF | BRILLO).pon(-7, 26, 8, 0x7FD8FF | BRILLO);
                break;
            case 4: // mochila
                p.caja(-4, 4, 9, 17, -10, -6, 0xC0392B).caja(-3, 3, 10, 13, -11, -10, 0x8E2A20).caja(-4, 4, 17, 18, -9, -6, 0x8E2A20).pon(-1, 13, -11, 0xFFD23C).pon(0, 13, -11, 0xFFD23C);
                p.caja(5, 6, 10, 18, -3, 3, 0x8E2A20).caja(-6, -5, 10, 18, -3, 3, 0x8E2A20);
                break;
            default: // corona: se apoya en la frente, entre los ojos
                for (int x = -4; x < 4; x++) for (int z = -4; z < 4; z++) {
                    float d = Mat.largo(x + .5f, 0, z + .5f);
                    if (d > 4.4f || d < 2.9f) continue;
                    p.caja(x, x + 1, 29, 32, z - 1, z, 0xFFC928 | BRILLO);
                    if (((x + z) & 1) == 0) p.caja(x, x + 1, 32, 35, z - 1, z, 0xFFC928 | BRILLO);
                }
                p.caja(-1, 1, 30, 32, 2, 3, 0xE0263C | BRILLO).caja(-4, -3, 30, 31, 0, 2, 0x1F8FFF | BRILLO).caja(3, 4, 30, 31, 0, 2, 0x1F8FFF | BRILLO);
        }
        l.add(p);
        return l;
    }
    private static void disco(Voxel.Pieza p, int y, float r, int c1, int c2) {
        int n = (int) Math.ceil(r) + 1;
        for (int x = -n; x < n; x++) for (int z = -n; z < n; z++)
            if (Mat.largo(x + .5f, 0, z + .5f) <= r) p.pon(x, y, z, ((x ^ z) & 1) == 0 ? c1 : c2);
    }

    /* ---------- Insectos: 3 huesos (cuerpo, ala izquierda, ala derecha), mirando a +z ---------- */

    static final int BICHOS = 12, AVISPA = 12;

    static List<Voxel.Pieza> bicho(int cual) {
        Voxel.Pieza c = new Voxel.Pieza(0, 0, 0, 0, 1);
        int ala = 0xDDF2FF | LISO;
        int largoAla = 3, anchoAla = 2, ojo = 0xC01818 | BRILLO, alaY = 2, alaZ = 0;
        switch (cual) {
            case 0: // mosca
                c.caja(-1, 1, 0, 2, -3, 1, 0x3E78B8 | BRILLO).caja(-2, 2, 0, 2, -2, 0, 0x4F93D6 | BRILLO).caja(-1, 1, 0, 2, 1, 2, 0x5C6F86);
                break;
            case 1: // zancudo
                c.caja(-1, 1, 1, 2, -4, 0, 0xE9D9B4).caja(-1, 1, 1, 2, -3, -2, 0x8A6242).caja(-1, 1, 1, 2, -1, 0, 0x8A6242).caja(-1, 1, 1, 3, 0, 2, 0xB98A5E).pon(-1, 1, 2, 0x8A6242).pon(0, 0, 3, 0x6E4A30).pon(0, 1, 2, 0x8A6242);
                for (int z = -3; z < 1; z += 2) { c.caja(1, 2, -3, 1, z, z + 1, 0x8A6242).caja(-2, -1, -3, 1, z, z + 1, 0x8A6242); }
                largoAla = 4; anchoAla = 1; ojo = 0x222222; alaZ = -1;
                break;
            case 2: // mariquita
                c.caja(-2, 2, 0, 2, -3, 1, 0xE0241B | BRILLO).caja(-1, 1, 2, 3, -2, 0, 0xE0241B | BRILLO).caja(-1, 1, 0, 2, 1, 2, 0x17171E);
                c.pon(-2, 1, -1, 0x17171E).pon(1, 1, -2, 0x17171E).pon(-1, 2, -1, 0x17171E).pon(0, 1, -3, 0x17171E).pon(-2, 1, -3, 0x17171E).pon(1, 1, 0, 0x17171E);
                ojo = 0xFFFFFF; largoAla = 3;
                break;
            case 3: // polilla
                c.caja(-1, 1, 0, 2, -3, 2, 0xA58E6F);
                ala = 0xC9B18C; largoAla = 5; anchoAla = 5; ojo = 0x222222; alaZ = -1;
                break;
            case 4: // siquisapa
                c.caja(-2, 2, 0, 3, -5, -1, 0x8A3B12 | BRILLO).caja(-1, 1, 0, 2, -1, 1, 0x6E2C0C).caja(-1, 1, 0, 2, 1, 3, 0x8A3B12).pon(-1, 0, 3, 0x3A1605).pon(0, 0, 3, 0x3A1605);
                for (int z = -1; z < 2; z++) c.pon(-2, -1, z, 0x4E1F08).pon(1, -1, z, 0x4E1F08);
                largoAla = 5; ojo = 0x17171E; alaZ = -2;
                break;
            case 5: // chicharra
                c.caja(-2, 2, 0, 3, -2, 2, 0x4F7A28).caja(-1, 1, 0, 2, -5, -2, 0x6C9A38).caja(-2, 2, 1, 2, 2, 3, 0x3C5E1E);
                largoAla = 2; anchoAla = 5; ojo = 0xFF9A1F | BRILLO; alaZ = -3;
                break;
            case 6: // libélula
                c.caja(-1, 1, 1, 2, -9, -1, 0x18A7C9 | BRILLO).caja(-1, 1, 0, 3, -1, 2, 0x0E7D99 | BRILLO).caja(-2, 2, 1, 3, 2, 3, 0x0E7D99);
                largoAla = 7; anchoAla = 4; ojo = 0xC8F04A | BRILLO; alaZ = -2;
                break;
            case 7: // saltamontes
                c.caja(-1, 1, 0, 2, -5, 2, 0x8CC63F).caja(-1, 1, 0, 3, 2, 4, 0x76AE30);
                c.caja(1, 2, 0, 3, -3, -2, 0x5E8E22).caja(-2, -1, 0, 3, -3, -2, 0x5E8E22).caja(1, 2, 2, 3, -5, -3, 0x5E8E22).caja(-2, -1, 2, 3, -5, -3, 0x5E8E22);
                ala = 0xB9E07A; largoAla = 3; anchoAla = 5; ojo = 0x17171E; alaZ = -3;
                break;
            case 8: // mariposa morfo
                c.caja(-1, 1, 0, 1, -3, 3, 0x1C1C26).pon(-1, 1, 3, 0x1C1C26).pon(0, 1, 3, 0x1C1C26);
                ala = 0x1E7BFF | BRILLO; largoAla = 7; anchoAla = 7; ojo = 0x1C1C26; alaZ = -3; alaY = 1;
                break;
            case 9: // luciérnaga
                c.caja(-1, 1, 0, 2, -2, 2, 0x3A2A20).caja(-1, 1, 0, 2, -5, -2, 0xD8FF3C | LUZ).caja(-1, 1, 0, 1, 2, 3, 0xD9602A);
                ojo = 0xF2E9D0; alaZ = -1;
                break;
            case 10: // escarabajo rinoceronte
                c.caja(-3, 3, 0, 3, -5, 1, 0x8A3F1E | BRILLO).caja(-2, 2, 3, 4, -4, 0, 0xA85228 | BRILLO).caja(-2, 2, 0, 2, 1, 3, 0x6B2F17 | BRILLO);
                c.caja(-1, 1, 2, 3, 3, 4, 0x6B2F17 | BRILLO).caja(-1, 1, 3, 5, 4, 5, 0x6B2F17 | BRILLO).caja(-1, 1, 1, 2, 3, 4, 0x6B2F17 | BRILLO);
                largoAla = 4; anchoAla = 3; alaZ = -4; ojo = 0xF2B705; alaY = 3;
                break;
            case 11: // escarabajo dorado
                c.caja(-3, 3, 0, 3, -4, 2, 0xFFC928 | BRILLO).caja(-2, 2, 3, 4, -3, 1, 0xFFE27A | BRILLO).caja(-2, 2, 0, 2, 2, 4, 0xE09A10 | BRILLO);
                for (int z = -4; z < 2; z++) c.pon(-1, 3, z, 0xE09A10 | BRILLO).pon(0, 3, z, 0xE09A10 | BRILLO);
                largoAla = 4; anchoAla = 3; alaZ = -4; ojo = 0x17171E; alaY = 3;
                break;
            default: // avispa
                for (int z = -6; z < 0; z++) c.caja(-1 - (z > -5 ? 1 : 0), 1 + (z > -5 ? 1 : 0), 0, z > -5 ? 3 : 2, z, z + 1, (z & 1) == 0 ? 0xFFC400 : 0x17171E);
                c.pon(-1, 0, -7, 0xFFFFFF).pon(0, 0, -7, 0xFFFFFF).caja(-1, 1, 0, 2, 0, 2, 0x17171E).caja(-1, 1, 0, 3, 2, 4, 0xFFC400);
                largoAla = 5; alaZ = -2; ojo = 0xE0241B | BRILLO;
        }
        int frente = 6;
        while (frente > -6 && !c.hay(0, 1, frente) && !c.hay(0, 0, frente)) frente--;
        if (cual != 1 && cual != 10 && cual != 8) c.pon(-2, 1, frente, ojo).pon(1, 1, frente, ojo);
        Voxel.Pieza a = new Voxel.Pieza(1, .8f, alaY, alaZ, 1);
        for (int x = 0; x < largoAla; x++) for (int z = 0; z < anchoAla; z++) {
            boolean punta = x == largoAla - 1 && (z == 0 || z == anchoAla - 1) && anchoAla > 2;
            if (punta || (cual == 6 && z == 1 || cual == 6 && z == 2) && x > 0) continue;
            int col = ala;
            if (cual == 8 && (x >= largoAla - 2 || z == 0 || z == anchoAla - 1)) col = 0x12122A;
            if (cual == 8 && x == largoAla - 2 && z == 3) col = 0xFFFFFF;
            if (cual == 3 && x == 2 && z == 2) col = 0x5E4A32;
            a.pon(x, 0, z, col);
        }
        List<Voxel.Pieza> l = new ArrayList<>();
        l.add(c);
        l.add(a);
        l.add(a.reflejada(2));
        return l;
    }

    /* ---------- Piezas chicas ---------- */

    static final int CORAZON = 0, GOTA = 1, ESTRELLA = 2, ZETA = 3, NOTA = 4, CUBO = 5, NUBE = 6, LENG = 7, HOJA = 8, DESTELLO = 9, CHICAS = 10;

    static List<Voxel.Pieza> chica(int cual) {
        Voxel.Pieza p = new Voxel.Pieza(0, 0, 0, -.5f, 1);
        String[] d = null;
        int col = 0xFFFFFF | LISO;
        switch (cual) {
            case CORAZON: d = new String[]{".X.X.", "XXXXX", "XXXXX", ".XXX.", "..X.."}; col = 0xFF3D5A | LISO; break;
            case ESTRELLA: d = new String[]{"..X..", ".XXX.", "XXXXX", ".XXX.", ".X.X."}; col = 0xFFD23C | LISO; break;
            case ZETA: d = new String[]{"XXXX", "..X.", ".X..", "XXXX"}; col = 0xCFE8FF | LISO; break;
            case NOTA: d = new String[]{"..XX", "..X.", "..X.", "XXX.", "XXX."}; col = 0x5FF0FF | LISO; break;
            case GOTA: p.caja(0, 1, 0, 3, 0, 1, 0x6CC8FF | LISO); break;
            case CUBO: p.pon(0, 0, 0, 0xFFFFFF); break;
            case DESTELLO: p.pon(0, 0, 0, 0xFFF2A0 | LUZ); break;
            case NUBE: {
                Voxel.Pieza n = new Voxel.Pieza(0, 0, 0, 0, 1);
                float[][] b = {{0, 0, 0, 4.2f}, {-5, -.6f, .4f, 3.2f}, {5, -.5f, -.4f, 3.3f}, {1.8f, 1.6f, -1, 3.2f}, {-8, -1.4f, 0, 2}, {8, -1.4f, 0, 2.1f}};
                for (int x = -11; x < 11; x++) for (int y = -2; y < 6; y++) for (int z = -5; z < 5; z++) for (float[] e : b)
                    if (Mat.largo(x + .5f - e[0], (y + .5f - e[1]) * 1.15f, z + .5f - e[2]) < e[3]) { n.pon(x, y, z, y < 0 ? 0xB9CBE0 : 0xF4F9FF); break; }
                List<Voxel.Pieza> l = new ArrayList<>();
                l.add(n);
                return l;
            }
            case LENG: { // hueso 0: cuerpo de largo 1 en z; hueso 1: punta
                Voxel.Pieza a = new Voxel.Pieza(0, -.5f, -.5f, 0, 1), b = new Voxel.Pieza(1, -1, -1, -1, 1);
                a.pon(0, 0, 0, LENGUA | LISO);
                b.caja(0, 2, 0, 2, 0, 2, 0xFF5A60 | LISO);
                List<Voxel.Pieza> l = new ArrayList<>();
                l.add(a);
                l.add(b);
                return l;
            }
            case HOJA: { // hoja de nenúfar: marca dónde cae la rana
                Voxel.Pieza h = new Voxel.Pieza(0, 0, 0, 0, 1);
                nenufar(h, 0, 0, 0, 9.6f, 0);
                List<Voxel.Pieza> l = new ArrayList<>();
                l.add(h);
                return l;
            }
            default: break;
        }
        if (d != null) {
            p = new Voxel.Pieza(0, -d[0].length() / 2f, -d.length / 2f, -.5f, 1);
            for (int f = 0; f < d.length; f++) for (int x = 0; x < d[f].length(); x++) if (d[f].charAt(x) == 'X') p.pon(x, d.length - 1 - f, 0, col);
        } else p = mover(p);
        List<Voxel.Pieza> l = new ArrayList<>();
        l.add(p);
        return l;
    }
    private static Voxel.Pieza mover(Voxel.Pieza p) { // centra las piezas de un cubo de ancho
        Voxel.Pieza r = new Voxel.Pieza(0, -.5f, -.5f, -.5f, 1);
        for (int y = 0; y < 4; y++) if (p.hay(0, y, 0)) r.pon(0, y, 0, p.color(0, y, 0));
        return r;
    }

    private static void nenufar(Voxel.Pieza p, int cx, int y, int cz, float r, int giro) {
        int n = (int) r + 2;
        for (int x = -n; x < n; x++) for (int z = -n; z < n; z++) {
            float a = x + .5f, b = z + .5f, d = Mat.largo(a, 0, b);
            if (d > r) continue;
            float u = giro == 0 ? b : giro == 1 ? a : -b, v = giro == 0 ? a : b;
            if (u > 1 && Math.abs(v) < u * .32f) continue; // muesca
            boolean nervio = Math.abs(a) < 1 || Math.abs(b) < 1 || Math.abs(Math.abs(a) - Math.abs(b)) < .8f;
            p.pon(cx + x, y, cz + z, d > r - 1.2f ? 0x1F8A3A : nervio ? 0x56C552 : 0x35A845);
        }
    }

    /* ---------- Terrario: claro de selva con pozo. Un cubo mide CUBO_T metros y el suelo queda en y = 0 ---------- */

    static final float CUBO_T = .024f, POZO_X = .50f, POZO_Z = -.30f, POZO_R = .30f, RADIO = .62f;

    static List<Voxel.Pieza> terrario() {
        Voxel.Pieza p = new Voxel.Pieza(0, 0, -CUBO_T, 0, CUBO_T);
        int R = 42;
        float px = POZO_X / CUBO_T, pz = POZO_Z / CUBO_T, pr = POZO_R / CUBO_T;
        for (int x = -R; x < R; x++) for (int z = -R; z < R; z++) {
            float a = x + .5f, b = z + .5f, d = Mat.largo(a, 0, b);
            float borde = R - 2 + 2.5f * (Voxel.azar(Math.floorDiv(x, 5), Math.floorDiv(z, 5), 7) - .5f);
            if (d > borde) continue;
            float q = Mat.largo(a - px, 0, b - pz) + 1.4f * Voxel.azar(x >> 1, z >> 1, 11);
            int alto = 0;
            if (d > 29 && q > pr + 4 && b < 12) alto = (int) ((d - 29) * .34f + 2.2f * Voxel.azar(Math.floorDiv(x, 4), Math.floorDiv(z, 4), 3) * Math.min(1, (d - 29) / 5));
            int col;
            if (q < pr) { alto = q < pr - 3 ? -3 : -2; col = 0x8F7A4A; }
            else if (q < pr + 1.6f) col = 0xB79B5E;
            else {
                float s = Voxel.azar(Math.floorDiv(x, 3), Math.floorDiv(z, 3), 5);
                col = s > .78f ? 0x3E8E2F : s < .16f ? 0x67B544 : 0x4FA238;
            }
            int hondo = (int) Math.min(7, 2 + (borde - d) * .55f);
            for (int y = alto; y > -hondo; y--) p.pon(x, y, z, y == alto ? col : y > alto - 2 ? 0x7A5230 : Voxel.azar(x >> 1, y, z >> 1) > .8f ? 0x6F675C : 0x5E3E24);
            if (q >= pr + 2 && alto >= 0 && d > 9) { // pastito
                float s = Voxel.azar(x, z, 21);
                if (s > .990f) { p.pon(x, alto + 1, z, 0x6DBD42); if (s > .995f) p.pon(x, alto + 2, z, 0x8FDB58); }
                else if (s < .004f) p.pon(x, alto + 1, z, s < .002f ? 0xFFF3C4 : 0xFF9CC6);
            }
        }
        // helechos, hongos, flores, tronco y piedras
        int[][] hel = {{-27, -18, 9}, {-20, -28, 11}, {-33, -3, 8}, {6, -33, 10}, {-8, -34, 8}, {30, 14, 8}, {-30, 14, 7}, {34, -24, 8}};
        for (int[] h : hel) helecho(p, h[0], suelo(p, h[0], h[1]), h[1], h[2]);
        palmera(p, -14, -36, 27, 2);
        palmera(p, 22, -34, 21, -2);
        palmera(p, -37, -12, 23, -1);
        palmera(p, 37, 14, 20, 1);
        palmera(p, -33, 24, 24, 2);
        hongo(p, -23, suelo(p, -23, -8), -8, 6, 0xE0301E);
        hongo(p, -28, suelo(p, -28, -10), -10, 4, 0xE0301E);
        hongo(p, 24, suelo(p, 24, 16), 16, 3, 0xF29A1F);
        int[][] fl = {{-18, 20, 0xF0367A}, {-22, 23, 0xFFD23C}, {16, 26, 0xFFFFFF}, {-14, -24, 0xB36BFF}, {28, 6, 0xF0367A}, {10, -25, 0xFFD23C}};
        for (int[] f : fl) {
            int y = suelo(p, f[0], f[1]);
            p.caja(f[0], f[0] + 1, y + 1, y + 4, f[1], f[1] + 1, 0x2E7D2A);
            p.caja(f[0] - 1, f[0] + 2, y + 4, y + 5, f[1], f[1] + 1, f[2]).caja(f[0], f[0] + 1, y + 4, y + 5, f[1] - 1, f[1] + 2, f[2]).pon(f[0], y + 5, f[1], 0xFFC400);
        }
        int ty = suelo(p, -6, -27) + 1;
        for (int x = -16; x < 2; x++) for (int y = -3; y < 3; y++) for (int z = -3; z < 3; z++) {
            float d = Mat.largo(0, y + .5f, z + .5f);
            if (d > 3.2f || (d < 1.9f && (x == -16 || x == 1))) continue;
            p.pon(x, ty + 2 + y, -26 + z, x == -16 || x == 1 ? 0xC79A62 : y == 2 && Voxel.azar(x, z, 4) > .4f ? 0x5FA83C : Voxel.azar(x >> 1, y, z) > .6f ? 0x6B4526 : 0x7D5230);
        }
        piedra(p, 23, -1, -22, 4);
        piedra(p, 31, 0, -1, 3);
        piedra(p, 11, 0, -20, 2);
        // plantas del pozo
        int nx = Math.round(px), nz = Math.round(pz);
        nenufar(p, nx + 2, -1, nz + 3, 4.4f, 0);
        nenufar(p, nx - 5, -1, nz - 4, 3.2f, 1);
        p.caja(nx + 1, nx + 4, 0, 1, nz + 2, nz + 5, 0xFF9CC6).pon(nx + 2, 1, nz + 3, 0xFFD23C).pon(nx + 2, 0, nz + 1, 0xFF9CC6).pon(nx + 2, 0, nz + 5, 0xFF9CC6).pon(nx, 0, nz + 3, 0xFF9CC6).pon(nx + 4, 0, nz + 3, 0xFF9CC6);
        int[][] jun = {{9, -7, 9}, {10, -5, 7}, {8, -9, 11}, {-3, -12, 8}, {-1, -12, 10}};
        for (int[] j : jun) {
            p.caja(nx + j[0], nx + j[0] + 1, -2, j[2], nz + j[1], nz + j[1] + 1, 0x4C8F2C);
            p.caja(nx + j[0], nx + j[0] + 1, j[2], j[2] + 3, nz + j[1], nz + j[1] + 1, 0x6B3F1D);
        }
        List<Voxel.Pieza> l = new ArrayList<>();
        l.add(p);
        return l;
    }
    private static int suelo(Voxel.Pieza p, int x, int z) { for (int y = 12; y > -8; y--) if (p.hay(x, y, z)) return y; return 0; }
    private static void helecho(Voxel.Pieza p, int x, int y, int z, int n) {
        int[][] d = {{1, 0}, {-1, 0}, {0, 1}, {0, -1}, {1, 1}, {-1, 1}, {1, -1}, {-1, -1}};
        for (int[] e : d) { int m = Math.round(n * (.65f + .5f * Voxel.azar(x + e[0], 1, z + e[1]))); for (int i = 0; i < m; i++) {
            float t = i / (float) m;
            int alto = Math.round(m * (float) Math.sin(t * 2.75f) * .8f);
            int cx = x + Math.round(e[0] * i * .62f), cz = z + Math.round(e[1] * i * .62f), c = i > m * .6f ? 0x5FC24A : 0x2F8F33;
            p.pon(cx, y + 1 + alto, cz, c);
            if (i > 1 && i < m - 1) { p.pon(cx + e[1], y + 1 + alto, cz - e[0], c); p.pon(cx - e[1], y + 1 + alto, cz + e[0], c); }
        } }
    }
    private static void palmera(Voxel.Pieza p, int x, int z, int n, int inclina) {
        int y = suelo(p, x, z), cx = x;
        for (int i = 0; i < n; i++) {
            cx = x + Math.round(inclina * (i / (float) n) * (i / (float) n) * 2);
            p.caja(cx - 1, cx + 1, y + 1 + i, y + 2 + i, z - 1, z + 1, i % 3 == 0 ? 0x6E4B2C : 0x8A6239);
        }
        for (int h = 0; h < 9; h++) {
            float a = h * .698f + x, sx = Mat.cos(a), sz = Mat.sen(a);
            int m = 11 + h % 3 * 2, antes = 0;
            for (int i = 0; i < m; i++) {
                float t = i / (float) m;
                int alto = Math.round(4 * Mat.sen(t * 3.6f) - 5 * t * t), c = i % 2 == 0 ? 0x3FA63A : 0x2E8A30;
                int px = cx + Math.round(sx * i), pz = z + Math.round(sz * i), w = i < 2 || i > m - 3 ? 0 : 1;
                for (int q = -w; q <= w; q++) for (int b = alto; b <= Math.max(alto, antes - 1); b++) p.pon(px + Math.round(-sz * q), y + n + 1 + b - (q == 0 ? 0 : 1), pz + Math.round(sx * q), c);
                antes = alto;
            }
        }
        p.caja(cx - 2, cx, y + n - 1, y + n + 1, z + 1, z + 3, 0xD9731A).caja(cx + 1, cx + 3, y + n - 1, y + n + 1, z, z + 2, 0xD9731A);
    }
    private static void hongo(Voxel.Pieza p, int x, int y, int z, int n, int col) {
        p.caja(x - 1, x + 1, y + 1, y + n + 1, z - 1, z + 1, 0xF4E8D0);
        for (int i = 0; i < Math.max(2, n / 2); i++) {
            float r = n * .75f - i * n * .22f + .5f;
            for (int a = -n; a < n; a++) for (int b = -n; b < n; b++) if (Mat.largo(a + .5f, 0, b + .5f) < r)
                p.pon(x + a, y + n + 1 + i, z + b, Voxel.azar(x + (a >> 1), i, z + (b >> 1)) > .8f ? 0xFFF4E0 : col);
        }
    }
    private static void piedra(Voxel.Pieza p, int x, int y, int z, int r) {
        for (int a = -r - 1; a <= r; a++) for (int b = -r; b <= r; b++) for (int c = -r; c <= r; c++)
            if (Mat.largo((a + .5f) * .85f, (b + .5f) * 1.3f, c + .5f) < r) p.pon(x + a, y + b, z + c, b > 0 && Voxel.azar(x + a, 3, z + c) > .6f ? 0x6FA05A : 0x8C8F96);
    }
}

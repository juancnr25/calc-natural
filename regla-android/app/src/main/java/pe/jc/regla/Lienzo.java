package pe.jc.regla;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.opengl.GLES20;
import android.opengl.GLUtils;

import java.nio.FloatBuffer;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Dibuja las medidas sobre la cámara. Proyecta cada punto a píxeles y traza cápsulas con borde suave,
 * así el grosor se mantiene a cualquier distancia. Sirve igual para la pantalla y para la foto.
 */
final class Lienzo {
    static final int AMBAR = 0xFFF59E0B, CIAN = 0xFF22D3EE, BLANCO = 0xFFFFFFFF, NEGRO = 0xFF000000;
    private static final int MAX = 900, F = 13;

    private static final String VS = "attribute vec2 a_pos;attribute vec4 a_seg;attribute vec3 a_par;attribute vec4 a_col;"
            + "uniform vec2 u_tam;uniform float u_y;varying highp vec2 p;varying highp vec4 s;varying highp vec3 q;varying vec4 c;"
            + "void main(){p=a_pos;s=a_seg;q=a_par;c=a_col;vec2 n=a_pos/u_tam*2.0-1.0;gl_Position=vec4(n.x,n.y*u_y,0.0,1.0);}";
    private static final String FS = "precision highp float;varying highp vec2 p;varying highp vec4 s;varying highp vec3 q;varying vec4 c;"
            + "void main(){vec2 a=p-s.xy,b=s.zw-s.xy;float l=length(b);float h=l>0.001?clamp(dot(a,b)/(l*l),0.0,1.0):0.0;"
            + "float d=length(a-b*h);float t=clamp(q.x-d+0.5,0.0,1.0);float o=clamp(q.x+q.z-d+0.5,0.0,1.0)*0.5;"
            + "if(q.y>0.0){float k=mod(h*l,q.y*2.0);float g=clamp(q.y-k+0.5,0.0,1.0);t*=g;o*=g;}"
            + "gl_FragColor=vec4(c.rgb*t,max(t,o))*c.a;}";
    private static final String VT = "attribute vec2 a_pos;attribute vec2 a_uv;uniform vec2 u_tam;uniform float u_y;varying vec2 v;"
            + "void main(){v=a_uv;vec2 n=a_pos/u_tam*2.0-1.0;gl_Position=vec4(n.x,n.y*u_y,0.0,1.0);}";
    private static final String FT = "precision mediump float;uniform sampler2D t;uniform vec4 u_col;uniform float u_lisa;varying vec2 v;"
            + "void main(){gl_FragColor=u_lisa>0.5?u_col:texture2D(t,v);}";

    private static final class Rotulo { int tex; float an, al; }
    private static final class Puesto { Rotulo r; float x, y, cos, sen, mx, my; }

    private final FloatBuffer datos = Fondo.buf(MAX * 6 * F), cuad = Fondo.buf(16), malla = Fondo.buf(38 * 3 * 4);
    private final LinkedHashMap<String, Rotulo> rotulos = new LinkedHashMap<>(32, 0.75f, true);
    private final List<Puesto> puestos = new ArrayList<>();
    private final Typeface letra;
    private int prog, uTam, uY, progT, uTamT, uYT, uCol, uLisa, n;
    private float ancho, alto, dp, signoY;
    private final float[] vp = new float[16];

    Lienzo(Typeface letra) { this.letra = letra; }

    void crear() {
        prog = Gl.programa(VS, FS, "a_pos", "a_seg", "a_par", "a_col");
        uTam = GLES20.glGetUniformLocation(prog, "u_tam");
        uY = GLES20.glGetUniformLocation(prog, "u_y");
        progT = Gl.programa(VT, FT, "a_pos", "a_uv");
        uTamT = GLES20.glGetUniformLocation(progT, "u_tam");
        uYT = GLES20.glGetUniformLocation(progT, "u_y");
        uCol = GLES20.glGetUniformLocation(progT, "u_col");
        uLisa = GLES20.glGetUniformLocation(progT, "u_lisa");
        rotulos.clear();
    }

    /** dp = píxeles por unidad de diseño; invertir pone la imagen cabeza abajo para leerla con glReadPixels. */
    void empezar(float ancho, float alto, float dp, float[] vista, boolean invertir) {
        this.ancho = ancho; this.alto = alto; this.dp = dp; this.signoY = invertir ? -1 : 1;
        System.arraycopy(vista, 0, vp, 0, 16);
        n = 0;
        datos.clear();
        puestos.clear();
    }

    private double[] recorte(double[] p) {
        double[] r = new double[4];
        for (int i = 0; i < 4; i++) r[i] = vp[i] * p[0] + vp[4 + i] * p[1] + vp[8 + i] * p[2] + vp[12 + i];
        return r;
    }
    private float[] pixel(double[] c) { return new float[]{(float) ((c[0] / c[3] * 0.5 + 0.5) * ancho), (float) ((c[1] / c[3] * 0.5 + 0.5) * alto)}; }
    private static final double CERCA = 0.03;

    private float[] proyectar(double[] p) { double[] c = recorte(p); return c[3] > CERCA ? pixel(c) : null; }

    /** Extremos del tramo en píxeles {x1,y1,x2,y2}, recortados si uno quedó detrás de la cámara. */
    private float[] tramo(double[] a, double[] b) {
        double[] ca = recorte(a), cb = recorte(b);
        if (ca[3] <= CERCA && cb[3] <= CERCA) return null;
        if (ca[3] <= CERCA) ca = mezcla(cb, ca);
        else if (cb[3] <= CERCA) cb = mezcla(ca, cb);
        float[] x = pixel(ca), y = pixel(cb);
        return new float[]{x[0], x[1], y[0], y[1]};
    }
    private static double[] mezcla(double[] dentro, double[] fuera) {
        double t = (dentro[3] - CERCA) / (dentro[3] - fuera[3]) * 0.999;
        double[] r = new double[4];
        for (int i = 0; i < 4; i++) r[i] = dentro[i] + (fuera[i] - dentro[i]) * t;
        return r;
    }

    void linea(double[] a, double[] b, float grosor, int color, float guion) {
        float[] t = tramo(a, b);
        if (t != null) capsula(t[0], t[1], t[2], t[3], grosor / 2, guion, color, 1.5f);
    }

    /** Tramo con remates, como una cota de plano. */
    void cota(double[] a, double[] b, int color, float guion) {
        float[] t = tramo(a, b);
        if (t == null) return;
        capsula(t[0], t[1], t[2], t[3], 1.6f, guion, color, 1.5f);
        float dx = t[2] - t[0], dy = t[3] - t[1], l = (float) Math.hypot(dx, dy);
        if (l < 14 * dp) return;
        float nx = -dy / l * 8 * dp, ny = dx / l * 8 * dp;
        capsula(t[0] - nx, t[1] - ny, t[0] + nx, t[1] + ny, 1.3f, 0, color, 1.5f);
        capsula(t[2] - nx, t[3] - ny, t[2] + nx, t[3] + ny, 1.3f, 0, color, 1.5f);
    }

    void vertice(double[] p, float radio, int color) {
        float[] q = proyectar(p);
        if (q != null) capsula(q[0], q[1], q[0], q[1], radio, 0, color, 2f);
    }

    /** Cruz fija al centro cuando no hay superficie. */
    void cruz(int color) {
        float x = ancho / 2, y = alto / 2, a = 7 * dp, b = 17 * dp;
        capsula(x - b, y, x - a, y, 1, 0, color, 1.5f);
        capsula(x + a, y, x + b, y, 1, 0, color, 1.5f);
        capsula(x, y - b, x, y - a, 1, 0, color, 1.5f);
        capsula(x, y + a, x, y + b, 1, 0, color, 1.5f);
    }

    /** Marca del imán: cuadro girado en una esquina, trazo a lo largo en un borde. dx, dy: desde el centro de la pantalla. */
    void marcaIman(float dx, float dy, boolean esquina, float ux, float uy, int color) {
        float x = ancho / 2 + dx, y = alto / 2 + dy, a = 11 * dp;
        if (Math.hypot(dx, dy) > 6 * dp) capsula(ancho / 2, alto / 2, ancho / 2, alto / 2, 2, 0, BLANCO, 1.5f);
        if (!esquina) { capsula(x - ux * 2 * a, y - uy * 2 * a, x + ux * 2 * a, y + uy * 2 * a, 1.2f, 0, color, 1.5f); return; }
        float[][] v = {{x, y + a}, {x + a, y}, {x, y - a}, {x - a, y}};
        for (int i = 0; i < 4; i++) capsula(v[i][0], v[i][1], v[(i + 1) % 4][0], v[(i + 1) % 4][1], 1.2f, 0, color, 1.5f);
    }

    /** Anillo apoyado en la superficie; el arco encendido muestra cuán firme está la lectura. */
    void anillo(double[] c, double[] normal, double radio, double firmeza, int color) {
        double[] u = Geo.unidad(Math.abs(normal[1]) < 0.9 ? Geo.cruz(Geo.v(0, 1, 0), normal) : Geo.cruz(Geo.v(0, 0, 1), normal));
        double[] w = Geo.cruz(normal, u);
        int pasos = 44;
        double[][] ps = new double[pasos + 1][];
        for (int i = 0; i <= pasos; i++) {
            double t = 2 * Math.PI * i / pasos;
            ps[i] = Geo.suma(c, Geo.suma(Geo.por(u, radio * Math.cos(t)), Geo.por(w, radio * Math.sin(t))));
        }
        for (int capa = 0; capa < 2; capa++) for (int i = 1; i <= pasos; i++) { // primero todo el borde oscuro, para que los tramos no se pisen
            float[] t = tramo(ps[i - 1], ps[i]);
            if (t == null) continue;
            boolean on = (i - 0.5) / pasos <= firmeza;
            capsula(t[0], t[1], t[2], t[3], (on ? 1.8f : 1f) + (capa == 0 ? 1.2f : 0), 0, capa == 0 ? NEGRO : on ? color : BLANCO, 0);
        }
        vertice(c, 2.6f, color);
    }

    private void capsula(float x1, float y1, float x2, float y2, float radio, float guion, int color, float halo) {
        if (n >= MAX) return;
        float r = radio * dp, h = halo * dp, m = r + h + 1.5f, dx = x2 - x1, dy = y2 - y1, l = (float) Math.hypot(dx, dy);
        float ux = l > 0.001f ? dx / l * m : m, uy = l > 0.001f ? dy / l * m : 0, vx = -uy, vy = ux;
        float[][] e = {{x1 - ux - vx, y1 - uy - vy}, {x1 - ux + vx, y1 - uy + vy}, {x2 + ux - vx, y2 + uy - vy}, {x2 + ux + vx, y2 + uy + vy}};
        int[] orden = {0, 1, 2, 2, 1, 3};
        float cr = Color.red(color) / 255f, cg = Color.green(color) / 255f, cb = Color.blue(color) / 255f, ca = Color.alpha(color) / 255f;
        for (int i : orden) datos.put(e[i][0]).put(e[i][1]).put(x1).put(y1).put(x2).put(y2).put(r).put(guion * dp).put(h).put(cr).put(cg).put(cb).put(ca);
        n++;
    }

    /** Relleno plano, también para contornos con entrantes. Se dibuja al instante para quedar debajo de las líneas. */
    void relleno(List<double[]> verts, int color) {
        int k = Math.min(40, verts.size());
        if (k < 3) return;
        float[][] q = new float[k][];
        for (int i = 0; i < k; i++) if ((q[i] = proyectar(verts.get(i))) == null) return;
        malla.clear();
        int puestosMalla = 0;
        for (int[] t : Triangulos.cortar(q)) for (int i : t) { malla.put(q[i][0]).put(q[i][1]).put(0).put(0); puestosMalla++; }
        if (puestosMalla == 0) return;
        usarTextura();
        GLES20.glUniform1f(uLisa, 1);
        float a = Color.alpha(color) / 255f;
        GLES20.glUniform4f(uCol, Color.red(color) / 255f * a, Color.green(color) / 255f * a, Color.blue(color) / 255f * a, a);
        apuntarMalla(malla);
        GLES20.glDrawArrays(GLES20.GL_TRIANGLES, 0, puestosMalla);
        GLES20.glDisableVertexAttribArray(1);
    }

    /** Número sobre el tramo, girado con la línea y siempre legible. */
    void rotuloTramo(double[] a, double[] b, String texto, int color) {
        float[] t = tramo(a, b);
        if (t == null) return;
        Rotulo r = rotulo(texto, color, 15);
        float dx = t[2] - t[0], dy = t[3] - t[1], l = (float) Math.hypot(dx, dy);
        float x = (t[0] + t[2]) / 2, y = (t[1] + t[3]) / 2, c = 1, s = 0;
        if (l > r.an * 1.25f) {
            c = dx / l; s = dy / l;
            if (c < -0.02f || (Math.abs(c) <= 0.02f && s < 0)) { c = -c; s = -s; }
        } else y += r.al * 0.5f + 12 * dp;
        poner(r, x, y, c, s);
    }

    void rotuloCentro(double[] p, String texto, int color) {
        float[] q = proyectar(p);
        if (q != null) poner(rotulo(texto, color, 17), q[0], q[1], 1, 0);
    }

    private void poner(Rotulo r, float x, float y, float c, float s) {
        // dentro del encuadre aunque el centro del tramo salga de la pantalla
        float mx = r.an / 2 * Math.abs(c) + r.al / 2 * Math.abs(s) + 4 * dp, my = r.an / 2 * Math.abs(s) + r.al / 2 * Math.abs(c) + 4 * dp;
        Puesto p = new Puesto();
        p.r = r;
        p.x = Math.max(mx, Math.min(ancho - mx, x));
        p.y = Math.max(my, Math.min(alto - my, y));
        p.cos = c; p.sen = s;
        p.mx = mx - 6 * dp; p.my = my - 6 * dp;
        // si no entra sin tapar a otra cifra, no se dibuja: el valor sigue en el panel
        for (Puesto q : puestos) if (Math.abs(q.x - p.x) < q.mx + p.mx && Math.abs(q.y - p.y) < q.my + p.my) return;
        puestos.add(p);
    }

    private Rotulo rotulo(String texto, int color, float tam) {
        String clave = texto + color + tam + dp;
        Rotulo r = rotulos.get(clave);
        if (r != null) return r;
        Paint pt = new Paint(Paint.ANTI_ALIAS_FLAG);
        pt.setTypeface(letra);
        pt.setHinting(Paint.HINTING_OFF);
        pt.setSubpixelText(true);
        pt.setTextSize(tam * dp);
        pt.setTextAlign(Paint.Align.CENTER);
        Paint.FontMetrics fm = pt.getFontMetrics();
        int an = (int) Math.ceil(pt.measureText(texto) + 14 * dp), al = (int) Math.ceil(tam * dp * 1.62f);
        Bitmap bm = Bitmap.createBitmap(an, al, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(bm);
        pt.setColor(0xE6000000);
        cv.drawRoundRect(new RectF(0, 0, an, al), 4 * dp, 4 * dp, pt);
        pt.setColor(color);
        cv.drawText(texto, an / 2f, al / 2f - (fm.ascent + fm.descent) / 2, pt);
        r = new Rotulo();
        r.an = an; r.al = al;
        int[] t = new int[1];
        if (rotulos.size() >= 48) {
            Map.Entry<String, Rotulo> viejo = rotulos.entrySet().iterator().next();
            t[0] = viejo.getValue().tex;
            rotulos.remove(viejo.getKey());
        } else GLES20.glGenTextures(1, t, 0);
        r.tex = t[0];
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0);
        GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, r.tex);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(GLES20.GL_TEXTURE_2D, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
        GLUtils.texImage2D(GLES20.GL_TEXTURE_2D, 0, bm, 0);
        bm.recycle();
        rotulos.put(clave, r);
        return r;
    }

    private void usarTextura() {
        GLES20.glEnable(GLES20.GL_BLEND);
        GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA);
        GLES20.glUseProgram(progT);
        GLES20.glUniform2f(uTamT, ancho, alto);
        GLES20.glUniform1f(uYT, signoY);
    }

    private static void apuntarMalla(FloatBuffer b) {
        GLES20.glEnableVertexAttribArray(0);
        GLES20.glEnableVertexAttribArray(1);
        b.position(0);
        GLES20.glVertexAttribPointer(0, 2, GLES20.GL_FLOAT, false, 16, b);
        b.position(2);
        GLES20.glVertexAttribPointer(1, 2, GLES20.GL_FLOAT, false, 16, b);
    }

    void terminar() {
        if (n > 0) {
            GLES20.glEnable(GLES20.GL_BLEND);
            GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA);
            GLES20.glUseProgram(prog);
            GLES20.glUniform2f(uTam, ancho, alto);
            GLES20.glUniform1f(uY, signoY);
            int[] tam = {2, 4, 3, 4};
            for (int i = 0, o = 0; i < 4; o += tam[i++]) {
                datos.position(o);
                GLES20.glEnableVertexAttribArray(i);
                GLES20.glVertexAttribPointer(i, tam[i], GLES20.GL_FLOAT, false, F * 4, datos);
            }
            GLES20.glDrawArrays(GLES20.GL_TRIANGLES, 0, n * 6);
            for (int i = 1; i < 4; i++) GLES20.glDisableVertexAttribArray(i);
        }
        if (puestos.isEmpty()) return;
        usarTextura();
        GLES20.glUniform1f(uLisa, 0);
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0);
        for (Puesto p : puestos) {
            float a = p.r.an / 2, b = p.r.al / 2;
            float[][] e = {{-a, -b, 0, 1}, {a, -b, 1, 1}, {-a, b, 0, 0}, {a, b, 1, 0}};
            cuad.clear();
            for (float[] q : e) cuad.put(p.x + q[0] * p.cos - q[1] * p.sen).put(p.y + q[0] * p.sen + q[1] * p.cos).put(q[2]).put(q[3]);
            GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, p.r.tex);
            apuntarMalla(cuad);
            GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4);
        }
        GLES20.glDisableVertexAttribArray(1);
    }
}

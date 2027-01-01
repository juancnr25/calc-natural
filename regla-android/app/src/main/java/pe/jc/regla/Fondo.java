package pe.jc.regla;

import android.opengl.GLES11Ext;
import android.opengl.GLES20;

import com.google.ar.core.Coordinates2d;
import com.google.ar.core.Frame;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;

/** Dibuja la imagen de la cámara detrás de las medidas. */
final class Fondo {
    private static final String VS = "attribute vec2 a_pos;attribute vec2 a_uv;uniform float u_y;varying vec2 v;"
            + "void main(){v=a_uv;gl_Position=vec4(a_pos.x,a_pos.y*u_y,0.0,1.0);}";
    private static final String FS = "#extension GL_OES_EGL_image_external : require\nprecision mediump float;"
            + "uniform samplerExternalOES t;varying vec2 v;void main(){gl_FragColor=vec4(texture2D(t,v).rgb,1.0);}";
    // lupa redonda: aumenta el recorte y marca el punto con una cruz abierta al centro
    private static final String VL = "attribute vec2 a_pos;attribute vec2 a_uv;uniform vec4 u_caja;varying vec2 v;varying vec2 q;"
            + "void main(){v=a_uv;q=a_pos;gl_Position=vec4(u_caja.xy+a_pos*u_caja.zw,0.0,1.0);}";
    private static final String FL = "#extension GL_OES_EGL_image_external : require\nprecision highp float;"
            + "uniform samplerExternalOES t;uniform float u_r;uniform vec3 u_col;varying vec2 v;varying vec2 q;"
            + "void main(){vec2 p=q*u_r;float d=length(p);vec3 c=texture2D(t,v).rgb;"
            + "float x=min(abs(p.x),abs(p.y)),l=max(abs(p.x),abs(p.y)),e=u_r/56.0;"
            + "float luz=(1.0-smoothstep(0.5*e,1.0*e,x))*step(5.0*e,l)*step(l,22.0*e);"
            + "float som=(1.0-smoothstep(1.3*e,2.0*e,x))*step(4.0*e,l)*step(l,23.0*e);"
            + "c=mix(mix(c,vec3(0.0),som*0.7),u_col,luz);"
            + "float aro=smoothstep(u_r-3.5*e,u_r-2.5*e,d);c=mix(c,vec3(1.0),aro);"
            + "float a=1.0-smoothstep(u_r-1.5*e,u_r-0.3*e,d);gl_FragColor=vec4(c*a,a);}";
    private static final float[] NDC = {-1, -1, 1, -1, -1, 1, 1, 1};

    private final FloatBuffer pos = buf(8).put(NDC), uv = buf(8), uvRecorte = buf(8);
    private final float[] uvs = new float[8];
    private int textura, prog, uY, progL, uCaja, uR, uColor;
    private boolean listo;

    static FloatBuffer buf(int n) { return ByteBuffer.allocateDirect(n * 4).order(ByteOrder.nativeOrder()).asFloatBuffer(); }

    void crear() {
        int[] t = new int[1];
        GLES20.glGenTextures(1, t, 0);
        textura = t[0];
        int k = GLES11Ext.GL_TEXTURE_EXTERNAL_OES;
        GLES20.glBindTexture(k, textura);
        GLES20.glTexParameteri(k, GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(k, GLES20.GL_TEXTURE_WRAP_T, GLES20.GL_CLAMP_TO_EDGE);
        GLES20.glTexParameteri(k, GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_LINEAR);
        GLES20.glTexParameteri(k, GLES20.GL_TEXTURE_MAG_FILTER, GLES20.GL_LINEAR);
        prog = Gl.programa(VS, FS, "a_pos", "a_uv");
        uY = GLES20.glGetUniformLocation(prog, "u_y");
        progL = Gl.programa(VL, FL, "a_pos", "a_uv");
        uCaja = GLES20.glGetUniformLocation(progL, "u_caja");
        uR = GLES20.glGetUniformLocation(progL, "u_r");
        uColor = GLES20.glGetUniformLocation(progL, "u_col");
        listo = false;
    }

    int textura() { return textura; }

    void actualizar(Frame f) {
        if (listo && !f.hasDisplayGeometryChanged()) return;
        f.transformCoordinates2d(Coordinates2d.OPENGL_NORMALIZED_DEVICE_COORDINATES, NDC, Coordinates2d.TEXTURE_NORMALIZED, uvs);
        uv.position(0);
        uv.put(uvs);
        listo = true;
    }

    /** Coordenada de textura (0: u, 1: v) de un punto de la pantalla, con (0, 0) abajo a la izquierda y (1, 1) arriba a la derecha. */
    double enTextura(int eje, double a, double b) { return uvs[eje] + a * (uvs[2 + eje] - uvs[eje]) + b * (uvs[4 + eje] - uvs[eje]); }

    void dibujar(boolean invertir) {
        if (!listo) return;
        GLES20.glDisable(GLES20.GL_BLEND);
        GLES20.glUseProgram(prog);
        GLES20.glUniform1f(uY, invertir ? -1 : 1);
        cuadro(uv);
    }

    /** Llena el destino actual con un trozo de la imagen. Centro y medios lados en coordenadas de pantalla, de -1 a 1. */
    void dibujarRecorte(float cx, float cy, float mx, float my) {
        if (!listo) return;
        recortar(cx, cy, mx, my);
        GLES20.glDisable(GLES20.GL_BLEND);
        GLES20.glUseProgram(prog);
        GLES20.glUniform1f(uY, 1);
        cuadro(uvRecorte);
    }

    /** Lupa de radio r píxeles con centro (x, y), en píxeles desde abajo, mirando al punto (cx, cy) con medios lados (mx, my). */
    void dibujarLupa(float x, float y, float r, float ancho, float alto, float cx, float cy, float mx, float my, int color) {
        if (!listo) return;
        recortar(cx, cy, mx, my);
        GLES20.glEnable(GLES20.GL_BLEND);
        GLES20.glBlendFunc(GLES20.GL_ONE, GLES20.GL_ONE_MINUS_SRC_ALPHA);
        GLES20.glUseProgram(progL);
        GLES20.glUniform4f(uCaja, 2 * x / ancho - 1, 2 * y / alto - 1, 2 * r / ancho, 2 * r / alto);
        GLES20.glUniform1f(uR, r);
        GLES20.glUniform3f(uColor, (color >> 16 & 255) / 255f, (color >> 8 & 255) / 255f, (color & 255) / 255f);
        cuadro(uvRecorte);
    }

    private void recortar(float cx, float cy, float mx, float my) {
        uvRecorte.position(0);
        for (int i = 0; i < 4; i++) {
            float a = (cx + NDC[2 * i] * mx + 1) / 2, b = (cy + NDC[2 * i + 1] * my + 1) / 2;
            for (int k = 0; k < 2; k++) uvRecorte.put(uvs[k] + a * (uvs[2 + k] - uvs[k]) + b * (uvs[4 + k] - uvs[k]));
        }
    }

    private void cuadro(FloatBuffer uv) {
        GLES20.glActiveTexture(GLES20.GL_TEXTURE0);
        GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, textura);
        pos.position(0);
        uv.position(0);
        GLES20.glEnableVertexAttribArray(0);
        GLES20.glEnableVertexAttribArray(1);
        GLES20.glVertexAttribPointer(0, 2, GLES20.GL_FLOAT, false, 0, pos);
        GLES20.glVertexAttribPointer(1, 2, GLES20.GL_FLOAT, false, 0, uv);
        GLES20.glDrawArrays(GLES20.GL_TRIANGLE_STRIP, 0, 4);
        GLES20.glDisableVertexAttribArray(1);
    }
}

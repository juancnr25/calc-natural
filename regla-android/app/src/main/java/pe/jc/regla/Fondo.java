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
    private static final float[] NDC = {-1, -1, 1, -1, -1, 1, 1, 1};

    private final FloatBuffer pos = buf(8).put(NDC), uv = buf(8);
    private final float[] uvs = new float[8];
    private int textura, prog, uY;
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

    void dibujar(boolean invertir) {
        if (!listo) return;
        GLES20.glDisable(GLES20.GL_BLEND);
        GLES20.glUseProgram(prog);
        GLES20.glUniform1f(uY, invertir ? -1 : 1);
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

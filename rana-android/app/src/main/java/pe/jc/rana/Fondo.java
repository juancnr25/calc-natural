package pe.jc.rana;

import android.opengl.GLES11Ext;
import android.opengl.GLES30;

import com.google.ar.core.Coordinates2d;
import com.google.ar.core.Frame;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;

/** Pinta la imagen de la cámara detrás de la rana. */
final class Fondo {
    private static final String VS = "#version 300 es\nlayout(location=0) in vec2 a_pos; layout(location=1) in vec2 a_uv; out vec2 v; void main(){ v=a_uv; gl_Position=vec4(a_pos,0.0,1.0); }";
    private static final String FS = "#version 300 es\n#extension GL_OES_EGL_image_external_essl3 : require\nprecision mediump float; uniform samplerExternalOES t; in vec2 v; out vec4 o; void main(){ o=vec4(texture(t,v).rgb,1.0); }";
    private static final float[] NDC = {-1, -1, 1, -1, -1, 1, 1, 1};

    private final FloatBuffer pos = buf(8).put(NDC), uv = buf(8);
    private final float[] uvs = new float[8];
    private int textura, prog;
    private boolean listo;

    static FloatBuffer buf(int n) { return ByteBuffer.allocateDirect(n * 4).order(ByteOrder.nativeOrder()).asFloatBuffer(); }

    void crear() {
        int[] t = new int[1];
        GLES30.glGenTextures(1, t, 0);
        textura = t[0];
        int k = GLES11Ext.GL_TEXTURE_EXTERNAL_OES;
        GLES30.glBindTexture(k, textura);
        GLES30.glTexParameteri(k, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE);
        GLES30.glTexParameteri(k, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE);
        GLES30.glTexParameteri(k, GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_LINEAR);
        GLES30.glTexParameteri(k, GLES30.GL_TEXTURE_MAG_FILTER, GLES30.GL_LINEAR);
        prog = Gl.programa(VS, FS);
        listo = false;
    }
    int textura() { return textura; }
    void reiniciar() { listo = false; }

    void actualizar(Frame f) {
        if (listo && !f.hasDisplayGeometryChanged()) return;
        f.transformCoordinates2d(Coordinates2d.OPENGL_NORMALIZED_DEVICE_COORDINATES, NDC, Coordinates2d.TEXTURE_NORMALIZED, uvs);
        uv.position(0);
        uv.put(uvs);
        listo = true;
    }

    void dibujar() {
        if (!listo) return;
        GLES30.glDisable(GLES30.GL_BLEND);
        GLES30.glDisable(GLES30.GL_DEPTH_TEST);
        GLES30.glDisable(GLES30.GL_CULL_FACE);
        GLES30.glBindVertexArray(0);
        GLES30.glBindBuffer(GLES30.GL_ARRAY_BUFFER, 0);
        GLES30.glUseProgram(prog);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
        GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, textura);
        pos.position(0);
        uv.position(0);
        GLES30.glEnableVertexAttribArray(0);
        GLES30.glEnableVertexAttribArray(1);
        GLES30.glVertexAttribPointer(0, 2, GLES30.GL_FLOAT, false, 0, pos);
        GLES30.glVertexAttribPointer(1, 2, GLES30.GL_FLOAT, false, 0, uv);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4);
        GLES30.glDisableVertexAttribArray(0);
        GLES30.glDisableVertexAttribArray(1);
    }
}

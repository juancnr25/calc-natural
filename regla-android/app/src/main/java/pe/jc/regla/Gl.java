package pe.jc.regla;

import android.opengl.GLES20;
import android.util.Log;

final class Gl {
    private Gl() {}

    static int programa(String vs, String fs, String... atributos) {
        int p = GLES20.glCreateProgram();
        GLES20.glAttachShader(p, sombra(GLES20.GL_VERTEX_SHADER, vs));
        GLES20.glAttachShader(p, sombra(GLES20.GL_FRAGMENT_SHADER, fs));
        for (int i = 0; i < atributos.length; i++) GLES20.glBindAttribLocation(p, i, atributos[i]);
        GLES20.glLinkProgram(p);
        int[] ok = new int[1];
        GLES20.glGetProgramiv(p, GLES20.GL_LINK_STATUS, ok, 0);
        if (ok[0] == 0) throw new RuntimeException("GL: " + GLES20.glGetProgramInfoLog(p));
        return p;
    }

    private static int sombra(int tipo, String src) {
        int s = GLES20.glCreateShader(tipo);
        GLES20.glShaderSource(s, src);
        GLES20.glCompileShader(s);
        int[] ok = new int[1];
        GLES20.glGetShaderiv(s, GLES20.GL_COMPILE_STATUS, ok, 0);
        if (ok[0] == 0) throw new RuntimeException("GL: " + GLES20.glGetShaderInfoLog(s));
        return s;
    }

    static void revisar(String donde) {
        int e = GLES20.glGetError();
        if (e != GLES20.GL_NO_ERROR) Log.w("ReglaAR", "GL " + donde + ": 0x" + Integer.toHexString(e));
    }
}

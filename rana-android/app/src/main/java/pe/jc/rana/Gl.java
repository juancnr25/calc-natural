package pe.jc.rana;

import android.opengl.GLES30;

import java.nio.ByteBuffer;
import java.util.List;

final class Gl {
    private Gl() {}

    static int programa(String vs, String fs) {
        int p = GLES30.glCreateProgram();
        GLES30.glAttachShader(p, sombra(GLES30.GL_VERTEX_SHADER, vs));
        GLES30.glAttachShader(p, sombra(GLES30.GL_FRAGMENT_SHADER, fs));
        GLES30.glLinkProgram(p);
        int[] ok = new int[1];
        GLES30.glGetProgramiv(p, GLES30.GL_LINK_STATUS, ok, 0);
        if (ok[0] == 0) throw new RuntimeException("GL: " + GLES30.glGetProgramInfoLog(p));
        return p;
    }
    private static int sombra(int tipo, String src) {
        int s = GLES30.glCreateShader(tipo);
        GLES30.glShaderSource(s, src);
        GLES30.glCompileShader(s);
        int[] ok = new int[1];
        GLES30.glGetShaderiv(s, GLES30.GL_COMPILE_STATUS, ok, 0);
        if (ok[0] == 0) throw new RuntimeException("GL: " + GLES30.glGetShaderInfoLog(s));
        return s;
    }
    static int u(int p, String n) { return GLES30.glGetUniformLocation(p, n); }

    /** Malla subida a la tarjeta gráfica. */
    static final class Objeto {
        final int vao, n;
        private final int vb, ib;
        Objeto(List<Voxel.Pieza> piezas, float variacion) {
            Voxel.Malla m = Voxel.malla(piezas, variacion);
            int[] a = new int[1], b = new int[2];
            GLES30.glGenVertexArrays(1, a, 0);
            GLES30.glGenBuffers(2, b, 0);
            vao = a[0]; vb = b[0]; ib = b[1];
            n = m.caras * 6;
            GLES30.glBindVertexArray(vao);
            subir(GLES30.GL_ARRAY_BUFFER, vb, m.vertices);
            subir(GLES30.GL_ELEMENT_ARRAY_BUFFER, ib, m.indices);
            int s = Voxel.BYTES;
            GLES30.glVertexAttribPointer(0, 3, GLES30.GL_FLOAT, false, s, 0);
            GLES30.glVertexAttribPointer(1, 3, GLES30.GL_BYTE, true, s, 12);
            GLES30.glVertexAttribPointer(2, 3, GLES30.GL_UNSIGNED_BYTE, true, s, 16);
            GLES30.glVertexAttribPointer(3, 4, GLES30.GL_UNSIGNED_BYTE, true, s, 20);
            GLES30.glVertexAttribPointer(4, 1, GLES30.GL_UNSIGNED_BYTE, false, s, 24);
            for (int i = 0; i < 5; i++) GLES30.glEnableVertexAttribArray(i);
            GLES30.glBindVertexArray(0);
        }
        private static void subir(int donde, int id, ByteBuffer d) {
            GLES30.glBindBuffer(donde, id);
            GLES30.glBufferData(donde, d.remaining(), d, GLES30.GL_STATIC_DRAW);
        }
        void dibujar(int copias) {
            GLES30.glBindVertexArray(vao);
            GLES30.glDrawElementsInstanced(GLES30.GL_TRIANGLES, n, GLES30.GL_UNSIGNED_INT, 0, copias);
        }
        void borrar() {
            GLES30.glDeleteVertexArrays(1, new int[]{vao}, 0);
            GLES30.glDeleteBuffers(2, new int[]{vb, ib}, 0);
        }
    }
}

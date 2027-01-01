package android.opengl;

import java.lang.foreign.*;
import java.lang.invoke.MethodHandle;
import java.nio.Buffer;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/** Doble de GLES30 para la PC: llama a la biblioteca GLES de Linux. Así el mismo código de dibujo se prueba sin celular. */
public final class GLES30 {
    public static final int GL_VERTEX_SHADER = 0x8B31, GL_FRAGMENT_SHADER = 0x8B30, GL_LINK_STATUS = 0x8B82, GL_COMPILE_STATUS = 0x8B81, GL_ARRAY_BUFFER = 0x8892, GL_ELEMENT_ARRAY_BUFFER = 0x8893,
            GL_STATIC_DRAW = 0x88E4, GL_FLOAT = 0x1406, GL_BYTE = 0x1400, GL_UNSIGNED_BYTE = 0x1401, GL_UNSIGNED_INT = 0x1405, GL_TRIANGLES = 4, GL_TRIANGLE_STRIP = 5,
            GL_TEXTURE0 = 0x84C0, GL_TEXTURE1 = 0x84C1, GL_TEXTURE2 = 0x84C2, GL_TEXTURE_2D = 0x0DE1, GL_R8 = 0x8229, GL_RED = 0x1903, GL_R16F = 0x822D, GL_FRAMEBUFFER = 0x8D40, GL_COLOR_ATTACHMENT0 = 0x8CE0,
            GL_LINEAR = 0x2601, GL_NEAREST = 0x2600, GL_TEXTURE_MIN_FILTER = 0x2801, GL_TEXTURE_MAG_FILTER = 0x2800, GL_TEXTURE_WRAP_S = 0x2802, GL_TEXTURE_WRAP_T = 0x2803, GL_CLAMP_TO_EDGE = 0x812F,
            GL_UNPACK_ALIGNMENT = 0x0CF5, GL_DEPTH_TEST = 0x0B71, GL_CULL_FACE = 0x0B44, GL_BLEND = 0x0BE2, GL_MAX = 0x8008, GL_FUNC_ADD = 0x8006, GL_ONE = 1, GL_SRC_ALPHA = 0x0302, GL_ONE_MINUS_SRC_ALPHA = 0x0303,
            GL_COLOR_BUFFER_BIT = 0x4000, GL_DEPTH_BUFFER_BIT = 0x100, GL_LEQUAL = 0x0203, GL_RGBA = 0x1908, GL_NO_ERROR = 0;

    private static final Linker L = Linker.nativeLinker();
    private static final Arena A = Arena.global();
    private static final SymbolLookup GL = SymbolLookup.libraryLookup("libGLESv2.so.2", A), EGL = SymbolLookup.libraryLookup("libEGL.so.1", A);
    private static final Map<String, MethodHandle> H = new HashMap<>();

    /** firma: una letra por dato, la primera es lo que devuelve. i entero, f flotante, p puntero, l largo, v nada. */
    private static Object c(String n, String firma, Object... a) {
        try {
            MethodHandle h = H.computeIfAbsent(n, k -> {
                MemoryLayout[] m = new MemoryLayout[firma.length() - 1];
                for (int i = 0; i < m.length; i++) m[i] = tipo(firma.charAt(i + 1));
                MemorySegment s = GL.find(k).or(() -> EGL.find(k)).orElseThrow(() -> new RuntimeException(k));
                return L.downcallHandle(s, firma.charAt(0) == 'v' ? FunctionDescriptor.ofVoid(m) : FunctionDescriptor.of(tipo(firma.charAt(0)), m));
            });
            return h.invokeWithArguments(a);
        } catch (Throwable t) { throw new RuntimeException(n, t); }
    }
    private static MemoryLayout tipo(char c) { return c == 'i' ? ValueLayout.JAVA_INT : c == 'f' ? ValueLayout.JAVA_FLOAT : c == 'l' ? ValueLayout.JAVA_LONG : ValueLayout.ADDRESS; }
    private static MemorySegment s(Buffer b) { return b == null ? MemorySegment.NULL : MemorySegment.ofBuffer(b); }
    private static MemorySegment f(Arena t, float[] v, int o, int n) { MemorySegment m = t.allocate(n * 4L, 4); MemorySegment.copy(v, o, m, ValueLayout.JAVA_FLOAT, 0, n); return m; }

    /* ---------- Contexto sin ventana ---------- */
    public static void abrir(int w, int h) {
        try (Arena t = Arena.ofConfined()) {
            MemorySegment d = (MemorySegment) c("eglGetPlatformDisplay", "pipp", 0x31DD, MemorySegment.NULL, MemorySegment.NULL);
            if ((int) c("eglInitialize", "ippp", d, MemorySegment.NULL, MemorySegment.NULL) == 0) throw new RuntimeException("eglInitialize");
            c("eglBindAPI", "ii", 0x30A0);
            MemorySegment at = t.allocateArray(ValueLayout.JAVA_INT, 0x3033, 1, 0x3040, 0x40, 0x3024, 8, 0x3023, 8, 0x3022, 8, 0x3021, 8, 0x3025, 24, 0x3038);
            MemorySegment cf = t.allocate(ValueLayout.ADDRESS), n = t.allocate(ValueLayout.JAVA_INT);
            c("eglChooseConfig", "ipppip", d, at, cf, 1, n);
            if (n.get(ValueLayout.JAVA_INT, 0) == 0) throw new RuntimeException("sin configuración EGL");
            MemorySegment cfg = cf.get(ValueLayout.ADDRESS, 0);
            MemorySegment cx = (MemorySegment) c("eglCreateContext", "ppppp", d, cfg, MemorySegment.NULL, t.allocateArray(ValueLayout.JAVA_INT, 0x3098, 3, 0x3038));
            MemorySegment sf = (MemorySegment) c("eglCreatePbufferSurface", "pppp", d, cfg, t.allocateArray(ValueLayout.JAVA_INT, 0x3057, w, 0x3056, h, 0x3038));
            if ((int) c("eglMakeCurrent", "ipppp", d, sf, sf, cx) == 0) throw new RuntimeException("eglMakeCurrent");
        }
    }
    public static String texto(int q) { return ((MemorySegment) c("glGetString", "pi", q)).reinterpret(400).getUtf8String(0); }

    /* ---------- Funciones ---------- */
    public static int glGetError() { return (int) c("glGetError", "i"); }
    public static int glCreateProgram() { return (int) c("glCreateProgram", "i"); }
    public static int glCreateShader(int t) { return (int) c("glCreateShader", "ii", t); }
    public static void glAttachShader(int p, int s) { c("glAttachShader", "vii", p, s); }
    public static void glLinkProgram(int p) { c("glLinkProgram", "vi", p); }
    public static void glCompileShader(int p) { c("glCompileShader", "vi", p); }
    public static void glUseProgram(int p) { c("glUseProgram", "vi", p); }
    /** Con -Dmedia=true imita a las GPU de celular, que calculan mediump en 16 bits y vuelven cero lo muy chico. La PC usa 32 bits y esconde esas fallas. */
    private static String media(String src) {
        if (!Boolean.getBoolean("media") || src.contains("gl_Position")) return src;
        return src.replace("normalize(", "nor16(").replaceFirst("precision (mediump|highp) float;", "precision highp float;\n"
            + "float f16(float x){ return abs(x)<6.1035e-5?0.0:unpackHalf2x16(packHalf2x16(vec2(x,0.0))).x; }\n"
            + "vec3 nor16(vec3 v){ v=vec3(f16(v.x),f16(v.y),f16(v.z)); float d=f16(f16(f16(v.x*v.x)+f16(v.y*v.y))+f16(v.z*v.z)); return d==0.0?vec3(uintBitsToFloat(0x7fc00000u)):v*inversesqrt(d); }\n");
    }
    public static void glShaderSource(int s, String fuente) {
        String src = media(fuente);
        try (Arena t = Arena.ofConfined()) { MemorySegment pp = t.allocate(ValueLayout.ADDRESS); pp.set(ValueLayout.ADDRESS, 0, t.allocateUtf8String(src)); c("glShaderSource", "viipp", s, 1, pp, MemorySegment.NULL); }
    }
    private static void iv(String n, int p, int q, int[] r, int o) { try (Arena t = Arena.ofConfined()) { MemorySegment m = t.allocate(ValueLayout.JAVA_INT); c(n, "viip", p, q, m); r[o] = m.get(ValueLayout.JAVA_INT, 0); } }
    public static void glGetProgramiv(int p, int q, int[] r, int o) { iv("glGetProgramiv", p, q, r, o); }
    public static void glGetShaderiv(int p, int q, int[] r, int o) { iv("glGetShaderiv", p, q, r, o); }
    private static String log(String n, int p) { try (Arena t = Arena.ofConfined()) { MemorySegment m = t.allocate(4096); c(n, "viipp", p, 4096, MemorySegment.NULL, m); return m.getUtf8String(0); } }
    public static String glGetProgramInfoLog(int p) { return log("glGetProgramInfoLog", p); }
    public static String glGetShaderInfoLog(int p) { return log("glGetShaderInfoLog", p); }
    public static int glGetUniformLocation(int p, String n) { try (Arena t = Arena.ofConfined()) { return (int) c("glGetUniformLocation", "iip", p, t.allocateUtf8String(n)); } }
    private static void gen(String n, int k, int[] r, int o) { try (Arena t = Arena.ofConfined()) { MemorySegment m = t.allocate(k * 4L, 4); c(n, "vip", k, m); for (int i = 0; i < k; i++) r[o + i] = m.getAtIndex(ValueLayout.JAVA_INT, i); } }
    private static void del(String n, int k, int[] r, int o) { try (Arena t = Arena.ofConfined()) { MemorySegment m = t.allocate(k * 4L, 4); for (int i = 0; i < k; i++) m.setAtIndex(ValueLayout.JAVA_INT, i, r[o + i]); c(n, "vip", k, m); } }
    public static void glGenVertexArrays(int n, int[] r, int o) { gen("glGenVertexArrays", n, r, o); }
    public static void glGenBuffers(int n, int[] r, int o) { gen("glGenBuffers", n, r, o); }
    public static void glGenTextures(int n, int[] r, int o) { gen("glGenTextures", n, r, o); }
    public static void glGenFramebuffers(int n, int[] r, int o) { gen("glGenFramebuffers", n, r, o); }
    public static void glDeleteVertexArrays(int n, int[] r, int o) { del("glDeleteVertexArrays", n, r, o); }
    public static void glDeleteBuffers(int n, int[] r, int o) { del("glDeleteBuffers", n, r, o); }
    public static void glBindVertexArray(int v) { c("glBindVertexArray", "vi", v); }
    public static void glBindBuffer(int a, int b) { c("glBindBuffer", "vii", a, b); }
    public static void glBufferData(int a, int n, Buffer b, int u) { c("glBufferData", "vilpi", a, (long) n, s(b), u); }
    public static void glVertexAttribPointer(int i, int n, int t, boolean norm, int st, int o) { c("glVertexAttribPointer", "viiiiip", i, n, t, norm ? 1 : 0, st, MemorySegment.ofAddress(o)); }
    public static void glEnableVertexAttribArray(int i) { c("glEnableVertexAttribArray", "vi", i); }
    public static void glDrawElementsInstanced(int m, int n, int t, int o, int k) { c("glDrawElementsInstanced", "viiipi", m, n, t, MemorySegment.ofAddress(o), k); }
    public static void glDrawArrays(int m, int a, int n) { c("glDrawArrays", "viii", m, a, n); }
    public static void glActiveTexture(int t) { c("glActiveTexture", "vi", t); }
    public static void glBindTexture(int a, int b) { c("glBindTexture", "vii", a, b); }
    public static void glTexParameteri(int a, int b, int d) { c("glTexParameteri", "viii", a, b, d); }
    public static void glTexImage2D(int a, int l, int f, int w, int h, int b, int fo, int t, Buffer d) { c("glTexImage2D", "viiiiiiiip", a, l, f, w, h, b, fo, t, s(d)); }
    public static void glPixelStorei(int a, int b) { c("glPixelStorei", "vii", a, b); }
    public static void glBindFramebuffer(int a, int b) { c("glBindFramebuffer", "vii", a, b); }
    public static void glFramebufferTexture2D(int a, int b, int t, int x, int l) { c("glFramebufferTexture2D", "viiiii", a, b, t, x, l); }
    public static void glViewport(int a, int b, int w, int h) { c("glViewport", "viiii", a, b, w, h); }
    public static void glEnable(int a) { c("glEnable", "vi", a); }
    public static void glDisable(int a) { c("glDisable", "vi", a); }
    public static void glBlendEquation(int a) { c("glBlendEquation", "vi", a); }
    public static void glBlendFunc(int a, int b) { c("glBlendFunc", "vii", a, b); }
    public static void glBlendFuncSeparate(int a, int b, int d, int e) { c("glBlendFuncSeparate", "viiii", a, b, d, e); }
    public static void glClearColor(float r, float g, float b, float a) { c("glClearColor", "vffff", r, g, b, a); }
    public static void glClear(int a) { c("glClear", "vi", a); }
    public static void glDepthFunc(int a) { c("glDepthFunc", "vi", a); }
    public static void glDepthMask(boolean b) { c("glDepthMask", "vi", b ? 1 : 0); }
    public static void glUniform1i(int u, int v) { c("glUniform1i", "vii", u, v); }
    public static void glUniform1f(int u, float v) { c("glUniform1f", "vif", u, v); }
    public static void glUniform2f(int u, float a, float b) { c("glUniform2f", "viff", u, a, b); }
    public static void glUniform3f(int u, float a, float b, float d) { c("glUniform3f", "vifff", u, a, b, d); }
    public static void glUniform4f(int u, float a, float b, float d, float e) { c("glUniform4f", "viffff", u, a, b, d, e); }
    private static void fv(String n, int u, int k, float[] v, int o, int w) { try (Arena t = Arena.ofConfined()) { c(n, "viip", u, k, f(t, v, o, k * w)); } }
    public static void glUniform2fv(int u, int n, float[] v, int o) { fv("glUniform2fv", u, n, v, o, 2); }
    public static void glUniform3fv(int u, int n, float[] v, int o) { fv("glUniform3fv", u, n, v, o, 3); }
    public static void glUniform4fv(int u, int n, float[] v, int o) { fv("glUniform4fv", u, n, v, o, 4); }
    public static void glUniformMatrix4fv(int u, int n, boolean t, float[] v, int o) { try (Arena a = Arena.ofConfined()) { c("glUniformMatrix4fv", "viiip", u, n, 0, f(a, v, o, n * 16)); } }
    public static void glUniformMatrix4fv(int u, int n, boolean t, java.nio.FloatBuffer b) { c("glUniformMatrix4fv", "viiip", u, n, 0, s(b)); }
    public static void glReadPixels(int x, int y, int w, int h, int f, int t, Buffer b) { c("glReadPixels", "viiiiiip", x, y, w, h, f, t, s(b)); }
}

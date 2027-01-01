package pe.jc.rana;

import android.opengl.GLES30;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;

import static pe.jc.rana.Mat.entre;
import static pe.jc.rana.Mat.largo;
import static pe.jc.rana.Mat.sen;

/** Dibuja el mundo con OpenGL ES 3. Una llamada por grupo de piezas iguales: pensada para no calentar el Snapdragon 8 Gen 1. */
final class Escena {
    private static final int MAX = 48; // matrices por llamada
    private static final int SOMBRA = 384;

    /* Las piezas miden milímetros: su normal llega con largo 0,008 y al cuadrado no cabe en los 16 bits de mediump
       (las Adreno sí calculan en 16; la PC y el emulador no). Por eso se normaliza en el vértice y todo va en highp. */
    private static final String VS = "#version 300 es\n"
            + "precision highp float;\n"
            + "layout(location=0) in vec3 a_pos; layout(location=1) in vec3 a_nor; layout(location=2) in vec3 a_col; layout(location=3) in vec4 a_uv; layout(location=4) in float a_hueso;\n"
            + "uniform mat4 u_m[" + MAX + "]; uniform mat4 u_vp; uniform vec4 u_z; uniform int u_paso; uniform vec2 u_cuello;\n"
            + "out vec3 v_nor; out vec3 v_col; out vec3 v_uv; out vec3 v_p; out float v_z; flat out int v_mat;\n"
            + "void main(){ mat4 m=u_m[int(a_hueso+0.5)+gl_InstanceID*u_paso]; vec4 p=m*vec4(a_pos,1.0); v_p=p.xyz; gl_Position=u_vp*p;\n"
            + " v_z=-dot(u_z,p); vec3 n=mat3(m)*a_nor; v_nor=n/max(length(n),1e-12); v_col=a_col*a_col*(a_col*0.3+0.7); v_uv=vec3(a_uv.xy,a_uv.z); v_mat=int(a_uv.w*255.0+0.5);\n"
            + " if(a_hueso<0.5&&u_cuello.y>0.0) v_uv.z*=mix(1.0,0.55,smoothstep(u_cuello.x,u_cuello.y,a_pos.y)); }";

    private static final String FS = "#version 300 es\n"
            + "precision highp float;\n"
            + "in vec3 v_nor; in vec3 v_col; in vec3 v_uv; in highp vec3 v_p; in highp float v_z; flat in int v_mat;\n"
            + "uniform vec3 u_amb[6]; uniform vec3 u_sol; uniform vec3 u_dir; uniform highp vec3 u_ojo; uniform float u_alfa; uniform float u_bisel; uniform vec4 u_niebla; uniform float u_corte; uniform float u_relleno;\n"
            + "uniform int u_prof; uniform highp sampler2D u_tprof; uniform highp vec4 u_pa; uniform highp vec2 u_pb; uniform highp vec2 u_tam;\n"
            + "out vec4 o;\n"
            + "void main(){\n"
            + " float ver=1.0;\n"
            + " if(v_z<u_corte&&v_p.y>0.05&&smoothstep(u_corte-0.14,u_corte,v_z)<fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715))))+0.01) discard;\n"
            + " if(u_prof==1){ highp vec2 q=gl_FragCoord.xy/u_tam; highp vec2 t=vec2(dot(q,u_pa.xy),dot(q,u_pa.zw))+u_pb; highp float d=texture(u_tprof,t).r;\n"
            + "  highp float tol=0.05+0.05*v_z; ver=d<0.01?1.0:smoothstep(-tol*1.6,-tol*0.6,d-v_z); if(ver<0.02) discard; }\n"
            + " vec3 n=normalize(v_nor), v=normalize(u_ojo-v_p);\n"
            + " vec3 n2=n*n; vec3 amb=n2.x*(n.x>0.0?u_amb[0]:u_amb[1])+n2.y*(n.y>0.0?u_amb[2]:u_amb[3])+n2.z*(n.z>0.0?u_amb[4]:u_amb[5]);\n"
            + " float ao=mix(0.42,1.0,v_uv.z); float l=max(0.0,dot(n,u_dir)*0.88+0.12);\n"
            + " vec3 a=v_col;\n"
            + " if(u_bisel>0.0&&(v_mat&4)==0){ vec2 e=min(v_uv.xy,1.0-v_uv.xy); vec2 w=fwidth(v_uv.xy); float b=min(e.x,e.y); float f=max(w.x,w.y);\n"
            + "  a=a*(1.0+u_bisel*(1.0-smoothstep(0.045,0.045+f*1.2+0.03,b))*(1.0-smoothstep(0.18,0.5,f))); }\n"
            + " vec3 c=a*(amb*ao+u_sol*l*mix(ao,1.0,0.55)+(amb*0.6+u_sol*0.4)*u_relleno*ao*max(dot(n,v),0.0)*(1.0-0.7*l));\n"
            + " if((v_mat&1)==1){ vec3 h=normalize(u_dir+v); c+=u_sol*0.55*pow(max(dot(n,h),0.0),40.0); }\n"
            + " if((v_mat&4)==4) c=a*mix(vec3(1.0),amb+u_sol*0.6,0.35);\n"
            + " if((v_mat&2)==2) c=a*1.5;\n"
            + " else c+=amb*a*0.35*pow(clamp(1.0-dot(n,v),0.0,1.0),3.0);\n"
            + " c=c/(1.0+max(max(c.r,max(c.g,c.b))-0.85,0.0)*0.8); c=sqrt(clamp(c,0.0,1.0));\n"
            + " if(u_niebla.w>0.0) c=mix(c,u_niebla.rgb,smoothstep(0.55,1.25,length(v_p.xz))*u_niebla.w);\n"
            + " o=vec4(c,u_alfa*ver); }";

    private static final String VS_SOMBRA = "#version 300 es\n"
            + "precision highp float; layout(location=0) in vec3 a_pos; layout(location=4) in float a_hueso; uniform mat4 u_m[" + MAX + "]; uniform vec4 u_area; uniform vec3 u_dir; uniform int u_paso;\n"
            + "out float v_h; void main(){ vec3 p=(u_m[int(a_hueso+0.5)+gl_InstanceID*u_paso]*vec4(a_pos,1.0)).xyz; float h=p.y-u_area.w; v_h=h/u_area.z; vec2 q=p.xz-u_dir.xz/u_dir.y*h-u_area.xy; gl_Position=vec4(q/u_area.z,0.0,1.0); }";
    private static final String FS_SOMBRA = "#version 300 es\nprecision highp float; in float v_h; out vec4 o; void main(){ o=vec4(1.0-clamp(v_h*0.55,0.0,0.75)); }";

    private static final String VS_PISO = "#version 300 es\n"
            + "precision highp float; uniform mat4 u_vp; uniform vec4 u_area; uniform vec4 u_z; out vec2 v_q; out float v_z;\n"
            + "void main(){ vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.0-1.0; v_q=c*0.5+0.5; vec4 p=vec4(u_area.x+c.x*u_area.z,u_area.w,u_area.y+c.y*u_area.z,1.0); v_z=-dot(u_z,p); gl_Position=u_vp*p; }";
    private static final String FS_PISO = "#version 300 es\n"
            + "precision highp float; in vec2 v_q; in highp float v_z; uniform sampler2D u_t; uniform float u_fuerza; uniform float u_toca; uniform float u_radio;\n"
            + "uniform int u_prof; uniform highp sampler2D u_tprof; uniform highp vec4 u_pa; uniform highp vec2 u_pb; uniform highp vec2 u_tam; out vec4 o;\n"
            + "void main(){ float s=0.0; for(int i=0;i<16;i++){ float a=float(i)*2.39996; float r=sqrt((float(i)+0.5)/16.0)*u_radio; s+=texture(u_t,v_q+r*vec2(cos(a),sin(a))).r; } s/=16.0;\n"
            + " if(u_prof==1){ highp vec2 q=gl_FragCoord.xy/u_tam; highp vec2 t=vec2(dot(q,u_pa.xy),dot(q,u_pa.zw))+u_pb; highp float d=texture(u_tprof,t).r; highp float tol=0.07+0.07*v_z; if(d>0.01&&d<v_z-tol) discard; }\n"
            + " vec2 g=v_q-0.5; o=vec4(0.0,0.01,0.03,1.0-(1.0-s*u_fuerza)*(1.0-u_toca*exp(-dot(g,g)*130.0))); }";

    private static final String VS_CIELO = "#version 300 es\nprecision highp float; out vec2 v; void main(){ vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.0-1.0; v=c; gl_Position=vec4(c,0.9999,1.0); }";
    /** Fondo del terrario: degradado, hojas en penumbra y luces desenfocadas. */
    private static final String FS_CIELO = "#version 300 es\n"
            + "precision highp float; in vec2 v; out vec4 o; uniform vec3 u_arriba; uniform vec3 u_abajo; uniform vec3 u_luz; uniform vec3 u_cam; uniform float u_t; uniform float u_noche; uniform vec2 u_tam;\n"
            + "float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); }\n"
            + "void main(){ float y=v.y*0.5+0.5+u_cam.y; vec2 p=vec2(v.x*0.5*u_tam.x/u_tam.y+u_cam.x*0.5,y); vec3 c=mix(u_abajo,u_arriba,smoothstep(0.1,1.0,y));\n"
            + " for(int k=0;k<3;k++){ float f=float(k); vec2 q=vec2(p.x*(7.0-f*1.8)+f*3.7,0.0); float i=floor(q.x); float a=0.0; for(int j=-1;j<2;j++){ float m=i+float(j); float x=q.x-m-0.5-0.35*(h(vec2(m,f))-0.5); float top=0.52+0.16*f+0.25*h(vec2(m,f+9.0)); a=max(a,(1.0-smoothstep(0.30,0.62,abs(x)*(1.0+0.5*y)))*(1.0-smoothstep(top-0.25,top+0.12,p.y))); } c=mix(c,mix(u_abajo*0.45,u_arriba*0.7,0.25+f*0.25),a*(0.75-f*0.15)); }\n"
            + " for(int k=0;k<12;k++){ float f=float(k); vec2 q=vec2(h(vec2(f,1.0))*1.6-0.8,0.42+h(vec2(f,2.0))*0.75)+0.015*vec2(sin(u_t*0.3+f),cos(u_t*0.23+f*2.0)); q.x+=u_cam.x*0.4; q.x=mod(q.x+0.8,1.6)-0.8; float r=0.03+0.05*h(vec2(f,3.0)); float d=length(vec2(v.x*0.5*u_tam.x/u_tam.y,y)-q); c+=u_luz*(1.0-smoothstep(r*0.72,r,d))*(0.05+0.09*h(vec2(f,5.0))); }\n"
            + " vec2 g=floor(p*170.0); float st=step(0.9965,h(g))*smoothstep(0.55,0.9,y)*u_noche; c+=vec3(st*(0.5+0.5*sin(u_t*1.5+h(g+3.0)*6.3)));\n"
            + " o=vec4(c,1.0); }";

    private static final String VS_AGUA = "#version 300 es\nprecision highp float; uniform mat4 u_vp; uniform vec4 u_area; out vec2 v_p; void main(){ vec2 c=vec2(float(gl_VertexID&1),float(gl_VertexID>>1))*2.0-1.0; v_p=c*u_area.z; gl_Position=u_vp*vec4(u_area.x+v_p.x,u_area.w,u_area.y+v_p.y,1.0); }";
    private static final String FS_AGUA = "#version 300 es\n"
            + "precision highp float; in vec2 v_p; out vec4 o; uniform vec3 u_abajo; uniform vec3 u_luz; uniform float u_t; uniform float u_cubo;\n"
            + "void main(){ vec2 c=floor(v_p/u_cubo*2.0)+0.5; float r=length(c)*u_cubo*0.5; float w=sin(c.x*0.55+u_t*1.3)+sin(c.y*0.7-u_t*1.1)+sin((c.x+c.y)*0.35+u_t*0.8);\n"
            + " vec3 a=mix(vec3(0.03,0.30,0.34),vec3(0.10,0.52,0.55),0.5+0.16*w)*(0.35+0.9*u_luz); a+=u_luz*0.5*smoothstep(2.35,2.9,w); o=vec4(mix(a,u_abajo,0.12),0.80); }";

    /** Luz de la escena, en coordenadas del juego. */
    static final class Luz {
        final float[] amb = new float[18], sol = {1, 1, 1}, dir = {.35f, .85f, .4f};
        float sombra = .5f;
    }

    private int prog, pSombra, pPiso, pCielo, pAgua, vacio;
    private int uM, uVp, uZ, uPaso, uCuello, uAmb, uSol, uDir, uOjo, uAlfa, uBisel, uNiebla, uCorte, uRelleno;
    private int sM, sArea, sDir, sPaso, piVp, piArea, piZ, piFuerza, piRadio, piToca, ciArriba, ciAbajo, ciLuz, ciCam, ciT, ciTam, ciNoche, agVp, agArea, agAbajo, agLuz, agT, agCubo;
    private final int[][] uProf = new int[2][5];
    private int fbSombra, texSombra, texProf;
    private Gl.Objeto rana, terrario;
    private int pielSubida = -1;
    private final Gl.Objeto[] bichos = new Gl.Objeto[Modelos.BICHOS + 1], chicas = new Gl.Objeto[Modelos.CHICAS], accesorios = new Gl.Objeto[Modelos.PRECIOS.length];
    private final FloatBuffer mats = ByteBuffer.allocateDirect(MAX * 64).order(ByteOrder.nativeOrder()).asFloatBuffer();
    private final float[] lote = new float[MAX * 16], m = new float[16], ala = new float[16];
    private final float[] z = new float[4];
    private final float[] niebla = new float[3], arriba = new float[3], abajo = new float[3], brillo = new float[3];
    final Luz luz = new Luz();
    /** Lleva la posición en pantalla (0 a 1, desde abajo) a la textura de profundidad: u = a·q + b. */
    final float[] profA = new float[4], profB = new float[2];
    boolean hayProf;
    private float tiempo, noche;

    void crear() {
        prog = Gl.programa(VS, FS);
        uM = Gl.u(prog, "u_m"); uVp = Gl.u(prog, "u_vp"); uZ = Gl.u(prog, "u_z"); uPaso = Gl.u(prog, "u_paso"); uCuello = Gl.u(prog, "u_cuello");
        uAmb = Gl.u(prog, "u_amb"); uSol = Gl.u(prog, "u_sol"); uDir = Gl.u(prog, "u_dir"); uOjo = Gl.u(prog, "u_ojo"); uAlfa = Gl.u(prog, "u_alfa"); uBisel = Gl.u(prog, "u_bisel"); uNiebla = Gl.u(prog, "u_niebla"); uCorte = Gl.u(prog, "u_corte"); uRelleno = Gl.u(prog, "u_relleno");
        pSombra = Gl.programa(VS_SOMBRA, FS_SOMBRA);
        sM = Gl.u(pSombra, "u_m"); sArea = Gl.u(pSombra, "u_area"); sDir = Gl.u(pSombra, "u_dir"); sPaso = Gl.u(pSombra, "u_paso");
        pPiso = Gl.programa(VS_PISO, FS_PISO);
        piVp = Gl.u(pPiso, "u_vp"); piArea = Gl.u(pPiso, "u_area"); piZ = Gl.u(pPiso, "u_z"); piFuerza = Gl.u(pPiso, "u_fuerza"); piRadio = Gl.u(pPiso, "u_radio"); piToca = Gl.u(pPiso, "u_toca");
        pCielo = Gl.programa(VS_CIELO, FS_CIELO);
        ciArriba = Gl.u(pCielo, "u_arriba"); ciAbajo = Gl.u(pCielo, "u_abajo"); ciLuz = Gl.u(pCielo, "u_luz"); ciCam = Gl.u(pCielo, "u_cam"); ciT = Gl.u(pCielo, "u_t"); ciTam = Gl.u(pCielo, "u_tam"); ciNoche = Gl.u(pCielo, "u_noche");
        pAgua = Gl.programa(VS_AGUA, FS_AGUA);
        agVp = Gl.u(pAgua, "u_vp"); agArea = Gl.u(pAgua, "u_area"); agAbajo = Gl.u(pAgua, "u_abajo"); agLuz = Gl.u(pAgua, "u_luz"); agT = Gl.u(pAgua, "u_t"); agCubo = Gl.u(pAgua, "u_cubo");
        int[] ps = {prog, pPiso};
        String[] n = {"u_prof", "u_tprof", "u_pa", "u_pb", "u_tam"};
        for (int i = 0; i < 2; i++) {
            for (int j = 0; j < 5; j++) uProf[i][j] = Gl.u(ps[i], n[j]);
            GLES30.glUseProgram(ps[i]);
            GLES30.glUniform1i(uProf[i][1], 2);
        }
        GLES30.glUniform1i(Gl.u(pPiso, "u_t"), 1);

        int[] t = new int[2], f = new int[1], v = new int[1];
        GLES30.glGenVertexArrays(1, v, 0);
        vacio = v[0];
        GLES30.glGenTextures(2, t, 0);
        texSombra = t[0]; texProf = t[1];
        GLES30.glActiveTexture(GLES30.GL_TEXTURE1);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texSombra);
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_R8, SOMBRA, SOMBRA, 0, GLES30.GL_RED, GLES30.GL_UNSIGNED_BYTE, null);
        filtro(true);
        GLES30.glGenFramebuffers(1, f, 0);
        fbSombra = f[0];
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbSombra);
        GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, texSombra, 0);
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE2);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texProf);
        filtro(true);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);

        pielSubida = -1;
        rana = null;
        terrario = null;
        for (int i = 0; i < bichos.length; i++) bichos[i] = new Gl.Objeto(Modelos.bicho(i), .05f);
        for (int i = 0; i < chicas.length; i++) chicas[i] = new Gl.Objeto(Modelos.chica(i), .03f);
        java.util.Arrays.fill(accesorios, null);
        hayProf = false;
    }
    private static void filtro(boolean lineal) {
        int k = GLES30.GL_TEXTURE_2D, l = lineal ? GLES30.GL_LINEAR : GLES30.GL_NEAREST;
        GLES30.glTexParameteri(k, GLES30.GL_TEXTURE_MIN_FILTER, l);
        GLES30.glTexParameteri(k, GLES30.GL_TEXTURE_MAG_FILTER, l);
        GLES30.glTexParameteri(k, GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_CLAMP_TO_EDGE);
        GLES30.glTexParameteri(k, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_CLAMP_TO_EDGE);
    }

    /** Metros por píxel, ya convertidos a flotante. */
    void subirProfundidad(FloatBuffer d, int w, int h) {
        GLES30.glActiveTexture(GLES30.GL_TEXTURE2);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texProf);
        GLES30.glPixelStorei(GLES30.GL_UNPACK_ALIGNMENT, 4);
        GLES30.glTexImage2D(GLES30.GL_TEXTURE_2D, 0, GLES30.GL_R16F, w, h, 0, GLES30.GL_RED, GLES30.GL_FLOAT, d);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
        hayProf = true;
    }

    private void preparar(Estado e, boolean ar) {
        if (pielSubida != e.piel) {
            if (rana != null) rana.borrar();
            rana = new Gl.Objeto(Modelos.rana(e.piel), .055f);
            pielSubida = e.piel;
        }
        if (!ar && terrario == null) terrario = new Gl.Objeto(Modelos.terrario(), .05f);
        for (int a : e.puesto) if (a >= 0 && accesorios[a] == null) accesorios[a] = new Gl.Objeto(Modelos.accesorio(a), .03f);
    }

    /** Antes de pintar el fondo: la sombra usa su propia textura. */
    void sombra(Mundo w) {
        preparar(w.e, w.ar);
        if (!w.colocada) return;
        Rana r = w.rana;
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, fbSombra);
        GLES30.glViewport(0, 0, SOMBRA, SOMBRA);
        GLES30.glDisable(GLES30.GL_DEPTH_TEST);
        GLES30.glDisable(GLES30.GL_CULL_FACE);
        GLES30.glEnable(GLES30.GL_BLEND);
        GLES30.glBlendEquation(GLES30.GL_MAX);
        GLES30.glBlendFunc(GLES30.GL_ONE, GLES30.GL_ONE);
        GLES30.glClearColor(0, 0, 0, 0);
        GLES30.glClear(GLES30.GL_COLOR_BUFFER_BIT);
        GLES30.glUseProgram(pSombra);
        area(sArea, r);
        GLES30.glUniform3fv(sDir, 1, luz.dir, 0);
        GLES30.glUniform1i(sPaso, Modelos.HUESOS);
        matrices(sM, r.huesos, Modelos.HUESOS);
        rana.dibujar(1);
        for (int a : w.e.puesto) if (a >= 0) accesorios[a].dibujar(1);
        GLES30.glUniform1i(sPaso, 3);
        insectos(w, sM);
        GLES30.glBlendEquation(GLES30.GL_FUNC_ADD);
        GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, 0);
    }
    private void area(int u, Rana r) { GLES30.glUniform4f(u, r.pos[0], r.pos[2], r.alto * 1.9f, r.pos[1] + (r.alto * .012f)); }

    void dibujar(Mundo w, int ancho, int alto, float dt) {
        tiempo += dt;
        Rana r = w.rana;
        boolean prof = w.ar && hayProf;
        GLES30.glViewport(0, 0, ancho, alto);
        z[0] = w.vista[2]; z[1] = w.vista[6]; z[2] = w.vista[10]; z[3] = w.vista[14];
        GLES30.glActiveTexture(GLES30.GL_TEXTURE1);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texSombra);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE2);
        GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, texProf);
        GLES30.glActiveTexture(GLES30.GL_TEXTURE0);
        GLES30.glEnable(GLES30.GL_DEPTH_TEST);
        GLES30.glDepthFunc(GLES30.GL_LEQUAL);
        GLES30.glDepthMask(true);
        GLES30.glEnable(GLES30.GL_CULL_FACE);
        GLES30.glBlendFuncSeparate(GLES30.GL_SRC_ALPHA, GLES30.GL_ONE_MINUS_SRC_ALPHA, GLES30.GL_ONE, GLES30.GL_ONE_MINUS_SRC_ALPHA);
        if (prof) GLES30.glEnable(GLES30.GL_BLEND); else GLES30.glDisable(GLES30.GL_BLEND);

        GLES30.glUseProgram(prog);
        GLES30.glUniformMatrix4fv(uVp, 1, false, w.vp, 0);
        GLES30.glUniform4fv(uZ, 1, z, 0);
        GLES30.glUniform3fv(uAmb, 6, luz.amb, 0);
        GLES30.glUniform3fv(uSol, 1, luz.sol, 0);
        GLES30.glUniform3fv(uDir, 1, luz.dir, 0);
        GLES30.glUniform3fv(uOjo, 1, w.ojo, 0);
        GLES30.glUniform1f(uAlfa, 1);
        GLES30.glUniform1f(uRelleno, 0);
        GLES30.glUniform4f(uNiebla, 0, 0, 0, 0);
        GLES30.glUniform2f(uCuello, 0, 0);
        oclusion(0, prof, ancho, alto);

        if (!w.ar) {
            GLES30.glUniform1f(uBisel, .10f);
            GLES30.glUniform4f(uNiebla, niebla[0], niebla[1], niebla[2], .55f);
            GLES30.glUniform1i(uPaso, 1);
            // las plantas que quedan entre la cámara y la rana se abren para no taparla
            GLES30.glUniform1f(uCorte, Math.max(.01f, -(z[0] * r.pos[0] + z[1] * r.pos[1] + z[2] * r.pos[2] + z[3]) - (w.cazando ? .42f : .26f)));
            matrices(uM, Mat.identidad(m), 1);
            terrario.dibujar(1);
            GLES30.glUniform1f(uCorte, 0);
            GLES30.glUniform4f(uNiebla, 0, 0, 0, 0);
        }

        GLES30.glUniform1f(uBisel, .20f);
        GLES30.glUniform1f(uRelleno, .55f); // a contraluz la cara sigue leyéndose
        if (w.colocada) {
            GLES30.glUniform1i(uPaso, Modelos.HUESOS);
            GLES30.glUniform2f(uCuello, 4, 9);
            matrices(uM, r.huesos, Modelos.HUESOS);
            rana.dibujar(1);
            GLES30.glUniform2f(uCuello, 0, 0);
            for (int a : w.e.puesto) if (a >= 0) accesorios[a].dibujar(1);
            if (r.lengua > .01f) lengua(r);
            GLES30.glUniform1i(uPaso, 3);
            GLES30.glDisable(GLES30.GL_CULL_FACE);
            insectos(w, uM);
            GLES30.glEnable(GLES30.GL_CULL_FACE);
            if (w.nubeT >= 0) {
                float k = r.alto / 31 * 1.15f, s = k * entre(Math.min(w.nubeT * 3, (6 - w.nubeT) * 3), 0, 1);
                Mat.identidad(m);
                Mat.mover(m, w.nube[0], w.nube[1] + .01f * sen(tiempo * 2), w.nube[2]);
                Mat.girarY(m, w.camGiro * (w.ar ? 0 : 1));
                Mat.escalar(m, s, s, s);
                GLES30.glUniform1i(uPaso, 1);
                matrices(uM, m, 1);
                chicas[Modelos.NUBE].dibujar(1);
            }
        }
        if (!w.ar) fondo(w, ancho, alto);
        if (w.colocada) piso(w, r, prof, ancho, alto);

        GLES30.glUseProgram(prog);
        GLES30.glUniform1i(uPaso, 1);
        GLES30.glUniform1f(uBisel, .1f);
        if (!w.colocada && w.miraLista) { // hoja de nenúfar: aquí cae la rana
            float k = w.rana.alto / 31 * (1.15f + .05f * sen(tiempo * 4));
            Mat.identidad(m);
            Mat.mover(m, w.mira[0], w.mira[1] + .002f, w.mira[2]);
            Mat.girarY(m, tiempo * .5f);
            Mat.escalar(m, k, k, k);
            GLES30.glEnable(GLES30.GL_BLEND);
            GLES30.glUniform1f(uAlfa, .88f);
            matrices(uM, m, 1);
            chicas[Modelos.HOJA].dibujar(1);
            GLES30.glUniform1f(uAlfa, 1);
        }
        particulas(w);
        GLES30.glBindVertexArray(0);
        GLES30.glDisable(GLES30.GL_BLEND);
        GLES30.glDisable(GLES30.GL_CULL_FACE);
    }

    private void oclusion(int i, boolean hay, int w, int h) {
        GLES30.glUniform1i(uProf[i][0], hay ? 1 : 0);
        if (!hay) return;
        GLES30.glUniform4fv(uProf[i][2], 1, profA, 0);
        GLES30.glUniform2fv(uProf[i][3], 1, profB, 0);
        GLES30.glUniform2f(uProf[i][4], w, h);
    }

    private void matrices(int u, float[] a, int n) {
        mats.clear();
        mats.put(a, 0, n * 16).flip();
        GLES30.glUniformMatrix4fv(u, n, false, mats);
    }

    private void insectos(Mundo w, int u) {
        for (int t = 0; t < bichos.length; t++) {
            int n = 0;
            for (int i = 0; i < w.bichos.size(); i++) {
                Mundo.Bicho b = w.bichos.get(i);
                if (b.tipo != t || (n + 1) * 3 > MAX) continue;
                Mat.copiar(lote, n * 48, b.m, 0);
                float a = b.preso ? .9f : (t == 8 || t == 3 ? .25f + .95f * sen(b.aleteo) : .2f + .75f * sen(b.aleteo));
                System.arraycopy(b.m, 0, ala, 0, 16);
                Mat.girarZ(ala, a);
                Mat.copiar(lote, n * 48 + 16, ala, 0);
                System.arraycopy(b.m, 0, ala, 0, 16);
                Mat.girarZ(ala, -a);
                Mat.copiar(lote, n * 48 + 32, ala, 0);
                n++;
            }
            if (n == 0) continue;
            matrices(u, lote, n * 3);
            bichos[t].dibujar(n);
        }
    }

    private void lengua(Rana r) {
        float dx = r.lenguaPunta[0] - r.boca[0], dy = r.lenguaPunta[1] - r.boca[1], dz = r.lenguaPunta[2] - r.boca[2], l = largo(dx, dy, dz), g = r.escala() * 1.5f;
        if (l < 1e-4f) return;
        Mat.identidad(m);
        Mat.mover(m, r.boca[0], r.boca[1], r.boca[2]);
        Mat.girarY(m, (float) Math.atan2(dx, dz));
        Mat.girarX(m, -(float) Math.asin(dy / l));
        System.arraycopy(m, 0, ala, 0, 16);
        Mat.escalar(m, g, g * .7f, l);
        Mat.copiar(lote, 0, m, 0);
        Mat.mover(ala, 0, 0, l);
        Mat.escalar(ala, g, g, g);
        Mat.copiar(lote, 16, ala, 0);
        GLES30.glUniform1i(uPaso, 2);
        matrices(uM, lote, 2);
        chicas[Modelos.LENG].dibujar(1);
    }

    private void particulas(Mundo w) {
        float giro = (float) Math.atan2(w.ojo[0] - w.rana.pos[0], w.ojo[2] - w.rana.pos[2]);
        for (int t = 0; t < chicas.length; t++) {
            if (t == Modelos.NUBE || t == Modelos.LENG || t == Modelos.HOJA) continue;
            int n = 0;
            boolean cubo = t == Modelos.CUBO || t == Modelos.DESTELLO;
            for (int i = 0; i <= w.chispas.size(); i++) {
                if (i < w.chispas.size()) {
                    Mundo.Chispa c = w.chispas.get(i);
                    if (c.tipo != t) continue;
                    float u = c.t / c.dura, s = c.esc * (t == Modelos.GOTA ? 1 : Math.min(1, u * 8) * (u > .7f ? (1 - u) / .3f : 1));
                    Mat.identidad(m);
                    Mat.mover(m, c.x, c.y, c.z);
                    Mat.girarY(m, cubo ? c.giro + c.t * 4 : giro);
                    if (t != Modelos.GOTA) Mat.girarZ(m, cubo ? c.giro : c.giro * sen(c.t * 4));
                    Mat.escalar(m, s, s, s);
                    Mat.copiar(lote, n++ * 16, m, 0);
                }
                if (n == MAX || i == w.chispas.size() && n > 0) { matrices(uM, lote, n); chicas[t].dibujar(n); n = 0; }
            }
        }
    }

    private void piso(Mundo w, Rana r, boolean prof, int ancho, int alto) {
        GLES30.glEnable(GLES30.GL_BLEND);
        GLES30.glDepthMask(false);
        GLES30.glDisable(GLES30.GL_CULL_FACE);
        GLES30.glUseProgram(pPiso);
        GLES30.glUniformMatrix4fv(piVp, 1, false, w.vp, 0);
        GLES30.glUniform4fv(piZ, 1, z, 0);
        area(piArea, r);
        GLES30.glUniform1f(piFuerza, luz.sombra * (1 - .35f * Math.min(1, r.aire / r.alto)));
        GLES30.glUniform1f(piRadio, .014f + .03f * Math.min(1, r.aire / r.alto));
        GLES30.glUniform1f(piToca, .42f * Math.max(0, 1 - 3 * r.aire / r.alto));
        oclusion(1, prof, ancho, alto);
        GLES30.glBindVertexArray(vacio);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4);
        GLES30.glDepthMask(true);
        if (!prof) GLES30.glDisable(GLES30.GL_BLEND);
    }

    private void fondo(Mundo w, int ancho, int alto) {
        GLES30.glDisable(GLES30.GL_CULL_FACE);
        GLES30.glBindVertexArray(vacio);
        GLES30.glUseProgram(pCielo);
        GLES30.glUniform3fv(ciArriba, 1, arriba, 0);
        GLES30.glUniform3fv(ciAbajo, 1, abajo, 0);
        GLES30.glUniform3fv(ciLuz, 1, brillo, 0);
        GLES30.glUniform3f(ciCam, -w.camGiro * .9f, -w.camAlto * .55f + .12f, 0);
        GLES30.glUniform1f(ciT, tiempo);
        GLES30.glUniform1f(ciNoche, noche);
        GLES30.glUniform2f(ciTam, ancho, alto);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4);
        GLES30.glEnable(GLES30.GL_BLEND);
        GLES30.glUseProgram(pAgua);
        GLES30.glUniformMatrix4fv(agVp, 1, false, w.vp, 0);
        GLES30.glUniform4f(agArea, Modelos.POZO_X, Modelos.POZO_Z, Modelos.POZO_R + .03f, -.030f);
        GLES30.glUniform3fv(agAbajo, 1, abajo, 0);
        GLES30.glUniform3fv(agLuz, 1, luz.sol, 0);
        GLES30.glUniform1f(agT, tiempo);
        GLES30.glUniform1f(agCubo, Modelos.CUBO_T);
        GLES30.glDrawArrays(GLES30.GL_TRIANGLE_STRIP, 0, 4);
        GLES30.glDisable(GLES30.GL_BLEND);
        GLES30.glEnable(GLES30.GL_CULL_FACE);
    }

    /* ---------- Luz ---------- */

    /** Terrario: el cielo sigue la hora real. */
    void luzDeHora(float h) {
        float dia = Mat.suave(entre((h - 5.2f) / 1.8f, 0, 1)) * Mat.suave(entre((19 - h) / 1.8f, 0, 1));
        float ocaso = Math.max(0, 1 - Math.abs(h - 17.9f) / 1.5f) + Math.max(0, 1 - Math.abs(h - 6.1f) / 1.2f);
        ocaso = Math.min(1, ocaso);
        noche = 1 - dia;
        tres(arriba, .03f, .05f, .20f, .33f, .70f, .86f, dia); tres(abajo, .05f, .22f, .30f, .62f, .86f, .62f, dia);
        mezclar(arriba, .40f, .24f, .50f, ocaso * .85f); mezclar(abajo, 1f, .55f, .26f, ocaso * .9f);
        tres(brillo, .25f, .5f, .7f, 1, .95f, .6f, dia);
        tres(niebla, .05f, .14f, .22f, .45f, .68f, .50f, dia); mezclar(niebla, .6f, .38f, .3f, ocaso * .6f);
        float s = .52f + .48f * dia;
        luz.sol[0] = .92f * s * (dia < .5f ? .62f : 1); luz.sol[1] = .86f * s * (dia < .5f ? .80f : 1) * (1 - .16f * ocaso); luz.sol[2] = .72f * s * (dia < .5f ? 1.35f : 1) * (1 - .4f * ocaso);
        float a = .40f + .16f * dia;
        for (int i = 0; i < 6; i++) { float k = i == 2 ? 1.25f : i == 3 ? .55f : .92f; luz.amb[i * 3] = a * k * .92f; luz.amb[i * 3 + 1] = a * k; luz.amb[i * 3 + 2] = a * k * (dia < .5f ? 1.5f : 1.02f); }
        float az = -.9f + (h - 12) * .05f;
        luz.dir[0] = sen(az) * .55f; luz.dir[1] = .78f; luz.dir[2] = Mat.cos(az) * .55f;
        float n = largo(luz.dir[0], luz.dir[1], luz.dir[2]);
        for (int i = 0; i < 3; i++) luz.dir[i] /= n;
        luz.sombra = .34f + .22f * dia;
    }
    private static void tres(float[] r, float a, float b, float c, float d, float e, float f, float t) { r[0] = Mat.mezcla(a, d, t); r[1] = Mat.mezcla(b, e, t); r[2] = Mat.mezcla(c, f, t); }
    private static void mezclar(float[] r, float a, float b, float c, float t) { r[0] = Mat.mezcla(r[0], a, t); r[1] = Mat.mezcla(r[1], b, t); r[2] = Mat.mezcla(r[2], c, t); }

    /** Luz medida por ARCore: armónicos esféricos (27), dirección e intensidad en coordenadas del mundo. marco lleva del juego al mundo. */
    void luzReal(float[] sh, float[] dir, float[] sol, float[] marco, float suavidad) {
        float suma = 0;
        for (float q : sh) suma += q;
        for (int i = 0; i < 3; i++) suma += dir[i] + sol[i];
        if (Float.isNaN(suma) || Float.isInfinite(suma)) return; // una lectura mala no debe quedarse en el promedio
        float[] a = new float[18];
        float[] eje = new float[3], giro = new float[16];
        Mat.inversaRigida(giro, marco);
        float[] d = new float[3];
        Mat.direccion(d, giro, dir[0], dir[1], dir[2]);
        dir = d;
        float[][] n = {{1, 0, 0}, {-1, 0, 0}, {0, 1, 0}, {0, -1, 0}, {0, 0, 1}, {0, 0, -1}};
        for (int i = 0; i < 6; i++) for (int c = 0; c < 3; c++) {
            Mat.direccion(eje, marco, n[i][0], n[i][1], n[i][2]);
            float x = eje[0], y = eje[1], zz = eje[2];
            float v = .282095f * sh[c] + .325735f * (y * sh[3 + c] + zz * sh[6 + c] + x * sh[9 + c]) + .273137f * (x * y * sh[12 + c] + y * zz * sh[15 + c] + x * zz * sh[21 + c]) + .078848f * (3 * zz * zz - 1) * sh[18 + c] + .136569f * (x * x - y * y) * sh[24 + c];
            a[i * 3 + c] = Math.max(.02f, v);
        }
        // la luz principal nunca viene de abajo ni del horizonte: la sombra quedaría infinita
        float dy = Math.max(dir[1], .45f), nn = largo(dir[0], dy, dir[2]);
        float lum = 0, lumSol = .3f * sol[0] + .59f * sol[1] + .11f * sol[2];
        for (int i = 0; i < 6; i++) lum += (.3f * a[i * 3] + .59f * a[i * 3 + 1] + .11f * a[i * 3 + 2]) / 6;
        float total = lum + lumSol * .6f, k = total < 1e-3f ? 1 : entre(total, .55f, 1.10f) / total;
        float proporcion = total < 1e-3f ? .4f : entre(lumSol * .6f / total, .22f, .7f); // siempre algo de luz con dirección, para dar volumen
        float kSol = lumSol < 1e-3f ? 0 : proporcion * total * k / .6f / lumSol, kAmb = lum < 1e-3f ? 0 : (1 - proporcion) * total * k / lum;
        for (int i = 0; i < 18; i++) luz.amb[i] += (a[i] * kAmb - luz.amb[i]) * suavidad;
        for (int i = 0; i < 3; i++) {
            float s = lumSol < 1e-3f ? proporcion * total * k / .6f : sol[i] * kSol;
            luz.sol[i] += (s - luz.sol[i]) * suavidad;
            luz.dir[i] += ((i == 1 ? dy : dir[i]) / nn - luz.dir[i]) * suavidad;
        }
        float q = largo(luz.dir[0], luz.dir[1], luz.dir[2]);
        for (int i = 0; i < 3; i++) luz.dir[i] /= q;
        luz.sombra += (.28f + .42f * proporcion - luz.sombra) * suavidad;
    }
    /** Si ARCore no entrega luz, una de interior neutra. */
    void luzNeutra() {
        for (int i = 0; i < 18; i++) luz.amb[i] = i / 3 == 2 ? .78f : i / 3 == 3 ? .42f : .60f;
        luz.sol[0] = luz.sol[1] = luz.sol[2] = .86f;
        luz.dir[0] = .32f; luz.dir[1] = .87f; luz.dir[2] = .37f;
        luz.sombra = .46f;
    }
}

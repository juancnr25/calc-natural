"""Abre la interfaz en Chromium con un Nativo de mentira y guarda capturas. Uso: interfaz.py fondo.png carpeta"""
import json, os, sys, pathlib
from playwright.sync_api import sync_playwright
fondo, sal = sys.argv[1], sys.argv[2]
os.makedirs(sal, exist_ok=True)
raiz = pathlib.Path(__file__).resolve().parents[1] / 'app/src/main/assets/index.html'
E = dict(nombre='Croa', sac=62, ene=88, ani=15, lim=40, gotas=185, xp=45, xpMax=100, nivel=3, record=840, duerme=False, sonido=True, vibra=True, fluido=True, piel=0, pieles=3, compras=5,
         puesto=[2, -1, -1], despensa=[4, 2, 0, 1, 3, 1, 0, 0, 1, 0, 0, 0], total=[9, 4, 1, 2, 6, 2, 0, 1, 1, 0, 0, 0],
         misiones=[dict(t=0, va=3, meta=3, premio=40, cobrada=False), dict(t=1, va=12, meta=20, premio=50, cobrada=False), dict(t=6, va=8, meta=8, premio=30, cobrada=True)])
with sync_playwright() as p:
    b = p.chromium.launch()
    fallos = []
    def pagina(est, w=393, h=873):
        g = b.new_page(viewport=dict(width=w, height=h), device_scale_factor=2, has_touch=True)
        g.on('pageerror', lambda e: fallos.append(str(e)))
        g.add_init_script("window.__L=[];window.Nativo=new Proxy({},{get:(t,k)=>k==='version'?()=>'1.0.1':(...a)=>{__L.push([k,...a])}})")
        g.goto(raiz.as_uri())
        g.add_style_tag(content=f"html{{background:url('file://{fondo}') center/cover}}")
        g.evaluate("([e])=>{Croa.nativo('bordes',{arriba:30,teclado:0});Croa.nativo('estado',e)}", [est])
        return g
    foto = lambda g, n: g.screenshot(path=f'{sal}/{n}.png')
    g = pagina(E); g.wait_for_timeout(300); foto(g, '1-casa')
    for h in ['comida', 'trucos', 'tienda', 'album', 'misiones', 'ajustes']:
        g.evaluate("h=>abrir(h)", h); g.wait_for_timeout(300); foto(g, '2-' + h)
        o = g.evaluate("()=>[...document.querySelectorAll('#hoja *')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline'&&e.clientWidth).map(e=>e.className+':'+e.textContent.slice(0,30))")
        if o: print(h, 'se desborda', o)
    g.evaluate("()=>{elegido=8;llenar('album')}"); foto(g, '2-album-b')
    g.evaluate("cerrar()")
    g.evaluate("()=>{Croa.nativo('caza',{queda:22.4,puntos:310,combo:7});Croa.nativo('punto',{x:.6,y:.35,p:75,m:3,b:5,nuevo:true});Croa.nativo('borde',{b:1})}"); g.wait_for_timeout(250); foto(g, '3-caza')
    g.evaluate("()=>Croa.nativo('fin',{puntos:640,combo:11,gotas:64,record:true,botin:[6,3,0,2,4,1,0,1,1,0,0,0]})"); g.wait_for_timeout(300); foto(g, '4-fin')
    g.evaluate("()=>{cerrar();Croa.nativo('modo',{ar:true});Croa.nativo('rastreo',{r:'buscando'})}"); foto(g, '5-ar')
    g.evaluate("()=>{Croa.nativo('colocada',{});Croa.nativo('rastreo',{r:'jugando'});Croa.nativo('foto',{ok:true})}"); g.wait_for_timeout(250); foto(g, '6-ar-foto')
    g.evaluate("()=>{Croa.nativo('modo',{ar:false});Croa.nativo('falla',{codigo:'permiso'})}"); g.wait_for_timeout(250); foto(g, '7-falla')
    n = pagina(dict(E, nombre='')); n.wait_for_timeout(300); foto(n, '0-nombre')
    n.fill('#i-nombre', 'Kikí'); n.click('#f-nombre button'); n.touchscreen.tap(200, 500); n.wait_for_timeout(200)
    print('llamadas', n.evaluate("JSON.stringify(__L.filter(l=>l[0]!=='tecla'))"))
    c = pagina(E, 360, 640); c.wait_for_timeout(200); foto(c, '8-chico')
    print('errores', fallos)
    b.close()

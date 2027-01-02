"""Recorre la app en un emulador: cámara de la habitación virtual, medición, foto, guardado y ficha.

ARCore abre la cámara y entrega la imagen, pero el servidor de GitHub dibuja por software y no alcanza a rastrear.
Por eso la prueba mueve la cámara del emulador y le dicta a la app la misma pose (Motor.simulada).
Mover la cámara 1.000 m sin girarla debe dar 1.000 m, y las líneas deben quedar pegadas al piso de la imagen.
La app se maneja por el depurador de su WebView.
"""
import glob, json, math, os, re, subprocess, sys, time, urllib.request

SALIDA = 'salida'
os.makedirs(SALIDA, exist_ok=True)
PAQ = 'pe.jc.regla'
INC = -38.0
PISO = float(os.environ.get('PISO', '-0.975'))  # altura del piso de la escena respecto al punto de partida, según las correcciones
FALLAS = []


def adb(*a):
    r = subprocess.run(['adb', *a], capture_output=True, text=True, errors='replace')
    return r.stdout + r.stderr


def preparar_grpc():
    raiz = os.environ.get('ANDROID_HOME') or os.environ['ANDROID_SDK_ROOT']
    proto = glob.glob(f'{raiz}/emulator/lib/emulator_controller.proto')[0]
    os.makedirs('proto', exist_ok=True)
    subprocess.run([sys.executable, '-m', 'grpc_tools.protoc', f'-I{os.path.dirname(proto)}', '--python_out=proto', '--grpc_python_out=proto', proto], check=True)
    sys.path.insert(0, 'proto')
    import grpc
    import emulator_controller_pb2 as pb
    import emulator_controller_pb2_grpc as rpc
    return pb, rpc.EmulatorControllerStub(grpc.insecure_channel('localhost:8554'))


pb, emu = preparar_grpc()


def captura(n):
    with open(f'{SALIDA}/{n}.png', 'wb') as f:
        f.write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)


class Web:
    """Ejecuta JavaScript dentro de la app por el depurador de WebView."""
    def __init__(self):
        import websocket
        for _ in range(60):
            m = re.search(r'@(webview_devtools_remote_\d+)', adb('shell', 'cat', '/proc/net/unix'))
            if m:
                adb('forward', 'tcp:9333', 'localabstract:' + m.group(1))
                try:
                    t = json.load(urllib.request.urlopen('http://localhost:9333/json', timeout=5))
                    self.ws = websocket.create_connection(t[0]['webSocketDebuggerUrl'], suppress_origin=True, timeout=60)
                    self.n = 0
                    self('''window.__E={};window.__M=null;window.__A=[];window.__C=[];const o=Regla.nativo.bind(Regla);
                            Regla.nativo=(t,d)=>{if(t==='estado')__E=d;if(t==='completa')__M=d;if(t==='aviso')__A.push(d.codigo);if(t==='corrige')__C.push(d);return o(t,d)};1''')
                    return
                except Exception as e:
                    print('depurador:', e)
            time.sleep(2)
        raise RuntimeError('sin depurador de WebView')

    def __call__(self, js):
        self.n += 1
        self.ws.send(json.dumps({'id': self.n, 'method': 'Runtime.evaluate', 'params': {'expression': js, 'returnByValue': True, 'awaitPromise': True}}))
        while True:
            r = json.loads(self.ws.recv())
            if r.get('id') == self.n:
                if 'exceptionDetails' in r['result']:
                    raise RuntimeError(json.dumps(r['result']['exceptionDetails'])[:400])
                return r['result']['result'].get('value')


def despejar():
    """Cierra el cartel "… isn't responding" del lanzador del emulador: tapa la app y se queda con las teclas."""
    for _ in range(3):
        v = adb('shell', 'dumpsys', 'window', 'windows')
        if 'Application Not Responding' not in v and 'Application Error' not in v:
            return
        print('  cartel del sistema: se cierra', flush=True)
        adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml')
        x = adb('shell', 'cat', '/sdcard/ui.xml')
        m = re.search(r'text="(?:Wait|Close app)"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x)
        if m:
            a, b, c, d = map(int, m.groups())
            adb('shell', 'input', 'tap', str((a + c) // 2), str((b + d) // 2))
        else:
            adb('shell', 'am', 'broadcast', '-a', 'android.intent.action.CLOSE_SYSTEM_DIALOGS')
        time.sleep(1.5)


def esperar(f, seg, paso=0.3):
    t = time.time()
    while time.time() - t < seg:
        if f():
            return True
        time.sleep(paso)
    return False


ESQUINA = (0.59, -0.21)  # posición de la cámara que apunta a la esquina de la alfombra


def probar_iman(w, pose):
    """Mueve la cámara alrededor de la esquina de la alfombra. Con el imán, el punto 3D debe ser siempre el mismo.

    La altura real del piso de la escena no se conoce con exactitud, así que se despeja de las mismas lecturas:
    punto = cámara + altura * dirección. Lo que queda de dispersión es la repetibilidad del imán."""
    x0, z0 = ESQUINA
    giros = [(0, 0), (0.04, 0), (-0.04, 0), (0, 0.05), (0, -0.05), (0.03, 0.03), (-0.03, -0.03)]
    lect = []
    for dx, dz in giros:
        pose(x0 + dx, 0, z0 + dz, INC)
        e = w('__E') or {}
        print('  imán', dx, dz, e.get('iman'), e.get('p'), flush=True)
        if len(lect) == 1:
            captura('iman-esquina')
        if e.get('iman') == 'esquina' and e.get('p'):
            x, _, z = e['p']
            lect.append((x0 + dx, z0 + dz, (x - x0 - dx) / -PISO, (z - z0 - dz) / -PISO))
    texto = f'esquina enganchada en {len(lect)} de {len(giros)} poses'
    if len(lect) > 2:
        m = [sum(l[i] for l in lect) / len(lect) for i in range(4)]
        h = -sum((l[0] - m[0]) * (l[2] - m[2]) + (l[1] - m[1]) * (l[3] - m[3]) for l in lect) / sum((l[2] - m[2]) ** 2 + (l[3] - m[3]) ** 2 for l in lect)
        p = [(l[0] + h * l[2], l[1] + h * l[3]) for l in lect]
        d = max(math.dist(a, b) for a in p for b in p) * 1000
        sin = max(math.dist(a[:2], b[:2]) for a in lect for b in lect) * 1000
        texto += f'; piso despejado a {h:.3f} m; dispersión del punto {d:.1f} mm, sin imán sería {sin:.0f} mm'
    print(texto, flush=True)
    with open(f'{SALIDA}/iman.txt', 'w') as f:
        f.write(texto + '\n')


def probar_bordes(w, pose):
    """Mesa de 70 cm inventada sobre el piso, visible solo en la profundidad. Mide su ancho de borde a borde y comprueba
    que los puntos quedan en la mesa, el aviso cuando la mira baja al piso y el botón para seguir el plano anterior."""
    alto = -0.30
    w(f'AndroidRegla.simularMesa(-0.35,0.35,-0.9,-0.05,{alto})')
    w("__M=null;document.querySelector('#cambiar').click();document.querySelector('#tablero2 [data-figura=nivel]').click()")
    w("document.querySelector('#cambiar').click();document.querySelector('#tablero2 [data-figura=distancia]').click()")
    r = []
    for x in (-0.352, 0.352):  # 2 mm por fuera del borde, como apunta una persona
        pose(x, 0, 0, INC)
        esperar(lambda: (w('__E') or {}).get('firme', 0) > 0.9, 10)
        if r:
            captura('mesa-borde')
        r.append((w('__E') or {}).get('p'))
        w("document.querySelector('#fijar').click()")
        time.sleep(1)
    m = w('__M') or {}
    print('mesa: puntos', r, 'ancho', m.get('total'), 'desnivel', m.get('desnivel'), flush=True)
    pose(0, 0, 0.9, INC)
    captura('mesa-vista')
    w("document.querySelector('#terminar').click()")
    pose(-0.3, 0, 0, INC)
    esperar(lambda: (w('__E') or {}).get('firme', 0) > 0.9, 10)
    w("document.querySelector('#fijar').click()")
    pose(0.6, 0, 0, INC)  # 25 cm pasado el borde: se ve el piso y el punto debe seguir en el plano de la mesa
    leer = lambda: (w('__E') or {}, w("document.querySelector('#plano').innerText"))
    sigue, aviso1 = leer()
    captura('mesa-sigue')
    w("document.querySelector('#plano button').click()")
    time.sleep(2)
    piso, aviso2 = leer()
    captura('mesa-fondo')
    w("document.querySelector('#plano button').click()")
    time.sleep(2)
    vuelve, aviso3 = leer()
    for n, e, t in (('pasado el borde', sigue, aviso1), ('tomar el fondo', piso, aviso2), ('igualar', vuelve, aviso3)):
        print(f'{n}:', e.get('p'), 'mismo', e.get('mismo'), 'detrás', e.get('detras'), 'aviso:', repr(t), flush=True)
    bien = m and abs(m['total'] - 0.704) < 0.02 and abs(m['desnivel']) < 0.01 and all(abs(y - z) < 0.01 for y, z in ((r[0][1], alto), (sigue['p'][1], alto), (piso['p'][1], PISO), (vuelve['p'][1], alto)))
    print('bordes:', 'BIEN' if bien else 'MAL', flush=True)
    if not bien:
        FALLAS.append('bordes')
    w('AndroidRegla.simularMesa(0,0,0,0,-99)')
    w("document.querySelector('#deshacer').click()")


def probar_correccion(w):
    """Fija la esquina de la alfombra creyendo que el piso está 12 % más abajo (y después, más arriba) de donde está, como
    cuando la profundidad falla. Al mover la cámara el punto debe volver solo a su lugar."""
    # el emulador mece la cámara cerca de 1 cm sin avisarle a la app; un celular real informa su posición con cada imagen
    emu.setPhysicalModel(pb.PhysicalModelValue(target=pb.PhysicalModelValue.AMBIENT_MOTION, value=pb.ParameterValue(data=[0])))
    x0, z0 = ESQUINA
    w("document.querySelector('#iman').click()")  # encendido: la esquina da un punto conocido
    res = []
    for falso in (PISO * 1.12, PISO * 0.88):
        w("__M=null;document.querySelector('#cambiar').click();document.querySelector('#tablero2 [data-figura=nivel]').click()")
        w("document.querySelector('#cambiar').click();document.querySelector('#tablero2 [data-figura=distancia]').click()")
        w('__C=[];1')
        def ir(x, z):
            emu.setPhysicalModel(pb.PhysicalModelValue(target=pb.PhysicalModelValue.POSITION, value=pb.ParameterValue(data=[x, 0, z])))
            emu.setPhysicalModel(pb.PhysicalModelValue(target=pb.PhysicalModelValue.ROTATION, value=pb.ParameterValue(data=[INC, 0, 0])))
            w(f'AndroidRegla.simular({x},0,{z},{INC},{falso})')
            time.sleep(3.6)
        ir(x0, z0)
        esperar(lambda: (w('__E') or {}).get('firme', 0) > 0.9, 10)
        antes = (w('__E') or {}).get('p')
        w("document.querySelector('#fijar').click()")
        time.sleep(0.6)
        captura(f'corrige-{len(res)}-a')
        for dx in (-0.05, -0.1, -0.15, -0.2, -0.25, -0.3, -0.35):
            ir(x0 + dx, z0 + 0.1)
        captura(f'corrige-{len(res)}-b')
        c = w('__C') or []
        for k in c:
            print('  corrige', json.dumps(k), flush=True)
        fin = c[-1]['p'] if c else None
        res.append((antes, fin))
        print(f'piso creído en {falso:.3f}: punto en {antes} → {fin}', flush=True)
    bien = all(f for _, f in res) and math.dist(res[0][1], res[1][1]) < 0.045  # a 1.7 m de la cámara
    sep = lambda i: math.dist(res[0][i], res[1][i]) * 1000 if res[0][i] and res[1][i] else float('nan')
    print(f"corrección: {'BIEN' if bien else 'MAL'}; los dos puntos estaban a {sep(0):.0f} mm entre sí y quedaron a {sep(1):.0f} mm", flush=True)
    if not bien:
        FALLAS.append('corrección')
    w("document.querySelector('#iman').click()")
    w("document.querySelector('#deshacer').click()")


def probar_informe(w):
    """Crea un informe desde la pantalla: clave falsa contra el servidor real de Groq, armado sin IA, PDF y Word."""
    despejar()
    w("document.querySelector('#crear-informe').click()")
    time.sleep(1)
    w("document.querySelector('.elegir input').click()")
    w("(()=>{const s=document.querySelector('[data-e=signo]');s.value='min';s.dispatchEvent(new Event('input',{bubbles:true}));const l=document.querySelector('[data-e=limite]');l.value='0.25';l.dispatchEvent(new Event('input',{bubbles:true}))})()")
    time.sleep(0.5)
    captura('informe-datos')
    w("document.querySelector('#i-notas').scrollIntoView({block:'end'})")
    r = json.loads(w("(()=>{const b=document.querySelector('#i-notas').getBoundingClientRect();return JSON.stringify([(b.x+60)*devicePixelRatio,(b.y+40)*devicePixelRatio])})()"))
    adb('shell', 'input', 'tap', str(int(r[0])), str(int(r[1])))
    esperar(lambda: 'mInputShown=true' in adb('shell', 'dumpsys', 'input_method'), 15, 1)
    adb('shell', 'input', 'text', 'Losa%sdel%staller%spara%sel%scompresor')
    time.sleep(2)
    captura('informe-teclado')
    adb('shell', 'input', 'keyevent', '4')
    time.sleep(1)
    w("document.querySelector('#form-informe').requestSubmit()")
    time.sleep(1)
    w("document.querySelector('#ia-clave').value='gsk_clave_de_prueba';document.querySelector('#form-ia').requestSubmit()")
    esperar(lambda: w("!document.querySelector('#ia-error').hidden"), 40, 1)
    print('clave falsa:', w("document.querySelector('#ia-error').textContent"))
    captura('informe-clave')
    w("Regla.atras();document.querySelector('#i-sin').click()")
    time.sleep(1)
    captura('informe-texto')
    for b in ('r-pdf', 'r-docx'):
        w(f"document.querySelector('#{b}').click()")
        print(b, esperar(lambda: w("!document.querySelector('#h-archivo').hidden"), 30), w("document.querySelector('#a-texto').textContent"))
        time.sleep(0.5)
        if b == 'r-pdf':
            captura('informe-listo')
            w("document.querySelector('#a-abrir').click()")
            time.sleep(4)
            captura('informe-abrir')
            print('abrir:', re.findall(r'mCurrentFocus=.*', adb('shell', 'dumpsys', 'window'))[:1], w("document.querySelector('#brindis').textContent"))
            adb('shell', 'am', 'start', '-n', f'{PAQ}/.MainActivity')
            time.sleep(1.5)
            w("document.querySelector('#a-compartir').click()")
            time.sleep(3)
            captura('informe-compartir')
            adb('shell', 'input', 'keyevent', '4')
            time.sleep(1)
        w("Regla.atras()")
    adb('pull', '/sdcard/Download/Regla AR', f'{SALIDA}/descargas')
    w("Regla.atras();Regla.atras()")
    time.sleep(1)
    captura('inicio-con-informe')


def main():
    adb('shell', 'wm', 'size', '720x1600')
    adb('shell', 'wm', 'density', '293')  # 393 puntos de ancho, igual que un Xiaomi 12
    print(adb('install', '-r', '-g', 'arcore.apk'), adb('install', '-r', '-g', 'regla-android/app/build/outputs/apk/debug/app-debug.apk'))
    adb('shell', 'settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '1')
    adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1')  # el lanzador del emulador a veces se cuelga y su aviso tapa la app
    adb('logcat', '-G', '16M')
    adb('logcat', '-c')
    adb('shell', 'am', 'start', '-n', f'{PAQ}/.MainActivity', '--ez', 'ligero', 'true')
    time.sleep(7)
    captura('00-inicio')
    w = Web()
    print('ventana', w('innerWidth+"x"+innerHeight+" "+devicePixelRatio'))

    def pose(x, y, z, inc):
        emu.setPhysicalModel(pb.PhysicalModelValue(target=pb.PhysicalModelValue.POSITION, value=pb.ParameterValue(data=[x, y, z])))
        emu.setPhysicalModel(pb.PhysicalModelValue(target=pb.PhysicalModelValue.ROTATION, value=pb.ParameterValue(data=[inc, 0, 0])))
        w(f'AndroidRegla.simular({x},{y},{z},{inc},{PISO})')
        time.sleep(1.6)

    w("document.querySelector('#tablero [data-figura=distancia]').click()")
    time.sleep(8)
    captura('01-abierta')
    print('sin pose', w('JSON.stringify(__E)'))
    pose(-0.5, 0, 0, INC)
    print('con pose', w('JSON.stringify(__E)'))

    filas = []

    def fijar(con):
        firme = esperar(lambda: (w('__E') or {}).get('firme', 0) > 0.9, 10)
        k = w('__E.k||0')
        despejar()
        if con == 'volumen':
            adb('shell', 'input', 'keyevent', '25')
        else:
            w("document.querySelector('#fijar').click()")
        ok = esperar(lambda: w('__M!==null||(__E.k||0)>%d' % k), 6, 0.2)
        if not ok or not firme:
            print('  fijar:', ok, firme, w('JSON.stringify([__E,__A])'))
        return ok

    def medir(figura, poses, nombre, real, campo='total'):
        w("__M=null;__A=[];1")
        w("(()=>{document.querySelector('#cambiar').click();document.querySelector('#tablero2 [data-figura=%s]').click()})()" % figura)
        if w("document.querySelector('#fila-listo').offsetParent!==null"):
            w("document.querySelector('#terminar').click()")
        time.sleep(0.8)
        for i, p in enumerate(poses):
            pose(*p)
            captura(f'{nombre}-{i + 1}')
            if not fijar('volumen' if i % 2 == 0 else 'boton'):
                break
        if w('__M===null') and figura in ('ruta', 'poligono'):
            w("document.querySelector('#terminar').click()")
        time.sleep(0.8)
        m = w('__M')
        v = m and m[campo]
        filas.append((nombre, real, v, m and m['margen']))
        print(filas[-1], json.dumps(m), flush=True)
        return m

    probar_iman(w, pose)
    w("document.querySelector('#iman').click()")  # las medidas que siguen comparan la pose dictada, sin ayudas
    adb('shell', 'run-as', PAQ, 'rm', '-rf', 'files/tomas')
    probar_correccion(w)
    with open(f'{SALIDA}/tomas.tar', 'wb') as f:
        f.write(subprocess.run(['adb', 'exec-out', 'run-as', PAQ, 'tar', 'c', 'files/tomas'], capture_output=True).stdout)
    probar_bordes(w, pose)
    medir('distancia', [(-0.5, 0, 0, INC), (0.5, 0, 0, INC)], 'distancia-1m', 1.0)
    pose(0, 0, 0.7, INC)
    captura('distancia-1m-vista')
    medir('distancia', [(-0.3, 0, 0.4, INC), (0.3, 0, -0.4, INC)], 'distancia-diagonal', 1.0)
    d = -PISO / math.tan(math.radians(-INC))
    medir('altura', [(0, 0, 0, INC), (0, 0, 0, 0)], 'altura-a', -PISO)
    medir('altura', [(0, 0, 0, INC), (0, 0.2, 0, 10)], 'altura-b', -PISO + 0.2 + d * math.tan(math.radians(10)))
    medir('poligono', [(0, 0, 0, INC), (0.8, 0, 0, INC), (0.8, 0, -0.6, INC), (0.3, 0, -0.6, INC), (0.3, 0, -0.3, INC), (0, 0, -0.3, INC), (0.01, 0, 0, INC)], 'poligono-L', 0.8 * 0.6 - 0.3 * 0.3, 'area')
    medir('rombo', [(0, 0, 0, INC), (0.6, 0, 0, INC), (0.9, 0, -0.5196, INC)], 'rombo-60cm', 0.6 * 0.5196, 'area')
    medir('rectangulo', [(-0.4, 0, 0, INC), (0.4, 0, 0, INC), (0.2, 0, -0.5, INC)], 'rectangulo-80x50', 0.4, 'area')

    # las pulgadas elegidas en Ajustes llegan al rótulo que dibuja el motor
    w("Regla.atras();document.querySelector('[data-ir=ajustes]').click();document.querySelector('[data-ajuste=unidad] [data-v=pulg]').click();Regla.atras();document.querySelector('#tablero [data-figura=distancia]').click()")
    time.sleep(6)
    w("__M=null;1")
    for x in (-0.3, 0.3):
        pose(x, 0, 0, INC)
        fijar('boton')
    time.sleep(0.8)
    print('pulgadas:', w("document.querySelector('#cifra').innerText"))
    pose(0, 0, 0.6, INC)
    captura('pulgadas')
    w("Regla.atras();document.querySelector('[data-ir=ajustes]').click();document.querySelector('[data-ajuste=unidad] [data-v=auto]').click();Regla.atras();document.querySelector('#tablero [data-figura=distancia]').click()")
    time.sleep(6)
    medir('rectangulo', [(-0.4, 0, 0, INC), (0.4, 0, 0, INC), (0.2, 0, -0.5, INC)], 'rectangulo-otra-vez', 0.4, 'area')

    # linterna, foto y guardado, como en el uso real
    pose(0, 0, 0.6, INC)
    captura('rectangulo-vista')
    w("document.querySelector('#foto2').click()")
    print('captura:', esperar(lambda: w("!document.querySelector('#h-captura').hidden"), 12))
    time.sleep(1)
    captura('captura')
    w('Regla.atras()')
    time.sleep(0.5)
    w("document.querySelector('#guardar').click()")
    esperar(lambda: w("!document.querySelector('#h-guardar').hidden"), 10)
    time.sleep(0.6)
    captura('guardar')
    despejar()
    r = json.loads(w("(()=>{const b=document.querySelector('#g-nombre').getBoundingClientRect();return JSON.stringify([(b.x+b.width/2)*devicePixelRatio,(b.y+b.height/2)*devicePixelRatio])})()"))
    adb('shell', 'input', 'tap', str(int(r[0])), str(int(r[1])))
    esperar(lambda: 'mInputShown=true' in adb('shell', 'dumpsys', 'input_method'), 20, 1)
    time.sleep(3)
    print('teclado:', re.findall(r'mInputShown=\w+', adb('shell', 'dumpsys', 'input_method'))[:1], w("getComputedStyle(document.documentElement).getPropertyValue('--teclado')+' '+innerHeight+' '+visualViewport.height"))
    captura('guardar-teclado')
    w("document.querySelector('#g-nombre').value='Losa del taller';document.querySelector('#form-guardar').requestSubmit()")
    time.sleep(1.5)
    # salir y volver a la app con la cámara abierta
    adb('shell', 'input', 'keyevent', '3')
    time.sleep(3)
    adb('shell', 'am', 'start', '-n', f'{PAQ}/.MainActivity', '-a', 'android.intent.action.VIEW', '--es', 'figura', 'altura')
    time.sleep(5)
    captura('vuelta-acceso-directo')
    print('tras volver:', w('JSON.stringify(__E)'))
    adb('shell', 'input', 'keyevent', '4')
    time.sleep(2)
    captura('inicio-con-medicion')
    print('guardadas:', w("document.querySelectorAll('#lista .item').length"), 'visor cerrado:', w("document.querySelector('#medir').hidden"))
    w("document.querySelector('#lista .item')?.click()")
    time.sleep(1.5)
    captura('ficha')
    fotos = adb('shell', 'run-as', PAQ, 'ls', 'files/fotos').split()
    print('fotos', fotos, 'galería', adb('shell', 'ls', '/sdcard/Pictures/Regla*'))
    for f in fotos:
        with open(f'{SALIDA}/{f}', 'wb') as s:
            s.write(subprocess.run(['adb', 'exec-out', 'run-as', PAQ, 'cat', f'files/fotos/{f}'], capture_output=True).stdout)
    w("document.querySelector('#f-compartir').click()")
    time.sleep(3)
    captura('compartir')
    adb('shell', 'input', 'keyevent', '4')
    time.sleep(1)
    w("Regla.atras();document.querySelector('#exportar').click()")
    time.sleep(1.5)
    print('csv', adb('shell', 'ls', '/sdcard/Download/Regla*'))
    probar_informe(w)
    print(adb('shell', 'dumpsys', 'gfxinfo', PAQ)[:600])

    with open(f'{SALIDA}/resultado.txt', 'w') as f:
        for n, real, med, mar in filas:
            f.write(f'{n}: sin medida\n' if med is None else f'{n}: real {real:.4f}, medida {med:.4f}, error {(med / real - 1) * 100:+.2f} %, margen anunciado {mar:.3f}\n')
    print(open(f'{SALIDA}/resultado.txt').read())
    for n, real, med, _ in filas:  # en las figuras con área el error de los lados se duplica
        if med is None or abs(med / real - 1) > (0.08 if n.startswith(('poligono', 'rombo', 'rectangulo')) else 0.04):
            FALLAS.append(n)


try:
    main()
finally:
    captura('99-final')
    with open(f'{SALIDA}/logcat.txt', 'w') as f:
        f.write(adb('logcat', '-d', '-v', 'time')[-500000:])
    with open(f'{SALIDA}/regla.txt', 'w') as f:
        f.write(adb('logcat', '-d', '-v', 'time', '-s', 'ReglaAR:V', 'AndroidRuntime:E'))

if FALLAS:
    raise SystemExit('No pasó: ' + ', '.join(FALLAS))

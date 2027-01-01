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
PISO = float(os.environ.get('PISO', '-1.35'))  # altura del piso de la escena respecto al punto de partida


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
                    self('''window.__E={};window.__M=null;window.__A=[];const o=Regla.nativo.bind(Regla);
                            Regla.nativo=(t,d)=>{if(t==='estado')__E=d;if(t==='completa')__M=d;if(t==='aviso')__A.push(d.codigo);return o(t,d)};1''')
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


def esperar(f, seg, paso=0.3):
    t = time.time()
    while time.time() - t < seg:
        if f():
            return True
        time.sleep(paso)
    return False


def main():
    adb('shell', 'wm', 'size', '720x1600')
    adb('shell', 'wm', 'density', '293')  # 393 puntos de ancho, igual que un Xiaomi 12
    print(adb('install', '-r', '-g', 'arcore.apk'), adb('install', '-r', '-g', 'regla-android/app/build/outputs/apk/debug/app-debug.apk'))
    adb('shell', 'settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '1')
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

    # linterna, foto y guardado, como en el uso real
    pose(0, 0, 0.6, INC)
    captura('rectangulo-vista')
    w("document.querySelector('#foto2').click()")
    time.sleep(3)
    captura('foto-aviso')
    w("document.querySelector('#guardar').click()")
    esperar(lambda: w("!document.querySelector('#h-guardar').hidden"), 10)
    time.sleep(0.6)
    captura('guardar')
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
    print(adb('shell', 'dumpsys', 'gfxinfo', PAQ)[:600])

    with open(f'{SALIDA}/resultado.txt', 'w') as f:
        for n, real, med, mar in filas:
            f.write(f'{n}: sin medida\n' if med is None else f'{n}: real {real:.4f}, medida {med:.4f}, error {(med / real - 1) * 100:+.2f} %, margen anunciado {mar:.3f}\n')
    print(open(f'{SALIDA}/resultado.txt').read())


try:
    main()
finally:
    captura('99-final')
    with open(f'{SALIDA}/logcat.txt', 'w') as f:
        f.write(adb('logcat', '-d', '-v', 'time')[-500000:])

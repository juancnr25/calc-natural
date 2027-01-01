"""Recorre Croa en un emulador y deja capturas en salida/. La app se maneja por el depurador de su WebView."""
import glob, json, math, os, re, subprocess, sys, time, urllib.request

os.makedirs('salida', exist_ok=True)
PAQ, INC, PISO = 'pe.jc.rana', -38.0, -1.35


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


def captura(n):
    with open(f'salida/{n}.png', 'wb') as f:
        f.write(subprocess.run(['adb', 'exec-out', 'screencap', '-p'], capture_output=True).stdout)
    print('captura', n, flush=True)


class Web:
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
                    self("window.__V=[];{const o=Croa.nativo;Croa.nativo=(t,d)=>{if(t!=='estado')__V.push([t,d]);return o(t,d)}};1")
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


def esperar(f, seg, paso=0.4):
    t = time.time()
    while time.time() - t < seg:
        if f():
            return True
        time.sleep(paso)
    return False


def main():
    fallas = []
    def exigir(ok, que):
        print(('bien: ' if ok else 'FALLA: ') + que, flush=True)
        if not ok:
            fallas.append(que)

    pb, emu = preparar_grpc()
    adb('shell', 'wm', 'size', '720x1600')
    adb('shell', 'wm', 'density', '293')  # 393 puntos de ancho, igual que un Xiaomi 12
    print(adb('install', '-r', '-g', 'arcore.apk'), adb('install', '-r', '-g', 'rana-android/app/build/outputs/apk/debug/app-debug.apk'))
    adb('shell', 'settings', 'put', 'global', 'hide_error_dialogs', '1')
    adb('shell', 'settings', 'put', 'secure', 'immersive_mode_confirmations', 'confirmed')
    time.sleep(20)  # el servidor sigue ocupado tras el arranque
    adb('logcat', '-c')
    adb('shell', 'am', 'start', '-n', f'{PAQ}/.MainActivity', '--ez', 'ligero', 'true')
    w = Web()
    exigir(esperar(lambda: w('!!E'), 40), 'la interfaz recibe el estado')
    time.sleep(4)
    captura('00-nombre')
    w("document.querySelector('#i-nombre').value='Kikí';document.querySelector('#f-nombre').requestSubmit();1")
    exigir(esperar(lambda: w('E.nombre') == 'Kikí', 8), 'guarda el nombre')
    time.sleep(1)
    captura('01-terrario')

    # toque real de pantalla: salta hasta el punto
    adb('shell', 'input', 'tap', '230', '1000')
    time.sleep(3)
    captura('02-salto')
    adb('shell', 'input', 'swipe', '300', '400', '420', '400', '300')
    s0 = w('E.sac')
    w('Nativo.comer(0)')
    exigir(esperar(lambda: w('E.sac') > s0, 25), f'come (antes {s0})')
    captura('03-comida')
    w('Nativo.banar()')
    time.sleep(3)
    captura('04-bano')
    exigir(esperar(lambda: w('E.lim') >= 99, 40), 'queda limpia')
    w('Nativo.truco(0)')
    time.sleep(1)
    captura('05-saludo')
    time.sleep(3)
    w('__V=[];Nativo.cazar()')
    exigir(esperar(lambda: w("document.body.classList.contains('cazando')"), 10), 'empieza la caza')
    fin = time.time() + 100
    i = 0
    while time.time() < fin and w("document.body.classList.contains('cazando')"):
        for y in (.30, .36, .42, .48):
            for x in (.3, .5, .7):
                w(f'Nativo.tocar({x + (i % 3 - 1) * .06},{y})')
                time.sleep(.12)
        i += 1
        if i == 3:
            captura('06-caza')
    exigir(w("__V.some(v=>v[0]==='fin')"), 'termina la caza')
    time.sleep(1.5)
    captura('07-fin')
    print('resultado', w("JSON.stringify(__V.filter(v=>v[0]==='fin'||v[0]==='punto').slice(-4))"))
    w('cerrar()')
    time.sleep(3)
    w("abrir('tienda')")
    exigir(w("document.querySelector('#hoja h2').textContent") == 'Tienda', 'abre la tienda')
    time.sleep(8)  # sin tarjeta gráfica, pintar diez imágenes toma segundos
    captura('08-tienda')
    w('Nativo.accesorio(0);cerrar()')
    esperar(lambda: w('E.puesto[0]') == 0, 5)
    w('__V=[];Nativo.foto()')
    exigir(esperar(lambda: w("__V.some(v=>v[0]==='foto'&&v[1].ok)"), 20), 'guarda la foto en la galería')
    print(adb('shell', 'ls', '-la', '/sdcard/Pictures/Croa'))
    w('Nativo.dormir()')
    time.sleep(3)
    captura('09-duerme')
    w('Nativo.dormir()')

    # salir y volver: la partida sigue
    g = w('E.gotas')
    adb('shell', 'input', 'keyevent', '3')
    time.sleep(2)
    # cerrar de golpe y reabrir varias veces: tiene que arrancar cada vez
    for i in range(6):
        adb('shell', 'am', 'force-stop', PAQ)
        time.sleep(i % 2 * 3)  # con pausa y sin ella: Android puede descartar un arranque pegado al cierre forzado
        adb('logcat', '-c')
        r = adb('shell', 'am', 'start', '-W', '-n', f'{PAQ}/.MainActivity', '--ez', 'ligero', 'true')
        viva = esperar(lambda: any('ResumedActivity' in l and PAQ in l for l in adb('shell', 'dumpsys', 'activity', 'activities').splitlines()), 30)
        time.sleep(5)
        pid = adb('shell', 'pidof', PAQ).strip()
        que = f'arranque {i + 1}: pid {pid}, {" ".join(r.split())[-120:]}'
        if i % 2:
            exigir(viva and pid, que)
        else:
            print('sin pausa,', 'arrancó:' if viva and pid else 'NO arrancó:', que, flush=True)
        if not (viva and pid):
            print(adb('shell', 'dumpsys', 'activity', 'exit-info', PAQ)[:3000])
            print(adb('logcat', '-d', '-b', 'crash')[-4000:])
            print('\n'.join(l for l in adb('logcat', '-d', '-v', 'time').splitlines() if PAQ in l or 'Croa' in l)[-6000:])
    w = Web()
    esperar(lambda: w('!!E'), 30)
    exigir(w('E.nombre') == 'Kikí' and w('E.gotas') == g, 'la partida sobrevive al cierre de la app')

    # AR: cámara virtual con la misma pose dictada a la app
    def pose(x, y, z, inc):
        emu.setPhysicalModel(pb.PhysicalModelValue(target=pb.PhysicalModelValue.POSITION, value=pb.ParameterValue(data=[x, y, z])))
        emu.setPhysicalModel(pb.PhysicalModelValue(target=pb.PhysicalModelValue.ROTATION, value=pb.ParameterValue(data=[inc, 0, 0])))
        w(f'Nativo.simular({x},{y},{z},{inc},{PISO})')
    w("__V=[];document.querySelector('#ar').click()")
    exigir(esperar(lambda: w('modoAR'), 25), 'abre la cámara AR')
    time.sleep(4)
    captura('10-ar-buscando')
    pose(0, 0, 0, INC)
    exigir(esperar(lambda: w('rastreo') == 'listo', 20), 'encuentra piso')
    time.sleep(1)
    captura('11-ar-hoja')
    w('Nativo.tocar(.5,.55)')
    exigir(esperar(lambda: w("__V.some(v=>v[0]==='colocada')"), 15), 'coloca la rana')
    time.sleep(5)
    captura('12-ar-rana')
    pose(0, -.55, -.75, -25)
    time.sleep(4)
    captura('13-ar-cerca')
    w('Nativo.pellizcar(1.8)')
    w('Nativo.tocar(.3,.7)')
    time.sleep(5)
    captura('14-ar-grande')
    w('Nativo.pellizcar(.55)')
    w('Nativo.cazar()')
    time.sleep(14)
    captura('15-ar-caza')
    adb('shell', 'input', 'keyevent', '4')
    time.sleep(2)
    adb('shell', 'input', 'keyevent', '3')
    time.sleep(2)
    adb('shell', 'am', 'start', '-n', f'{PAQ}/.MainActivity')
    time.sleep(6)
    captura('16-ar-vuelta')
    def atras():
        w('Croa.atras()')
        return esperar(lambda: not w('modoAR'), 2)
    exigir(esperar(atras, 15), 'vuelve al terrario')
    time.sleep(2)
    captura('17-terrario')
    log = adb('logcat', '-d', '-v', 'time')
    exigir('FATAL EXCEPTION' not in log, 'sin cierres inesperados')
    malas = [l for l in log.splitlines() if ' E/Croa' in l or 'E/Croa ' in l or 'E/Croa(' in l]
    print('\n'.join(malas[:20]))
    exigir(not malas, 'sin errores propios en el registro')
    print('\n'.join(l for l in log.splitlines() if '/Croa' in l)[:3000])
    print(adb('shell', 'dumpsys', 'meminfo', PAQ)[:2500])
    print(adb('shell', 'dumpsys', 'activity', 'exit-info', PAQ)[:4000])
    print('FALLAS:', fallas)
    return 1 if fallas else 0


cod = 1
try:
    cod = main()
finally:
    captura('99-final')
    with open('salida/logcat.txt', 'w') as f:
        f.write(adb('logcat', '-d', '-v', 'time')[-500000:])
sys.exit(cod)

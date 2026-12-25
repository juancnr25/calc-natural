# Colita Robot

Servidor de voz para la placa Waveshare ESP32-S3-Touch-LCD-1.54 y simulador para probarla en el celular antes de que llegue.

| Carpeta | Para qué sirve |
| --- | --- |
| `servidor/` | Servidor liviano en Node.js. Corre en Termux, en una laptop o en un VPS. Incluye el simulador y el panel. |
| `docker/` | Alternativa: el servidor comunitario xiaozhi-esp32-server configurado en español. Necesita Docker, que no funciona en Android sin root. |
| `../.github/workflows/colita-robot-firmware.yml` | Compila el firmware de la placa en GitHub Actions. |

## Probar en el Xiaomi 12

1. Abre Termux y pega:

```bash
curl -fsSL https://raw.githubusercontent.com/juancnr25/calc-natural/main/colita-robot/instalar.sh | bash
```

2. Escribe `colita`. Chrome abre `http://localhost:8003`.
3. En **Claves**, pega Groq y Mistral, y toca Guardar y probar.
4. En **Probar**, mantén el botón y háblale.

Para que HyperOS no la cierre: Ajustes, Aplicaciones, Termux, Ahorro de batería, Sin restricciones.

Para apagarla, Ctrl + C en Termux. Para actualizar, `colita actualizar`: tus claves y recuerdos se conservan en `~/colita-robot/servidor/datos`.

## Conectar la placa

El teléfono y la placa van en el mismo WiFi de 2.4 GHz. En **Placa** copia la dirección OTA y pégala en Opciones avanzadas de la red `Xiaozhi-XXXX`. La placa muestra un código de 6 cifras; compáralo y toca Autorizar.

La placa necesita que el servidor genere la voz. Pon una clave de Azure Speech, Mistral o Gemini.

## En una laptop o VPS

```bash
cd servidor && npm install --omit=dev && npm start
```

En un VPS arranca con `COLITA_ESCUCHA=127.0.0.1` y publica `/xiaozhi/*` con Caddy hacia el puerto 8003. El panel no se abre desde internet; entra con un túnel: `ssh -L 8003:127.0.0.1:8003 usuario@tu-vps` y abre `http://localhost:8003`.

## Firmware de la placa

En la pestaña Actions del repositorio, abre **Firmware Colita Robot**, toca Run workflow y elige la palabra de activación. Descarga `firmware-colita` y graba `merged-binary.bin` en la dirección `0x0` con [esptool-js](https://espressif.github.io/esptool-js/) desde Chrome en una laptop.

## Seguridad

- Este repositorio es público: no subas claves. `datos/` y `docker/data/.config.yaml` ya están en `.gitignore`.
- Las claves viven en `servidor/datos/config.json`, fuera de Git, y el panel solo muestra sus últimos 4 caracteres.
- El panel responde únicamente dentro del propio equipo. Desde el WiFi solo se ve el registro de placas.
- Ninguna placa conversa sin que la autorices.

## Pruebas

`cd servidor && npm run prueba` recorre una conversación completa con proveedores falsos.

Protocolo: [xiaozhi-esp32](https://github.com/78/xiaozhi-esp32) 2.6.1 (MIT). Control de cupo y gatita: Colita Libre.

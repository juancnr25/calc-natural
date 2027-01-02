# Calc Natural

Calculadora científica PWA con pantalla natural. Funciona sin conexión en Android e iOS.

Para publicar una versión nueva, sube `CACHE` en `sw.js` (calc-natural-v1 → calc-natural-v2).

## Cuadernillo de apuntes

Este repositorio también aloja el **Cuadernillo de apuntes** (actividades, calendario, indicadores, evidencia fotográfica y sincronización con Supabase).

- **PWA:** carpeta `cuadernillo/`. Se abre en `https://juancnr25.github.io/calc-natural/cuadernillo/` e instala desde Chrome o Safari.
- **APK:** carpeta `cuadernillo-android/`. El workflow `Compilar APK Cuadernillo` copia la PWA dentro del APK y publica cada versión en **Releases** (`cuadernillo-v5.N`).
- Para publicar una versión nueva del Cuadernillo, sube `CACHE` en `cuadernillo/sw.js` y `VERSION` en `cuadernillo/app.js` al mismo número. Los equipos se actualizan solos.
- El keystore de firma está en `cuadernillo-android/keystore/`. Como el repositorio es público, cualquiera puede descargarlo; para una app personal es aceptable, pero no lo reutilices para apps que distribuyas.
- **Turno 21x21:** pestaña con práctica diaria de charla en campo, bloques en descanso, tres metas y cierre con evidencia. Se guarda como actividades del cuaderno "Turno 21x21"; el audio queda solo en el equipo.
- **Estudio y ejercicio:** 18 lecciones y 5 rutinas en `cuadernillo/guia.js`. Para agregar una lección, copia el formato de las existentes; la primera opción de cada pregunta es la correcta.
- **Versión 5:** vista Hoy, captura en lenguaje natural (`leerRapido`), hora de aviso, selección múltiple, papelera de 30 días, reporte en PDF con fotos y respaldo completo con fotos (`exportCompleto`).
- **Avisos con hora:** en el APK los programa `Reminders.java`; en la PWA los envía la función `recordatorios` de Supabase, que corre cada 5 minutos.
- **Datos:** `localStorage` guarda el estado y IndexedDB guarda fotos, audio y una copia del estado para rescate. La sincronización conserva la última edición de cada registro.

## Cordel

Lecturas de misterio, fantasmas, leyendas y curiosidades, con lector propio, mochila sin conexión, voz y registro de lectura.

- **PWA:** carpeta `cordel/`. Se abre en `https://juancnr25.github.io/calc-natural/cordel/` e instala desde Chrome o Safari.
- **APK:** carpeta `cordel-android/`. El workflow `Compilar APK Cordel` publica cada versión en **Releases** (`cordel-v1.N`).
- **Lecturas:** el workflow `Recolectar lecturas de Cordel` corre a las 04:17 de Lima y publica `catalogo.json` y `textos/` en la rama `cordel-datos`. La app lee esa rama, así que las lecturas nuevas llegan sin volver a publicar.
- **Fuentes:** `cordel-recolector/fuentes.mjs`. Agrega títulos de Wikipedia, categorías o cuentos de Wikisource y sube el cambio. De El Pensante solo se guardan enlaces: su aviso no permite copiar los artículos.
- **Mitos de la selva:** cada archivo de `cordel-recolector/selva/` es una lectura. Para agregar tu versión, copia un `.md`, cambia título, temas, resumen, fuentes y texto (`autor: Tu nombre` te da el crédito) y súbelo. En unos minutos aparece en la app.
- **Relatos de la madrugada:** con el secreto `GROQ_API_KEY` en GitHub (Settings, Secrets and variables, Actions), el recolector reescribe tres artículos cada noche (`relatos.mjs`). Antes de publicar, una segunda pasada compara cada oración con la fuente y corrige o borra lo inventado; después un programa comprueba cifras y nombres. Si algo sigue sin aparecer, el relato se descarta. El detalle, con cada corrección, queda en `informe.json` de la rama `cordel-datos`. Sin el secreto, este paso se salta. La variable `GROQ_MODELO` cambia el modelo.
- **Sincronización:** `cordel/sync.js` cifra el estado con una clave que solo conocen tus equipos (PBKDF2 y AES-GCM) y lo guarda en la tabla `cordel_sync` de Supabase. `cordel/fusion.js` junta los cambios de dos equipos sin perder nada.
- **Aviso de la noche:** en el APK lo programa Android (`Aviso.java`) y suena sin internet. En la PWA llega por push desde la función `cordel-aviso` de Supabase, que un cron revisa cada 5 minutos.
- **Pruebas del recolector:** `cd cordel-recolector && npm install && npm test`.
- **Extractor:** `cordel/extractor.js` limpia los textos en la app y en el recolector. Si cambias su resultado, sube `VERSION_EXTRACTOR`.
- Para publicar una versión nueva, sube `CACHE` en `cordel/sw.js` y `VERSION` en `cordel/app.js` al mismo número.
- Las claves de IA se escriben dentro de la app y se quedan en el equipo. No subas claves: este repositorio es público.

## Atril

Presenta PDF, PowerPoint y presentaciones HTML desde el iPad, pensado para proyectar en charlas y difusiones. También edita los PDF y PowerPoint.

- **PWA:** carpeta `atril/`. Se abre en `https://juancnr25.github.io/calc-natural/atril/` e instala desde Safari o Chrome. Funciona sin internet y los archivos no salen del equipo.
- **Presentar:** `js/escenario.js`. Láser, foco, lupa, lápiz, marcador, pizarra, zoom, pausa con cuenta regresiva, vista del orador y teclado o puntero Bluetooth.
- **PowerPoint:** `js/pptx/` lee el `.pptx` y lo dibuja en canvas (temas, tablas, gráficos, SmartArt, EMF, video y animaciones por clic). `edicion.js` escribe los cambios en el XML original, así el archivo exportado sigue siendo editable en PowerPoint. No abre `.ppt` antiguos.
- **PDF:** `js/pdfdoc.js` usa PDF.js para dibujar y pdf-lib para exportar. El original no se modifica; los objetos se agregan al exportar.
- **Instalación:** en Edge o Chrome (Windows, Mac, Android) aparece el botón Instalar (`js/instalar.js`). Instalada, abre PDF, PPTX, HTML y ZIP desde el Explorador de archivos. En iPad se agrega desde Compartir.
- **HTML:** `js/html.js` abre un `.html` suelto, un `.zip` con toda la carpeta o un enlace, e incrusta estilos, imágenes y librerías para usarlo sin internet. `sw.js` lo sirve en `h/<id>` con la cabecera `sandbox`, así la presentación no puede leer los datos de Atril ni de tus otras apps. `js/puente.js` corre dentro de la página: detecta las láminas, avanza, y entrega zoom, trazos y notas. Solo se reproduce; el contenido no se edita.
- **Enlace con otro equipo:** `js/enlace.js` usa un canal de Supabase Realtime. Todo viaja cifrado con AES-GCM y una clave que sale del código de sala; no se crean tablas ni se guarda nada en el servidor.
- **Guía de ejemplo:** `ejemplo/guia.pptx` se carga la primera vez que se abre la app.
- Para publicar una versión nueva, sube `CACHE` en `atril/sw.js` y `VERSION` en `atril/js/app.js` al mismo número. Si agregas un archivo, súmalo a la lista de `sw.js`.

## Regla AR

Mide distancias, alturas y áreas con la cámara, para celulares Android con ARCore. Diseñada a la medida del Xiaomi 12.

- **APK:** carpeta `regla-android/`. El workflow `Compilar APK Regla AR` corre las pruebas de geometría e informes, copia la interfaz de `regla/` dentro del APK y publica cada versión en **Releases** (`regla-v3.5.N`). Mide sin internet.
- **PWA:** carpeta `regla/`. Se abre en `https://juancnr25.github.io/calc-natural/regla/` con Chrome en Android. Guarda sus mediciones aparte de las del APK.
- **Por qué el APK tiene motor propio:** el WebView de Android no da acceso a WebXR. La interfaz es la misma web, y la cámara, los puntos y las líneas los maneja `Motor.java` con ARCore por debajo.
- **Geometría repetida a propósito:** `regla/js/geometria.js` y `Geo.java` hacen lo mismo. Si cambias una, cambia la otra y agrega el caso en `regla/pruebas/casos.json`: las dos versiones se prueban con ese archivo.
- **Margen de error:** combina el temblor de la lectura, la distancia a la superficie, el tipo de detección y la escala del equipo. Es una estimación. Con tres comparaciones contra cinta métrica (ficha de la medición, Comparar con cinta métrica) la parte de escala sale de tus propios datos.
- **Imán y lupa (solo APK):** `Iman.java` busca con el operador de Förstner la esquina o el borde más cercano a la mira en un recorte de la imagen de la cámara. El navegador no entrega esa imagen, por eso la PWA no los tiene.
- **Bordes (solo APK):** `Relieve.java` separa las superficies del mapa de profundidad alrededor de la mira y se queda con la de adelante, para que el borde de una mesa no termine en el piso que se ve detrás. Desde el segundo punto, si lo que se ve queda detrás del plano del punto anterior, sigue ese plano y lo avisa en pantalla con el botón Tomar el fondo. Una rampa se reconoce porque lo que se ve acompaña a la recta entre los dos puntos: ahí mide sobre la rampa.
- **Puntos que no flotan (solo APK):** `Rastro.java` guarda imágenes del visor cada pocos centímetros de camino y, por cada punto fijado, busca la distancia que hace coincidir lo que lo rodea en todas ellas. Corrige el punto mientras la persona camina hacia el siguiente y deja de hacerlo cuando la medida se guarda o se fotografía. Si las imágenes contradicen un punto bien medido, pide tres lugares distintos y cálculos seguidos que coincidan antes de moverlo. Si la superficie es lisa o no hubo movimiento, no toca el punto.
- **Informes:** `redaccion.js` arma los datos, decide cada resultado (cumple, no cumple, no concluyente) y revisa el texto; `ia.js` llama a Groq, Gemini o Mistral con la clave que el usuario guarda en su equipo; `pdf.js` y `docx.js` escriben los archivos sin librerías. La IA solo redacta: la tabla, el método y los resultados salen de la app. Sin clave o sin señal, el botón Armar sin IA usa una plantilla.
- **Prueba en emulador:** el workflow `Probar Regla AR en emulador` se corre a mano. Recorre el APK completo (cámara, imán, siete mediciones de tamaño conocido, foto, guardado, teclado, compartir e informe) y deja capturas en los artefactos. El rastreo de ARCore solo se puede comprobar en un celular real: el servidor de GitHub no tiene tarjeta gráfica.
- Para publicar una versión nueva, sube `CACHE` en `regla/sw.js` y `VERSION` en `regla/js/app.js`. Si agregas un archivo, súmalo a la lista de `sw.js`.
- El keystore está en `regla-android/keystore/` y el repositorio es público: sirve para uso personal, no para apps que distribuyas.

## Colita Robot

La carpeta `colita-robot/` guarda el servidor de voz de Colita para la placa Waveshare ESP32-S3 y un simulador para probarla en el celular. Se instala en Termux con:

```bash
curl -fsSL https://raw.githubusercontent.com/juancnr25/calc-natural/main/colita-robot/instalar.sh | bash
```

El workflow `Firmware Colita Robot` compila el firmware de la placa. Los detalles están en `colita-robot/README.md`. No subas claves: este repositorio es público.

## Croa

Mascota voxel en realidad aumentada: una rana que cuidas, entrenas y llevas a cazar insectos en tu propio espacio. Hecha a la medida del Xiaomi 12 (Android 10 o superior).

- **APK:** carpeta `rana-android/`. El workflow `Compilar APK Croa` corre las pruebas del juego y publica cada versión en **Releases** (`croa-v1.0.N`). Juega sin internet; solo la primera vez Android puede pedir "Servicios de Google Play para RA".
- **Motor:** `Motor.java` maneja ARCore (piso, ancla, luz y profundidad) y el ritmo de cuadros. `Escena.java` dibuja con OpenGL ES 3. `Mundo.java` tiene el juego y `Estado.java` lo que se guarda y las reglas.
- **La rana:** `Modelos.java` arma las piezas cubo por cubo según la lámina y `Rana.java` las anima.
- **Interfaz:** `assets/` es una página propia, transparente, encima de la escena. Solo muestra datos y envía toques.
- **Calor:** dibuja a 60 cuadros, baja a 30 cuando Android avisa que el equipo está caliente y apaga la profundidad si sigue subiendo.
- **Precisión en GPU Adreno:** los shaders van en `highp`. En `mediump` (16 bits) las normales de piezas de milímetros se anulan y las caras salen negras; `MEDIA=-Dmedia=true pruebas/escritorio/probar.sh revisar /tmp/x` imita esa GPU y cuenta caras negras en 640 vistas.
- **Pruebas:** `pruebas/escritorio/juego.sh` prueba las reglas, `pruebas/escritorio/probar.sh` dibuja la escena en la PC y `pruebas/emulador.py` recorre la app en un emulador de GitHub.
- El keystore está en `rana-android/keystore/` y es público, igual que el de las otras apps. No lo reutilices para apps que distribuyas.

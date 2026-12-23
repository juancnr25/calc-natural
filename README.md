# Calc Natural

Calculadora científica PWA con pantalla natural. Funciona sin conexión en Android e iOS.

Para publicar una versión nueva, sube `CACHE` en `sw.js` (calc-natural-v1 → calc-natural-v2).

## Cuadernillo de apuntes

Este repositorio también aloja el **Cuadernillo de apuntes** (actividades, calendario, indicadores, evidencia fotográfica y sincronización con Supabase).

- **PWA:** carpeta `cuadernillo/`. Se abre en `https://juancnr25.github.io/calc-natural/cuadernillo/` e instala desde Chrome o Safari.
- **APK:** carpeta `cuadernillo-android/`. El workflow `Compilar APK Cuadernillo` copia la PWA dentro del APK y publica cada versión en **Releases** (`cuadernillo-v4.N`).
- Para publicar una versión nueva del Cuadernillo, sube `CACHE` en `cuadernillo/sw.js`.
- El keystore de firma está en `cuadernillo-android/keystore/`. Como el repositorio es público, cualquiera puede descargarlo; para una app personal es aceptable, pero no lo reutilices para apps que distribuyas.
- **Turno 21x21:** pestaña con práctica diaria de charla en campo, bloques en descanso, tres metas y cierre con evidencia. Se guarda como actividades del cuaderno "Turno 21x21"; el audio queda solo en el equipo.
- **Estudio y ejercicio:** 18 lecciones y 5 rutinas en `cuadernillo/guia.js`. Para agregar una lección, copia el formato de las existentes; la primera opción de cada pregunta es la correcta.

#!/bin/sh
# Dibuja la escena del juego en la PC (Linux con Java 21 y Mesa). Uso: ./probar.sh poses|juego|angulos|revisar|iconos carpeta
# Con MEDIA=-Dmedia=true imita la precisión de 16 bits de las GPU de celular.
cd "$(dirname "$0")" || exit 1
S=../../app/src/main/java/pe/jc/rana
B="${TMPDIR:-/tmp}/rana-clases"
mkdir -p "$B"
javac --enable-preview --release 21 -nowarn -d "$B" android/opengl/GLES30.java pe/jc/rana/Captura.java $S/Mat.java $S/Voxel.java $S/Modelos.java $S/Rana.java $S/Estado.java $S/Mundo.java $S/Escena.java $S/Gl.java $S/Sonidos.java 2>&1 | grep -v -e '^Note' -e '^Picked'
exec java --enable-preview $MEDIA -Djava.awt.headless=true --enable-native-access=ALL-UNNAMED -cp "$B" pe.jc.rana.Captura "$1" "$2" 2>&1 | grep -v '^Picked'

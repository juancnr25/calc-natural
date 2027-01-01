#!/bin/sh
# Corre las pruebas del juego sin Gradle (Linux con Java 21 y junit4).
cd "$(dirname "$0")/../.." || exit 1
S=app/src/main/java/pe/jc/rana; B="${TMPDIR:-/tmp}/rana-pruebas"; J=/usr/share/java
mkdir -p "$B"
javac --release 17 -nowarn -d "$B" -cp $J/junit4.jar $S/Mat.java $S/Voxel.java $S/Modelos.java $S/Rana.java $S/Estado.java $S/Mundo.java $S/Sonidos.java app/src/test/java/pe/jc/rana/JuegoTest.java 2>&1 | grep -v Picked
java -cp "$B:$J/junit4.jar:$J/hamcrest-all.jar" org.junit.runner.JUnitCore pe.jc.rana.JuegoTest 2>&1 | grep -v -e Picked -e 'reflect' -e 'org.junit'

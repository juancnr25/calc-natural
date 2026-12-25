#!/usr/bin/env bash
# Instala o actualiza Colita Robot en Termux. Conserva tus claves y recuerdos.
#   curl -fsSL https://raw.githubusercontent.com/juancnr25/calc-natural/main/colita-robot/instalar.sh | bash
# Todo va dentro de una función: así bash lee el archivo completo antes de ejecutar la primera línea.
set -e
REPO="juancnr25/calc-natural"; RAMA="main"
DESTINO="$HOME/colita-robot"
di() { printf '\n\033[1;33m%s\033[0m\n' "$1"; }

principal() {
  if [ -z "$PREFIX" ] || [ ! -d "$PREFIX/bin" ]; then echo "Este instalador es para Termux. En una laptop usa: cd servidor && npm install && npm start"; exit 1; fi

  if ! command -v node >/dev/null 2>&1 || [ "$(node -p 'process.versions.node.split(".")[0]')" -lt 20 ]; then
    di "Instalo Node.js (la primera vez tarda unos minutos)"
    pkg upgrade -y -o Dpkg::Options::="--force-confold" </dev/null || true
    pkg install -y nodejs-lts </dev/null || pkg install -y nodejs </dev/null
  fi

  # si el script está junto a sus archivos (zip o git) usa esos; si llegó por curl, los descarga
  local origen="" tmp=""
  if [ -f "${BASH_SOURCE[0]:-}" ]; then origen="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; fi
  if [ ! -f "$origen/servidor/servidor.mjs" ]; then
    di "Descargo Colita desde GitHub"
    tmp="$(mktemp -d)"
    curl -fsSL "https://codeload.github.com/$REPO/tar.gz/refs/heads/$RAMA" | tar -xz -C "$tmp"
    origen="$(echo "$tmp"/*/colita-robot)"
    [ -f "$origen/servidor/servidor.mjs" ] || { echo "La descarga llegó incompleta. Repite el comando."; exit 1; }
  fi
  if [ "$origen" != "$DESTINO" ]; then
    mkdir -p "$DESTINO"
    cp -R "$origen/." "$DESTINO/"
  fi
  if [ -n "$tmp" ]; then rm -rf "$tmp"; fi

  di "Preparo tres librerías"
  (cd "$DESTINO/servidor" && npm install --omit=dev --no-audit --no-fund --loglevel=error </dev/null)

  cat > "$PREFIX/bin/colita" <<FIN
#!$PREFIX/bin/bash
# colita             enciende el servidor y abre el simulador (detener: Ctrl + C)
# colita actualizar  trae la última versión de GitHub y conserva tus claves
if [ "\$1" = "actualizar" ]; then
  curl -fsSL https://raw.githubusercontent.com/$REPO/$RAMA/colita-robot/instalar.sh | bash
  exit \$?
fi
cd "$DESTINO/servidor" || exit 1
abrir() { command -v termux-open-url >/dev/null && termux-open-url http://localhost:8003 >/dev/null 2>&1; }
if node -e 'fetch("http://127.0.0.1:8003/xiaozhi/ota/").then(r=>process.exit(r.ok?0:1),()=>process.exit(1))' 2>/dev/null; then
  echo "Colita ya está encendida. Abro el simulador."; abrir; exit 0
fi
command -v termux-wake-lock >/dev/null && termux-wake-lock 2>/dev/null
trap 'command -v termux-wake-unlock >/dev/null && termux-wake-unlock 2>/dev/null' EXIT
( sleep 2; abrir ) &
node servidor.mjs
FIN
  chmod +x "$PREFIX/bin/colita"

  di "Compruebo que el audio funciona en este teléfono"
  (cd "$DESTINO/servidor" && node pruebas/rapida.mjs)

  di "Listo. Escribe:  colita"
  echo "Se abrirá el simulador en Chrome. Pega tus claves en la pestaña Claves."
}
principal "$@"

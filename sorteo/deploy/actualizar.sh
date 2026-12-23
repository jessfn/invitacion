#!/usr/bin/env bash
# Actualiza el sorteo con lo último de git. Ejecutar como root:  bash /opt/invitacion/sorteo/deploy/actualizar.sh
set -euo pipefail
REPO_DIR="${REPO_DIR:-/opt/invitacion}"
APP_DIR="$REPO_DIR/sorteo"
APP_USER="invitacion"
[ "$(id -u)" -eq 0 ] || { echo "Ejecuta este script como root."; exit 1; }
git -c safe.directory="$REPO_DIR" -C "$REPO_DIR" fetch --all --quiet
git -c safe.directory="$REPO_DIR" -C "$REPO_DIR" reset --hard origin/main
chown -R "$APP_USER":"$APP_USER" "$REPO_DIR"
sudo -u "$APP_USER" bash -c "cd '$APP_DIR' && npm ci --omit=dev"
systemctl restart sorteo
sleep 2
curl -fsS "http://127.0.0.1:$(grep -E '^PORT=' /etc/sorteo.env | cut -d= -f2)/api/salud" && echo " <- sorteo actualizado y respondiendo"

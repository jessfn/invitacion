#!/usr/bin/env bash
# Instala el sorteo en el MISMO VPS que ya tiene la invitación, en su propio subdominio.
# Antes: en tu DNS crea un registro A  sorteonavidad  →  la IP del VPS (la misma de fiestatic).
# Ejecutar como root:  bash /opt/invitacion/sorteo/deploy/instalar.sh
# Pide solo la clave del organizador (si no defines ADMIN_CLAVE). Es repetible.
set -euo pipefail

DOMINIO="${DOMINIO:-sorteonavidad.minvitacion.cloud}"
REPO_DIR="${REPO_DIR:-/opt/invitacion}"
APP_DIR="$REPO_DIR/sorteo"
PUERTO="${PUERTO:-3200}"
APP_USER="invitacion"
ENV_FILE="/etc/sorteo.env"
ENV_INVITACION="/etc/invitacion.env"
BASE_DATOS="sorteonavidad"

[ "$(id -u)" -eq 0 ] || { echo "Ejecuta este script como root."; exit 1; }
[ -d "$APP_DIR" ] || { echo "No encuentro $APP_DIR. Primero actualiza el repositorio: git -C $REPO_DIR pull"; exit 1; }
paso() { printf '\n\033[1;33m==> %s\033[0m\n' "$*"; }

paso "Código y dependencias"
git -c safe.directory="$REPO_DIR" -C "$REPO_DIR" fetch --all --quiet
git -c safe.directory="$REPO_DIR" -C "$REPO_DIR" reset --hard origin/main
mkdir -p "$APP_DIR/data"
chown -R "$APP_USER":"$APP_USER" "$REPO_DIR"
sudo -u "$APP_USER" bash -c "cd '$APP_DIR' && npm ci --omit=dev"

paso "Base de datos PostgreSQL ($BASE_DATOS)"
sudo -u postgres psql -v ON_ERROR_STOP=1 -f "$APP_DIR/deploy/crear-base.sql"

paso "Configuración privada ($ENV_FILE)"
if [ ! -f "$ENV_FILE" ]; then
  [ -f "$ENV_INVITACION" ] || { echo "No existe $ENV_INVITACION; instala primero la invitación."; exit 1; }
  # Reutiliza el usuario y la contraseña de PostgreSQL de la invitación; solo cambia el nombre de la base.
  URL_BD="$(grep -E '^DATABASE_URL=' "$ENV_INVITACION" | cut -d= -f2- | sed -E "s#/[^/]+\$#/$BASE_DATOS#")"
  [ -n "$URL_BD" ] || { echo "No pude leer DATABASE_URL de $ENV_INVITACION"; exit 1; }
  if [ -z "${ADMIN_CLAVE:-}" ]; then read -r -s -p "Clave del organizador para /admin: " ADMIN_CLAVE; echo; fi
  [ "${#ADMIN_CLAVE}" -ge 8 ] || { echo "La clave debe tener al menos 8 caracteres."; exit 1; }
  umask 077
  cat >"$ENV_FILE" <<EOT
PORT=$PUERTO
TRUST_PROXY=1
URL_PUBLICA=https://$DOMINIO
DATABASE_URL=$URL_BD
ADMIN_CLAVE=$ADMIN_CLAVE
EOT
  chown root:"$APP_USER" "$ENV_FILE"; chmod 640 "$ENV_FILE"
else
  echo "Ya existe $ENV_FILE; se conserva."
fi

paso "Servicio systemd"
cat >/etc/systemd/system/sorteo.service <<EOT
[Unit]
Description=Sorteo navideño de pantuflas
After=network.target postgresql.service
Wants=postgresql.service

[Service]
Type=simple
User=$APP_USER
Group=$APP_USER
WorkingDirectory=$APP_DIR
EnvironmentFile=$ENV_FILE
ExecStart=/usr/bin/node server/index.js
Restart=always
RestartSec=3
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ProtectHome=true
ReadWritePaths=$APP_DIR/data

[Install]
WantedBy=multi-user.target
EOT
systemctl daemon-reload
systemctl enable sorteo >/dev/null
systemctl restart sorteo
sleep 3
systemctl --no-pager --lines=5 status sorteo || true
curl -fsS "http://127.0.0.1:$PUERTO/api/salud" && echo " <- el sorteo responde"

paso "Nginx para $DOMINIO"
cat >"/etc/nginx/sites-available/$DOMINIO" <<EOT
server {
    listen 80;
    listen [::]:80;
    server_name $DOMINIO;

    client_max_body_size 16k;

    location / {
        proxy_pass http://127.0.0.1:$PUERTO;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        # Se reemplaza (no se acumula) para que nadie pueda falsear su IP.
        proxy_set_header X-Forwarded-For \$remote_addr;
        proxy_set_header X-Forwarded-Proto \$scheme;
        proxy_set_header Connection "";
    }
}
EOT
ln -sf "/etc/nginx/sites-available/$DOMINIO" "/etc/nginx/sites-enabled/$DOMINIO"
nginx -t
systemctl reload nginx

paso "Certificado HTTPS (Let's Encrypt)"
IP_PUBLICA="$(curl -fsS https://api.ipify.org || true)"
IP_DNS="$(getent hosts "$DOMINIO" | awk '{print $1}' | head -n1 || true)"
echo "IP del servidor: ${IP_PUBLICA:-?}  ·  IP del DNS de $DOMINIO: ${IP_DNS:-sin resolver}"
if [ -z "$IP_DNS" ] || { [ -n "$IP_PUBLICA" ] && [ "$IP_PUBLICA" != "$IP_DNS" ]; }; then
  echo "AVISO: el DNS de $DOMINIO aún no apunta a este servidor; el certificado fallará hasta que lo haga."
fi
certbot --nginx -d "$DOMINIO" --non-interactive --agree-tos --register-unsafely-without-email --redirect

paso "Listo"
echo "Sorteo:    https://$DOMINIO"
echo "Panel:     https://$DOMINIO/admin   (con tu clave de organizador)"
echo "Enlaces:   cd $APP_DIR && set -a && . $ENV_FILE && set +a && sudo -E -u $APP_USER node server/enlaces.js"
echo "Actualizar: bash $APP_DIR/deploy/actualizar.sh"

# Sorteo navideño de pantuflas

Sorteo con ruleta animada para el intercambio de pantuflas. **Sin registro**: cada persona recibe un
enlace personal y secreto, gira la ruleta una sola vez y ve a quién le toca regalar (con su talla).
Vive en su propio subdominio, `https://sorteonavidad.minvitacion.cloud`, y es independiente de la invitación
(carpeta, base de datos, servicio y puerto propios).

## Cómo funciona

- Hay **16 enlaces distintos** (`/s/<clave>`), uno por participante, con una clave aleatoria de 128 bits.
- La ruleta siempre muestra a todos, pero el servidor decide a quién le toca:
  nunca a uno mismo y nunca a alguien a quien ya le tocó a otra persona (esa persona "ya no cuenta").
- Se evita el callejón sin salida del final (que al último solo le quedara su propio nombre).
- Al salir el resultado se avisa que lo guarden (captura o anotarlo): el enlace queda **bloqueado** para siempre.
  Quien lo vuelva a abrir solo ve «Este enlace ya fue usado», sin nombre ni resultado.
- Si recargan la pestaña antes de pulsar «Ya lo guardé», el resultado reaparece en esa misma pestaña
  (se respalda en `sessionStorage`, no se comparte entre dispositivos).
- Cada giro se guarda en una transacción con la tabla bloqueada: dos giros simultáneos no se pisan.

## Sonido

- Suena **siempre** de fondo el mix navideño (`public/assets/musica/mix-navideno.mp3`), en bucle. Para cambiarlo
  reemplaza ese archivo y sube el `?v=` en `public/js/app.js`.
- Los navegadores no permiten audio sin un toque: se intenta al abrir la página y, si lo bloquean, empieza en el
  primer toque (mientras tanto aparece «Toca para activar la música»).
- Al salir el resultado suena un efecto de sorpresa feliz y la música baja un momento. El botón 🔊 silencia todo.

## Participantes y tallas

Están en [`server/participantes.js`](server/participantes.js) (las tallas de la libreta). Edita ahí **antes**
de repartir los enlaces; los enlaces ya generados no cambian al reiniciar.

## Uso local

```bash
cd sorteo
npm install
npm start              # http://localhost:3200  (sin DATABASE_URL usa PGlite en data/pgdata)
npm run enlaces        # imprime los 16 enlaces
npm run prueba         # simula 150 sorteos completos y verifica las reglas
```

| Variable | Descripción |
| --- | --- |
| `PORT` | Puerto (por defecto `3200`) |
| `DATABASE_URL` | PostgreSQL de producción; sin ella se usa PGlite |
| `ADMIN_CLAVE` | Activa `/admin` (enlaces para copiar o mandar por WhatsApp y quién ya giró). Mínimo 8 caracteres |
| `URL_PUBLICA` | Dominio con el que se arman los enlaces, p. ej. `https://sorteonavidad.minvitacion.cloud` |
| `TRUST_PROXY` | `1` detrás de Nginx |

El panel `/admin` **nunca** muestra a quién le tocó cada persona, solo quién ya giró.

## Si alguien perdió su resultado

Quien organiza puede recuperarlo desde la terminal del servidor (queda guardado en la base de datos):

```bash
cd /opt/invitacion/sorteo && set -a && . /etc/sorteo.env && set +a && sudo -E -u invitacion node server/recuperar.js Sofi
```

## Despliegue en el VPS (subdominio)

1. En el DNS de `minvitacion.cloud` crea un registro **A** `sorteonavidad` con la misma IP que `fiestatic`.
2. En el VPS, como root:

```bash
git -C /opt/invitacion pull
bash /opt/invitacion/sorteo/deploy/instalar.sh
```

Reutiliza el PostgreSQL y el usuario del sistema de la invitación, crea la base `sorteonavidad`, el servicio
`sorteo` (puerto 3200), el sitio de Nginx y el certificado HTTPS. Pide solo la clave del organizador.
Para actualizar después de un `git push`: `bash /opt/invitacion/sorteo/deploy/actualizar.sh`.

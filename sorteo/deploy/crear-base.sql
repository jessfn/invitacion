-- Crea la base de datos del sorteo en PostgreSQL (la misma instalación que usa la invitación).
-- Ejecutar como superusuario:  sudo -u postgres psql -f sorteo/deploy/crear-base.sql
-- Es seguro repetirlo. Las tablas las crea la aplicación al arrancar.
SELECT 'CREATE DATABASE sorteonavidad OWNER jesus ENCODING ''UTF8'' TEMPLATE template0'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'sorteonavidad')
\gexec

# Yeiker Barber Shop

Sistema web para el local de Santiago de los Caballeros. Incluye sitio público, agenda con enlaces privados, panel, clientes, inventario, recogida de pedidos, ventas, caja, finanzas, promociones y PWA. Funciona con Next.js, PostgreSQL y un directorio de imágenes persistente.

## Inicio local con Docker

Requisitos: Docker Engine y Compose. Copia `.env.example` a `.env`, define una contraseña propia y actualiza ambas URL de conexión. Codifica los caracteres especiales de la contraseña en las URL. Para trabajar desde el navegador local usa `APP_ORIGIN=http://localhost:3000`. Abre esa misma dirección para que la validación de origen coincida.

```sh
docker compose up -d --build
docker compose ps
```

El contenedor ejecuta las migraciones antes de iniciar. Crea una cuenta inicial en una sesión interactiva. Los valores de la contraseña se pasan al proceso por el entorno y se limpian al salir.

```sh
docker compose exec app sh
printf 'Correo: '
read -r ADMIN_EMAIL
printf 'Contraseña (mínimo 12 caracteres): '
stty -echo
read -r ADMIN_PASSWORD
stty echo
printf '\n'
export ADMIN_EMAIL ADMIN_PASSWORD
npm run db:admin
unset ADMIN_EMAIL ADMIN_PASSWORD
exit
```

Entra en [el panel local](http://localhost:3000/admin). Configura el nombre y las imágenes, el contacto, las políticas, los barberos, los intervalos de trabajo y los servicios que cada barbero puede realizar. Configura los precios en RD$. La ficha pública no publica teléfonos ni redes hasta que los ingreses. La fotografía inicial es ilustrativa. Antes de salir a producción, configura los datos reales en una base limpia.

## Desarrollo con Node.js

Usa Node.js 24 y PostgreSQL 18. Con PostgreSQL instalado, crea una base UTF-8 y ajusta `DATABASE_URL`. Para levantar solo la base mediante Compose, ejecuta `docker compose -f compose.yaml -f compose.dev.yaml up -d database`.

```sh
npm ci
npm run db:migrate
npm run db:seed
npm run dev
```

`db:seed` es opcional y carga servicios, horarios y fotografías ilustrativas en una base recién migrada. Nunca lo ejecutes contra una base de operación. Establece `ADMIN_EMAIL` y `ADMIN_PASSWORD` en tu sesión y ejecuta `npm run db:admin` para crear el administrador. Puedes configurar `ADMIN_NAME`. El comando no actualiza cuentas ya existentes.

```sh
npm test
npm run typecheck
npm run lint
npm run build
```

Para la integración, crea una base PostgreSQL desechable cuyo nombre termine en `_test` o `_tests` y configura `TEST_DATABASE_URL` antes de ejecutar `npm test`. Las pruebas ejecutan las migraciones y crean registros aislados por negocio. Borra esa base mediante el procedimiento de tu entorno de pruebas cuando ya no la necesites.

## Despliegue en Coolify

1. Crea un recurso Docker Compose desde este repositorio y asigna al servicio `app` un dominio HTTPS en el puerto interno 3000.
2. Configura `APP_ORIGIN` con el origen público exacto, sin barra final. Ajusta `POSTGRES_PASSWORD` y `COMPOSE_DATABASE_URL` con el nombre interno `database`. Conserva PostgreSQL en la red interna y configura la creación de copias de ambos volúmenes.
3. Comprueba `GET /api/health`, crea la cuenta de propietario desde la terminal del servicio y prueba una reservación privada y un cierre de caja con tus datos de aceptación.
4. En Android, instala la PWA desde el menú del navegador. En iPhone, usa Safari y **Agregar a pantalla de inicio**. La PWA conserva una pantalla de desconexión. Las citas, operaciones financieras y datos privados necesitan una conexión activa.

Las cookies de producción se marcan `Secure`. Usa HTTPS fuera de localhost. Activa `TRUST_PROXY=true` únicamente cuando el proxy frontal sanee `X-Forwarded-For` y `X-Real-IP` y controle el acceso al puerto de la app. Así el límite público usa la IP recibida del proxy. Los límites de usuarios autenticados usan el identificador de su cuenta.

## Copias de seguridad y restauración

Detén temporalmente `app` durante una copia coordinada para que la base y las fotos correspondan al mismo punto. Crea los archivos desde una terminal POSIX con redirección binaria:

```sh
docker compose stop app
docker compose exec -T database pg_dump -U yeiker -d yeiker -Fc > yeiker.dump
docker compose run --rm --no-deps -T app tar -czf - -C /app/data/uploads . > yeiker-uploads.tar.gz
docker compose up -d app
```

Cambia usuario y base si usas otros nombres. Custodia los archivos fuera del servidor con acceso restringido. Incluyen datos privados. Para practicar la restauración, usa un proyecto Compose aislado con volúmenes limpios y una base vacía. Antes de restaurar, comprueba que el respaldo provenga de una fuente de confianza.

```sh
docker compose stop app
docker compose up -d database
docker compose exec -T database pg_restore --exit-on-error --single-transaction -U yeiker -d yeiker < yeiker.dump
docker compose run --rm --no-deps -T app tar -xzf - -C /app/data/uploads < yeiker-uploads.tar.gz
docker compose up -d app
```

Comprueba el estado, los horarios, una foto y un comprobante interno en el entorno restaurado.

## Operación

- Los bloqueos y las citas ocupan el mismo calendario. Los horarios se interpretan en `America/Santo_Domingo`.
- Un pedido en línea solicita recogida. Valida existencias cuando el cliente lo envía y vuelve a validarlas al cobrar. El stock se descuenta en la entrega registrada por el propietario.
- El comprobante de venta es interno y sin valor fiscal. Una anulación total requiere motivo, caja abierta y revierte el inventario y los pagos en los reportes.
- WhatsApp abre enlaces `wa.me` para que la persona envíe el mensaje. Las alertas se consultan desde el panel, que se actualiza periódicamente.
- La configuración y los permisos están limitados a este negocio. Consulta [la hoja de ruta](docs/ROADMAP.md) para conocer decisiones y verificaciones.

# Hoja de ruta

| Fase | Entregables | Estado |
| --- | --- | --- |
| 1 | Esquema migrado en PostgreSQL, sesiones propias y sitio público adaptable | Implementado |
| 2 | Disponibilidad, cita web, enlace privado, agenda y bloqueos | Implementado |
| 3 | CRM, servicios, permisos de barberos, galería y contenido editable | Implementado |
| 4 | Solicitudes de recogida, inventario, cobros, caja, gastos y reportes | Implementado |
| 5 | Promociones, fidelización por visitas, notificaciones internas y PWA | Implementado |
| 6 | Validaciones, pruebas, guía, Docker Compose y salud del servicio | Implementado. Pruebas de infraestructura pendientes |

## Arquitectura

- `src/app` contiene las rutas públicas, el panel y los controladores HTTP.
- `src/components` contiene los componentes de presentación y formularios.
- `src/lib` contiene servicios transaccionales, validaciones, sesiones y acceso a datos.
- `src/lib/migrations` versiona el modelo relacional con TypeORM.
- `scripts` contiene migración, creación del administrador y datos ilustrativos.

El modelo separa negocio, usuarios y sesiones, profesionales y jornadas, clientes y citas con sus detalles, catálogo e inventario, pedidos, caja, ventas y pagos, gastos, promociones, galería, notificaciones y auditoría. Las tablas comerciales se asocian al negocio o a una entidad padre. Los bloqueos y las citas comparten una restricción de exclusión por barbero. La caja y el inventario se actualizan en las mismas transacciones que sus comprobantes. Se almacenan montos en centavos y fechas operativas como `timestamptz`.

## Decisiones de operación

- La agenda usa intervalos contiguos y permite programar almuerzos con jornadas partidas o crear bloqueos por vacaciones. Las cancelaciones y ausencias liberan el intervalo.
- El precio, los servicios, la duración y el tiempo de preparación se conservan en las citas. Un enlace privado da acceso a consultar, reprogramar o cancelar la cita sin registro.
- El propietario valida la fidelización en la cita manual. Así una persona que solo conoce el teléfono de otra no puede usar sus visitas para obtener un descuento en línea.
- Un pedido de recogida se cobra al entregar. La venta actualiza existencias y caja en una transacción. La devolución implementada revierte el comprobante completo.
- Las alertas internas se actualizan cada 30 segundos con el centro abierto. El servidor crea el aviso de proximidad al consultar el centro con una cita dentro de la siguiente hora.
- Las fotos se almacenan en dos directorios del volumen persistente. Las fotos de clientes requieren sesión de propietario y usan respuestas sin caché.
- El service worker conserva únicamente el documento de desconexión y los iconos.

## Validación y pendientes de puesta en marcha

### Cobro de citas desde el celular · 10 de diciembre de 2026

«Registrar cobro» abre una pantalla con el cliente, los servicios y el total de la cita. Se elige el método de pago antes de registrar el cobro. Los productos, servicios adicionales y descuentos están en una sección desplegable. El pago combinado muestra cuánto falta o sobra. Si la caja está cerrada, se puede abrir y continuar desde la misma cita.

El comprobante interno se abre al registrar el cobro. Muestra el total, el código, los conceptos y los métodos usados. Se puede imprimir y volver a la cita en la agenda. Si la cita ya tiene un cobro, el enlace abre el comprobante existente. Los cobros y comprobantes requieren sesión de propietario.

Se aplicaron `frontend-design`, `cro` y `web-design-guidelines`. En Chromium se comprobó la apertura de caja, el pago por transferencia, un pago combinado con descuento, un reintento desde una segunda pestaña, la vista de impresión y el regreso a la agenda. Se revisó el ancho de 320 a 1440 px y el acceso al comprobante con y sin sesión. Pasaron las 12 pruebas con PostgreSQL, el linter, TypeScript y la compilación. Queda pendiente probar la impresión con los dispositivos del local.

### Agenda de hoy en el panel móvil · 10 de diciembre de 2026

El inicio del panel abre en «Agenda de hoy». La atención en curso y la próxima cita aparecen al principio de la lista. Las vistas «Todas», «Activas» y «Cerradas» muestran sus cantidades y se pueden abrir directamente por URL.

Cada cita muestra la hora, el cliente, el servicio, el barbero y el estado. El personal puede confirmar, marcar la llegada, iniciar o finalizar el servicio desde la tarjeta. El propietario puede abrir el cobro o su comprobante. «Detalles» reúne la llamada, la ficha del cliente cuando corresponde, la reprogramación y las acciones que piden confirmación, como cancelar o marcar una ausencia.

Se aplicaron `frontend-design`, `cro` y `web-design-guidelines`. En Chromium se verificaron los filtros, la secuencia de atención, la cita seleccionada en el punto de venta, la cancelación con confirmación y el cambio de fecha. Se revisó el panel de 320 a 1440 px y se abrió «Detalles» con el teclado. Pasaron las 12 pruebas con PostgreSQL, el linter, TypeScript y la compilación. Queda pendiente probar la jornada con el personal en teléfonos físicos.

### Portada y reserva móvil · 10 de diciembre de 2026

La portada presenta el nombre, la ubicación y los accesos para reservar y consultar los precios. Los próximos turnos muestran el servicio, el precio y la duración antes de pedir los datos del cliente. La foto inicial se identifica como ilustrativa y el panel puede sustituirla. El acceso a WhatsApp aparece junto a la ubicación cuando el negocio configura su número.

La reserva muestra la validación del teléfono al lado del campo, devuelve el foco al número si hay que corregirlo y conserva los datos ya escritos. La galería se abre y cierra con el teclado y devuelve el foco a la foto seleccionada.

Se aplicaron las guías de `frontend-design`, `cro` y `web-design-guidelines`. Se revisó el diseño en Chromium a 390 y 1440 px, el menú a 320 px y el flujo desde un turno de portada hasta su comprobante, con un teléfono inválido y una reserva concurrente. Pasaron las 12 pruebas con PostgreSQL, ESLint, TypeScript y la compilación. Queda pendiente medir el uso con clientes reales.

### Uso diario del panel · 3 de diciembre de 2026

El menú público incluye «Panel del personal». Después de iniciar sesión, la pantalla inicial muestra «Agenda de hoy». En la agenda se puede volver a «Hoy», cambiar entre día, semana y mes o desplegar «Fecha y filtros». El resumen de los filtros activos sigue visible al cerrar los controles.

Una hora libre abre «Nueva cita» con servicio, barbero, fecha y hora seleccionados. La agenda vuelve a comprobar el espacio antes de pedir los datos del cliente. Los formularios de creación de citas y bloqueo tienen su propia pantalla y permiten regresar al período y a los filtros elegidos.

Las referencias fueron el botón «Hoy» y la navegación por períodos de [Google Calendar](https://support.google.com/calendar/answer/6110849?hl=es), y la creación de citas desde un horario disponible de [Square Appointments](https://squareup.com/help/us/en/article/5349-schedule-and-accept-appointments).

En Chromium se verificaron el ingreso al panel desde el menú móvil, las tres vistas, el regreso a hoy, los filtros, la apertura del formulario de bloqueo y la confirmación de una cita desde un espacio libre. Al volver a abrir el enlace ocupado se ofrecieron otros horarios. Se comprobó que la agenda cabe en pantallas de 320, 390, 768 y 1440 px. Queda pendiente observar estas tareas con el personal de la barbería en una jornada real.

### Mejoras de reserva y agenda · 3 de diciembre de 2026

La portada ofrece hasta tres horas distintas para el servicio indicado. Busca en las agendas de los barberos habilitados durante los próximos siete días y respeta el límite de anticipación del negocio. Cada enlace abre la reserva con servicio, barbero y hora seleccionados. El servidor comprueba de nuevo el turno al abrir el enlace, al revisar los datos y al confirmar la cita.

El cliente puede volver a un paso anterior y conservar sus datos. Si otra persona ocupa la hora elegida, la reserva vuelve a mostrar la disponibilidad. En el panel móvil, la próxima atención y la agenda diaria tienen prioridad. Las acciones secundarias, el detalle de cada cita y los indicadores semanales se pueden desplegar.

La verificación en PostgreSQL pasó las 12 pruebas. En Chromium se probó una reserva concurrente durante la confirmación, la selección de otro turno sin perder los datos y la apertura del comprobante. También se verificaron el menú público en 320 px y el panel autenticado en 320, 390, 768 y 1440 px.

Las pruebas cubren cálculo de turnos, exclusiones por superposición, reserva concurrente, permisos de agenda, reprogramación, cotización y promociones, cobros concurrentes, ajustes de inventario, devoluciones y cuadre de caja.

Validación local con PostgreSQL 18, ESLint, TypeScript y la compilación de Next.js. La prueba en Chromium cubrió la galería móvil, la reservación, el comprobante privado, la sesión, el cobro desde la agenda, el pedido para recoger, el CSV y la pantalla sin conexión. El navegador confirmó que la caché de la PWA solo contiene recursos públicos estáticos.

- Sustituir las fotos provisionales, publicar el horario y el catálogo reales y configurar contactos, redes y políticas.
- Ejecutar el despliegue HTTPS en Coolify y ensayar la restauración con copias de la base y del volumen de imágenes.
- Verificar la instalación y la apertura desde pantallas de inicio de dispositivos Android y iPhone físicos.

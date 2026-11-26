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

Las pruebas cubren cálculo de turnos, exclusiones por superposición, reserva concurrente, permisos de agenda, reprogramación, cotización y promociones, cobros concurrentes, ajustes de inventario, devoluciones y cuadre de caja.

Validación local con PostgreSQL 18, ESLint, TypeScript y la compilación de Next.js. La prueba en Chromium cubrió la galería móvil, la reservación, el comprobante privado, la sesión, el cobro desde la agenda, el pedido para recoger, el CSV y la pantalla sin conexión. El navegador confirmó que la caché de la PWA solo contiene recursos públicos estáticos.

- Sustituir las fotos provisionales, publicar el horario y el catálogo reales y configurar contactos, redes y políticas.
- Ejecutar el despliegue HTTPS en Coolify y ensayar la restauración con copias de la base y del volumen de imágenes.
- Verificar la instalación y la apertura desde pantallas de inicio de dispositivos Android y iPhone físicos.

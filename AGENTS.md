# Yeiker Barber Shop

- Interfaz y documentación en español dominicano. Precios en DOP y tiempo comercial en America/Santo_Domingo.
- Next.js App Router y TypeScript. Separar presentación, acceso a datos, reglas y autorización.
- PostgreSQL es la fuente de verdad. Usar migraciones TypeORM, parámetros SQL y transacciones para operaciones compuestas. Nunca activar synchronize en producción.
- Aplicar permisos en el servidor. No guardar secretos, sesiones, información privada ni imágenes de clientes en cachés compartidas.
- Conservar instantáneas históricas de precios y registrar inventario, caja y cambios sensibles.
- Datos ficticios sólo como contenido de ejemplo identificado. Las operaciones y el almacenamiento deben funcionar sin servicios externos.
- Ejecutar pruebas, comprobación de TypeScript, linter y compilación. Actualizar docs/ROADMAP.md con resultados y pendientes.

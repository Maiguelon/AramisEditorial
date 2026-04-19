# Seeds

`lookups.sql` carga los datos base del sistema que no queremos insertar a mano.

`test-data.sql` carga un dataset de prueba realista para validar el flujo del MVP.

Por ahora incluye:

- `estado_periodo`
- `estado_pieza`
- rubros, clientes y lineamientos
- planes comerciales
- periodos editoriales
- inputs manuales
- temas
- piezas de contenido

Uso:

```bash
npm run db:seed:lookups
npm run db:seed:test-data
```

El script es idempotente: si los estados ya existen, no duplica registros.
El dataset de prueba tambien es idempotente: vuelve a correr sin duplicar los registros sample.

# Aramis Editorial MVP

Cabina editorial interna para agencias, equipos de contenido y portfolios tecnicos que quieran mostrar un flujo real de planificacion, redaccion y revision asistida por agentes.

Aramis organiza clientes, planes comerciales, periodos editoriales y piezas de contenido. Sobre esa base corre un set de agentes validado por backend: Planner, Writer y Story Adapter. Puede funcionar 100% en modo `stub` para demos sin tokens, o con OpenAI para generacion real.

## Que problema resuelve

En una operacion editorial chica o mediana, el caos suele aparecer en tres lugares:

- que hay que publicar este periodo;
- como transformar inputs del cliente en piezas concretas;
- como revisar drafts, captions e historias sin perder contexto.

Aramis centraliza ese flujo:

- alta y ficha de clientes;
- planes comerciales por volumen de posts/reels;
- creacion de periodos editoriales;
- generacion o re-generacion de planes;
- edicion previa del plan antes de hidratar contenido;
- revision interna pieza por pieza;
- configuracion editorial diaria sin tocar prompts crudos.

## Estado del proyecto

MVP funcional. No es todavia un SaaS completo.

Incluye:

- app Next.js con App Router;
- Postgres via Prisma;
- cabina editorial;
- modulo de clientes;
- configuracion editorial global;
- APIs internas para Planner, Writer, Story Adapter y Orquestador;
- providers `stub` y `openai`;
- migraciones y seeds base.

No incluye todavia:

- autenticacion;
- multi-tenant real;
- permisos por rol;
- cola de jobs;
- storage de imagenes;
- tests automatizados formales;
- billing ni rate limiting.

Si vas a deployarlo con datos reales, protege el acceso con auth, password, Vercel Protection o middleware.

## Stack

- Next.js 16
- React 19
- TypeScript
- Prisma 7
- PostgreSQL
- OpenAI SDK
- CSS global custom, sin UI kit externo

## Secciones de la app

### Editorial

Ruta: `/`

Es la cabina principal.

Permite:

- elegir periodos editoriales;
- crear un periodo nuevo desde un plan comercial;
- generar el plan del periodo;
- editar operaciones del Planner antes de guardarlas;
- re-generar una pieza del plan con input especifico;
- decidir si una pieza genera historias;
- revisar draft, caption e historias;
- aprobar o guardar iteraciones.

### Clientes

Ruta: `/clientes`

Permite:

- listar clientes por rubro y estado;
- crear clientes;
- editar ficha individual;
- mantener lineamientos editoriales;
- crear planes comerciales;
- revisar periodos y piezas del cliente;
- cargar contenido retroactivo.

### Configuracion

Ruta: `/configuracion`

Pensada para usuarios no tecnicos y demos open source.

Permite ajustar:

- voz base;
- reglas de seguridad;
- objetivo del Planner;
- si el Planner puede usar carrouseles o solo posts;
- criterio para historias;
- estructura de draft;
- estructura de caption;
- estructura de stories;
- instrucciones extra por agente.

Importante: esto no expone el prompt completo. Los agentes conservan reglas duras en codigo para no romper contratos JSON ni formatos fijos.

## Agentes

### Planner

Define operaciones sobre el periodo:

- `create_piece`
- `update_piece`
- `mark_discarded`
- `mark_rescheduled`

El backend valida el JSON del Planner antes de persistirlo.

### Writer

Genera:

- `draft`
- `caption`
- revisiones parciales

Reglas duras actuales del draft:

- `carousel`: primera linea `carrousel`, luego `Slide 1`, contenido, dos saltos, `Slide 2`, etc.
- `post`: primera linea `una sola pagina`, sin slides.
- `reel`: frases o beats separados por dos saltos de linea.
- ese formateo fijo tiene prioridad sobre la configuracion de DB, salvo instruccion explicita.

### Story Adapter

Adapta una pieza a historias.

La salida se guarda en el campo `historias` de la pieza.

### Orquestador

Modulo deterministico para resolver eventos y disparar Planner. No usa LLM.

## Modo stub vs OpenAI

Cada agente puede correr en modo:

- `stub`: salida deterministica, barata y segura para demos;
- `openai`: llamada real a OpenAI.

Por defecto, si no configuras provider `openai`, los modulos usan `stub`.

Para un portfolio publico, se recomienda:

- `PLANNER_PROVIDER=stub`
- `WRITER_PROVIDER=stub`
- `STORY_ADAPTER_PROVIDER=stub`

Para uso real, activa OpenAI solo en un deploy protegido.

## Requisitos

- Node.js 20+
- npm
- PostgreSQL
- una `DATABASE_URL`
- opcional: `OPENAI_API_KEY`

## Setup rapido

1. Instalar dependencias:

```bash
npm install
```

2. Crear `.env` desde el ejemplo:

```bash
cp .env.example .env
```

En Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

3. Completar `DATABASE_URL` en `.env`.

Ejemplo local:

```env
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/aramis_editorial_mvp"
```

4. Generar Prisma Client:

```bash
npm run db:generate
```

5. Aplicar migraciones:

```bash
npm run db:migrate
```

Para entornos no interactivos o deploy:

```bash
npx prisma migrate deploy
```

6. Seed de lookups base:

```bash
npm run db:seed:lookups
```

7. Opcional: seed de datos demo:

```bash
npm run db:seed:test-data
```

8. Levantar dev server:

```bash
npm run dev
```

Abrir:

```text
http://localhost:3000
```

## Variables de entorno

Minimas:

```env
DATABASE_URL="postgresql://user:password@host:5432/db"
```

Providers:

```env
PLANNER_PROVIDER=stub
WRITER_PROVIDER=stub
STORY_ADAPTER_PROVIDER=stub
```

OpenAI:

```env
OPENAI_API_KEY=
OPENAI_MODEL_PLANNER=gpt-5.4
OPENAI_MODEL_WRITER=gpt-5.4
OPENAI_MODEL_WRITER_DRAFT=gpt-5.4
OPENAI_MODEL_WRITER_CAPTION=gpt-5.4-mini
OPENAI_MODEL_WRITER_REVISE=gpt-5.4
OPENAI_MODEL_STORY_ADAPTER=gpt-5.4-mini
```

Reasoning effort opcional:

```env
OPENAI_REASONING_EFFORT_PLANNER=medium
OPENAI_REASONING_EFFORT_WRITER=medium
OPENAI_REASONING_EFFORT_STORY_ADAPTER=medium
```

Valores aceptados:

```text
none, minimal, low, medium, high, xhigh
```

## Scripts

| Comando | Descripcion |
| --- | --- |
| `npm run dev` | Levanta Next en desarrollo |
| `npm run build` | Compila produccion |
| `npm run start` | Sirve la build |
| `npm run lint` | Ejecuta ESLint |
| `npm run db:generate` | Genera Prisma Client |
| `npm run db:migrate` | Crea/aplica migraciones en dev |
| `npm run db:studio` | Abre Prisma Studio |
| `npm run db:seed:lookups` | Carga estados/lookups base |
| `npm run db:seed:test-data` | Carga datos demo |

## Estructura del proyecto

```text
src/
  app/
    api/                         Rutas API internas
    clientes/                    Paginas de clientes
    configuracion/               Configuracion editorial
    page.tsx                     Cabina editorial
  components/
    editorial/                   Componentes de la cabina
    cliente-ficha.tsx            Ficha individual
    clientes-hub.tsx             Hub de clientes
    configuracion-editorial-panel.tsx
  lib/
    openai.ts                    Cliente OpenAI y errores normalizados
    prisma.ts                    Prisma Client con adapter pg
  server/
    modules/
      cliente/
      configuracion-editorial/
      input-manual/
      orquestador/
      periodo-editorial/
      pieza-contenido/
      plan-comercial/
      planner/
      rubro/
      story-adapter/
      writer/
prisma/
  migrations/
  seeds/
  schema.prisma
```

## Modelo de datos resumido

Entidades principales:

- `Rubro`
- `Cliente`
- `LineamientoCliente`
- `PlanComercial`
- `PeriodoEditorial`
- `InputManual`
- `Tema`
- `PiezaContenido`
- `ConfiguracionEditorial`

La decision de V1 es simple: no hay una tabla separada para el plan del periodo. El plan vigente surge de las `PiezaContenido` asociadas al `PeriodoEditorial`.

## Flujo recomendado de uso

1. Crear o editar cliente.
2. Definir lineamientos editoriales.
3. Crear plan comercial activo.
4. Crear periodo editorial.
5. Generar plan desde la cabina.
6. Revisar operaciones del Planner.
7. Editar o re-generar piezas del plan si hace falta.
8. Guardar plan y generar contenido.
9. Revisar draft, caption e historias.
10. Aprobar internamente.

## API interna

Las rutas devuelven envelopes JSON:

```json
{ "data": {} }
```

o:

```json
{ "error": "mensaje" }
```

Rutas principales:

| Ruta | Metodo | Uso |
| --- | --- | --- |
| `/api/clientes` | `GET`, `POST` | Listar y crear clientes |
| `/api/clientes/[id]` | `GET`, `PUT` | Ver/editar cliente |
| `/api/rubros` | `GET` | Listar rubros |
| `/api/planes-comerciales` | `GET`, `POST` | Planes comerciales |
| `/api/periodos-editoriales` | `GET`, `POST` | Periodos editoriales |
| `/api/piezas-contenido` | `GET`, `POST` | Piezas |
| `/api/piezas-contenido/[id]` | `PUT` | Editar pieza |
| `/api/piezas-contenido/pendientes` | `GET` | Snapshot de revision |
| `/api/planner/run` | `POST` | Ejecutar Planner |
| `/api/planner/apply` | `POST` | Aplicar propuesta del Planner |
| `/api/writer/run` | `POST` | Ejecutar Writer |
| `/api/story-adapter/run` | `POST` | Ejecutar Story Adapter |
| `/api/orquestador/run` | `POST` | Ejecutar Orquestador |
| `/api/configuracion-editorial` | `GET`, `PUT` | Configuracion global |

Ejemplo Writer en modo preview:

```bash
curl -X POST http://localhost:3000/api/writer/run \
  -H "Content-Type: application/json" \
  -d '{"mode":"draft","idPieza":1,"persist":false,"provider":"stub"}'
```

Ejemplo Planner preview:

```bash
curl -X POST http://localhost:3000/api/planner/run \
  -H "Content-Type: application/json" \
  -d '{"mode":"replan","idPeriodo":1,"persist":false,"provider":"stub","instructions":"agrega una pieza extra sobre consultas"}'
```

## Configuracion editorial

La configuracion vive en una sola fila global de `configuracion_editorial`.

Se crea automaticamente con defaults cuando se consulta por primera vez.

Desde `/configuracion` se puede ajustar comportamiento diario sin editar codigo:

- voz;
- seguridad;
- planificacion;
- formatos de feed;
- historias;
- draft/caption;
- extras temporales.

Las reglas duras del backend siguen teniendo prioridad. Esto evita que un usuario rompa el contrato JSON o el formato de drafts.

## Deploy

### Vercel recomendado para demo

1. Crear proyecto en Vercel.
2. Conectar repo.
3. Crear DB remota: Neon, Supabase, Vercel Postgres u otra Postgres.
4. Configurar env vars.
5. Ejecutar migraciones con:

```bash
npx prisma migrate deploy
```

Para portfolio publico:

- usar DB demo;
- usar providers `stub`;
- no subir datos reales;
- proteger la demo si activas OpenAI.

Para uso real:

- separar deploy demo y deploy productivo;
- usar DB distinta;
- setear `OPENAI_API_KEY`;
- agregar auth antes de exponerlo.

## Seguridad y datos

No commitear:

- `.env`
- dumps de DB reales;
- screenshots con datos privados;
- claves OpenAI;
- datos de clientes reales.

Si publicas el repo open source:

- incluye `.env.example`;
- usa seeds anonimizados;
- agrega una licencia;
- deja claro que no hay auth incluida;
- configura stubs por defecto en la demo.

## Troubleshooting

### `DATABASE_URL no esta definida`

Falta `.env` o la variable no esta cargada.

### Prisma no reconoce una tabla nueva

Regenerar cliente:

```bash
npm run db:generate
```

Si el dev server estaba corriendo, reiniciarlo.

### 500 despues de una migracion

En desarrollo, Next puede quedar con Prisma Client viejo en memoria. Reiniciar `npm run dev`.

### OpenAI devuelve 401, 403 o 429

Revisar:

- `OPENAI_API_KEY`;
- permisos del proyecto;
- billing/cuota;
- usar `provider="stub"` mientras se resuelve.

### No aparecen datos iniciales

Ejecutar:

```bash
npm run db:seed:lookups
npm run db:seed:test-data
```

## Roadmap sugerido

- Auth simple para demos protegidas.
- Tests de contratos para Planner/Writer/Story Adapter.
- Import/export de configuracion editorial.
- Versionado de prompts/configuracion.
- Cola de jobs para generaciones largas.
- Pantalla de historial de corridas.
- Multi-tenant real.
- Publicacion/scheduling hacia redes.

## Notas para contributors

El backend valida todo lo que viene de agentes antes de persistir. Si agregas un agente nuevo, mantener este patron:

1. tipo de input;
2. parser/validator;
3. provider `stub`;
4. provider `openai`;
5. schema JSON estricto;
6. persistencia separada.

No hacer que un LLM escriba directo en DB. Esa pared es parte importante del diseno del MVP.

INSERT INTO rubro (rubro)
VALUES
  ('clinica_estetica'),
  ('desarrollo_inmobiliario')
ON CONFLICT (rubro) DO NOTHING;

INSERT INTO cliente (
  id_rubro,
  nombre,
  activo,
  notas_generales,
  notas_estrategicas
)
SELECT
  r.id_rubro,
  seed.nombre,
  seed.activo,
  seed.notas_generales,
  seed.notas_estrategicas
FROM (
  VALUES
    (
      'clinica_estetica',
      'Brava Estetica',
      TRUE,
      'Clinica boutique enfocada en tratamientos faciales no invasivos y seguimiento personalizado.',
      'Priorizar turnos de diagnostico, autoridad profesional y casos de uso frecuentes para primera consulta.'
    ),
    (
      'desarrollo_inmobiliario',
      'Pinar Norte Desarrollos',
      TRUE,
      'Desarrolladora con foco en lotes, casas modelo y financiacion en barrios privados del corredor norte.',
      'Equilibrar awareness de proyecto con mensajes de conversion a visitas presenciales y solicitud de brochure.'
    )
) AS seed(rubro, nombre, activo, notas_generales, notas_estrategicas)
JOIN rubro r
  ON r.rubro = seed.rubro
WHERE NOT EXISTS (
  SELECT 1
  FROM cliente c
  WHERE c.nombre = seed.nombre
);

INSERT INTO lineamiento_cliente (
  id_cliente,
  tono,
  temas,
  audiencia,
  a_evitar
)
SELECT
  c.id_cliente,
  seed.tono,
  seed.temas,
  seed.audiencia,
  seed.a_evitar
FROM (
  VALUES
    (
      'Brava Estetica',
      'Cercano, profesional y calmo. Explicar beneficios sin prometer resultados irreales.',
      'Tratamientos faciales, skin quality, radiofrecuencia, cuidados post procedimiento, dudas frecuentes.',
      'Mujeres y hombres de 28 a 55 que buscan verse mejor sin perder naturalidad.',
      'Evitar tono agresivo de venta, promesas medicas absolutas y tecnicismos sin explicacion.'
    ),
    (
      'Pinar Norte Desarrollos',
      'Claro, confiable y orientado a decision. Mostrar avance, respaldo y oportunidad.',
      'Financiacion, amenities, ubicacion, avance de obra, estilo de vida, comparativas de inversion.',
      'Familias jovenes e inversores de 30 a 60 interesados en vivienda o resguardo de capital.',
      'Evitar mensajes de urgencia vacios, cifras sin contexto y lenguaje excesivamente aspiracional.'
    )
) AS seed(nombre, tono, temas, audiencia, a_evitar)
JOIN cliente c
  ON c.nombre = seed.nombre
WHERE NOT EXISTS (
  SELECT 1
  FROM lineamiento_cliente lc
  WHERE lc.id_cliente = c.id_cliente
);

INSERT INTO plan_comercial (
  id_cliente,
  cantidad_posts,
  cantidad_reels,
  incluye_pauta,
  costo,
  activo
)
SELECT
  c.id_cliente,
  seed.cantidad_posts,
  seed.cantidad_reels,
  seed.incluye_pauta,
  seed.costo,
  seed.activo
FROM (
  VALUES
    ('Brava Estetica', 8, 4, TRUE, 850000.00, TRUE),
    ('Pinar Norte Desarrollos', 6, 2, TRUE, 1200000.00, TRUE)
) AS seed(nombre, cantidad_posts, cantidad_reels, incluye_pauta, costo, activo)
JOIN cliente c
  ON c.nombre = seed.nombre
WHERE NOT EXISTS (
  SELECT 1
  FROM plan_comercial pc
  WHERE pc.id_cliente = c.id_cliente
    AND pc.cantidad_posts = seed.cantidad_posts
    AND pc.cantidad_reels = seed.cantidad_reels
    AND pc.incluye_pauta = seed.incluye_pauta
    AND COALESCE(pc.costo, -1) = seed.costo
    AND pc.activo = seed.activo
);

INSERT INTO tema (id_rubro, tema)
SELECT
  r.id_rubro,
  seed.tema
FROM (
  VALUES
    ('clinica_estetica', 'diagnostico facial inicial'),
    ('clinica_estetica', 'radiofrecuencia facial'),
    ('clinica_estetica', 'rutina post tratamiento'),
    ('desarrollo_inmobiliario', 'financiacion flexible'),
    ('desarrollo_inmobiliario', 'avance de obra'),
    ('desarrollo_inmobiliario', 'visita al barrio')
) AS seed(rubro, tema)
JOIN rubro r
  ON r.rubro = seed.rubro
WHERE NOT EXISTS (
  SELECT 1
  FROM tema t
  WHERE t.id_rubro = r.id_rubro
    AND t.tema = seed.tema
);

INSERT INTO periodo_editorial (
  id_plan_comercial,
  fecha_inicio,
  id_estado_periodo,
  observaciones,
  fecha_generacion
)
SELECT
  pc.id_plan_comercial,
  seed.fecha_inicio,
  ep.id_estado_periodo,
  seed.observaciones,
  seed.fecha_generacion
FROM (
  VALUES
    (
      'Brava Estetica',
      DATE '2026-04-01',
      'generado',
      'Periodo vigente con foco en diagnostico inicial y educacion del tratamiento.',
      TIMESTAMP '2026-03-28 10:00:00'
    ),
    (
      'Brava Estetica',
      DATE '2026-03-01',
      'cerrado',
      'Periodo ya ejecutado usado como historial reciente para Planner y Writer.',
      TIMESTAMP '2026-02-25 09:30:00'
    ),
    (
      'Pinar Norte Desarrollos',
      DATE '2026-04-01',
      'en_revision',
      'Periodo activo con piezas comerciales y seguimiento de visitas.',
      TIMESTAMP '2026-03-29 15:00:00'
    )
) AS seed(nombre_cliente, fecha_inicio, estado_periodo, observaciones, fecha_generacion)
JOIN cliente c
  ON c.nombre = seed.nombre_cliente
JOIN plan_comercial pc
  ON pc.id_cliente = c.id_cliente
 AND pc.activo = TRUE
JOIN estado_periodo ep
  ON ep.estado = seed.estado_periodo
WHERE NOT EXISTS (
  SELECT 1
  FROM periodo_editorial pe
  WHERE pe.id_plan_comercial = pc.id_plan_comercial
    AND pe.fecha_inicio = seed.fecha_inicio
);

INSERT INTO input_manual (
  id_cliente,
  id_periodo,
  tipo_input,
  detalle,
  origen,
  fecha_input,
  aplicado
)
SELECT
  c.id_cliente,
  pe.id_periodo,
  seed.tipo_input::"TipoInput",
  seed.detalle,
  seed.origen,
  seed.fecha_input,
  seed.aplicado
FROM (
  VALUES
    (
      'Brava Estetica',
      DATE '2026-04-01',
      'MODIFICAR',
      'Sumar una pieza que responda dudas sobre tiempo de recuperacion y cuidados posteriores.',
      'whatsapp_cliente',
      DATE '2026-04-03',
      FALSE
    ),
    (
      'Pinar Norte Desarrollos',
      DATE '2026-04-01',
      'AGREGAR',
      'Agregar contenido puntual por jornada de puertas abiertas del sabado con CTA a visita.',
      'reunion_comercial',
      DATE '2026-04-05',
      FALSE
    ),
    (
      'Pinar Norte Desarrollos',
      NULL,
      'BLOQUEAR',
      'No publicar piezas con precios cerrados hasta confirmar ajuste de lista comercial.',
      'direccion',
      DATE '2026-04-02',
      FALSE
    )
) AS seed(nombre_cliente, fecha_periodo, tipo_input, detalle, origen, fecha_input, aplicado)
JOIN cliente c
  ON c.nombre = seed.nombre_cliente
LEFT JOIN plan_comercial pc
  ON pc.id_cliente = c.id_cliente
 AND pc.activo = TRUE
LEFT JOIN periodo_editorial pe
  ON pe.id_plan_comercial = pc.id_plan_comercial
 AND pe.fecha_inicio = seed.fecha_periodo
WHERE NOT EXISTS (
  SELECT 1
  FROM input_manual im
  WHERE im.id_cliente = c.id_cliente
    AND COALESCE(im.id_periodo, -1) = COALESCE(pe.id_periodo, -1)
    AND im.tipo_input = seed.tipo_input::"TipoInput"
    AND im.detalle = seed.detalle
    AND im.origen = seed.origen
    AND im.fecha_input = seed.fecha_input
);

INSERT INTO pieza_contenido (
  id_periodo,
  id_tema,
  id_estado_pieza,
  tipo_pieza,
  titulo_trabajo,
  brief_indicaciones,
  draft,
  caption,
  historias,
  orden_calendario,
  fecha_planificada,
  feedback_cliente,
  fecha_feedback_cliente,
  fecha_publicacion,
  resultado_publicacion,
  notas_internas
)
SELECT
  pe.id_periodo,
  t.id_tema,
  epx.id_estado_pieza,
  seed.tipo_pieza::"TipoPieza",
  seed.titulo_trabajo,
  seed.brief_indicaciones,
  seed.draft,
  seed.caption,
  seed.historias,
  seed.orden_calendario,
  seed.fecha_planificada,
  seed.feedback_cliente,
  seed.fecha_feedback_cliente,
  seed.fecha_publicacion,
  seed.resultado_publicacion,
  seed.notas_internas
FROM (
  VALUES
    (
      'Brava Estetica',
      DATE '2026-04-01',
      'diagnostico facial inicial',
      'lista_interna',
      'POST',
      'Senales de que te conviene hacer un diagnostico facial',
      'Pieza educativa con foco en deteccion de necesidades y CTA a primera consulta.',
      'Chequea textura, hidratacion, sensibilidad y objetivos antes de definir un tratamiento.',
      'Tu piel cambia con rutina, clima y edad. Un diagnostico bien hecho ordena prioridades y evita gastar de mas.',
      NULL,
      1,
      DATE '2026-04-04',
      NULL,
      NULL,
      NULL,
      NULL,
      'Debe ser una de las piezas de conversion del periodo.'
    ),
    (
      'Brava Estetica',
      DATE '2026-04-01',
      'radiofrecuencia facial',
      'draft',
      'REEL',
      'Que esperar de una sesion de radiofrecuencia facial',
      'Mostrar proceso real, sensacion del tratamiento y para quien puede servir.',
      NULL,
      NULL,
      NULL,
      2,
      DATE '2026-04-08',
      NULL,
      NULL,
      NULL,
      NULL,
      'Pendiente de completar con footage del consultorio.'
    ),
    (
      'Brava Estetica',
      DATE '2026-03-01',
      'rutina post tratamiento',
      'publicada',
      'CAROUSEL',
      'Cuidados clave despues de un tratamiento facial',
      'Carrusel de 5 placas con recomendaciones simples y validacion profesional.',
      'Evita exfoliantes fuertes por 48 horas, prioriza hidratacion y protector solar.',
      'Despues de un tratamiento, menos es mas. Tu piel necesita calma, hidratacion y seguimiento.',
      'Story 1: menos es mas|Story 2: protector solar siempre|Story 3: consulta si hay dudas',
      3,
      DATE '2026-03-12',
      'Buen contenido, pedir una version resumida para historias.',
      DATE '2026-03-10',
      DATE '2026-03-12',
      'Buen guardado organico y respuestas positivas en comentarios.',
      'Usar como antecedente para Writer.'
    ),
    (
      'Pinar Norte Desarrollos',
      DATE '2026-04-01',
      'financiacion flexible',
      'enviada_cliente',
      'POST',
      'Como funciona la financiacion por avance en Pinar Norte',
      'Explicar esquema de anticipo y cuotas con lenguaje claro y sin letra chica.',
      'Anticipo inicial, cuotas acompanadas por avance y opciones de personalizacion segun etapa.',
      'Invertir mejor no es solo pagar menos: es entender tiempos, respaldo y flexibilidad real.',
      NULL,
      1,
      DATE '2026-04-06',
      NULL,
      NULL,
      NULL,
      NULL,
      'Pieza de conversion para generar consultas.'
    ),
    (
      'Pinar Norte Desarrollos',
      DATE '2026-04-01',
      'visita al barrio',
      'con_cambios',
      'REEL',
      'Recorrido corto por el barrio y la casa modelo',
      'Video dinamico mostrando ingreso, entorno y cierre con CTA a agendar visita.',
      'Abrimos porton, mostramos circulacion, espacios comunes y terminamos en casa modelo.',
      'Ver el lugar cambia la percepcion del proyecto. Este sabado recibimos visitas con agenda previa.',
      NULL,
      2,
      DATE '2026-04-09',
      'Pedir mas foco en amenities y sumar cierre con invitacion a la jornada.',
      DATE '2026-04-07',
      NULL,
      NULL,
      'Ideal para conectar con el input manual de puertas abiertas.'
    )
) AS seed(
  nombre_cliente,
  fecha_periodo,
  tema,
  estado_pieza,
  tipo_pieza,
  titulo_trabajo,
  brief_indicaciones,
  draft,
  caption,
  historias,
  orden_calendario,
  fecha_planificada,
  feedback_cliente,
  fecha_feedback_cliente,
  fecha_publicacion,
  resultado_publicacion,
  notas_internas
)
JOIN cliente c
  ON c.nombre = seed.nombre_cliente
JOIN plan_comercial pc
  ON pc.id_cliente = c.id_cliente
 AND pc.activo = TRUE
JOIN periodo_editorial pe
  ON pe.id_plan_comercial = pc.id_plan_comercial
 AND pe.fecha_inicio = seed.fecha_periodo
JOIN estado_pieza epx
  ON epx.estado = seed.estado_pieza
LEFT JOIN tema t
  ON t.tema = seed.tema
 AND (
   t.id_rubro = c.id_rubro
   OR t.id_rubro IS NULL
 )
WHERE NOT EXISTS (
  SELECT 1
  FROM pieza_contenido p
  WHERE p.id_periodo = pe.id_periodo
    AND p.titulo_trabajo = seed.titulo_trabajo
);

-- =====================================================================
-- CLIENT: Linklane (B2B SaaS)
-- =====================================================================

INSERT INTO rubro (rubro)
VALUES ('saas_b2b')
ON CONFLICT (rubro) DO NOTHING;

INSERT INTO cliente (
  id_rubro,
  nombre,
  activo,
  notas_generales,
  notas_estrategicas,
  especificaciones_contenido,
  bloque_cierre_caption,
  datos_contacto
)
SELECT
  r.id_rubro,
  seed.nombre,
  seed.activo,
  seed.notas_generales,
  seed.notas_estrategicas,
  seed.especificaciones_contenido,
  seed.bloque_cierre_caption,
  seed.datos_contacto
FROM (
  VALUES
    (
      'saas_b2b',
      'Linklane',
      TRUE,
      'SaaS B2B argentino que centraliza el ciclo de vida de freelancers para agencias, consultoras y estudios profesionales. Resuelve onboarding, contratos y NDAs, pagos internacionales y tracking de performance en una sola pieza. Cobra por seat activo, ticket promedio USD 380 por mes. Cliente target: agencias de 8 a 60 personas con equipos extendidos en LATAM. Fundada en 2024 por dos ex operadores de agencias creativas. Ronda seed cerrada hace 4 meses.',
      'Foco trimestral en awareness mas demos calificadas. KPI primario: demos calificadas por mes (target 35). Producto en posicionamiento defensivo contra Deel y Remote.com (mas caros, menos especializados en agencia). Estrategia editorial: educar al ICP sobre el costo oculto de gestionar freelancers con planillas mas Notion mas transferencias bancarias, mostrando casos donde Linklane reduce horas administrativas y errores de pago. La conversion sale de demos guiadas, no de self serve. Evitar promesas de automatizacion total: el ICP es esceptico y castiga las promesas absolutas.',
      'Posts en LinkedIn: una imagen mas texto largo de 4 a 6 parrafos cortos. Posts en Instagram: 2 o 3 parrafos cortos con imagen. Carrusel: maximo 8 slides; primera siempre con hook de problema, ultima con CTA a demo. Reels: 30 a 45 segundos, formato founder a camara o screen recording del producto. Stories: secuencia de 4 a 6 frames con foco en una sola idea. No usar terminos como revolucionario o game changer. Si incluir numeros reales del producto cuando aporten (horas ahorradas, transacciones procesadas).',
      'Agenda una demo guiada en linklane.io/demo. Hablamos por LinkedIn @linklane.',
      'Demo: linklane.io/demo. Mail: sales@linklane.io. LinkedIn: @linklane.'
    )
) AS seed(rubro, nombre, activo, notas_generales, notas_estrategicas, especificaciones_contenido, bloque_cierre_caption, datos_contacto)
JOIN rubro r ON r.rubro = seed.rubro
WHERE NOT EXISTS (
  SELECT 1 FROM cliente c WHERE c.nombre = seed.nombre
);

INSERT INTO lineamiento_cliente (
  id_cliente,
  tono,
  temas,
  audiencia,
  a_evitar
)
SELECT
  c.id_cliente,
  seed.tono,
  seed.temas,
  seed.audiencia,
  seed.a_evitar
FROM (
  VALUES
    (
      'Linklane',
      'Profesional pero conversacional. Ni corporate templado ni demasiado casual. Habla a un peer, no a un prospect frio. Permitido el humor seco y la auto ironia cuando aporte; nunca chistes que minimicen problemas reales del cliente. Confianza basada en datos del producto, no en hype.',
      'Operations stack para agencias (que herramientas reemplaza Linklane y por que), gestion de equipos extendidos LATAM (legalidad, pagos, retencion), comparativas con Deel y Remote sin nombrarlos directo, casos de uso por tipo de agencia (creativa, dev, growth), behind the scenes del producto y decisiones de roadmap, pequenas victorias operacionales de clientes existentes.',
      'COOs, ops managers y founders de agencias de 8 a 60 personas en Argentina, Mexico, Colombia y Brasil. Dolores: pierden 8 a 12 horas semanales en tareas administrativas con freelancers. Edad tipica 32 a 45, perfil ejecutivo pero hands on. Compran herramientas tras evaluacion corta (1 a 2 semanas), no toleran ciclos largos de venta enterprise.',
      'Evitar lenguaje aspiracional vacio (transforma tu negocio, potencia tu equipo). Evitar comparativas directas nominando competidores (riesgo legal y de tono). Evitar prometer automatizacion completa o 100% sin errores: el ICP castiga las promesas absolutas. No usar imagenes stock genericas; preferir capturas reales del producto o ilustraciones a medida.'
    )
) AS seed(nombre, tono, temas, audiencia, a_evitar)
JOIN cliente c ON c.nombre = seed.nombre
WHERE NOT EXISTS (
  SELECT 1 FROM lineamiento_cliente lc WHERE lc.id_cliente = c.id_cliente
);

INSERT INTO plan_comercial (
  id_cliente,
  cantidad_posts,
  cantidad_reels,
  incluye_pauta,
  costo,
  activo
)
SELECT
  c.id_cliente,
  seed.cantidad_posts,
  seed.cantidad_reels,
  seed.incluye_pauta,
  seed.costo,
  seed.activo
FROM (
  VALUES
    ('Linklane', 10, 3, TRUE, 1450000.00, TRUE)
) AS seed(nombre, cantidad_posts, cantidad_reels, incluye_pauta, costo, activo)
JOIN cliente c ON c.nombre = seed.nombre
WHERE NOT EXISTS (
  SELECT 1
  FROM plan_comercial pc
  WHERE pc.id_cliente = c.id_cliente
    AND pc.cantidad_posts = seed.cantidad_posts
    AND pc.cantidad_reels = seed.cantidad_reels
    AND pc.activo = seed.activo
);

INSERT INTO tema (id_rubro, tema)
SELECT r.id_rubro, seed.tema
FROM (
  VALUES
    ('saas_b2b', 'costo oculto de gestionar freelancers con planillas'),
    ('saas_b2b', 'compliance LATAM y contratos cross border'),
    ('saas_b2b', 'pagos internacionales sin friccion bancaria'),
    ('saas_b2b', 'onboarding de freelancers en menos de un dia'),
    ('saas_b2b', 'visibility de carga horaria en equipos extendidos'),
    ('saas_b2b', 'retencion de talent freelance vs in house')
) AS seed(rubro, tema)
JOIN rubro r ON r.rubro = seed.rubro
WHERE NOT EXISTS (
  SELECT 1 FROM tema t WHERE t.id_rubro = r.id_rubro AND t.tema = seed.tema
);

INSERT INTO periodo_editorial (
  id_plan_comercial,
  fecha_inicio,
  id_estado_periodo,
  observaciones,
  fecha_generacion
)
SELECT
  pc.id_plan_comercial,
  seed.fecha_inicio,
  ep.id_estado_periodo,
  seed.observaciones,
  seed.fecha_generacion
FROM (
  VALUES
    (
      'Linklane',
      DATE '2026-04-01',
      'generado',
      'Periodo enfocado en demos calificadas. Push fuerte sobre comparativa con competidores generalistas sin nombrarlos. Incluir un reel de founder a camara hablando de la decision de no salir multi region este ano.',
      TIMESTAMP '2026-03-30 11:30:00'
    )
) AS seed(nombre_cliente, fecha_inicio, estado_periodo, observaciones, fecha_generacion)
JOIN cliente c ON c.nombre = seed.nombre_cliente
JOIN plan_comercial pc ON pc.id_cliente = c.id_cliente AND pc.activo = TRUE
JOIN estado_periodo ep ON ep.estado = seed.estado_periodo
WHERE NOT EXISTS (
  SELECT 1
  FROM periodo_editorial pe
  WHERE pe.id_plan_comercial = pc.id_plan_comercial
    AND pe.fecha_inicio = seed.fecha_inicio
);

INSERT INTO input_manual (
  id_cliente,
  id_periodo,
  tipo_input,
  detalle,
  origen,
  fecha_input,
  aplicado
)
SELECT
  c.id_cliente,
  pe.id_periodo,
  seed.tipo_input::"TipoInput",
  seed.detalle,
  seed.origen,
  seed.fecha_input,
  seed.aplicado
FROM (
  VALUES
    (
      'Linklane',
      DATE '2026-04-01',
      'AGREGAR',
      'Sumar pieza con teardown del costo real de gestionar 12 freelancers con Notion mas transferencia bancaria mas Google Sheets. Datos del cliente piloto Estudio Lupa: 8.4 horas por semana en admin, USD 240 por mes en fees bancarios.',
      'reunion_founders',
      DATE '2026-04-04',
      FALSE
    ),
    (
      'Linklane',
      DATE '2026-04-01',
      'MODIFICAR',
      'Cambiar bajada del reel del recorrido del producto: que termine con CTA a demo guiada, no a free trial (no tenemos free trial).',
      'slack_team',
      DATE '2026-04-06',
      FALSE
    ),
    (
      'Linklane',
      NULL,
      'BLOQUEAR',
      'No publicar contenido sobre roadmap multi region hasta confirmar fecha. La fecha publica anterior (Q3) esta congelada.',
      'cofounder_directa',
      DATE '2026-04-02',
      FALSE
    )
) AS seed(nombre_cliente, fecha_periodo, tipo_input, detalle, origen, fecha_input, aplicado)
JOIN cliente c ON c.nombre = seed.nombre_cliente
LEFT JOIN plan_comercial pc ON pc.id_cliente = c.id_cliente AND pc.activo = TRUE
LEFT JOIN periodo_editorial pe ON pe.id_plan_comercial = pc.id_plan_comercial AND pe.fecha_inicio = seed.fecha_periodo
WHERE NOT EXISTS (
  SELECT 1
  FROM input_manual im
  WHERE im.id_cliente = c.id_cliente
    AND COALESCE(im.id_periodo, -1) = COALESCE(pe.id_periodo, -1)
    AND im.tipo_input = seed.tipo_input::"TipoInput"
    AND im.detalle = seed.detalle
);

INSERT INTO pieza_contenido (
  id_periodo,
  id_tema,
  id_estado_pieza,
  tipo_pieza,
  titulo_trabajo,
  brief_indicaciones,
  draft,
  caption,
  historias,
  orden_calendario,
  fecha_planificada,
  feedback_cliente,
  fecha_feedback_cliente,
  fecha_publicacion,
  resultado_publicacion,
  notas_internas
)
SELECT
  pe.id_periodo,
  t.id_tema,
  epx.id_estado_pieza,
  seed.tipo_pieza::"TipoPieza",
  seed.titulo_trabajo,
  seed.brief_indicaciones,
  seed.draft,
  seed.caption,
  seed.historias,
  seed.orden_calendario,
  seed.fecha_planificada,
  seed.feedback_cliente,
  seed.fecha_feedback_cliente,
  seed.fecha_publicacion,
  seed.resultado_publicacion,
  seed.notas_internas
FROM (
  VALUES
    (
      'Linklane',
      DATE '2026-04-01',
      'costo oculto de gestionar freelancers con planillas',
      'publicada',
      'CAROUSEL',
      'Lo que cuesta gestionar 12 freelancers sin un sistema',
      'Carrusel de 7 slides con teardown numerico del piloto Estudio Lupa: horas semanales en admin, errores de pago, fees bancarios. Cierre con como Linklane lo resuelve sin nombrarse hasta el slide final.',
      'una sola pagina

Slide 1: 12 freelancers. 1 agencia mediana. Cuanto cuesta gestionarlos sin un sistema.

Slide 2: Horas semanales que Estudio Lupa medi a antes de migrar: 8.4. Eso es un dia entero de su ops manager.

Slide 3: USD 240 por mes en fees bancarios. Solo por mover plata a 4 paises distintos.

Slide 4: 3 errores de pago en el ultimo trimestre. Uno de ellos a un freelancer top que casi se va a la competencia.

Slide 5: Contratos firmados en PDF, dispersos en 5 carpetas de Drive. Cuando vino el cliente final a auditar el equipo, el ops tardo 4 dias en armar el legajo.

Slide 6: Esto no es problema de prolijidad. Es estructural. Pasa cuando el stack es planilla mas transferencia mas carpeta compartida.

Slide 7: Estudio Lupa migro a Linklane hace 6 semanas. Hoy las 8.4 horas son 1.5. El resto, son los mismos freelancers haciendo lo que mejor hacen.',
      'Si tu agencia tiene mas de 8 freelancers activos, este numero probablemente te suene. Lo medimos con Estudio Lupa antes de empezar: 8.4 horas semanales solo en gestion administrativa. Carrusel adentro con el teardown completo.',
      NULL,
      1,
      DATE '2026-04-04',
      'Aprobado por founder con un solo comentario: cambiar el USD 240 por mes por el rango USD 180 a 260 por mes para no comprometernos a un numero exacto en futuros casos.',
      DATE '2026-04-02',
      DATE '2026-04-04',
      'Engagement organico arriba del promedio. 14 demos solicitadas en las 72 horas siguientes (vs baseline 6). Comentario destacado: ops manager de otra agencia preguntando si Linklane integra con tracking de horas externo.',
      'Caso de exito flagship del trimestre. Reusable como anchor para outbound a fines de mes.'
    ),
    (
      'Linklane',
      DATE '2026-04-01',
      'compliance LATAM y contratos cross border',
      'aprobada',
      'POST',
      'Las tres clausulas que casi siempre faltan en NDAs con freelancers',
      'Post de LinkedIn de 4 a 5 parrafos cortos. Tono autoridad sin ser legalese. Mencionar que Linklane templates las incluye por default. CTA suave a demo, no agresivo.',
      'una sola pagina

Tres clausulas que la mayoria de las agencias dejan afuera de sus NDAs con freelancers, y despues aparecen como problema cuando ya es tarde.

La primera: no solicit reciproca. Si el freelancer firma un NDA pero el contrato no le impide ir a venderse directamente al cliente final, tenes un agujero. La clausula tiene que ser explicita y bidireccional.

La segunda: definicion de informacion confidencial alineada al contexto del cliente final. Generico no sirve. Si tu cliente trabaja con datos medicos o financieros, eso entra al NDA con nombre y apellido.

La tercera: jurisdiccion y ley aplicable cuando el freelancer esta en otro pais. Sin esto, un dispute termina siendo imposible de resolver. Y los freelancers cross border son cada vez mas.

Linklane viene con templates legales que incluyen las tres por default, revisadas por un estudio de Buenos Aires. Si queres ver como se ven en practica, agenda una demo.',
      'NDAs con freelancers: tres clausulas que casi siempre faltan, y aparecen como problema cuando ya es tarde. Post abajo con cada una explicada en una linea. Si tenes un NDA tipo en tu agencia, vale la pena chequear.',
      NULL,
      2,
      DATE '2026-04-08',
      NULL,
      NULL,
      NULL,
      NULL,
      'Validado con asesoria legal interna. Listo para programar.'
    ),
    (
      'Linklane',
      DATE '2026-04-01',
      'pagos internacionales sin friccion bancaria',
      'con_cambios',
      'REEL',
      'Por que migramos los pagos a freelancers fuera del banco tradicional',
      'Reel de 40 segundos founder a camara, formato confesional. Hook: estuvimos perdiendo plata cada vez que pagabamos a un freelancer. Cuerpo: el problema (fees, dias de espera, errores). Cierre: como Linklane lo resuelve y CTA a demo.',
      'Frase de hook en pantalla: estuvimos perdiendo plata cada vez que pagabamos a un freelancer.

Empezar hablando del problema concreto: pagos a freelancers en LATAM con transferencia bancaria implican fees del 3 al 5%, demoras de 2 a 7 dias habiles, y un error de tipeo que costo USD 600 recuperar.

Pivote: probamos pagos via stablecoins hace 8 meses. Fees casi cero, llegada en minutos, y el freelancer puede convertir a moneda local cuando quiera.

Cierre directo: si tu agencia paga a mas de 5 freelancers fuera del pais, el ahorro mensual paga la suscripcion a Linklane varias veces. Demo guiada en linklane.io/demo.',
      'Cambiamos los pagos a freelancers de transferencia bancaria a un sistema mas rapido hace 8 meses. Estos son los numeros reales del antes y despues. (40 segundos)',
      NULL,
      3,
      DATE '2026-04-11',
      'Pedir que el reel evite la palabra stablecoin en el hook: la audiencia de COOs de agencia no termina de entender que es y desengancha. Reformularlo como dolar digital o simplemente pago instantaneo internacional.',
      DATE '2026-04-09',
      NULL,
      NULL,
      'Re grabar con la edicion pedida. Mantener el resto del guion.'
    ),
    (
      'Linklane',
      DATE '2026-04-01',
      'visibility de carga horaria en equipos extendidos',
      'draft',
      'POST',
      'Si tu equipo extendido no se ve, no se gestiona',
      'Post sobre el problema de invisibilidad operativa cuando 40% del equipo es freelance. Ejemplo concreto, sin nombrar cliente. Tono assertive pero no alarmista.',
      'una sola pagina

Un dato que se subestima: si el 40% de tu equipo es freelance y vos solo tenes visibilidad de los in house, estas operando a ciegas sobre casi la mitad de tu capacidad.

Paso con un cliente nuestro hace dos meses. La cuenta crecia, los entregables salian, pero las horas estaban explotando del lado freelance sin que nadie lo notara hasta que llego la factura del mes con USD 4.800 de variabilidad no presupuestada.

El problema no era el equipo extendido. Era que vivia afuera del sistema operativo de la agencia: tracking en planillas separadas, Slack para coordinar, facturas en mails sueltos.

Cuando integras esa informacion en una sola superficie con el resto del equipo, dejas de tener costos sorpresa y empezas a gestionar capacidad real.

Sin sistema, la mitad de tu agencia vive en otro plano. Linklane existe para hacer ese plano visible.',
      NULL,
      NULL,
      4,
      DATE '2026-04-15',
      NULL,
      NULL,
      NULL,
      NULL,
      'Borrador inicial. Falta caption y CTA decidido. Considerar si va con imagen o sin.'
    ),
    (
      'Linklane',
      DATE '2026-04-01',
      'retencion de talent freelance vs in house',
      'descartada',
      'CAROUSEL',
      'In house vs freelance: dejen de hacerse esa pregunta',
      'Carrusel comparativo. Idea original era posicionar el debate como falso dilema.',
      NULL,
      NULL,
      NULL,
      NULL,
      DATE '2026-04-18',
      NULL,
      NULL,
      NULL,
      NULL,
      'Descartado en review interna: el angulo dejen de hacerse esa pregunta sonaba condescendiente con el ICP. Reformular en proximo periodo con un angulo mas constructivo (cuando conviene cada modalidad).'
    ),
    (
      'Linklane',
      DATE '2026-04-01',
      'onboarding de freelancers en menos de un dia',
      'lista_interna',
      'POST',
      'Onboarding de freelancers: lo que hacemos en menos de un dia',
      'Post operacional con timeline real de un onboarding desde la firma del contrato hasta el primer entregable. Adaptar a stories en formato secuencial mostrando cada paso.',
      'una sola pagina

Onboarding de un freelancer en una agencia: lo que pasa entre la firma del contrato y el primer entregable, normalmente.

Dia 1: contratos por mail. Esperar firma. 2 a 4 dias.
Dia 4: alta en el sistema de pagos. Datos bancarios cross border. 1 a 3 dias.
Dia 6: accesos a Drive, Slack, herramientas del cliente. 1 dia si todo va bien.
Dia 8: primer brief. Primer entregable.

Total: 8 dias desde si hasta produccion.

Lo que hicimos con Linklane fue mover ese ciclo a menos de un dia completo. Contrato firmado y archivado, alta de pago en simultaneo, accesos provisionados desde el sistema, brief inicial en la misma plataforma. El freelancer arranca a producir el dia 1.

Una agencia que reduce 7 dias de friccion por cada nuevo freelancer recupera capacidad real, no marginal.',
      'En esta agencia, un freelancer tardaba 8 dias entre que firmaba y producia su primer entregable. Hoy, menos de un dia. Asi se ve el antes y despues.',
      'Story 1: el problema (8 dias desde si hasta primer entregable)|Story 2: tres cuellos de botella (contrato, pago, accesos)|Story 3: como se ve hoy con sistema (todo en paralelo)|Story 4: el dato (un dia vs ocho)|Story 5: por que importa (capacidad recuperada, no marginal)',
      5,
      DATE '2026-04-19',
      NULL,
      NULL,
      NULL,
      NULL,
      'Lista para revision final del cliente. Las historias siguen el orden del post pero con enfasis visual.'
    )
) AS seed(
  nombre_cliente,
  fecha_periodo,
  tema,
  estado_pieza,
  tipo_pieza,
  titulo_trabajo,
  brief_indicaciones,
  draft,
  caption,
  historias,
  orden_calendario,
  fecha_planificada,
  feedback_cliente,
  fecha_feedback_cliente,
  fecha_publicacion,
  resultado_publicacion,
  notas_internas
)
JOIN cliente c ON c.nombre = seed.nombre_cliente
JOIN plan_comercial pc ON pc.id_cliente = c.id_cliente AND pc.activo = TRUE
JOIN periodo_editorial pe ON pe.id_plan_comercial = pc.id_plan_comercial AND pe.fecha_inicio = seed.fecha_periodo
JOIN estado_pieza epx ON epx.estado = seed.estado_pieza
LEFT JOIN tema t ON t.tema = seed.tema AND (t.id_rubro = c.id_rubro OR t.id_rubro IS NULL)
WHERE NOT EXISTS (
  SELECT 1
  FROM pieza_contenido p
  WHERE p.id_periodo = pe.id_periodo
    AND p.titulo_trabajo = seed.titulo_trabajo
);

-- =====================================================================
-- CLIENT: Nogueira y Asociados (estudio juridico boutique)
-- =====================================================================

INSERT INTO rubro (rubro)
VALUES ('estudio_juridico')
ON CONFLICT (rubro) DO NOTHING;

INSERT INTO cliente (
  id_rubro,
  nombre,
  activo,
  notas_generales,
  notas_estrategicas,
  especificaciones_contenido,
  bloque_cierre_caption,
  datos_contacto
)
SELECT
  r.id_rubro,
  seed.nombre,
  seed.activo,
  seed.notas_generales,
  seed.notas_estrategicas,
  seed.especificaciones_contenido,
  seed.bloque_cierre_caption,
  seed.datos_contacto
FROM (
  VALUES
    (
      'estudio_juridico',
      'Nogueira y Asociados',
      TRUE,
      'Estudio juridico boutique con sede en Buenos Aires y oficina satelite en Tucuman. 7 abogados, foco en derecho laboral y corporate para PyMEs argentinas en crecimiento (10 a 200 empleados). Fundado en 2017 por Cecilia Nogueira, ex socia senior de un estudio grande que armo este proyecto para trabajar con clientes que normalmente no acceden a servicios juridicos de calidad. Modalidad de cobro: igualas mensuales mas honorarios por casos especificos. Ticket promedio iguala: ARS 850.000 por mes. Cliente target: founder o HR manager que necesita asesoramiento continuo, no abogado eventual.',
      'Posicionamiento estrategico: ser el estudio que un fundador llama antes de meterse en problemas, no despues. KPI principal: consultas calificadas por mes (target 12) que se convierten en igualas. Ejes editoriales: educar al ICP sobre cambios normativos laborales (donde la mayoria de las PyMEs queda atras), errores tipicos que se evitan con asesoramiento temprano, casos sin nombrar clientes pero ilustrativos. La conversion sale de generar autoridad reconocible: el ICP llama cuando ya nos lee hace meses. Evitar el tono de panico regulatorio que usan estudios grandes para forzar consultas; preferir el tono didactico que demuestra control del tema.',
      'Posts: maximo 5 parrafos cortos. Carrusel: maximo 8 slides, primer slide siempre con la pregunta concreta que se responde. Reels: 30 a 60 segundos, abogada a camara explicando un punto especifico. Stories: usar para resumir piezas largas o para tomar la palabra sobre un fallo del dia. Disclaimer obligatorio en piezas que tocan temas regulatorios actuales: Esta publicacion tiene fines informativos y no constituye asesoramiento legal especifico. Evitar mencionar montos exactos de indemnizaciones o sanciones (cambian rapido); si necesario, usar rangos.',
      'Para una primera consulta sin cargo escribinos por WhatsApp o agenda en nogueira-abogados.com.ar.',
      'WhatsApp: +54 11 4567 8901. Web: nogueira-abogados.com.ar. Mail: contacto@nogueira-abogados.com.ar. Direccion: Av. Cordoba 1234, piso 8, CABA.'
    )
) AS seed(rubro, nombre, activo, notas_generales, notas_estrategicas, especificaciones_contenido, bloque_cierre_caption, datos_contacto)
JOIN rubro r ON r.rubro = seed.rubro
WHERE NOT EXISTS (
  SELECT 1 FROM cliente c WHERE c.nombre = seed.nombre
);

INSERT INTO lineamiento_cliente (
  id_cliente,
  tono,
  temas,
  audiencia,
  a_evitar
)
SELECT
  c.id_cliente,
  seed.tono,
  seed.temas,
  seed.audiencia,
  seed.a_evitar
FROM (
  VALUES
    (
      'Nogueira y Asociados',
      'Claro, directo y de autoridad sin tecnicismos innecesarios. Habla a un fundador o HR manager que necesita una respuesta accionable, no una clase de derecho. Permitido el humor sutil cuando aporte; nunca al costo de minimizar el tema. Confianza basada en explicar bien, no en intimidar con jerga. Cuando hay incertidumbre normativa, decirlo explicito ("hoy no esta cerrado, depende de como se reglamente") en lugar de evadirlo.',
      'Cambios normativos laborales y su impacto practico para PyMEs, errores frecuentes en contratos de trabajo y prestacion de servicios, gobierno corporativo en PyMEs (acuerdo de socios, sucesion, conflictos), prevencion de litigios laborales (cuando llamar al abogado y cuando no), gestion de fin de relacion sin demandas, regimen de freelancers y sus zonas grises, M y A para PyMEs y due diligence basico.',
      'Fundadores, CEOs, HR managers y COOs de PyMEs argentinas de 10 a 200 empleados, en su mayoria del sector servicios, tecnologia o gastronomia/retail. Edad tipica 35 a 55. Perfil ejecutivo, hands on, lee LinkedIn pero no es activo. Dolores: la regulacion cambia rapido y no tienen tiempo de mantenerse al dia; cuando aparece un problema laboral, el costo es desproporcionado al tamano de la empresa.',
      'Evitar legalese y citas de doctrina sin contexto. Evitar promesas de resultado ("vas a ganar el juicio", "te garantizamos cero conflictos"). Evitar alarmismo regulatorio del tipo "si no haces esto YA, vas a tener un juicio millonario". Evitar mencionar montos exactos de indemnizaciones o sanciones; usar rangos o "depende del caso". Evitar tomar partido politico explicito sobre proyectos de ley en discusion (analisis tecnico si, opinion partidaria no).'
    )
) AS seed(nombre, tono, temas, audiencia, a_evitar)
JOIN cliente c ON c.nombre = seed.nombre
WHERE NOT EXISTS (
  SELECT 1 FROM lineamiento_cliente lc WHERE lc.id_cliente = c.id_cliente
);

INSERT INTO plan_comercial (
  id_cliente,
  cantidad_posts,
  cantidad_reels,
  incluye_pauta,
  costo,
  activo
)
SELECT
  c.id_cliente,
  seed.cantidad_posts,
  seed.cantidad_reels,
  seed.incluye_pauta,
  seed.costo,
  seed.activo
FROM (
  VALUES
    ('Nogueira y Asociados', 8, 2, TRUE, 1100000.00, TRUE)
) AS seed(nombre, cantidad_posts, cantidad_reels, incluye_pauta, costo, activo)
JOIN cliente c ON c.nombre = seed.nombre
WHERE NOT EXISTS (
  SELECT 1 FROM plan_comercial pc
  WHERE pc.id_cliente = c.id_cliente
    AND pc.cantidad_posts = seed.cantidad_posts
    AND pc.cantidad_reels = seed.cantidad_reels
    AND pc.activo = seed.activo
);

INSERT INTO tema (id_rubro, tema)
SELECT r.id_rubro, seed.tema
FROM (
  VALUES
    ('estudio_juridico', 'cambios normativos laborales 2026'),
    ('estudio_juridico', 'contratos de prestacion de servicios bien armados'),
    ('estudio_juridico', 'gobierno corporativo y acuerdo de socios en PyMEs'),
    ('estudio_juridico', 'prevencion de litigios laborales'),
    ('estudio_juridico', 'fin de relacion laboral sin demandas'),
    ('estudio_juridico', 'sucesion y conflicto en empresas familiares')
) AS seed(rubro, tema)
JOIN rubro r ON r.rubro = seed.rubro
WHERE NOT EXISTS (
  SELECT 1 FROM tema t WHERE t.id_rubro = r.id_rubro AND t.tema = seed.tema
);

INSERT INTO periodo_editorial (
  id_plan_comercial,
  fecha_inicio,
  id_estado_periodo,
  observaciones,
  fecha_generacion
)
SELECT
  pc.id_plan_comercial,
  seed.fecha_inicio,
  ep.id_estado_periodo,
  seed.observaciones,
  seed.fecha_generacion
FROM (
  VALUES
    (
      'Nogueira y Asociados',
      DATE '2026-04-01',
      'en_revision',
      'Periodo con foco en posicionamiento ante el cambio normativo del regimen de contratacion (proyecto en debate en el Congreso). Una de las piezas debe explicar el estado actual sin tomar postura politica. Cecilia pidio que al menos un reel sea ella a camara explicando un punto chico (alta autoridad personal mejora conversion).',
      TIMESTAMP '2026-03-29 09:00:00'
    )
) AS seed(nombre_cliente, fecha_inicio, estado_periodo, observaciones, fecha_generacion)
JOIN cliente c ON c.nombre = seed.nombre_cliente
JOIN plan_comercial pc ON pc.id_cliente = c.id_cliente AND pc.activo = TRUE
JOIN estado_periodo ep ON ep.estado = seed.estado_periodo
WHERE NOT EXISTS (
  SELECT 1 FROM periodo_editorial pe
  WHERE pe.id_plan_comercial = pc.id_plan_comercial
    AND pe.fecha_inicio = seed.fecha_inicio
);

INSERT INTO input_manual (
  id_cliente,
  id_periodo,
  tipo_input,
  detalle,
  origen,
  fecha_input,
  aplicado
)
SELECT
  c.id_cliente,
  pe.id_periodo,
  seed.tipo_input::"TipoInput",
  seed.detalle,
  seed.origen,
  seed.fecha_input,
  seed.aplicado
FROM (
  VALUES
    (
      'Nogueira y Asociados',
      DATE '2026-04-01',
      'AGREGAR',
      'Sumar pieza explicando el fallo de la Corte de la semana pasada sobre indemnizaciones por despido en contratos de plataformas digitales. Contexto practico para PyMEs que contratan riders o repartidores ocasionales.',
      'newsletter_juridico',
      DATE '2026-04-05',
      FALSE
    ),
    (
      'Nogueira y Asociados',
      DATE '2026-04-01',
      'MODIFICAR',
      'Suavizar el reel sobre paso a paso de un despido sin causa: el draft suena demasiado tactico, casi como manual. Reformularlo con tono mas humano, reconociendo que es un momento dificil tambien para el empleador. Mantener la informacion legal correcta.',
      'reunion_cecilia',
      DATE '2026-04-07',
      FALSE
    ),
    (
      'Nogueira y Asociados',
      NULL,
      'BLOQUEAR',
      'No publicar nada con opinion sobre el proyecto de ley de jubilaciones hasta que se vote. Solo informacion factual del estado parlamentario. Cecilia es muy clara: no es nuestro rol opinar mientras se debate.',
      'cecilia_directa',
      DATE '2026-04-03',
      FALSE
    )
) AS seed(nombre_cliente, fecha_periodo, tipo_input, detalle, origen, fecha_input, aplicado)
JOIN cliente c ON c.nombre = seed.nombre_cliente
LEFT JOIN plan_comercial pc ON pc.id_cliente = c.id_cliente AND pc.activo = TRUE
LEFT JOIN periodo_editorial pe ON pe.id_plan_comercial = pc.id_plan_comercial AND pe.fecha_inicio = seed.fecha_periodo
WHERE NOT EXISTS (
  SELECT 1
  FROM input_manual im
  WHERE im.id_cliente = c.id_cliente
    AND COALESCE(im.id_periodo, -1) = COALESCE(pe.id_periodo, -1)
    AND im.tipo_input = seed.tipo_input::"TipoInput"
    AND im.detalle = seed.detalle
);

INSERT INTO pieza_contenido (
  id_periodo,
  id_tema,
  id_estado_pieza,
  tipo_pieza,
  titulo_trabajo,
  brief_indicaciones,
  draft,
  caption,
  historias,
  orden_calendario,
  fecha_planificada,
  feedback_cliente,
  fecha_feedback_cliente,
  fecha_publicacion,
  resultado_publicacion,
  notas_internas
)
SELECT
  pe.id_periodo,
  t.id_tema,
  epx.id_estado_pieza,
  seed.tipo_pieza::"TipoPieza",
  seed.titulo_trabajo,
  seed.brief_indicaciones,
  seed.draft,
  seed.caption,
  seed.historias,
  seed.orden_calendario,
  seed.fecha_planificada,
  seed.feedback_cliente,
  seed.fecha_feedback_cliente,
  seed.fecha_publicacion,
  seed.resultado_publicacion,
  seed.notas_internas
FROM (
  VALUES
    (
      'Nogueira y Asociados',
      DATE '2026-04-01',
      'cambios normativos laborales 2026',
      'publicada',
      'CAROUSEL',
      'Lo que cambia en la registracion de freelancers a partir de mayo',
      'Carrusel de 6 slides explicando el nuevo regimen de inscripcion de freelancers que entra en vigencia el 1 de mayo. Tono didactico, sin opinion politica. Cierre con disclaimer y CTA a consulta.',
      'una sola pagina

Slide 1: A partir del 1 de mayo cambia como las empresas registran a sus freelancers. Lo explicamos en 5 puntos.

Slide 2: Que cambia. La AFIP unifica el registro de prestadores ocasionales en una sola plataforma. La empresa contratante debe declarar la relacion antes del primer pago.

Slide 3: A quien aplica. Freelancers que facturan mas de cierto monto al mismo cliente en un mes (umbral exacto en la reglamentacion). No aplica a colaboraciones puntuales por debajo del umbral.

Slide 4: Que tiene que hacer la empresa. Registrar la prestacion en el portal antes del pago, conservar la evidencia de la prestacion (entregable, mail, factura), y mantener el registro por 5 anos.

Slide 5: Riesgos de no cumplir. La consecuencia mas comun no es una multa, sino la presuncion de relacion de dependencia si despues hay reclamo. Esto es lo que mas le pega a las PyMEs.

Slide 6: Que hacer ahora. Revisar contratos vigentes con freelancers, alinear procesos de pago con el nuevo registro, capacitar al equipo de finanzas. Esta publicacion tiene fines informativos y no constituye asesoramiento legal especifico.',
      'A partir del 1 de mayo cambia como se registran los freelancers. Para PyMEs que trabajan con prestadores externos (la mayoria), esto importa. Carrusel adentro con los 5 puntos clave y que hacer antes del 1 de mayo.',
      NULL,
      1,
      DATE '2026-04-04',
      'Cecilia aprobo con un comentario: agregar al final una linea que aclare que el umbral exacto se publica en la reglamentacion y puede variar; no fijar un numero hasta que sea oficial.',
      DATE '2026-04-02',
      DATE '2026-04-04',
      'Carrusel con mejor performance del trimestre. 9 consultas via WhatsApp en las 48hs siguientes, 3 cerraron iguala. Comentarios de pares profesionales destacando la claridad. Reposteado por dos camaras empresariales.',
      'Reusar la estructura del carrusel para futuros cambios normativos. Funciona el formato 5 puntos.'
    ),
    (
      'Nogueira y Asociados',
      DATE '2026-04-01',
      'gobierno corporativo y acuerdo de socios en PyMEs',
      'aprobada',
      'POST',
      'Cinco clausulas que no pueden faltar en un acuerdo de socios',
      'Post LinkedIn de 5 parrafos cortos. Tono didactico, sin nombres reales. Cada clausula explicada en una linea practica, no juridica.',
      'una sola pagina

Cinco clausulas que no pueden faltar en un acuerdo de socios de una PyME, y que despues evitan que un conflicto chico se transforme en uno terminal.

La primera: mecanismo de resolucion de empates. Sin esto, dos socios al 50% que no se ponen de acuerdo terminan paralizando la empresa. La clausula define quien decide y como.

La segunda: drag along y tag along. La primera obliga a un minoritario a vender si la mayoria vende a un tercero; la segunda protege al minoritario para irse en las mismas condiciones. Ambas evitan extorsiones cruzadas.

La tercera: causales de salida y forma de valuacion. Que pasa si un socio quiere irse, se enferma, o muere. Sin clausula, todo se discute en el peor momento posible.

La cuarta: no competencia post salida. Quien sale no puede abrir un competidor directo durante un plazo razonable. Si no esta firmado, no es exigible.

La quinta: ajuste de aportes futuros. Quien pone capital adicional cuando hace falta, y como se ajusta el porcentaje de cada uno. Esto es lo que mas conflicto genera en empresas que crecen.

Esta publicacion tiene fines informativos. Cada acuerdo se construye segun el caso especifico.',
      'Cinco clausulas que no pueden faltar en un acuerdo de socios. Las que mas vemos cuando llegan al estudio cuando ya hay conflicto y el documento no las tiene.',
      NULL,
      2,
      DATE '2026-04-09',
      NULL,
      NULL,
      NULL,
      NULL,
      'Lista para programar. Pieza evergreen, sirve como anchor para outbound a clientes corporate.'
    ),
    (
      'Nogueira y Asociados',
      DATE '2026-04-01',
      'fin de relacion laboral sin demandas',
      'con_cambios',
      'REEL',
      'Como gestionar un despido sin causa sin que termine en juicio',
      'Reel de 50 segundos con Cecilia a camara. Tono cercano, no manual de procedimiento. Pasos practicos para que la salida sea ordenada y el riesgo de demanda baje.',
      'Hook en pantalla: la mayoria de los juicios laborales se evitan en como, no en si.

Cecilia hablando: en estos 9 anos vimos algo claro. La mayoria de las demandas laborales por despido sin causa no nacen del despido en si. Nacen de como se hizo.

Tres cosas concretas. Una: la conversacion en persona, no por mail. Sin testigos hostiles, sin sorpresa. Si el empleado se entera por una notificacion, ya estas en problema.

Dos: liquidacion final completa al dia. No un mes despues, no en cuotas no acordadas. La sensacion de que la empresa no cumple lo que debe es lo que dispara la consulta con un abogado del otro lado.

Tres: certificados de trabajo entregados en plazo. Algo que parece administrativo es la fuente numero uno de demandas que vemos.

Estas tres cosas no eliminan el riesgo cero, pero lo bajan mucho. Y son gratis.

Cierre directo a camara: si tenes que hacer un despido y no estas seguro de como, mejor consultar antes que despues.',
      'La mayoria de las demandas por despido sin causa no nacen del despido. Nacen de como se hizo. Cecilia explica tres cosas concretas en 50 segundos.',
      NULL,
      3,
      DATE '2026-04-12',
      'Suavizar el tono. El primer cuerpo suena casi como un manual de procedimiento, frio. Recordar que el empleador tambien atraviesa el momento. Mantener los tres puntos pero que se lean mas humanos. Cecilia quiere reescribir ella el guion final, lo manda manana.',
      DATE '2026-04-10',
      NULL,
      NULL,
      'Esperando guion final de Cecilia. Una vez listo, re grabar en la oficina con luz natural.'
    ),
    (
      'Nogueira y Asociados',
      DATE '2026-04-01',
      'contratos de prestacion de servicios bien armados',
      'draft',
      'POST',
      'Tres errores comunes en contratos de prestacion de servicios',
      'Post sobre los errores mas frecuentes que vemos en contratos de PyMEs con freelancers o consultores externos. Tono claro, sin alarmismo.',
      'una sola pagina

Tres errores que vemos repetidos en contratos de prestacion de servicios, casi todos los meses, en empresas que igual tienen prolijidad en otros temas.

El primero: confundir prestacion de servicios con relacion de dependencia encubierta. Cuando el contrato dice "prestador independiente" pero la realidad operativa es horario fijo, exclusividad y subordinacion, el documento no protege. Lo que vale es la realidad, no el papel.

El segundo: no definir entregables ni criterios de aceptacion. Sin esto, el conflicto sobre si el trabajo esta cumplido se vuelve interpretativo, y el prestador termina con una posicion negociadora mas fuerte de lo que deberia.

El tercero: clausula de propiedad intelectual ausente o mal redactada. Para empresas que contratan freelancers para producir codigo, contenido o disenos, no aclarar esto es perder la titularidad del trabajo que se pago.

Estos tres se evitan con 30 minutos de revision antes de firmar.',
      NULL,
      NULL,
      4,
      DATE '2026-04-16',
      NULL,
      NULL,
      NULL,
      NULL,
      'Borrador inicial. Falta caption y CTA. Decidir si va con imagen propia o con plantilla del estudio.'
    ),
    (
      'Nogueira y Asociados',
      DATE '2026-04-01',
      'cambios normativos laborales 2026',
      'descartada',
      'POST',
      'Por que el proyecto de jubilaciones es preocupante',
      'Idea original: post tomando posicion sobre el proyecto de ley de jubilaciones en debate.',
      NULL,
      NULL,
      NULL,
      NULL,
      DATE '2026-04-19',
      NULL,
      NULL,
      NULL,
      NULL,
      'Descartado por input directo de Cecilia: no es nuestro rol opinar mientras se debate. Cuando se vote, eventualmente piezas factuales sobre el resultado, pero no opinion partidaria. Coherente con la regla de a evitar.'
    ),
    (
      'Nogueira y Asociados',
      DATE '2026-04-01',
      'sucesion y conflicto en empresas familiares',
      'lista_interna',
      'POST',
      'La conversacion de sucesion que las empresas familiares evitan',
      'Post sensible sobre planificar la sucesion antes del conflicto. Adaptar a stories en formato secuencial con un mensaje principal y tres preguntas que el lector deberia hacerse hoy.',
      'una sola pagina

Hay una conversacion que las empresas familiares evitan hasta que es demasiado tarde, y termina costando mas que el conflicto que se queria evitar.

La sucesion. Que pasa con la empresa cuando el fundador da un paso al costado, se enferma, o se retira. Quien queda al mando, como se valua, que pasa con los hermanos que no trabajan en la empresa, que pasa con los hijos politicos.

En estudios como el nuestro vemos lo mismo todos los anos. La conversacion no se da, el fundador asume que "ya vamos a ver", y cuando llega el momento la empresa se parte por la mitad. No por mala fe, por falta de marco.

La buena noticia es que no hace falta resolver todo. Hace falta empezar a hablar, idealmente con un asesor que ordene la conversacion. Tres preguntas para empezar:

Si manana no podes seguir, quien toma las decisiones operativas durante seis meses.

Que pasa con los socios o herederos que no trabajan en la empresa.

Como se valua el negocio si alguien quiere salir o entrar.

Las respuestas no son obvias. Y son mas faciles cuando todos estan de acuerdo en hablar, no cuando hay un conflicto disparando la urgencia.',
      'Hay una conversacion que las empresas familiares evitan hasta que es demasiado tarde. La sucesion. Tres preguntas para empezar a darla hoy, antes de que sea urgente.',
      'Story 1: la conversacion que se evita (sucesion en empresas familiares)|Story 2: que pasa cuando no se da (la empresa se parte por la mitad)|Story 3: tres preguntas para empezar (operativas, herederos, valuacion)|Story 4: cierre (es mas facil cuando no hay conflicto disparando la urgencia)',
      5,
      DATE '2026-04-22',
      NULL,
      NULL,
      NULL,
      NULL,
      'Lista para revision final con Cecilia. Pieza sensible: revisar que el tono no suene a venta de servicio sino a invitacion a una conversacion.'
    )
) AS seed(
  nombre_cliente,
  fecha_periodo,
  tema,
  estado_pieza,
  tipo_pieza,
  titulo_trabajo,
  brief_indicaciones,
  draft,
  caption,
  historias,
  orden_calendario,
  fecha_planificada,
  feedback_cliente,
  fecha_feedback_cliente,
  fecha_publicacion,
  resultado_publicacion,
  notas_internas
)
JOIN cliente c ON c.nombre = seed.nombre_cliente
JOIN plan_comercial pc ON pc.id_cliente = c.id_cliente AND pc.activo = TRUE
JOIN periodo_editorial pe ON pe.id_plan_comercial = pc.id_plan_comercial AND pe.fecha_inicio = seed.fecha_periodo
JOIN estado_pieza epx ON epx.estado = seed.estado_pieza
LEFT JOIN tema t ON t.tema = seed.tema AND (t.id_rubro = c.id_rubro OR t.id_rubro IS NULL)
WHERE NOT EXISTS (
  SELECT 1
  FROM pieza_contenido p
  WHERE p.id_periodo = pe.id_periodo
    AND p.titulo_trabajo = seed.titulo_trabajo
);

-- =====================================================================
-- CLIENT: Patente Bistro (gastronomia de autor)
-- =====================================================================

INSERT INTO rubro (rubro)
VALUES ('gastronomia')
ON CONFLICT (rubro) DO NOTHING;

INSERT INTO cliente (
  id_rubro,
  nombre,
  activo,
  notas_generales,
  notas_estrategicas,
  especificaciones_contenido,
  bloque_cierre_caption,
  datos_contacto
)
SELECT
  r.id_rubro,
  seed.nombre,
  seed.activo,
  seed.notas_generales,
  seed.notas_estrategicas,
  seed.especificaciones_contenido,
  seed.bloque_cierre_caption,
  seed.datos_contacto
FROM (
  VALUES
    (
      'gastronomia',
      'Patente Bistro',
      TRUE,
      'Bistro boutique de cocina contemporanea ubicado en Palermo Soho, CABA. 36 cubiertos, abierto solo de noche (martes a sabado) y un brunch dominical chico. Cocina de autor con base de producto de estacion y proveedores locales nombrados (quesos de Tafi del Valle, verduras de huertas de zona norte, pescados de pesca artesanal del Atlantico). Wine list curada con foco en vinos naturales y de pequeno productor argentino. Founders: Manuel Vergara (chef, ex sous chef de un bistro reconocido) y Lara Mostafa (pastelera y cabeza de salon). Abierto desde 2022. Ticket promedio: ARS 38.000 por persona con vinos. Capacidad de eventos privados hasta 28 personas con menu degustacion fijo.',
      'KPI principal: reservas confirmadas por semana (target 110, capacidad llena tipica los viernes y sabados). KPI secundario: eventos privados confirmados por mes (target 4). Posicionamiento estrategico: ser "la mesa que se elige cuando importa el momento" (cumpleanos chicos, citas, encuentros con visitas). Competencia: cualquier bistro boutique de Palermo y Villa Crespo, no cadenas. Estrategia editorial: mostrar el bistro como un proyecto de gente que elige cada cosa que entra a la cocina, no un restaurant mas. La conversion sale de Instagram (90% de reservas nuevas pasaron por la cuenta antes de reservar). Foco evergreen sobre producto, productores y eventos chicos.',
      'Posts: 1 a 3 imagenes por pieza, foto con luz natural siempre que se pueda, nunca flash. Foco en plato unico o en un detalle (mano armando, textura, copa servida), no en panoramicas de mesa tirada. Texto corto a medio, 2 a 4 parrafos. Reels: 20 a 40 segundos, formato POV (mano del chef, plato terminandose, descorche) con sonido ambiente real, no musica generica. Stories: usar como diario semanal (carta del dia, llegada de un producto, equipo en preparacion). No usar musica trending, no usar plantillas templeteadas. Para eventos privados, usar testimonios reales con nombre y foto si el cliente autoriza. Plato del dia siempre con nombre del productor del ingrediente principal.',
      'Reservas por WhatsApp o link en bio. @patentebistro · Honduras 5400, Palermo Soho.',
      'WhatsApp reservas: +54 11 5678 1234. Instagram: @patentebistro. Direccion: Honduras 5400, Palermo Soho, CABA. Mail eventos: hola@patentebistro.com.ar.'
    )
) AS seed(rubro, nombre, activo, notas_generales, notas_estrategicas, especificaciones_contenido, bloque_cierre_caption, datos_contacto)
JOIN rubro r ON r.rubro = seed.rubro
WHERE NOT EXISTS (
  SELECT 1 FROM cliente c WHERE c.nombre = seed.nombre
);

INSERT INTO lineamiento_cliente (
  id_cliente,
  tono,
  temas,
  audiencia,
  a_evitar
)
SELECT
  c.id_cliente,
  seed.tono,
  seed.temas,
  seed.audiencia,
  seed.a_evitar
FROM (
  VALUES
    (
      'Patente Bistro',
      'Calido, sensorial, intimista. Como si le contaras a un amigo sobre un lugar que queres que descubra. Permitido (y bienvenido) el detalle nerd cuando aporta: productor con nombre, tecnica de coccion, origen de un ingrediente, decision de proceso. Nunca grandilocuente ("experiencia gastronomica unica") ni hiperbolico ("la mejor cena de tu vida"). Nunca el tono de delivery rapido o de cadena. Cuando se nombra a un productor o un proveedor, hacerlo con respeto y especificidad: nombre y de donde viene el producto.',
      'Producto de temporada y por que importa la estacionalidad, productores con nombre y de donde viene cada cosa, vinos naturales y maridajes (Manuel y Lara los eligen personalmente), detras del pase y del salon (manos del equipo, preparacion, ritmo de servicio), platos signature de la temporada vigente, eventos chicos (cenas maridaje, brunchs, menu degustacion para eventos privados), tecnica y procesos propios (panaderia con masa madre, fermentos, conservas).',
      'Profesionales 28 a 45 que viven en CABA o vienen del interior por trabajo o turismo. Parejas que valoran experiencias gastronomicas mas que volumen. Foodies de Buenos Aires que siguen cuentas de chefs y bistros. Gente que viaja y come bien. Tambien: cumpleanos chicos, encuentros con socios o amigos visitando, primeras citas con intencion. Edad tipica de quien reserva: 30 a 50, perfil ejecutivo o creativo, ingreso alto.',
      'Evitar superlativos vacios ("inolvidable", "magico", "la mejor X"). Evitar foto de plato con flash o luz amarilla artificial. Evitar describir platos como lista de ingredientes ("rabas, mayonesa, limon"); preferir contar la idea o el origen. Evitar mensajes promocionales tipo "imperdible", "no te lo podes perder", "happy hour". Evitar musica trending de Reels o plantillas Canva. Evitar tono de delivery o cadena. Evitar mostrar mesas con muchos platos servidos al mismo tiempo (no es nuestro estilo).'
    )
) AS seed(nombre, tono, temas, audiencia, a_evitar)
JOIN cliente c ON c.nombre = seed.nombre
WHERE NOT EXISTS (
  SELECT 1 FROM lineamiento_cliente lc WHERE lc.id_cliente = c.id_cliente
);

INSERT INTO plan_comercial (
  id_cliente,
  cantidad_posts,
  cantidad_reels,
  incluye_pauta,
  costo,
  activo
)
SELECT
  c.id_cliente,
  seed.cantidad_posts,
  seed.cantidad_reels,
  seed.incluye_pauta,
  seed.costo,
  seed.activo
FROM (
  VALUES
    ('Patente Bistro', 12, 4, FALSE, 780000.00, TRUE)
) AS seed(nombre, cantidad_posts, cantidad_reels, incluye_pauta, costo, activo)
JOIN cliente c ON c.nombre = seed.nombre
WHERE NOT EXISTS (
  SELECT 1 FROM plan_comercial pc
  WHERE pc.id_cliente = c.id_cliente
    AND pc.cantidad_posts = seed.cantidad_posts
    AND pc.cantidad_reels = seed.cantidad_reels
    AND pc.activo = seed.activo
);

INSERT INTO tema (id_rubro, tema)
SELECT r.id_rubro, seed.tema
FROM (
  VALUES
    ('gastronomia', 'producto de temporada y productores locales'),
    ('gastronomia', 'maridajes y vinos naturales argentinos'),
    ('gastronomia', 'detras del pase y del salon'),
    ('gastronomia', 'platos signature de la temporada'),
    ('gastronomia', 'eventos privados y cenas maridaje'),
    ('gastronomia', 'tecnica y procesos propios')
) AS seed(rubro, tema)
JOIN rubro r ON r.rubro = seed.rubro
WHERE NOT EXISTS (
  SELECT 1 FROM tema t WHERE t.id_rubro = r.id_rubro AND t.tema = seed.tema
);

INSERT INTO periodo_editorial (
  id_plan_comercial,
  fecha_inicio,
  id_estado_periodo,
  observaciones,
  fecha_generacion
)
SELECT
  pc.id_plan_comercial,
  seed.fecha_inicio,
  ep.id_estado_periodo,
  seed.observaciones,
  seed.fecha_generacion
FROM (
  VALUES
    (
      'Patente Bistro',
      DATE '2026-04-01',
      'generado',
      'Periodo con foco en cena maridaje del 18 de abril (productor invitado: bodega Cantalapiedra, Mendoza). Una pieza dedicada a la cena, una al productor invitado. Manuel pidio que el reel del periodo sea sobre el cambio de carta de otono (entran cordero, calabaza asada, hongos). Lara armo un postre nuevo que reemplaza el helado de chocolate vigente.',
      TIMESTAMP '2026-03-28 16:45:00'
    )
) AS seed(nombre_cliente, fecha_inicio, estado_periodo, observaciones, fecha_generacion)
JOIN cliente c ON c.nombre = seed.nombre_cliente
JOIN plan_comercial pc ON pc.id_cliente = c.id_cliente AND pc.activo = TRUE
JOIN estado_periodo ep ON ep.estado = seed.estado_periodo
WHERE NOT EXISTS (
  SELECT 1 FROM periodo_editorial pe
  WHERE pe.id_plan_comercial = pc.id_plan_comercial
    AND pe.fecha_inicio = seed.fecha_inicio
);

INSERT INTO input_manual (
  id_cliente,
  id_periodo,
  tipo_input,
  detalle,
  origen,
  fecha_input,
  aplicado
)
SELECT
  c.id_cliente,
  pe.id_periodo,
  seed.tipo_input::"TipoInput",
  seed.detalle,
  seed.origen,
  seed.fecha_input,
  seed.aplicado
FROM (
  VALUES
    (
      'Patente Bistro',
      DATE '2026-04-01',
      'AGREGAR',
      'Sumar pieza dedicada a la cena maridaje del sabado 18/4 con bodega Cantalapiedra. Mencionar que las plazas son limitadas (16 cubiertos) y abrir reservas por WhatsApp. Manuel quiere que el productor sea protagonista, no el bistro.',
      'reunion_manuel_lara',
      DATE '2026-04-03',
      FALSE
    ),
    (
      'Patente Bistro',
      DATE '2026-04-01',
      'MODIFICAR',
      'El draft del reel sobre la masa madre quedo demasiado tecnico, suena como clase de panaderia. Lara pidio reescribirlo en clave de "este pan es una de las primeras cosas que decidimos hacer nosotros mismos en lugar de comprar". Tono mas personal, menos catedra.',
      'whatsapp_lara',
      DATE '2026-04-06',
      FALSE
    ),
    (
      'Patente Bistro',
      DATE '2026-04-01',
      'REEMPLAZAR',
      'La pieza sobre el helado de chocolate ya no aplica, sale de carta. Reemplazar por pieza sobre el postre nuevo de Lara: tarta de pera asada con caramelo de miso. Misma fecha planificada.',
      'whatsapp_lara',
      DATE '2026-04-08',
      FALSE
    )
) AS seed(nombre_cliente, fecha_periodo, tipo_input, detalle, origen, fecha_input, aplicado)
JOIN cliente c ON c.nombre = seed.nombre_cliente
LEFT JOIN plan_comercial pc ON pc.id_cliente = c.id_cliente AND pc.activo = TRUE
LEFT JOIN periodo_editorial pe ON pe.id_plan_comercial = pc.id_plan_comercial AND pe.fecha_inicio = seed.fecha_periodo
WHERE NOT EXISTS (
  SELECT 1
  FROM input_manual im
  WHERE im.id_cliente = c.id_cliente
    AND COALESCE(im.id_periodo, -1) = COALESCE(pe.id_periodo, -1)
    AND im.tipo_input = seed.tipo_input::"TipoInput"
    AND im.detalle = seed.detalle
);

INSERT INTO pieza_contenido (
  id_periodo,
  id_tema,
  id_estado_pieza,
  tipo_pieza,
  titulo_trabajo,
  brief_indicaciones,
  draft,
  caption,
  historias,
  orden_calendario,
  fecha_planificada,
  feedback_cliente,
  fecha_feedback_cliente,
  fecha_publicacion,
  resultado_publicacion,
  notas_internas
)
SELECT
  pe.id_periodo,
  t.id_tema,
  epx.id_estado_pieza,
  seed.tipo_pieza::"TipoPieza",
  seed.titulo_trabajo,
  seed.brief_indicaciones,
  seed.draft,
  seed.caption,
  seed.historias,
  seed.orden_calendario,
  seed.fecha_planificada,
  seed.feedback_cliente,
  seed.fecha_feedback_cliente,
  seed.fecha_publicacion,
  seed.resultado_publicacion,
  seed.notas_internas
FROM (
  VALUES
    (
      'Patente Bistro',
      DATE '2026-04-01',
      'producto de temporada y productores locales',
      'publicada',
      'POST',
      'Quesos de Tafi del Valle: Roxana y Adrian',
      'Post sobre los quesos de Tafi del Valle que llegan al bistro cada dos semanas. Mostrar al productor con nombre. Foto de tabla con quesos en luz natural, no plato preparado. Tono calido.',
      'una sola pagina

Cada dos semanas llegan al bistro los quesos que Roxana y Adrian hacen en su tambo, en Tafi del Valle. Estan a 1.300 kilometros y mandan una caja chica con tres variedades, segun lo que tengan listo esa semana.

El proceso lo arrancaron despues de irse de Buenos Aires hace 12 anos. Cabras y vacas propias, leche cruda, fermentos naturales, sin atajos.

Lo que llega esta semana: un blando estilo brillat-savarin con tres semanas de afinado, un semiduro al estilo tomme y un fresco para tabla. El semiduro lo vamos a usar en una entrada nueva que estrenamos el viernes; los otros dos van a la tabla del cierre del menu.

Trabajar con productores asi cambia muchas cosas. La principal: lo que llega no se decide por menu, se decide por lo que esta listo. Y eso obliga a la cocina a moverse a otro ritmo, mas honesto.',
      'Cada dos semanas llegan al bistro los quesos que Roxana y Adrian hacen en su tambo de Tafi del Valle. Esta semana: tres variedades, una entrada nueva el viernes, y la tabla del cierre que ya conocen. Reservas por WhatsApp o link en bio.',
      NULL,
      1,
      DATE '2026-04-04',
      'Aprobado por Manuel sin cambios. Lara solo pidio agregar la palabra "tambo" en el primer parrafo (le importa la precision del termino).',
      DATE '2026-04-02',
      DATE '2026-04-04',
      'Engagement organico arriba del promedio del mes. 6 reservas mencionando la pieza directamente al confirmar mesa. Roxana y Adrian compartieron en su cuenta y trajo seguidores nuevos del interior.',
      'Funciona el formato productor-con-nombre. Repetir cada vez que entre un productor nuevo a la cocina.'
    ),
    (
      'Patente Bistro',
      DATE '2026-04-01',
      'eventos privados y cenas maridaje',
      'aprobada',
      'POST',
      'Cena maridaje sabado 18/4 con bodega Cantalapiedra',
      'Post anunciando la cena maridaje. Plazas limitadas (16 cubiertos). El productor es protagonista, el bistro es el espacio. Tono calido, no comercial. Reservas por WhatsApp.',
      'una sola pagina

El sabado 18 de abril abrimos las puertas para una cena maridaje con bodega Cantalapiedra, de Vista Flores, Mendoza. Sebastian, su hacedor, viene a Buenos Aires por unos dias y vamos a sentarnos juntos a una mesa de 16 personas para una cena de cinco pasos.

Cantalapiedra hace vinos naturales con metodo minimo, sin filtrar y sin sulfitos agregados. Manuel y Sebastian vienen probando como combinar la carta de otono con cuatro vinos especificos: un blanco de criolla, un rosado de tempranillo, un tinto de bonarda y un licoroso de uva tinta dulce.

Entradas pensadas para los blancos, plato fuerte para el bonarda, y postre de Lara para cerrar con el licoroso. Sebastian va a contar de cada vino mientras se sirve.

16 cubiertos, mesa unica, comienza a las 21hs. Reservas por WhatsApp. Las plazas se confirman con sena.',
      'Sabado 18/4: cena maridaje con Sebastian de bodega Cantalapiedra. 16 cubiertos en una sola mesa, cinco pasos, cuatro vinos. Reservas por WhatsApp. Las plazas se llenan rapido.',
      NULL,
      2,
      DATE '2026-04-08',
      NULL,
      NULL,
      NULL,
      NULL,
      'Lista para programar. Sebastian va a postear desde su cuenta tambien, coordinar fecha exacta para que sume.'
    ),
    (
      'Patente Bistro',
      DATE '2026-04-01',
      'tecnica y procesos propios',
      'con_cambios',
      'REEL',
      'La masa madre del pan del bistro',
      'Reel de 30 segundos en formato POV de las manos amasando, con sonido ambiente. Texto en pantalla minimo, mas musical que tecnico.',
      'POV: las manos de Lara armando el bollo de masa madre del pan que se sirve cada noche.

Texto en pantalla pieza por pieza:

"Esta masa lleva 4 dias antes de salir del horno"

"Harina, agua, sal, fermento. Cuatro cosas."

"El fermento lo arrancamos hace 3 anos y se sigue alimentando todos los dias"

"Es una de las primeras cosas que decidimos hacer nosotros mismos en lugar de comprar"

Cierre: el pan terminado en la mesa, con manteca casera al lado. Sin texto, solo imagen y sonido.',
      'Esta masa lleva 4 dias antes de salir del horno. Y se sigue alimentando todos los dias desde hace 3 anos. POV de Lara armando los bollos del pan que se sirve cada noche.',
      NULL,
      3,
      DATE '2026-04-11',
      'El primer draft sonaba a clase de panaderia. Lara pidio que sea mas personal: el pan no es un dato tecnico, es una decision que tomamos al principio del bistro. El cambio principal es el penultimo texto en pantalla. Lo demas queda.',
      DATE '2026-04-09',
      NULL,
      NULL,
      'Aplicado el cambio sugerido por Lara, listo para grabar. Filmar el martes a la manana antes del servicio.'
    ),
    (
      'Patente Bistro',
      DATE '2026-04-01',
      'platos signature de la temporada',
      'draft',
      'POST',
      'Cordero al horno con calabaza asada: el plato que abre el otono',
      'Post sobre el plato signature que Manuel diseno para la carta de otono. Foto del plato terminado, luz natural, plato en mesa de madera. Texto contando como llegaron a la receta.',
      'una sola pagina

El plato que abre el otono en el bistro: cordero al horno con calabaza asada y miel de cana.

Manuel lo arma asi. Cordero patagonico, marinado 24 horas con romero y mostaza, cocido lento al horno hasta que se desarma con tenedor. Calabaza butternut asada entera con piel, despues laminada. Miel de cana del norte, pincelada al final para no quemarla.

La idea del plato salio de un viaje a Mendoza el ano pasado. Manuel comio algo parecido en una bodega chica, lo penso durante meses, y este otono lo trajo al bistro adaptado a producto local.

No esta todo el ano. Es un plato de temporada, mientras dure el cordero patagonico fresco y la calabaza este en su punto. Probablemente cuatro a seis semanas.',
      NULL,
      NULL,
      4,
      DATE '2026-04-15',
      NULL,
      NULL,
      NULL,
      NULL,
      'Borrador inicial, esperando confirmar el angulo de la foto. Puede que la imagen final sea solo del cordero desarmandose, sin la calabaza, segun como salga la sesion.'
    ),
    (
      'Patente Bistro',
      DATE '2026-04-01',
      'platos signature de la temporada',
      'descartada',
      'REEL',
      'Pediles tu helado de chocolate por delivery',
      'Idea original: reel promocional anunciando que el helado de chocolate del bistro se puede pedir por delivery los fines de semana.',
      NULL,
      NULL,
      NULL,
      NULL,
      DATE '2026-04-17',
      NULL,
      NULL,
      NULL,
      NULL,
      'Descartado por dos razones: el helado sale de carta (input REEMPLAZAR de Lara), y ademas el angulo "pedi por delivery" choca con el posicionamiento del bistro segun lineamiento. Reemplazar la pieza por la del postre nuevo (tarta de pera asada con caramelo de miso) en proximo periodo.'
    ),
    (
      'Patente Bistro',
      DATE '2026-04-01',
      'maridajes y vinos naturales argentinos',
      'lista_interna',
      'POST',
      'Sebastian de Cantalapiedra: el productor invitado del 18/4',
      'Pieza retrato del productor invitado a la cena maridaje. Texto humano, foto de Sebastian en la bodega (ya nos la pasaron). Adaptar a stories en formato secuencial mostrando Sebastian, la bodega, los vinos elegidos.',
      'una sola pagina

Sebastian Bonomi hace vinos naturales en Vista Flores, Mendoza, hace 11 anos. Su bodega se llama Cantalapiedra y es chica: 4 hectareas, vinificacion en cemento y vasija de barro, sin filtrar, sin sulfitos agregados. Trabaja casi todo el ano solo, con su mujer y un ayudante en cosecha.

Cuando lo conocimos hace tres anos, Manuel volvio a Buenos Aires con cuatro botellas y una idea: en algun momento los traemos para una cena. Esa cena es el 18 de abril.

Sebastian va a estar en cada paso explicando el vino que se sirve y respondiendo preguntas. Es la primera vez que viene a un evento asi en CABA.

Si te interesan los vinos naturales argentinos hechos por gente que vive del campo, esta cena la pensamos para vos.

16 cubiertos. Reservas por WhatsApp.',
      'Sebastian Bonomi hace vinos naturales en Mendoza hace 11 anos. El sabado 18 de abril viene al bistro a presentar cuatro de ellos en una cena de 16 cubiertos. Lo conocimos hace tres anos y siempre quisimos hacer esto.',
      'Story 1: foto de Sebastian en la bodega (lo presentamos)|Story 2: las 4 hectareas de Cantalapiedra y su forma de trabajar|Story 3: los 4 vinos que vienen a la cena|Story 4: el dato de la cena (sabado 18/4, 16 cubiertos, reservas WhatsApp)|Story 5: cierre (es la primera vez que viene a un evento asi en CABA)',
      5,
      DATE '2026-04-13',
      NULL,
      NULL,
      NULL,
      NULL,
      'Lista para revision con Manuel y Lara. Las stories siguen al post pero con foto cambiando para cada frame. Coordinar con Sebastian que reposte cuando salga.'
    )
) AS seed(
  nombre_cliente,
  fecha_periodo,
  tema,
  estado_pieza,
  tipo_pieza,
  titulo_trabajo,
  brief_indicaciones,
  draft,
  caption,
  historias,
  orden_calendario,
  fecha_planificada,
  feedback_cliente,
  fecha_feedback_cliente,
  fecha_publicacion,
  resultado_publicacion,
  notas_internas
)
JOIN cliente c ON c.nombre = seed.nombre_cliente
JOIN plan_comercial pc ON pc.id_cliente = c.id_cliente AND pc.activo = TRUE
JOIN periodo_editorial pe ON pe.id_plan_comercial = pc.id_plan_comercial AND pe.fecha_inicio = seed.fecha_periodo
JOIN estado_pieza epx ON epx.estado = seed.estado_pieza
LEFT JOIN tema t ON t.tema = seed.tema AND (t.id_rubro = c.id_rubro OR t.id_rubro IS NULL)
WHERE NOT EXISTS (
  SELECT 1
  FROM pieza_contenido p
  WHERE p.id_periodo = pe.id_periodo
    AND p.titulo_trabajo = seed.titulo_trabajo
);

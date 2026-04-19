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

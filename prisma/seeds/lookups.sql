INSERT INTO estado_periodo (estado)
VALUES
  ('borrador'),
  ('generado'),
  ('en_revision'),
  ('cerrado')
ON CONFLICT (estado) DO NOTHING;

INSERT INTO estado_pieza (estado)
VALUES
  ('draft'),
  ('lista_interna'),
  ('enviada_cliente'),
  ('con_cambios'),
  ('aprobada'),
  ('publicada'),
  ('descartada'),
  ('reprogramada')
ON CONFLICT (estado) DO NOTHING;

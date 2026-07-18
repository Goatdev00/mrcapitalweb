-- ============================================================================
-- MR CAPITAL — Seed: universidades de Bogotá
-- Coordenadas aproximadas de la sede principal (fuente: OpenStreetMap).
-- Se usan para el filtro "cerca de mi universidad" (radio haversine),
-- donde una precisión de ~100 m es más que suficiente.
-- ============================================================================

insert into public.universities (name, short_name, lat, lng) values
  ('Universidad Nacional de Colombia',            'UNAL',          4.6363, -74.0830),
  ('Universidad de los Andes',                    'Uniandes',      4.6014, -74.0661),
  ('Pontificia Universidad Javeriana',            'Javeriana',     4.6285, -74.0647),
  ('Universidad Externado de Colombia',           'Externado',     4.5930, -74.0672),
  ('Universidad del Rosario',                     'Rosario',       4.6013, -74.0735),
  ('Universidad Distrital Francisco José de Caldas', 'Distrital',  4.6283, -74.0656),
  ('Universidad de La Salle',                     'La Salle',      4.5966, -74.0703),
  ('Universidad Sergio Arboleda',                 'Sergio Arboleda', 4.6577, -74.0563),
  ('Universidad Central',                         'UCentral',      4.6046, -74.0666),
  ('Universidad Jorge Tadeo Lozano',              'Utadeo',        4.6069, -74.0679),
  ('Politécnico Grancolombiano',                  'Poli',          4.6416, -74.0549),
  ('Fundación Universitaria Konrad Lorenz',       'Konrad Lorenz', 4.6465, -74.0620),
  ('Universidad Santo Tomás',                     'USTA',          4.6392, -74.0632),
  ('Universidad Libre',                           'Unilibre',      4.5936, -74.0757),
  ('Universidad EAN',                             'EAN',           4.6636, -74.0562),
  ('Universidad Piloto de Colombia',              'Unipiloto',     4.6330, -74.0650),
  ('Universidad Católica de Colombia',            'UCatólica',     4.6337, -74.0669),
  ('Universidad Militar Nueva Granada',           'UMNG',          4.6837, -74.0450),
  ('Corporación Universitaria Minuto de Dios',    'Uniminuto',     4.7014, -74.0916)
on conflict (name) do nothing;

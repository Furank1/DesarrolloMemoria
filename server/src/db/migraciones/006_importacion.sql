-- Importación de imágenes (HU-23, HU-24).

-- Si el modelo elegido admite imágenes, según el catálogo del proveedor al guardarlo
-- (1 sí, 0 no, NULL si el proveedor no lo informa). Permite advertirlo antes de importar.
ALTER TABLE usuario ADD COLUMN ia_modelo_imagenes INTEGER;

-- Trazabilidad de cada conversión, como en la retroalimentación. No se guarda la imagen ni
-- el diagrama: el borrador solo existe en el editor hasta que el docente lo confirma.
-- codigo es NULL si la conversión resultó; si falló, el motivo.
CREATE TABLE importacion (
  id               INTEGER PRIMARY KEY,
  ejercicio_id     INTEGER REFERENCES ejercicio(id) ON DELETE SET NULL,
  proveedor        TEXT NOT NULL,
  modelo           TEXT NOT NULL,
  modelo_respuesta TEXT,
  version_prompt   TEXT NOT NULL,
  codigo           TEXT,
  formato          TEXT NOT NULL,
  bytes            INTEGER NOT NULL,
  elementos        INTEGER,
  omitidos         INTEGER,
  duracion_ms      INTEGER,
  tokens_entrada   INTEGER,
  tokens_salida    INTEGER,
  creado_en        TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_importacion_ejercicio ON importacion(ejercicio_id);

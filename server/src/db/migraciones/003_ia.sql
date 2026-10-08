-- Acceso a IA (HU-18) y retroalimentación (HU-19 a HU-22).

-- Cuándo se comprobó por última vez que la clave funciona, y cuándo se cambió el acceso.
ALTER TABLE usuario ADD COLUMN ia_verificado_en TEXT;
ALTER TABLE usuario ADD COLUMN ia_actualizado_en TEXT;

-- Trazabilidad de cada retroalimentación, pensada para el experimento:
-- contenido_json guarda el resumen y las observaciones ya validadas (texto queda con el resumen),
-- modelo_respuesta el modelo que de verdad respondió, version_prompt la versión de las instrucciones,
-- huella_ejercicio un hash del minimundo y la referencia (el docente puede editarlos después).
ALTER TABLE retroalimentacion ADD COLUMN contenido_json TEXT;
ALTER TABLE retroalimentacion ADD COLUMN modelo_respuesta TEXT;
ALTER TABLE retroalimentacion ADD COLUMN version_prompt TEXT;
ALTER TABLE retroalimentacion ADD COLUMN huella_ejercicio TEXT;
ALTER TABLE retroalimentacion ADD COLUMN duracion_ms INTEGER;
ALTER TABLE retroalimentacion ADD COLUMN tokens_entrada INTEGER;
ALTER TABLE retroalimentacion ADD COLUMN tokens_salida INTEGER;

-- Intentos fallidos, sin contenido: solo el motivo. Un fallo no altera la solución (HU-22).
CREATE TABLE retroalimentacion_intento (
  id           INTEGER PRIMARY KEY,
  diagrama_id  INTEGER NOT NULL REFERENCES diagrama(id) ON DELETE CASCADE,
  proveedor    TEXT,
  modelo       TEXT,
  codigo       TEXT NOT NULL,
  creado_en    TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_retro_intento_diagrama ON retroalimentacion_intento(diagrama_id);

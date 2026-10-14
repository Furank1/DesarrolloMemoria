-- Trazabilidad del experimento (HU-19 a HU-22), segunda parte.

-- Si la respuesta del modelo se cortó por el límite de tokens (1) o no (0).
ALTER TABLE retroalimentacion ADD COLUMN cortada INTEGER;
-- Observaciones descartadas por nombrar elementos que solo están en la
-- referencia. También queda en contenido_json, pero aquí se consulta con SQL directo.
ALTER TABLE retroalimentacion ADD COLUMN descartadas INTEGER;

-- Con qué versión del prompt y tras cuánto tiempo falló cada intento, para
-- atribuir los fallos a una versión de las instrucciones.
ALTER TABLE retroalimentacion_intento ADD COLUMN version_prompt TEXT;
ALTER TABLE retroalimentacion_intento ADD COLUMN duracion_ms INTEGER;

-- HU-05. Registro de las cuentas de estudiante eliminadas. La fila de usuario
-- se borra junto con sus diagramas, retroalimentaciones y pertenencias; aquí
-- queda constancia de quién era y cuándo se eliminó.

CREATE TABLE cuenta_eliminada (
  id            INTEGER PRIMARY KEY,
  -- Id original, sin clave foránea: la fila de usuario ya no existe.
  usuario_id    INTEGER NOT NULL,
  nombre        TEXT    NOT NULL,
  correo        TEXT    NOT NULL,
  registrado_en TEXT    NOT NULL,
  eliminado_en  TEXT    NOT NULL DEFAULT (datetime('now'))
);

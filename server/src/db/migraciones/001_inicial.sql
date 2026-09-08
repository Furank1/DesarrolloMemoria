-- Esquema inicial. Corresponde al modelo de datos de la memoria más las
-- extensiones acordadas: grupos, ruta de aprendizaje y acceso a IA por usuario.
-- La progresión de un estudiante no tiene tabla propia: se deriva de los
-- diagramas marcados como terminados frente a los ejercicios de cada nivel.

CREATE TABLE usuario (
  id                INTEGER PRIMARY KEY,
  nombre            TEXT    NOT NULL,
  correo            TEXT    NOT NULL UNIQUE COLLATE NOCASE,
  contrasena_hash   TEXT    NOT NULL,
  rol               TEXT    NOT NULL CHECK (rol IN ('estudiante', 'docente')),
  estado            TEXT    NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'desactivada')),
  -- Acceso a IA (HU-18). La clave se guarda cifrada con AES-256-GCM; el sufijo
  -- son sus últimos caracteres, para que el usuario reconozca cuál cargó.
  ia_proveedor      TEXT,
  ia_modelo         TEXT,
  ia_clave_cifrada  TEXT,
  ia_clave_sufijo   TEXT,
  creado_en         TEXT    NOT NULL DEFAULT (datetime('now')),
  desactivado_en    TEXT
);

CREATE TABLE token_recuperacion (
  id          INTEGER PRIMARY KEY,
  usuario_id  INTEGER NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  token_hash  TEXT    NOT NULL UNIQUE,
  expira_en   TEXT    NOT NULL,
  usado_en    TEXT,
  creado_en   TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_token_recuperacion_usuario ON token_recuperacion(usuario_id);

CREATE TABLE ejercicio (
  id              INTEGER PRIMARY KEY,
  titulo          TEXT    NOT NULL,
  minimundo       TEXT    NOT NULL DEFAULT '',
  dificultad      TEXT    CHECK (dificultad IN ('basico', 'intermedio', 'avanzado')),
  referencia_json TEXT,
  estado          TEXT    NOT NULL DEFAULT 'borrador' CHECK (estado IN ('borrador', 'publicado')),
  creado_en       TEXT    NOT NULL DEFAULT (datetime('now')),
  actualizado_en  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Un diagrama es la solución de un estudiante a un ejercicio, o un diagrama de
-- práctica libre cuando ejercicio_id es NULL.
CREATE TABLE diagrama (
  id             INTEGER PRIMARY KEY,
  usuario_id     INTEGER NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  ejercicio_id   INTEGER REFERENCES ejercicio(id) ON DELETE CASCADE,
  titulo         TEXT,
  enunciado      TEXT,
  contenido_json TEXT    NOT NULL DEFAULT '{"nodos":[],"aristas":[]}',
  terminado_en   TEXT,
  creado_en      TEXT    NOT NULL DEFAULT (datetime('now')),
  actualizado_en TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (usuario_id, ejercicio_id)
);
CREATE INDEX idx_diagrama_usuario ON diagrama(usuario_id);

CREATE TABLE retroalimentacion (
  id               INTEGER PRIMARY KEY,
  diagrama_id      INTEGER NOT NULL REFERENCES diagrama(id) ON DELETE CASCADE,
  instantanea_json TEXT    NOT NULL,
  texto            TEXT    NOT NULL,
  proveedor        TEXT    NOT NULL,
  modelo           TEXT    NOT NULL,
  creado_en        TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_retro_diagrama ON retroalimentacion(diagrama_id);

CREATE TABLE grupo (
  id          INTEGER PRIMARY KEY,
  nombre      TEXT NOT NULL,
  descripcion TEXT,
  creado_en   TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE pertenencia (
  grupo_id    INTEGER NOT NULL REFERENCES grupo(id) ON DELETE CASCADE,
  usuario_id  INTEGER NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  agregado_en TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (grupo_id, usuario_id)
);

-- Ruta de aprendizaje: qué ejercicios tiene un grupo, en qué nivel y en qué orden.
CREATE TABLE grupo_ejercicio (
  grupo_id     INTEGER NOT NULL REFERENCES grupo(id) ON DELETE CASCADE,
  ejercicio_id INTEGER NOT NULL REFERENCES ejercicio(id) ON DELETE CASCADE,
  nivel        TEXT    NOT NULL CHECK (nivel IN ('basico', 'intermedio', 'avanzado')),
  orden        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (grupo_id, ejercicio_id)
);

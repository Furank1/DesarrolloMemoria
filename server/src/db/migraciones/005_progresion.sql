-- Progresión por niveles (HU-16). Un nivel desbloqueado no vuelve a
-- bloquearse aunque el estudiante desmarque un ejercicio o el docente agregue
-- otro a un nivel ya completo, así que el desbloqueo se registra al ocurrir.
-- Lo demás de la progresión se sigue derivando de las marcas de terminado.
CREATE TABLE nivel_desbloqueado (
  grupo_id        INTEGER NOT NULL REFERENCES grupo(id) ON DELETE CASCADE,
  usuario_id      INTEGER NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
  nivel           TEXT    NOT NULL CHECK (nivel IN ('basico', 'intermedio', 'avanzado')),
  desbloqueado_en TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (grupo_id, usuario_id, nivel)
);
CREATE INDEX idx_nivel_desbloqueado_usuario ON nivel_desbloqueado(usuario_id);

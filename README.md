# Plataforma DER

Plataforma web para el modelado de diagramas entidad-relación en notación de Chen, con retroalimentación generada por modelos de lenguaje. Memoria de titulación, Universidad de Talca.

## Estructura

```
shared/   Tipos y esquemas de validación (Zod) compartidos entre cliente y servidor
server/   API con Express, SQLite (better-sqlite3), JWT y bcrypt
client/   Aplicación React con Vite, React Router, Zustand, React Flow y Tailwind
```

## Requisitos

Node.js 20 o superior y npm 10.

## Puesta en marcha

```bash
npm install
cp server/.env.example server/.env   # y ajustar los valores
npm run dev
```

Los tres comandos se ejecutan **en la raíz del proyecto**, no dentro de `client/` ni de `server/`. Ahí `npm run dev` levanta solo esa mitad: si se ejecuta dentro de `client/` arranca Vite sin la API, y cualquier petición falla con un error de conexión.

El servidor queda en `http://localhost:3000` y el cliente en `http://localhost:5173`. En el primer arranque el servidor crea la base de datos en `server/data/plataforma.db`, aplica las migraciones y crea la cuenta única de docente con los datos del archivo `.env`.

## Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Levanta servidor y cliente a la vez |
| `npm test` | Ejecuta las pruebas de servidor y cliente con Vitest |
| `npm run typecheck` | Comprueba tipos en los tres paquetes |
| `npm run db:migrar` | Aplica las migraciones pendientes sin levantar el servidor |

## Roles

Dos roles: estudiante y docente. Existe una sola cuenta de docente, creada en la puesta en marcha; nunca se crea desde la aplicación. El registro público crea siempre cuentas de estudiante.

## Estado del desarrollo

Iteración 1 (7 al 11 de septiembre de 2026): registro (HU-01), sesión (HU-02) y shell de la aplicación por rol. El resto de las vistas existe como marcador de posición, siguiendo el flujo de navegación definido en la memoria.

Iteración 2 (14 al 25 de septiembre de 2026), cerrada:

- Recuperación de contraseña (HU-03). El enlace es de un solo uso y vence a los `RECUPERACION_MINUTOS` (60 por defecto). Por ahora el correo no se envía: el mensaje con el enlace se imprime en la consola del servidor. El envío real se incorpora en el despliegue, reemplazando `server/src/correo.ts`.
- Perfil (HU-04): editar nombre, correo y contraseña. Cambiar el correo o la contraseña exige la contraseña actual; el rol no se puede cambiar.
- Cuentas de estudiante (HU-05): listado con búsqueda y filtro por estado, grupos de cada cuenta, desactivar, reactivar y eliminar. La eliminación borra en cascada diagramas, retroalimentaciones y pertenencias, y deja una constancia en la tabla `cuenta_eliminada` (migración `002`).
- Diagramador en notación de Chen (HU-06), en `client/src/diagramador/`: entidades fuertes y débiles; relaciones simples e identificadoras de cualquier grado, incluidas las recursivas con roles; atributos simples, clave, clave parcial, multivaluados, derivados y compuestos; participación (línea doble) y cardinalidad (1, N, M) en notación clásica. Las reglas de conexión y el esquema del documento están en `shared/src/diagrama.ts`. Todavía no se guarda (HU-09).

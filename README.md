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

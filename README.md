# @techspikes/fastify-kysely

[![Node.js CI](https://github.com/techspikes/fastify-kysely/actions/workflows/ci.yml/badge.svg)](https://github.com/techspikes/fastify-kysely/actions/workflows/ci.yml)
[![Coverage](https://codecov.io/gh/techspikes/fastify-kysely/branch/main/graph/badge.svg)](https://app.codecov.io/gh/techspikes/fastify-kysely)
[![neostandard javascript style](https://img.shields.io/badge/code_style-neostandard-brightgreen?style=flat)](https://github.com/neostandard/neostandard)
[![npm version](https://img.shields.io/npm/v/%40techspikes/fastify-kysely?style=flat)](https://www.npmjs.com/package/@techspikes/fastify-kysely)

A Fastify plugin for using Kysely in route handlers and hooks. It manages the
database lifecycle so application code can focus on queries.

## Install

```sh
npm i @techspikes/fastify-kysely
```

Install Kysely, Fastify, and the driver for your database as well. The example
below uses PGlite, an embedded PostgreSQL-compatible database.

```sh
npm i fastify@^5.12.10 kysely@^0.29.7 @electric-sql/pglite
```

### Compatibility

For production, use a Fastify release that includes the latest security fixes.
The install example uses `^5.12.10` to include the
[HTTP/2 security fix](https://github.com/fastify/fastify/security/advisories/GHSA-7qrp-hgc9-5878).

| Plugin version     | Fastify version | Kysely version |
| ------------------ | --------------- | -------------- |
| `2.0.0`            | `^5.0.0`        | `^0.29.7`      |
| `1.0.3` to `1.0.4` | `^5.12.9`       | `^0.29.7`      |
| `1.0.1` to `1.0.2` | `^5.8.5`        | `^0.29.0`      |

## Usage

Choose one of the following registration forms. The plugin rejects mixed or
incomplete configurations before creating the database.

### Dialect

Pass a Kysely dialect to let the plugin create the database on startup and
destroy it on shutdown. This form also accepts Kysely's `plugins` and `log`
options.

```js
import { PGlite } from '@electric-sql/pglite'
import { PGliteDialect } from 'kysely'
import Fastify from 'fastify'
import fastifyKysely from '@techspikes/fastify-kysely'

const app = Fastify()

await app.register(fastifyKysely, {
  dialect: new PGliteDialect({
    pglite: new PGlite(),
  }),
})
```

### Lifecycle

Pass `createDb` and `destroyDb` to manage how the database is created and
disposed of. Configure Kysely options such as `plugins` and `log` inside
`createDb`.

```js
import { PGlite } from '@electric-sql/pglite'
import { Kysely, PGliteDialect } from 'kysely'
import Fastify from 'fastify'
import fastifyKysely from '@techspikes/fastify-kysely'

const app = Fastify()

await app.register(fastifyKysely, {
  createDb: () => new Kysely({
    dialect: new PGliteDialect({
      pglite: new PGlite(),
    }),
  }),
  destroyDb: (db) => db.destroy(),
})
```

Both callbacks can be synchronous or asynchronous. Fastify waits for
`createDb()` during startup and passes the returned instance to
`destroyDb(db)` during shutdown, waiting for it to finish. If `createDb()`
fails, the callback is responsible for cleaning up any resources it allocated.
If a later plugin fails to start after the database plugin has registered its
shutdown hook, call `app.close()` to run that hook.

### Query the database

With either form, use `app.db` after registration or `request.server.db`
inside a route handler. Add this route to either example.

```js
app.get('/health', async (request) => {
  return request.server.db
    .selectNoFrom((eb) => eb.lit(1).as('ok'))
    .executeTakeFirstOrThrow()
})

await app.listen({ port: 3000 })
```

Both registration forms expose `app.db` and `request.server.db` by default.
Set `decorateRequest: true` to also expose `request.db` for existing handlers.
TypeScript declares `request.db` as optional because it depends on this setting.

A scope and its descendants share the same Kysely instance. If the registration
scope already has or inherits an instance `db` decorator, startup fails with
`FST_ERR_DEC_ALREADY_PRESENT` before creating a database. With
request decoration enabled, an existing or inherited request `db` decorator
causes the same startup error.

### Enable auditing with a production preload

Use [@techspikes/attach](https://github.com/techspikes/attach) to register DB
lifecycle callbacks in a Node.js preload.

```js
// local-db.mjs
import { register } from '@techspikes/attach'
import { PGlite } from '@electric-sql/pglite'
import { Kysely, PGliteDialect } from 'kysely'

register('database', {
  createDb: () => new Kysely({
    dialect: new PGliteDialect({ pglite: new PGlite() }),
  }),
  destroyDb: (db) => db.destroy(),
})
```

The production preload assumes one Fastify app and uses PostgreSQL with the
`pg` driver. Install [@techspikes/kysely-audit](https://github.com/techspikes/kysely-audit)
and follow its Node.js and Kysely version requirements.

```js
// production-db.mjs
import { register } from '@techspikes/attach'
import { Kysely, PostgresDialect } from 'kysely'
import { createAudit } from '@techspikes/kysely-audit'
import pg from 'pg'

const audit = createAudit({
  tables: [{ table: 'items', key: 'id', keyType: 'integer' }],
})

register('database', {
  createDb: () => new Kysely({
    dialect: audit.wrapDialect(new PostgresDialect({
      pool: new pg.Pool({ connectionString: process.env.DATABASE_URL }),
    })),
  }),
  async destroyDb (db) {
    try {
      await db.destroy()
    } finally {
      await audit.close()
    }
  },
})
```

The application uses the same key in both environments.

```js
// app.mjs
import { use } from '@techspikes/attach'
import Fastify from 'fastify'
import fastifyKysely from '@techspikes/fastify-kysely'

const app = Fastify()

await app.register(fastifyKysely, use('database'))

// Register routes here. They can use request.server.db.
await app.listen({ port: 3000 })

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await app.close()
  })
}
```

```sh
node --import ./local-db.mjs ./app.mjs
node --import ./production-db.mjs ./app.mjs
```

## Exports

The default export is the Fastify plugin.

```js
import fastifyKysely from '@techspikes/fastify-kysely'
```

TypeScript users can also import the option and schema extension types.

```ts
import type { FastifyKyselyOptions, KyselyDatabase } from '@techspikes/fastify-kysely'
```

## TypeScript

The package includes TypeScript declarations. Extend `KyselyDatabase` to
describe your schema.

```ts
import '@techspikes/fastify-kysely'

declare module '@techspikes/fastify-kysely' {
  interface KyselyDatabase {
    items: {
      name: string
      price: number
    }
  }
}
```

After augmentation, `fastify.db` and `request.server.db` are typed as
`Kysely<KyselyDatabase>`. If you provide `createDb()`, its returned instance
must match the augmented schema. To type the registry key in the preload
example, augment the attach `PreloadRegistry` with
`database: FastifyKyselyOptions`.

```ts
fastify.get('/items/:name', async (request) => {
  return request.server.db
    .selectFrom('items')
    .select(['name', 'price'])
    .where('name', '=', request.params.name)
    .executeTakeFirst()
})
```

## Development

```sh
npm run lint
npm test
```

## License

Licensed under [MIT](./LICENSE).

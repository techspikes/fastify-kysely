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

### Compatibility

| Plugin version | Fastify version | Kysely version |
| -------------- | --------------- | -------------- |
| `^2.0.0` | `^5.0.0` | `^0.29.0` |
| `^1.0.0` | [Varies by release](https://github.com/techspikes/fastify-kysely/blob/v1.x/README.md) | [Varies by release](https://github.com/techspikes/fastify-kysely/blob/v1.x/README.md) |

In v2, the database is exposed on the Fastify instance by default. For upgrade
steps, see [Migrate from v1 to v2](#migrate-from-v1-to-v2).

## Usage

Run the [basic example](examples/basic.mjs) from the repository root. It uses
an in-memory PGlite database.

```sh
npm install
(cd examples && node basic.mjs)
```

In another terminal, run `curl http://127.0.0.1:3000/health` to get `{"ok":1}`.
Press `Ctrl+C` in the server terminal to stop it.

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

Both callbacks can be synchronous or asynchronous. The plugin awaits
`createDb()` during startup. On shutdown, it passes the returned instance to
`destroyDb(db)` and waits for cleanup to finish. If `createDb()` fails, the
callback is responsible for cleaning up any resources it allocated.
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

A scope and its descendants share the same Kysely instance. If the registration
scope already has or inherits an instance `db` decorator, startup fails with
`FST_ERR_DEC_ALREADY_PRESENT` before creating a database.

## Switch databases by environment

The following example shows how to run the same Fastify app with PGlite for
local development and PostgreSQL for production.

Start `app.mjs` with the `local-db.mjs` preload locally or the
`production-db.mjs` preload in production. Both files register the database
configuration under the `database` key that `app.mjs` reads.

Before trying this example, install [@techspikes/attach](https://github.com/techspikes/attach).

For local development, install `@electric-sql/pglite` and save the following
preload as `local-db.mjs`.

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

For production, install `pg` and save the following preload as
`production-db.mjs`. Set `DATABASE_URL` to the PostgreSQL connection string.

```js
// production-db.mjs
import { register } from '@techspikes/attach'
import { Kysely, PostgresDialect } from 'kysely'
import pg from 'pg'

register('database', {
  createDb: () => new Kysely({
    dialect: new PostgresDialect({
      pool: new pg.Pool({ connectionString: process.env.DATABASE_URL }),
    }),
  }),
  destroyDb: (db) => db.destroy(),
})
```

Save the following code as `app.mjs`. It uses `use('database')` to read the
configuration registered by whichever preload you choose.

```js
// app.mjs
import { use } from '@techspikes/attach'
import Fastify from 'fastify'
import fastifyKysely from '@techspikes/fastify-kysely'

const app = Fastify()

await app.register(fastifyKysely, use('database'))

app.get('/health', async (request) => {
  return request.server.db
    .selectNoFrom((eb) => eb.lit(1).as('ok'))
    .executeTakeFirstOrThrow()
})

await app.listen({ port: 3000 })

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, async () => {
    await app.close()
  })
}
```

Choose the command for your environment. The `--import` flag loads the
corresponding database configuration before `app.mjs` starts.

```sh
node --import ./local-db.mjs ./app.mjs
node --import ./production-db.mjs ./app.mjs
```

In another terminal, request `/health`. The app returns `{"ok":1}` when the
query succeeds.

```sh
curl http://localhost:3000/health
```

## Enable auditing with a preload

The following example shows how to audit Kysely queries that read from selected
PostgreSQL tables.

Start the same `app.mjs` with `audited-db.mjs` in place of `production-db.mjs`.
The preload creates an audit instance for one Fastify app and closes it on
shutdown.

Before trying this example, install
[@techspikes/kysely-audit](https://github.com/techspikes/kysely-audit) and check
its Node.js and Kysely version requirements.

```js
// audited-db.mjs
import { register } from '@techspikes/attach'
import { createAudit } from '@techspikes/kysely-audit'
import { Kysely, PostgresDialect } from 'kysely'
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

To check the audit log, use a PostgreSQL database with a populated `items`
table and an integer `id` primary key. Add this route to `app.mjs` before
`app.listen()`.

```js
app.get('/items', async (request) => {
  return request.server.db.selectFrom('items').select('id').limit(1).execute()
})
```

Start the app with the auditing preload.

```sh
node --import ./audited-db.mjs ./app.mjs
```

In another terminal, request `/items` to run a query against the audited table.

```sh
curl http://localhost:3000/items
```

Press Ctrl+C in the app's terminal to shut it down and flush any pending audit
entries. Look for an entry for `items` in that terminal.

## Exports

The default export is the Fastify plugin.

```js
import fastifyKysely from '@techspikes/fastify-kysely'
```

## Migrate from v1 to v2

Upgrade the plugin and check your Fastify and Kysely versions against the
[compatibility table](#compatibility).

```sh
npm i @techspikes/fastify-kysely@^2
```

In v1, the plugin exposed the database as `request.db` by default. In v2,
update your route handlers and hooks as shown below to use the database
exposed on the Fastify instance.

```diff
- const db = request.db
+ const db = request.server.db
```

To keep existing handlers using `request.db` during migration, add
`decorateRequest: true` to your registration options.

```js
await app.register(fastifyKysely, { dialect, decorateRequest: true })
```

Your existing [dialect options](#dialect) work with v2. For custom database
initialization and cleanup, use the [lifecycle options](#lifecycle).

If the registration scope already has or inherits a Fastify instance `db`
decorator, rename or remove that decorator before upgrading. With
`decorateRequest: true`, the same applies to a request `db` decorator.
Either collision causes startup to fail with `FST_ERR_DEC_ALREADY_PRESENT`
before the plugin creates the database.

## TypeScript

To get table and column autocomplete and type checking in queries through
`app.db` or `request.server.db`, extend `KyselyDatabase` with your schema.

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

The following route uses `request.server.db` to look up an item by name.
TypeScript checks the `items` table and its `name` and `price` columns against
the schema above.

```ts
app.get<{ Params: { name: string } }>('/items/:name', async (request) => {
  return request.server.db
    .selectFrom('items')
    .select(['name', 'price'])
    .where('name', '=', request.params.name)
    .executeTakeFirst()
})
```

If you register the plugin with the lifecycle options, use
`Kysely<KyselyDatabase>` for the instance returned by `createDb()` and
`FastifyKyselyOptions` for the registration options. See [Lifecycle](#lifecycle).

```ts
import { PGlite } from '@electric-sql/pglite'
import { Kysely, PGliteDialect } from 'kysely'
import type { FastifyKyselyOptions, KyselyDatabase } from '@techspikes/fastify-kysely'

const options: FastifyKyselyOptions = {
  createDb: () => new Kysely<KyselyDatabase>({
    dialect: new PGliteDialect({ pglite: new PGlite() }),
  }),
  destroyDb: (db) => db.destroy(),
}
```

### Migrating from v1 to v2

The plugin's type declarations mark `request.db` as optional by default.
In v2.1 and later, if you enable request decoration for all your routes with
`decorateRequest: true`, add the following declaration to use `request.db` as
`Kysely<KyselyDatabase>` without checking for `undefined`.

```ts
import '@techspikes/fastify-kysely'

declare module '@techspikes/fastify-kysely' {
  interface FastifyKyselyTypeConfig {
    declareRequestDb: true
  }
}
```

In v2, `FastifyKyselyOptions` is a union of the dialect and lifecycle options.
If an interface in your application extends `FastifyKyselyOptions`, use a type
intersection to combine the plugin options with your application's fields.

## Development

```sh
npm run lint
npm test
```

## License

Licensed under [MIT](./LICENSE).

# @techspikes/fastify-kysely

[![Node.js CI](https://github.com/techspikes/fastify-kysely/actions/workflows/ci.yml/badge.svg)](https://github.com/techspikes/fastify-kysely/actions/workflows/ci.yml)
[![Coverage](https://codecov.io/gh/techspikes/fastify-kysely/branch/main/graph/badge.svg)](https://app.codecov.io/gh/techspikes/fastify-kysely)
[![neostandard javascript style](https://img.shields.io/badge/code_style-neostandard-brightgreen?style=flat)](https://github.com/neostandard/neostandard)
[![npm v1 version](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fdata.jsdelivr.com%2Fv1%2Fpackages%2Fnpm%2F%40techspikes%2Ffastify-kysely%2Fresolved%3Fspecifier%3D1.x&query=%24.version&label=npm%20v1&prefix=v&style=flat)](https://www.npmjs.com/package/@techspikes/fastify-kysely?activeTab=versions)

A simple Fastify Kysely plugin that attaches a shared Kysely database instance
to every request as `request.db`.

It is intended for Fastify applications that use Kysely directly in route
handlers, hooks, or other request-scoped code without manually wiring the
database instance through each route.

## Install

```sh
npm i @techspikes/fastify-kysely@^1
```


### Compatibility

| Plugin version     | Fastify version | Kysely version |
| ------------------ | --------------- | -------------- |
| `1.0.3` to `1.0.4` | `^5.12.9`       | `^0.29.7`      |
| `1.0.1` to `1.0.2` | `^5.8.5`        | `^0.29.0`      |

If your application pins Fastify below 5.12.9 or Kysely below 0.29.7,
upgrade those dependencies before installing plugin version `1.0.3` or `1.0.4`.

## Usage

Import `@techspikes/fastify-kysely` and register it as any other plugin.

```js
import { PGlite } from '@electric-sql/pglite'
import { PGliteDialect } from 'kysely'
import Fastify from 'fastify'
import fastifyKysely from '@techspikes/fastify-kysely'

// Open an in-memory PostgreSQL database with PGlite.
const pglite = new PGlite()

// Create the Fastify server that will serve the item route.
const fastify = Fastify()

// Register the plugin so route handlers can query PGlite through request.db.
await fastify.register(fastifyKysely, {
  dialect: new PGliteDialect({
    pglite,
  }),
})

// Create the table and seed the in-memory database before accepting requests.
fastify.addHook('onReady', async () => {
  await pglite.exec(`
    create table items (name text primary key, price integer not null);
    insert into items (name, price) values ('apple', 100);
  `)
})

// Look up an item by name and return 404 if it does not exist.
fastify.get('/items/:name', async (request, reply) => {
  const item = await request.db
    .selectFrom('items')
    .select(['name', 'price'])
    .where('name', '=', request.params.name)
    .executeTakeFirst()

  if (!item) {
    return reply.code(404).send()
  }

  return item
})

await fastify.listen({ port: 3000 })
```

The plugin creates one Kysely instance when it is registered, assigns it to
`request.db` for every request, and destroys it when Fastify closes.

### Options

The plugin options are passed directly to `new Kysely(options)`.

* `dialect`: Kysely dialect such as `PostgresDialect`, `MysqlDialect`, `PGliteDialect` or
  `SqliteDialect`. Required.
* `plugins`: Optional Kysely plugins such as `CamelCasePlugin`.
* `log`: Optional Kysely query logging configuration.

```ts
import type { Dialect, KyselyConfig, KyselyPlugin } from 'kysely'

interface FastifyKyselyOptions {
  dialect: Dialect
  plugins?: KyselyPlugin[]
  log?: KyselyConfig['log']
}
```

## Runtime behavior

* Creates a single `Kysely` instance during plugin registration.
* Decorates each Fastify request with `request.db`.
* Reuses the same Kysely instance for all requests in the Fastify app.
* Calls `db.destroy()` from Fastify's `onClose` hook.
* Throws if the plugin is registered twice in the same encapsulation scope,
  because `request.db` is already decorated.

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

After augmentation, `request.db` is typed as `Kysely<KyselyDatabase>`.

```ts
fastify.get<{ Params: { name: string } }>('/items/:name', async (request) => {
  return request.db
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

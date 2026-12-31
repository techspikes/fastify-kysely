import Fastify, { type FastifyInstance, type FastifyPluginAsync, type FastifyRequest } from 'fastify'
import type { Dialect, Kysely } from 'kysely'
import { expect, test } from 'tstyche'
import fastifyKysely, {
  type FastifyKyselyOptions,
  type KyselyDatabase,
} from '@techspikes/fastify-kysely'

// Model an application that augments the plugin with its own schema.
declare module '@techspikes/fastify-kysely' {
  interface KyselyDatabase {
    items: { name: string }
  }
}

test('exports a Fastify plugin', () => {
  // Check the public export against Fastify's async plugin signature.
  expect(fastifyKysely).type.toBeAssignableTo<FastifyPluginAsync<FastifyKyselyOptions>>()
})

test('accepts a database lifecycle and requires the augmented schema', () => {
  const app = Fastify()

  // Model two databases with different columns on the same table.
  const compatible = {} as Kysely<{ items: { name: string } }>
  const incompatible = {} as Kysely<{ items: { id: number } }>

  const lifecycle = {
    createDb: async () => compatible,
    destroyDb: (db: Kysely<KyselyDatabase>) => db.destroy(),
  }

  expect(app.register).type.toBeCallableWith(fastifyKysely, lifecycle)
  expect(app.register).type.toBeCallableWith(fastifyKysely, { ...lifecycle, decorateRequest: true })

  // Reject a factory whose result does not match the application's schema.
  expect(app.register).type.not.toBeCallableWith(fastifyKysely, {
    ...lifecycle,
    createDb: () => incompatible,
  })

  // Both callbacks are required, and dialect-specific settings belong to the other mode.
  expect(app.register).type.not.toBeCallableWith(fastifyKysely, { createDb: lifecycle.createDb })
  expect(app.register).type.not.toBeCallableWith(fastifyKysely, { ...lifecycle, dialect: {} as Dialect })
  expect(app.register).type.not.toBeCallableWith(fastifyKysely, { ...lifecycle, log: [] })
  expect(app.register).type.not.toBeCallableWith(fastifyKysely, { ...lifecycle, plugins: [] })

  // The application can query a table from its schema through the instance decorator.
  expect(app.db.selectFrom).type.toBeCallableWith('items')
})

test('decorates FastifyInstance with db and optionally exposes it on requests', () => {
  // The instance and request access paths retain the augmented schema.
  expect<FastifyInstance['db']>().type.toBe<Kysely<KyselyDatabase>>()
  expect<FastifyRequest['server']['db']>().type.toBe<Kysely<KyselyDatabase>>()
  expect<FastifyRequest['db']>().type.toBe<Kysely<KyselyDatabase> | undefined>()

  // Build and execute a query through the decorated database.
  const db = {} as FastifyRequest['server']['db']
  const query = db.selectNoFrom((eb) => eb.lit(1).as('value'))
  expect(query.execute).type.toBeCallableWith()
})

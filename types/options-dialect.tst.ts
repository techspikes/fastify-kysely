import Fastify, { type FastifyInstance, type FastifyPluginAsync, type FastifyRequest } from 'fastify'
import type { Dialect, Kysely, KyselyPlugin } from 'kysely'
import { expect, test } from 'tstyche'
import fastifyKysely, {
  type FastifyKyselyOptions,
  type KyselyDatabase,
} from '@techspikes/fastify-kysely'

test('exports a Fastify plugin', () => {
  // Check the public export against Fastify's async plugin signature.
  expect(fastifyKysely).type.toBeAssignableTo<FastifyPluginAsync<FastifyKyselyOptions>>()
})

test('accepts a dialect and optional Kysely plugins', () => {
  // A dialect alone provides the configuration required for this registration mode.
  const options: FastifyKyselyOptions = { dialect: {} as Dialect }

  expect(options.plugins).type.toBe<KyselyPlugin[] | undefined>()
  expect(fastifyKysely).type.toBeCallableWith(Fastify(), options)

  // Existing handlers can opt in to request.db with the same dialect options.
  expect(Fastify().register).type.toBeCallableWith(fastifyKysely, {
    ...options,
    decorateRequest: true,
  })
})

test('decorates FastifyInstance with db and optionally exposes it on requests', () => {
  // Both instance access paths carry the database type. The request property depends on the opt-in flag.
  expect<FastifyInstance['db']>().type.toBe<Kysely<KyselyDatabase>>()
  expect<FastifyRequest['server']['db']>().type.toBe<Kysely<KyselyDatabase>>()
  expect<FastifyRequest['db']>().type.toBe<Kysely<KyselyDatabase> | undefined>()

  // Build and execute a query through the decorated database.
  const db = {} as FastifyRequest['server']['db']
  const query = db.selectNoFrom((eb) => eb.lit(1).as('value'))
  expect(query.execute).type.toBeCallableWith()
})

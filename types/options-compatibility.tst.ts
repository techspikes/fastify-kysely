import type { FastifyInstance, FastifyRequest } from 'fastify'
import type { Kysely } from 'kysely'
import { expect, test } from 'tstyche'
import type { KyselyDatabase } from '@techspikes/fastify-kysely'

declare module '@techspikes/fastify-kysely' {
  interface FastifyKyselyTypeConfig {
    declareRequestDb: true
  }

  interface KyselyDatabase {
    items: { name: string }
  }
}

test('requires request.db when the application opts in', () => {
  expect<FastifyRequest['db']>().type.toBe<Kysely<KyselyDatabase>>()
  expect<FastifyInstance['db']>().type.toBe<Kysely<KyselyDatabase>>()
  expect<FastifyRequest['db']['selectFrom']>().type.toBeCallableWith('items')
})

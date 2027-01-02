import { PGlite } from '@electric-sql/pglite'
import { PGliteDialect } from 'kysely'
import Fastify from 'fastify'
import fastifyKysely from '@techspikes/fastify-kysely'

const app = Fastify({ logger: true })

await app.register(fastifyKysely, {
  dialect: new PGliteDialect({ pglite: new PGlite() }),
})

app.get('/health', async (request) => {
  return request.server.db
    .selectNoFrom((eb) => eb.lit(1).as('ok'))
    .executeTakeFirstOrThrow()
})

try {
  await app.listen({ port: 3000 })
} catch (error) {
  app.log.error(error)
  process.exit(1)
}

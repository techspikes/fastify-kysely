import { errorCodes } from 'fastify'
import fp from 'fastify-plugin'
import { Kysely } from 'kysely'

function resolveLifecycle (options) {
  const { dialect, plugins, log, createDb, destroyDb } = options

  const isDialect = dialect !== undefined
  const isCallbacks = createDb !== undefined || destroyDb !== undefined

  if (isDialect && !isCallbacks) {
    return {
      createDb: () => new Kysely(options),
      destroyDb: (db) => db.destroy(),
    }
  } else if (isCallbacks && !isDialect) {
    if (typeof createDb !== 'function' || typeof destroyDb !== 'function') {
      throw new TypeError('Provide a dialect or both createDb and destroyDb functions')
    }

    if (plugins !== undefined || log !== undefined) {
      throw new TypeError('plugins and log cannot be specified with createDb and destroyDb')
    }

    return { createDb, destroyDb }
  } else {
    throw new TypeError('Provide either dialect or createDb and destroyDb')
  }
}

async function fastifyKyselyPlugin (fastify, options) {
  const { createDb, destroyDb } = resolveLifecycle(options)

  // Reject a db decorator that already exists in this scope or is inherited.
  if (fastify.hasDecorator('db')) {
    throw new errorCodes.FST_ERR_DEC_ALREADY_PRESENT('db')
  } else if (options.decorateRequest && fastify.hasRequestDecorator('db')) {
    throw new errorCodes.FST_ERR_DEC_ALREADY_PRESENT('db')
  }

  // Create one database during plugin startup and share it for this registration.
  const db = await createDb()

  // Expose the database on the Fastify instance by default.
  fastify.decorate('db', db)

  // Declare the request property for compatibility mode.
  if (options.decorateRequest) {
    fastify.decorateRequest('db')

    // Assign the shared instance to this request.
    fastify.addHook('onRequest', async (request) => {
      request.db = db
    })
  }

  // Dispose of the same database instance when Fastify shuts down.
  fastify.addHook('onClose', async () => {
    await destroyDb(db)
  })
}

const fastifyKysely = fp(fastifyKyselyPlugin, {
  fastify: '^5.0.0',
  name: 'techspikes/fastify-kysely',
})

export default fastifyKysely

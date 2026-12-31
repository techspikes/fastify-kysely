import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { Kysely, PGliteDialect } from 'kysely'
import Fastify from 'fastify'
import fastifyKysely from '../index.js'

// Use an isolated dialect for each registration.
function dialect () {
  return new PGliteDialect({ pglite: () => new PGlite() })
}

test('registers a dialect as an instance decorator inherited by child scopes', async (t) => {
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Register the default decorator and capture an encapsulated child scope.
  app.register(fastifyKysely, { dialect: dialect() })
  let childScope
  app.register(async (child) => {
    childScope = child
  })

  // Inspect Fastify's decorators after startup without issuing a request.
  await app.ready()
  assert.ok(app.hasDecorator('db'))
  assert.ok(app.db instanceof Kysely)
  assert.equal(childScope.db, app.db)
  assert.equal(app.hasRequestDecorator('db'), false)
})

test('registers both decorators when decorateRequest is enabled', async (t) => {
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Boot with the optional request decorator enabled.
  app.register(fastifyKysely, { dialect: dialect(), decorateRequest: true })
  await app.ready()

  // Check that registration adds both decorator names.
  assert.ok(app.hasDecorator('db'))
  assert.ok(app.hasRequestDecorator('db'))
})

test('registers app.db alongside an existing request.db when decorateRequest is false', async (t) => {
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Reserve request.db for another plugin and register only the instance decorator.
  app.decorateRequest('db', null)
  app.register(fastifyKysely, { dialect: dialect(), decorateRequest: false })

  // Both decorators can coexist without a registration error.
  await app.ready()
  assert.ok(app.db instanceof Kysely)
  assert.ok(app.hasRequestDecorator('db'))
})

test('rejects registration without a dialect or lifecycle callbacks', async (t) => {
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Boot without selecting either database configuration mode.
  app.register(fastifyKysely, {})

  // Reject the configuration before decorating the instance.
  await assert.rejects(app.ready(), { name: 'TypeError', message: 'Provide either dialect or createDb and destroyDb' })
  assert.equal(app.hasDecorator('db'), false)
})

test('rejects destroyDb when createDb is missing', async (t) => {
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Supply cleanup without a corresponding database factory.
  app.register(fastifyKysely, {
    destroyDb: (db) => db.destroy(),
  })

  // Reject the configuration before decorating the instance.
  await assert.rejects(app.ready(), { name: 'TypeError', message: 'Provide a dialect or both createDb and destroyDb functions' })
  assert.equal(app.hasDecorator('db'), false)
})

test('rejects createDb when destroyDb is missing', async (t) => {
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Supply a factory without a way for the plugin to dispose of its result.
  app.register(fastifyKysely, {
    createDb: () => new Kysely({ dialect: dialect() }),
  })

  // Reject the configuration before decorating the instance.
  await assert.rejects(app.ready(), { name: 'TypeError', message: 'Provide a dialect or both createDb and destroyDb functions' })
  assert.equal(app.hasDecorator('db'), false)
})

test('rejects createDb when it is not a function', async (t) => {
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Supply a boolean factory alongside a valid cleanup function.
  app.register(fastifyKysely, {
    createDb: true,
    destroyDb: (db) => db.destroy(),
  })

  // Reject the configuration before decorating the instance.
  await assert.rejects(app.ready(), { name: 'TypeError', message: 'Provide a dialect or both createDb and destroyDb functions' })
  assert.equal(app.hasDecorator('db'), false)
})

test('rejects destroyDb when it is not a function', async (t) => {
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Supply a valid factory alongside a boolean cleanup option.
  app.register(fastifyKysely, {
    createDb: () => new Kysely({ dialect: dialect() }),
    destroyDb: true,
  })

  // Reject the configuration before decorating the instance.
  await assert.rejects(app.ready(), { name: 'TypeError', message: 'Provide a dialect or both createDb and destroyDb functions' })
  assert.equal(app.hasDecorator('db'), false)
})

test('rejects combining a dialect with createDb', async (t) => {
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Mix the lifecycle factory with the dialect-based configuration.
  app.register(fastifyKysely, {
    dialect: dialect(),
    createDb: () => new Kysely({ dialect: dialect() }),
  })

  // Reject the configuration before decorating the instance.
  await assert.rejects(app.ready(), { name: 'TypeError', message: 'Provide either dialect or createDb and destroyDb' })
  assert.equal(app.hasDecorator('db'), false)
})

test('rejects combining a dialect with destroyDb', async (t) => {
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Mix the lifecycle cleanup callback with the dialect-based configuration.
  app.register(fastifyKysely, {
    dialect: dialect(),
    destroyDb: (db) => db.destroy(),
  })

  // Reject the configuration before decorating the instance.
  await assert.rejects(app.ready(), { name: 'TypeError', message: 'Provide either dialect or createDb and destroyDb' })
  assert.equal(app.hasDecorator('db'), false)
})

test('rejects plugins when lifecycle callbacks configure the database', async (t) => {
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Supply dialect-specific plugins with a complete callback configuration.
  app.register(fastifyKysely, {
    createDb: () => new Kysely({ dialect: dialect() }),
    destroyDb: (db) => db.destroy(),
    plugins: [],
  })

  // Reject the configuration before decorating the instance.
  await assert.rejects(app.ready(), { name: 'TypeError', message: 'plugins and log cannot be specified with createDb and destroyDb' })
  assert.equal(app.hasDecorator('db'), false)
})

test('rejects log when lifecycle callbacks configure the database', async (t) => {
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Supply dialect-specific logging with a complete callback configuration.
  app.register(fastifyKysely, {
    createDb: () => new Kysely({ dialect: dialect() }),
    destroyDb: (db) => db.destroy(),
    log: [],
  })

  // Reject the configuration before decorating the instance.
  await assert.rejects(app.ready(), { name: 'TypeError', message: 'plugins and log cannot be specified with createDb and destroyDb' })
  assert.equal(app.hasDecorator('db'), false)
})

test('rejects a local or inherited DB decorator before invoking the second factory', async (t) => {
  // Check collisions in the current scope and with a decorator inherited from a parent.
  for (const nested of [false, true]) {
    await t.test(nested ? 'inherited decorator' : 'same scope', async (t) => {
      // Close the app after the test even if an assertion fails.
      const app = Fastify()
      t.after(() => app.close())

      // Register the first database with its normal cleanup callback.
      app.register(fastifyKysely, {
        createDb: () => new Kysely({ dialect: dialect() }),
        destroyDb: (db) => db.destroy(),
      })

      // The second registration would create its own database if accepted.
      let duplicateDb
      const duplicate = {
        createDb () {
          duplicateDb = new Kysely({ dialect: dialect() })
          return duplicateDb
        },
        destroyDb: (db) => db.destroy(),
      }

      // Register the duplicate in the same scope or in a child scope.
      if (nested) {
        app.register(async (child) => {
          child.register(fastifyKysely, duplicate)
        })
      } else {
        app.register(fastifyKysely, duplicate)
      }

      // Startup rejects the duplicate before its factory can run.
      await assert.rejects(app.ready(), { code: 'FST_ERR_DEC_ALREADY_PRESENT' })
      assert.equal(duplicateDb, undefined)
    })
  }
})

test('rejects an existing request.db before calling createDb when decorateRequest is enabled', async (t) => {
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Reserve the request decorator without adding an instance decorator.
  app.decorateRequest('db', null)

  app.register(fastifyKysely, {
    decorateRequest: true,
    createDb: () => {},
    destroyDb: () => {},
  })

  // Reject the collision before the factory creates a database.
  await assert.rejects(app.ready(), { code: 'FST_ERR_DEC_ALREADY_PRESENT' })
  assert.equal(app.hasDecorator('db'), false)
})

test('rejects app.ready with the original createDb error', async (t) => {
  const app = Fastify()

  // Close the app after the test even if startup fails.
  t.after(() => app.close())

  // Register a factory that fails before the plugin can decorate the app.
  const error = new Error('creation failed')

  // Use a normal cleanup callback, which requires an actual database.
  app.register(fastifyKysely, {
    createDb: () => Promise.reject(error),
    destroyDb: (db) => db.destroy(),
  })

  // Startup reports the original error without exposing a database.
  await assert.rejects(app.ready(), error)
  assert.equal(app.hasDecorator('db'), false)
})

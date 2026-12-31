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

test('connects to PGlite', async (t) => {
  // Create a new Fastify app for the PGlite connection check.
  const app = Fastify({ logger: false })

  // Ensure Fastify closes and destroys the shared Kysely instance after the test.
  t.after(() => app.close())

  // Register the plugin with an isolated, in-memory PGlite database.
  await app.register(fastifyKysely, { dialect: dialect() })

  // A tiny health endpoint proves that request.server.db can execute a SQL query.
  app.get('/health', async (req) => {
    // Execute a simple query through the database attached to the request.
    return req.server.db
      .selectNoFrom((eb) => eb.val('1').as('one'))
      .executeTakeFirstOrThrow()
  })

  // Call the health endpoint through Fastify's HTTP injection API.
  const response = await app.inject({ method: 'GET', url: '/health' })

  // The endpoint should succeed and return the PGlite query result.
  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.json(), { one: '1' })
})

test('reads the same data from root and child routes and closes the DB on shutdown', async (t) => {
  // Start with a fresh Fastify scope for the root and child routes.
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Use the default instance decorator with the dialect form.
  app.register(fastifyKysely, { dialect: dialect() })

  // Query through the database available to each route.
  app.get('/', async (request) => {
    return request.server.db.selectFrom('items').select('name').executeTakeFirstOrThrow()
  })

  // Register a route in a child scope to verify it can query the shared database.
  app.register(async (child) => {
    child.get('/child', async (request) => {
      return request.server.db.selectFrom('items').select('name').executeTakeFirstOrThrow()
    })
  })

  // Seed a row through the instance decorator before either request runs.
  await app.ready()
  await app.db.schema.createTable('items').addColumn('name', 'text').execute()
  await app.db.insertInto('items').values({ name: 'shared' }).execute()

  // Both routes return the row seeded in the same in-memory database.
  const root = await app.inject('/')
  assert.equal(root.statusCode, 200)
  assert.deepEqual(root.json(), { name: 'shared' })

  // The route registered in the child scope can also read the seeded data.
  const child = await app.inject('/child')
  assert.equal(child.statusCode, 200)
  assert.deepEqual(child.json(), { name: 'shared' })

  // The database rejects further queries after Fastify closes.
  await app.close()
  await assert.rejects(app.db.selectFrom('items').select('name').execute(), /destroyed/)
})

test('reads data through request.db when decorateRequest is enabled', async (t) => {
  // Arrange cleanup for the database owned by this app.
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Enable the request decorator for this registration.
  app.register(fastifyKysely, { dialect: dialect(), decorateRequest: true })

  // Query through the request decorator instead of the instance access path.
  app.get('/', async (request) => {
    return request.db.selectFrom('items').select('name').executeTakeFirstOrThrow()
  })

  // Seed data through the instance decorator.
  await app.ready()
  await app.db.schema.createTable('items').addColumn('name', 'text').execute()
  await app.db.insertInto('items').values({ name: 'shared' }).execute()

  // The request decorator reads the row written through app.db.
  const response = await app.inject('/')
  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.json(), { name: 'shared' })
})

test('queries PGlite created by createDb and closes it through destroyDb', async (t) => {
  const app = Fastify()

  // Close the app after the test even if an assertion fails.
  t.after(() => app.close())

  // Build and populate the database asynchronously before handing it to Fastify.
  app.register(fastifyKysely, {
    async createDb () {
      const db = new Kysely({ dialect: dialect() })
      await db.schema.createTable('items').addColumn('name', 'text').execute()
      await db.insertInto('items').values({ name: 'created by factory' }).execute()
      return db
    },
    destroyDb: (db) => db.destroy(),
  })

  // Query data that is only available after the factory has finished.
  app.get('/items', async (request) => {
    return request.server.db.selectFrom('items').select('name').executeTakeFirstOrThrow()
  })

  // The first request sees the factory's initialized database.
  const response = await app.inject('/items')
  assert.equal(response.statusCode, 200)
  assert.deepEqual(response.json(), { name: 'created by factory' })

  // The database rejects further queries after Fastify closes.
  await app.close()
  await assert.rejects(app.db.selectFrom('items').select('name').execute(), /destroyed/)
})

test('propagates destroyDb errors to the caller of app.close()', async () => {
  const app = Fastify()

  // Boot with a real database and a cleanup callback that reports an error.
  app.register(fastifyKysely, {
    createDb: () => new Kysely({ dialect: dialect() }),
    async destroyDb (db) {
      // Dispose of the test database before simulating a shutdown error.
      await db.destroy()
      throw new Error('destruction failed')
    },
  })

  // Open the connection successfully before testing error propagation on close.
  await app.ready()
  await app.db.selectNoFrom((eb) => eb.lit(1).as('value')).execute()
  await assert.rejects(app.close(), new Error('destruction failed'))
})

test('performs CRUD against an items table', async (t) => {
  // Create a new Fastify app for the REST API CRUD test.
  const app = Fastify({ logger: false })

  // Close the app after all injected requests have completed.
  t.after(() => app.close())

  // Register the plugin so every route can access request.server.db.
  await app.register(fastifyKysely, { dialect: dialect() })

  // The REST handlers exercise create, read, update, and delete through request.server.db.
  app.post('/items', async (req, reply) => {
    // Create the items table on demand for this in-memory database.
    await req.server.db.schema
      .createTable('items')
      .ifNotExists()
      .addColumn('name', 'varchar(255)')
      .addColumn('price', 'integer')
      .execute()

    // Insert the item sent by the REST request body.
    await req.server.db.insertInto('items').values(req.body).execute()

    // Read the inserted row back from PGlite.
    const item = await req.server.db
      .selectFrom('items')
      .select(['name', 'price'])
      .where('name', '=', req.body.name)
      .executeTakeFirst()

    // Return the created item with a REST-style 201 status code.
    return reply.code(201).send(item)
  })

  // Expose a read endpoint for one item by name.
  app.get('/items/:name', async (req, reply) => {
    // Look up the requested item in PGlite.
    const item = await req.server.db
      .selectFrom('items')
      .select(['name', 'price'])
      .where('name', '=', req.params.name)
      .executeTakeFirst()

    // Missing rows should behave like a normal REST 404 response.
    if (!item) return reply.code(404).send()

    // Return the found item as JSON.
    return item
  })

  // Expose an update endpoint for one item by name.
  app.patch('/items/:name', async (req, reply) => {
    // Apply the partial update from the request body.
    await req.server.db
      .updateTable('items')
      .set(req.body)
      .where('name', '=', req.params.name)
      .execute()

    // Fetch the row after the update so the API returns the current state.
    const item = await req.server.db
      .selectFrom('items')
      .select(['name', 'price'])
      .where('name', '=', req.params.name)
      .executeTakeFirst()

    // Return 404 if there was no row to update.
    if (!item) return reply.code(404).send()

    // Return the updated row.
    return item
  })

  // Expose a delete endpoint for one item by name.
  app.delete('/items/:name', async (req, reply) => {
    // Delete the requested row.
    await req.server.db.deleteFrom('items').where('name', '=', req.params.name).execute()

    // REST delete succeeds with an empty 204 response.
    return reply.code(204).send()
  })

  // Run the child tests in sequence because each CRUD step depends on the previous one.
  await t.test('creates an item', async () => {
    // Call the create handler through Fastify injection.
    const response = await app.inject({
      method: 'POST',
      url: '/items',
      payload: { name: 'apple', price: 100 }
    })

    // Creating the item should return the inserted row.
    assert.equal(response.statusCode, 201)
    assert.deepEqual(response.json(), { name: 'apple', price: 100 })
  })

  await t.test('reads an item', async () => {
    // Call the read handler through Fastify injection.
    const response = await app.inject({ method: 'GET', url: '/items/apple' })

    // Reading the item should return the same row.
    assert.equal(response.statusCode, 200)
    assert.deepEqual(response.json(), { name: 'apple', price: 100 })
  })

  await t.test('updates an item', async () => {
    // Call the update handler through Fastify injection.
    const response = await app.inject({
      method: 'PATCH',
      url: '/items/apple',
      payload: { price: 150 }
    })

    // Updating the item should return the new price.
    assert.equal(response.statusCode, 200)
    assert.deepEqual(response.json(), { name: 'apple', price: 150 })
  })

  await t.test('deletes an item', async () => {
    // Call the delete handler through Fastify injection.
    const deleteResponse = await app.inject({ method: 'DELETE', url: '/items/apple' })

    // Deleting the item should return an empty success response.
    assert.equal(deleteResponse.statusCode, 204)

    // Confirm deletion through the public API rather than inspecting the database.
    const missingResponse = await app.inject({ method: 'GET', url: '/items/apple' })

    // Reading the deleted item should return not found.
    assert.equal(missingResponse.statusCode, 404)
  })
})

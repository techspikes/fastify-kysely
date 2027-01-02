import type { FastifyPluginAsync } from 'fastify'
import type { Dialect, Kysely, KyselyConfig, KyselyPlugin } from 'kysely'

/**
 * Extend this interface through module augmentation to describe your database schema.
 */
interface KyselyDatabase {}

interface DialectOptions {
  /**
   * Kysely dialect (e.g. PostgresDialect, MysqlDialect, SqliteDialect).
   * Bring your own driver - Kysely itself is a peer dependency.
   */
  dialect: Dialect

  /**
   * Optional Kysely plugins (e.g. CamelCasePlugin).
   */
  plugins?: KyselyPlugin[]

  /**
   * Query logging. Accepts any value accepted by KyselyConfig['log'].
   */
  log?: KyselyConfig['log']

  createDb?: never
  destroyDb?: never
}

interface LifecycleOptions {
  /**
   * Create the database during Fastify startup.
   */
  createDb: () => ManagedDatabase | Promise<ManagedDatabase>

  /**
   * Dispose of the database returned by createDb during Fastify shutdown.
   */
  destroyDb: (db: ManagedDatabase) => void | Promise<void>

  dialect?: never
  plugins?: never
  log?: never
}

// Accept any Kysely schema until the application augments KyselyDatabase.
type ManagedDatabase = Kysely<keyof KyselyDatabase extends never ? any : KyselyDatabase>

/**
 * Register with a Kysely dialect or with both `createDb` and `destroyDb` callbacks.
 */
type FastifyKyselyOptions = (DialectOptions | LifecycleOptions) & {
  /**
   * Expose the database as request.db. Defaults to false.
   */
  decorateRequest?: boolean
}

/**
 * Augment with `declareRequestDb: true` when this plugin decorates every request.
 */
interface FastifyKyselyTypeConfig {}

type RequestDbDecoration = FastifyKyselyTypeConfig extends { declareRequestDb: true }
  ? { db: Kysely<KyselyDatabase> }
  : { db?: Kysely<KyselyDatabase> }

declare module 'fastify' {
  interface FastifyInstance {
    /**
     * Shared Kysely database available after fastify-kysely has loaded.
     *
     * Extend `KyselyDatabase` via module augmentation to get full type safety
     * across route handlers with no casts.
     */
    db: Kysely<KyselyDatabase>
  }

  interface FastifyRequest extends RequestDbDecoration {}
}

declare const fastifyKysely: FastifyPluginAsync<FastifyKyselyOptions>

export type { FastifyKyselyOptions, FastifyKyselyTypeConfig, KyselyDatabase }
export default fastifyKysely

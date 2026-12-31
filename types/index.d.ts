import type { FastifyPluginAsync } from 'fastify'
import type { Dialect, Kysely, KyselyConfig, KyselyPlugin } from 'kysely'

export interface KyselyDatabase {}

// Accept any Kysely schema until the application augments KyselyDatabase.
type ManagedDatabase = Kysely<keyof KyselyDatabase extends never ? any : KyselyDatabase>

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

export type FastifyKyselyOptions = (DialectOptions | LifecycleOptions) & {
  /**
   * Expose the database as request.db. Defaults to false.
   */
  decorateRequest?: boolean
}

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

  interface FastifyRequest {
    /** Shared Kysely database when the plugin is registered with decorateRequest enabled. */
    db?: Kysely<KyselyDatabase>
  }
}

declare const fastifyKysely: FastifyPluginAsync<FastifyKyselyOptions>

export default fastifyKysely

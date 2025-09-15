const knex = require('knex');
const logger = require('../utils/logger');

const config = {
  client: 'postgresql',
  connection: {
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'password',
    database: process.env.DB_NAME || 'civic_reporting'
  },
  pool: {
    min: 2,
    max: 10,
    createTimeoutMillis: 3000,
    acquireTimeoutMillis: 30000,
    idleTimeoutMillis: 30000,
    reapIntervalMillis: 1000,
    createRetryIntervalMillis: 100,
    propagateCreateError: false
  },
  migrations: {
    directory: '../../migrations',
    tableName: 'knex_migrations'
  },
  seeds: {
    directory: '../../seeds'
  },
  debug: process.env.NODE_ENV === 'development'
};

const db = knex(config);

// Test database connection
db.raw('SELECT 1')
  .then(() => {
    logger.info('✅ Database connected successfully');
  })
  .catch((err) => {
    logger.error('❌ Database connection failed:', err.message);
    process.exit(1);
  });

module.exports = db;
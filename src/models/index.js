'use strict';

const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const Sequelize = require('sequelize');
const process = require('process');

require('../config/env');

const basename = path.basename(__filename);
const env = process.env.NODE_ENV || 'development';
const configFile = require(path.join(__dirname, '/../config/config.json'));
const rawConfig = configFile[env] || configFile.development;
const db = {};

const dialectOptions = {
  ...(rawConfig.dialectOptions || {}),
};

if (process.env.DB_SSL === 'true') {
  dialectOptions.ssl = { rejectUnauthorized: false };
} else if (process.env.DB_SSL === 'false') {
  delete dialectOptions.ssl;
}

const config = {
  ...rawConfig,
  host: process.env.DB_HOST || rawConfig.host,
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : rawConfig.port,
  username: process.env.DB_USER || rawConfig.username,
  password: process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : rawConfig.password,
  database: process.env.DB_NAME || rawConfig.database,
  dialectOptions,
};

let sequelize;
if (config.use_env_variable && process.env[config.use_env_variable]) {
  sequelize = new Sequelize(process.env[config.use_env_variable], config);
} else {
  sequelize = new Sequelize(config.database, config.username, config.password, config);
}

fs.readdirSync(__dirname)
  .filter((file) => {
    return (
      file.indexOf('.') !== 0 &&
      file !== basename &&
      file.slice(-3) === '.js'
    );
  })
  .forEach((file) => {
    const modelFactory = require(path.join(__dirname, file));
    if (typeof modelFactory === 'function') {
      const model = modelFactory(sequelize, Sequelize.DataTypes);
      db[model.name] = model;
    }
  });

Object.keys(db).forEach((modelName) => {
  if (db[modelName].associate) {
    db[modelName].associate(db);
  }
});

db.ensureDatabaseExists = async () => {
  if (config.use_env_variable && process.env[config.use_env_variable]) {
    return;
  }
  const conn = await mysql.createConnection({
    host: sequelize.config.host,
    port: Number(sequelize.config.port) || 3306,
    user: sequelize.config.username,
    password: sequelize.config.password,
    ...(sequelize.options.dialectOptions || {}),
  });
  try {
    await conn.query(
      `CREATE DATABASE IF NOT EXISTS \`${sequelize.config.database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`
    );
  } catch (err) {
    // Managed cloud MySQL hosts may deny CREATE DATABASE while the target DB already exists.
    if (err.code !== 'ER_DBACCESS_DENIED_ERROR') {
      throw err;
    }
  } finally {
    await conn.end();
  }
};

db.sequelize = sequelize;
db.Sequelize = Sequelize;

module.exports = db;

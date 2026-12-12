const app = require('./src/app');
const config = require('./src/config/env');
const { sequelize, ensureDatabaseExists } = require('./src/models');

async function startServer() {
  try {
    await ensureDatabaseExists();
    await sequelize.authenticate();
    await sequelize.sync();
    console.log(
      `Connected to MySQL database "${sequelize.config.database}" at ${sequelize.config.host}:${sequelize.config.port}`
    );
  } catch (err) {
    console.warn(
      `Warning: Could not connect/sync MySQL (${err.message}). ` +
        'Ensure MySQL is running and .env / config.json credentials are set.'
    );
  }

  app.listen(config.port, () => {
    console.log(`CareSlot Clinic server running at http://localhost:${config.port}`);
    console.log(`Swagger API Docs available at http://localhost:${config.port}/api-docs`);
  });
}

startServer();

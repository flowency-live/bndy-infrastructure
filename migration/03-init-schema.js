// STEP 3: Initialize PostgreSQL schema
// Run this after Aurora cluster is created

require('dotenv').config();
const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

// Database connection
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

async function initializeSchema() {
  console.log('🔄 Initializing PostgreSQL schema...');

  try {
    // Test database connection
    const client = await pool.connect();
    console.log('✅ Database connection successful');

    // Read schema SQL file
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');

    console.log('📝 Executing schema creation script...');

    // Execute schema creation
    await client.query(schemaSql);

    console.log('✅ Schema created successfully');

    // Verify tables were created
    const tablesResult = await client.query(`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `);

    console.log('📊 Created tables:');
    tablesResult.rows.forEach(row => {
      console.log(`  ✓ ${row.table_name}`);
    });

    // Check indexes
    const indexesResult = await client.query(`
      SELECT indexname, tablename
      FROM pg_indexes
      WHERE schemaname = 'public'
        AND indexname LIKE 'idx_%'
      ORDER BY tablename, indexname;
    `);

    console.log('📊 Created indexes:');
    indexesResult.rows.forEach(row => {
      console.log(`  ✓ ${row.indexname} on ${row.tablename}`);
    });

    // Test inserting a sample venue
    const sampleVenue = await client.query(`
      INSERT INTO venues (name, address, latitude, longitude, location_object, validated)
      VALUES ('Schema Test Venue', 'Test Address', 51.5074, -0.1278, '{"lat": 51.5074, "lng": -0.1278}', true)
      RETURNING id, name;
    `);

    console.log('📝 Sample venue created:', sampleVenue.rows[0]);

    // Clean up sample data
    await client.query('DELETE FROM venues WHERE name = $1', ['Schema Test Venue']);
    console.log('🧹 Sample data cleaned up');

    client.release();

    return {
      tables: tablesResult.rows.length,
      indexes: indexesResult.rows.length,
      success: true
    };

  } catch (error) {
    console.error('❌ Schema initialization failed:', error);
    throw error;
  } finally {
    await pool.end();
  }
}

// Run if called directly
if (require.main === module) {
  initializeSchema()
    .then((result) => {
      console.log('✅ Database schema initialization complete!');
      console.log(`📊 Created ${result.tables} tables and ${result.indexes} indexes`);
      console.log('🚀 Ready for data migration!');
      process.exit(0);
    })
    .catch(error => {
      console.error('❌ Schema initialization failed:', error.message);
      process.exit(1);
    });
}

module.exports = { initializeSchema };
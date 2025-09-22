// Complete migration orchestration script
// Runs all migration steps in sequence

const { execSync } = require('child_process');
const path = require('path');

async function runMigration() {
  console.log('🚀 Starting complete BNDY data migration...');
  console.log('');

  try {
    // Step 1: Export venues from Firestore
    console.log('📤 STEP 1: Exporting venues from Firestore...');
    execSync('node 01-export-venues.js', {
      cwd: __dirname,
      stdio: 'inherit'
    });
    console.log('');

    // Step 2: Get database connection details
    console.log('🔗 STEP 2: Getting database connection details...');
    execSync('node get-db-connection.js', {
      cwd: __dirname,
      stdio: 'inherit'
    });
    console.log('');

    // Step 3: Initialize database schema
    console.log('🏗️ STEP 3: Initializing database schema...');
    console.log('💡 Make sure DATABASE_URL environment variable is set!');
    execSync('node 03-init-schema.js', {
      cwd: __dirname,
      stdio: 'inherit'
    });
    console.log('');

    // Step 4: Import venues to PostgreSQL
    console.log('📥 STEP 4: Importing venues to PostgreSQL...');
    execSync('node 02-import-venues.js', {
      cwd: __dirname,
      stdio: 'inherit'
    });
    console.log('');

    console.log('🎉 Migration complete! All venues migrated from Firestore to Aurora PostgreSQL.');
    console.log('');
    console.log('✅ Next steps:');
    console.log('  1. Create Express API with venue endpoints');
    console.log('  2. Deploy API to AWS App Runner');
    console.log('  3. Update bndy-live to use new API');

  } catch (error) {
    console.error('❌ Migration failed at step:', error.message);
    console.log('');
    console.log('🔧 Troubleshooting:');
    console.log('  - Ensure CloudFormation stack is CREATE_COMPLETE');
    console.log('  - Check AWS credentials are configured');
    console.log('  - Verify Firebase service account key exists');
    console.log('  - Set DATABASE_URL environment variable');
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  runMigration();
}

module.exports = { runMigration };
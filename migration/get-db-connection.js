// Helper script to get database connection details from AWS Parameter Store
// Run this after CloudFormation stack completes

const AWS = require('aws-sdk');

// Configure AWS SDK
const ssm = new AWS.SSM({ region: 'eu-west-2' });
const secretsManager = new AWS.SecretsManager({ region: 'eu-west-2' });

async function getConnectionDetails() {
  console.log('🔄 Retrieving database connection details...');

  try {
    // Get connection string from Parameter Store
    const connectionParam = await ssm.getParameter({
      Name: '/bndy/production/aurora/connection-string',
      WithDecryption: true
    }).promise();

    const connectionString = connectionParam.Parameter.Value;
    console.log('✅ Connection string retrieved from Parameter Store');

    // Also get individual components for reference
    const endpointParam = await ssm.getParameter({
      Name: '/bndy/production/aurora/endpoint'
    }).promise();

    const details = {
      connectionString,
      endpoint: endpointParam.Parameter.Value,
      port: 5432,
      database: 'bndy',
      username: 'bndyadmin'
    };

    console.log('📊 Database Details:');
    console.log(`   Endpoint: ${details.endpoint}`);
    console.log(`   Port: ${details.port}`);
    console.log(`   Database: ${details.database}`);
    console.log(`   Username: ${details.username}`);
    console.log('');
    console.log('🔧 Set environment variable:');
    console.log(`export DATABASE_URL="${connectionString}"`);
    console.log('');
    console.log('💡 For Windows Command Prompt:');
    console.log(`set DATABASE_URL=${connectionString}`);
    console.log('');
    console.log('💡 For PowerShell:');
    console.log(`$env:DATABASE_URL="${connectionString}"`);

    return details;

  } catch (error) {
    if (error.code === 'ParameterNotFound') {
      console.error('❌ Parameter not found. CloudFormation stack may not be complete yet.');
      console.log('💡 Wait for stack to show CREATE_COMPLETE status, then try again.');
    } else {
      console.error('❌ Error retrieving connection details:', error);
    }
    throw error;
  }
}

// Run if called directly
if (require.main === module) {
  getConnectionDetails()
    .then(() => {
      console.log('✅ Database connection details retrieved!');
      process.exit(0);
    })
    .catch(error => {
      console.error('❌ Failed to get connection details:', error.message);
      process.exit(1);
    });
}

module.exports = { getConnectionDetails };
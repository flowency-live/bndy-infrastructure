// Import venues via API endpoint
// This will work when the API is deployed and can reach the database

const fs = require('fs');
const path = require('path');

async function importVenues() {
  try {
    // Read the exported venues
    const venuesPath = path.join(__dirname, '..', 'migration', 'data', 'venues.json');

    if (!fs.existsSync(venuesPath)) {
      throw new Error('venues.json not found. Run migration export first.');
    }

    const venues = JSON.parse(fs.readFileSync(venuesPath, 'utf8'));
    console.log(`📤 Importing ${venues.length} venues via API...`);

    // API endpoint (change this to the deployed URL)
    const API_URL = process.env.API_URL || 'http://localhost:3001';

    const response = await fetch(`${API_URL}/admin/import-venues`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ venues })
    });

    if (!response.ok) {
      throw new Error(`API request failed: ${response.status} ${response.statusText}`);
    }

    const result = await response.json();

    console.log('✅ Import successful!');
    console.log(`📊 Results:`);
    console.log(`   - Imported: ${result.imported}`);
    console.log(`   - Skipped: ${result.skipped}`);
    console.log(`   - Total: ${result.total}`);

    return result;

  } catch (error) {
    console.error('❌ Import failed:', error.message);
    throw error;
  }
}

// Run if called directly
if (require.main === module) {
  importVenues()
    .then(() => {
      console.log('🎉 Venue import complete!');
      process.exit(0);
    })
    .catch(error => {
      console.error('❌ Import failed:', error.message);
      process.exit(1);
    });
}

module.exports = { importVenues };
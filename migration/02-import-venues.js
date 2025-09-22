// STEP 2: Import venues to PostgreSQL
// Run this after Aurora stack completes and venues are exported

const { Pool } = require('pg');
const fs = require('fs');
const path = require('path');

// Database connection - will get from Parameter Store after stack completes
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://bndyadmin:password@cluster-endpoint:5432/bndy'
});

async function importVenues() {
  console.log('🔄 Starting PostgreSQL venue import...');

  try {
    // Read exported venues
    const venuesPath = path.join(__dirname, 'data', 'venues.json');
    if (!fs.existsSync(venuesPath)) {
      throw new Error('venues.json not found. Run 01-export-venues.js first.');
    }

    const venues = JSON.parse(fs.readFileSync(venuesPath, 'utf8'));
    console.log(`📊 Found ${venues.length} venues to import`);

    // Test database connection
    await pool.query('SELECT NOW()');
    console.log('✅ Database connection successful');

    let imported = 0;
    let skipped = 0;

    for (const venue of venues) {
      try {
        const query = `
          INSERT INTO venues (
            name, address, latitude, longitude, location_object,
            google_place_id, validated, name_variants, phone, postcode,
            profile_image_url, migrated_from_id, source_platform,
            created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW(), NOW())
          ON CONFLICT (google_place_id) DO UPDATE SET
            name = EXCLUDED.name,
            address = EXCLUDED.address,
            latitude = EXCLUDED.latitude,
            longitude = EXCLUDED.longitude,
            location_object = EXCLUDED.location_object,
            updated_at = NOW()
        `;

        const values = [
          venue.name || '',
          venue.address || '',
          venue.location?.lat || 0,
          venue.location?.lng || 0,
          JSON.stringify(venue.location || { lat: 0, lng: 0 }), // Keep bndy-live format
          venue.googlePlaceId || null,
          venue.validated || false,
          venue.nameVariants || [],
          venue.phone || '',
          venue.postcode || '',
          venue.profileImageUrl || null,
          venue.firestore_id, // Original Firestore ID
          'bndy-live'
        ];

        await pool.query(query, values);
        imported++;

        if (imported % 10 === 0) {
          console.log(`📝 Imported ${imported}/${venues.length} venues...`);
        }

      } catch (error) {
        console.warn(`⚠️ Skipping venue ${venue.name}: ${error.message}`);
        skipped++;
      }
    }

    // Verify import
    const result = await pool.query('SELECT COUNT(*) as count FROM venues');
    const totalCount = result.rows[0].count;

    console.log(`✅ Import complete!`);
    console.log(`📊 Imported: ${imported} venues`);
    console.log(`⚠️ Skipped: ${skipped} venues`);
    console.log(`🗄️ Total in database: ${totalCount} venues`);

    // Show sample of imported data
    const sampleResult = await pool.query(`
      SELECT name, address, location_object, validated
      FROM venues
      LIMIT 3
    `);

    console.log('📋 Sample imported venues:');
    sampleResult.rows.forEach((venue, i) => {
      console.log(`  ${i + 1}. ${venue.name} - ${venue.address}`);
      console.log(`     Location: ${JSON.stringify(venue.location_object)}`);
      console.log(`     Validated: ${venue.validated}`);
    });

    return { imported, skipped, total: totalCount };

  } catch (error) {
    console.error('❌ Import failed:', error);
    throw error;
  } finally {
    await pool.end();
  }
}

// Run if called directly
if (require.main === module) {
  importVenues()
    .then((result) => {
      console.log('✅ PostgreSQL import complete!');
      console.log(`📊 Final stats: ${result.imported} imported, ${result.total} total`);
      process.exit(0);
    })
    .catch(error => {
      console.error('❌ Import failed:', error);
      process.exit(1);
    });
}

module.exports = { importVenues };
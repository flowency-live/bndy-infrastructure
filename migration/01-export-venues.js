// STEP 1: Export venues from Firestore
// Run this after stack completes

const admin = require('firebase-admin');
const fs = require('fs');
const path = require('path');

// Initialize Firebase Admin with your service account
const serviceAccount = require('./firebase-service-account.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

async function exportVenues() {
  console.log('🔄 Starting Firestore venue export...');

  try {
    const snapshot = await db.collection('bf_venues').get();
    const venues = [];

    snapshot.forEach(doc => {
      const data = doc.data();
      venues.push({
        firestore_id: doc.id,
        name: data.name || '',
        address: data.address || '',
        location: data.location || { lat: 0, lng: 0 },
        googlePlaceId: data.googlePlaceId || null,
        validated: data.validated || false,
        nameVariants: data.nameVariants || [],
        phone: data.phone || '',
        postcode: data.postcode || '',
        facilities: data.facilities || [],
        socialMediaURLs: data.socialMediaURLs || [],
        profileImageUrl: data.profileImageUrl || null,
        standardTicketed: data.standardTicketed || false,
        standardTicketInformation: data.standardTicketInformation || '',
        standardTicketUrl: data.standardTicketUrl || ''
      });
    });

    // Save to file
    const exportPath = path.join(__dirname, 'data', 'venues.json');
    fs.mkdirSync(path.dirname(exportPath), { recursive: true });
    fs.writeFileSync(exportPath, JSON.stringify(venues, null, 2));

    console.log(`✅ Exported ${venues.length} venues to ${exportPath}`);
    console.log('📊 Sample venue:', JSON.stringify(venues[0], null, 2));

    return venues;
  } catch (error) {
    console.error('❌ Export failed:', error);
    throw error;
  }
}

// Run if called directly
if (require.main === module) {
  exportVenues()
    .then(() => {
      console.log('✅ Export complete!');
      process.exit(0);
    })
    .catch(error => {
      console.error('❌ Export failed:', error);
      process.exit(1);
    });
}

module.exports = { exportVenues };
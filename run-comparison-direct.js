const fs = require('fs');
const path = require('path');

function compare() {
  const reportsDir = path.join(process.cwd(), 'reports');
  const firestorePath = path.join(reportsDir, 'firestore-analysis.json');
  const neonPath = path.join(reportsDir, 'neon-analysis.json');

  if (!fs.existsSync(firestorePath) || !fs.existsSync(neonPath)) {
    console.log('❌ Both database analyses must be completed first.');
    return;
  }

  const firestoreData = JSON.parse(fs.readFileSync(firestorePath, 'utf-8'));
  const neonData = JSON.parse(fs.readFileSync(neonPath, 'utf-8'));

  console.log('🔄 Schema Comparison Report\n');
  console.log('━'.repeat(60));

  // Compare high-level stats
  console.log('\n📊 Database Overview:');
  console.log(`
  Firestore:
  - Collections: ${firestoreData.summary.totalCollections}
  - Documents: ${firestoreData.summary.totalDocuments.toLocaleString()}
  - Est. Size: ${formatBytes(firestoreData.summary.estimatedTotalSize)}

  NEON PostgreSQL:
  - Tables: ${neonData.summary.totalTables}
  - Rows: ${neonData.summary.totalRows.toLocaleString()}
  - Columns: ${neonData.summary.totalColumns}
  - Indexes: ${neonData.summary.totalIndexes}
  `);

  // Find potential matches
  console.log('\n🔗 Potential Entity Matches:');
  findPotentialMatches(firestoreData.collections, neonData.tables);

  // Generate migration recommendations
  console.log('\n💡 Migration Recommendations:');
  generateRecommendations(firestoreData, neonData);

  // Save comparison report
  const comparisonReport = {
    timestamp: new Date().toISOString(),
    firestore: {
      collections: firestoreData.summary.totalCollections,
      documents: firestoreData.summary.totalDocuments,
      estimatedSize: firestoreData.summary.estimatedTotalSize,
    },
    neon: {
      tables: neonData.summary.totalTables,
      rows: neonData.summary.totalRows,
      columns: neonData.summary.totalColumns,
    },
    analysis: 'See detailed JSON files for complete schema analysis',
    recommendations: getRecommendations(firestoreData, neonData),
  };

  fs.writeFileSync(
    path.join(reportsDir, 'schema-comparison.json'),
    JSON.stringify(comparisonReport, null, 2)
  );

  console.log('\nComparison report saved to: reports/schema-comparison.json');
}

function findPotentialMatches(collections, tables) {
  const matches = [];

  collections.forEach(collection => {
    tables.forEach(table => {
      const similarity = calculateSimilarity(collection.name, table.name);
      if (similarity > 0.5) {
        matches.push({
          collection: collection.name,
          table: table.name,
          confidence: similarity > 0.8 ? 'High' : similarity > 0.6 ? 'Medium' : 'Low',
        });
      }
    });
  });

  if (matches.length === 0) {
    console.log('  No obvious matches found between collections and tables.');
  } else {
    matches.forEach(match => {
      console.log(`  [${match.confidence}] ${match.collection} ↔️ ${match.table}`);
    });
  }
}

function calculateSimilarity(str1, str2) {
  const s1 = str1.toLowerCase();
  const s2 = str2.toLowerCase();

  if (s1 === s2) return 1;
  if (s1.includes(s2) || s2.includes(s1)) return 0.8;

  // Simple similarity check
  const set1 = new Set(s1.split(/[-_]/));
  const set2 = new Set(s2.split(/[-_]/));
  const intersection = new Set([...set1].filter(x => set2.has(x)));

  return intersection.size / Math.max(set1.size, set2.size);
}

function generateRecommendations(firestoreData, neonData) {
  const recommendations = getRecommendations(firestoreData, neonData);
  recommendations.forEach(rec => console.log(`  ✅ ${rec}`));
}

function getRecommendations(firestoreData, neonData) {
  const recommendations = [];

  const totalDocs = firestoreData.summary.totalDocuments;
  const totalRows = neonData.summary.totalRows;
  const totalDataPoints = totalDocs + totalRows;

  console.log(`  📊 Total Data Points: ${totalDataPoints.toLocaleString()} (${totalDocs} Firestore docs + ${totalRows} NEON rows)`);

  if (totalDataPoints < 100000) {
    recommendations.push('DynamoDB with on-demand pricing recommended for low volume');
  } else if (totalDataPoints < 1000000) {
    recommendations.push('Consider DynamoDB with provisioned capacity or Aurora Serverless');
  } else {
    recommendations.push('Aurora PostgreSQL recommended for large volume and complex queries');
  }

  if (neonData.summary.totalForeignKeys > 0) {
    recommendations.push('Relational data present - Aurora PostgreSQL preserves relationships');
  }

  recommendations.push('Current data size is very manageable for migration to any AWS service');

  return recommendations;
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
  if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(2) + ' MB';
  return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB';
}

compare();
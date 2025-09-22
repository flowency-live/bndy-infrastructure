const { SchemaComparator } = require('./dist/utils/schema-comparator');

async function main() {
  console.log('🔄 Running Schema Comparison...\n');

  const comparator = new SchemaComparator();
  await comparator.compare();
}

main().catch(console.error);
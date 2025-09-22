import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';

export class SchemaComparator {
  async compare(): Promise<void> {
    const reportsDir = path.join(process.cwd(), 'reports');
    const firestorePath = path.join(reportsDir, 'firestore-analysis.json');
    const neonPath = path.join(reportsDir, 'neon-analysis.json');

    if (!fs.existsSync(firestorePath) || !fs.existsSync(neonPath)) {
      console.log(chalk.red('❌ Both database analyses must be completed first.'));
      console.log(chalk.gray('   Run analysis for both Firestore and NEON databases.'));
      return;
    }

    const firestoreData = JSON.parse(fs.readFileSync(firestorePath, 'utf-8'));
    const neonData = JSON.parse(fs.readFileSync(neonPath, 'utf-8'));

    console.log(chalk.cyan.bold('\n🔄 Schema Comparison Report\n'));
    console.log(chalk.white('━'.repeat(60)));

    // Compare high-level stats
    console.log(chalk.yellow.bold('\n📊 Database Overview:'));
    console.log(`
    ${chalk.cyan('Firestore:')}
    - Collections: ${firestoreData.summary.totalCollections}
    - Documents: ${firestoreData.summary.totalDocuments.toLocaleString()}
    - Est. Size: ${this.formatBytes(firestoreData.summary.estimatedTotalSize)}

    ${chalk.green('NEON PostgreSQL:')}
    - Tables: ${neonData.summary.totalTables}
    - Rows: ${neonData.summary.totalRows.toLocaleString()}
    - Columns: ${neonData.summary.totalColumns}
    - Indexes: ${neonData.summary.totalIndexes}
    `);

    // Find potential matches
    console.log(chalk.yellow.bold('\n🔗 Potential Entity Matches:'));
    this.findPotentialMatches(firestoreData.collections, neonData.tables);

    // Generate migration recommendations
    console.log(chalk.yellow.bold('\n💡 Migration Recommendations:'));
    this.generateRecommendations(firestoreData, neonData);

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
      potentialMatches: this.findMatches(firestoreData.collections, neonData.tables),
      recommendations: this.getRecommendations(firestoreData, neonData),
    };

    fs.writeFileSync(
      path.join(reportsDir, 'schema-comparison.json'),
      JSON.stringify(comparisonReport, null, 2)
    );

    console.log(chalk.gray(`\nComparison report saved to: reports/schema-comparison.json`));
  }

  private findPotentialMatches(collections: any[], tables: any[]): void {
    const matches: Array<{ collection: string; table: string; confidence: string }> = [];

    collections.forEach(collection => {
      tables.forEach(table => {
        const similarity = this.calculateSimilarity(collection.name, table.name);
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
      console.log(chalk.gray('  No obvious matches found between collections and tables.'));
    } else {
      matches.forEach(match => {
        const color = match.confidence === 'High' ? chalk.green :
                     match.confidence === 'Medium' ? chalk.yellow : chalk.gray;
        console.log(`  ${color(`[${match.confidence}]`)} ${match.collection} ↔️ ${match.table}`);
      });
    }
  }

  private calculateSimilarity(str1: string, str2: string): number {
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

  private findMatches(collections: any[], tables: any[]): any[] {
    const matches: any[] = [];

    collections.forEach(collection => {
      tables.forEach(table => {
        const similarity = this.calculateSimilarity(collection.name, table.name);
        if (similarity > 0.5) {
          matches.push({
            collection: collection.name,
            table: table.name,
            similarity,
            collectionDocs: collection.documentCount,
            tableRows: table.rowCount,
          });
        }
      });
    });

    return matches;
  }

  private generateRecommendations(firestoreData: any, neonData: any): void {
    const recommendations: string[] = [];

    // Check data volume
    const totalDocs = firestoreData.summary.totalDocuments;
    const totalRows = neonData.summary.totalRows;
    const totalDataPoints = totalDocs + totalRows;

    if (totalDataPoints < 100000) {
      recommendations.push('✅ Data volume is small - DynamoDB with on-demand pricing would be cost-effective');
    } else if (totalDataPoints < 1000000) {
      recommendations.push('⚠️  Medium data volume - Consider DynamoDB with provisioned capacity or Aurora Serverless');
    } else {
      recommendations.push('🚨 Large data volume - Aurora PostgreSQL recommended for complex queries and relationships');
    }

    // Check for relational data
    if (neonData.summary.totalForeignKeys > 0) {
      recommendations.push('🔗 Relational data detected - Aurora PostgreSQL would preserve relationships');
    }

    // Check for nested documents
    const hasNestedData = firestoreData.collections.some((c: any) =>
      c.fields.some((f: any) => f.name.includes('.'))
    );
    if (hasNestedData) {
      recommendations.push('📦 Nested documents detected - DynamoDB handles this natively');
    }

    recommendations.forEach(rec => console.log(`  ${rec}`));
  }

  private getRecommendations(firestoreData: any, neonData: any): string[] {
    const recommendations: string[] = [];

    const totalDocs = firestoreData.summary.totalDocuments;
    const totalRows = neonData.summary.totalRows;
    const totalDataPoints = totalDocs + totalRows;

    if (totalDataPoints < 100000) {
      recommendations.push('DynamoDB with on-demand pricing recommended for low volume');
    } else if (totalDataPoints < 1000000) {
      recommendations.push('Consider DynamoDB with provisioned capacity or Aurora Serverless');
    } else {
      recommendations.push('Aurora PostgreSQL recommended for large volume and complex queries');
    }

    if (neonData.summary.totalForeignKeys > 0) {
      recommendations.push('Relational data present - Consider Aurora PostgreSQL to maintain relationships');
    }

    return recommendations;
  }

  private formatBytes(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(2) + ' MB';
    return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB';
  }
}
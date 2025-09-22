import * as admin from 'firebase-admin';
import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';
import ora from 'ora';
import { config } from '../utils/config';

interface CollectionSchema {
  name: string;
  documentCount: number;
  sampleDocument: any;
  fields: FieldInfo[];
  subcollections: string[];
  estimatedSize: number;
}

interface FieldInfo {
  name: string;
  types: Set<string>;
  nullable: boolean;
  sampleValues: any[];
}

export class FirestoreAnalyzer {
  private db: admin.firestore.Firestore;
  private spinner: ora.Ora;

  constructor() {
    if (!admin.apps.length) {
      admin.initializeApp({
        credential: admin.credential.cert({
          project_id: config.firebase.projectId,
          client_email: config.firebase.clientEmail,
          private_key: config.firebase.privateKey,
        }),
      });
    }
    this.db = admin.firestore();
    this.spinner = ora();
  }

  async analyze(): Promise<void> {
    console.log(chalk.blue.bold('\n📊 Analyzing Firestore Database...\n'));

    try {
      const collections = await this.getCollections();
      const schemas: CollectionSchema[] = [];

      for (const collection of collections) {
        this.spinner.start(`Analyzing collection: ${chalk.yellow(collection.id)}`);
        const schema = await this.analyzeCollection(collection);
        schemas.push(schema);
        this.spinner.succeed(`Analyzed ${chalk.green(collection.id)} - ${schema.documentCount} documents`);
      }

      await this.generateReport(schemas);
      console.log(chalk.green.bold('\n✅ Firestore analysis complete!'));
      console.log(chalk.gray(`Report saved to: reports/firestore-analysis.json\n`));

      this.printSummary(schemas);
    } catch (error) {
      this.spinner.fail('Analysis failed');
      console.error(chalk.red('Error analyzing Firestore:'), error);
      throw error;
    }
  }

  private async getCollections(): Promise<admin.firestore.CollectionReference[]> {
    const collections = await this.db.listCollections();
    return collections;
  }

  private async analyzeCollection(collection: admin.firestore.CollectionReference): Promise<CollectionSchema> {
    const snapshot = await collection.limit(100).get();
    const documents = snapshot.docs;

    const fieldMap = new Map<string, FieldInfo>();
    let sampleDocument = null;
    const subcollections = new Set<string>();

    for (const doc of documents) {
      const data = doc.data();
      if (!sampleDocument) sampleDocument = data;

      // Analyze fields
      this.analyzeFields(data, fieldMap);

      // Check for subcollections (sample from first few docs)
      if (documents.indexOf(doc) < 3) {
        const subcolls = await doc.ref.listCollections();
        subcolls.forEach(sub => subcollections.add(sub.id));
      }
    }

    // Get total document count
    const countSnapshot = await collection.count().get();
    const documentCount = countSnapshot.data().count;

    return {
      name: collection.id,
      documentCount,
      sampleDocument,
      fields: Array.from(fieldMap.values()),
      subcollections: Array.from(subcollections),
      estimatedSize: this.estimateSize(sampleDocument) * documentCount,
    };
  }

  private analyzeFields(data: any, fieldMap: Map<string, FieldInfo>, prefix = ''): void {
    for (const [key, value] of Object.entries(data)) {
      const fieldName = prefix ? `${prefix}.${key}` : key;

      let field = fieldMap.get(fieldName);
      if (!field) {
        field = {
          name: fieldName,
          types: new Set(),
          nullable: false,
          sampleValues: [],
        };
        fieldMap.set(fieldName, field);
      }

      if (value === null || value === undefined) {
        field.nullable = true;
      } else {
        const type = this.getFieldType(value);
        field.types.add(type);

        if (field.sampleValues.length < 3) {
          field.sampleValues.push(this.getSampleValue(value));
        }

        // Recursively analyze nested objects
        if (type === 'object' && !Array.isArray(value)) {
          this.analyzeFields(value, fieldMap, fieldName);
        }
      }
    }
  }

  private getFieldType(value: any): string {
    if (value === null) return 'null';
    if (value === undefined) return 'undefined';
    if (value instanceof admin.firestore.Timestamp) return 'timestamp';
    if (value instanceof admin.firestore.GeoPoint) return 'geopoint';
    if (value instanceof admin.firestore.DocumentReference) return 'reference';
    if (Array.isArray(value)) return 'array';
    if (value instanceof Date) return 'date';
    return typeof value;
  }

  private getSampleValue(value: any): any {
    if (value instanceof admin.firestore.Timestamp) {
      return value.toDate().toISOString();
    }
    if (value instanceof admin.firestore.GeoPoint) {
      return { lat: value.latitude, lng: value.longitude };
    }
    if (value instanceof admin.firestore.DocumentReference) {
      return value.path;
    }
    if (typeof value === 'string' && value.length > 50) {
      return value.substring(0, 50) + '...';
    }
    return value;
  }

  private estimateSize(obj: any): number {
    return JSON.stringify(obj).length;
  }

  private async generateReport(schemas: CollectionSchema[]): Promise<void> {
    const report = {
      timestamp: new Date().toISOString(),
      database: 'Firestore',
      projectId: config.firebase.projectId,
      collections: schemas,
      summary: {
        totalCollections: schemas.length,
        totalDocuments: schemas.reduce((sum, s) => sum + s.documentCount, 0),
        estimatedTotalSize: schemas.reduce((sum, s) => sum + s.estimatedSize, 0),
      },
    };

    const reportsDir = path.join(process.cwd(), 'reports');
    if (!fs.existsSync(reportsDir)) {
      fs.mkdirSync(reportsDir, { recursive: true });
    }

    fs.writeFileSync(
      path.join(reportsDir, 'firestore-analysis.json'),
      JSON.stringify(report, (key, value) => {
        if (value instanceof Set) {
          return Array.from(value);
        }
        return value;
      }, 2)
    );
  }

  private printSummary(schemas: CollectionSchema[]): void {
    console.log(chalk.cyan.bold('\n📈 Firestore Summary:'));
    console.log(chalk.white('━'.repeat(50)));

    schemas.forEach(schema => {
      console.log(`\n${chalk.yellow.bold(schema.name)}`);
      console.log(`  Documents: ${chalk.green(schema.documentCount.toLocaleString())}`);
      console.log(`  Fields: ${chalk.blue(schema.fields.length)}`);
      if (schema.subcollections.length > 0) {
        console.log(`  Subcollections: ${chalk.magenta(schema.subcollections.join(', '))}`);
      }
      console.log(`  Est. Size: ${chalk.gray(this.formatBytes(schema.estimatedSize))}`);
    });

    console.log(chalk.white('\n' + '━'.repeat(50)));
    console.log(`Total Collections: ${chalk.green(schemas.length)}`);
    console.log(`Total Documents: ${chalk.green(schemas.reduce((sum, s) => sum + s.documentCount, 0).toLocaleString())}`);
    console.log(`Total Est. Size: ${chalk.yellow(this.formatBytes(schemas.reduce((sum, s) => sum + s.estimatedSize, 0)))}`);
  }

  private formatBytes(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(2) + ' MB';
    return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB';
  }
}

// Run if called directly
if (require.main === module) {
  const analyzer = new FirestoreAnalyzer();
  analyzer.analyze().catch(console.error);
}
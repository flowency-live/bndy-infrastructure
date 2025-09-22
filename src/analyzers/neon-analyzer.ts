import { Client } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import chalk from 'chalk';
import ora from 'ora';
import { config } from '../utils/config';

interface TableSchema {
  name: string;
  rowCount: number;
  columns: ColumnInfo[];
  indexes: IndexInfo[];
  foreignKeys: ForeignKeyInfo[];
  estimatedSize: string;
  sampleData: any[];
}

interface ColumnInfo {
  name: string;
  type: string;
  nullable: boolean;
  defaultValue: string | null;
  isPrimaryKey: boolean;
  isUnique: boolean;
}

interface IndexInfo {
  name: string;
  columns: string[];
  isUnique: boolean;
  isPrimary: boolean;
}

interface ForeignKeyInfo {
  name: string;
  column: string;
  referencedTable: string;
  referencedColumn: string;
}

export class NeonAnalyzer {
  private client: Client;
  private spinner: ora.Ora;

  constructor() {
    this.client = new Client({
      connectionString: config.neon.databaseUrl,
    });
    this.spinner = ora();
  }

  async analyze(): Promise<void> {
    console.log(chalk.blue.bold('\n📊 Analyzing NEON PostgreSQL Database...\n'));

    try {
      await this.client.connect();

      const tables = await this.getTables();
      const schemas: TableSchema[] = [];

      for (const table of tables) {
        this.spinner.start(`Analyzing table: ${chalk.yellow(table)}`);
        const schema = await this.analyzeTable(table);
        schemas.push(schema);
        this.spinner.succeed(`Analyzed ${chalk.green(table)} - ${schema.rowCount.toLocaleString()} rows`);
      }

      await this.generateReport(schemas);
      console.log(chalk.green.bold('\n✅ NEON analysis complete!'));
      console.log(chalk.gray(`Report saved to: reports/neon-analysis.json\n`));

      this.printSummary(schemas);
    } catch (error) {
      this.spinner.fail('Analysis failed');
      console.error(chalk.red('Error analyzing NEON:'), error);
      throw error;
    } finally {
      await this.client.end();
    }
  }

  private async getTables(): Promise<string[]> {
    const query = `
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_type = 'BASE TABLE'
      ORDER BY table_name;
    `;

    const result = await this.client.query(query);
    return result.rows.map(row => row.table_name);
  }

  private async analyzeTable(tableName: string): Promise<TableSchema> {
    const [columns, rowCount, indexes, foreignKeys, size, sampleData] = await Promise.all([
      this.getColumns(tableName),
      this.getRowCount(tableName),
      this.getIndexes(tableName),
      this.getForeignKeys(tableName),
      this.getTableSize(tableName),
      this.getSampleData(tableName),
    ]);

    return {
      name: tableName,
      rowCount,
      columns,
      indexes,
      foreignKeys,
      estimatedSize: size,
      sampleData,
    };
  }

  private async getColumns(tableName: string): Promise<ColumnInfo[]> {
    const query = `
      SELECT
        c.column_name,
        c.data_type,
        c.character_maximum_length,
        c.numeric_precision,
        c.numeric_scale,
        c.is_nullable,
        c.column_default,
        tc.constraint_type
      FROM information_schema.columns c
      LEFT JOIN information_schema.key_column_usage kcu
        ON c.table_name = kcu.table_name
        AND c.column_name = kcu.column_name
        AND c.table_schema = kcu.table_schema
      LEFT JOIN information_schema.table_constraints tc
        ON kcu.constraint_name = tc.constraint_name
        AND kcu.table_schema = tc.table_schema
      WHERE c.table_name = $1
        AND c.table_schema = 'public'
      ORDER BY c.ordinal_position;
    `;

    const result = await this.client.query(query, [tableName]);

    return result.rows.map(row => ({
      name: row.column_name,
      type: this.formatDataType(row),
      nullable: row.is_nullable === 'YES',
      defaultValue: row.column_default,
      isPrimaryKey: row.constraint_type === 'PRIMARY KEY',
      isUnique: row.constraint_type === 'UNIQUE',
    }));
  }

  private formatDataType(row: any): string {
    let type = row.data_type;
    if (row.character_maximum_length) {
      type += `(${row.character_maximum_length})`;
    } else if (row.numeric_precision) {
      type += `(${row.numeric_precision}`;
      if (row.numeric_scale) {
        type += `,${row.numeric_scale}`;
      }
      type += ')';
    }
    return type;
  }

  private async getRowCount(tableName: string): Promise<number> {
    const query = `SELECT COUNT(*) as count FROM ${tableName};`;
    const result = await this.client.query(query);
    return parseInt(result.rows[0].count, 10);
  }

  private async getIndexes(tableName: string): Promise<IndexInfo[]> {
    const query = `
      SELECT
        i.relname as index_name,
        array_agg(a.attname ORDER BY array_position(ix.indkey, a.attnum)) as column_names,
        ix.indisunique as is_unique,
        ix.indisprimary as is_primary
      FROM pg_index ix
      JOIN pg_class t ON t.oid = ix.indrelid
      JOIN pg_class i ON i.oid = ix.indexrelid
      JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = ANY(ix.indkey)
      WHERE t.relname = $1
      GROUP BY i.relname, ix.indisunique, ix.indisprimary;
    `;

    const result = await this.client.query(query, [tableName]);

    return result.rows.map(row => ({
      name: row.index_name,
      columns: row.column_names,
      isUnique: row.is_unique,
      isPrimary: row.is_primary,
    }));
  }

  private async getForeignKeys(tableName: string): Promise<ForeignKeyInfo[]> {
    const query = `
      SELECT
        kcu.constraint_name,
        kcu.column_name,
        ccu.table_name AS referenced_table,
        ccu.column_name AS referenced_column
      FROM information_schema.table_constraints AS tc
      JOIN information_schema.key_column_usage AS kcu
        ON tc.constraint_name = kcu.constraint_name
        AND tc.table_schema = kcu.table_schema
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
        AND ccu.table_schema = tc.table_schema
      WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_name = $1;
    `;

    const result = await this.client.query(query, [tableName]);

    return result.rows.map(row => ({
      name: row.constraint_name,
      column: row.column_name,
      referencedTable: row.referenced_table,
      referencedColumn: row.referenced_column,
    }));
  }

  private async getTableSize(tableName: string): Promise<string> {
    const query = `
      SELECT pg_size_pretty(pg_total_relation_size($1::regclass)) as size;
    `;

    try {
      const result = await this.client.query(query, [tableName]);
      return result.rows[0].size;
    } catch {
      return 'Unknown';
    }
  }

  private async getSampleData(tableName: string, limit = 3): Promise<any[]> {
    const query = `SELECT * FROM ${tableName} LIMIT $1;`;
    const result = await this.client.query(query, [limit]);
    return result.rows;
  }

  private async generateReport(schemas: TableSchema[]): Promise<void> {
    const dbInfo = await this.getDatabaseInfo();

    const report = {
      timestamp: new Date().toISOString(),
      database: 'NEON PostgreSQL',
      connectionString: config.neon.databaseUrl.replace(/:[^:@]+@/, ':***@'), // Hide password
      databaseInfo: dbInfo,
      tables: schemas,
      summary: {
        totalTables: schemas.length,
        totalRows: schemas.reduce((sum, s) => sum + s.rowCount, 0),
        totalColumns: schemas.reduce((sum, s) => sum + s.columns.length, 0),
        totalIndexes: schemas.reduce((sum, s) => sum + s.indexes.length, 0),
        totalForeignKeys: schemas.reduce((sum, s) => sum + s.foreignKeys.length, 0),
      },
    };

    const reportsDir = path.join(process.cwd(), 'reports');
    if (!fs.existsSync(reportsDir)) {
      fs.mkdirSync(reportsDir, { recursive: true });
    }

    fs.writeFileSync(
      path.join(reportsDir, 'neon-analysis.json'),
      JSON.stringify(report, null, 2)
    );
  }

  private async getDatabaseInfo(): Promise<any> {
    const query = `
      SELECT
        current_database() as database_name,
        pg_database_size(current_database()) as database_size,
        pg_size_pretty(pg_database_size(current_database())) as database_size_pretty,
        version() as postgres_version;
    `;

    const result = await this.client.query(query);
    return result.rows[0];
  }

  private printSummary(schemas: TableSchema[]): void {
    console.log(chalk.cyan.bold('\n📈 NEON PostgreSQL Summary:'));
    console.log(chalk.white('━'.repeat(50)));

    schemas.forEach(schema => {
      console.log(`\n${chalk.yellow.bold(schema.name)}`);
      console.log(`  Rows: ${chalk.green(schema.rowCount.toLocaleString())}`);
      console.log(`  Columns: ${chalk.blue(schema.columns.length)}`);
      console.log(`  Indexes: ${chalk.magenta(schema.indexes.length)}`);
      if (schema.foreignKeys.length > 0) {
        console.log(`  Foreign Keys: ${chalk.cyan(schema.foreignKeys.length)}`);
      }
      console.log(`  Size: ${chalk.gray(schema.estimatedSize)}`);
    });

    console.log(chalk.white('\n' + '━'.repeat(50)));
    console.log(`Total Tables: ${chalk.green(schemas.length)}`);
    console.log(`Total Rows: ${chalk.green(schemas.reduce((sum, s) => sum + s.rowCount, 0).toLocaleString())}`);
    console.log(`Total Columns: ${chalk.blue(schemas.reduce((sum, s) => sum + s.columns.length, 0))}`);
  }
}

// Run if called directly
if (require.main === module) {
  const analyzer = new NeonAnalyzer();
  analyzer.analyze().catch(console.error);
}
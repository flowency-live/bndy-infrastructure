# BNDY Data Consolidation Tool

A comprehensive tool to analyze, compare, and migrate data from Firebase/Firestore and NEON PostgreSQL databases to AWS.

## 🎯 Purpose

This tool helps you:
1. **Analyze** your existing Firestore and NEON databases
2. **Document** all collections, tables, schemas, and relationships
3. **Compare** data structures between the two systems
4. **Design** a new unified schema
5. **Migrate** to a cost-effective AWS solution (DynamoDB or Aurora)

## 🚀 Quick Start

### 1. Setup Environment

```bash
# Clone and navigate to the project
cd C:\VSProjects\bndy-dataconsolidation

# Install dependencies
npm install

# Copy environment template
copy .env.example .env
```

### 2. Configure Credentials

Edit `.env` file with your credentials:

```env
# Firebase/Firestore Configuration
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_CLIENT_EMAIL=your-service-account@email
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"

# NEON Database Configuration
NEON_DATABASE_URL=postgresql://user:password@ep-xxx.region.aws.neon.tech/dbname?sslmode=require

# AWS Configuration (for future migration)
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=your-aws-key
AWS_SECRET_ACCESS_KEY=your-aws-secret
```

### 3. Run Analysis

```bash
# Interactive mode - choose what to analyze
npm run analyze

# Or run specific analyzers directly
npm run analyze:firestore    # Analyze Firestore only
npm run analyze:neon         # Analyze NEON only
```

## 📊 What It Analyzes

### Firestore Analysis
- All collections and subcollections
- Document count per collection
- Field types and structures
- Sample documents
- Estimated data sizes
- Nested data structures

### NEON PostgreSQL Analysis
- All tables and schemas
- Row counts
- Column types and constraints
- Indexes and primary keys
- Foreign key relationships
- Table sizes

### Schema Comparison
- Identifies similar entities between databases
- Suggests potential mappings
- Recommends migration strategies
- Estimates AWS costs

## 📁 Output Reports

All analysis results are saved in the `reports/` folder:

- `firestore-analysis.json` - Complete Firestore schema documentation
- `neon-analysis.json` - Complete NEON database schema
- `schema-comparison.json` - Comparison and migration recommendations

## 🔄 Migration Recommendations

The tool analyzes your data and recommends:

### For Small Data (< 100k records)
- **DynamoDB with On-Demand pricing**
- Pay per request
- No capacity planning needed
- Great for variable workloads

### For Medium Data (100k - 1M records)
- **DynamoDB with Provisioned Capacity** or
- **Aurora Serverless v2**
- Predictable performance
- Auto-scaling capabilities

### For Large Data (> 1M records) or Complex Queries
- **Aurora PostgreSQL**
- Full SQL support
- Complex joins and transactions
- Read replicas for scaling

## 🛠️ Next Steps

After analyzing your databases:

1. **Review Reports**: Check the JSON files in `/reports` folder
2. **Design New Schema**: Based on the analysis, design your unified schema
3. **Choose Target**: Decide between DynamoDB or Aurora based on recommendations
4. **Plan Migration**: Use the tool's migration features (coming soon)

## 📝 AWS Cost Optimization Tips

With AWS Startup Credits:
- Start with on-demand pricing to understand usage patterns
- Use CloudWatch to monitor actual usage
- Switch to provisioned capacity once patterns are clear
- Consider Aurora Serverless for variable workloads
- Use DynamoDB global tables only if needed

## 🤝 Contributing

Feel free to extend the tool with:
- Additional analyzers
- Migration scripts
- Schema optimization suggestions
- Cost calculators

## 📄 License

Private - BNDY Internal Use Only
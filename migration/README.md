# BNDY Data Migration Scripts

Migration scripts to move data from Firebase Firestore to Aurora PostgreSQL.

## Prerequisites

1. **CloudFormation Stack Deployed**: The `bndy-aurora-stack` must be `CREATE_COMPLETE`
2. **AWS CLI Configured**: With appropriate permissions for Parameter Store and Secrets Manager
3. **Firebase Service Account**: `firebase-service-account.json` in this directory
4. **Node.js**: Version 16+ installed

## Quick Start

```bash
# Install dependencies
npm install

# Run complete migration (all steps)
npm run migrate
```

## Step-by-Step Process

### 1. Export from Firestore
```bash
npm run export
```
- Exports all venues from `bf_venues` collection
- Creates `data/venues.json` with exported data
- Preserves all original fields and IDs

### 2. Get Database Connection
```bash
npm run connection
```
- Retrieves connection details from AWS Parameter Store
- Shows connection string and individual components
- Provides environment variable commands

### 3. Import to PostgreSQL
```bash
# Set environment variable first
export DATABASE_URL="postgresql://username:password@endpoint:5432/dbname"

# Then import
npm run import
```
- Imports venues to PostgreSQL with conflict resolution
- Maintains bndy-live compatibility with `location_object` field
- Shows progress and summary statistics

## Data Mapping

| Firestore Field | PostgreSQL Field | Notes |
|----------------|------------------|--------|
| `doc.id` | `migrated_from_id` | Preserves original ID |
| `name` | `name` | Direct mapping |
| `address` | `address` | Direct mapping |
| `location.lat` | `latitude` | Extracted from object |
| `location.lng` | `longitude` | Extracted from object |
| `location` | `location_object` | Full object for bndy-live compatibility |
| `googlePlaceId` | `google_place_id` | Snake case conversion |
| `validated` | `validated` | Direct mapping |
| `nameVariants` | `name_variants` | Array field |
| `phone` | `phone` | Direct mapping |
| `postcode` | `postcode` | Direct mapping |
| `profileImageUrl` | `profile_image_url` | Snake case conversion |

## Output Files

- `data/venues.json` - Exported Firestore data
- Console logs showing progress and statistics
- Database verification queries

## Error Handling

- **Connection Errors**: Check CloudFormation stack status
- **Permission Errors**: Verify AWS CLI credentials
- **Firebase Errors**: Check service account key file
- **Duplicate Data**: Uses `ON CONFLICT` resolution for Google Place IDs

## Next Steps

After successful migration:
1. Create Express API with venue endpoints
2. Deploy API to AWS App Runner
3. Update bndy-live to fetch from new API
4. Test venue map functionality
# Environment Setup Guide

## Step 1: Firebase Credentials

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project
3. Go to Project Settings (gear icon) → Service Accounts
4. Click "Generate new private key"
5. Download the JSON file (keep it secure!)

From the JSON file, copy these values to your `.env`:

```env
FIREBASE_PROJECT_ID=your-project-id-from-json
FIREBASE_CLIENT_EMAIL=the-email-from-json
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nthe-entire-private-key\n-----END PRIVATE KEY-----\n"
```

⚠️ **Important**: The private key must include the `\n` characters for newlines!

## Step 2: NEON Database URL

Your NEON connection string should look like:
```env
NEON_DATABASE_URL=postgresql://username:password@ep-xxxxx-xxxx.region.aws.neon.tech/database_name?sslmode=require
```

Get this from your NEON dashboard under "Connection Details"

## Step 3: AWS Credentials (Optional for now)

Only needed for the actual migration:
```env
AWS_REGION=us-east-1
AWS_ACCESS_KEY_ID=AKIAXXXXXXXXXXXXX
AWS_SECRET_ACCESS_KEY=your-40-character-secret
```

## Quick Test

Once set up, test the connection:
```bash
npm install
npm run analyze:firestore
```

If you get connection errors, double-check the Firebase private key formatting!
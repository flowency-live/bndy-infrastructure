import * as dotenv from 'dotenv';
import * as path from 'path';

dotenv.config();

export const config = {
  firebase: {
    projectId: process.env.FIREBASE_ADMIN_PROJECT_ID!,
    clientEmail: process.env.FIREBASE_ADMIN_CLIENT_EMAIL!,
    privateKey: process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, '\n')!,
  },
  neon: {
    databaseUrl: process.env.NEON_DATABASE_URL!,
  },
  aws: {
    region: process.env.AWS_REGION || 'us-east-1',
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
  migration: {
    targetDatabase: process.env.TARGET_DATABASE || 'dynamodb',
  },
};

// Validate required environment variables
export function validateConfig(): void {
  const requiredVars = [
    'FIREBASE_ADMIN_PROJECT_ID',
    'FIREBASE_ADMIN_CLIENT_EMAIL',
    'FIREBASE_ADMIN_PRIVATE_KEY',
    'NEON_DATABASE_URL',
  ];

  const missing = requiredVars.filter(key => !process.env[key]);

  if (missing.length > 0) {
    console.error('❌ Missing required environment variables:');
    missing.forEach(key => console.error(`   - ${key}`));
    console.error('\n📝 Please copy .env.example to .env and fill in your credentials.');
    process.exit(1);
  }
}
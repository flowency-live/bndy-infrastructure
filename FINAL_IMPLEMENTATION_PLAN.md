# BNDY Platform - Final Implementation Plan
## Priority: Get bndy-live Venue Map Working on AWS

*Generated: 2025-09-22*
*Status: READY TO EXECUTE*

---

## 🎯 **PRIMARY OUTCOME: bndy-live Venue Map (NO AUTH)**

**Goal:** See the map of venues working again on AWS infrastructure
**Timeline:** 3-5 days
**Approach:** Database first, then API, then frontend

---

## ✅ **LOCKED DECISIONS**

Based on our Q&A session:

```yaml
Authentication: AWS Cognito (implement LATER)
  - Phone-first with SMS verification
  - Magic links via Lambda
  - Social logins (Google, Apple, Facebook)
  - Cost: $0-10/month (usage-based, SMS only)
  - Timeline: Phase 2 (after bndy-live working)

Backend: Express.js on AWS App Runner
  - Single unified API
  - No authentication required initially
  - Cost: $25-50/month

Database: Aurora PostgreSQL Serverless v2
  - Outcome-focused schema
  - Compatibility layers for bndy-live
  - Auto-pause when not in use
  - Cost: $30-60/month

Infrastructure: All AWS, All Usage-Based
  - Total: $55-120/month
  - Everything on AWS credits
  - Pay only for what you use
```

---

## 📊 **PHASE 1: Get bndy-live Venue Map Working**

### **Step 1.1: Database Setup (Day 1)**

#### **1.1.1 Deploy Aurora PostgreSQL**
```bash
# AWS CLI Commands
aws rds create-db-cluster \
  --db-cluster-identifier bndy-aurora-cluster \
  --engine aurora-postgresql \
  --engine-mode serverless \
  --engine-version 13.7 \
  --master-username bndyadmin \
  --master-user-password <SECURE_PASSWORD> \
  --scaling-configuration MinCapacity=0.5,MaxCapacity=1,AutoPause=true,SecondsUntilAutoPause=300

# Enable Data API for easier access
aws rds modify-db-cluster \
  --db-cluster-identifier bndy-aurora-cluster \
  --enable-http-endpoint
```

#### **1.1.2 Create Schema**
```sql
-- Priority tables for bndy-live venue map
CREATE TABLE venues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  address TEXT NOT NULL,
  latitude DECIMAL(10, 8) NOT NULL,
  longitude DECIMAL(11, 8) NOT NULL,
  location_object JSONB, -- For bndy-live compatibility {lat, lng}
  google_place_id VARCHAR(255) UNIQUE,
  validated BOOLEAN DEFAULT false,
  name_variants TEXT[] DEFAULT '{}',
  phone VARCHAR(50) DEFAULT '',
  postcode VARCHAR(20) DEFAULT '',
  profile_image_url TEXT,
  migrated_from_id VARCHAR(255),
  source_platform VARCHAR(50) DEFAULT 'bndy-live',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_venues_location ON venues (latitude, longitude);
CREATE INDEX idx_venues_name ON venues (name);

-- Also create artists table for future use
CREATE TABLE artists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  location VARCHAR(255),
  genres TEXT[] DEFAULT '{}',
  facebook_url TEXT,
  instagram_url TEXT,
  website_url TEXT,
  social_media_urls JSONB DEFAULT '[]',
  profile_image_url TEXT,
  is_claimed BOOLEAN DEFAULT false,
  migrated_from_id VARCHAR(255),
  source_platform VARCHAR(50) DEFAULT 'bndy-live',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_artists_name ON artists (name);

-- Events table for venue events
CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(255) NOT NULL,
  event_date DATE NOT NULL,
  start_time TIME,
  venue_id UUID REFERENCES venues(id),
  venue_name VARCHAR(255),
  location_object JSONB,
  ticketed BOOLEAN DEFAULT false,
  ticket_information TEXT DEFAULT '',
  is_public BOOLEAN DEFAULT true,
  migrated_from_id VARCHAR(255),
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_events_venue ON events (venue_id);
CREATE INDEX idx_events_date ON events (event_date);
```

#### **1.1.3 Save Connection Details**
```bash
# Store in AWS Systems Manager Parameter Store
aws ssm put-parameter \
  --name "/bndy/aurora/connection_string" \
  --value "postgresql://bndyadmin:password@cluster-endpoint:5432/bndy" \
  --type "SecureString"
```

**✅ Deliverable:** Aurora PostgreSQL database ready with schema

---

### **Step 1.2: Data Migration (Day 1-2)**

#### **1.2.1 Export Firestore Data**
```javascript
// migration-scripts/export-venues.js
const admin = require('firebase-admin');
const fs = require('fs');

// Initialize Firebase Admin
admin.initializeApp({
  credential: admin.credential.cert('./firebase-service-account.json')
});

const db = admin.firestore();

async function exportVenues() {
  const snapshot = await db.collection('bf_venues').get();
  const venues = [];

  snapshot.forEach(doc => {
    venues.push({
      id: doc.id,
      ...doc.data()
    });
  });

  fs.writeFileSync('./data/venues-export.json', JSON.stringify(venues, null, 2));
  console.log(`Exported ${venues.length} venues`);
}

exportVenues();
```

#### **1.2.2 Import to PostgreSQL**
```javascript
// migration-scripts/import-venues.js
const { Pool } = require('pg');
const venues = require('./data/venues-export.json');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

async function importVenues() {
  for (const venue of venues) {
    const query = `
      INSERT INTO venues (
        name, address, latitude, longitude, location_object,
        google_place_id, validated, name_variants, phone, postcode,
        migrated_from_id, source_platform
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
    `;

    await pool.query(query, [
      venue.name,
      venue.address,
      venue.location?.lat || 0,
      venue.location?.lng || 0,
      JSON.stringify(venue.location), // Keep original format
      venue.googlePlaceId,
      venue.validated || false,
      venue.nameVariants || [],
      venue.phone || '',
      venue.postcode || '',
      venue.id, // Original Firestore ID
      'bndy-live'
    ]);
  }

  console.log(`Imported ${venues.length} venues to PostgreSQL`);
}

importVenues();
```

**✅ Deliverable:** All venue data migrated to PostgreSQL

---

### **Step 1.3: API Development (Day 2-3)**

#### **1.3.1 Express API with Venue Endpoints**
```typescript
// api/src/index.ts
import express from 'express';
import cors from 'cors';
import { Pool } from 'pg';

const app = express();
const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

app.use(cors());
app.use(express.json());

// GET all venues (for map display)
app.get('/api/venues', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        id, name, address,
        location_object as location,  -- Return in bndy-live format
        google_place_id as "googlePlaceId",
        validated, profile_image_url
      FROM venues
      WHERE latitude != 0 AND longitude != 0
    `);

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching venues:', error);
    res.status(500).json({ error: 'Failed to fetch venues' });
  }
});

// GET single venue
app.get('/api/venues/:id', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM venues WHERE id = $1',
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Venue not found' });
    }

    // Format response for bndy-live compatibility
    const venue = result.rows[0];
    res.json({
      ...venue,
      location: venue.location_object, // Maintain compatibility
      googlePlaceId: venue.google_place_id
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch venue' });
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'healthy' });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`API running on port ${PORT}`);
});
```

#### **1.3.2 Deploy to AWS App Runner**
```yaml
# apprunner.yaml
version: 1.0
runtime: nodejs16
build:
  commands:
    build:
      - npm install
      - npm run build
run:
  runtime-version: latest
  command: npm start
  network:
    port: 3001
    env: PORT
  env:
    - name: DATABASE_URL
      value-from: "/bndy/aurora/connection_string"
```

```bash
# Deploy with AWS CLI
aws apprunner create-service \
  --service-name "bndy-api" \
  --source-configuration '{
    "CodeRepository": {
      "SourceCodeVersion": {
        "Type": "BRANCH",
        "Value": "main"
      }
    }
  }'
```

**✅ Deliverable:** API deployed and returning venue data

---

### **Step 1.4: Update bndy-live (Day 3-4)**

#### **1.4.1 Replace Firebase Calls with API Calls**
```typescript
// bndy-live/src/lib/services/venue-service.ts
// REPLACE Firebase calls with API calls

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'https://api.bndy.co.uk';

export async function getAllVenues(): Promise<Venue[]> {
  try {
    const response = await fetch(`${API_URL}/api/venues`);
    if (!response.ok) {
      throw new Error('Failed to fetch venues');
    }
    return response.json();
  } catch (error) {
    console.error("Error fetching venues:", error);
    throw error;
  }
}

export async function getVenueById(venueId: string): Promise<Venue | null> {
  try {
    const response = await fetch(`${API_URL}/api/venues/${venueId}`);
    if (!response.ok) {
      if (response.status === 404) return null;
      throw new Error('Failed to fetch venue');
    }
    return response.json();
  } catch (error) {
    console.error("Error fetching venue:", error);
    throw error;
  }
}
```

#### **1.4.2 Environment Configuration**
```bash
# .env.production
NEXT_PUBLIC_API_URL=https://bndy-api.apprunner.region.amazonaws.com
NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=your-existing-key
```

#### **1.4.3 Deploy to AWS Amplify**
```bash
# Install Amplify CLI
npm install -g @aws-amplify/cli

# Initialize Amplify
amplify init --name bndylive

# Add hosting
amplify add hosting

# Deploy
amplify publish
```

**✅ Deliverable:** bndy-live working with venue map on AWS

---

## 📋 **PHASE 2: Complete Platform Migration**

*After Phase 1 is working*

### **Step 2.1: AWS Cognito Setup (Week 2)**
- [ ] Configure Cognito User Pool
- [ ] Set up phone authentication
- [ ] Configure social providers
- [ ] Create Lambda for magic links

### **Step 2.2: bndy-backstage Migration (Week 2)**
- [ ] Update to use Aurora PostgreSQL
- [ ] Migrate from Supabase to Cognito
- [ ] Deploy to AWS App Runner
- [ ] Test all functionality

### **Step 2.3: Admin Interface (Week 3)**
- [ ] Add to bndy-centrestage
- [ ] CRUD for venues and artists
- [ ] Data cleanup tools
- [ ] Simple auth for admin access

---

## 🚀 **IMMEDIATE NEXT STEPS**

### **TODAY - Start Phase 1.1:**
1. **Deploy Aurora PostgreSQL** (1 hour)
2. **Create schema** (30 minutes)
3. **Test connection** (30 minutes)

### **TOMORROW - Complete Migration:**
1. **Export Firestore venues** (1 hour)
2. **Import to PostgreSQL** (1 hour)
3. **Verify data integrity** (1 hour)

### **DAY 3 - API Development:**
1. **Create Express API** (2 hours)
2. **Deploy to App Runner** (1 hour)
3. **Test endpoints** (1 hour)

### **DAY 4 - Frontend Update:**
1. **Update bndy-live services** (2 hours)
2. **Deploy to Amplify** (1 hour)
3. **Test venue map** (1 hour)

---

## ✅ **Success Criteria for Phase 1**

- [ ] Aurora PostgreSQL running with venue data
- [ ] API returning venues in correct format
- [ ] bndy-live map showing all venues
- [ ] No authentication required
- [ ] Running on AWS infrastructure
- [ ] Costs within $55-120/month range

---

## 📊 **Progress Tracking** - Updated 2025-09-22 16:55

| Task | Status | Duration | Completion | Notes |
|------|--------|----------|------------|--------|
| **Database Setup** | ✅ Complete | 2 hours | 100% | Aurora PostgreSQL deployed via CloudFormation |
| **Data Export** | ✅ Complete | 0.5 hours | 100% | 281 venues exported from Firestore |
| **Data Migration** | 🔄 In Progress | 3 hours | 60% | Schema ready, import blocked by networking |
| **API Development** | 🔄 Starting | 4 hours | 0% | Next priority - will handle DB connection |
| **Frontend Update** | ⏸️ Waiting | 4 hours | 0% | Waiting for API |
| **Testing** | ⏸️ Waiting | 2 hours | 0% | Waiting for frontend |
| **Admin Interface** | ⏸️ Added | 3 hours | 0% | bndy-centrestage/admin for data validation |

**Total Phase 1 Duration: 16.5 hours (3-4 days)**
**Current Progress: ~40% complete**

---

## 🎯 **Let's Start NOW**

**Ready to execute Step 1.1.1 - Deploy Aurora PostgreSQL?**

I can provide:
1. Exact AWS Console steps
2. AWS CLI commands
3. CloudFormation template
4. Terraform configuration

Which approach do you prefer for database deployment?

*This plan focuses ONLY on getting bndy-live venue map working first, with everything else coming after that success.*
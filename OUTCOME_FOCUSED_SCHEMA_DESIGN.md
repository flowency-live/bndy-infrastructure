# BNDY Platform Unified Schema - Outcome Focused Design
## Aurora PostgreSQL Schema for Immediate Priorities

*Generated: 2025-09-22*
*Focus: Get bndy-live working + bndy-backstage on AWS + Admin interface*

---

## 🎯 **Design Priorities Based on Outcomes**

### **Priority 1: Get bndy-live venue view working**
- Preserve bf_venues data structure compatibility
- Support venue profiles and Google Places integration
- Enable venue-based event filtering and display

### **Priority 2: Get bndy-backstage running on AWS/localhost**
- PostgreSQL-compatible schema for band management
- Preserve multi-band user experience
- Support Supabase Auth during transition

### **Priority 3: Simple admin interface for data cleanup**
- CRUD operations on artists and venues
- Data quality management and deduplication
- Migration oversight and validation

### **Priority 4: Artist compatibility between platforms**
- bndy-live: Public artist profiles (unclaimed)
- bndy-backstage: Band management (claimed by members)
- Single artist table with claiming mechanism

### **Priority 5: Authentication strategy**
- Multiple personas across both platforms
- Gradual migration from Firebase (bndy-live) + Supabase (bndy-backstage)

---

## 📋 **Simplified Unified Schema - Phase 1**

*Focus on immediate functionality, expand later*

### **1. Core Entity Tables**

#### **artists**
*Unified artist/band entities supporting both platforms*

```sql
CREATE TABLE artists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Core Identity (bndy-live compatible)
  name VARCHAR(255) NOT NULL,
  name_variants TEXT[] DEFAULT '{}',
  description TEXT DEFAULT '',

  -- Location & Genre (bndy-live format)
  location VARCHAR(255),  -- Keep as string for bndy-live compatibility
  hometown VARCHAR(255),  -- Additional field for bndy-backstage
  genres TEXT[] DEFAULT '{}',

  -- Social Media (bndy-live compatible format)
  facebook_url TEXT,
  instagram_url TEXT,
  twitter_url TEXT,
  youtube_url TEXT,
  website_url TEXT,
  social_media_urls JSONB DEFAULT '[]', -- Modern format

  -- Visual Identity
  profile_image_url TEXT,
  avatar_url TEXT,        -- bndy-backstage format
  header_image_url TEXT,

  -- Management Status (NEW - key for platform integration)
  is_claimed BOOLEAN DEFAULT false,
  claimed_at TIMESTAMP,
  claimed_by UUID REFERENCES users(id),

  -- Platform Source Tracking
  source_platform VARCHAR(50) DEFAULT 'bndy-live', -- 'bndy-live', 'bndy-backstage', 'admin'
  migrated_from_id VARCHAR(255), -- Original Firestore/NEON ID

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_artists_name ON artists (name);
CREATE INDEX idx_artists_claimed ON artists (is_claimed);
CREATE INDEX idx_artists_location ON artists (location, hometown);
CREATE INDEX idx_artists_source ON artists (source_platform, migrated_from_id);
```

#### **venues**
*Google Places foundation with bndy-live compatibility*

```sql
CREATE TABLE venues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Core Identity (bndy-live compatible)
  name VARCHAR(255) NOT NULL,
  address TEXT NOT NULL,

  -- Location (bndy-live format - keep as object initially)
  latitude DECIMAL(10, 8) NOT NULL,
  longitude DECIMAL(11, 8) NOT NULL,
  location_object JSONB, -- Store {lat, lng} for bndy-live compatibility

  -- Google Places Integration
  google_place_id VARCHAR(255) UNIQUE,

  -- Validation & Management
  validated BOOLEAN DEFAULT false,
  is_claimed BOOLEAN DEFAULT false,
  claimed_at TIMESTAMP,
  claimed_by UUID REFERENCES users(id),

  -- Enhanced Data (from Firestore analysis)
  name_variants TEXT[] DEFAULT '{}',
  phone VARCHAR(50) DEFAULT '',
  postcode VARCHAR(20) DEFAULT '',
  facilities TEXT[] DEFAULT '{}',

  -- Social & Web Presence
  social_media_urls JSONB DEFAULT '[]',
  profile_image_url TEXT,

  -- Event Defaults (from bndy-backstage requirements)
  standard_ticketed BOOLEAN DEFAULT false,
  standard_ticket_information TEXT DEFAULT '',
  standard_ticket_url TEXT DEFAULT '',

  -- Platform Source Tracking
  source_platform VARCHAR(50) DEFAULT 'bndy-live',
  migrated_from_id VARCHAR(255), -- Original Firestore ID

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for bndy-live performance
CREATE INDEX idx_venues_name ON venues (name);
CREATE INDEX idx_venues_location ON venues (latitude, longitude);
CREATE INDEX idx_venues_google_place ON venues (google_place_id);
CREATE INDEX idx_venues_claimed ON venues (is_claimed);
CREATE INDEX idx_venues_validated ON venues (validated);
```

#### **events**
*Public events for bndy-live + band events for bndy-backstage*

```sql
CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Event Core (bndy-live compatible)
  name VARCHAR(255) NOT NULL,
  description TEXT DEFAULT '',
  event_date DATE NOT NULL,
  start_time TIME,
  end_time TIME,

  -- Location (bndy-live format preservation)
  venue_id UUID REFERENCES venues(id),
  venue_name VARCHAR(255), -- Denormalized for performance
  location_object JSONB,   -- {lat, lng} for bndy-live compatibility

  -- Event Configuration (bndy-live)
  is_open_mic BOOLEAN DEFAULT false,

  -- Ticketing (bndy-live format)
  ticketed BOOLEAN DEFAULT false,
  ticket_information TEXT DEFAULT '', -- Note: bndy-live uses 'ticketinformation'
  ticket_url TEXT DEFAULT '',

  -- URLs
  event_url TEXT DEFAULT '',

  -- Visibility & Management
  is_public BOOLEAN DEFAULT true,    -- true for bndy-live, false for private bndy-backstage events
  status VARCHAR(50) DEFAULT 'approved', -- 'pending', 'approved', 'rejected'

  -- Multi-Platform Support
  source_platform VARCHAR(50) DEFAULT 'bndy-live',

  -- bndy-backstage Support (nullable for bndy-live events)
  band_id UUID REFERENCES artists(id), -- Band that owns this event
  event_type VARCHAR(50),              -- 'practice', 'gig', 'recording', etc.
  owner_user_id UUID REFERENCES users(id), -- For personal events (unavailable days)

  -- Migration Tracking
  migrated_from_id VARCHAR(255),

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for both platforms
CREATE INDEX idx_events_date ON events (event_date);
CREATE INDEX idx_events_venue ON events (venue_id);
CREATE INDEX idx_events_public ON events (is_public);
CREATE INDEX idx_events_band ON events (band_id);
CREATE INDEX idx_events_location ON events ((location_object->>'lat'), (location_object->>'lng'));
```

#### **event_artists**
*Many-to-many: Events can have multiple artists (bndy-live)*

```sql
CREATE TABLE event_artists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  artist_id UUID NOT NULL REFERENCES artists(id) ON DELETE CASCADE,

  -- Artist Order (bndy-live compatibility)
  artist_order INTEGER DEFAULT 1,
  is_headliner BOOLEAN DEFAULT false,

  -- Denormalized for performance (bndy-live)
  artist_name VARCHAR(255) NOT NULL,
  artist_genres TEXT[] DEFAULT '{}',

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),

  UNIQUE(event_id, artist_id)
);

CREATE INDEX idx_event_artists_event ON event_artists (event_id);
CREATE INDEX idx_event_artists_artist ON event_artists (artist_id);
```

### **2. User & Authentication Tables**

#### **users**
*Unified user accounts supporting both platforms*

```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Multi-Platform Auth Support
  firebase_uid VARCHAR(255) UNIQUE,   -- bndy-live (current)
  supabase_id VARCHAR(255) UNIQUE,    -- bndy-backstage (current)

  -- Contact Information
  email VARCHAR(255) UNIQUE,
  phone VARCHAR(255),
  email_verified BOOLEAN DEFAULT false,

  -- Profile (bndy-backstage format)
  first_name VARCHAR(255),
  last_name VARCHAR(255),
  display_name VARCHAR(255),
  hometown VARCHAR(255),
  instrument VARCHAR(100),

  -- Visual Identity
  avatar_url TEXT,
  photo_url TEXT, -- Firebase format

  -- Platform Roles
  roles TEXT[] DEFAULT '{"user"}',     -- bndy-live roles
  platform_admin BOOLEAN DEFAULT false, -- bndy-backstage admin
  profile_completed BOOLEAN DEFAULT false,

  -- Platform Source
  source_platform VARCHAR(50) DEFAULT 'bndy-live',

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_users_email ON users (email);
CREATE INDEX idx_users_firebase_uid ON users (firebase_uid);
CREATE INDEX idx_users_supabase_id ON users (supabase_id);
```

#### **artist_members**
*Band membership for bndy-backstage (multi-band support)*

```sql
CREATE TABLE artist_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id UUID NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- Membership Details (bndy-backstage)
  role VARCHAR(100) DEFAULT 'member', -- 'owner', 'admin', 'member'
  display_name VARCHAR(255),          -- Custom name per band
  icon VARCHAR(100),                  -- Custom icon per band
  color VARCHAR(50),                  -- Custom color per band
  instrument VARCHAR(100),
  avatar_url TEXT,                    -- Custom avatar per band

  -- Status
  status VARCHAR(50) DEFAULT 'active', -- 'invited', 'active', 'inactive'

  -- Timestamps
  joined_at TIMESTAMP DEFAULT NOW(),
  created_at TIMESTAMP DEFAULT NOW(),

  UNIQUE(artist_id, user_id)
);

CREATE INDEX idx_artist_members_artist ON artist_members (artist_id);
CREATE INDEX idx_artist_members_user ON artist_members (user_id);
```

### **3. Song Management Tables (bndy-backstage)**

#### **base_songs**
*Global Spotify catalog (when needed)*

```sql
CREATE TABLE base_songs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Spotify Integration
  spotify_id VARCHAR(255) UNIQUE NOT NULL,
  title VARCHAR(255) NOT NULL,
  artist VARCHAR(255) NOT NULL,
  album VARCHAR(255),

  -- Metadata
  spotify_url TEXT,
  preview_url TEXT,
  image_url TEXT,
  duration_seconds INTEGER,

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX idx_base_songs_spotify ON base_songs (spotify_id);
CREATE INDEX idx_base_songs_search ON base_songs (title, artist);
```

#### **artist_songs**
*Band practice lists*

```sql
CREATE TABLE artist_songs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id UUID NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  base_song_id UUID NOT NULL REFERENCES base_songs(id) ON DELETE CASCADE,

  -- Band-specific data
  added_by_member_id UUID REFERENCES artist_members(id),

  -- Status tracking
  overall_readiness VARCHAR(50) DEFAULT 'learning', -- 'red', 'amber', 'green'

  -- Timestamps
  added_at TIMESTAMP DEFAULT NOW(),

  UNIQUE(artist_id, base_song_id)
);

CREATE INDEX idx_artist_songs_artist ON artist_songs (artist_id);
CREATE INDEX idx_artist_songs_song ON artist_songs (base_song_id);
```

---

## 🎯 **Outcome-Specific Implementation Plan**

### **Outcome 1: Get bndy-live venue view working**

#### **Data Migration Priority**
```sql
-- Preserve bf_venues structure compatibility
INSERT INTO venues (
  name, address, latitude, longitude, location_object,
  google_place_id, validated, name_variants, phone, postcode,
  migrated_from_id, source_platform
)
SELECT
  name, address,
  (location->>'lat')::decimal, (location->>'lng')::decimal, location,
  google_place_id, validated, name_variants, phone, postcode,
  id, 'bndy-live'
FROM bf_venues_import;
```

#### **API Compatibility Layer**
```typescript
// Create API endpoints that return bndy-live compatible format
app.get('/api/venues/:id', (req, res) => {
  const venue = await getVenueById(req.params.id);

  // Return in bndy-live format
  res.json({
    id: venue.id,
    name: venue.name,
    address: venue.address,
    location: venue.location_object, // {lat, lng} format
    googlePlaceId: venue.google_place_id,
    validated: venue.validated
  });
});
```

### **Outcome 2: bndy-backstage on AWS/localhost**

#### **Database Configuration**
```javascript
// drizzle.config.ts - AWS Aurora compatible
export default defineConfig({
  schema: "./shared/unified-schema.ts",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL, // Aurora PostgreSQL connection
  },
});
```

#### **Migration Scripts**
```sql
-- Create bndy-backstage compatible views
CREATE VIEW bands AS
SELECT
  id, name, description, avatar_url, created_at, updated_at,
  (CASE WHEN is_claimed THEN 'active' ELSE 'unclaimed' END) as status
FROM artists
WHERE is_claimed = true;

CREATE VIEW user_bands AS
SELECT
  am.id, am.user_id, am.artist_id as band_id, am.role,
  am.display_name, am.icon, am.color, am.avatar_url, am.joined_at
FROM artist_members am
JOIN artists a ON am.artist_id = a.id
WHERE a.is_claimed = true;
```

### **Outcome 3: Admin interface in centrestage**

#### **Admin Routes Setup**
```typescript
// In bndy-centrestage - secret admin area
app.get('/admin/secret-login', adminAuthMiddleware, (req, res) => {
  // Simple admin login page
});

app.get('/admin/artists', adminAuthMiddleware, async (req, res) => {
  const artists = await db.select().from(artists).orderBy(artists.name);
  res.json(artists);
});

app.put('/admin/artists/:id', adminAuthMiddleware, async (req, res) => {
  const updated = await db.update(artists)
    .set(req.body)
    .where(eq(artists.id, req.params.id))
    .returning();
  res.json(updated[0]);
});
```

#### **Data Cleanup Interface**
```jsx
// Simple React admin interface
function ArtistCleanup() {
  const [artists, setArtists] = useState([]);
  const [venues, setVenues] = useState([]);

  return (
    <div className="admin-interface">
      <h1>BNDY Data Administration</h1>

      <section>
        <h2>Artists ({artists.length})</h2>
        <ArtistTable
          artists={artists}
          onMerge={mergeArtists}
          onDelete={deleteArtist}
          onClaim={claimArtist}
        />
      </section>

      <section>
        <h2>Venues ({venues.length})</h2>
        <VenueTable
          venues={venues}
          onMerge={mergeVenues}
          onValidate={validateVenue}
        />
      </section>
    </div>
  );
}
```

### **Outcome 4: Artist compatibility understanding**

#### **Platform Usage Patterns**
```typescript
// bndy-live: Public discovery
interface BndyLiveArtist {
  id: string;
  name: string;
  genres: string[];
  location: string;
  socialMediaURLs: SocialMediaURL[];
  profileImageUrl?: string;
  // No management capabilities
}

// bndy-backstage: Band management
interface BndyBackstageArtist {
  id: string;
  name: string;
  description?: string;
  members: ArtistMember[];      // Multi-user management
  allowedEventTypes: string[];   // Event type configuration
  // Full management capabilities
}

// Unified approach
interface UnifiedArtist {
  id: string;
  name: string;
  is_claimed: boolean;          // Key differentiator

  // bndy-live fields (always available)
  genres: string[];
  location: string;
  social_media_urls: SocialMediaURL[];

  // bndy-backstage fields (when claimed)
  members?: ArtistMember[];     // Only populated if claimed
  claimed_by?: string;          // User who claimed it
  claimed_at?: Date;
}
```

### **Outcome 5: Authentication strategy**

#### **Multi-Platform Auth Flow**
```typescript
// Phase 1: Support both auth systems
interface UnifiedUser {
  id: string;
  firebase_uid?: string;  // bndy-live users
  supabase_id?: string;   // bndy-backstage users
  email: string;

  // Platform-specific fields
  roles: string[];              // bndy-live roles
  platform_admin: boolean;     // bndy-backstage admin
  profile_completed: boolean;   // bndy-backstage profile
}

// Authentication middleware
async function authenticateUser(req, res, next) {
  const token = req.headers.authorization;

  if (token.startsWith('firebase_')) {
    // Handle Firebase Auth (bndy-live)
    const user = await verifyFirebaseToken(token);
    req.user = await getUserByFirebaseUid(user.uid);
  } else if (token.startsWith('supabase_')) {
    // Handle Supabase Auth (bndy-backstage)
    const user = await verifySupabaseToken(token);
    req.user = await getUserBySupabaseId(user.sub);
  }

  next();
}
```

---

## 🚀 **Implementation Phases**

### **Phase 1: Foundation (Week 1-2)**
1. ✅ Deploy Aurora PostgreSQL on AWS
2. ✅ Create unified schema tables
3. ✅ Migrate bf_venues → venues table
4. ✅ Migrate bf_artists → artists table (is_claimed = false)
5. ✅ Create compatibility API layer

### **Phase 2: bndy-live Restoration (Week 2-3)**
1. ✅ Update bndy-live to use new venue API
2. ✅ Test venue view functionality
3. ✅ Update artist API integration
4. ✅ Verify map and list views work

### **Phase 3: bndy-backstage Migration (Week 3-4)**
1. ✅ Deploy bndy-backstage to AWS
2. ✅ Update connection to Aurora PostgreSQL
3. ✅ Create band management views/compatibility layer
4. ✅ Test localhost development environment

### **Phase 4: Admin Interface (Week 4)**
1. ✅ Create secret admin login in centrestage
2. ✅ Build artist/venue CRUD interface
3. ✅ Implement data cleanup tools
4. ✅ Data quality validation

### **Phase 5: Integration & Auth (Week 5-6)**
1. ✅ Design comprehensive auth Q&A
2. ✅ Plan authentication migration strategy
3. ✅ Test artist claiming workflow
4. ✅ Document final architecture

---

## 📋 **Critical Questions for Next Phase**

Based on your outcomes, I need to understand:

### **Authentication & Personas Q&A**
1. **Who are the different user types across both platforms?**
2. **How should claiming/management permissions work?**
3. **What's the authentication migration timeline?**
4. **How do roles translate between platforms?**

### **Data Cleanup Priorities**
1. **What are the main data quality issues you've identified?**
2. **How should artist/venue deduplication work?**
3. **What validation rules should the admin interface enforce?**

### **Platform Integration**
1. **When should events appear on both platforms?**
2. **How should the artist claiming process work for users?**
3. **What happens to existing bndy-backstage bands during migration?**

---

**Ready to proceed with schema deployment and start getting bndy-live venue view working again?** The unified schema is designed to support your immediate outcomes while providing a foundation for future enhancements.

*This outcome-focused approach prioritizes getting your platforms working over perfect schema design - we can refine and optimize after the core functionality is restored.*
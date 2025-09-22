# BNDY Unified Database Schema Design
## Aurora PostgreSQL Target Architecture

*Generated: 2025-09-22*

---

## 🎯 **Schema Design Principles**

### **Core Entity Consolidation Strategy**
1. **Single Source Truth**: Merge bf_artists + bf_bands + bndy_artists into unified `artists` table
2. **Claimed/Unclaimed Pattern**: Base data for bndy-live + extended data for bndy-core
3. **Google Places Integration**: Venues built on verified location data
4. **Global Song Catalog**: Spotify-enriched base songs with band customizations
5. **Extensible Design**: Support future features without breaking changes

### **Data Migration Priority**
- **PRESERVE**: All bf_* Firestore collections (1,011 documents)
- **DISMISS**: NEON test data (64 rows) - recreate after schema deployment
- **ENHANCE**: Add claiming, membership, and management features

---

## 📋 **Core Tables Schema**

### **1. artists**
*Unified entity combining bf_artists, bf_bands, and bndy_artists*

```sql
CREATE TABLE artists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Core Identity (from bf_artists baseline)
  name VARCHAR(255) NOT NULL,
  name_variants TEXT[] DEFAULT '{}',
  original_name VARCHAR(255),

  -- Location & Genre
  hometown VARCHAR(255),
  location VARCHAR(255), -- Legacy bf_artists.location field
  genres TEXT[] DEFAULT '{}',

  -- Profile Content
  description TEXT DEFAULT '',

  -- Social Media (unified structure)
  facebook_url TEXT,
  instagram_url TEXT,
  twitter_url TEXT,
  youtube_url TEXT,
  website_url TEXT,
  spotify_url TEXT,
  social_media_urls JSONB DEFAULT '[]', -- Array of {platform, url} objects

  -- Visual Identity
  avatar_url TEXT,
  header_image_url TEXT,
  profile_image_url TEXT, -- From venues structure

  -- Artist Configuration (from bndy_artists)
  artist_type artist_type_enum DEFAULT 'band',
  music_type TEXT[] DEFAULT '{"both"}',
  enable_multiple_formats BOOLEAN DEFAULT false,
  format_options JSONB DEFAULT '{}',

  -- Management Status
  is_claimed BOOLEAN DEFAULT false,
  claimed_at TIMESTAMP,
  claimed_by UUID REFERENCES users(id),

  -- Migration Tracking
  migrated_from_id VARCHAR(255), -- Original Firestore document ID
  migrated_at TIMESTAMP,
  source_collection VARCHAR(50), -- 'bf_artists', 'bf_bands', or 'bndy_artists'

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TYPE artist_type_enum AS ENUM ('band', 'solo', 'duo', 'dj', 'comedian', 'other');

-- Indexes
CREATE INDEX idx_artists_name ON artists (name);
CREATE INDEX idx_artists_claimed ON artists (is_claimed);
CREATE INDEX idx_artists_genres ON artists USING GIN (genres);
CREATE INDEX idx_artists_location ON artists (hometown, location);
CREATE INDEX idx_artists_source ON artists (source_collection, migrated_from_id);
```

### **2. venues**
*Google Places foundation with BNDY-specific metadata*

```sql
CREATE TABLE venues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Google Places Core Data
  name VARCHAR(255) NOT NULL,
  address TEXT NOT NULL,
  google_place_id VARCHAR(255) UNIQUE,
  latitude DECIMAL(10, 8) NOT NULL,
  longitude DECIMAL(11, 8) NOT NULL,

  -- Validation & Management
  validated BOOLEAN DEFAULT false,
  is_verified BOOLEAN DEFAULT false,
  is_claimed BOOLEAN DEFAULT false,
  claimed_at TIMESTAMP,
  claimed_by UUID REFERENCES users(id),

  -- Enhanced Venue Data
  name_variants TEXT[] DEFAULT '{}',
  phone VARCHAR(50) DEFAULT '',
  postcode VARCHAR(20) DEFAULT '',
  email VARCHAR(255) DEFAULT '',
  description TEXT DEFAULT '',

  -- Venue Features
  facilities TEXT[] DEFAULT '{}',

  -- Social Media
  social_media_urls JSONB DEFAULT '[]', -- Array of {platform, url} objects
  profile_image_url TEXT,

  -- Default Event Settings (from Q18 requirements)
  default_start_time TIME,
  default_end_time TIME,
  standard_ticketed BOOLEAN DEFAULT false,
  standard_ticket_information TEXT DEFAULT '',
  standard_ticket_url TEXT DEFAULT '',

  -- Migration Tracking
  migrated_from_id VARCHAR(255),
  source_collection VARCHAR(50) DEFAULT 'bf_venues',

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_venues_name ON venues (name);
CREATE INDEX idx_venues_location ON venues (latitude, longitude);
CREATE INDEX idx_venues_google_place ON venues (google_place_id);
CREATE INDEX idx_venues_claimed ON venues (is_claimed);
CREATE INDEX idx_venues_validated ON venues (validated);
```

### **3. base_songs**
*Global Spotify-enriched song catalog*

```sql
CREATE TABLE base_songs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Core Song Identity
  title VARCHAR(255) NOT NULL,
  artist VARCHAR(255) NOT NULL, -- Original artist name

  -- Spotify Integration
  spotify_uid VARCHAR(255) UNIQUE,
  preview_url TEXT,
  thumbnail TEXT,

  -- Musical Metadata
  duration_seconds INTEGER,
  key VARCHAR(50),
  bpm INTEGER,
  metadata_status metadata_status_enum DEFAULT 'pending',

  -- Management
  song_added_by UUID REFERENCES users(id),

  -- Migration Tracking
  migrated_from_id VARCHAR(255),

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TYPE metadata_status_enum AS ENUM ('pending', 'partial', 'complete', 'failed');

-- Indexes
CREATE INDEX idx_base_songs_title_artist ON base_songs (title, artist);
CREATE INDEX idx_base_songs_spotify ON base_songs (spotify_uid);
CREATE INDEX idx_base_songs_metadata_status ON base_songs (metadata_status);
```

### **4. events**
*Public event discovery + management features*

```sql
CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Event Core
  name VARCHAR(255) NOT NULL,
  description TEXT DEFAULT '',
  event_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME,

  -- Location
  venue_id UUID NOT NULL REFERENCES venues(id),
  venue_name VARCHAR(255) NOT NULL, -- Denormalized for performance
  latitude DECIMAL(10, 8) NOT NULL,
  longitude DECIMAL(11, 8) NOT NULL,

  -- Event Configuration
  is_open_mic BOOLEAN DEFAULT false,

  -- Ticketing
  ticketed BOOLEAN DEFAULT false,
  ticket_information TEXT DEFAULT '',
  ticket_url TEXT DEFAULT '',
  ticket_price DECIMAL(10, 2),

  -- URLs
  event_url TEXT DEFAULT '',

  -- Management
  status event_status_enum DEFAULT 'pending',
  source VARCHAR(50) DEFAULT 'bndy.live',

  -- Conflict Detection
  date_conflicts JSONB DEFAULT '[]',

  -- Associated Setlist (future feature from Q12)
  assigned_setlist_id UUID REFERENCES setlists(id),

  -- Migration Tracking
  migrated_from_id VARCHAR(255),

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TYPE event_status_enum AS ENUM ('pending', 'approved', 'rejected', 'cancelled', 'completed');

-- Indexes
CREATE INDEX idx_events_date ON events (event_date);
CREATE INDEX idx_events_venue ON events (venue_id);
CREATE INDEX idx_events_location ON events (latitude, longitude);
CREATE INDEX idx_events_status ON events (status);
CREATE INDEX idx_events_date_venue ON events (event_date, venue_id);
```

### **5. users**
*User accounts with role-based access*

```sql
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Firebase Auth Integration
  firebase_uid VARCHAR(255) UNIQUE NOT NULL,

  -- Profile
  email VARCHAR(255) UNIQUE NOT NULL,
  display_name VARCHAR(255),
  photo_url TEXT,
  email_verified BOOLEAN DEFAULT false,

  -- Authorization
  roles TEXT[] DEFAULT '{"user"}',

  -- Session Tracking
  last_login_at TIMESTAMP,

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_users_email ON users (email);
CREATE INDEX idx_users_firebase_uid ON users (firebase_uid);
CREATE INDEX idx_users_roles ON users USING GIN (roles);
```

---

## 🔗 **Relationship Tables**

### **6. event_artists**
*Many-to-many: Events can have multiple artists*

```sql
CREATE TABLE event_artists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  artist_id UUID NOT NULL REFERENCES artists(id) ON DELETE CASCADE,

  -- Artist Order/Billing
  artist_order INTEGER DEFAULT 1,
  is_headliner BOOLEAN DEFAULT false,

  -- Denormalized artist data (for performance in event lookups)
  artist_name VARCHAR(255) NOT NULL,
  artist_genres TEXT[] DEFAULT '{}',

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),

  UNIQUE(event_id, artist_id)
);

-- Indexes
CREATE INDEX idx_event_artists_event ON event_artists (event_id);
CREATE INDEX idx_event_artists_artist ON event_artists (artist_id);
```

### **7. artist_members**
*Band membership management*

```sql
CREATE TABLE artist_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id UUID NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- Membership Details
  role VARCHAR(100) DEFAULT 'member', -- 'owner', 'admin', 'member'
  instrument VARCHAR(100),
  status member_status_enum DEFAULT 'active',

  -- Invitation Management
  invited_by UUID REFERENCES users(id),
  invited_at TIMESTAMP,
  joined_at TIMESTAMP,

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),

  UNIQUE(artist_id, user_id)
);

CREATE TYPE member_status_enum AS ENUM ('invited', 'active', 'inactive', 'removed');

-- Indexes
CREATE INDEX idx_artist_members_artist ON artist_members (artist_id);
CREATE INDEX idx_artist_members_user ON artist_members (user_id);
CREATE INDEX idx_artist_members_role ON artist_members (role);
```

---

## 🎵 **Song Management Tables**

### **8. artist_songs**
*Band-specific song customizations from global catalog*

```sql
CREATE TABLE artist_songs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id UUID NOT NULL REFERENCES artists(id) ON DELETE CASCADE,
  base_song_id UUID NOT NULL REFERENCES base_songs(id) ON DELETE CASCADE,

  -- Custom Arrangements
  custom_title VARCHAR(255), -- Override base song title
  custom_key VARCHAR(50),
  custom_tempo INTEGER,
  custom_lyrics TEXT,
  custom_chords TEXT,
  arrangement_notes TEXT,

  -- Band Readiness Tracking
  overall_readiness readiness_enum DEFAULT 'learning',

  -- Song Pipeline Status
  pipeline_status pipeline_status_enum DEFAULT 'active',
  suggested_by UUID REFERENCES users(id),
  suggestion_reason TEXT,

  -- Voting (for new song additions)
  vote_count INTEGER DEFAULT 0,
  vote_threshold INTEGER DEFAULT 3,

  -- Timestamps
  added_at TIMESTAMP DEFAULT NOW(),
  last_practiced_at TIMESTAMP,
  first_performed_at TIMESTAMP,

  UNIQUE(artist_id, base_song_id)
);

CREATE TYPE readiness_enum AS ENUM ('suggested', 'learning', 'practice', 'ready', 'performance');
CREATE TYPE pipeline_status_enum AS ENUM ('suggested', 'active', 'ready', 'retired', 'vetoed');

-- Indexes
CREATE INDEX idx_artist_songs_artist ON artist_songs (artist_id);
CREATE INDEX idx_artist_songs_base_song ON artist_songs (base_song_id);
CREATE INDEX idx_artist_songs_readiness ON artist_songs (overall_readiness);
CREATE INDEX idx_artist_songs_pipeline ON artist_songs (pipeline_status);
```

### **9. song_readiness**
*Individual member readiness tracking*

```sql
CREATE TABLE song_readiness (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_song_id UUID NOT NULL REFERENCES artist_songs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- Readiness Level
  readiness readiness_enum DEFAULT 'learning',
  confidence_level INTEGER CHECK (confidence_level BETWEEN 1 AND 10),

  -- Notes
  notes TEXT,
  needs_practice BOOLEAN DEFAULT true,

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),

  UNIQUE(artist_song_id, user_id)
);

-- Indexes
CREATE INDEX idx_song_readiness_artist_song ON song_readiness (artist_song_id);
CREATE INDEX idx_song_readiness_user ON song_readiness (user_id);
CREATE INDEX idx_song_readiness_level ON song_readiness (readiness);
```

### **10. setlists**
*Context-based reusable setlists*

```sql
CREATE TABLE setlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  artist_id UUID NOT NULL REFERENCES artists(id) ON DELETE CASCADE,

  -- Setlist Identity
  name VARCHAR(255) NOT NULL,
  description TEXT,

  -- Context Configuration
  context_type setlist_context_enum NOT NULL,
  target_duration_minutes INTEGER,
  venue_type VARCHAR(100),
  audience_type VARCHAR(100),

  -- Setlist Structure
  set_count INTEGER DEFAULT 2,
  break_duration_minutes INTEGER DEFAULT 15,

  -- Usage Tracking
  times_used INTEGER DEFAULT 0,
  last_used_at TIMESTAMP,

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE TYPE setlist_context_enum AS ENUM ('wedding', 'pub', 'festival', 'private_party', 'themed', 'duration_based', 'general');

-- Indexes
CREATE INDEX idx_setlists_artist ON setlists (artist_id);
CREATE INDEX idx_setlists_context ON setlists (context_type);
CREATE INDEX idx_setlists_duration ON setlists (target_duration_minutes);
```

### **11. setlist_songs**
*Songs within setlists with ordering*

```sql
CREATE TABLE setlist_songs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  setlist_id UUID NOT NULL REFERENCES setlists(id) ON DELETE CASCADE,
  artist_song_id UUID NOT NULL REFERENCES artist_songs(id) ON DELETE CASCADE,

  -- Position in Setlist
  set_number INTEGER NOT NULL, -- 1, 2, 3 for multiple sets
  song_order INTEGER NOT NULL,

  -- Song Metadata (denormalized for performance)
  song_title VARCHAR(255) NOT NULL,
  estimated_duration_seconds INTEGER,

  -- Timestamps
  created_at TIMESTAMP DEFAULT NOW(),

  UNIQUE(setlist_id, set_number, song_order)
);

-- Indexes
CREATE INDEX idx_setlist_songs_setlist ON setlist_songs (setlist_id);
CREATE INDEX idx_setlist_songs_artist_song ON setlist_songs (artist_song_id);
CREATE INDEX idx_setlist_songs_order ON setlist_songs (setlist_id, set_number, song_order);
```

---

## 🔧 **Supporting Tables**

### **12. migrations**
*Track data migration progress*

```sql
CREATE TABLE migrations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  -- Migration Details
  source_system VARCHAR(50) NOT NULL, -- 'firestore', 'neon'
  source_collection VARCHAR(100) NOT NULL,
  target_table VARCHAR(100) NOT NULL,

  -- Progress Tracking
  total_records INTEGER,
  migrated_records INTEGER DEFAULT 0,
  failed_records INTEGER DEFAULT 0,
  status migration_status_enum DEFAULT 'pending',

  -- Error Handling
  error_log JSONB DEFAULT '[]',

  -- Timestamps
  started_at TIMESTAMP,
  completed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

CREATE TYPE migration_status_enum AS ENUM ('pending', 'in_progress', 'completed', 'failed', 'partial');

-- Indexes
CREATE INDEX idx_migrations_status ON migrations (status);
CREATE INDEX idx_migrations_source ON migrations (source_system, source_collection);
```

---

## 📊 **Data Migration Mapping**

### **Artist Consolidation Strategy**

| Source Collection | Target | Count | Status | Notes |
|------------------|--------|-------|--------|-------|
| `bf_artists` | `artists` | 272 | Preserve | Base data, `is_claimed = false` |
| `bf_bands` | `artists` | 4 | Merge | Management data, `is_claimed = true` |
| `bndy_artists` | `artists` | 1 | Merge | New structure, `is_claimed = true` |

### **Migration Field Mapping**

```sql
-- bf_artists → artists
INSERT INTO artists (
  name, name_variants, original_name, location, genres, description,
  facebook_url, instagram_url, website_url, social_media_urls,
  is_claimed, migrated_from_id, source_collection
) SELECT
  name, name_variants, original_name, location, genres, description,
  facebook_url, instagram_url, website_url, social_media_urls,
  false, id, 'bf_artists'
FROM bf_artists_import;

-- bf_bands → artists (merge with existing or create new)
-- bndy_artists → artists (merge with existing or create new)
```

---

## 🎯 **Implementation Phases**

### **Phase 1: Core Schema Deployment**
1. Create Aurora PostgreSQL database
2. Deploy core tables (artists, venues, events, users)
3. Set up basic indexes and constraints

### **Phase 2: Data Migration**
1. Migrate bf_artists → artists (unclaimed)
2. Migrate bf_venues → venues
3. Migrate bf_events → events + event_artists
4. Migrate bndy_users → users

### **Phase 3: Song Management**
1. Migrate bf_base_songs → base_songs
2. Set up artist_songs, setlists structure
3. Migrate rewired_setlist as example

### **Phase 4: Claimed Entity Integration**
1. Merge bf_bands → artists (claimed)
2. Merge bndy_artists → artists (claimed)
3. Set up artist_members relationships

### **Phase 5: Advanced Features**
1. Implement song readiness tracking
2. Deploy setlist management
3. Add event-setlist linking

---

## ✅ **Schema Validation Checklist**

- [x] **Single artist entity** with claimed/unclaimed pattern
- [x] **Google Places venue foundation** with BNDY metadata
- [x] **Global song catalog** with band customizations
- [x] **Context-based setlists** (wedding/pub/themed)
- [x] **Event-setlist linking** capability (Q12 requirement)
- [x] **Band member management** with invitations
- [x] **Song readiness tracking** per member
- [x] **Migration tracking** for all legacy data
- [x] **Extensible design** for future features
- [x] **Performance optimization** with proper indexes

**Target Database**: Aurora PostgreSQL Serverless v2
**Estimated Migration Size**: ~1MB (very manageable)
**Estimated Migration Time**: 2-4 hours

---

*This schema design consolidates all BNDY platform data into a unified, scalable Aurora PostgreSQL database that supports both bndy-live (discovery) and bndy-core (management) platforms while preserving all existing data and enabling future feature development.*
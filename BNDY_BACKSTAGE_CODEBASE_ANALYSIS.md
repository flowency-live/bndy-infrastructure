# BNDY-Backstage Codebase Analysis
## NEON PostgreSQL + Drizzle ORM Data Management Platform & Unified Schema Compatibility

*Generated: 2025-09-22*

---

## 🏗️ **Application Architecture Overview**

### **Technology Stack**
- **Backend**: Node.js + Express with TypeScript
- **Frontend**: React 18 + Vite with TypeScript
- **Database**: NEON PostgreSQL with Drizzle ORM
- **Authentication**: Supabase Auth (JWT-based)
- **State Management**: TanStack Query (React Query) + React Context
- **Routing**: Wouter (lightweight router)
- **UI**: Radix UI + Tailwind CSS
- **External APIs**: Spotify Web API, Google Calendar API

### **Core Application Purpose**
**bndy-backstage is a multi-tenant band management platform** that provides:
- **Multi-band support** - users can be members of multiple bands
- **Calendar management** with event types (practice, gig, recording, unavailable)
- **Song management** with Spotify integration and readiness tracking
- **Band member collaboration** with invitation system
- **External calendar integration** (Google Calendar, Outlook, Apple)
- **Role-based permissions** (owner, admin, member)

---

## 📊 **Database Schema Analysis (Drizzle ORM)**

### **Multi-Tenant Architecture**

| Table | Purpose | Key Features | Relationships |
|-------|---------|-------------|---------------|
| `users` | Platform users | Supabase Auth integration, profile completion | 1:M with userBands |
| `bands` | Band entities | Slugs, allowed event types, creator tracking | 1:M with userBands, events, songs |
| `userBands` | Band membership | Role-based (owner/admin/member), display customization | Junction table users ↔ bands |
| `events` | Calendar events | XOR constraint (band events OR user events), event types | Belongs to band OR user |
| `songs` | Practice list | Spotify integration, band-scoped | Belongs to band |
| `songReadiness` | Member readiness | Red/amber/green status per member per song | Links songs ↔ userBands |
| `invitations` | Band invites | Token-based, phone/email invites | Links bands ↔ users |

### **Key Schema Features**

#### **1. XOR Event Ownership**
```sql
-- Events can belong to either a band OR a user (personal events)
CHECK ((bandId IS NOT NULL AND ownerUserId IS NULL) OR
       (bandId IS NULL AND ownerUserId IS NOT NULL))
```

#### **2. Multi-Tenant Band Memberships**
```sql
-- Users can belong to multiple bands with different roles/display settings
userBands {
  userId: references users(id),
  bandId: references bands(id),
  role: 'owner' | 'admin' | 'member',
  displayName: text, -- Custom display name per band
  icon: text,        -- Custom icon per band
  color: text        -- Custom color per band
}
```

#### **3. Band-Scoped Data Access**
All core entities (events, songs, readiness) are scoped to specific bands, enforcing data isolation.

---

## 🔗 **Data Access Patterns**

### **Service Layer Architecture (Express Routes)**

#### **Authentication & Authorization Flow**
```typescript
// Multi-layer security
1. authenticateSupabaseJWT      // Verify JWT and get user
2. requireMembership           // Verify user belongs to band
3. Band-scoped data access     // All queries include bandId
```

#### **API Endpoint Structure**
```
/api/me                        # User profile management
/api/bands                     # Band CRUD operations
/api/bands/:bandId/members     # Band membership management
/api/bands/:bandId/events      # Band events (+ personal events)
/api/bands/:bandId/songs       # Practice list management
/api/bands/:bandId/calendar    # Unified calendar view
/api/spotify/*                 # Spotify integration
```

### **Data Access Layer (Storage Class)**

#### **Band-Scoped Operations**
```typescript
// All operations require bandId for security
getEvents(bandId: string): Promise<Event[]>
getSongs(bandId: string): Promise<Song[]>
getBandMembers(bandId: string): Promise<UserBand[]>

// Cross-band data access (for personal calendar)
getOtherBandEvents(userId: string, excludeBandId: string)
getUnifiedCalendar(bandId: string, startDate: string, endDate: string)
```

#### **Multi-Tenant User Operations**
```typescript
// Users can belong to multiple bands
getUserBands(userId: string): Promise<(UserBand & { band: Band })[]>
createBand(band: InsertBand, creatorUserId: string): Promise<Band>
addUserToBand(userId: string, bandId: string, membership: InsertUserBand)
```

### **Query Patterns & Performance**

#### **High-Traffic Query Patterns**
```typescript
// Band events with date range filtering
where(eq(events.bandId, bandId))
  .where(and(
    gte(events.date, startDate),
    lte(events.date, endDate)
  ))

// Songs with readiness tracking
SELECT songs.*, songReadiness.*, userBands.*
FROM songs
LEFT JOIN songReadiness ON songs.id = songReadiness.songId
LEFT JOIN userBands ON songReadiness.membershipId = userBands.id
WHERE songs.bandId = ?
```

#### **Security Enforcement**
- **All endpoints require JWT authentication**
- **Band membership verification on every request**
- **No cross-band data leakage** (all queries scoped by bandId)
- **Role-based permissions** for admin operations

---

## 📱 **Frontend Data Consumption Patterns**

### **State Management Architecture**

#### **Authentication Layer**
```typescript
// Supabase Auth integration
SupabaseAuthProvider → UserProvider → BandGate → Pages
```

#### **Data Fetching Strategy**
```typescript
// TanStack Query for server state
const { data: songs } = useQuery({
  queryKey: ["/api/bands", bandId, "songs"],
  queryFn: () => fetch(`/api/bands/${bandId}/songs`),
  enabled: !!session?.access_token && !!bandId
});
```

### **Component Architecture**

#### **Band-Scoped Pages**
```typescript
// All main pages require band context
<BandGate>
  {({ bandId, membership }) => (
    <AppLayout bandId={bandId} membership={membership}>
      <Songs bandId={bandId} membership={membership} />
    </AppLayout>
  )}
</BandGate>
```

#### **Key User Flows**

**1. Song Management Flow**
```typescript
// Add song → Spotify search → Add to practice list → Track readiness
1. AddSongModal → Spotify API search
2. POST /api/bands/:bandId/songs (with Spotify metadata)
3. Real-time readiness updates via PUT requests
4. Optional Spotify playlist sync
```

**2. Event Management Flow**
```typescript
// Create event → Conflict checking → Calendar integration
1. EventModal with type selection (practice/gig/unavailable)
2. POST /api/bands/:bandId/events/check-conflicts
3. POST /api/bands/:bandId/events
4. Calendar export/sync capabilities
```

**3. Multi-Band User Experience**
```typescript
// Band switching preserves context
BandSwitcher → Updates URL + Query Keys → Refetches band-scoped data
```

---

## 🎵 **Core Feature Analysis**

### **1. Song Management System**
- **Spotify Integration**: Search, metadata enrichment, playlist sync
- **Practice List**: Band-specific song collection
- **Readiness Tracking**: Red/amber/green status per member per song
- **Veto System**: Members can veto songs they don't want to play

### **2. Multi-Tenant Event System**
- **Band Events**: Practice, meetings, gigs, festivals
- **Personal Events**: Unavailable days (user-specific)
- **Cross-Band Visibility**: See conflicts from other bands you're in
- **Event Types**: Configurable per band (practice, gig, etc.)

### **3. Band Management**
- **Multi-Band Membership**: Users can belong to multiple bands
- **Role-Based Access**: Owner, admin, member permissions
- **Invitation System**: Token-based invites via phone/email
- **Custom Branding**: Per-band display names, colors, icons

### **4. Calendar Integration**
- **Unified Calendar**: Band events + personal events + other band conflicts
- **Export Capabilities**: iCal export for external calendar apps
- **External Sync**: Google Calendar, Outlook integration (planned)

---

## ⚠️ **Compatibility Analysis with Unified Schema**

### **🟢 EXCELLENT Compatibility Areas**

#### **1. Multi-Tenant Architecture Alignment**
```typescript
// CURRENT: bndy-backstage schema
users → userBands ← bands  // Multi-tenant band membership

// UNIFIED SCHEMA: Perfect match
users → artist_members ← artists  // Same pattern, different naming
```

#### **2. Song Management Compatibility**
```typescript
// CURRENT: Band-scoped songs with Spotify integration
songs {
  bandId: string,
  spotifyId: string,
  title: string,
  artist: string
}

// UNIFIED SCHEMA: Perfect match with base_songs concept
base_songs {  // Global Spotify catalog
  spotify_uid: string,
  title: string,
  artist: string
}
artist_songs {  // Band-specific customizations
  artist_id: UUID,
  base_song_id: UUID,
  overall_readiness: readiness_enum
}
```

#### **3. Event Management Structure**
```typescript
// CURRENT: Band events vs user events
events {
  bandId: string | null,     // XOR with ownerUserId
  ownerUserId: string | null, // XOR with bandId
  type: 'practice' | 'gig' | 'unavailable'
}

// UNIFIED SCHEMA: Compatible structure
events {
  venue_id: UUID,
  status: event_status_enum,
  // Artist relationship via event_artists table
}
```

### **🟡 MODERATE Compatibility Issues**

#### **1. User Authentication Integration**
```typescript
// CURRENT: Supabase Auth integration
users {
  supabaseId: text UNIQUE,  // ⚠️ Supabase-specific
  email: text,
  phone: text
}

// UNIFIED SCHEMA: Firebase Auth focused
users {
  firebase_uid: VARCHAR(255) UNIQUE,  // ⚠️ Firebase-specific
  email: VARCHAR(255),
  // No phone field
}
```

#### **2. Band vs Artist Terminology**
```typescript
// CURRENT: "Bands" with multi-member support
bands {
  name: text,
  slug: text,
  allowedEventTypes: text[]
}

// UNIFIED SCHEMA: "Artists" (can represent bands)
artists {
  name: VARCHAR(255),
  artist_type: artist_type_enum,  // 'band' option available
  is_claimed: BOOLEAN
}
```

### **🔴 BREAKING Changes Required**

#### **1. Personal Events Architecture**
```typescript
// CURRENT: User events separate from band events
events WHERE ownerUserId IS NOT NULL  // Personal events

// UNIFIED SCHEMA: Events are artist/venue focused
events {
  // No personal/unavailable event concept
  // Would need new table for user availability
}
```

#### **2. Role-Based Permissions**
```typescript
// CURRENT: Rich role system
userBands {
  role: 'owner' | 'admin' | 'member',
  displayName: text,
  icon: text,
  color: text
}

// UNIFIED SCHEMA: Basic membership
artist_members {
  role: VARCHAR(100),  // Generic role field
  instrument: VARCHAR(100),
  // No display customization fields
}
```

#### **3. Multi-Band User Experience**
```typescript
// CURRENT: Users actively switch between multiple bands
// Each band has separate events, songs, members

// UNIFIED SCHEMA: Artist-centric (one primary artist per user?)
// May not support multi-artist membership well
```

---

## 🚨 **Critical Migration Challenges**

### **1. Authentication System Migration**
- **Current**: Supabase Auth with JWT tokens
- **Target**: Firebase Auth integration required
- **Challenge**: User account migration + token refresh

### **2. Personal Events/Unavailability**
- **Current**: Personal events (unavailable days) are core feature
- **Target**: No equivalent in unified schema
- **Solution**: Need additional user_availability table

### **3. Multi-Band Membership**
- **Current**: Users belong to multiple bands simultaneously
- **Target**: Artist-member relationships may not support multi-membership
- **Challenge**: Preserve multi-band user experience

### **4. Spotify Integration**
- **Current**: Direct Spotify API integration with user tokens
- **Target**: Global base_songs catalog approach
- **Migration**: Need to map existing songs to unified catalog

---

## 📋 **Q&A: Critical Application Understanding**

### **Q1: Multi-Tenant Band Architecture**
**Q**: How does bndy-backstage handle users belonging to multiple bands?
**A**: Users have separate memberships in the `userBands` table, each with custom display settings (name, icon, color) and role permissions. All data access is band-scoped through middleware.

### **Q2: Personal vs Band Events**
**Q**: How are personal events (unavailable days) different from band events?
**A**: Events use XOR constraint - either `bandId` OR `ownerUserId` is set. Personal events (type='unavailable') are user-owned and visible across all their bands to show conflicts.

### **Q3: Song Readiness System**
**Q**: How does the collaborative song learning system work?
**A**: Each song in a band's practice list has individual readiness tracking (red/amber/green) per member. Members can also veto songs. The system supports Spotify playlist sync for practice.

### **Q4: Band Permission Model**
**Q**: What can different roles do in bands?
**A**:
- **Owner**: Full control, can delete band
- **Admin**: Manage members, send invites, update band settings
- **Member**: Add songs, create events, track readiness

### **Q5: Cross-Band Data Visibility**
**Q**: Can users see events from their other bands?
**A**: Yes, the unified calendar shows: current band events + personal unavailable days + events from other bands they're in (for conflict detection).

---

## ✅ **Unified Schema Enhancement Recommendations**

### **1. Add Personal Events Support**
```sql
CREATE TABLE user_availability (
  id UUID PRIMARY KEY,
  user_id UUID REFERENCES users(id),
  date DATE NOT NULL,
  end_date DATE,
  reason VARCHAR(255),
  all_day BOOLEAN DEFAULT true
);
```

### **2. Support Multi-Artist Membership**
```sql
-- Enhance artist_members to support multi-membership
ALTER TABLE artist_members ADD COLUMN display_preferences JSONB;
-- Store: displayName, icon, color per membership
```

### **3. Preserve Event Type Configuration**
```sql
ALTER TABLE artists ADD COLUMN allowed_event_types TEXT[];
-- Similar to bands.allowedEventTypes
```

### **4. Authentication Flexibility**
```sql
ALTER TABLE users ADD COLUMN supabase_id VARCHAR(255) UNIQUE;
-- Support both Firebase and Supabase during migration
```

---

## 🎯 **Migration Strategy Recommendations**

### **Phase 1: Schema Enhancement**
1. Add personal events/availability tables to unified schema
2. Enhance artist_members with multi-membership support
3. Add authentication flexibility (Firebase + Supabase)

### **Phase 2: Data Migration**
1. Migrate users (Supabase ID → Firebase mapping)
2. Migrate bands → artists (preserve multi-member structure)
3. Migrate songs to base_songs + artist_songs structure
4. Migrate events (band events + personal events)

### **Phase 3: API Migration**
1. Create compatibility API layer
2. Update authentication middleware
3. Preserve band-scoped data access patterns
4. Maintain role-based permissions

### **Phase 4: Feature Preservation**
1. Multi-band user switching
2. Personal event conflict detection
3. Spotify integration with unified catalog
4. Role-based permissions and display customization

---

## 🔧 **Critical Success Factors**

### **Must Preserve**
1. **Multi-band membership** - Core user experience
2. **Personal events/unavailability** - Essential for conflict detection
3. **Role-based permissions** - Security and collaboration model
4. **Spotify integration** - Key differentiator
5. **Band-scoped data isolation** - Security requirement

### **Can Enhance**
1. **Song catalog efficiency** - Unified base_songs will improve performance
2. **Cross-platform artist claiming** - Integration with bndy-live
3. **Event visibility** - Public gigs visible on bndy-live
4. **Venue integration** - Google Places integration from bndy-live

### **Migration Priorities**
1. **Preserve user experience** - Multi-band switching must work
2. **Maintain data security** - Band isolation and role permissions
3. **Enable cross-platform features** - Artist claiming, public events
4. **Improve performance** - Unified song catalog, better indexes

---

## 📊 **Feature Comparison: bndy-backstage vs bndy-live**

| Feature | bndy-backstage | bndy-live | Unified Schema Support |
|---------|----------------|-----------|----------------------|
| **Event Discovery** | Private band events | Public event map | ✅ Events table |
| **Artist Profiles** | Band membership mgmt | Public artist display | ✅ Artists + claiming |
| **Venue Data** | Simple location text | Google Places integration | ✅ Venues table |
| **Song Management** | Spotify practice lists | None | ✅ Base + artist songs |
| **Multi-Band Support** | ✅ Core feature | ❌ Not applicable | ⚠️ Needs enhancement |
| **Authentication** | Supabase Auth | Firebase Auth | ⚠️ Migration required |
| **Personal Events** | ✅ Unavailable days | ❌ Not needed | ❌ Missing from schema |

---

## 🎯 **Next Steps**

1. **Enhance unified schema** to support bndy-backstage requirements
2. **Design authentication migration** (Supabase → Firebase)
3. **Plan multi-band membership preservation**
4. **Create API compatibility layer**
5. **Test cross-platform artist claiming workflow**

The bndy-backstage analysis reveals a **sophisticated multi-tenant band management platform** with advanced features that will enhance the unified schema. Key challenges are preserving the multi-band user experience and personal events system while enabling cross-platform integration.

---

*This analysis provides comprehensive understanding of how bndy-backstage's advanced band management features can be preserved and enhanced in the unified database schema while enabling integration with bndy-live's public discovery platform.*
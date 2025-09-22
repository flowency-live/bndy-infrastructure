# BNDY.Live Codebase Analysis
## Firebase Data Consumption Patterns & Unified Schema Compatibility

*Generated: 2025-09-22*

---

## 🏗️ **Application Architecture Overview**

### **Technology Stack**
- **Framework**: Next.js 15.1.7 with TypeScript
- **Database**: Firebase Firestore (bandflow2025 project)
- **Authentication**: Firebase Auth
- **Maps**: Google Maps API + Leaflet with MapTiler
- **UI**: Tailwind CSS + Radix UI components
- **State Management**: React Context (EventsContext, AuthContext)

### **Core Application Purpose**
**bndy.live is a public event discovery platform** that:
- Displays live music events on interactive maps
- Provides list view with filtering by location, date, and genre
- Enables event creation through admin interface
- Shows artist and venue profiles
- No authentication required for browsing (public discovery)

---

## 📊 **Firebase Data Consumption Analysis**

### **Collection Usage Mapping**

| Firestore Collection | Usage Pattern | Key Queries | Data Access Method |
|---------------------|---------------|-------------|-------------------|
| `bf_events` | **PRIMARY** - Core app functionality | Date range, venue, artist filters | Direct queries + real-time |
| `bf_venues` | **PRIMARY** - Location lookup & display | By ID, Google Place ID, name search | Direct queries + caching |
| `bf_artists` | **PRIMARY** - Artist profiles & event display | By ID, name search | Direct queries |
| `bf_users` | **MINIMAL** - Admin authentication only | By UID | Firebase Auth integration |

### **Data Relationship Patterns**

#### **1. Events as Central Entity**
Events contain **embedded artist and venue data** for performance:

```typescript
// Event structure in bf_events collection
Event {
  id: string,
  name: string,
  date: string,
  startTime: string,
  venueId: string,        // Reference to bf_venues
  venueName: string,      // DENORMALIZED venue name
  artistIds: string[],    // Array of references to bf_artists
  artists: Artist[],      // EMBEDDED artist objects (full data)
  venue: Venue,          // EMBEDDED venue object (full data)
  location: { lat, lng }, // DENORMALIZED from venue
  // ... other fields
}
```

#### **2. Artist Data Flow**
```typescript
// From event-service.ts queries
1. Load events with embedded artist data
2. Extract artistIds[0] for main artist
3. Separate getArtistById() call for profile pages
4. Artist subcollections: members, songs, invites, setlists (not used in bndy.live)
```

#### **3. Venue Data Flow**
```typescript
// From venue-service.ts
1. Events contain embedded venue objects
2. Separate getVenueById() for venue profile pages
3. Google Places integration for new venue discovery
4. Name + Google Place ID uniqueness checking
```

---

## 🔍 **Query Patterns & Performance**

### **High-Traffic Query Patterns**

#### **Event Loading (Core Functionality)**
```typescript
// From event-service.ts - Main application queries
const eventsQuery = query(
  collection(db, 'bf_events'),
  where('date', '>=', dateFilter),      // Future events only
  orderBy('date', 'asc'),               // Chronological order
  limit(maxEvents)                      // Performance limit
);

// Specialized queries
where('venueId', '==', venueId)         // Events by venue
where('artistIds', 'array-contains', artistId) // Events by artist
where('date', '==', specificDate)      // Events for specific date
```

#### **Search Functionality**
```typescript
// Artist search - Client-side filtering (inefficient)
const artistsSnapshot = await getDocs(collection(db, 'bf_artists'));
const filtered = artistsSnapshot.docs.filter(doc => {
  const name = doc.data().name as string;
  return name.toLowerCase().includes(searchTerm.toLowerCase());
});

// Venue search - Similar client-side filtering pattern
```

### **Performance Bottlenecks Identified**

1. **Client-side filtering** for search (should use Firestore queries or search index)
2. **Full collection reads** for artist/venue searches
3. **Missing indexes** for complex compound queries
4. **No caching strategy** for static data (venues, artists)

---

## 🔗 **Data Access Layers**

### **Service Layer Architecture**
```
src/lib/services/
├── firestore.ts          # Basic CRUD operations
├── event-service.ts      # Event queries & filtering
├── artist-service.ts     # Artist management
├── venue-service.ts      # Venue management + Google Places
└── places-service.ts     # Google Places API integration
```

### **Context Layer (State Management)**
```typescript
// EventsContext.tsx - Primary data flow
const EventsContext = {
  events: Event[],              // Filtered events (by location/radius)
  allEvents: Event[],           // All events (for date filtering)
  filteredEvents: Event[],      // Final filtered result
  userLocation: LatLng,         // Geolocation
  selectedLocation: LatLng,     // User-selected location
  radius: number,               // Search radius (miles)
  dateRange: string            // Date filter
}
```

### **Key Data Access Methods**

#### **Event Queries**
```typescript
// Primary application queries
getEvents(location, radius, dateStart, maxEvents)     // Map/list view
getAllEvents(dateStart)                               // All events for filtering
getEventsForArtist(artistId, includeNotMain)        // Artist profile
getEventsForVenue(venueId, dateStart)               // Venue profile
getEventsForDate(date)                               // Specific date
checkEventConflicts(venue, artists, date)           // Admin validation
```

#### **Reference Resolution**
```typescript
// Individual entity lookups
getArtistById(artistId)       // Artist profile pages
getVenueById(venueId)         // Venue profile pages
getAllArtists()               // Admin tables
getAllVenues()                // Admin tables
```

---

## 📱 **UI Data Consumption Patterns**

### **Event Display Components**

#### **List View (EventCard.tsx)**
```typescript
// Minimal data usage - uses denormalized fields
event.name                    // Direct from event
event.venueName              // Denormalized venue name
event.startTime              // Direct from event
event.ticketed               // Direct from event
event.ticketinformation      // Direct from event
```

#### **Map View (EventMarkerLayer.tsx)**
```typescript
// Uses embedded location data
event.location.lat           // Denormalized from venue
event.location.lng           // Denormalized from venue
event.name                   // Event title for markers
```

#### **Detailed View (EventInfoOverlay.tsx)**
```typescript
// Fetches related entities on-demand
getArtistById(event.artistIds[0])        // Main artist details
getVenueById(event.venueId)              // Full venue details
getSocialMediaURLs(artist)               // Social media integration
```

### **Admin Interface Data Patterns**

#### **Event Creation Wizard**
```typescript
// Real-time lookups during creation
searchArtists(searchTerm)     // Artist autocomplete
searchVenues(searchTerm)      // Venue autocomplete (+ Google Places)
checkEventConflicts()         // Duplicate prevention
```

#### **Admin Tables**
```typescript
getAllArtists()               // Full artist list
getAllVenues()                // Full venue list
getAllEvents()                // Event management
```

---

## ⚠️ **Compatibility Issues with Unified Schema**

### **CRITICAL: Field Mapping Conflicts**

#### **1. Artist Data Structure Conflicts**
```typescript
// CURRENT: bndy.live expects (bf_artists structure)
Artist {
  id: string,
  name: string,
  nameVariants?: string[],
  socialMediaURLs?: SocialMediaURL[],
  genres?: string[],
  location?: string,           // ⚠️ String field
  // Legacy fields still used:
  facebookUrl?: string,        // ⚠️ Legacy social media
  instagramUrl?: string,       // ⚠️ Legacy social media
  websiteUrl?: string,         // ⚠️ Legacy social media
  profileImageUrl?: string
}

// UNIFIED SCHEMA: Different structure
artists {
  hometown VARCHAR(255),       // ⚠️ Was 'location' string
  facebook_url TEXT,           // ⚠️ Different naming convention
  is_claimed BOOLEAN,          // ⚠️ New field not in current app
  artist_type artist_type_enum // ⚠️ New field not in current app
}
```

#### **2. Venue Data Structure Conflicts**
```typescript
// CURRENT: bndy.live expects
Venue {
  id: string,
  name: string,
  address: string,
  location: { lat: number, lng: number },  // ⚠️ Object structure
  googlePlaceId?: string,
  validated: boolean,
  standardTicketed?: boolean,              // ⚠️ Different naming
  standardTicketInformation?: string       // ⚠️ Different naming
}

// UNIFIED SCHEMA: Flattened structure
venues {
  latitude DECIMAL(10, 8),                 // ⚠️ Separate lat/lng fields
  longitude DECIMAL(11, 8),
  standard_ticketed BOOLEAN,               // ⚠️ Snake_case naming
  standard_ticket_information TEXT         // ⚠️ Snake_case naming
}
```

#### **3. Event Data Embedded vs Relational**
```typescript
// CURRENT: Events contain embedded artist/venue data
Event {
  artists: Artist[],           // ⚠️ Full embedded objects
  venue: Venue,               // ⚠️ Full embedded object
  venueName: string,          // ⚠️ Denormalized venue name
  location: { lat, lng }      // ⚠️ Denormalized venue location
}

// UNIFIED SCHEMA: Relational references only
events {
  venue_id UUID,              // ⚠️ Reference only
  venue_name VARCHAR(255),    // ⚠️ Denormalized (OK)
  latitude DECIMAL,           // ⚠️ Denormalized (OK)
  longitude DECIMAL           // ⚠️ Denormalized (OK)
}
// Artists via event_artists junction table ⚠️ No embedded data
```

### **CRITICAL: Query Pattern Compatibility**

#### **1. Search Functionality Broken**
```typescript
// CURRENT: Client-side filtering on Firestore
const filtered = docs.filter(doc =>
  doc.data().name.toLowerCase().includes(searchTerm.toLowerCase())
);

// UNIFIED SCHEMA: Requires SQL ILIKE queries
SELECT * FROM artists WHERE name ILIKE '%searchterm%';
```

#### **2. Social Media URL Structure Change**
```typescript
// CURRENT: Multiple approaches (legacy + unified)
getSocialMediaURLs(artist) // Handles both legacy and new formats

// UNIFIED SCHEMA: Single JSONB field
social_media_urls JSONB DEFAULT '[]'
```

#### **3. Geographic Queries**
```typescript
// CURRENT: Client-side distance filtering
const distance = calculateDistance(userLat, userLng, event.location.lat, event.location.lng);
return distance <= radius;

// UNIFIED SCHEMA: Requires PostGIS or similar
ST_DWithin(ST_Point(longitude, latitude), ST_Point(userLng, userLat), radius)
```

---

## 🚨 **Breaking Changes Required**

### **1. Data Access Layer Rewrite**
- **Replace Firestore SDK** with PostgreSQL client (pg)
- **Rewrite all service methods** from Firestore queries to SQL
- **Update TypeScript interfaces** to match unified schema

### **2. Search Implementation**
- **Replace client-side filtering** with PostgreSQL full-text search
- **Add search indexes** for performance
- **Implement fuzzy matching** for artist/venue names

### **3. Geographic Data Handling**
- **Update location object structure** `{lat, lng}` → separate fields
- **Implement server-side distance calculation** (PostGIS)
- **Update map integration** to handle new data format

### **4. Social Media URL Migration**
- **Migrate legacy social URLs** to unified JSONB structure
- **Update helper functions** (getSocialMediaURLs)
- **Handle backward compatibility** during transition

---

## 🔧 **Migration Strategy Recommendations**

### **Phase 1: Database Migration**
1. Migrate Firestore data to Aurora PostgreSQL
2. Transform embedded objects to relational structure
3. Preserve denormalized fields for performance

### **Phase 2: API Layer Creation**
1. Create REST/GraphQL API for bndy.live data access
2. Maintain Firestore-like response format initially
3. Implement caching for performance

### **Phase 3: Application Adaptation**
1. Replace Firestore SDK with HTTP client
2. Update TypeScript interfaces gradually
3. Implement search endpoints

### **Phase 4: Performance Optimization**
1. Add PostgreSQL indexes for common queries
2. Implement Redis caching
3. Optimize geographic queries with PostGIS

---

## 📋 **Q&A: Critical Application Understanding**

### **Q1: Event Data Denormalization**
**Q**: Why does bndy.live embed full artist and venue objects in events?
**A**: Performance optimization for map/list views. Avoids N+1 queries when displaying hundreds of events with their associated artists/venues.

### **Q2: Search Limitations**
**Q**: Why is search implemented with client-side filtering?
**A**: Firestore limitations for complex text search. The app downloads all artists/venues and filters in JavaScript - not scalable.

### **Q3: Google Places Integration**
**Q**: How are new venues discovered and created?
**A**: Real-time Google Places API search during event creation. Venues are checked for duplicates by googlePlaceId before creation.

### **Q4: Artist Subcollections Usage**
**Q**: Does bndy.live use the artist members/songs/setlists subcollections?
**A**: **NO** - bndy.live only reads basic artist profile data. Subcollections are for bndy-core management features.

### **Q5: Authentication Scope**
**Q**: What authentication features does bndy.live use?
**A**: Very minimal - only for admin event creation. Public browsing requires no authentication.

---

## ✅ **Critical Success Factors for Migration**

### **Must Preserve**
1. **Map performance** - Events must load quickly with location data
2. **Search functionality** - Artist/venue search must work (currently broken anyway)
3. **Event filtering** - Date/location/genre filters
4. **Google Places integration** - New venue discovery

### **Can Improve**
1. **Search performance** - PostgreSQL full-text search will be faster
2. **Query optimization** - Proper indexing vs Firestore limitations
3. **Caching strategy** - Redis for static artist/venue data

### **Compatibility Requirements**
1. **TypeScript interfaces** must be updated gradually
2. **API response format** should initially match Firestore structure
3. **Front-end changes** should be minimal during initial migration

---

## 🎯 **Next Steps**

1. **Review unified schema** against bndy.live requirements
2. **Design API layer** to maintain compatibility
3. **Plan migration sequence** to minimize downtime
4. **Test geographic query performance** in PostgreSQL

The codebase analysis reveals that bndy.live is a **read-heavy public discovery platform** with specific performance requirements around geographic data and embedded objects. The unified schema will need careful API design to maintain compatibility while enabling the management features required by bndy-core.

---

*This analysis provides the foundation for understanding how the unified database schema must support bndy.live's current functionality while enabling bndy-core's management capabilities.*
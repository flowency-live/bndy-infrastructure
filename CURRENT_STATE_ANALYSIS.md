# BNDY Platform Current State Analysis

## 🎯 Current Reality (Updated from Q&A)

### Platform Status
- **Nothing is currently running in production** ✅
- **Restarting development** after few months hiatus
- **Good position** to consolidate and redesign data layer

### Two Distinct Platforms

#### 1. **bndy-live** (Consumer/Discovery Platform)
- **Purpose**: Public event discovery and mapping
- **Data Source**: **Firestore** (bandflow2025)
- **Status**: Was in beta a few months ago, now paused
- **Role**: **Data Consumer** - reads data to display
- **Key Features**:
  - Map-based event discovery
  - Artist/band/venue profile display
  - Public-facing, no auth required for basic features

#### 2. **bndy-core** (Management Platform)
- **Purpose**: Artist/band/venue management tools
- **Data Source**: **NEON PostgreSQL** (development/POC data)
- **Status**: UI prototyping/POC phase
- **Role**: **Data Producer** - creates and manages data
- **Key Features**:
  - Profile management for artists/bands/venues
  - Event creation and management
  - Team collaboration tools
  - Setlist/song management

### Data Sources Analysis

#### Firestore Data (bandflow2025) - bndy-live beta data
- `bf_artists` (272) - Artist profiles for public display
- `bf_events` (277) - Events for map discovery
- `bf_venues` (281) - Venue profiles for public display
- `bf_base_songs` (171) - Song database (purpose TBD)
- `bf_bands` (4) - Band profiles (fewer than artists)
- **KEEP**: Artists/bands and venues are important to preserve

#### NEON Data - bndy-core POC data
- Much smaller dataset (64 total rows)
- Development/test data for management platform features
- Well-structured relational model for management operations

### Key Questions for Platform Understanding

## 🤔 Critical Questions - Platform Architecture

### A. Data Flow & Relationship Between Platforms

**Q4**: How do the platforms connect? Does bndy-core create data that bndy-live then displays?

**Q5**: Can the same artist/band/venue exist in both platforms, or do they start in one and migrate to the other?

**Q6**: When an artist/band joins bndy-core, do they get to "claim" their existing profile from bndy-live?

### B. Artist vs Band vs Venue Clarification

**Q7**: In bndy-live (Firestore), I see separate `bf_artists` (272) and `bf_bands` (4). What's the distinction? Solo performers vs groups?

**Q8**: For bndy-core, do artists/bands manage the same profile that appears on bndy-live, or are these separate representations?

**Q9**: What's the relationship between venues in both platforms? Do venues manage their own profiles, or are they just location data?

### C. User Journey & Authentication

**Q10**: What's the user journey? Do people discover events on bndy-live, then some percentage join bndy-core to manage?

**Q11**: Do bndy-live users need accounts, or is it anonymous browsing with optional registration?

**Q12**: How does authentication work across both platforms? Single sign-on or separate systems?

### D. Event Management Flow

**Q13**: Who creates events? Can bndy-live users submit events, or only bndy-core users?

**Q14**: Do events created in bndy-core automatically appear on bndy-live?

**Q15**: What about the `bf_base_songs` collection (171 docs) - is this a shared song database for both platforms?

---

## ✅ Q&A Progress - Platform Architecture

### Q4: Data Flow Between Platforms ✅
**ANSWER**: Events created in bndy-core appear on bndy-live **IF marked as public events**
- **Current Issue**: bndy-core doesn't use venue lookup or bf_artists table
- **Problem**: bndy-live needs to create artist/venue entities that may never be managed in bndy-core
- **Key Challenge**: Integration between the two data sources is broken

### Q5: Profile Claiming Process ✅
**ANSWER**: **Claim if exists, create new if doesn't**
- Artists/venues joining bndy-core can claim existing bndy-live profiles
- If no existing profile, they create fresh in bndy-core
- **Implication**: Need merge/claim workflow in unified schema

### Q6: Artist vs Band Distinction ✅
**ANSWER**: **Artist is the wider term, band is a type of artist**
- Originally targeted bands only
- Beta brought solo singers, duos, etc.
- **Current**: Band and artist became interchangeable
- **Future**: Will expand to DJs, comedians, etc.
- **Schema Decision**: Use "Artist" as primary entity with "type" field (band/solo/duo/dj/comedian)

### Q7: Song Database Deep Dive ✅
**ANSWER**: Complex song management system for cover bands

#### Song Concept Hierarchy:
1. **`bf_base_songs`** = **Global Song Catalog** (171 songs)
   - Single source of enriched metadata for ALL songs used by ANY band
   - Contains: Spotify data, YouTube links, key, tempo, lyrics, chords
   - Populated via Spotify API when bands add songs
   - Shared resource across all bands

2. **Band-Specific Song Lists** (inherit from base songs)
   - **Playbook**: Ready-to-perform repertoire (active songs for gigs)
   - **Setlists**: Arranged subsets of playbook songs for different contexts
     - **Not gig-specific** - reusable for months or longer
     - **Context-based**: Wedding setlist, pub setlist, themed setlists (Oktoberfest, Scottish dance)
     - **Duration-based**: 2-hour setlist, 3-hour setlist
     - Multiple sets per setlist (usually 60 mins each)
     - Multiple setlists per band
   - **Pipeline**: New song suggestions + practice management
     - Song suggestions (from members, public followers, AI)
     - Practice status tracking
     - Voting system for new additions

3. **Band Customization**:
   - Can use enriched base data OR create custom versions
   - Custom lyrics, chords, arrangements per band
   - "Readiness" status per song per band member

#### Key Features:
- **95% cover bands** = well-known songs with existing metadata
- **Spotify API integration** for validation and data enrichment
- **Collaborative management** with voting and readiness tracking
- **AI song suggestions** based on band style/history

---

## 🔧 **Critical Integration Issues Identified**

1. **Venue Lookup Gap**: bndy-core has no venue lookup → needs bf_venues integration
2. **Artist Reference Gap**: bndy-core doesn't reference bf_artists → needs artist linking
3. **Entity Creation Flow**: bndy-live creates entities that bndy-core can't manage
4. **Data Isolation**: Two platforms operating on separate data sources

### Q8: NEON Song Data Status ✅
**ANSWER**: **Dismiss all NEON song data**
- Current NEON songs (49 rows) are test data for "The Torrists" band
- Not created from base songs concept
- Can be deleted - will recreate after migration

### Q9: Current Setlist Status ✅
**ANSWER**: **Dismiss for migration, but preserve concept**
- `rewired_setlist` (1 doc) in Firestore = active data but standalone app
- NEON setlist data = test data, can be deleted
- **Important**: Ensure setlist concept is available in new schema

### Q10: Fan Song Suggestions ✅
**ANSWER**: **Not yet implemented**
- Feature planned: fans can suggest songs to bands they follow
- Part of bndy-live → bndy-core integration
- Goes into band's pipeline for voting

### Setlist Clarification ✅
**IMPORTANT UPDATE**: Setlists are **context-based**, not event-specific
- **Reusable for months** - same setlist used repeatedly
- **Venue-specific**: Wedding setlist vs pub setlist
- **Theme-specific**: Oktoberfest vs Scottish dance
- **Duration-specific**: 2-hour vs 3-hour setlists
- Bands swap out individual songs occasionally

---

## 📊 **Data to Preserve vs Dismiss**

### ✅ **PRESERVE (Critical)**
- `bf_artists` (272) - Artist profiles for bndy-live
- `bf_venues` (281) - Venue profiles for bndy-live
- `bf_base_songs` (171) - Global song catalog with Spotify data
- `bf_events` (277) - Event data for bndy-live map
- `bndy_users` (3) - User accounts

### ❌ **DISMISS (Test Data)**
- All NEON song-related data (songs, song_readiness, song_vetos)
- NEON bands/events data ("The Torrists" test data)
- Can recreate after unified schema

### 🔄 **PRESERVE CONCEPT ONLY**
- `rewired_setlist` - standalone but concept needed in new schema

### Q11: Authentication System ⏳
**DEFERRED**: Need to review bndy-core and bndy-live codebases first
- Auth now works totally differently
- Separate discussion after codebase review

### Q12: Event-Setlist Linking ✅
**ANSWER**: **Yes, but not yet implemented**
- Bands should be able to assign setlists to specific gigs
- Feature planned but never built previously
- Example: "Tonight we're using our Pub Setlist"

---

## 🎯 **Next Focus: Artists/Bands & Venues Deep Dive**

Based on current data:
- **Firestore**: `bf_artists` (272), `bf_bands` (4), `bf_venues` (281)
- **NEON**: `bands` (2), `users` (3) - test data to dismiss

## 📋 **Artists/Bands Questions**

### Data Structure Questions
**Q13**: Looking at `bf_artists` vs `bf_bands` in Firestore - what fields/data differ between them? Are they the same structure?

**Q14**: What's the profile creation process? Do artists self-register, or are they created from event submissions on bndy-live?

**Q15**: What constitutes a "complete" vs "incomplete" artist profile? What's required vs optional?

### Management & Claiming Questions
**Q16**: When an artist "claims" their profile from bndy-live, what additional capabilities do they get in bndy-core?

**Q17**: Can multiple users manage a single band profile? How does band membership work?

**Q18**: What happens to unclaimed profiles? Do they remain visible on bndy-live indefinitely?

## 🏛️ **Venue Questions**

### Venue Data & Sources
**Q19**: How are venues typically created? From Google Places API, manual entry, or event submissions?

**Q20**: What's the difference between a venue that's "just a location" vs one that actively manages their profile?

**Q21**: Do venues have the same claiming process as artists, or is it different?

### Venue Features & Management
**Q22**: What can venue owners do in bndy-core? Just manage events, or other features?

**Q23**: How do you handle venue data quality - duplicate venues, closed venues, incorrect information?

---

## ✅ **Artists/Bands & Venues Data Structure Q&A Complete**

### Q14: Profile Creation Process ✅
**ANSWER**: **Minimal data for event listings**
- Builder-created artist records contain:
  - Band/artist name (if doesn't exist)
  - Hometown
  - Genre(s)
- **Implication**: Base artist entity needs minimal viable fields for bndy-live display

### Q15: bf_artists vs bf_bands Field Differences ✅
**ANSWER**: **Significantly different schemas requiring consolidation**
- bf_artists and bf_bands have different field structures
- **Architecture Need**: Base type for bndy-live listings vs extended type for bndy-core management
- **Design Approach**:
  - Core fields for public profile display
  - Extended fields unlocked when "claimed"

### Q16: Band Member Relationships ✅
**ANSWER**: **Individual user accounts linked to band entity**
- Each band member gets invite to join
- Member user accounts associate with the band/artist record
- **Schema Need**: User-to-artist relationship table for band membership

### Q17: Profile Completeness Requirements ✅
**ANSWER**: **Current bf_artists structure is baseline**
- Minimum: Whatever exists in current bf_artists collection
- Extended: "Lots of stuff becomes valid when they're in bndy-core"
- **Need**: Analyze bf_artists fields to understand baseline requirements

### Q18: Venue Creation Process ✅
**ANSWER**: **Google Places + venue-specific metadata**
- Base: Google Places data (location, basic info)
- Additional venue fields:
  - Name (can override Google Places name)
  - Default event start/end times
  - Ticketed venue flag (default)
  - Maybe default ticket price
- **Need**: Analyze bf_venues collection for complete field list

### Q19: Venue Management Capabilities ✅
**ANSWER**: **Lots of features yet to be developed**
- Current: Basic profile management
- Future: Event management, booking calendars, etc.
- **Implication**: Venue schema needs extensibility for future features

---

## 🎯 **Next Steps: Schema Design Foundation**

Now I have sufficient understanding to begin the unified database schema design. Key architectural decisions established:

### **Core Entity Design Patterns**
1. **Artists**: Single table with claimed/unclaimed status + extensible fields
2. **Venues**: Google Places base + venue-specific metadata + claimed status
3. **Songs**: Global base catalog + band-specific customizations
4. **Events**: Public discovery + management features
5. **Users**: Individual accounts with role-based artist/venue associations

### **Data Migration Strategy**
- **PRESERVE**: All bf_* Firestore collections (272 artists, 281 venues, 171 songs, 277 events)
- **DISMISS**: NEON test data (can recreate after schema design)
- **CONSOLIDATE**: bf_artists + bf_bands into unified artist entity
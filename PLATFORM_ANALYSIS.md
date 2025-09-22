# BNDY Platform Analysis & Data Consolidation

## 📊 Current Data State (Analysis Results)

### Firestore Database (bandflow2025)
- **9 collections** with **1,011 documents** (~480 KB)
- Collections:
  - `bf_artists` (272 docs) - Artist entities with profiles
  - `bf_events` (277 docs) - Event/gig listings
  - `bf_venues` (281 docs) - Venue locations and details
  - `bf_base_songs` (171 docs) - Song catalog/database
  - `bf_bands` (4 docs) - Band entities with subcollections (members, songs, invites, setlists)
  - `bndy_users` (3 docs) - User accounts
  - `bndy_artists` (1 doc) - New artist structure with subcollections
  - `bndy_venues` (1 doc) - New venue structure
  - `rewired_setlist` (1 doc) - Setlist data

### NEON PostgreSQL Database
- **11 tables** with **64 rows** (10 MB)
- Tables:
  - `users` (3 rows) - User accounts with auth data
  - `bands` (2 rows) - Band entities
  - `songs` (49 rows) - Song catalog
  - `events` (4 rows) - Event listings
  - `band_members` (4 rows) - Band membership relationships
  - `user_bands` (2 rows) - User-to-band relationships
  - Additional tables: `calendar_integrations`, `calendar_sync_events`, `invitations`, `song_readiness`, `song_vetos`

## 🎯 Platform Architecture (from OLD docs)

### Core Applications
1. **bndy.live** (live.bndy.co.uk) - Public event discovery map
2. **bndy.core** (my.bndy.co.uk) - BAV management platform
3. **bndy.landing** (bndy.co.uk) - Authentication hub

### User Types & Roles
- **Public Gig-Goer**: No account, map browsing only
- **Registered User**: Account with follow/favorite features
- **Profile Owner**: Artist/Band/Venue with management access
- **Builder**: Admin role for platform maintenance

### Key Features (from OLD docs)
- **Map-based event discovery** with filters, clustering
- **Event submission wizard** (OBOV, Multi-Artist, Open Mic, Event Series)
- **Setlist/playbook management** with AI suggestions
- **Team collaboration** via invitation system
- **Profile claiming** process for BAVs

## ❓ CRITICAL QUESTIONS FOR CURRENT REALITY

Based on the old docs vs current data, I need to understand:

### 1. Platform Architecture Reality Check
**OLD DOC**: Shows 3 separate apps (live, core, landing)
**CURRENT**: I see bndy-centrestage (homepage) + your data sources

**Q1**: What applications are actually running today? Are you still using the 3-app architecture or has this evolved?

**Q2**: What happened to the original bndy.live and bndy.core applications? Are they deprecated?

**Q3**: What is bndy-centrestage's role in the current ecosystem?

### 2. Data Migration Context
**OLD DOC**: Shows Firebase-first architecture
**CURRENT**: You have both Firestore AND NEON with overlapping data

**Q4**: Why do you have data in both Firestore and NEON? Was there a partial migration that got stuck?

**Q5**: Which database contains the "source of truth" for each entity type?

**Q6**: Are the applications currently reading from both databases, or is one deprecated?

### 3. Data Inconsistencies I Notice
**FIRESTORE**: Has `bf_*` prefixed collections (272 artists, 277 events, 281 venues)
**NEON**: Has much smaller datasets (3 users, 2 bands, 4 events)

**Q7**: The `bf_*` prefix suggests "BandFlow" - is this legacy data from a previous version?

**Q8**: The NEON data looks like test/development data - is this accurate?

### 4. User Authentication & Management
**OLD DOC**: Firebase Auth with complex role system
**CURRENT**: I see `bndy_users` (3 docs) in Firestore and `users` (3 rows) in NEON

**Q9**: Where is user authentication currently handled? Firebase Auth, custom system, or hybrid?

**Q10**: Are the 3 users in both systems the same people, or different datasets?

### 5. Current Feature Set Reality
**OLD DOC**: Complex features like AI setlist suggestions, team invitations, Spotify sync
**CURRENT**: Data suggests simpler structure

**Q11**: Which features from the old PRD are actually implemented and working today?

**Q12**: What features do users actually use vs. what was planned?

## 🔄 Next Steps After Q&A

Once I understand the current reality, I'll:
1. Map each collection/table to understand current vs. intended usage
2. Identify data overlaps, conflicts, and gaps
3. Design unified Aurora PostgreSQL schema
4. Create migration strategy for AWS consolidation

---

*This document will be updated as we progress through the Q&A process.*
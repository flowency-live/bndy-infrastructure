-- BNDY Platform - Outcome-Focused Database Schema
-- For Aurora PostgreSQL Serverless v2
-- Optimized for bndy-live venue map restoration

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Venues table - Priority for bndy-live venue map
CREATE TABLE venues (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  address TEXT NOT NULL,
  latitude DECIMAL(10, 8) NOT NULL DEFAULT 0,
  longitude DECIMAL(11, 8) NOT NULL DEFAULT 0,
  location_object JSONB DEFAULT '{}', -- For bndy-live compatibility {lat, lng}
  google_place_id VARCHAR(255) UNIQUE,
  validated BOOLEAN DEFAULT false,
  name_variants TEXT[] DEFAULT '{}',
  phone VARCHAR(50) DEFAULT '',
  postcode VARCHAR(20) DEFAULT '',
  profile_image_url TEXT,
  facilities TEXT[] DEFAULT '{}',
  social_media_urls JSONB DEFAULT '[]',
  standard_ticketed BOOLEAN DEFAULT false,
  standard_ticket_information TEXT DEFAULT '',
  standard_ticket_url TEXT DEFAULT '',
  migrated_from_id VARCHAR(255), -- Original Firestore ID
  source_platform VARCHAR(50) DEFAULT 'bndy-live',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for venues
CREATE INDEX idx_venues_location ON venues (latitude, longitude);
CREATE INDEX idx_venues_name ON venues (name);
CREATE INDEX idx_venues_google_place_id ON venues (google_place_id);
CREATE INDEX idx_venues_validated ON venues (validated);
CREATE INDEX idx_venues_source ON venues (source_platform);

-- Artists table - For future use
CREATE TABLE artists (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  location VARCHAR(255),
  genres TEXT[] DEFAULT '{}',
  facebook_url TEXT,
  instagram_url TEXT,
  website_url TEXT,
  social_media_urls JSONB DEFAULT '[]',
  profile_image_url TEXT,
  is_claimed BOOLEAN DEFAULT false,
  claimed_by_user_id UUID, -- Will reference users table when implemented
  migrated_from_id VARCHAR(255), -- Original Firestore ID
  source_platform VARCHAR(50) DEFAULT 'bndy-live',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for artists
CREATE INDEX idx_artists_name ON artists (name);
CREATE INDEX idx_artists_claimed ON artists (is_claimed);
CREATE INDEX idx_artists_source ON artists (source_platform);

-- Events table - For venue events
CREATE TABLE events (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  event_date DATE NOT NULL,
  start_time TIME,
  venue_id UUID REFERENCES venues(id) ON DELETE SET NULL,
  venue_name VARCHAR(255), -- Denormalized for bndy-live compatibility
  location_object JSONB, -- For bndy-live compatibility
  ticketed BOOLEAN DEFAULT false,
  ticket_information TEXT DEFAULT '',
  ticket_url TEXT DEFAULT '',
  is_public BOOLEAN DEFAULT true,
  migrated_from_id VARCHAR(255), -- Original Firestore ID
  source_platform VARCHAR(50) DEFAULT 'bndy-live',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for events
CREATE INDEX idx_events_venue ON events (venue_id);
CREATE INDEX idx_events_date ON events (event_date);
CREATE INDEX idx_events_venue_name ON events (venue_name);
CREATE INDEX idx_events_public ON events (is_public);

-- Future: Users table (for Cognito integration)
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  cognito_user_id VARCHAR(255) UNIQUE,
  email VARCHAR(255),
  phone VARCHAR(50),
  display_name VARCHAR(255),
  profile_image_url TEXT,
  is_admin BOOLEAN DEFAULT false,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Future: Bands table (for bndy-backstage)
CREATE TABLE bands (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(255) NOT NULL,
  description TEXT,
  genres TEXT[] DEFAULT '{}',
  location VARCHAR(255),
  profile_image_url TEXT,
  social_media_urls JSONB DEFAULT '[]',
  owner_user_id UUID REFERENCES users(id),
  members JSONB DEFAULT '[]', -- Array of user objects
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Future: Songs table (for bndy-backstage)
CREATE TABLE base_songs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title VARCHAR(255) NOT NULL,
  artist VARCHAR(255),
  duration_seconds INTEGER,
  key_signature VARCHAR(10),
  tempo_bpm INTEGER,
  spotify_track_id VARCHAR(255),
  youtube_url TEXT,
  lyrics TEXT,
  tags TEXT[] DEFAULT '{}',
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Future: Band-specific song customizations
CREATE TABLE band_songs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  band_id UUID REFERENCES bands(id) ON DELETE CASCADE,
  base_song_id UUID REFERENCES base_songs(id) ON DELETE CASCADE,
  custom_key VARCHAR(10),
  custom_tempo INTEGER,
  custom_notes TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(band_id, base_song_id)
);

-- Create updated_at trigger function
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Add updated_at triggers to all tables
CREATE TRIGGER update_venues_updated_at BEFORE UPDATE ON venues FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_artists_updated_at BEFORE UPDATE ON artists FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_events_updated_at BEFORE UPDATE ON events FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_bands_updated_at BEFORE UPDATE ON bands FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_base_songs_updated_at BEFORE UPDATE ON base_songs FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_band_songs_updated_at BEFORE UPDATE ON band_songs FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- Insert sample data for testing (optional)
-- Uncomment if you want test data

-- INSERT INTO venues (name, address, latitude, longitude, location_object, validated) VALUES
-- ('Test Venue 1', '123 Test Street, London', 51.5074, -0.1278, '{"lat": 51.5074, "lng": -0.1278}', true),
-- ('Test Venue 2', '456 Demo Avenue, Manchester', 53.4808, -2.2426, '{"lat": 53.4808, "lng": -2.2426}', false);

-- Display schema creation summary
SELECT
  'BNDY Schema Created Successfully' as status,
  COUNT(*) as table_count
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_type = 'BASE TABLE'
  AND table_name IN ('venues', 'artists', 'events', 'users', 'bands', 'base_songs', 'band_songs');
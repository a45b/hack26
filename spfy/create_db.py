#!/usr/bin/env python3
import sqlite3
import re
from pathlib import Path
import quopri
from html import unescape

def decode_html_content(content):
    """Decode quoted-printable and HTML entities"""
    # Decode quoted-printable
    decoded = quopri.decodestring(content.encode()).decode('utf-8', errors='ignore')
    # Decode HTML entities
    decoded = unescape(decoded)
    return decoded

def parse_song_data(html_content):
    """Parse HTML table data using regex instead of HTMLParser"""
    # Decode the content first
    html_content = decode_html_content(html_content)
    
    songs = []
    
    # Extract all table rows - match <tr>...</tr> patterns
    # Use DOTALL flag to match across newlines
    row_pattern = r'<tr[^>]*>(.*?)</tr>'
    rows = re.findall(row_pattern, html_content, re.DOTALL)
    
    # Skip the first row (header)
    for row_html in rows[1:]:
        try:
            # Extract all cells - match <td>...</td> or <th>...</th>
            cell_pattern = r'<t[dh][^>]*>(.*?)</t[dh]>'
            cells = re.findall(cell_pattern, row_html, re.DOTALL)
            
            if len(cells) < 12:
                continue
            
            # Extract text from each cell (removing HTML tags)
            def clean_cell(cell_html):
                # Remove all HTML tags
                text = re.sub(r'<[^>]+>', '\n', cell_html)
                # Decode entities
                text = unescape(text)
                # Split by newlines and filter out empty parts
                parts = [p.strip() for p in text.split('\n') if p.strip()]
                return parts
            
            rank_parts = clean_cell(cells[0])
            track_parts = clean_cell(cells[1])
            artist_parts = clean_cell(cells[2])
            album_parts = clean_cell(cells[3])
            popularity_parts = clean_cell(cells[4])
            duration_parts = clean_cell(cells[5])
            archived_parts = clean_cell(cells[6])
            explicit_parts = clean_cell(cells[7])
            release_date_parts = clean_cell(cells[8])
            album_type_parts = clean_cell(cells[9])
            isrc_parts = clean_cell(cells[10])
            copies_parts = clean_cell(cells[11])
            
            # Extract scalar values
            rank = rank_parts[0] if rank_parts else ""
            popularity = popularity_parts[0] if popularity_parts else "0"
            duration = duration_parts[0] if duration_parts else "0:0"
            explicit = len(explicit_parts) > 0 and explicit_parts[0] != ""
            release_date = release_date_parts[0] if release_date_parts else ""
            album_type = album_type_parts[0] if album_type_parts else ""
            isrc = isrc_parts[0] if isrc_parts else ""
            copies = copies_parts[0] if copies_parts else "0"
            
            # Parse IDs and names from multi-part data
            track_name, track_id = extract_name_and_id(track_parts)
            artist_names, artist_ids = extract_artists(artist_parts)
            album_name, album_id = extract_name_and_id(album_parts)
            
            # Skip if we couldn't parse critical info
            if not track_id or not album_id or not artist_ids:
                continue
            
            # Convert duration MM:SS to milliseconds
            duration_ms = duration_to_ms(duration)
            
            song = {
                'rank': rank,
                'track_name': track_name,
                'track_id': track_id,
                'artists': artist_names,
                'artist_ids': artist_ids,
                'album_name': album_name,
                'album_id': album_id,
                'popularity': popularity,
                'duration': duration,
                'duration_ms': duration_ms,
                'explicit': explicit,
                'release_date': release_date,
                'album_type': album_type,
                'isrc': isrc,
                'copies': copies
            }
            songs.append(song)
        except Exception as e:
            continue
    
    return songs

def extract_name_and_id(parts):
    """Extract name and ID from a list of parts"""
    name = ""
    id_val = None
    
    for part in parts:
        if len(part) >= 20 and re.match(r'^[a-zA-Z0-9]+$', part):
            id_val = part
        elif part and len(part) > 2 and not (len(part) >= 20 and re.match(r'^[a-zA-Z0-9]+$', part)):
            if not name:
                name = part
    
    return name, id_val

def extract_artists(parts):
    """Extract multiple artist names and IDs from parts"""
    names = []
    ids = []
    
    for part in parts:
        if len(part) >= 20 and re.match(r'^[a-zA-Z0-9]+$', part):
            ids.append(part)
        elif part and len(part) > 2:
            names.append(part)
    
    return names, ids


def duration_to_ms(duration_str):
    """Convert MM:SS or M:SS format to milliseconds"""
    try:
        parts = duration_str.split(':')
        if len(parts) == 2:
            minutes = int(parts[0])
            seconds = int(parts[1])
            return (minutes * 60 + seconds) * 1000
    except:
        pass
    return 0

def create_database(songs, db_path):
    """Create SQLite database with song data"""
    conn = sqlite3.connect(db_path)
    cursor = conn.cursor()
    
    # Create tables with proper schema
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS albums (
            rowid INTEGER PRIMARY KEY,
            id TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            album_type TEXT,
            release_date TEXT
        )
    ''')
    
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS artists (
            rowid INTEGER PRIMARY KEY,
            id TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL
        )
    ''')
    
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS tracks (
            rowid INTEGER PRIMARY KEY,
            id TEXT UNIQUE NOT NULL,
            name TEXT NOT NULL,
            album_rowid INTEGER,
            popularity INTEGER,
            duration_ms INTEGER,
            external_id_isrc TEXT,
            explicit INTEGER,
            FOREIGN KEY (album_rowid) REFERENCES albums(rowid)
        )
    ''')
    
    cursor.execute('''
        CREATE TABLE IF NOT EXISTS track_artists (
            track_rowid INTEGER,
            artist_rowid INTEGER,
            PRIMARY KEY (track_rowid, artist_rowid),
            FOREIGN KEY (track_rowid) REFERENCES tracks(rowid),
            FOREIGN KEY (artist_rowid) REFERENCES artists(rowid)
        )
    ''')
    
    # Insert data
    albums_map = {}  # Map album_id to rowid
    artists_map = {}  # Map artist_id to rowid
    
    for song in songs:
        try:
            # Add album
            if song['album_id'] and song['album_id'] not in albums_map:
                cursor.execute('''
                    INSERT INTO albums (id, name, album_type, release_date)
                    VALUES (?, ?, ?, ?)
                ''', (song['album_id'], song['album_name'], song['album_type'], song['release_date']))
                album_rowid = cursor.lastrowid
                albums_map[song['album_id']] = album_rowid
            else:
                album_rowid = albums_map.get(song['album_id'])
            
            # Add artists
            artist_rowids = []
            for artist_name, artist_id in zip(song['artists'], song['artist_ids']):
                if artist_id and artist_id not in artists_map:
                    cursor.execute('''
                        INSERT INTO artists (id, name)
                        VALUES (?, ?)
                    ''', (artist_id, artist_name))
                    artist_rowid = cursor.lastrowid
                    artists_map[artist_id] = artist_rowid
                if artist_id:
                    artist_rowids.append(artists_map[artist_id])
            
            # Add track
            popularity = int(song['popularity']) if song['popularity'].isdigit() else 0
            duration_ms = song['duration_ms'] or 0
            
            cursor.execute('''
                INSERT INTO tracks (id, name, album_rowid, popularity, duration_ms, external_id_isrc, explicit)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            ''', (song['track_id'], song['track_name'], album_rowid, popularity, 
                  duration_ms, song['isrc'], 1 if song['explicit'] else 0))
            
            track_rowid = cursor.lastrowid
            
            # Add track-artist relationships
            for artist_rowid in artist_rowids:
                cursor.execute('''
                    INSERT INTO track_artists (track_rowid, artist_rowid)
                    VALUES (?, ?)
                ''', (track_rowid, artist_rowid))
        except Exception as e:
            continue
    
    conn.commit()
    conn.close()
    print(f"Database created successfully at {db_path}")

def main():
    # Read HTML file
    html_file = Path(__file__).parent / "Top 10,000 Songs by Popularity.txt"
    
    with open(html_file, 'r', encoding='utf-8') as f:
        html_content = f.read()
    
    # Parse songs
    print("Parsing songs from HTML...")
    songs = parse_song_data(html_content)
    print(f"Found {len(songs)} songs")
    
    # Create database
    db_path = Path(__file__).parent / "spotify_songs.db"
    
    # Remove old database if it exists
    if db_path.exists():
        db_path.unlink()
        print(f"Removed existing database")
    
    print(f"Creating database at {db_path}...")
    create_database(songs, str(db_path))

if __name__ == "__main__":
    main()

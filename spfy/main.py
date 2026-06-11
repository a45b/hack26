from fastapi import FastAPI, Query
from fastapi.responses import JSONResponse
import sqlite3
from typing import List, Optional
from pydantic import BaseModel
import os

app = FastAPI(
    title="Spotify Top 10K Songs API",
    description="API to query the top 10,000 Spotify songs",
    version="1.0.0"
)

DB_PATH = os.path.join(os.path.dirname(__file__), "spotify_songs.db")

class Artist(BaseModel):
    id: str
    name: str

class Album(BaseModel):
    id: str
    name: str
    album_type: str
    release_date: str

class Track(BaseModel):
    id: str
    name: str
    popularity: int
    duration_ms: int
    explicit: bool
    isrc: Optional[str]
    album: Album
    artists: List[Artist]

class TracksResponse(BaseModel):
    total: int
    offset: int
    limit: int
    tracks: List[Track]

def get_db_connection():
    """Create and return a database connection"""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

@app.get("/songs", response_model=TracksResponse, tags=["Songs"])
def get_songs(
    offset: int = Query(0, ge=0, description="Number of tracks to skip"),
    limit: int = Query(20, ge=1, le=100, description="Number of tracks to return"),
    artist: Optional[str] = Query(None, description="Filter by artist name (partial match)"),
    release_year: Optional[int] = Query(None, ge=1900, le=2100, description="Filter by release year"),
    popularity: Optional[int] = Query(None, ge=0, le=100, description="Minimum popularity score"),
):
    """
    Get songs with optional filtering and pagination.
    
    - **offset**: Skip this many tracks (default: 0)
    - **limit**: Return this many tracks (default: 20, max: 100)
    - **artist**: Filter by artist name (case-insensitive partial match)
    - **release_year**: Filter by album release year
    - **popularity**: Minimum popularity score
    """
    conn = get_db_connection()
    cursor = conn.cursor()
    
    # Build the query
    query = """
    SELECT DISTINCT
        tracks.rowid,
        tracks.id,
        tracks.name,
        tracks.popularity,
        tracks.duration_ms,
        tracks.explicit,
        tracks.external_id_isrc,
        albums.id as album_id,
        albums.name as album_name,
        albums.album_type,
        albums.release_date
    FROM tracks
    INNER JOIN albums ON tracks.album_rowid = albums.rowid
    WHERE 1=1
    """
    
    params = []
    
    # Add artist filter
    if artist:
        query += """
        AND EXISTS (
            SELECT 1 FROM track_artists
            JOIN artists ON track_artists.artist_rowid = artists.rowid
            WHERE track_artists.track_rowid = tracks.rowid
            AND LOWER(artists.name) LIKE LOWER(?)
        )
        """
        params.append(f"%{artist}%")
    
    # Add release year filter
    if release_year is not None:
        query += " AND strftime('%Y', albums.release_date) = ?"
        params.append(str(release_year))
    
    # Add popularity filter
    if popularity is not None:
        query += " AND tracks.popularity >= ?"
        params.append(popularity)
    
    # Get total count
    count_query = f"SELECT COUNT(DISTINCT tracks.rowid) as total FROM tracks INNER JOIN albums ON tracks.album_rowid = albums.rowid WHERE 1=1"
    count_params = []
    
    if artist:
        count_query += """
        AND EXISTS (
            SELECT 1 FROM track_artists
            JOIN artists ON track_artists.artist_rowid = artists.rowid
            WHERE track_artists.track_rowid = tracks.rowid
            AND LOWER(artists.name) LIKE LOWER(?)
        )
        """
        count_params.append(f"%{artist}%")
    
    if release_year is not None:
        count_query += " AND strftime('%Y', albums.release_date) = ?"
        count_params.append(str(release_year))
    
    if popularity is not None:
        count_query += " AND tracks.popularity >= ?"
        count_params.append(popularity)
    
    cursor.execute(count_query, count_params)
    total = cursor.fetchone()["total"]
    
    # Add order and pagination
    query += " ORDER BY tracks.popularity DESC, tracks.name ASC"
    query += " LIMIT ? OFFSET ?"
    params.extend([limit, offset])
    
    # Execute query
    cursor.execute(query, params)
    rows = cursor.fetchall()
    
    # Build response
    tracks_list = []
    for row in rows:
        # Get artists for this track
        artist_query = """
        SELECT artists.id, artists.name
        FROM artists
        JOIN track_artists ON track_artists.artist_rowid = artists.rowid
        WHERE track_artists.track_rowid = ?
        ORDER BY artists.name
        """
        cursor.execute(artist_query, [row["rowid"]])
        artist_rows = cursor.fetchall()
        artists = [Artist(id=a["id"], name=a["name"]) for a in artist_rows]
        
        track = Track(
            id=row["id"],
            name=row["name"],
            popularity=row["popularity"],
            duration_ms=row["duration_ms"],
            explicit=bool(row["explicit"]),
            isrc=row["external_id_isrc"],
            album=Album(
                id=row["album_id"],
                name=row["album_name"],
                album_type=row["album_type"],
                release_date=row["release_date"]
            ),
            artists=artists
        )
        tracks_list.append(track)
    
    conn.close()
    
    return TracksResponse(
        total=total,
        offset=offset,
        limit=limit,
        tracks=tracks_list
    )

@app.get("/health", tags=["Health"])
def health():
    """Health check endpoint"""
    return {"status": "ok"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)

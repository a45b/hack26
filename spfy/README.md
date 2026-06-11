# Spotify Top 10K Songs API

A FastAPI application exposing 10,000 most popular Spotify songs with filtering and pagination.

## Setup

Install dependencies:
```bash
pip3 install -r requirements.txt
```

## Running the API

```bash
python3 main.py
```

The API will be available at `http://localhost:8000`

## API Documentation

- **Swagger UI**: http://localhost:8000/docs
- **ReDoc**: http://localhost:8000/redoc

## Available Endpoints

### Get Songs
`GET /songs`

Query Parameters:
- `offset` (int, default=0): Number of tracks to skip
- `limit` (int, default=20, max=100): Number of tracks to return
- `artist` (string, optional): Filter by artist name (partial match, case-insensitive)
- `release_year` (int, optional): Filter by album release year (e.g., 2024)
- `popularity` (int, optional): Minimum popularity score (0-100)

### Health Check
`GET /health`

## Example API Calls

### Get top 20 songs (default)
```
GET http://localhost:8000/songs
```

### Get songs with pagination (offset 50, limit 10)
```
GET http://localhost:8000/songs?offset=50&limit=10
```

### Get songs by a specific artist
```
GET http://localhost:8000/songs?artist=Bad%20Bunny&limit=20
```

### Get songs from a specific year
```
GET http://localhost:8000/songs?release_year=2024&limit=20
```

### Get songs with minimum popularity
```
GET http://localhost:8000/songs?popularity=90&limit=20
```

### Combine filters
```
GET http://localhost:8000/songs?artist=Taylor&release_year=2024&popularity=80&limit=10
```

## Response Format

```json
{
  "total": 10000,
  "offset": 0,
  "limit": 20,
  "tracks": [
    {
      "id": "3sK8wGT43QFpWrvNQsrQya",
      "name": "Die With A Smile",
      "popularity": 100,
      "duration_ms": 251000,
      "explicit": false,
      "isrc": "USAT21206701",
      "album": {
        "id": "ox58ufpQsJ1DS5kq4hhzQD",
        "name": "Die With A Smile",
        "album_type": "single",
        "release_date": "2024-08-16"
      },
      "artists": [
        {
          "id": "1HY2Jd0NmPuamShAr6KMms",
          "name": "Lady Gaga"
        },
        {
          "id": "0du5cEVh5yTK9QJze8zA0C",
          "name": "Bruno Mars"
        }
      ]
    }
  ]
}
```

## Features

✅ Full pagination support  
✅ Filter by artist name  
✅ Filter by release year  
✅ Filter by popularity  
✅ Combine multiple filters  
✅ Automatic Swagger documentation  
✅ Pydantic models for validation  
✅ SQLite database backend

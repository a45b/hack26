CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS swagger_specs (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  spec_content TEXT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS chat_sessions (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  history TEXT NOT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS pets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT,
  photo_urls TEXT,
  tags TEXT,
  status TEXT
);

INSERT INTO pets (id, name, category, photo_urls, tags, status) 
SELECT '1', 'Max', '{"id": "1", "name": "Dogs"}', '["https://images.unsplash.com/photo-1543466835-00a7907e9de1"]', '[{"id": "1", "name": "friendly"}]', 'available'
WHERE NOT EXISTS (SELECT 1 FROM pets WHERE id = '1');

INSERT INTO pets (id, name, category, photo_urls, tags, status) 
SELECT '2', 'Bella', '{"id": "2", "name": "Cats"}', '["https://images.unsplash.com/photo-1514888286974-6c03e2ca1dba"]', '[{"id": "2", "name": "playful"}]', 'available'
WHERE NOT EXISTS (SELECT 1 FROM pets WHERE id = '2');

INSERT INTO pets (id, name, category, photo_urls, tags, status) 
SELECT '3', 'Charlie', '{"id": "1", "name": "Dogs"}', '["https://images.unsplash.com/photo-1537151608828-ea2b117b6b86"]', '[{"id": "3", "name": "energetic"}]', 'pending'
WHERE NOT EXISTS (SELECT 1 FROM pets WHERE id = '3');

INSERT INTO pets (id, name, category, photo_urls, tags, status) 
SELECT '4', 'Lucy', '{"id": "2", "name": "Cats"}', '["https://images.unsplash.com/photo-1573865526739-10659fec78a5"]', '[{"id": "1", "name": "friendly"}]', 'sold'
WHERE NOT EXISTS (SELECT 1 FROM pets WHERE id = '4');

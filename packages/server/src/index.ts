import express from 'express';
import cors from 'cors';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { processMap } from './map/map-processor.js';
import { getCachedMap, setCachedMap } from './map/map-cache.js';
import { fetchElevationGrid } from './map/elevation-fetcher.js';
import { getCachedElevation, setCachedElevation } from './map/elevation-cache.js';
import { setupSocketHandlers } from './socket/handler.js';

const app = express();
const PORT = parseInt(process.env.PORT ?? '3002', 10);

app.use(cors());
app.use(express.json());

// Map bundle (streets, buildings, POIs, collision)
app.get('/api/map', async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat as string);
    const lon = parseFloat(req.query.lon as string);
    const radius = parseFloat(req.query.radius as string) || 500;

    if (isNaN(lat) || isNaN(lon)) {
      res.status(400).json({ error: 'Missing lat/lon parameters' });
      return;
    }

    let processed = getCachedMap(lat, lon, radius);
    if (!processed) {
      processed = await processMap(lat, lon, radius);
      setCachedMap(lat, lon, radius, processed);
    }

    res.json(processed.bundle);
  } catch (err) {
    console.error('Map processing error:', err);
    res.status(500).json({ error: 'Failed to process map data' });
  }
});

// Collision bitmap
app.get('/api/map/collision', async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat as string);
    const lon = parseFloat(req.query.lon as string);
    const radius = parseFloat(req.query.radius as string) || 500;

    if (isNaN(lat) || isNaN(lon)) {
      res.status(400).json({ error: 'Missing lat/lon parameters' });
      return;
    }

    let processed = getCachedMap(lat, lon, radius);
    if (!processed) {
      processed = await processMap(lat, lon, radius);
      setCachedMap(lat, lon, radius, processed);
    }

    res.setHeader('Content-Type', 'application/octet-stream');
    res.send(Buffer.from(processed.collisionGrid.buffer));
  } catch (err) {
    console.error('Collision map error:', err);
    res.status(500).json({ error: 'Failed to generate collision map' });
  }
});

// Elevation grid — independent, fetched asynchronously by the client
app.get('/api/map/elevation', async (req, res) => {
  try {
    const lat = parseFloat(req.query.lat as string);
    const lon = parseFloat(req.query.lon as string);
    const radius = parseFloat(req.query.radius as string) || 500;

    if (isNaN(lat) || isNaN(lon)) {
      res.status(400).json({ error: 'Missing lat/lon parameters' });
      return;
    }

    // Serve from cache (populated by room handler), or fetch fresh
    let elevation = getCachedElevation(lat, lon, radius);
    if (!elevation) {
      elevation = await fetchElevationGrid(lat, lon, radius, 20);
      setCachedElevation(lat, lon, radius, elevation);
    }

    res.setHeader('Content-Type', 'application/octet-stream');
    res.send(Buffer.from(elevation.grid.buffer));
  } catch (err) {
    console.error('Elevation error:', err);
    // Return flat terrain on error — client handles gracefully
    const diameter = (parseFloat(req.query.radius as string) || 500) * 2;
    const size = Math.ceil(diameter / 20);
    res.setHeader('Content-Type', 'application/octet-stream');
    res.send(Buffer.from(new Float32Array(size * size).buffer));
  }
});

// Socket.io
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: '*' },
});

setupSocketHandlers(io);

httpServer.listen(PORT, () => {
  console.log(`Delivery Service server running on http://localhost:${PORT}`);
  console.log(`Socket.io ready for connections`);
});

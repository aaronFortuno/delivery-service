# Delivery Service

Multiplayer browser game on real-world maps. Students drive delivery vehicles through real streets, competing to find optimal routes between checkpoints. Built as an educational tool for orientation and decision-making.

## Stack

- **Client**: TypeScript + Vite + Canvas 2D (no frameworks)
- **Server**: Node.js + Express + Socket.io
- **Maps**: OpenStreetMap via Overpass API
- **Hosting**: GitHub Pages (client) + Render (server)

## Prerequisites

- Node.js >= 18
- npm >= 9

## Setup

```bash
# Install all dependencies (workspaces)
npm install

# Build shared types (required before first run)
npm run build -w packages/shared
```

## Development

Run server and client in separate terminals:

```bash
# Terminal 1: Server (port 3002)
npm run dev:server

# Terminal 2: Client (port 3004)
npm run dev:client
```

Open http://localhost:3004 in the browser.

The client proxies `/api/*` requests to the server automatically.

## Project Structure

```
packages/
├── shared/    # TypeScript types, constants, utils (shared between client & server)
├── server/    # Express + Socket.io backend, OSM data processing
└── client/    # Vite + Canvas 2D frontend
```

## Ports

| Service | Port |
|---------|------|
| Client (Vite) | 3004 |
| Server (Express) | 3002 |

## How It Works

1. Server fetches real street data from OpenStreetMap's Overpass API
2. Parses streets into polygons with real widths, extracts buildings and POIs
3. Generates a collision bitmap (1m/px resolution)
4. Client renders the map on layered Canvas: background (streets/buildings) + labels (street names, POIs)
5. Camera supports pan (right-click drag) and zoom (mouse wheel)

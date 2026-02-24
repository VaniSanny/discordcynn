# ── Build Stage ───────────────────────────────────────────────
FROM node:20-slim AS builder

WORKDIR /app

# Install build tools needed for native modules (@napi-rs/canvas, better-sqlite3)
RUN apt-get update && apt-get install -y \
    python3 \
    make \
    g++ \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# ── Runtime Stage ─────────────────────────────────────────────
FROM node:20-slim

WORKDIR /app

# Runtime deps for @napi-rs/canvas (font rendering, image processing)
RUN apt-get update && apt-get install -y \
    libfontconfig1 \
    libfreetype6 \
    fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

# Copy built node_modules from builder
COPY --from=builder /app/node_modules ./node_modules

# Copy application code
COPY . .

# Create data directory for SQLite persistence (mountable as volume)
RUN mkdir -p /data

# Expose leaderboard web server port
EXPOSE 3420

CMD ["node", "index.js"]

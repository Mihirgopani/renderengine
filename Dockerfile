FROM node:20-bookworm-slim

# Install system dependencies for Chromium, fonts, and media rendering
RUN apt-get update && apt-get install -y --no-install-recommends \
    chromium \
    fontconfig \
    ca-certificates \
    libnss3 \
    libnspr4 \
    libatk1.0-0 \
    libatk-bridge2.0-0 \
    libcups2 \
    libdrm2 \
    libxkbcommon0 \
    libxcomposite1 \
    libxdamage1 \
    libxfixes3 \
    libxrandr2 \
    libgbm1 \
    libasound2 \
    libpango-1.0-0 \
    libcairo2 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy package files and install dependencies
COPY package*.json tsconfig.json ./
RUN npm ci

# Copy source code and fonts
COPY src/ ./src/
COPY fonts/ ./fonts/

# Compile TypeScript, pre-bundle Remotion, and pre-install Remotion browser
RUN npm run build && npm run build:remotion

# Install bundled fonts into system font path
RUN mkdir -p /usr/share/fonts/truetype/custom \
    && cp fonts/*.ttf /usr/share/fonts/truetype/custom/ \
    && fc-cache -f -v

# Create data directory with permissions for node user
RUN mkdir -p /data /app/data && chown -R node:node /app /data

# Switch to non-root user
USER node

ENV PORT=8080
ENV STORAGE_DIR=/data
ENV NODE_ENV=production

EXPOSE 8080

CMD ["npm", "start"]

# Stage 1: Build React + Vite frontend
FROM node:20-alpine AS frontend-builder

WORKDIR /frontend
COPY frontend/package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi

COPY frontend/ ./
RUN npm run build

# Stage 2: Python FastAPI backend + pre-indexed SQLite FTS5 + static frontend
FROM python:3.11-slim

WORKDIR /app

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1

COPY backend/requirements.txt ./backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt

COPY backend/ ./backend/
COPY data/schemes.csv ./data/schemes.csv
COPY --from=frontend-builder /frontend/dist ./static

# Pre-build SQLite FTS5 index inside the image for <2s container startup
RUN python -c "from backend.db import init_db; count = init_db(); print(f'Pre-indexed {count} schemes into backend/sahayak.db')"

EXPOSE 3000

CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "3000"]

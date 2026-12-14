# One service = one link: FastAPI serves /api and the built game.
FROM node:20-slim AS web
WORKDIR /app/game
COPY game/package*.json ./
RUN npm ci --no-audit --no-fund
COPY game/ ./
RUN npm run build

FROM python:3.11-slim
WORKDIR /app
COPY server/requirements.txt server/requirements.txt
RUN pip install --no-cache-dir -r server/requirements.txt
COPY server/ server/
COPY --from=web /app/game/dist game/dist
ENV PORT=8000
EXPOSE 8000
CMD ["sh", "-c", "uvicorn server.app.main:app --host 0.0.0.0 --port ${PORT} --proxy-headers --forwarded-allow-ips='*'"]

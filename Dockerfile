FROM node:22-alpine AS web
WORKDIR /app/web
COPY web/package*.json ./
COPY web/.npmrc ./
RUN npm ci
COPY web/ ./
RUN npm run build

FROM python:3.12-slim AS api
RUN apt-get update && apt-get install -y --no-install-recommends util-linux \
    && rm -rf /var/lib/apt/lists/*
RUN useradd -u 10001 -m app && mkdir -p /data && chown 10001 /data
WORKDIR /app
COPY pyproject.toml ./
COPY api/ ./api/
COPY core/ ./core/
COPY db/ ./db/
COPY providers/ ./providers/
RUN pip install --no-cache-dir -e .
COPY --from=web /app/web/dist ./dist
COPY entrypoint.sh ./entrypoint.sh
RUN chmod +x entrypoint.sh
ENV PYTHONDONTWRITEBYTECODE=1
ENV DATABASE_URL=sqlite:////data/ledger.db
ENV PORT=8000
EXPOSE 8000
HEALTHCHECK CMD python -c "import os,urllib.request;urllib.request.urlopen('http://127.0.0.1:%s/api/health' % os.environ.get('PORT', '8000'))"
CMD ["./entrypoint.sh"]

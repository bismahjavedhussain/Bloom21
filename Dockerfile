# Bloom 21 for a free container host (Render's free web service; also works on any Docker host).
# The app uses Postgres here (DATABASE_URL, e.g. a free Neon database) and Gemini or OpenAI (LLM_PROVIDER).
# Full steps: docs/DEPLOY.md.
FROM node:24-trixie-slim

# openssl: Prisma's engine. python3: the breathing video model (ml/rr_predict.py).
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 python3-venv openssl ca-certificates \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY ml/requirements.txt ml/requirements.txt
RUN python3 -m venv /opt/py && /opt/py/bin/pip install --no-cache-dir -r ml/requirements.txt
ENV PYTHON_BIN=/opt/py/bin/python

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
RUN node scripts/pg-schema.cjs \
 && npx prisma generate --schema prisma/postgres/schema.prisma \
 && npx next build

# Render sets PORT (10000); other hosts may not.
ENV PORT=10000
EXPOSE 10000
# Tables and demo data first; the search index builds in the background (&) so the server answers at once.
CMD ["sh", "-c", "npx tsx scripts/deploy-prepare.ts; (npx tsx scripts/deploy-prepare.ts --index &); exec node node_modules/next/dist/bin/next start -p ${PORT}"]

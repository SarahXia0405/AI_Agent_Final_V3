# =========================
# 1) Web build stage
# =========================
FROM node:20-slim AS web_builder
WORKDIR /web

COPY web/package*.json ./
RUN npm install

COPY web/ ./
RUN npm run build

# =========================
# 2) API runtime stage
# =========================
FROM python:3.11-slim

# ✅ Dev Mode needs git for "git config ..."
RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# ---- Python deps ----
COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

# ---- Copy API source ----
COPY api/ /app/api/

# ---- Copy built web assets ----
# ✅ Support CRA(build/) or Vite(dist/)
# If your build outputs /web/build, it will exist; if it outputs /web/dist, build step should be adjusted accordingly.
# We copy both when present.
COPY --from=web_builder /web/build /app/web/build
COPY --from=web_builder /web/dist  /app/web/dist

ENV PORT=7860
EXPOSE 7860
CMD ["uvicorn", "api.server:app", "--host", "0.0.0.0", "--port", "7860"]

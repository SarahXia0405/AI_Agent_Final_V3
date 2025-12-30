# =========================
# 1) Web build stage
# =========================
FROM node:20-slim AS web_builder
WORKDIR /web

COPY web/package*.json ./
RUN npm install

COPY web/ ./
RUN npm run build

# ✅ unify output: create /web/out and copy build artifacts into it
RUN set -eux; \
    rm -rf /web/out; \
    mkdir -p /web/out; \
    if [ -d "/web/dist" ]; then \
      cp -r /web/dist/* /web/out/; \
    elif [ -d "/web/build" ]; then \
      cp -r /web/build/* /web/out/; \
    else \
      echo "ERROR: Neither /web/dist nor /web/build exists after npm run build"; \
      ls -la /web; \
      exit 1; \
    fi; \
    echo "Web output files:"; \
    ls -la /web/out | head -n 50


# =========================
# 2) API runtime stage
# =========================
FROM python:3.11-slim

WORKDIR /app

# (Optional) If you still have scripts that call git, keep this.
# Otherwise you can remove it later.
RUN apt-get update \
  && apt-get install -y --no-install-recommends git ca-certificates \
  && rm -rf /var/lib/apt/lists/*

# ---- Python deps ----
COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

# ---- Copy API source ----
COPY api/ /app/api/

# ---- Copy unified web assets ----
COPY --from=web_builder /web/out /app/web/build

# ---- Run API (serves web build too) ----
ENV PORT=7860
EXPOSE 7860
CMD ["uvicorn", "api.server:app", "--host", "0.0.0.0", "--port", "7860"]

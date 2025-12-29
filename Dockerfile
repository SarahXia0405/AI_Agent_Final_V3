# =========================
# 1) Web build stage
# =========================
FROM node:20-slim AS web_builder
WORKDIR /web
COPY web/package*.json ./
RUN npm ci
COPY web/ ./
RUN npm run build   # Vite default -> /web/dist

# =========================
# 2) API runtime stage
# =========================
FROM python:3.11-slim
WORKDIR /app

COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r /app/requirements.txt

COPY api/ /app/api/

# ---- Copy built web assets ----
COPY --from=web_builder /web/dist /app/web/dist

ENV PORT=7860
EXPOSE 7860
CMD ["uvicorn", "api.server:app", "--host", "0.0.0.0", "--port", "7860"]

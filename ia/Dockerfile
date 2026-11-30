# Service IA (FastAPI) : même code que `uvicorn main:app` en local.
# Démo locale : `docker compose up` (port 8000). En ligne (Render, ADR 0009) :
# le port vient de PORT, la configuration LLM (OpenRouter) de l'hébergeur.
FROM python:3.13-slim

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY *.py .
RUN useradd --create-home --uid 1000 app
USER app

ENV PORT=8000
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=60s --start-interval=2s \
  CMD python -c "import os, urllib.request; urllib.request.urlopen(f'http://localhost:{os.environ[\"PORT\"]}/health', timeout=2)"
CMD ["sh", "-c", "exec uvicorn main:app --host 0.0.0.0 --port ${PORT}"]

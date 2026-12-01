# Même base que l'image de production : Node 24 sur Debian trixie
FROM mcr.microsoft.com/devcontainers/typescript-node:24-trixie

# Client PostgreSQL (psql 17, comme le serveur), et Python 3.13 avec pip
# pour le code de ia/, db/demo/ et data-ia/ (même version que la CI)
RUN apt-get update \
    && apt-get install -y --no-install-recommends postgresql-client python3-pip \
    && rm -rf /var/lib/apt/lists/*

# Ruff, dans la version figée du job « python » de la CI
RUN pip install --no-cache-dir --break-system-packages ruff==0.17.6
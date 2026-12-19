# syntax=docker/dockerfile:1
# ---- build stage: resolve wheels once, keep build tooling out of the final image
FROM python:3.12-slim AS build
ENV PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1
WORKDIR /build
COPY requirements.txt .
RUN python -m venv /opt/venv && /opt/venv/bin/pip install -r requirements.txt

# ---- runtime stage: slim, non-root, no shell tricks
FROM python:3.12-slim
ENV PATH="/opt/venv/bin:$PATH" \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PORT=8080
RUN useradd --system --uid 10001 --no-create-home app
WORKDIR /app
COPY --from=build /opt/venv /opt/venv
COPY config.py schemas.py main.py ./
COPY services ./services
COPY tools ./tools
COPY static ./static
USER app
EXPOSE 8080
# Cloud Run injects $PORT. GEMINI_API_KEY comes from the environment / Secret Manager.
# --no-server-header: strip the uvicorn server fingerprint header
CMD ["sh", "-c", "exec uvicorn main:app --host 0.0.0.0 --port ${PORT} --no-server-header --timeout-keep-alive 65"]

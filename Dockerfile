FROM python:3.12-alpine
WORKDIR /app
COPY server.py ./
COPY static ./static
RUN mkdir -p /data && chown 1000:1000 /data
ENV TV_REMOTE_HOST=0.0.0.0 \
    TV_REMOTE_PORT=8765 \
    TV_REMOTE_CONFIG=/data/config.json \
    PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1
USER 1000:1000
EXPOSE 8765
HEALTHCHECK --interval=30s --timeout=5s --retries=3 CMD wget -qO- http://127.0.0.1:8765/healthz || exit 1
CMD ["python3", "server.py"]

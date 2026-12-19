# SPDX-License-Identifier: CC-BY-NC-SA-4.0
# Copyright (C) 2026 UncleJS
FROM docker.io/library/python:3.14-alpine

WORKDIR /app

COPY server/requirements.txt server/constraints.txt /app/server/
RUN pip install --no-cache-dir -r /app/server/requirements.txt -c /app/server/constraints.txt

COPY index.html /app/index.html
COPY css /app/css
COPY js /app/js
COPY server /app/server

RUN addgroup -S -g 10001 app && adduser -S -D -u 10001 -G app app \
    && mkdir -p /data && chown app:app /data

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
ENV SCORES_DB=/data/scores.db
EXPOSE 8080

USER app
# Health check lives in quadlet/blokke.container (HealthCmd=); OCI images ignore HEALTHCHECK.

WORKDIR /app/server
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8080", "--no-proxy-headers"]

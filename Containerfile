FROM docker.io/library/python:3.12-alpine

WORKDIR /app

COPY server/requirements.txt /app/server/requirements.txt
RUN pip install --no-cache-dir -r /app/server/requirements.txt

COPY index.html /app/index.html
COPY css /app/css
COPY js /app/js
COPY server /app/server

RUN mkdir -p /data

ENV SCORES_DB=/data/scores.db
EXPOSE 8080

WORKDIR /app/server
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8080"]

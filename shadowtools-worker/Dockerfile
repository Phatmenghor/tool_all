FROM python:3.14-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 MALLOC_ARENA_MAX=2
# Retry flaky mirror downloads instead of failing the whole build on one dropped connection.
RUN echo 'Acquire::Retries "5"; Acquire::http::Timeout "60";' > /etc/apt/apt.conf.d/80-retries
RUN apt-get update && apt-get install -y --no-install-recommends libreoffice-impress fonts-dejavu fonts-khmeros fontconfig \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN pip install -r requirements.txt
RUN fc-cache -f >/dev/null 2>&1 || true
COPY app ./app
RUN useradd --system --uid 10002 worker && mkdir -p /tmp/worker && chown worker /tmp/worker
USER worker
ENV HOME=/tmp/worker
EXPOSE 8090
HEALTHCHECK --interval=30s --timeout=5s --retries=5 CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8090/health', timeout=4)" || exit 1
CMD ["python", "-m", "uvicorn", "app.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8090"]

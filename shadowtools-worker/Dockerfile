FROM python:3.14-slim
# Set to 1 to install LibreOffice (needed only for Word/Excel/PowerPoint -> PDF; adds ~500 MB).
ARG INSTALL_LIBREOFFICE=0
# Set to 0 for a slim image without OCR / PDF-A tooling. Default 1: Ghostscript (PDF/A, PDF compression) and Tesseract English + Khmer (OCR tools, via ocrmypdf).
ARG INSTALL_OCR=1
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 MALLOC_ARENA_MAX=2
# Retry flaky mirror downloads instead of failing the whole build on one dropped connection.
RUN echo 'Acquire::Retries "5"; Acquire::http::Timeout "60";' > /etc/apt/apt.conf.d/80-retries
# Image Tools: libcairo2 renders SVG (cairosvg); fonts-dejavu draws watermark / caption text.
# fonts-khmeros: Khmer glyphs for Khmer text in PDFs, charts, SVG renders and burned-in SRT subtitles.
# Audio & Video Tools: ffmpeg (includes ffprobe) is called with argument lists (shell=False) inside a per-job temp dir, with a timeout on every call.
RUN apt-get update && apt-get install -y --no-install-recommends libcairo2 fonts-dejavu-core fonts-khmeros fontconfig tzdata ffmpeg \
    && rm -rf /var/lib/apt/lists/*
RUN if [ "$INSTALL_LIBREOFFICE" = "1" ]; then \
      apt-get update && apt-get install -y --no-install-recommends libreoffice-writer libreoffice-calc libreoffice-impress fonts-dejavu \
      && rm -rf /var/lib/apt/lists/*; \
    fi
RUN if [ "$INSTALL_OCR" = "1" ]; then \
      apt-get update && apt-get install -y --no-install-recommends ghostscript tesseract-ocr tesseract-ocr-eng tesseract-ocr-khm \
      && rm -rf /var/lib/apt/lists/*; \
    fi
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

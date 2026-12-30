# Linux tools that the frontend engine tests call to check results independently. Java is deliberately absent:
# Java tests run only where Java is allowed (see CLAUDE.md).
# The Swift image is the base (the largest toolchain); Node and Dart are copied in from their official images.
FROM node:24-bookworm AS node
FROM dart:stable AS dart
FROM swift:6.1-bookworm
COPY --from=node /usr/local/ /usr/local/
COPY --from=dart /usr/lib/dart /usr/lib/dart
RUN apt-get -o Acquire::Retries=5 -o Acquire::http::Timeout=30 update && apt-get -o Acquire::Retries=5 -o Acquire::http::Timeout=30 install -y --no-install-recommends \
      apache2-utils clang ffmpeg git gnupg jq unzip zip libxml2-utils openssl poppler-utils python3 python3-yaml ruby sqlite3 xsltproc \
  && rm -rf /var/lib/apt/lists/*
ENV PATH=/usr/lib/dart/bin:$PATH NEXT_TELEMETRY_DISABLED=1 NODE_OPTIONS=--max-old-space-size=3072

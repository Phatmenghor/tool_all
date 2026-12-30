# ===== build =====
FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /app
COPY pom.xml .
RUN --mount=type=cache,target=/root/.m2 mvn dependency:go-offline -B
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn clean package -Dmaven.test.skip=true -B

# ===== runtime =====
FROM eclipse-temurin:25-jre
WORKDIR /app
RUN useradd --system --uid 10001 shadowtools \
 && mkdir -p /var/lib/shadowtools/results \
 && chown -R shadowtools /var/lib/shadowtools
COPY --from=build /app/target/shadowtools.jar app.jar
USER shadowtools
EXPOSE 8081
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=5 \
  CMD bash -c 'exec 3<>/dev/tcp/127.0.0.1/8081 && printf "GET /actuator/health HTTP/1.0\r\nHost: 127.0.0.1\r\n\r\n" >&3 && head -n1 <&3 | grep -q 200' || exit 1
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=75", "-jar", "app.jar"]

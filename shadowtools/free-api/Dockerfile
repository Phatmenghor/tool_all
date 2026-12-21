FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /app
COPY pom.xml .
COPY src src
RUN mvn -B package -DskipTests
FROM eclipse-temurin:25-jre
RUN apt-get update && apt-get install -y --no-install-recommends curl && useradd --system --uid 10002 playground
WORKDIR /app
COPY --from=build /app/target/shadowtools-free-api-1.0.0.jar app.jar
USER playground
EXPOSE 8082
ENTRYPOINT ["java","-XX:MaxRAMPercentage=65","-jar","app.jar"]

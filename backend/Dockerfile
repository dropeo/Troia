FROM maven:3.9-eclipse-temurin-25 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q dependency:go-offline
COPY src ./src
RUN mvn -q package -DskipTests

FROM eclipse-temurin:25-jre
WORKDIR /app
# Run as an unprivileged user, never as root
RUN useradd --system --uid 10001 shield
COPY --from=build /app/target/*.jar app.jar
USER shield
EXPOSE 8080
# Fit the heap to the container (Render free tier has 512 MB)
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=70", "-XX:+UseSerialGC", "-jar", "app.jar"]

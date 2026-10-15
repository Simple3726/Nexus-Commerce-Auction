# Build context = services/ (e.g. docker build -f fulfillment-service/Dockerfile .)
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
COPY nexus-common nexus-common
COPY fulfillment-service fulfillment-service
RUN --mount=type=cache,target=/root/.m2 \
    sed -i -E '/<module>.*<\/module>/ { /nexus-common/b; /fulfillment-service/b; d }' pom.xml \
    && mvn -q -pl fulfillment-service -am -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd -r -u 1001 nexus
COPY --from=build /src/fulfillment-service/target/*.jar app.jar
USER nexus
EXPOSE 8086
ENTRYPOINT ["java","-XX:MaxRAMPercentage=75","-jar","app.jar"]

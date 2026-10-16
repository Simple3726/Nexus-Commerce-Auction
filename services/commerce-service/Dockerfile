# Build context = services/ (e.g. docker build -f commerce-service/Dockerfile .)
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
COPY nexus-common nexus-common
COPY commerce-service commerce-service
RUN --mount=type=cache,target=/root/.m2 \
    sed -i -E '/<module>.*<\/module>/ { /nexus-common/b; /commerce-service/b; d }' pom.xml \
    && mvn -q -pl commerce-service -am -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd -r -u 1001 nexus
COPY --from=build /src/commerce-service/target/*.jar app.jar
USER nexus
EXPOSE 8083
ENTRYPOINT ["java","-XX:MaxRAMPercentage=75","-jar","app.jar"]

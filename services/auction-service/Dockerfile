# Build context = thư mục services/  (docker build -f auction-service/Dockerfile .)
FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /src
COPY pom.xml .
COPY nexus-common nexus-common
COPY auction-service auction-service
RUN mvn -q -pl auction-service -am -DskipTests package

FROM eclipse-temurin:21-jre
WORKDIR /app
RUN useradd -r -u 1001 nexus
COPY --from=build /src/auction-service/target/*.jar app.jar
USER nexus
EXPOSE 8084
ENTRYPOINT ["java","-XX:MaxRAMPercentage=75","-jar","app.jar"]

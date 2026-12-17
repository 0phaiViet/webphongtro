FROM maven:3.10.2-eclipse-temurin-25-noble AS build
WORKDIR /build
COPY pom.xml ./pom.xml
COPY src ./src
RUN mvn -B -ntp -DskipTests package

FROM eclipse-temurin:25-jre-noble
WORKDIR /app
COPY --from=build /build/target/trovui-api-0.1.0.jar /app/trovui-api.jar
EXPOSE 10000
ENTRYPOINT ["java", "-XX:+UseSerialGC", "-XX:MaxRAMPercentage=60.0", "-jar", "/app/trovui-api.jar"]

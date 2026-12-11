FROM maven:3.10.2-eclipse-temurin-25-noble AS build
WORKDIR /build
COPY backend/pom.xml ./pom.xml
COPY backend/src ./src
RUN mvn -B -ntp -DskipTests package

FROM eclipse-temurin:25-jre-noble
WORKDIR /app
COPY --from=build /build/target/trovui-api-0.1.0.jar /app/trovui-api.jar
EXPOSE 8080
ENTRYPOINT ["java", "-Xms128m", "-Xmx768m", "-jar", "/app/trovui-api.jar"]

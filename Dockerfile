FROM eclipse-temurin:21 AS build
WORKDIR /src


COPY gradlew settings.gradle build.gradle ./
COPY gradle ./gradle
RUN chmod +x gradlew && ./gradlew --no-daemon --version

COPY src ./src
RUN ./gradlew --no-daemon jar


FROM eclipse-temurin:21-jre

WORKDIR /app

RUN useradd --system --no-create-home app

COPY --from=build /src/build/libs/app.jar ./
COPY client/index.html client/index.html
COPY client/public client/public

USER app
EXPOSE 8080
CMD ["java", "-jar", "app.jar"]

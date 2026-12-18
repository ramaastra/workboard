import "reflect-metadata";
import { config } from "dotenv";
import { resolve } from "node:path";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";

config({ path: resolve(__dirname, "../../../.env") });

async function bootstrap() {
  const { AppModule } = await import("./app.module");
  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix("api/v1");

  const swaggerConfig = new DocumentBuilder()
    .setTitle("Workboard API")
    .setDescription(
      "Workboard REST API. Browser requests use the same-origin Next.js proxy and an HttpOnly session cookie. Direct API clients may use the short-lived JWT returned by POST /api/v1/auth/login as a Bearer token.",
    )
    .setVersion("1.0")
    .addServer("http://localhost:3001/api/v1", "Local NestJS API")
    .addBearerAuth(
      { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      "access-token",
    )
    .build();
  const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("api/docs", app, swaggerDocument, {
    useGlobalPrefix: false,
    jsonDocumentUrl: "api/docs-json",
    yamlDocumentUrl: "api/docs-yaml",
  });

  await app.listen(Number(process.env.API_PORT ?? 3001), "127.0.0.1");
}
void bootstrap();

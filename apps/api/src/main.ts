import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { configureApp } from "./config/app.setup";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  configureApp(app, true);

  const configService = app.get(ConfigService);
  const port = configService.get<number>("port") ?? 3001;
  await app.listen(port);
}

void bootstrap();

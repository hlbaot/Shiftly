import { INestApplication, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import cookieParser from "cookie-parser";
import type { NextFunction, Request, Response } from "express";
import { ACCESS_COOKIE_NAME } from "../common/constants/auth-cookies";
import { HttpExceptionFilter } from "../common/filters/http-exception.filter";
import { ResponseInterceptor } from "../common/interceptors/response.interceptor";

export function configureApp(app: INestApplication, enableSwagger = true): void {
  const configService = app.get(ConfigService);

  const expressApp = app.getHttpAdapter().getInstance() as {
    set?: (key: string, value: unknown) => void;
  };
  expressApp.set?.("trust proxy", 1);

  app.use(cookieParser());
  app.use("/api/v1", (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("Pragma", "no-cache");
    res.vary("Cookie");
    next();
  });
  app.setGlobalPrefix("api/v1");
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());

  const frontendOrigins = configService.get<string[]>("frontendOrigins") ?? [
    "http://localhost:3000",
  ];
  app.enableCors({
    origin: frontendOrigins,
    credentials: true,
    allowedHeaders: ["Content-Type", "x-csrf-token"],
  });

  if (enableSwagger) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle("Shiftly API")
      .setDescription("Internal work-hour tracking and payroll REST API for a single restaurant")
      .setVersion("1.0")
      .addCookieAuth(ACCESS_COOKIE_NAME, undefined, ACCESS_COOKIE_NAME)
      .build();
    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup("docs", app, document);
  }
}

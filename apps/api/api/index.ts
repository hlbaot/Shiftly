import { NestFactory } from "@nestjs/core";
import { ExpressAdapter } from "@nestjs/platform-express";
import type { Express, Request, Response } from "express";
import { AppModule } from "../src/app.module";
import { configureApp } from "../src/config/app.setup";

let cachedServer: Express | null = null;

async function getServerlessExpressApp(): Promise<Express> {
  if (cachedServer) {
    return cachedServer;
  }

  const adapter = new ExpressAdapter();
  const nestApp = await NestFactory.create(AppModule, adapter);
  configureApp(nestApp, true);
  await nestApp.init();

  const server: Express = adapter.getInstance();
  cachedServer = server;
  return server;
}

export default async function handler(req: Request, res: Response): Promise<void> {
  const app = await getServerlessExpressApp();
  app(req, res);
}

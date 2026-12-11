import { Elysia } from "elysia";
import { ws } from "./ws/ws";

const app = new Elysia()
    .use(ws)
    .listen(3000);

console.log(
  `🦊 Elysia is running at ${app.server?.hostname}:${app.server?.port}`
);


// ws/ws.ts

import { Elysia } from "elysia";
import { GameManager } from "../game/game-logic";
import type { ClientSession, ClientMessage } from "./types";

const gameManager = new GameManager();

// Store active connections and their sessions.
const sessions = new Map<string, ClientSession>();

// Store sockets so we can broadcast to everyone.
const sockets = new Map<string, { send: (data: any) => unknown }>();

function send(socket: { send: (data: any) => unknown }, message: unknown) {
    socket.send(JSON.stringify(message));
}

function broadcast(message: unknown) {
    const payload = JSON.stringify(message);

    for (const socket of sockets.values()) {
        socket.send(payload);
    }
}

function broadcastGameState() {
    broadcast({
        type: "GAME_STATE",
        data: gameManager.getGameState()
    });
}

function sendError(
    ws: { send: (data: any) => unknown },
    message: string
) {
    send(ws, {
        type: "ERROR",
        data: { message }
    });
}

export const ws = new Elysia()
    .ws("/ws", {
        open(ws) {
            sessions.set(ws.id, { role: null });
            sockets.set(ws.id, ws);

            send(ws, {
                type: "CONNECTED",
                data: { connectionId: ws.id }
            });
        },

        message(ws, rawMessage) {
            let message: ClientMessage;

            try {
                message = (
                    typeof rawMessage === "string"
                        ? JSON.parse(rawMessage)
                        : rawMessage
                ) as ClientMessage;
            } catch {
                sendError(ws, "Invalid JSON message");
                return;
            }

            const session = sessions.get(ws.id);

            if (!session) {
                sendError(ws, "Session not found");
                return;
            }

            switch (message.type) {
                case "REGISTER_PLAYER": {
                    if (session.role !== null) {
                        return sendError(ws, "Already registered");
                    }

                    const player = gameManager.handlePlayerJoin(
                        message.data
                    );

                    session.role = "PLAYER";
                    session.player = player;

                    send(ws, {
                        type: "WELCOME",
                        data: { playerId: player.id }
                    });

                    broadcastGameState();
                    break;
                }

                case "MASTER_AUTH": {
                    if (session.role !== null) {
                        return sendError(ws, "Already registered");
                    }

                    if (message.data.key !== process.env.MASTER_KEY) {
                        return sendError(ws, "Invalid master key");
                    }

                    session.role = "MASTER";

                    send(ws, {
                        type: "AUTHENTICATED",
                        data: { role: "MASTER" }
                    });

                    send(ws, {
                        type: "GAME_STATE",
                        data: gameManager.getGameState()
                    });

                    console.log("Master login")

                    break;
                }

                case "CREATE_GAME": {
                    if (session.role !== "MASTER") {
                        return sendError(ws, "Permission denied");
                    }

                    gameManager.createGame(message.data);
                    broadcastGameState();
                    break;
                }

                case "START_GAME": {
                    if (session.role !== "MASTER") {
                        return sendError(ws, "Permission denied");
                    }

                    gameManager.startGame();
                    broadcastGameState();
                    break;
                }

                case "END_GAME": {
                    if (session.role !== "MASTER") {
                        return sendError(ws, "Permission denied");
                    }

                    gameManager.endGame();
                    broadcastGameState();
                    break;
                }

                case "GAME_ACTION": {
                    if (session.role !== "PLAYER" || !session.player) {
                        return sendError(ws, "Permission denied");
                    }

                    gameManager.handlePlayerAction(
                        session.player.id,
                        message.data
                    );

                    broadcastGameState();
                    break;
                }

                case "LEAVE": {
                    if (session.role === "PLAYER" && session.player) {
                        gameManager.handlePlayerLeave(session.player.id);
                        broadcastGameState();
                    }

                    ws.close();
                    break;
                }

                default:
                    sendError(ws, "Unknown message type");
            }
        },

        close(ws) {
            const session = sessions.get(ws.id);

            if (session?.role === "PLAYER" && session.player) {
                gameManager.handlePlayerLeave(session.player.id);
                broadcastGameState();
            }

            sessions.delete(ws.id);
            sockets.delete(ws.id);
        }
    });

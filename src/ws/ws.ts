import { Elysia } from "elysia";
import { GameManager } from "../game/game-logic";
import type {
    CaptureHistory,
    GameConfig,
    GameState,
    PlayerData,
} from "../type";
import type {
    ClientMessage,
    ClientSession,
    ServerMessage,
    WSMessage,
} from "./types";

type Socket = {
    id: string;
    send: (data: string) => unknown;
    close: () => unknown;
};

const sessions = new Map<string, ClientSession>();
const sockets = new Map<string, Socket>();

function send(socket: Socket, message: ServerMessage): void {
    socket.send(JSON.stringify(message));
}

function broadcast(message: ServerMessage): void {
    const payload = JSON.stringify(message);

    for (const socket of sockets.values()) {
        socket.send(payload);
    }
}

function broadcastGameState(): void {
    broadcast({
        event: "GAME_STATE",
        data: gameManager.getGameState(),
    });
}

const gameManager = new GameManager(broadcastGameState);

function sendError(
    socket: Socket,
    code: string,
    message: string,
): void {
    send(socket, {
        event: "ERROR",
        data: { code, message },
    });
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseMessage(rawMessage: unknown): ClientMessage | null {
    if (typeof rawMessage === "string") {
        try {
            const parsed: unknown = JSON.parse(rawMessage);
            return isRecord(parsed) && typeof parsed.event === "string"
                ? parsed as unknown as ClientMessage
                : null;
        } catch {
            return null;
        }
    }

    return isRecord(rawMessage) && typeof rawMessage.event === "string"
        ? rawMessage as unknown as ClientMessage
        : null;
}

function isGameConfig(data: unknown): data is GameConfig {
    return isRecord(data)
        && typeof data.col === "number"
        && typeof data.row === "number"
        && typeof data.duration === "number";
}

function isPlayerData(data: unknown): data is PlayerData {
    return isRecord(data)
        && typeof data.name === "string"
        && typeof data.team === "number";
}

function isElementId(data: unknown): data is { elementId: string } {
    return isRecord(data) && typeof data.elementId === "string";
}

function isSecret(data: unknown): data is { secret: string } {
    return isRecord(data) && typeof data.secret === "string";
}

function hasData<T>(
    message: WSMessage,
    guard: (data: unknown) => data is T,
): message is WSMessage<T> & { data: T } {
    return guard(message.data);
}

function sendGameState(socket: Socket): void {
    const data: GameState = gameManager.getGameState();
    send(socket, { event: "GAME_STATE", data });
}

function sendCaptureHistory(socket: Socket): void {
    const data: CaptureHistory[] = gameManager.getCaptureHistory();
    send(socket, { event: "CAPTURE_HISTORY", data });
}

export const ws = new Elysia()
    .ws("/ws", {
        open(socket) {
            sessions.set(socket.id, { role: null });
            sockets.set(socket.id, socket as Socket);
        },

        message(socket, rawMessage) {
            const message = parseMessage(rawMessage);
            const activeSocket = socket as Socket;

            if (!message) {
                sendError(activeSocket, "INVALID_MESSAGE", "Invalid WebSocket message");
                return;
            }

            const session = sessions.get(socket.id);
            if (!session) {
                sendError(activeSocket, "SESSION_NOT_FOUND", "Session not found");
                return;
            }

            switch (message.event) {
                case "MASTER_AUTH": {
                    if (session.role !== null) {
                        sendError(activeSocket, "ALREADY_AUTHENTICATED", "Already registered");
                        return;
                    }

                    if (!hasData(message, isSecret)) {
                        sendError(activeSocket, "INVALID_PAYLOAD", "Invalid MASTER_AUTH payload");
                        return;
                    }

                    const success = message.data.secret === process.env.MASTER_SECRET;
                    send(activeSocket, {
                        event: "MASTER_AUTH_RESULT",
                        data: {
                            success,
                            message: success ? undefined : "Invalid master secret",
                        },
                    });

                    if (success) {
                        session.role = "MASTER";
                    }
                    return;
                }

                case "JOIN_GAME": {
                    if (session.role !== null) {
                        sendError(activeSocket, "ALREADY_REGISTERED", "Already registered");
                        return;
                    }

                    if (!hasData(message, isPlayerData)) {
                        sendError(activeSocket, "INVALID_PAYLOAD", "Invalid JOIN_GAME payload");
                        return;
                    }

                    const result = gameManager.handlePlayerJoin(message.data);
                    if (!result.success) {
                        send(activeSocket, {
                            event: "JOIN_GAME_RESULT",
                            data: { success: false, message: result.message },
                        });
                        return;
                    }

                    session.role = "PLAYER";
                    session.player = result.data.player;
                    send(activeSocket, {
                        event: "JOIN_GAME_RESULT",
                        data: {
                            success: true,
                            playerId: result.data.player.id,
                        },
                    });
                    sendGameState(activeSocket);
                    return;
                }

                case "LEAVE_GAME": {
                    if (session.role !== "PLAYER" || !session.player) {
                        sendError(activeSocket, "PERMISSION_DENIED", "Permission denied");
                        return;
                    }

                    gameManager.handlePlayerLeave(session.player.id);
                    session.role = null;
                    session.player = undefined;
                    return;
                }

                case "CAPTURE_BLOCK": {
                    if (session.role !== "PLAYER" || !session.player) {
                        sendError(activeSocket, "PERMISSION_DENIED", "Permission denied");
                        return;
                    }

                    if (!hasData(message, isElementId)) {
                        sendError(activeSocket, "INVALID_PAYLOAD", "Invalid CAPTURE_BLOCK payload");
                        return;
                    }

                    const result = gameManager.handlePlayerAction(
                        session.player.id,
                        message.data.elementId,
                    );
                    send(activeSocket, {
                        event: "CAPTURE_RESULT",
                        data: {
                            success: result.success,
                            message: result.success ? undefined : result.message,
                        },
                    });
                    return;
                }

                case "CREATE_GAME": {
                    if (session.role !== "MASTER") {
                        sendError(activeSocket, "PERMISSION_DENIED", "Permission denied");
                        return;
                    }

                    if (!hasData(message, isGameConfig)) {
                        sendError(activeSocket, "INVALID_PAYLOAD", "Invalid CREATE_GAME payload");
                        return;
                    }

                    const result = gameManager.createGame(message.data);
                    if (!result.success) {
                        sendError(activeSocket, "INVALID_GAME_STATE", result.message);
                    }
                    return;
                }

                case "START_GAME": {
                    if (session.role !== "MASTER") {
                        sendError(activeSocket, "PERMISSION_DENIED", "Permission denied");
                        return;
                    }

                    const result = gameManager.startGame();
                    if (!result.success) {
                        sendError(activeSocket, "INVALID_GAME_STATE", result.message);
                    }
                    return;
                }

                case "END_GAME": {
                    if (session.role !== "MASTER") {
                        sendError(activeSocket, "PERMISSION_DENIED", "Permission denied");
                        return;
                    }

                    const result = gameManager.endGame();
                    if (!result.success) {
                        sendError(activeSocket, "INVALID_GAME_STATE", result.message);
                    }
                    return;
                }

                case "RESTART_GAME": {
                    if (session.role !== "MASTER") {
                        sendError(activeSocket, "PERMISSION_DENIED", "Permission denied");
                        return;
                    }

                    if (!hasData(message, isGameConfig)) {
                        sendError(activeSocket, "INVALID_PAYLOAD", "Invalid RESTART_GAME payload");
                        return;
                    }

                    const result = gameManager.restartGame(message.data);
                    if (!result.success) {
                        sendError(activeSocket, "INVALID_GAME_STATE", result.message);
                    }
                    return;
                }

                case "GET_GAME_STATE": {
                    if (session.role === null) {
                        sendError(activeSocket, "PERMISSION_DENIED", "Permission denied");
                        return;
                    }

                    sendGameState(activeSocket);
                    return;
                }

                case "GET_CAPTURE_HISTORY": {
                    if (session.role !== "MASTER") {
                        sendError(activeSocket, "PERMISSION_DENIED", "Permission denied");
                        return;
                    }

                    sendCaptureHistory(activeSocket);
                    return;
                }

                default:
                    sendError(activeSocket, "UNKNOWN_EVENT", "Unknown event");
            }
        },

        close(socket) {
            const session = sessions.get(socket.id);

            sockets.delete(socket.id);
            if (session?.role === "PLAYER" && session.player) {
                gameManager.handlePlayerLeave(session.player.id);
            }

            sessions.delete(socket.id);
        },
    });

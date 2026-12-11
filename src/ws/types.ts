import type {
    CaptureHistory,
    GameConfig,
    GameState,
    Player,
    PlayerData,
} from "../type";

export type ClientRole = "PLAYER" | "MASTER" | null;

export type ClientSession = {
    role: ClientRole;
    player?: Player;
};

export type WSMessage<T = unknown> = {
    event: string;
    data?: T;
};

export type ClientMessage =
    | (WSMessage<{ secret: string }> & { event: "MASTER_AUTH" })
    | (WSMessage<GameConfig> & { event: "CREATE_GAME" | "RESTART_GAME" })
    | (WSMessage & { event: "START_GAME" | "END_GAME" | "GET_GAME_STATE" })
    | (WSMessage<PlayerData> & { event: "JOIN_GAME" })
    | (WSMessage<{ elementId: string }> & { event: "CAPTURE_BLOCK" })
    | (WSMessage & { event: "LEAVE_GAME" | "GET_CAPTURE_HISTORY" });

export type ServerMessage =
    | (WSMessage<{ success: boolean; message?: string }> & {
        event: "MASTER_AUTH_RESULT" | "CAPTURE_RESULT";
    })
    | (WSMessage<{ success: boolean; playerId?: string; message?: string }> & {
        event: "JOIN_GAME_RESULT";
    })
    | (WSMessage<GameState> & { event: "GAME_STATE" })
    | (WSMessage<CaptureHistory[]> & { event: "CAPTURE_HISTORY" })
    | (WSMessage<{ code: string; message: string }> & { event: "ERROR" });

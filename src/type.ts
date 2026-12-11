export type GameStatus = "NONE" | "WAITING" | "PLAYING" | "ENDED";

export type Player = {
    id: string;
    name: string;
    team: number;
};

export type Block = {
    id: string;
    elementId: string;
    team: number | null;
    capturedBy: string | null;
    position: {
        col: number;
        row: number;
    };
};

export type CaptureHistory = {
    time: number;
    blockId: string;
    playerId: string;
    playerName: string;
    team: number;
};

export type GameState = {
    status: GameStatus;
    board: {
        col: number;
        row: number;
    };
    duration: number;
    endTime: number | null;
    blocks: Block[];
    players: Player[];
};

export type GameConfig = {
    col: number;
    row: number;
    duration: number;
};

export type PlayerData = {
    name: string;
    team: number;
};

export type OperationResult<T = undefined> =
    | ([T] extends [undefined]
        ? { success: true }
        : { success: true; data: T })
    | {
        success: false;
        message: string;
    };
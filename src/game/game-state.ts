import type { GameConfig, GameState } from "../type";

export const createInitGameState = (): GameState => {
    return {
        status: "NONE",
        board: { col: 8, row: 8 },
        duration: 180,
        endTime: null,
        blocks: [],
        players: [],
    };
};

export const createGameState = ({ col, row, duration }: GameConfig): GameState => {
    return {
        status: "WAITING",
        board: { col, row },
        duration,
        endTime: null,
        blocks: [],
        players: [],
    };
};

import { GameState } from "../type"

export const createInitGameState = (): GameState => {
    return {
        status: "NONE",
        board: {col: 8, row: 8},
        blocks: [],
        players: []
    }
}

export const createGameState = (col: number, row: number): GameState => {
    return {
        status: "WAITING",
        board: {col, row},
        blocks: [],
        players: []
    }
}

export type Player = {
    id: string,
    name: string,
    team: number,
}

type Block = {
    id: string,
    elementId: string,
    team: number | null,
    capturedBy: string | null,
    position: {col: number, row: number}    
}

type GameStatus =
    | "NONE"
    | "WAITING"
    | "PLAYING"
    | "ENDED"

export type GameState = {
    status: GameStatus,
    board: {
        col: number,
        row: number
    },
    blocks: Block[]
    players: Player[]
}

export type CreateGameParams = {
    col: number,
    row: number
}

export type PlayerData = {
    name: string,
    team: number,
}

export type PlayerAction = 
    {type: "CAPTURE", blockId: string}
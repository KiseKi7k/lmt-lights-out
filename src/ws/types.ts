// ws/ws.types.ts

import type { CreateGameParams, GameState, Player, PlayerAction, PlayerData } from "../type";

export type ClientRole = "PLAYER" | "MASTER" | null;

export type ClientSession = {
    role: ClientRole;
    player?: Player;
};

export type ClientMessage =
    | { type: "REGISTER_PLAYER"; data: PlayerData }
    | { type: "MASTER_AUTH"; data: { key: string } }
    | { type: "GAME_ACTION"; data: PlayerAction }
    | { type: "CREATE_GAME"; data: CreateGameParams }
    | { type: "START_GAME" }
    | { type: "END_GAME" }
    | { type: "LEAVE" };

export type ServerMessage =
    | { type: "CONNECTED"; data: { connectionId: string } }
    | { type: "WELCOME"; data: { playerId: string } }
    | { type: "GAME_STATE"; data: GameState }
    | { type: "ERROR"; data: { message: string } };
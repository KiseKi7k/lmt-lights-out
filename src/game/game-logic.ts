import { CreateGameParams, Player, PlayerAction, PlayerData } from "../type";
import { createGameState, createInitGameState } from "./game-state";
import { createId } from "@paralleldrive/cuid2";

export class GameManager {
    private gameState = createInitGameState();

    createGame({col, row}: CreateGameParams) {
        this.gameState = createGameState(col, row)
    }

    handlePlayerJoin(playerData: PlayerData): Player {
        const id = createId();
        const player = { id, ...playerData }
        this.gameState.players.push(player);

        return player
    }

    handlePlayerLeave(playerId: string) {
        this.gameState.players = this.gameState.players.filter(p => p.id !== playerId);
    }

    handlePlayerAction(playerId: string, action: PlayerAction) {
        if (this.gameState.status !== "PLAYING") {
            console.log("Game is not running");
            return
        }

        const player = this.gameState.players.find(p => p.id === playerId)
        if (!player) {
            console.log("Player not found");
            return
        }
    
        switch (action.type) {
            case "CAPTURE":
                this.handleCapture(player, action.blockId);
                break;
        }
    }

    handleCapture(player: Player, blockId: string) {
        const block = this.gameState.blocks.find(b => b.id === blockId);
        if (!block) {
            console.log("Block not found");
            return
        }

        if (block.team === player.team) return;

        block.team = player.team;
        block.capturedBy = player.name;
        
    }

    startGame() {
        if (this.gameState.status !== "WAITING") {
            console.log("Cannot start game")
            return
        }

        this.gameState.status = "PLAYING"
    }

    endGame() {
        if (this.gameState.status !== "PLAYING") {
            console.log("Game is not start")
            return
        }

        this.gameState.status = "ENDED"
    }

    getGameState() {
        return structuredClone(this.gameState);
    }
}


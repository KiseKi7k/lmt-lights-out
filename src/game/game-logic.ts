import { createId } from "@paralleldrive/cuid2";
import type {
    Block,
    CaptureHistory,
    GameConfig,
    GameState,
    OperationResult,
    Player,
    PlayerData,
} from "../type";
import { createGameState, createInitGameState } from "./game-state";

type LeaderboardEntry = {
    team: number;
    score: number;
};

export class GameManager {
    private gameState: GameState = createInitGameState();
    private captureHistory: CaptureHistory[] = [];
    private endTimer: ReturnType<typeof setTimeout> | null = null;

    constructor(private readonly onStateChange: () => void = () => {}) {}

    createGame(config: GameConfig): OperationResult {
        if (this.gameState.status !== "NONE") {
            return { success: false, message: "Game can only be created from NONE" };
        }

        const validationError = this.validateConfig(config);
        if (validationError) {
            return { success: false, message: validationError };
        }

        this.gameState = createGameState(config);
        this.gameState.blocks = this.generateBoard(config);
        this.captureHistory = [];
        this.notifyStateChange();

        return { success: true };
    }

    handlePlayerJoin(playerData: PlayerData): OperationResult<{ player: Player }> {
        if (
            this.gameState.status !== "WAITING"
            && this.gameState.status !== "PLAYING"
        ) {
            return {
                success: false,
                message: "Players can only join a waiting or playing game",
            };
        }

        const player: Player = {
            id: createId(),
            ...playerData,
        };

        this.gameState.players.push(player);
        this.notifyStateChange();

        return { success: true, data: { player } };
    }

    handlePlayerLeave(playerId: string): OperationResult {
        const playerExists = this.gameState.players.some(
            (player) => player.id === playerId,
        );

        if (!playerExists) {
            return { success: false, message: "Player not found" };
        }

        this.gameState.players = this.gameState.players.filter(
            (player) => player.id !== playerId,
        );
        this.notifyStateChange();

        return { success: true };
    }

    handlePlayerAction(
        playerId: string,
        elementId: string,
    ): OperationResult {
        return this.handleCapture(playerId, elementId);
    }

    handleCapture(playerId: string, elementId: string): OperationResult {
        if (this.gameState.status !== "PLAYING") {
            return { success: false, message: "Game is not playing" };
        }

        const player = this.gameState.players.find(
            (candidate) => candidate.id === playerId,
        );
        if (!player) {
            return { success: false, message: "Player not found" };
        }

        const block = this.gameState.blocks.find(
            (candidate) => candidate.elementId === elementId,
        );
        if (!block) {
            return { success: false, message: "Block not found" };
        }

        if (block.team === player.team) {
            return {
                success: false,
                message: "Block is already owned by the player's team",
            };
        }

        block.team = player.team;
        block.capturedBy = player.id;
        this.captureHistory.push({
            time: Date.now(),
            blockId: block.id,
            playerId: player.id,
            playerName: player.name,
            team: player.team,
        });
        this.notifyStateChange();

        return { success: true };
    }

    startGame(): OperationResult {
        if (this.gameState.status !== "WAITING") {
            return { success: false, message: "Game can only start from WAITING" };
        }

        this.gameState.status = "PLAYING";
        this.gameState.endTime = Date.now() + this.gameState.duration * 1000;
        this.endTimer = setTimeout(() => {
            this.endTimer = null;
            if (this.gameState.status === "PLAYING") {
                this.endGame();
            }
        }, this.gameState.duration * 1000);
        this.notifyStateChange();

        return { success: true };
    }

    endGame(): OperationResult {
        if (this.gameState.status !== "PLAYING") {
            return { success: false, message: "Game can only end from PLAYING" };
        }

        this.clearEndTimer();
        this.gameState.status = "ENDED";
        this.notifyStateChange();

        return { success: true };
    }

    restartGame(config: GameConfig): OperationResult {
        if (this.gameState.status !== "ENDED") {
            return { success: false, message: "Game can only restart from ENDED" };
        }

        const validationError = this.validateConfig(config);
        if (validationError) {
            return { success: false, message: validationError };
        }

        const players = this.gameState.players;
        this.clearEndTimer();
        this.gameState = createGameState(config);
        this.gameState.players = players;
        this.gameState.blocks = this.generateBoard(config);
        this.captureHistory = [];
        this.notifyStateChange();

        return { success: true };
    }

    getGameState(): GameState {
        return structuredClone(this.gameState);
    }

    getCaptureHistory(): CaptureHistory[] {
        return structuredClone(this.captureHistory);
    }

    getLeaderboard(): LeaderboardEntry[] {
        return Array.from({ length: 8 }, (_, index) => {
            const team = index + 1;

            return {
                team,
                score: this.gameState.blocks.filter(
                    (block) => block.team === team,
                ).length,
            };
        });
    }

    private generateBoard(config: GameConfig): Block[] {
        const elementIds = new Set<string>();
        const blockIds = new Set<string>();
        const blocks: Block[] = [];

        for (let row = 0; row < config.row; row++) {
            for (let col = 0; col < config.col; col++) {
                let elementId = createId();
                while (elementIds.has(elementId)) {
                    elementId = createId();
                }
                elementIds.add(elementId);

                let blockId = createId();
                while (blockIds.has(blockId)) {
                    blockId = createId();
                }
                blockIds.add(blockId);

                blocks.push({
                    id: blockId,
                    elementId,
                    team: null,
                    capturedBy: null,
                    position: { col, row },
                });
            }
        }

        return blocks;
    }

    private validateConfig(config: GameConfig): string | null {
        if (
            !Number.isInteger(config.col)
            || config.col <= 0
            || !Number.isInteger(config.row)
            || config.row <= 0
            || !Number.isFinite(config.duration)
            || config.duration <= 0
        ) {
            return "Grid dimensions must be positive integers and duration must be positive";
        }

        return null;
    }

    private clearEndTimer(): void {
        if (this.endTimer !== null) {
            clearTimeout(this.endTimer);
            this.endTimer = null;
        }
    }

    private notifyStateChange(): void {
        this.onStateChange();
    }
}

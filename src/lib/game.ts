export const modelOptions = [
	{ value: "gpt-5.4", label: "GPT-5.4", detail: "Tournament" },
	{ value: "gpt-5.4-mini", label: "GPT-5.4 mini", detail: "Rapid" },
] as const;

export const reasoningOptions = [
	{ value: "low", label: "Low", detail: "Fast moves" },
	{ value: "medium", label: "Medium", detail: "Balanced" },
	{ value: "high", label: "High", detail: "Deep calculation" },
] as const;

export type ModelId = (typeof modelOptions)[number]["value"];
export type ReasoningEffort = (typeof reasoningOptions)[number]["value"];

export type MoveLog = {
	color: "w" | "b";
	from: string;
	san: string;
	to: string;
};

export type ModelMove = {
	from: string;
	promotion?: "b" | "n" | "q" | "r";
	to: string;
};

export type GameSnapshot = {
	fen: string;
	model: ModelId;
	moves: MoveLog[];
	reasoning: ReasoningEffort;
};

export function getGameStatus(
	isGameOver: boolean,
	isThinking: boolean,
	turn: "b" | "w",
) {
	if (isGameOver) {
		return "Game complete";
	}

	if (isThinking) {
		return "Model calculating";
	}

	return turn === "w" ? "Your move" : "Model to move";
}

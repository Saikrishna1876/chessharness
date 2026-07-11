/// <reference types="vite/client" />

import type { ModelId, ModelMove, ReasoningEffort } from "@/lib/game";
import type { CodexStatus } from "@/lib/runtime";

declare global {
	interface Window {
		chessHarness?: {
			checkCodex: () => Promise<CodexStatus>;
			requestMove: (input: {
				fen: string;
				model: ModelId;
				reasoning: ReasoningEffort;
			}) => Promise<ModelMove>;
		};
	}
}

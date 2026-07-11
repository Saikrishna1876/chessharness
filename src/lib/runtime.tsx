import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useMemo,
	useState,
} from "react";
import type { GameSnapshot, ModelMove } from "@/lib/game";

export type CodexStatus = {
	authenticated: boolean;
	desktop: boolean;
	installed: boolean;
	version: string | null;
};

type SessionState = {
	codexStatus: CodexStatus;
	isChecking: boolean;
	refreshStatus: () => Promise<void>;
};

type GameRuntime = {
	isEngineReady: boolean;
	requestMove?: (input: {
		fen: string;
		model: GameSnapshot["model"];
		reasoning: GameSnapshot["reasoning"];
	}) => Promise<ModelMove>;
};

const unavailableStatus: CodexStatus = {
	authenticated: false,
	desktop: false,
	installed: false,
	version: null,
};

const SessionContext = createContext<SessionState>({
	codexStatus: unavailableStatus,
	isChecking: true,
	refreshStatus: async () => undefined,
});
const GameRuntimeContext = createContext<GameRuntime>({ isEngineReady: false });

export function DesktopRuntimeProvider({ children }: { children: ReactNode }) {
	const [codexStatus, setCodexStatus] = useState(unavailableStatus);
	const [isChecking, setIsChecking] = useState(true);

	const refreshStatus = useCallback(async () => {
		setIsChecking(true);
		try {
			setCodexStatus(
				window.chessHarness
					? await window.chessHarness.checkCodex()
					: unavailableStatus,
			);
		} finally {
			setIsChecking(false);
		}
	}, []);

	useEffect(() => {
		void refreshStatus();
	}, [refreshStatus]);

	const gameRuntime = useMemo<GameRuntime>(() => {
		const isEngineReady = codexStatus.installed && codexStatus.authenticated;
		const bridge = window.chessHarness;
		return {
			isEngineReady,
			requestMove:
				isEngineReady && bridge
					? (input) => bridge.requestMove(input)
					: undefined,
		};
	}, [codexStatus]);

	return (
		<SessionContext.Provider value={{ codexStatus, isChecking, refreshStatus }}>
			<GameRuntimeContext.Provider value={gameRuntime}>
				{children}
			</GameRuntimeContext.Provider>
		</SessionContext.Provider>
	);
}

export function useGameRuntime() {
	return useContext(GameRuntimeContext);
}

export function useSessionState() {
	return useContext(SessionContext);
}

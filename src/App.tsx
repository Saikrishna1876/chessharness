import { Chess } from "chess.js";
import {
	Bot,
	ChevronLeft,
	ChevronRight,
	LoaderCircle,
	RotateCcw,
	Settings2,
	ShieldCheck,
	Sparkles,
	UserRound,
} from "lucide-react";
import { useMemo, useState } from "react";
import { Chessboard } from "react-chessboard";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/components/ui/card";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
	type ModelId,
	type MoveLog,
	modelOptions,
	type ReasoningEffort,
	reasoningOptions,
} from "@/lib/game";
import { useGameRuntime, useSessionState } from "@/lib/runtime";

type ConfigSection = "account" | "model" | null;

function App() {
	const { codexStatus, isChecking, refreshStatus } = useSessionState();
	const { isEngineReady, requestMove } = useGameRuntime();
	const isDesktop = codexStatus.desktop;
	const isAuthConfigured = codexStatus.installed;
	const isAuthLoaded = !isChecking;
	const isSignedIn = codexStatus.authenticated;
	const [game, setGame] = useState(() => new Chess());
	const [moves, setMoves] = useState<MoveLog[]>([]);
	const [positions, setPositions] = useState(() => [new Chess().fen()]);
	const [viewedPly, setViewedPly] = useState(0);
	const [model, setModel] = useState<ModelId>("gpt-5.4");
	const [reasoning, setReasoning] = useState<ReasoningEffort>("medium");
	const [isThinking, setIsThinking] = useState(false);
	const [message, setMessage] = useState("Board ready. White to play.");
	const [configSection, setConfigSection] = useState<ConfigSection>(null);

	const isGameOver = game.isGameOver();
	const isViewingLatest = viewedPly === moves.length;
	const displayedFen = positions[viewedPly] ?? game.fen();
	const boardEnabled =
		isAuthLoaded &&
		isSignedIn &&
		isEngineReady &&
		!isThinking &&
		!isGameOver &&
		isViewingLatest &&
		game.turn() === "w";
	const moveRows = useMemo(() => {
		const rows: Array<{
			black?: MoveLog;
			number: number;
			white?: MoveLog;
		}> = [];

		for (let index = 0; index < moves.length; index += 2) {
			rows.push({
				black: moves[index + 1],
				number: index / 2 + 1,
				white: moves[index],
			});
		}

		return rows;
	}, [moves]);

	const requestOpponentMove = async (
		nextGame: Chess,
		nextMoves: MoveLog[],
		nextPositions: string[],
	) => {
		if (!requestMove) {
			return;
		}

		setIsThinking(true);
		setMessage("Model is calculating...");

		try {
			const reply = await requestMove({
				fen: nextGame.fen(),
				model,
				reasoning,
			});
			const replyMove = nextGame.move({
				from: reply.from,
				promotion: reply.promotion ?? "q",
				to: reply.to,
			});
			const completedMoves = [
				...nextMoves,
				{
					color: replyMove.color,
					from: replyMove.from,
					san: replyMove.san,
					to: replyMove.to,
				},
			];
			const completedPositions = [...nextPositions, nextGame.fen()];

			setGame(new Chess(nextGame.fen()));
			setMoves(completedMoves);
			setPositions(completedPositions);
			setViewedPly(completedMoves.length);
			setMessage(nextGame.isGameOver() ? "Game complete." : "Your move.");
		} catch (error) {
			setMessage(
				error instanceof Error
					? error.message
					: "Model move could not be completed.",
			);
		} finally {
			setIsThinking(false);
		}
	};

	const handlePieceDrop = ({
		sourceSquare,
		targetSquare,
	}: {
		sourceSquare: string;
		targetSquare: string | null;
	}) => {
		if (!targetSquare || !boardEnabled) {
			return false;
		}

		const nextGame = new Chess(game.fen());

		try {
			const move = nextGame.move({
				from: sourceSquare,
				promotion: "q",
				to: targetSquare,
			});
			const nextMoves = [
				...moves,
				{ color: move.color, from: move.from, san: move.san, to: move.to },
			];
			const nextPositions = [...positions, nextGame.fen()];

			setGame(nextGame);
			setMoves(nextMoves);
			setPositions(nextPositions);
			setViewedPly(nextMoves.length);
			void requestOpponentMove(nextGame, nextMoves, nextPositions);
			return true;
		} catch {
			return false;
		}
	};

	const resetGame = () => {
		const nextGame = new Chess();
		setGame(nextGame);
		setMoves([]);
		setPositions([nextGame.fen()]);
		setViewedPly(0);
		setIsThinking(false);
		setMessage("New board. White to play.");
	};

	const modelLabel =
		modelOptions.find((option) => option.value === model)?.label ?? "GPT-5.4";
	const reasoningLabel =
		reasoningOptions.find((option) => option.value === reasoning)?.label ??
		"Medium";
	const engineLabel = isThinking
		? "Thinking"
		: isEngineReady
			? "Ready"
			: "Setup required";

	return (
		<div className="dark min-h-svh bg-background text-foreground">
			<main className="mx-auto min-h-svh max-w-7xl">
				<header className="flex flex-wrap items-center gap-4 px-4 py-4 sm:flex-nowrap sm:px-6">
					<div className="flex min-w-0 flex-1 flex-wrap items-end gap-3">
						<div className="grid gap-1.5">
							<span className="text-xs font-medium text-muted-foreground">
								Model
							</span>
							<Select
								onValueChange={(value) => setModel(value as ModelId)}
								value={model}
							>
								<SelectTrigger className="w-36">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{modelOptions.map((option) => (
										<SelectItem key={option.value} value={option.value}>
											{option.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
						<div className="grid gap-1.5">
							<span className="text-xs font-medium text-muted-foreground">
								Reasoning level
							</span>
							<Select
								onValueChange={(value) =>
									setReasoning(value as ReasoningEffort)
								}
								value={reasoning}
							>
								<SelectTrigger className="w-36">
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									{reasoningOptions.map((option) => (
										<SelectItem key={option.value} value={option.value}>
											{option.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						</div>
					</div>

					<Button
						aria-label="Codex status"
						onClick={() => setConfigSection("account")}
						size="icon"
						variant="outline"
					>
						<Settings2 />
					</Button>
				</header>
				<Separator />

				<div className="grid gap-8 p-4 sm:p-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
					<section className="min-w-0">
						<div className="mb-4 flex items-center justify-between gap-4">
							<div>
								<h1 className="font-heading text-base font-medium">
									{modelLabel}
								</h1>
								<p className="text-sm text-muted-foreground">
									{isThinking
										? "Calculating move"
										: isEngineReady
											? "Playing black"
											: "Codex unavailable"}
								</p>
							</div>
							<Badge variant={isEngineReady ? "secondary" : "outline"}>
								{engineLabel}
							</Badge>
						</div>
						<div className="relative mx-auto w-full max-w-2xl overflow-hidden rounded-lg border">
							<Chessboard
								options={{
									allowDragging: boardEnabled,
									animationDurationInMs: 180,
									onPieceDrop: handlePieceDrop,
									position: displayedFen,
									showNotation: true,
								}}
							/>
							{!boardEnabled && (
								<div className="absolute inset-0 grid place-items-center bg-background/80 p-6 text-center backdrop-blur-sm">
									<div className="grid max-w-sm justify-items-center gap-3 rounded-lg border bg-background p-6 shadow-sm">
										{isGameOver ? (
											<Sparkles className="size-6 text-primary" />
										) : isThinking ? (
											<LoaderCircle className="size-6 animate-spin text-primary" />
										) : !isAuthLoaded ? (
											<LoaderCircle className="size-6 animate-spin text-primary" />
										) : !isAuthConfigured ? (
											<ShieldCheck className="size-6 text-primary" />
										) : !isSignedIn ? (
											<UserRound className="size-6 text-primary" />
										) : !isEngineReady ? (
											<Bot className="size-6 text-primary" />
										) : (
											<Sparkles className="size-6 text-primary" />
										)}
										<h2 className="font-heading text-base font-medium">
											{isGameOver
												? "Game complete"
												: isThinking
													? "Model is calculating"
													: !isAuthLoaded
														? "Checking session"
														: !isDesktop
															? "Desktop app required"
															: !isAuthConfigured
																? "Codex CLI required"
																: !isSignedIn
																	? "Codex login required"
																	: !isEngineReady
																		? "Engine not connected"
																		: "Reviewing move"}
										</h2>
										<p className="text-sm text-muted-foreground">
											{isGameOver
												? "Start a new game from the move panel."
												: !isDesktop
													? "Browser preview cannot access local Codex. Open the Electron app."
													: !isAuthConfigured
														? "Install Codex CLI, then reopen ChessHarness."
														: !isSignedIn
															? "Run `codex login` in Terminal, then recheck."
															: !isEngineReady
																? "Codex app-server is unavailable."
																: message}
										</p>
										{isDesktop &&
											isAuthLoaded &&
											(!isAuthConfigured || !isSignedIn) && (
												<Button
													onClick={() => void refreshStatus()}
													type="button"
												>
													Recheck Codex
												</Button>
											)}
									</div>
								</div>
							)}
						</div>
					</section>

					<Card className="flex min-h-[28rem] flex-col">
						<CardHeader>
							<div className="flex items-center justify-between gap-3">
								<div>
									<CardTitle>Moves</CardTitle>
									<CardDescription>{message}</CardDescription>
								</div>
								<Badge variant="outline">{reasoningLabel}</Badge>
							</div>
						</CardHeader>
						<Separator />
						<CardContent className="flex min-h-0 flex-1 flex-col gap-4 p-4">
							<ScrollArea className="min-h-0 flex-1 rounded-md border">
								<div className="space-y-1 p-2">
									{moveRows.length === 0 ? (
										<p className="p-3 text-sm text-muted-foreground">
											No moves yet.
										</p>
									) : (
										moveRows.map((row, index) => {
											const whitePly = index * 2 + 1;
											const blackPly = index * 2 + 2;

											return (
												<div
													className="grid grid-cols-[2rem_1fr_1fr] items-center gap-1 rounded-md bg-muted/40 p-1"
													key={row.number}
												>
													<span className="text-center text-xs text-muted-foreground">
														{row.number}.
													</span>
													<Button
														className="justify-start"
														disabled={!row.white}
														onClick={() => setViewedPly(whitePly)}
														size="sm"
														variant={
															viewedPly === whitePly ? "secondary" : "ghost"
														}
													>
														{row.white?.san ?? ""}
													</Button>
													<Button
														className="justify-start"
														disabled={!row.black}
														onClick={() => setViewedPly(blackPly)}
														size="sm"
														variant={
															viewedPly === blackPly ? "secondary" : "ghost"
														}
													>
														{row.black?.san ?? ""}
													</Button>
												</div>
											);
										})
									)}
								</div>
							</ScrollArea>
							<div className="grid grid-cols-3 gap-2">
								<Button
									disabled={viewedPly === 0}
									onClick={() => setViewedPly((ply) => Math.max(0, ply - 1))}
									size="icon"
									variant="outline"
								>
									<ChevronLeft />
									<span className="sr-only">Previous move</span>
								</Button>
								<Button onClick={resetGame} variant="outline">
									<RotateCcw />
									New game
								</Button>
								<Button
									disabled={viewedPly === moves.length}
									onClick={() =>
										setViewedPly((ply) => Math.min(moves.length, ply + 1))
									}
									size="icon"
									variant="outline"
								>
									<ChevronRight />
									<span className="sr-only">Next move</span>
								</Button>
							</div>
						</CardContent>
					</Card>
				</div>
			</main>

			<Dialog
				onOpenChange={(open) => !open && setConfigSection(null)}
				open={configSection !== null}
			>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>
							{configSection === "account" ? "Codex readiness" : "Model access"}
						</DialogTitle>
						<DialogDescription>
							{configSection === "account"
								? "ChessHarness uses your local Codex login."
								: "Moves run through local Codex app-server."}
						</DialogDescription>
					</DialogHeader>
					<Separator />
					<div className="grid gap-3 text-sm">
						<div className="flex items-center justify-between gap-4">
							<span className="text-muted-foreground">Desktop runtime</span>
							<Badge variant={isDesktop ? "secondary" : "outline"}>
								{isDesktop ? "Electron" : "Browser preview"}
							</Badge>
						</div>
						<div className="flex items-center justify-between gap-4">
							<span className="text-muted-foreground">1. Codex CLI</span>
							<Badge variant={codexStatus.installed ? "secondary" : "outline"}>
								{codexStatus.installed ? codexStatus.version : "Not installed"}
							</Badge>
						</div>
						<div className="flex items-center justify-between gap-4">
							<span className="text-muted-foreground">2. Codex login</span>
							<Badge
								variant={codexStatus.authenticated ? "secondary" : "outline"}
							>
								{codexStatus.authenticated
									? "Authenticated"
									: "Run codex login"}
							</Badge>
						</div>
						<Button
							disabled={isChecking || !isDesktop}
							onClick={() => void refreshStatus()}
							variant="outline"
						>
							{isChecking && <LoaderCircle className="animate-spin" />}
							Recheck
						</Button>
					</div>
				</DialogContent>
			</Dialog>
		</div>
	);
}

export default App;

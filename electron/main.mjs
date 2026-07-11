import { execFile as execFileCallback, spawn } from "node:child_process";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { app, BrowserWindow, ipcMain } from "electron";

const execFile = promisify(execFileCallback);
const rootDirectory = path.resolve(
	path.dirname(fileURLToPath(import.meta.url)),
	"..",
);
const getWorkingDirectory = () =>
	app.isPackaged ? app.getPath("userData") : rootDirectory;
const codexEnvironment = {
	...process.env,
	PATH: [
		process.env.PATH,
		"/usr/local/bin",
		"/opt/homebrew/bin",
		"/usr/bin",
		"/bin",
	]
		.filter(Boolean)
		.join(path.delimiter),
};

const moveSchema = {
	type: "object",
	additionalProperties: false,
	properties: {
		from: { type: "string", pattern: "^[a-h][1-8]$" },
		to: { type: "string", pattern: "^[a-h][1-8]$" },
		promotion: { type: "string", enum: ["q", "r", "b", "n"] },
	},
	required: ["from", "to"],
};

class CodexAppServer {
	constructor(command) {
		this.command = command;
		this.nextId = 1;
		this.pending = new Map();
		this.turns = new Map();
		this.process = null;
	}

	async start() {
		if (this.process) return;

		this.process = spawn(this.command, ["app-server", "--stdio"], {
			cwd: getWorkingDirectory(),
			env: codexEnvironment,
			stdio: ["pipe", "pipe", "pipe"],
		});

		const lines = createInterface({ input: this.process.stdout });
		lines.on("line", (line) => this.handleLine(line));
		this.process.stderr.on("data", (chunk) => {
			const text = chunk.toString().trim();
			if (text) console.error(`[codex app-server] ${text}`);
		});
		this.process.once("exit", () =>
			this.stop(new Error("Codex app-server stopped.")),
		);

		await this.request("initialize", {
			clientInfo: {
				name: "chessharness",
				title: "ChessHarness",
				version: app.getVersion(),
			},
			capabilities: { experimentalApi: true, requestAttestation: false },
		});
		this.notify("initialized");
	}

	stop(error = new Error("Codex app-server closed.")) {
		const runningProcess = this.process;
		this.process = null;
		if (runningProcess && !runningProcess.killed) runningProcess.kill();
		for (const pending of this.pending.values()) pending.reject(error);
		for (const turn of this.turns.values()) turn.reject(error);
		this.pending.clear();
		this.turns.clear();
	}

	send(message) {
		if (!this.process?.stdin.writable)
			throw new Error("Codex app-server is unavailable.");
		this.process.stdin.write(`${JSON.stringify(message)}\n`);
	}

	notify(method, params) {
		this.send(params === undefined ? { method } : { method, params });
	}

	request(method, params) {
		const id = this.nextId++;
		return new Promise((resolve, reject) => {
			this.pending.set(id, { resolve, reject });
			this.send({ id, method, params });
		});
	}

	handleLine(line) {
		let message;
		try {
			message = JSON.parse(line);
		} catch {
			return;
		}

		if (
			message.id !== undefined &&
			("result" in message || "error" in message)
		) {
			const pending = this.pending.get(message.id);
			if (!pending) return;
			this.pending.delete(message.id);
			if (message.error)
				pending.reject(
					new Error(message.error.message ?? "Codex request failed."),
				);
			else pending.resolve(message.result);
			return;
		}

		if (message.id !== undefined && message.method) {
			this.send({
				id: message.id,
				error: { code: -32601, message: "Unsupported client request." },
			});
			return;
		}

		if (
			message.method === "item/completed" &&
			message.params?.item?.type === "agentMessage"
		) {
			const turn = this.turns.get(message.params.turnId);
			if (turn) turn.output = message.params.item.text;
		}

		if (message.method === "turn/completed") {
			const turn = this.turns.get(message.params?.turn?.id);
			if (!turn) return;
			this.turns.delete(message.params.turn.id);
			const completedOutput = [...(message.params.turn.items ?? [])]
				.reverse()
				.find((item) => item.type === "agentMessage")?.text;
			if (message.params.turn.status === "completed") {
				turn.resolve(turn.output || completedOutput || "");
			} else
				turn.reject(
					new Error(message.params.turn.error?.message ?? "Codex turn failed."),
				);
		}
	}

	async requestMove({ fen, model, reasoning }) {
		await this.start();
		const startedThread = await this.request("thread/start", {
			model,
			allowProviderModelFallback: true,
			cwd: getWorkingDirectory(),
			approvalPolicy: "never",
			sandbox: "read-only",
			ephemeral: true,
			baseInstructions:
				"Select one legal chess move. Never call tools. Return only requested JSON.",
		});
		const startedTurn = await this.request("turn/start", {
			threadId: startedThread.thread.id,
			input: [
				{
					type: "text",
					text: `Play Black from this FEN: ${fen}`,
					text_elements: [],
				},
			],
			effort: reasoning,
			outputSchema: moveSchema,
		});

		const output = await new Promise((resolve, reject) => {
			const timer = setTimeout(() => {
				this.turns.delete(startedTurn.turn.id);
				reject(new Error("Codex move timed out."));
			}, 120_000);
			this.turns.set(startedTurn.turn.id, {
				output: "",
				resolve: (value) => {
					clearTimeout(timer);
					resolve(value);
				},
				reject: (error) => {
					clearTimeout(timer);
					reject(error);
				},
			});
		});

		let move;
		try {
			move = JSON.parse(output);
		} catch {
			throw new Error("Codex returned an invalid chess move.");
		}
		if (!move || typeof move.from !== "string" || typeof move.to !== "string") {
			throw new Error("Codex returned an invalid chess move.");
		}
		return move;
	}
}

let codexServer = null;

async function checkCodex() {
	try {
		const versionResult = await execFile("codex", ["--version"], {
			env: codexEnvironment,
		});
		const command = "codex";
		try {
			const authResult = await execFile(command, ["login", "status"], {
				env: codexEnvironment,
			});
			return {
				installed: true,
				authenticated: /logged in/i.test(
					`${authResult.stdout}\n${authResult.stderr}`,
				),
				desktop: true,
				version: versionResult.stdout.trim(),
			};
		} catch {
			return {
				installed: true,
				authenticated: false,
				desktop: true,
				version: versionResult.stdout.trim(),
			};
		}
	} catch {
		return {
			installed: false,
			authenticated: false,
			desktop: true,
			version: null,
		};
	}
}

ipcMain.handle("codex:status", async () => checkCodex());
ipcMain.handle("codex:move", async (_event, input) => {
	if (!input || typeof input.fen !== "string" || input.fen.length > 120) {
		throw new Error("Invalid chess position.");
	}
	if (!["gpt-5.4", "gpt-5.4-mini"].includes(input.model))
		throw new Error("Unsupported model.");
	if (!["low", "medium", "high"].includes(input.reasoning))
		throw new Error("Unsupported reasoning level.");

	const status = await checkCodex();
	if (!status.installed) throw new Error("Codex CLI is not installed.");
	if (!status.authenticated)
		throw new Error("Run `codex login` before playing.");
	codexServer ??= new CodexAppServer("codex");
	return codexServer.requestMove(input);
});

function createWindow() {
	const window = new BrowserWindow({
		width: 1280,
		height: 860,
		minWidth: 820,
		minHeight: 640,
		backgroundColor: "#171717",
		titleBarStyle: process.platform === "darwin" ? "hiddenInset" : "default",
		webPreferences: {
			contextIsolation: true,
			nodeIntegration: false,
			preload: path.join(rootDirectory, "electron", "preload.cjs"),
		},
	});
	window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
	if (process.env.CHESSHARNESS_DIAGNOSTICS === "1") {
		window.webContents.once("did-finish-load", async () => {
			const result = await window.webContents.executeJavaScript(
				"window.chessHarness ? window.chessHarness.checkCodex() : null",
			);
			console.log(`[chessharness diagnostics] ${JSON.stringify(result)}`);
		});
	}

	if (!app.isPackaged && !process.argv.includes("--built")) {
		window.loadURL("http://localhost:5173");
	} else window.loadFile(path.join(rootDirectory, "dist", "index.html"));
}

app.whenReady().then(() => {
	createWindow();
	app.on("activate", () => {
		if (BrowserWindow.getAllWindows().length === 0) createWindow();
	});
});

app.on("window-all-closed", () => {
	if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => codexServer?.stop());

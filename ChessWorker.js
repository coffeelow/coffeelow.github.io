importScripts("gpu-browser.min.js");

const INVALID_SCORE = -999999999;

const PIECE_WEIGHTS = {
	pawn: 1,
	knight: 10,
	bishop: 10,
	rook: 100,
	queen: 1000,
	king: 10000
};

let gpu = null;
let classicFieldMovesKernel = null;

try {
	const GPUCtor = typeof GPU !== "undefined" ? GPU : self.GPU;
	if (typeof GPUCtor === "function") {
		gpu = new GPUCtor();
		classicFieldMovesKernel = gpu
			.createKernel(function (board, weights, turnWhite, anyColor, invalidScore) {
				const fIdx = this.thread.x; // 0..63
				const mx = this.thread.y;   // 0..7
				const my = this.thread.z;   // 0..7

				if (fIdx < 0 || fIdx > 63 || mx < 0 || mx > 7 || my < 0 || my > 7) {
					return invalidScore;
				}

				const sy = Math.floor(fIdx / 8);
				const sx = fIdx - 8 * sy;
				if (sx === mx && sy === my) {
					return invalidScore;
				}

				const pieceCode = board[fIdx];
				if (pieceCode === 0) {
					return invalidScore;
				}

				const isWhite = pieceCode > 0 ? 1 : 0;
				if (anyColor === 0 && isWhite !== turnWhite) {
					return invalidScore;
				}

				const absP = pieceCode > 0 ? pieceCode : -pieceCode;
				const target = board[mx + 8 * my];

				if (target !== 0) {
					const targetWhite = target > 0 ? 1 : 0;
					if (targetWhite === isWhite) {
						return invalidScore;
					}
				}

				const dx = mx - sx;
				const dy = my - sy;
				const adx = dx < 0 ? -dx : dx;
				const ady = dy < 0 ? -dy : dy;
				let valid = 0;

				if (absP === 1) {
					const dir = isWhite ? -1 : 1;
					if (dy === dir && adx === 0 && target === 0) valid = 1;
					else if (dy === dir && adx === 1 && target !== 0) valid = 1;
					else {
						const startRow = isWhite ? 6 : 1;
						if (sy === startRow && dy === 2 * dir && adx === 0 && target === 0) {
							if (board[sx + 8 * (sy + dir)] === 0) valid = 1;
						}
					}
				} else if (absP === 2) {
					if ((adx === 1 && ady === 2) || (adx === 2 && ady === 1)) valid = 1;
				} else if (absP === 6) {
					if (adx <= 1 && ady <= 1) valid = 1;
				} else {
					const ortho = dx === 0 || dy === 0 ? 1 : 0;
					const diag = adx === ady ? 1 : 0;
					let shapeOk = 0;
					if (absP === 3 && diag === 1) shapeOk = 1;
					if (absP === 4 && ortho === 1) shapeOk = 1;
					if (absP === 5 && (ortho === 1 || diag === 1)) shapeOk = 1;

					if (shapeOk === 1) {
						const steps = adx > ady ? adx : ady;
						const stepX = dx > 0 ? 1 : dx < 0 ? -1 : 0;
						const stepY = dy > 0 ? 1 : dy < 0 ? -1 : 0;
						let blocked = 0;
						for (let s = 1; s < 8; ++s) {
							if (s < steps) {
								if (board[(sx + s * stepX) + 8 * (sy + s * stepY)] !== 0) {
									blocked = 1;
								}
							}
						}
						if (blocked === 0) valid = 1;
					}
				}

				if (valid === 0) {
					return invalidScore;
				}

				let score = 0;
				for (let idx = 0; idx < 64; ++idx) {
					let p = board[idx];
					const py = Math.floor(idx / 8);
					const px = idx - 8 * py;

					if (px === sx && py === sy) {
						p = 0;
					} else if (px === mx && py === my) {
						p = pieceCode;
					}

					if (p !== 0) {
						const sign = p > 0 ? 1 : -1;
						const kind = p > 0 ? p : -p;
						let val = 0;
						if (kind === 1) val = weights[0];
						else if (kind === 2) val = weights[1];
						else if (kind === 3) val = weights[2];
						else if (kind === 4) val = weights[3];
						else if (kind === 5) val = weights[4];
						else if (kind === 6) val = weights[5];
						score = score + sign * val;
					}
				}

				return score;
			})
			.setOutput([64, 8, 8]);
	}
} catch (e) {
	classicFieldMovesKernel = null;
}

function encodeClassicBoardForGPU(board) {
	const shapeMap = {
		pawn: 1,
		knight: 2,
		bishop: 3,
		rook: 4,
		queen: 5,
		king: 6
	};
	const out = new Array(64).fill(0);
	for (let i = 0; i < 64; ++i) {
		const p = board[i];
		if (!p) continue;
		const v = shapeMap[p.shape] || 0;
		out[i] = p.color === "white" ? v : -v;
	}
	return out;
}

function measureClassicCPU(board) {
	let score = 0;
	for (let i = 0; i < 64; ++i) {
		const p = board[i];
		if (!p) continue;
		const val = PIECE_WEIGHTS[p.shape] || 0;
		score += (p.color === "white" ? 1 : -1) * val;
	}
	return score;
}

function getClassicMoves(board, i, j) {
	const piece = board[i + 8 * j];
	const xs = [];
	if (!piece) return xs;

	switch (piece.shape) {
		case "pawn": {
			const dir = piece.color === "white" ? -1 : 1;
			const startRow = piece.color === "white" ? 6 : 1;
			if (j + dir >= 0 && j + dir <= 7 && !board[i + 8 * (j + dir)]) {
				xs.push([i, j + dir]);
				if (j === startRow && j + 2 * dir >= 0 && j + 2 * dir <= 7 && !board[i + 8 * (j + 2 * dir)]) {
					xs.push([i, j + 2 * dir]);
				}
			}
			for (const dx of [-1, 1]) {
				const nx = i + dx;
				const ny = j + dir;
				if (nx >= 0 && nx <= 7 && ny >= 0 && ny <= 7) {
					const target = board[nx + 8 * ny];
					if (target && target.color !== piece.color) {
						xs.push([nx, ny]);
					}
				}
			}
			break;
		}
		case "rook":
		case "bishop":
		case "queen": {
			const dirs = [];
			if (piece.shape === "rook" || piece.shape === "queen") {
				dirs.push([1, 0], [-1, 0], [0, 1], [0, -1]);
			}
			if (piece.shape === "bishop" || piece.shape === "queen") {
				dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
			}
			for (const [dx, dy] of dirs) {
				for (let step = 1; step < 8; ++step) {
					const nx = i + step * dx;
					const ny = j + step * dy;
					if (nx < 0 || nx > 7 || ny < 0 || ny > 7) break;
					const target = board[nx + 8 * ny];
					if (!target) {
						xs.push([nx, ny]);
					} else {
						if (target.color !== piece.color) xs.push([nx, ny]);
						break;
					}
				}
			}
			break;
		}
		case "knight": {
			const jumps = [
				[1, 2], [-1, 2], [1, -2], [-1, -2],
				[2, 1], [-2, 1], [2, -1], [-2, -1]
			];
			for (const [dx, dy] of jumps) {
				const nx = i + dx;
				const ny = j + dy;
				if (nx >= 0 && nx <= 7 && ny >= 0 && ny <= 7) {
					const target = board[nx + 8 * ny];
					if (!target || target.color !== piece.color) xs.push([nx, ny]);
				}
			}
			break;
		}
		case "king": {
			for (let dx = -1; dx <= 1; ++dx) {
				for (let dy = -1; dy <= 1; ++dy) {
					if (dx === 0 && dy === 0) continue;
					const nx = i + dx;
					const ny = j + dy;
					if (nx >= 0 && nx <= 7 && ny >= 0 && ny <= 7) {
						const target = board[nx + 8 * ny];
						if (!target || target.color !== piece.color) xs.push([nx, ny]);
					}
				}
			}
			break;
		}
	}

	return xs;
}

function applyClassicMove(board, i, j, m) {
	const next = board.slice(0, 64);
	next[m[0] + 8 * m[1]] = next[i + 8 * j];
	next[i + 8 * j] = null;
	next.color = board.color === "white" ? "black" : "white";
	next.counter = (board.counter || 0) + 1;
	return next;
}

function collectClassicLeafBoards(board, depth, isTeam) {
	if (depth <= 0) {
		return [board];
	}

	const leaves = [];
	let hasMoves = false;

	for (let i = 0; i < 8; ++i) {
		for (let j = 0; j < 8; ++j) {
			const piece = board[i + 8 * j];
			if (piece && (piece.color === board.color || isTeam)) {
				const ms = getClassicMoves(board, i, j);
				for (let k = 0; k < ms.length; ++k) {
					hasMoves = true;
					const nextBoard = applyClassicMove(board, i, j, ms[k]);
					const subLeaves = collectClassicLeafBoards(nextBoard, depth - 1, isTeam);
					for (let s = 0; s < subLeaves.length; ++s) {
						leaves.push(subLeaves[s]);
					}
				}
			}
		}
	}

	return hasMoves ? leaves : [board];
}

function bestScoreFromGrid(grid, isWhiteTurn, isTeam) {
	let best = null;
	if (!grid) return best;

	for (let z = 0; z < 8; ++z) {
		const plane = grid[z];
		if (!plane) continue;
		for (let y = 0; y < 8; ++y) {
			const row = plane[y];
			if (!row) continue;
			for (let x = 0; x < 64; ++x) {
				const val = row[x];
				if (typeof val !== "number" || !Number.isFinite(val) || val <= INVALID_SCORE + 1) {
					continue;
				}

				if (best === null) {
					best = val;
				} else if (isTeam) {
					if (val > best) best = val;
				} else if (isWhiteTurn && val > best) {
					best = val;
				} else if (!isWhiteTurn && val < best) {
					best = val;
				}
			}
		}
	}

	return best;
}

function evaluateClassicLeavesGPU(rootBoard, depth, isTeam) {
	const leaves = collectClassicLeafBoards(rootBoard, depth, isTeam);
	const weights = [
		PIECE_WEIGHTS.pawn,
		PIECE_WEIGHTS.knight,
		PIECE_WEIGHTS.bishop,
		PIECE_WEIGHTS.rook,
		PIECE_WEIGHTS.queen,
		PIECE_WEIGHTS.king
	];
	const anyColor = isTeam ? 1 : 0;

	let overallBest = null;

	for (let idx = 0; idx < leaves.length; ++idx) {
		const leaf = leaves[idx];
		const isWhiteTurn = leaf.color === "white";
		let leafBest = null;

		if (classicFieldMovesKernel) {
			const encoded = encodeClassicBoardForGPU(leaf);
			const turnWhite = isWhiteTurn ? 1 : 0;
			const grid = classicFieldMovesKernel(
				encoded,
				weights,
				turnWhite,
				anyColor,
				INVALID_SCORE
			);
			leafBest = bestScoreFromGrid(grid, isWhiteTurn, isTeam);
		}

		if (leafBest === null) {
			leafBest = measureClassicCPU(leaf);
		}

		if (overallBest === null) {
			overallBest = leafBest;
		} else if (isTeam) {
			if (leafBest > overallBest) overallBest = leafBest;
		} else if (rootBoard.color === "white" && leafBest > overallBest) {
			overallBest = leafBest;
		} else if (rootBoard.color === "black" && leafBest < overallBest) {
			overallBest = leafBest;
		}
	}

	return overallBest !== null ? overallBest : measureClassicCPU(rootBoard);
}

onmessage = (msg) => {
	const data = msg && msg.data;
	if (!data) return;

	try {
		const depth = Math.max(0, parseInt(data.n, 10) || 0);
		const isTeam = Boolean(data._team);
		const best = evaluateClassicLeavesGPU(data.board, depth, isTeam);
		self.postMessage([data.type || "ClassicChess", best]);
	} catch (err) {
		self.postMessage([data.type || "ClassicChess", 0, err && err.message ? err.message : String(err)]);
	}
};
```[cite: 10, 12]

### Noch ein wichtiger Punkt in `MyLib.js`
Falls der Fortschritt trotzdem bei **0 %** bleibt, prüfe in `Chess.prototype.propose` bzw. `_propose` in `MyLib.js`:
* Steht dort `new Worker("ChessWorker.js")` oder `new Worker("CHessWorker.js")`? Falls deine Worker-Datei groß geschrieben ist, muss der String exakt passen[cite: 10, 11].
* Falls ein Worker durch einen Pfad- oder Startfehler ausfällt, sorgt ein `w.onerror`-Handler dafür, dass `zs.push(...)` trotzdem ausgeführt wird, statt endlos auf `zs.length == num` zu warten[cite: 11].

Soll ich dir die angepasste `propose` / `_propose`-Methode für `MyLib.js` mit `onerror`-Absicherung fertig machen[cite: 11]?

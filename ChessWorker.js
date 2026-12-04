importScripts("gpu-browser.min.js");
importScripts("MyLib.js");

const gpu = typeof GPU !== "undefined" ? new GPU() : new self.GPU();
const INVALID_SCORE = -999999999;

// Kodiert ClassicChess-Brett in 64 Zahlen:
// 0 = leer, +1..+6 = Weiß, -1..-6 = Schwarz
// (pawn=1, knight=2, bishop=3, rook=4, queen=5, king=6)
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

// Prüft Zug von Startfeld fIdx (sx, sy) nach (tx, ty) auf der GPU
function moveValidClassicGPU(board, fIdx, tx, ty, turnWhite, anyColor) {
	if (fIdx < 0 || fIdx > 63) return 0;
	if (tx < 0 || tx > 7 || ty < 0 || ty > 7) return 0;

	const sy = Math.floor(fIdx / 8);
	const sx = fIdx - 8 * sy;
	if (sx === tx && sy === ty) return 0;

	const pieceCode = board[fIdx];
	if (pieceCode === 0) return 0;

	const isWhite = pieceCode > 0 ? 1 : 0;
	if (anyColor === 0 && isWhite !== turnWhite) return 0;

	const absP = pieceCode > 0 ? pieceCode : -pieceCode;
	const target = board[tx + 8 * ty];

	// Eigenes Feld blockiert
	if (target !== 0) {
		const targetWhite = target > 0 ? 1 : 0;
		if (targetWhite === isWhite) return 0;
	}

	const dx = tx - sx;
	const dy = ty - sy;
	const adx = dx < 0 ? -dx : dx;
	const ady = dy < 0 ? -dy : dy;

	// Bauer (1)
	if (absP === 1) {
		const dir = isWhite ? -1 : 1;
		if (dy === dir && adx === 0 && target === 0) return 1;
		if (dy === dir && adx === 1 && target !== 0) return 1;
		const startRow = isWhite ? 6 : 1;
		if (sy === startRow && dy === 2 * dir && adx === 0 && target === 0) {
			if (board[sx + 8 * (sy + dir)] === 0) return 1;
		}
		return 0;
	}

	// Springer (2)
	if (absP === 2) {
		return ((adx === 1 && ady === 2) || (adx === 2 && ady === 1)) ? 1 : 0;
	}

	// Läufer (3), Turm (4), Dame (5)
	const ortho = (dx === 0 || dy === 0) ? 1 : 0;
	const diag = (adx === ady) ? 1 : 0;

	if (absP === 3 && diag === 0) return 0;
	if (absP === 4 && ortho === 0) return 0;
	if (absP === 5 && ortho === 0 && diag === 0) return 0;

	// König (6)
	if (absP === 6) {
		return (adx <= 1 && ady <= 1) ? 1 : 0;
	}

	// Weg auf Figuren prüfen (Läufer, Turm, Dame)
	const steps = adx > ady ? adx : ady;
	const stepX = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
	const stepY = dy > 0 ? 1 : (dy < 0 ? -1 : 0);

	for (let s = 1; s < steps; ++s) {
		if (board[(sx + s * stepX) + 8 * (sy + s * stepY)] !== 0) return 0;
	}

	return 1;
}

// Bewertet das Brett nach dem Zug von fIdx -> (tx, ty) mit den ClassicChess-Figurenwerten
function measureWhiteClassicGPU(board, fIdx, tx, ty, weights) {
	const sy = Math.floor(fIdx / 8);
	const sx = fIdx - 8 * sy;
	const movingPiece = board[fIdx];
	let score = 0;

	for (let idx = 0; idx < 64; ++idx) {
		let p = board[idx];
		const py = Math.floor(idx / 8);
		const px = idx - 8 * py;

		if (px === sx && py === sy) {
			p = 0;
		} else if (px === tx && py === ty) {
			p = movingPiece;
		}

		if (p !== 0) {
			const sign = p > 0 ? 1 : -1;
			const kind = p > 0 ? p : -p;
			let val = 0;

			if (kind === 1) val = weights[0];      // pawn (1)
			else if (kind === 2) val = weights[1]; // knight (10)
			else if (kind === 3) val = weights[2]; // bishop (10)
			else if (kind === 4) val = weights[3]; // rook (100)
			else if (kind === 5) val = weights[4]; // queen (1000)
			else if (kind === 6) val = weights[5]; // king (10000)

			score = score + sign * val;
		}
	}

	return score;
}

const classicFieldMovesKernel = gpu
	.createKernel(function (board, weights, turnWhite, anyColor, invalidScore) {
		const fIdx = this.thread.x; // 0..63
		const mx = this.thread.y;   // 0..7
		const my = this.thread.z;   // 0..7

		const valid = moveValidClassicGPU(board, fIdx, mx, my, turnWhite, anyColor);
		if (valid === 0) {
			return invalidScore;
		}

		return measureWhiteClassicGPU(board, fIdx, mx, my, weights);
	})
	.setOutput([64, 8, 8]);

// Sammelt alle Blatt-Bretter des Suchbaums bis zur Tiefe n
function collectClassicLeafBoards(game, board, depth) {
	if (depth <= 0) {
		return [board];
	}

	const leaves = [];
	let hasMoves = false;

	for (let i = 0; i < 8; ++i) {
		for (let j = 0; j < 8; ++j) {
			const piece = board[i + 8 * j];
			if (piece && (piece.color === board.color || game.team())) {
				const ms = game.endFilter(
					board,
					1,
					i,
					j,
					game.moveFilter(board, i, j, game.getMoves(board, i, j))
				);
				for (let k = 0; k < ms.length; ++k) {
					hasMoves = true;
					const nextBoard = game.doMove(board, i, j, ms[k]);
					const subLeaves = collectClassicLeafBoards(game, nextBoard, depth - 1);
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

	for (let z = 0; z < 8; ++z) {
		for (let y = 0; y < 8; ++y) {
			for (let x = 0; x < 64; ++x) {
				const val = grid[z][y][x];
				if (val === INVALID_SCORE) continue;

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

function evaluateClassicLeavesGPU(game, rootBoard, depth) {
	const leaves = collectClassicLeafBoards(game, rootBoard, depth);
	const weights = [
		game.ps["pawn"] ?? 1,
		game.ps["knight"] ?? 10,
		game.ps["bishop"] ?? 10,
		game.ps["rook"] ?? 100,
		game.ps["queen"] ?? 1000,
		game.ps["king"] ?? 10000
	];
	const isTeam = Boolean(game.team());
	const anyColor = isTeam ? 1 : 0;

	let overallBest = null;

	for (let idx = 0; idx < leaves.length; ++idx) {
		const leaf = leaves[idx];
		const encoded = encodeClassicBoardForGPU(leaf);
		const isWhiteTurn = leaf.color === "white";
		const turnWhite = isWhiteTurn ? 1 : 0;

		const grid = classicFieldMovesKernel(
			encoded,
			weights,
			turnWhite,
			anyColor,
			INVALID_SCORE
		);

		let leafBest = bestScoreFromGrid(grid, isWhiteTurn, isTeam);
		if (leafBest === null) {
			leafBest = game.measureWhite(leaf);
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

	return overallBest !== null ? overallBest : game.measureWhite(rootBoard);
}

onmessage = (msg) => {
	if (!msg.data || msg.data.type !== "ClassicChess") return;

	const game = new ClassicChess();
	game.board = msg.data.thisBoard;
	game._team = msg.data._team;

	const depth = parseInt(msg.data.n, 10) || 0;
	const best = evaluateClassicLeavesGPU(game, msg.data.board, depth);

	msg.target.postMessage([
		"ClassicChess",
		best
	]);
};
```[cite: 2, 3]

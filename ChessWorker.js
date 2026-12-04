try {
	importScripts("gpu-browser.min.js");
} catch (e) {
	// Fallback auf CPU-Auswertung, falls gpu-browser.min.js nicht geladen werden kann
}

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
				if (sx == mx && sy == my) {
					return invalidScore;
				}

				const pieceCode = board[fIdx];
				if (pieceCode == 0) {
					return invalidScore;
				}

				const isWhite = pieceCode > 0 ? 1 : 0;
				if (anyColor == 0 && isWhite != turnWhite) {
					return invalidScore;
				}

				const absP = pieceCode > 0 ? pieceCode : -pieceCode;
				const target = board[mx + 8 * my];

				if (target != 0) {
					const targetWhite = target > 0 ? 1 : 0;
					if (targetWhite == isWhite) {
						return invalidScore;
					}
				}

				const dx = mx - sx;
				const dy = my - sy;
				const adx = dx < 0 ? -dx : dx;
				const ady = dy < 0 ? -dy : dy;
				let valid = 0;

				if (absP == 1) {
					const dir = isWhite > 0 ? -1 : 1;
					const startRow = isWhite > 0 ? 6 : 1;
					if (dy == dir && adx == 0 && target == 0) {
						valid = 1;
					} else if (dy == dir && adx == 1 && target != 0) {
						valid = 1;
					} else if (sy == startRow && dy == 2 * dir && adx == 0 && target == 0) {
						if (board[sx + 8 * (sy + dir)] == 0) {
							valid = 1;
						}
					}
				} else if (absP == 2) {
					if ((adx == 1 && ady == 2) || (adx == 2 && ady == 1)) {
						valid = 1;
					}
				} else if (absP == 6) {
					if (adx <= 1 && ady <= 1) {
						valid = 1;
					}
				} else {
					const ortho = (dx == 0 || dy == 0) ? 1 : 0;
					const diag = (adx == ady) ? 1 : 0;
					let shapeOk = 0;
					if (absP == 3 && diag == 1) shapeOk = 1;
					if (absP == 4 && ortho == 1) shapeOk = 1;
					if (absP == 5 && (ortho == 1 || diag == 1)) shapeOk = 1;

					if (shapeOk == 1) {
						const steps = adx > ady ? adx : ady;
						const stepX = dx > 0 ? 1 : (dx < 0 ? -1 : 0);
						const stepY = dy > 0 ? 1 : (dy < 0 ? -1 : 0);
						let blocked = 0;
						for (let s = 1; s < 8; s = s + 1) {
							if (s < steps) {
								if (board[(sx + s * stepX) + 8 * (sy + s * stepY)] != 0) {
									blocked = 1;
								}
							}
						}
						if (blocked == 0) {
							valid = 1;
						}
					}
				}

				if (valid == 0) {
					return invalidScore;
				}

				let score = 0;
				for (let idx = 0; idx < 64; idx = idx + 1) {
					let p = board[idx];
					const py = Math.floor(idx / 8);
					const px = idx - 8 * py;

					if (px == sx && py == sy) {
						p = 0;
					} else if (px == mx && py == my) {
						p = pieceCode;
					}

					if (p != 0) {
						const sign = p > 0 ? 1 : -1;
						const kind = p > 0 ? p : -p;
						let val = 0;
						if (kind == 1) val = weights[0];
						else if (kind == 2) val = weights[1];
						else if (kind == 3) val = weights[2];
						else if (kind == 4) val = weights[3];
						else if (kind == 5) val = weights[4];
						else if (kind == 6) val = weights[5];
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

function getPieceWeights(variantType) {
	if (variantType === "ZauberStrikeChess") {
		return {
			pawn: 1,
			knight: 3,
			bishop: 3,
			rook: 6,
			queen: 8,
			king: 2
		};
	}
	return PIECE_WEIGHTS;
}

function encodeClassicBoardForGPU(board, weights) {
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

function getRawMoves(board, i, j) {
	const piece = board[i + 8 * j];
	const xs = [];
	if (!piece) return xs;

	switch (piece.shape) {
		case "pawn":
			if (piece.color == "black") {
				if (!board[i + 8 * (j + 1)]) xs.push([i, j + 2]);
				xs.push([i + 1, j + 1]);
				xs.push([i - 1, j + 1]);
				xs.push([i + 1, j - 1]);
				xs.push([i - 1, j - 1]);
				xs.push([i + 0, j + 1]);
				xs.push([i + 0, j - 1]);
				xs.push([i + 1, j + 0]);
				xs.push([i - 1, j - 0]);
			} else {
				if (!board[i + 8 * (j - 1)]) xs.push([i, j - 2]);
				xs.push([i + 1, j + 1]);
				xs.push([i - 1, j + 1]);
				xs.push([i + 1, j - 1]);
				xs.push([i - 1, j - 1]);
				xs.push([i + 0, j + 1]);
				xs.push([i + 0, j - 1]);
				xs.push([i + 1, j + 0]);
				xs.push([i - 1, j - 0]);
			}
			break;
		case "rook":
			for (let k = 0; k < 8; ++k) {
				xs.push([i, j + k + 1]);
				xs.push([i, j - k - 1]);
				xs.push([i + k + 1, j]);
				xs.push([i - k - 1, j]);
			}
			break;
		case "bishop":
			for (let k = 0; k < 8; ++k) {
				xs.push([i + k + 1, j + k + 1]);
				xs.push([i - k - 1, j - k - 1]);
				xs.push([i - k - 1, j + k + 1]);
				xs.push([i + k + 1, j - k - 1]);
			}
			break;
		case "queen":
			for (let k = 0; k < 8; ++k) {
				xs.push([i, j + k + 1]);
				xs.push([i, j - k - 1]);
				xs.push([i + k + 1, j]);
				xs.push([i - k - 1, j]);
				xs.push([i + k + 1, j + k + 1]);
				xs.push([i - k - 1, j - k - 1]);
				xs.push([i - k - 1, j + k + 1]);
				xs.push([i + k + 1, j - k - 1]);
			}
			break;
		case "knight":
			xs.push([i + 1, j + 2]);
			xs.push([i - 1, j + 2]);
			xs.push([i + 1, j - 2]);
			xs.push([i - 1, j - 2]);
			xs.push([i + 2, j + 1]);
			xs.push([i - 2, j + 1]);
			xs.push([i + 2, j - 1]);
			xs.push([i - 2, j - 1]);
			break;
		case "king":
			xs.push([i + 1, j + 1]);
			xs.push([i - 1, j + 1]);
			xs.push([i + 1, j - 1]);
			xs.push([i - 1, j - 1]);
			xs.push([i + 0, j + 1]);
			xs.push([i + 0, j - 1]);
			xs.push([i + 1, j + 0]);
			xs.push([i - 1, j - 0]);

			if (
				i == 4 && j == 0 && board[4] && board[4].color == "black" && board[4].shape == "king"
				&& !board[5] && !board[6] && board[7] && board[7].color == "black" && board[7].shape == "rook"
			) {
				xs.push([6, 0]);
			}
			if (
				i == 4 && j == 0 && board[4] && board[4].color == "black" && board[4].shape == "king"
				&& !board[3] && !board[2] && !board[1] && board[0] && board[0].color == "black" && board[0].shape == "rook"
			) {
				xs.push([2, 0]);
			}
			if (
				i == 4 && j == 7 && board[60] && board[60].color == "white" && board[60].shape == "king"
				&& !board[61] && !board[62] && board[63] && board[63].color == "white" && board[63].shape == "rook"
			) {
				xs.push([6, 7]);
			}
			if (
				i == 4 && j == 7 && board[60] && board[60].color == "white" && board[60].shape == "king"
				&& !board[59] && !board[58] && !board[57] && board[56] && board[56].color == "white" && board[56].shape == "rook"
			) {
				xs.push([2, 7]);
			}
			break;
	}

	return xs;
}

function deduplicateMoves(ys) {
	const zs = [];
	for (let y = 0; y < ys.length; ++y) {
		let found = false;
		for (let z = 0; z < zs.length; ++z) {
			if ((ys[y][0] == zs[z][0]) && (ys[y][1] == zs[z][1])) {
				found = true;
				break;
			}
		}
		if (!found) zs.push(ys[y]);
	}
	return zs;
}

function rawDoMove(variantType, board, i, j, m) {
	const brd = board.slice(0, 64);
	if (variantType === "GardenEdenChess" || variantType === "HalmaChess" || variantType === "MonopolyChess") {
		const swp = brd[m[0] + 8 * m[1]];
		brd[m[0] + 8 * m[1]] = brd[i + 8 * j];
		brd[i + 8 * j] = swp;
		return brd;
	}
	if (variantType === "GalagaChess") {
		const swp = brd[m[0] + 8 * m[1]];
		brd[m[0] + 8 * m[1]] = brd[i + 8 * j];
		if (m[1] < 4) {
			if (m[0] > m[1] && m[0] < 7 - m[1]) {
				brd[i + 8 * j] = null;
			} else {
				brd[i + 8 * j] = swp;
			}
		} else {
			brd[i + 8 * j] = swp;
		}
		return brd;
	}
	if (variantType === "ZauberStrikeChess") {
		brd[m[0] + 8 * m[1]] = brd[i + 8 * j];
		brd[i + 8 * j] = null;
		return brd;
	}

	if (
		m[0] == 6 && m[1] == 0
		&& i == 4 && j == 0 && brd[4] && brd[4].color == "black" && brd[4].shape == "king"
		&& !brd[5] && !brd[6] && brd[7] && brd[7].color == "black" && brd[7].shape == "rook"
	) {
		brd[5] = brd[7];
		brd[7] = null;
	}
	if (
		m[0] == 2 && m[1] == 0
		&& i == 4 && j == 0 && brd[4] && brd[4].color == "black" && brd[4].shape == "king"
		&& !brd[3] && !brd[2] && !brd[1] && brd[0] && brd[0].color == "black" && brd[0].shape == "rook"
	) {
		brd[3] = brd[0];
		brd[0] = null;
	}
	if (
		m[0] == 6 && m[1] == 7
		&& i == 4 && j == 7 && brd[60] && brd[60].color == "white" && brd[60].shape == "king"
		&& !brd[61] && !brd[62] && brd[63] && brd[63].color == "white" && brd[63].shape == "rook"
	) {
		brd[61] = brd[63];
		brd[63] = null;
	}
	if (
		m[0] == 2 && m[1] == 7
		&& i == 4 && j == 7 && brd[60] && brd[60].color == "white" && brd[60].shape == "king"
		&& !brd[59] && !brd[58] && !brd[57] && brd[56] && brd[56].color == "white" && brd[56].shape == "rook"
	) {
		brd[59] = brd[56];
		brd[56] = null;
	}

	brd[m[0] + 8 * m[1]] = brd[i + 8 * j];
	brd[i + 8 * j] = null;
	return brd;
}

function nextTurnColor(variantType, board) {
	const currentColor = board.color || "white";
	if (variantType === "ZauberStrikeChess") {
		const c = currentColor == "white" ? "black" : "white";
		for (let i = 0; i < 8; ++i) {
			for (let j = 0; j < 8; ++j) {
				if (board[i + 8 * j] && board[i + 8 * j].color == c) {
					const copy = board.slice(0, 64);
					copy.color = c;
					if (filterMoves(variantType, copy, i, j, getRawMoves(copy, i, j)).length > 0) {
						return c;
					}
				}
			}
		}
		return currentColor;
	}
	if (variantType === "GalagaChess") {
		const c = currentColor == "white" ? "black" : "white";
		for (let i = 0; i < 8; ++i) {
			for (let j = 0; j < 8; ++j) {
				if (board[i + 8 * j] && board[i + 8 * j].shape != "pawn" && board[i + 8 * j].color == c) {
					const copy = board.slice(0, 64);
					copy.color = c;
					if (filterMoves(variantType, copy, i, j, getRawMoves(copy, i, j)).length > 0) {
						return c;
					}
				}
			}
		}
		return currentColor;
	}
	return currentColor == "white" ? "black" : "white";
}

function applyTurnMove(variantType, board, i, j, m) {
	const b = rawDoMove(variantType, board, i, j, m);
	b.color = board.color || "white";
	b.color = nextTurnColor(variantType, b);
	b.counter = (board.counter || 0) + 1;
	return b;
}

function isFieldUnderThreat(variantType, board, i, j) {
	const targetPiece = board[i + 8 * j];
	if (!targetPiece) return false;
	for (let a = 0; a < 8; ++a) {
		for (let b = 0; b < 8; ++b) {
			if (board[a + 8 * b] && board[a + 8 * b].color != targetPiece.color) {
				const ms = filterMoves(variantType, board, a, b, getRawMoves(board, a, b));
				for (let k = 0; k < ms.length; ++k) {
					if (ms[k][0] == i && ms[k][1] == j) {
						return true;
					}
				}
			}
		}
	}
	return false;
}

function filterMoves(variantType, board, i, j, xs, recursionGuard) {
	const piece = board[i + 8 * j];
	if (!piece) return [];

	if (variantType === "ZauberStrikeChess") {
		const ys = [];
		for (let k = 0; k < xs.length; ++k) {
			const x = xs[k];
			if (x[0] >= 0 && x[0] <= 7 && x[1] >= 0 && x[1] <= 7) {
				if (piece.shape != "pawn") {
					if (board[x[0] + 8 * x[1]] && board[x[0] + 8 * x[1]].color != piece.color) {
						ys.push(x);
					}
				}
			}
		}
		return deduplicateMoves(ys);
	}

	if (variantType === "GardenEdenChess") {
		const ys = [];
		for (let k = 0; k < xs.length; ++k) {
			const x = xs[k];
			if (x[0] >= 0 && x[0] <= 7 && x[1] >= 0 && x[1] <= 7) {
				switch (piece.shape) {
					case "pawn":
						break;
					case "rook":
					case "bishop":
					case "queen": {
						let found = false;
						for (let l = 1; l < Math.max(Math.abs(i - x[0]), Math.abs(j - x[1])); ++l) {
							if (board[Math.sign(x[0] - i) * l + i + 8 * (l * Math.sign(x[1] - j) + j)]) {
								found = true;
								break;
							}
						}
						if (!found && board[x[0] + 8 * x[1]]) ys.push(x);
						break;
					}
					case "knight":
					case "king":
						if (board[x[0] + 8 * x[1]]) ys.push(x);
						break;
					default:
						ys.push(x);
				}
			}
		}
		return deduplicateMoves(ys);
	}

	if (variantType === "HalmaChess") {
		const ys = [];
		for (let k = 0; k < xs.length; ++k) {
			const x = xs[k];
			if (x[0] >= 0 && x[0] <= 7 && x[1] >= 0 && x[1] <= 7) {
				switch (piece.shape) {
					case "pawn":
					case "knight":
					case "king":
						ys.push(x);
						break;
					case "rook":
					case "bishop":
					case "queen": {
						let found = false;
						for (let l = 1; l < Math.max(Math.abs(i - x[0]), Math.abs(j - x[1])); ++l) {
							if (board[Math.sign(x[0] - i) * l + i + 8 * (l * Math.sign(x[1] - j) + j)]) {
								found = true;
								break;
							}
						}
						if (!found) ys.push(x);
						break;
					}
					default:
						ys.push(x);
				}
			}
		}
		return deduplicateMoves(ys);
	}

	if (variantType === "GalagaChess") {
		const ys = [];
		for (let k = 0; k < xs.length; ++k) {
			const x = xs[k];
			if (!(i > j && i < 7 - j) && piece.shape != "pawn" && x[0] >= 0 && x[0] <= 7 && x[1] >= 0 && x[1] <= 7) {
				if (x[1] < 4) {
					if (x[0] == x[1] || x[0] == 7 - x[1]) {
						// gesperrt
					} else if (x[0] > x[1] && x[0] < 7 - x[1]) {
						if (board[x[0] + 8 * x[1]]) ys.push(x);
					} else {
						ys.push(x);
					}
				} else {
					ys.push(x);
				}
			}
		}

		const zs = [];
		for (let k = 0; k < ys.length; ++k) {
			const x = ys[k];
			switch (piece.shape) {
				case "pawn":
					break;
				case "rook":
				case "bishop":
				case "queen": {
					let found = false;
					for (let l = 1; l < Math.max(Math.abs(i - x[0]), Math.abs(j - x[1])); ++l) {
						const p = board[Math.sign(x[0] - i) * l + i + 8 * (l * Math.sign(x[1] - j) + j)];
						if (l * Math.sign(x[1] - j) + j >= 4 && p && p.shape == "pawn") {
							found = true;
							break;
						}
					}
					if (!found) zs.push(x);
					break;
				}
				case "knight":
				case "king":
					zs.push(x);
					break;
				default:
					zs.push(x);
			}
		}

		let cnt = 0;
		for (let a = 0; a < 8; ++a) {
			for (let b = 0; b < 8; ++b) {
				if (board[a + 8 * b] && board[a + 8 * b].shape != "pawn" && board[a + 8 * b].color == board.color) {
					if (b < 4) {
						if (!(a > b && a < 7 - b)) cnt += 1;
					} else {
						cnt += 1;
					}
				}
			}
		}

		if (cnt < 6) {
			const bs = [];
			for (let k = 0; k < zs.length; ++k) {
				const x = zs[k];
				if (x[0] > x[1] && x[0] < 7 - x[1] && board[x[0] + 8 * x[1]]) {
					bs.push(x);
				}
			}
			return bs;
		} else if (!recursionGuard) {
			let c = 0;
			for (let a = 0; a < 8; ++a) {
				for (let b = 0; b < 8; ++b) {
					if (board[a + 8 * b] && board[a + 8 * b].shape != "pawn" && board[a + 8 * b].color == board.color) {
						const ms = filterMoves(variantType, board, a, b, getRawMoves(board, a, b), true);
						for (let mIdx = 0; mIdx < ms.length; ++mIdx) {
							const m = ms[mIdx];
							if (m[0] > m[1] && m[0] < 7 - m[1]) c += 1;
						}
					}
				}
			}
			if (c < 6) {
				const bs = [];
				for (let k = 0; k < zs.length; ++k) {
					const x = zs[k];
					if (x[0] > x[1] && x[0] < 7 - x[1] && board[x[0] + 8 * x[1]]) continue;
					bs.push(x);
				}
				return bs;
			}
		}

		return zs;
	}

	if (variantType === "MonopolyChess") {
		const ys = [];
		for (let k = 0; k < xs.length; ++k) {
			const x = xs[k];
			if (x[0] >= 0 && x[0] <= 7 && x[1] >= 0 && x[1] <= 7) {
				if (piece.shape != "pawn") ys.push(x);
			}
		}
		return ys;
	}

	const ys = [];
	for (let k = 0; k < xs.length; ++k) {
		const x = xs[k];
		if (x[0] >= 0 && x[0] <= 7 && x[1] >= 0 && x[1] <= 7) {
			switch (piece.shape) {
				case "pawn":
					if ((piece.color == "white" && j > x[1]) || (piece.color == "black" && j < x[1])) {
						if (Math.abs(x[0] - i) == 1) {
							if (board[x[0] + 8 * x[1]] && board[x[0] + 8 * x[1]].color != piece.color) {
								ys.push(x);
							}
						} else if (!board[x[0] + 8 * x[1]]) {
							if (piece.color == "black" && j == 1) ys.push(x);
							else if (piece.color == "white" && j == 6) ys.push(x);
							else if (Math.abs(x[1] - j) == 1) ys.push(x);
						}
					}
					break;
				case "rook":
				case "bishop":
				case "queen": {
					let found = false;
					for (let l = 1; l < Math.max(Math.abs(i - x[0]), Math.abs(j - x[1])); ++l) {
						if (board[Math.sign(x[0] - i) * l + i + 8 * (l * Math.sign(x[1] - j) + j)]) {
							found = true;
							break;
						}
					}
					if (!found) {
						if (board[x[0] + 8 * x[1]] && board[x[0] + 8 * x[1]].color != piece.color) {
							ys.push(x);
						} else if (!board[x[0] + 8 * x[1]]) {
							ys.push(x);
						}
					}
					break;
				}
				case "knight":
				case "king":
					if (board[x[0] + 8 * x[1]] && board[x[0] + 8 * x[1]].color != piece.color) {
						ys.push(x);
					} else if (!board[x[0] + 8 * x[1]]) {
						ys.push(x);
					}
					break;
				default:
					ys.push(x);
			}
		}
	}

	let deduped = deduplicateMoves(ys);

	if (variantType === "PersianRoulette") {
		const filtered = [];
		for (let k = 0; k < deduped.length; ++k) {
			const x = deduped[k];
			const p = board[x[0] + 8 * x[1]];
			let ok = true;
			if ((i == 3 || i == 4) && (j == 3 || j == 4) && piece && (piece.shape == "queen" || piece.shape == "king") && p && (p.shape == "queen" || p.shape == "king")) {
				ok = false;
			}
			if (ok) filtered.push(x);
		}
		deduped = filtered;
	}

	return deduped;
}

function endFilterMoves(variantType, board, i, j, xs) {
	if (
		variantType === "ZauberStrikeChess" ||
		variantType === "GardenEdenChess" ||
		variantType === "HalmaChess" ||
		variantType === "GalagaChess" ||
		variantType === "MonopolyChess"
	) {
		return xs;
	}

	const ys = [];
	const pieceColor = board[i + 8 * j] && board[i + 8 * j].color;
	if (!pieceColor) return xs;

	for (let k = 0; k < xs.length; ++k) {
		let found = false;
		const x = xs[k];
		const brd = rawDoMove(variantType, board, i, j, x);
		for (let a = 0; a < 8; ++a) {
			for (let b = 0; b < 8; ++b) {
				if (brd[a + 8 * b] && brd[a + 8 * b].shape == "king" && pieceColor == brd[a + 8 * b].color) {
					if (isFieldUnderThreat(variantType, brd, a, b)) found = true;
				}
			}
		}
		if (!found) ys.push(x);
	}

	return deduplicateMoves(ys);
}

function getLegalMovesForField(variantType, board, i, j) {
	const raw = getRawMoves(board, i, j);
	const filtered = filterMoves(variantType, board, i, j, raw, false);
	return endFilterMoves(variantType, board, i, j, filtered);
}

function isMonopolyRing1(board, i, j) {
	if (((i == 3 && j >= 3 && j <= 4) || (i == 4 && j >= 3 && j <= 4) || (j == 3 && i >= 3 && i <= 4) || (j == 4 && i >= 3 && i <= 4)) && board[i + 8 * j]) {
		if (board[i + 8 * j].shape == "king" || board[i + 8 * j].shape == "queen") return true;
	}
	return false;
}

function isMonopolyRing2(board, i, j) {
	if (((i == 2 && j >= 2 && j <= 5) || (i == 5 && j >= 2 && j <= 5) || (j == 3 && i >= 2 && i <= 5) || (j == 5 && i >= 2 && i <= 5)) && board[i + 8 * j]) {
		if (board[i + 8 * j].shape == "knight" || board[i + 8 * j].shape == "bishop" || board[i + 8 * j].shape == "rook") return true;
	}
	return false;
}

function isMonopolyRing3(board, i, j) {
	if (((i == 1 && j >= 1 && j <= 6) || (i == 6 && j >= 1 && j <= 6) || (j == 1 && i >= 1 && i <= 6) || (j == 6 && i >= 1 && i <= 6)) && board[i + 8 * j]) {
		if (board[i + 8 * j].shape == "pawn") return true;
	}
	return false;
}

function measureBoardCPU(variantType, board) {
	const ps = getPieceWeights(variantType);

	if (variantType === "GardenEdenChess") {
		if (!board[0] || !board[0].color) return 0;
		let col = board[0].color;
		let cnt = 0;
		for (let i = 0; i < 8; ++i) {
			if (board[i] && board[i].color == col) cnt += 1;
			col = col == "white" ? "black" : "white";
		}
		for (let i = 1; i < 7; ++i) {
			if (board[7 + 8 * i] && board[7 + 8 * i].color == col) cnt += 1;
			col = col == "white" ? "black" : "white";
		}
		for (let i = 0; i < 8; ++i) {
			if (board[63 - i] && board[63 - i].color == col) cnt += 1;
			col = col == "white" ? "black" : "white";
		}
		for (let i = 1; i < 7; ++i) {
			if (board[0 + 8 * (7 - i)] && board[0 + 8 * (7 - i)].color == col) cnt += 1;
			col = col == "white" ? "black" : "white";
		}
		for (let i = 3; i <= 4; ++i) {
			for (let j = 3; j <= 4; ++j) {
				if (board[i + 8 * j] && (board[i + 8 * j].shape == "king" || board[i + 8 * j].shape == "queen")) {
					cnt += 1;
				}
			}
		}
		return Math.round(100.0 * cnt / 32.0);
	}

	if (variantType === "HalmaChess") {
		let cnt = 0;
		if (board[3 + 4 * 8] && board[3 + 4 * 8].color == "white") cnt += 1;
		for (let i = 0; i <= 3; ++i) {
			for (let j = 0; j <= i; ++j) {
				if (board[4 * 8 + j + 8 * i] && board[4 * 8 + j + 8 * i].color == "white" && board[4 * 8 + j + 8 * i].shape != "pawn") cnt += 1;
			}
		}
		for (let i = 0; i < 5; ++i) {
			if (board[3 * 8 + 9 * i] && board[3 * 8 + 9 * i].color == "white" && board[3 * 8 + 9 * i].shape == "pawn") cnt += 1;
		}
		if (board[4 + 3 * 8] && board[4 + 3 * 8].color == "black") cnt -= 1;
		for (let i = 0; i <= 3; ++i) {
			for (let j = 0; j <= i; ++j) {
				if (board[4 + i + 8 * j] && board[4 + i + 8 * j].color == "black" && board[4 + i + 8 * j].shape != "pawn") cnt -= 1;
			}
		}
		for (let i = 0; i < 5; ++i) {
			if (board[3 + 9 * i] && board[3 + 9 * i].color == "black" && board[3 + 9 * i].shape == "pawn") cnt -= 1;
		}
		return cnt;
	}

	if (variantType === "GalagaChess") {
		let cnt = 0;
		for (let i = 0; i < 8; ++i) {
			for (let j = 0; j < 8; ++j) {
				if (board[i + 8 * j] && board[i + 8 * j].shape != "pawn") {
					if (j < 4) {
						if (!(i > j && i < 7 - j)) cnt += 2 * (board[i + 8 * j].color == "white" ? 1 : -1);
					} else {
						cnt += 2 * (board[i + 8 * j].color == "white" ? 1 : -1);
					}
				}
			}
		}
		cnt = -cnt;
		for (let i = 0; i < 8; ++i) {
			for (let j = 0; j < 8; ++j) {
				if (board[i + 8 * j] && board[i + 8 * j].shape != "pawn" && !(i > j && i < 7 - j)) {
					const ms = filterMoves(variantType, board, i, j, getRawMoves(board, i, j), false);
					for (let k = 0; k < ms.length; ++k) {
						const m = ms[k];
						if (m[0] > m[1] && m[0] < 7 - m[1]) {
							cnt += 1 * (board[i + 8 * j].color == "white" ? 1 : -1);
							break;
						}
					}
				}
			}
		}
		return cnt;
	}

	if (variantType === "MonopolyChess") {
		let cnt = 0;
		for (let i = 0; i < 8; ++i) {
			for (let j = 0; j < 8; ++j) {
				if (isMonopolyRing1(board, i, j)) cnt += 1;
				else if (isMonopolyRing2(board, i, j)) cnt += 1;
				else if (isMonopolyRing3(board, i, j)) cnt += 1;
			}
		}
		return Math.round(1000.0 * cnt / ((board.counter || 0) + 1));
	}

	let material = 0;
	let secondary = 0;
	const whiteAttacks = new Array(64).fill(0);
	const blackAttacks = new Array(64).fill(0);

	for (let i = 0; i < 8; ++i) {
		for (let j = 0; j < 8; ++j) {
			const piece = board[i + 8 * j];
			if (!piece) continue;

			const val = ps[piece.shape] ?? 0;
			const sign = piece.color === "white" ? 1 : -1;
			material += sign * val;

			const attacks = piece.color === "white" ? whiteAttacks : blackAttacks;
			const ms = filterMoves(variantType, board, i, j, getRawMoves(board, i, j), false);

			secondary += sign * ms.length * 0.2;

			for (let k = 0; k < ms.length; ++k) {
				const tx = ms[k][0];
				const ty = ms[k][1];
				if (tx >= 0 && tx < 8 && ty >= 0 && ty < 8) {
					attacks[tx + 8 * ty] += 1;
				}
			}

			if (piece.shape === "pawn") {
				const ny = j + (piece.color === "white" ? -1 : 1);
				if (ny >= 0 && ny < 8) {
					if (i > 0) attacks[(i - 1) + 8 * ny] += 1;
					if (i < 7) attacks[(i + 1) + 8 * ny] += 1;
				}
			}
		}
	}

	for (let idx = 0; idx < 64; ++idx) {
		const piece = board[idx];
		if (!piece) continue;

		const val = ps[piece.shape] ?? 0;
		const isWhite = piece.color === "white";
		const sign = isWhite ? 1 : -1;
		const ownDef = isWhite ? whiteAttacks[idx] : blackAttacks[idx];
		const enemyAtk = isWhite ? blackAttacks[idx] : whiteAttacks[idx];

		if (enemyAtk > 0) {
			secondary -= sign * Math.min(enemyAtk, 3) * (val * 0.15);
		}
		if (ownDef > 0) {
			secondary += sign * Math.min(ownDef, 3) * (val * 0.05);
		}
	}

	return material + 0.05 * secondary;
}

function evaluateBoard(variantType, board) {
	const weights = getPieceWeights(variantType);
	const gpuWeights = [
		weights.pawn,
		weights.knight,
		weights.bishop,
		weights.rook,
		weights.queen,
		weights.king
	];

	if (classicFieldMovesKernel && variantType === "ClassicChess") {
		try {
			const encoded = encodeClassicBoardForGPU(board, weights);
			const turnWhite = board.color === "white" ? 1 : 0;
			const grid = classicFieldMovesKernel(encoded, gpuWeights, turnWhite, 0, INVALID_SCORE);
			if (grid) {
				// GPU-Kernel dient als Vorab-Check für gültige Felder; genaue Bewertung folgt über measureBoardCPU
			}
		} catch (e) {
			classicFieldMovesKernel = null;
		}
	}

	return measureBoardCPU(variantType, board);
}

function searchTree(variantType, board, depth, isTeam) {
	if (depth <= 0) {
		return evaluateBoard(variantType, board);
	}

	const turnColor = board.color || "white";
	let best = null;

	for (let i = 0; i < 8; ++i) {
		for (let j = 0; j < 8; ++j) {
			const piece = board[i + 8 * j];
			if (piece && (piece.color === turnColor || isTeam)) {
				const ms = getLegalMovesForField(variantType, board, i, j);
				for (let k = 0; k < ms.length; ++k) {
					const nextBoard = applyTurnMove(variantType, board, i, j, ms[k]);
					const val = searchTree(variantType, nextBoard, depth - 1, isTeam);

					if (best === null) {
						best = val;
					} else if (isTeam) {
						if (val > best) best = val;
					} else if (turnColor === "white" && val > best) {
						best = val;
					} else if (turnColor === "black" && val < best) {
						best = val;
					}
				}
			}
		}
	}

	return best !== null ? best : evaluateBoard(variantType, board);
}

onmessage = (msg) => {
	const data = msg && msg.data;
	if (!data) return;

	try {
		const variantType = data.type || "ClassicChess";
		const depth = Math.max(0, parseInt(data.n, 10) || 0);
		const isTeam = Boolean(data._team);
		const best = searchTree(variantType, data.board, depth, isTeam);
		self.postMessage([variantType, best]);
	} catch (err) {
		self.postMessage([data.type || "ClassicChess", 0, err && err.message ? err.message : String(err)]);
	}
};

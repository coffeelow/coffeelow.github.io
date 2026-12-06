function shuffle(xs) {
	xs = xs.slice(0);

	var ys = [];

	while (xs.length > 0) {
		var i = Math.round(Math.random() * (xs.length - 1));
		ys.push(xs[i]);
		xs.splice(i, 1);
	}

	return ys;
}

class Chess {
	team() {
		return this._team;
	}

	write() {
		document.write("<legend>" + this.name() +
			"  (<input type='checkbox' id='" + this.cvID + "3'> Coop)  "
			+ "</legend>");
		document.write("<canvas width=300 height=300 id='" + this.cvID + "'></canvas>");
		document.write("<br><table><tr><td>");
		document.write("<button id='" + this.cvID + "2'>Vorschlag</button>");
		document.write("<select id='" + this.cvID + "1'>" +
			"<option value='1'>Tiefe 1</option>" +
			"<option value='2'>Tiefe 2</option>" +
			"<option value='3'>Tiefe 3</option>" +
			"<option value='4' selected>Tiefe 4</option>" +
			"<option value='5'>Tiefe 5</option>" +
			"</select>");
		document.write("</td><td id='" + this.cvID + "0'></td></tr></table>");

		this.render();

		document.getElementById(this.cvID + "3").addEventListener("click", ((evt) => {
			if (!this.thinking)
				this._team = document.getElementById(this.cvID + "3").checked;
			document.getElementById(this.cvID + "3").checked = this._team;
		}).bind(this));

		document.getElementById(this.cvID + "2").addEventListener("click", ((evt) => {
			if (this.thinking) return;
			const sel = document.getElementById(this.cvID + "1");
			this.propose(sel ? sel.value : 4);
		}).bind(this));

		document.getElementById(this.cvID).addEventListener("mousemove", ((evt) => {
			if (this.thinking) return;
			var cv = document.getElementById(this.cvID);
			var xy = this.getOffset(cv);

			this.mousex = Math.floor((evt.x - xy.left) * 8 / cv.width);
			this.mousey = Math.floor((evt.y - xy.top) * 8 / cv.height);

			if (this.mousex > 7) this.mousex = 7;

			if (!this.board[this.mousex + 8 * this.mousey] || (this.board[this.mousex + 8 * this.mousey].color != this.board.color && !this.team())) {
				this.mousex = -1;
				this.mousey = -1;
			}

			this.render();
		}).bind(this));

		document.getElementById(this.cvID).addEventListener("click", ((evt) => {
			if (this.thinking) return;
			if (this.measureWhite)
				if (document.getElementById(this.cvID + "0"))
					document.getElementById(this.cvID + "0").innerHTML = "turn(" + this.board.color + ")  <br> points(" + this.measureWhite(this.board) + ")";

			if (this.mousex < 0 && this.selectedx < 0) return;

			var cv = document.getElementById(this.cvID);
			var xy = this.getOffset(cv);

			let sx = Math.floor((evt.x - xy.left) * 8 / cv.width);
			let sy = Math.floor((evt.y - xy.top) * 8 / cv.height);

			if (sx == this.selectedx && sy == this.selectedy) {
				this.selectedMoves = [];
				this.selectedx = -1;
				this.selectedy = -1;
				this.render();
				return;
			}

			if (this.selectedMoves.length == 1)
				for (var i = 0; i < this.selectedMoves[0][2].length; ++i) {
					var m = this.selectedMoves[0][2][i];

					if (sx == m[0] && sy == m[1]) {
						this.board = this.doMove(this.board, this.selectedx, this.selectedy, m);
						this.selectedx = -1;
						this.selectedy = -1;
						this.mousex = -1;
						this.mousey = -1;
						this.selectedMoves = [];
						this.lastMoveInitialX = this._lastMoveInitialX;
						this.lastMoveInitialY = this._lastMoveInitialY;
						this.lastMoveX = sx;
						this.lastMoveY = sy;
						this.pp = null;
						this.pp2 = null;
						this.ppTop3 = null;
						this.render();
						if (this.measureWhite)
							if (document.getElementById(this.cvID + "0"))
								document.getElementById(this.cvID + "0").innerHTML = "turn(" + this.board.color + ")  <br> points(" + this.measureWhite(this.board) + ")";
						return;
					}
				}

			this.selectedx = sx;
			this.selectedy = sy;

			if (!this.board[this.selectedx + 8 * this.selectedy]) {
				this.selectedx = -1;
				this.selectedy = -1;
				this.selectedMoves = [];
			} else if (this.team() || this.board[this.selectedx + 8 * this.selectedy].color == this.board.color) {
				this._lastMoveInitialX = this.selectedx;
				this._lastMoveInitialY = this.selectedy;
				this.selectedMoves = [[sx, sy, this.endFilter(this.board, 1, this.selectedx, this.selectedy, this.moveFilter(this.board, this.selectedx, this.selectedy, this.getMoves(this.board, this.selectedx, this.selectedy)))]];
			} else {
				this.selectedx = -1;
				this.selectedy = -1;
				this.selectedMoves = [];
			}

			this.render();
		}).bind(this));

		if (this.measureWhite)
			if (document.getElementById(this.cvID + "0"))
				document.getElementById(this.cvID + "0").innerHTML = "turn(" + this.board.color + ")  <br> points(" + this.measureWhite(this.board) + ")";
	}

	constructor() {
		this.cvID = "" + Math.random();
		this.ps = {};
		this.ps["queen"] = 1000;
		this.ps["rook"] = 100;
		this.ps["knight"] = 10;
		this.ps["bishop"] = 10;
		this.ps["pawn"] = 1;
		this.ps["king"] = 10000;

		this.init(this.cvID);

		this.selectedMoves = [];
		this.mousex = -1;
		this.mousey = -1;
		this.onMove = true;
		this.lastMoveX = -1;
		this.lastMoveY = -1;
		this.selectedx = -1;
		this.selectedy = -1;
		this.lastMoveInitialX = -1;
		this.lastMoveInitialY = -1;
		this.ppTop3 = null;

		this.board.color = "white";
		this.board.counter = 0;
	}

	getOffset(el) {
		var _x = 0;
		var _y = 0;
		while (el && !isNaN(el.offsetLeft) && !isNaN(el.offsetTop)) {
			_x += el.offsetLeft - el.scrollLeft;
			_y += el.offsetTop - el.scrollTop;
			el = el.offsetParent;
		}
		return { top: _y, left: _x };
	}

	loadPiece(name, imgName, color) {
		var y = {};

		if (typeof document !== "undefined") y = document.createElement("img");
		y.src = "img/" + imgName + ".png";
		y.shape = name;
		y.color = color;
		y.onload = this.render.bind(this);

		return y;
	}

	render() {
		var cv = document.getElementById(this.cvID);
		if (cv == null) return;
		var ctx = cv.getContext("2d");

		const cellW = cv.width / 8;
		const cellH = cv.height / 8;

		ctx.fillStyle = "black";
		ctx.fillRect(0, 0, cv.width, cv.height);

		var c = 0;
		for (var i = 0; i < 8; ++i) {
			for (var j = 0; j < 8; ++j) {
				ctx.fillStyle = c ? "lightgray" : "white";
				ctx.fillRect(i * cellW, j * cellH, cellW, cellH);
				c = 1 - c;
			}
			c = 1 - c;
		}

		for (var i = 0; i < 8; ++i) {
			for (var j = 0; j < 8; ++j) {
				if (this.board[i + 8 * j] != null)
					ctx.drawImage(this.board[i + 8 * j], i * cellW, j * cellH, cellW, cellH);
			}
		}

		if (this.lastMoveX >= 0) {
			ctx.strokeStyle = "yellow";
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.rect(this.lastMoveX * cellW, this.lastMoveY * cellH, cellW, cellH);
			ctx.stroke();
		}

		if (this.lastMoveInitialX >= 0) {
			ctx.strokeStyle = "brown";
			ctx.lineWidth = 2;
			ctx.beginPath();
			ctx.rect(this.lastMoveInitialX * cellW, this.lastMoveInitialY * cellH, cellW, cellH);
			ctx.stroke();
		}

		if (this.ppTop3 && this.ppTop3.length > 0) {
			const topColors = ["green", "blue", "red"];
			const topWidths = [5, 4, 3];

			for (let rank = this.ppTop3.length - 1; rank >= 0; --rank) {
				const tier = this.ppTop3[rank];
				const col = topColors[rank];
				const lw = topWidths[rank];
				const inset = rank * 2;

				Object.keys(tier.moves).forEach((key) => {
					const [fx, fy, tx, ty] = key.split(",").map(Number);

					ctx.save();
					ctx.strokeStyle = col;
					ctx.lineWidth = lw;

					ctx.setLineDash([4, 3]);
					ctx.strokeRect(
						fx * cellW + inset,
						fy * cellH + inset,
						cellW - inset * 2,
						cellH - inset * 2
					);

					ctx.setLineDash([]);
					ctx.strokeRect(
						tx * cellW + inset,
						ty * cellH + inset,
						cellW - inset * 2,
						cellH - inset * 2
					);

					const x1 = (fx + 0.5) * cellW;
					const y1 = (fy + 0.5) * cellH;
					const x2 = (tx + 0.5) * cellW;
					const y2 = (ty + 0.5) * cellH;

					ctx.globalAlpha = 0.75;
					ctx.beginPath();
					ctx.moveTo(x1, y1);
					ctx.lineTo(x2, y2);
					ctx.stroke();

					const angle = Math.atan2(y2 - y1, x2 - x1);
					const headLen = Math.min(cellW, cellH) * 0.22;
					ctx.beginPath();
					ctx.moveTo(x2, y2);
					ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
					ctx.moveTo(x2, y2);
					ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
					ctx.stroke();

					ctx.restore();
				});
			}
		}

		for (var i = 0; i < this.selectedMoves.length; ++i) {
			for (var k = 0; k < this.selectedMoves[i][2].length; ++k) {
				var x = this.selectedMoves[i][2][k];

				ctx.strokeStyle = "cyan";
				ctx.lineWidth = 4;

				ctx.beginPath();
				ctx.rect(x[0] * cellW, x[1] * cellH, cellW, cellH);
				ctx.stroke();
			}
		}

		if (this.mousex >= 0) {
			ctx.strokeStyle = "lime";
			ctx.lineWidth = 4;

			ctx.beginPath();
			ctx.rect(this.mousex * cellW, this.mousey * cellH, cellW, cellH);
			ctx.stroke();
		}

		if (this.selectedx >= 0) {
			ctx.strokeStyle = "magenta";
			ctx.lineWidth = 5;

			ctx.beginPath();
			ctx.rect(this.selectedx * cellW, this.selectedy * cellH, cellW, cellH);
			ctx.stroke();
		}

		if (this.progress != null) {
			ctx.strokeStyle = "blue";
			ctx.lineWidth = 5;

			ctx.beginPath();
			ctx.rect(1 * cellW, 3.5 * cellH, 6 * cellW, 1 * cellH);
			ctx.stroke();

			ctx.fillStyle = "blue";
			ctx.fillRect(1 * cellW, 3.65 * cellH, this.progress * 6 * cellW / 100, 0.7 * cellH);
		}
	}

	getMoves(board, i, j) {
		var piece = board[i + 8 * j];

		var xs = [];

		if (piece != null)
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
					for (var k = 0; k < 8; ++k) {
						xs.push([i, j + k + 1]);
						xs.push([i, j - k - 1]);
						xs.push([i + k + 1, j]);
						xs.push([i - k - 1, j]);
					}
					break;
				case "bishop":
					for (var k = 0; k < 8; ++k) {
						xs.push([i + k + 1, j + k + 1]);
						xs.push([i - k - 1, j - k - 1]);
						xs.push([i - k - 1, j + k + 1]);
						xs.push([i + k + 1, j - k - 1]);
					}
					break;
				case "queen":
					for (var k = 0; k < 8; ++k) {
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

					var brd = board;

					if (
						i == 4 && j == 0 && brd[4] && brd[4].color == "black" && brd[4].shape == "king"
						&& !brd[5] && !brd[6] && brd[7] && brd[7].color == "black" && brd[7].shape == "rook"
					) {
						xs.push([6, 0]);
					}

					if (
						i == 4 && j == 0 && brd[4] && brd[4].color == "black" && brd[4].shape == "king"
						&& !brd[3] && !brd[2] && !brd[1] && brd[0] && brd[0].color == "black" && brd[0].shape == "rook"
					) {
						xs.push([2, 0]);
					}

					if (
						i == 4 && j == 7 && brd[60] && brd[60].color == "white" && brd[60].shape == "king"
						&& !brd[61] && !brd[62] && brd[63] && brd[63].color == "white" && brd[63].shape == "rook"
					) {
						xs.push([6, 7]);
					}

					if (
						i == 4 && j == 7 && brd[60] && brd[60].color == "white" && brd[60].shape == "king"
						&& !brd[59] && !brd[58] && !brd[57] && brd[56] && brd[56].color == "white" && brd[56].shape == "rook"
					) {
						xs.push([2, 7]);
					}
			}

		return xs;
	}

	isUnderThreat(board, n, i, j) {
		for (var a = 0; a < 8; ++a) {
			for (var b = 0; b < 8; ++b) {
				if (board[a + 8 * b] && (board[a + 8 * b].color != board[i + 8 * j].color)) {
					var ms = this.moveFilter(board, a, b, this.getMoves(board, a, b));

					for (var k = 0; k < ms.length; ++k) {
						if ((ms[k][0] == i) && (ms[k][1] == j))
							return true;
					}
				}
			}
		}

		return false;
	}

	shuffle(xs) {
		var ys = [];

		while (xs.length > 0) {
			var i = Math.round(Math.random() * (xs.length - 1));
			ys.push(xs[i]);
			xs.splice(i, 1);
		}

		return ys;
	}

	next(board) {
		if (board.color == "white")
			return "black";
		else
			return "white";
	}

	doMove(board, i, j, m) {
		let b = this._doMove(board, i, j, m);
		b.color = board.color;
		b.color = this.next(b);
		b.counter = board.counter + 1;

		return b;
	}

	cloneBoard(b) {
		let b2 = [];

		b.forEach(p => {
			if (p)
				b2.push({
					color: p.color,
					shape: p.shape
				})
			else
				b2.push(null);
		});

		b2.color = b.color;
		b2.counter = b.counter;

		return b2;
	}

	getAttackSquares(board, i, j) {
		const p = board[i + 8 * j];
		if (!p) return [];
		if (p.shape === "pawn") {
			const d = p.color === "white" ? -1 : 1;
			return [[i - 1, j + d], [i + 1, j + d]].filter(
				([nx, ny]) => nx >= 0 && nx <= 7 && ny >= 0 && ny <= 7
			);
		}
		if (typeof this.moveFilter === "function") {
			return this.moveFilter(board, i, j, this.getMoves(board, i, j));
		}
		return this.getMoves(board, i, j);
	}

	evaluateBoardForPlayer(board, color = "white") {
		const protectionValuePerField = new Float64Array(64);
		const attackValuePerField = new Float64Array(64);
		let matScore = 0;

		for (let c = 0; c < 64; c++) {
			const p = board[c];
			if (!p) continue;

			const x = c % 8;
			const y = Math.floor(c / 8);
			const rel = p.color === color ? 1 : -1;
			const sv = this.ps[p.shape] ?? 0;

			matScore += rel * sv;

			const sqs = this.getAttackSquares(board, x, y);
			for (let idx = 0; idx < sqs.length; idx++) {
				const [nx, ny] = sqs[idx];
				if (nx < 0 || nx > 7 || ny < 0 || ny > 7) continue;

				const tIdx = nx + 8 * ny;
				const t = board[tIdx];

				if (!t) {
					const emptyCheap = Math.max(0, 1 - sv + 10000);
					protectionValuePerField[tIdx] += rel * emptyCheap;
					attackValuePerField[tIdx] += rel * emptyCheap;
				} else if (t.color === p.color) {
					const tv = this.ps[t.shape] ?? 0;
					const defCheap = Math.max(0, tv - sv + 10000);
					protectionValuePerField[tIdx] += rel * defCheap;
				} else {
					const tv = this.ps[t.shape] ?? 0;
					const atkCheap = Math.max(0, tv - sv + 10000);
					attackValuePerField[tIdx] += rel * atkCheap;
				}
			}
		}

		let defRaw = 0;
		let atkRaw = 0;
		for (let sq = 0; sq < 64; sq++) {
			defRaw += protectionValuePerField[sq];
			atkRaw += attackValuePerField[sq];
		}

		const defTerm = 0.25 * Math.tanh(defRaw / 1e6);
		const atkTerm = 1e-7 * (0.25 * Math.tanh(atkRaw / 1e6));

		return matScore + defTerm + atkTerm;
	}

	measureWhite(board) {
		return this.evaluateBoardForPlayer(board, "white");
	}

	_collectLegalMovesForBoard(board, color) {
		const moves = [];
		for (let fy = 0; fy < 8; fy++) {
			for (let fx = 0; fx < 8; fx++) {
				const p = board[fx + 8 * fy];
				if (!p || p.color !== color) continue;
				const raw = this.getMoves(board, fx, fy);
				const filtered = typeof this.moveFilter === "function"
					? this.moveFilter(board, fx, fy, raw)
					: raw;
				const legal = typeof this.endFilter === "function"
					? this.endFilter(board, 1, fx, fy, filtered)
					: filtered;
				for (let k = 0; k < legal.length; k++) {
					moves.push([fx, fy, legal[k][0], legal[k][1]]);
				}
			}
		}
		return moves;
	}

	_evalLeaf(board, rootColor) {
		const w = this.measureWhite(board);
		return rootColor === "white" ? w : -w;
	}

	_searchRecursive(board, depthLeft, rootColor, alpha = -Infinity, beta = Infinity) {
		const leafVal = this._evalLeaf(board, rootColor);
		if (depthLeft <= 0) return leafVal;

		const moves = this._collectLegalMovesForBoard(board, board.color);
		if (moves.length === 0) return leafVal;

		const isMaximizing = board.color === rootColor;
		let best = isMaximizing ? -Infinity : Infinity;

		for (let i = 0; i < moves.length; i++) {
			const [fx, fy, tx, ty] = moves[i];
			const nextBoard = this.doMove(board, fx, fy, [tx, ty]);
			const val = this._searchRecursive(nextBoard, depthLeft - 1, rootColor, alpha, beta);

			if (isMaximizing) {
				if (val > best) best = val;
				if (best > alpha) alpha = best;
			} else {
				if (val < best) best = val;
				if (best < beta) beta = best;
			}

			if (beta <= alpha) break;
		}

		return best;
	}

	propose(n = 4) {
		if (this.thinking) return;
		const depth = Math.max(1, Math.floor(Number(n) || 4));
		const WORKER_COUNT = 10;

		this.thinking = true;
		this.progress = 0;
		this.ppTop3 = null;
		this.render();

		const finish = (zs) => {
			if (Array.isArray(zs)) {
				zs.sort((a, b) => b[0] - a[0]);

				const tiers = [];
				for (const entry of zs) {
					if (tiers.length === 0 || tiers[tiers.length - 1].score !== entry[0]) {
						tiers.push({ score: entry[0], moves: {} });
					}
					Object.assign(tiers[tiers.length - 1].moves, entry[1]);
					if (tiers.length >= 3) break;
				}

				this.ppTop3 = tiers;

				let m0 = zs.length > 0 ? zs[0][0] : null;
				const xs = {};
				if (m0 !== null) {
					for (const entry of zs) {
						if (entry[0] === m0) {
							Object.assign(xs, entry[1]);
						}
					}
				}
				this.pp = [m0, xs];
				this.pp2 = {};
				Object.keys(xs).forEach((k) => {
					this.pp2[k.split(",").slice(0, 2).join(",")] = 1;
				});

				const turnColor = this.board.color || "white";
				if (document.getElementById(this.cvID + "0")) {
					document.getElementById(this.cvID + "0").innerHTML =
						"turn(" + turnColor + ") <br> points(" + this.measureWhite(this.board) + ")";
				}
			}

			this.progress = null;
			this.thinking = false;
			this.render();
		};

		const runSingleThreadFallback = () => {
			const rootColor = this.board.color || "white";
			const rootBoard = this.cloneBoard(this.board);
			rootBoard.color = rootColor;

			const rootMoves = this._collectLegalMovesForBoard(rootBoard, rootColor);
			if (rootMoves.length === 0) {
				finish([]);
				return;
			}

			const zs = [];
			let idx = 0;

			const step = () => {
				if (idx < rootMoves.length) {
					const [fx, fy, tx, ty] = rootMoves[idx];
					const nextBoard = this.doMove(rootBoard, fx, fy, [tx, ty]);
					const score = this._searchRecursive(nextBoard, depth - 1, rootColor, -Infinity, Infinity);
					zs.push([score, { [`${fx},${fy},${tx},${ty}`]: 1 }]);

					idx++;
					this.progress = Math.min(99, Math.round((idx / rootMoves.length) * 100));
					this.render();
					setTimeout(step, 0);
					return;
				}
				finish(zs);
			};

			setTimeout(step, 0);
		};

		try {
			if (typeof Worker === "undefined" || typeof Blob === "undefined" || typeof URL === "undefined") {
				runSingleThreadFallback();
				return;
			}

			const rootColor = this.board.color || "white";
			const boardData = {
				cells: Array.from({ length: 64 }, (_, i) => {
					const p = this.board[i];
					return p ? { color: p.color, shape: p.shape } : null;
				}),
				color: rootColor,
				counter: this.board.counter || 0
			};

			const boardForMoves = boardData.cells.map((c) => (c ? { color: c.color, shape: c.shape } : null));
			boardForMoves.color = boardData.color;
			boardForMoves.counter = boardData.counter;

			const rootMoves = this._collectLegalMovesForBoard(boardForMoves, rootColor);
			if (rootMoves.length === 0) {
				finish([]);
				return;
			}

			const myLibUrl = new URL("./MyLib_2.js", typeof location !== "undefined" ? location.href : "").href;
			const useClassic = typeof ClassicChess !== "undefined" && this instanceof ClassicChess;

			const workerScript = `
				var libLoaded = false;
				var useClassic = ${JSON.stringify(useClassic)};

				function getEngine(url) {
					if (!libLoaded) {
						importScripts(url);
						libLoaded = true;
					}
					var EngineClass = (useClassic && typeof ClassicChess !== "undefined") ? ClassicChess : Chess;
					var game = Object.create(EngineClass.prototype);
					game.ps = {
						queen: 1000,
						rook: 100,
						knight: 10,
						bishop: 10,
						pawn: 1,
						king: 10000
					};
					return game;
				}

				onmessage = function (ev) {
					var data = ev.data;
					var game = getEngine(data.url);

					var board = data.boardData.cells.map(function (c) {
						return c ? { color: c.color, shape: c.shape } : null;
					});
					board.color = data.boardData.color;
					board.counter = data.boardData.counter;

					var results = [];
					for (var i = 0; i < data.moves.length; i++) {
						var m = data.moves[i];
						var nextBoard = game.doMove(board, m[0], m[1], [m[2], m[3]]);
						var score = game._searchRecursive(nextBoard, data.depth - 1, data.rootColor, -Infinity, Infinity);
						results.push([score, m[0] + "," + m[1] + "," + m[2] + "," + m[3]]);
						postMessage({ type: "step" });
					}

					postMessage({ type: "done", results: results });
				};
			`;

			const chunks = Array.from({ length: WORKER_COUNT }, () => []);
			for (let i = 0; i < rootMoves.length; i++) {
				chunks[i % WORKER_COUNT].push(rootMoves[i]);
			}
			const activeChunks = chunks.filter((c) => c.length > 0);

			const blob = new Blob([workerScript], { type: "application/javascript" });
			const blobUrl = URL.createObjectURL(blob);

			const workers = [];
			const allResults = [];
			let completedMoves = 0;
			let finishedWorkers = 0;
			let aborted = false;

			const cleanup = () => {
				for (const w of workers) w.terminate();
				URL.revokeObjectURL(blobUrl);
			};

			for (let i = 0; i < activeChunks.length; i++) {
				const worker = new Worker(blobUrl);
				workers.push(worker);

				worker.onmessage = (ev) => {
					if (aborted) return;
					const msg = ev.data;
					if (msg && msg.type === "step") {
						completedMoves++;
						this.progress = Math.min(99, Math.round((completedMoves / rootMoves.length) * 100));
						this.render();
					} else if (msg && msg.type === "done") {
						for (const [sc, key] of msg.results) {
							allResults.push([sc, { [key]: 1 }]);
						}
						finishedWorkers++;
						if (finishedWorkers >= activeChunks.length) {
							cleanup();
							finish(allResults);
						}
					}
				};

				worker.onerror = () => {
					if (aborted) return;
					aborted = true;
					cleanup();
					runSingleThreadFallback();
				};

				worker.postMessage({
					url: myLibUrl,
					boardData,
					moves: activeChunks[i],
					depth,
					rootColor
				});
			}
		} catch (e) {
			if (typeof console !== "undefined" && console.error) {
				console.error("Fehler in propose():", e);
			}
			runSingleThreadFallback();
		}
	}
}

class ClassicChess extends Chess {
	name() {
		return "Klassiches Schach";
	}

	init() {
		this.board = [];
		for (var i = 0; i < 64; ++i) this.board.push(null);

		this.board[0] = this.loadPiece("rook", "rdd129", "black");
		this.board[1] = this.loadPiece("knight", "ndd129", "black");
		this.board[2] = this.loadPiece("bishop", "bdd129", "black");
		this.board[3] = this.loadPiece("queen", "qdd129", "black");
		this.board[4] = this.loadPiece("king", "kdd129", "black");
		this.board[5] = this.loadPiece("bishop", "bdd129", "black");
		this.board[6] = this.loadPiece("knight", "ndd129", "black");
		this.board[7] = this.loadPiece("rook", "rdd129", "black");

		for (var i = 0; i < 8; ++i) this.board[8 + i] = this.loadPiece("pawn", "pdd129", "black");

		this.board[56] = this.loadPiece("rook", "rld129", "white");
		this.board[57] = this.loadPiece("knight", "nld129", "white");
		this.board[58] = this.loadPiece("bishop", "bld129", "white");
		this.board[59] = this.loadPiece("queen", "qld129", "white");
		this.board[60] = this.loadPiece("king", "kld129", "white");
		this.board[61] = this.loadPiece("bishop", "bld129", "white");
		this.board[62] = this.loadPiece("knight", "nld129", "white");
		this.board[63] = this.loadPiece("rook", "rld129", "white");

		for (var i = 0; i < 8; ++i) this.board[48 + i] = this.loadPiece("pawn", "pld129", "white");
	}

	moveFilter(board, i, j, xs) {
		var ys = [];
		var piece = board[i + 8 * j];

		for (var k = 0; k < xs.length; ++k) {
			var x = xs[k];

			if (x[0] >= 0 && x[0] <= 7 && x[1] >= 0 && x[1] <= 7) {
				switch (piece.shape) {
					case "pawn":
						if (
							(piece.color == "white" && j > x[1]) ||
							(piece.color == "black" && j < x[1])
						) {
							if (Math.abs(x[0] - i) == 1) {
								if (board[x[0] + 8 * x[1]] && board[x[0] + 8 * x[1]].color != piece.color)
									ys.push(x);
							} else if (!board[x[0] + 8 * x[1]]) {
								if (piece.color == "black" && j == 1)
									ys.push(x);
								else if (piece.color == "white" && j == 6)
									ys.push(x);
								else if (Math.abs(x[1] - j) == 1)
									ys.push(x);
							}
						}
						break;
					case "rook":
					case "bishop":
					case "queen":
						var found = false;
						var l;
						for (l = 1; l < Math.max(Math.abs(i - x[0]), Math.abs(j - x[1])); ++l)
							if (
								board[Math.sign(x[0] - i) * l + i + 8 * (l * Math.sign(x[1] - j) + j)]
							) {
								found = true;
								break;
							}

						if (!found)
							if (board[x[0] + 8 * x[1]] && board[x[0] + 8 * x[1]].color != piece.color)
								ys.push(x);
							else if (!board[x[0] + 8 * x[1]])
								ys.push(x);
						break;
					case "knight":
					case "king":
						if (board[x[0] + 8 * x[1]] && board[x[0] + 8 * x[1]].color != piece.color)
							ys.push(x);
						else if (!board[x[0] + 8 * x[1]])
							ys.push(x);
						break;
					default:
						ys.push(x);
				}
			}
		}

		var zs = [];
		for (var y = 0; y < ys.length; ++y) {
			var found = false;

			for (var z = 0; z < zs.length; ++z)
				if ((ys[y][0] == zs[z][0]) && (ys[y][1] == zs[z][1]))
					found = true;

			if (!found) zs.push(ys[y]);
		}

		return zs;
	}

	endFilter(board, n, i, j, xs) {
		if (n == 0) return xs;

		var ys = [];
		var zs = board[i + 8 * j].color == "white" ? ["king"] : ["king"];

		for (var k = 0; k < xs.length; ++k) {
			var found = false;
			var x = xs[k];
			var brd = this.doMove(board, i, j, x);
			for (var h = 0; h < zs.length; ++h) {
				for (var a = 0; a < 8; ++a) {
					for (var b = 0; b < 8; ++b) {
						if (brd[a + 8 * b] && (brd[a + 8 * b].shape == zs[h]) && (board[i + 8 * j].color == brd[a + 8 * b].color)) {
							if (this.isUnderThreat(brd, n, a, b)) found = true;
						}
					}
				}
			}
			if (!found) ys.push(x);
		}

		zs = [];
		for (var y = 0; y < ys.length; ++y) {
			var found = false;

			for (var z = 0; z < zs.length; ++z)
				if ((ys[y][0] == zs[z][0]) && (ys[y][1] == zs[z][1]))
					found = true;

			if (!found) zs.push(ys[y]);
		}

		return zs;
	}

	_doMove(board, i, j, m) {
		var brd = [];
		for (var k = 0; k < 64; ++k) brd.push(board[k]);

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
}


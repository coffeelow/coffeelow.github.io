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
		document.write("<br><table><tr><td><select id='" + this.cvID + "1'><option value=0>0</option><option value=1>1</option><option value=2>2</option><option value=3 >3</option><option value=4 selected>4</option><option value=5>5</option></select>");
		document.write("<button id='" + this.cvID + "2'>Vorschlag</button>");
		document.write("</td><td id='" + this.cvID + "0'></td></tr></table>");

		this.render();

		document.getElementById(this.cvID + "3").addEventListener("click", ((evt) => {
			if (!this.thinking)
				this._team = document.getElementById(this.cvID + "3").checked;
			document.getElementById(this.cvID + "3").checked = this._team;
		}).bind(this));

		document.getElementById(this.cvID + "2").addEventListener("click", ((evt) => {
			if (this.thinking) return;
			this.propose(parseInt(document.getElementById(this.cvID + '1').value));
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

	// 1. Material ;; 2. Verteidigung pro Feld (leer == 1) ;; 3. Angriff pro Feld (leer == 1)
	evaluateBoardForPlayer(board, color = "white") {
		const defPerSquare = new Float64Array(64);
		const atkPerSquare = new Float64Array(64);
		let matScore = 0;

		for (let c = 0; c < 64; c++) {
			const p = board[c];
			if (!p) continue;

			const x = c % 8;
			const y = Math.floor(c / 8);
			const rel = p.color === color ? 1 : -1;
			const sv = this.ps[p.shape] ?? 0;

			// 1. Material
			matScore += rel * sv;

			// 2. Verteidigung & 3. Angriff pro Feld einzeln
			const sqs = this.getAttackSquares(board, x, y);
			for (let idx = 0; idx < sqs.length; idx++) {
				const [nx, ny] = sqs[idx];
				if (nx < 0 || nx > 7 || ny < 0 || ny > 7) continue;

				const tIdx = nx + 8 * ny;
				const t = board[tIdx];

				if (!t) {
					defPerSquare[tIdx] += rel * 1;
					atkPerSquare[tIdx] += rel * 1;
				} else if (t.color === p.color) {
					defPerSquare[tIdx] += rel * sv;
				} else {
					const tv = this.ps[t.shape] ?? 0;
					atkPerSquare[tIdx] += rel * tv;
				}
			}
		}

		let defTotal = 0;
		let atkTotal = 0;
		for (let sq = 0; sq < 64; sq++) {
			defTotal += defPerSquare[sq];
			atkTotal += atkPerSquare[sq];
		}

		return matScore + 0.00001 * defTotal + 0.000000001 * atkTotal;
	}

	measureWhite(board) {
		return this.evaluateBoardForPlayer(board, "white");
	}

	propose(n) {
		if (this.thinking) return;
		this.thinking = true;
		this.progress = 15;
		this.ppTop3 = null;
		this.render();

		const finish = () => {
			this.progress = null;
			this.thinking = false;
			this.render();
		};

		try {
			const depth = Math.max(0, parseInt(n, 10) || 0);
			const board = this.board;
			const turnColor = board.color || "white";
			const isCoop = this.team();
			const hasMoveFilter = typeof this.moveFilter === "function";
			const shapeMap = { pawn: 1, knight: 2, bishop: 3, rook: 4, queen: 5, king: 6 };

			const encodeBoard = (b) => {
				const arr = new Float32Array(64);
				for (let idx = 0; idx < 64; ++idx) {
					const p = b[idx];
					arr[idx] = (p && p.shape)
						? ((p.color === "white" ? 1 : -1) * (shapeMap[p.shape] || 0))
						: 0;
				}
				return arr;
			};

			const collectLegalMoves = (b) => {
				const col = b.color || "white";
				const moves = [];
				for (let i = 0; i < 8; ++i) {
					for (let j = 0; j < 8; ++j) {
						const pc = b[i + 8 * j];
						if (pc && (pc.color === col || isCoop)) {
							let ms = hasMoveFilter
								? this.moveFilter(b, i, j, this.getMoves(b, i, j))
								: this.getMoves(b, i, j);
							for (let k = 0; k < ms.length; ++k) {
								const tx = ms[k][0];
								const ty = ms[k][1];
								if (tx >= 0 && tx < 8 && ty >= 0 && ty < 8) {
									moves.push({
										fx: i,
										fy: j,
										tx,
										ty,
										mv: ms[k],
										key: `${i},${j},${tx},${ty}`
									});
								}
							}
						}
					}
				}
				return moves;
			};

			const GPUCtor = typeof GPU !== "undefined" ? GPU : (typeof window !== "undefined" ? window.GPU : null);
			let measureKernel = null;

			if (typeof GPUCtor === "function" && !this._measure4096Disabled) {
				try {
					if (!this._gpu) this._gpu = new GPUCtor();
					measureKernel = this._gpu
						.createKernel(function (board64) {
							const idx = this.thread.x;
							const fromIdx = Math.floor(idx / 64);
							const toIdx = idx - fromIdx * 64;

							const fx = fromIdx - Math.floor(fromIdx / 8) * 8;
							const fy = Math.floor(fromIdx / 8);
							const tx = toIdx - Math.floor(toIdx / 8) * 8;
							const ty = Math.floor(toIdx / 8);

							if (fromIdx == toIdx) {
								return -1e9;
							}

							const fCode = board64[fromIdx];
							if (fCode == 0) {
								return -1e9;
							}

							const tCode = board64[toIdx];
							const sameSide = (fCode > 0 && tCode > 0) || (fCode < 0 && tCode < 0);
							if (sameSide) {
								return -1e9;
							}

							const fAbs = fCode > 0 ? fCode : -fCode;
							let fVal = 0;
							if (fAbs == 1) fVal = 1;
							else if (fAbs == 2) fVal = 10;
							else if (fAbs == 3) fVal = 10;
							else if (fAbs == 4) fVal = 100;
							else if (fAbs == 5) fVal = 1000;
							else if (fAbs == 6) fVal = 10000;

							const tAbs = tCode > 0 ? tCode : -tCode;
							let tVal = 0;
							if (tAbs == 1) tVal = 1;
							else if (tAbs == 2) tVal = 10;
							else if (tAbs == 3) tVal = 10;
							else if (tAbs == 4) tVal = 100;
							else if (tAbs == 5) tVal = 1000;
							else if (tAbs == 6) tVal = 10000;

							const captureScore = tCode != 0 ? tVal * 10 : 0;
							const centerFrom = Math.abs(fx - 3.5) + Math.abs(fy - 3.5);
							const centerTo = Math.abs(tx - 3.5) + Math.abs(ty - 3.5);
							const centerScore = (centerFrom - centerTo) * 0.5;
							const advanceScore = fCode > 0 ? (fy - ty) * 0.25 : (ty - fy) * 0.25;

							return captureScore + centerScore + advanceScore - fVal * 0.01;
						})
						.setOutput([4096]);

					measureKernel(encodeBoard(board));
				} catch (e) {
					this._measure4096Disabled = true;
				}
			}

			const rootMoves = collectLegalMoves(board);
			if (rootMoves.length === 0) {
				if (measureKernel && typeof measureKernel.destroy === "function") {
					measureKernel.destroy();
				}
				finish();
				return;
			}

			const evaluateRootMoveIterative = (startBoard, rootMv, maxDepth) => {
				const afterRootBoard = this.doMove(startBoard, rootMv.fx, rootMv.fy, rootMv.mv);
				const afterRootPlayer = afterRootBoard.color || "white";
				const rawBase = this.evaluateBoardForPlayer(afterRootBoard, afterRootPlayer);
				const baseScore = afterRootPlayer === turnColor ? rawBase : -rawBase;

				if (maxDepth <= 1) {
					return baseScore;
				}

				const alignWithTurnColor = (boardObj, rawScore) => {
					if (rawScore === null) return null;
					const side = boardObj.color || "white";
					return side === turnColor ? rawScore : -rawScore;
				};

				const takeBest = (acc, val) => {
					if (acc === null) return val;
					return val > acc ? val : acc;
				};

				const stack = [{
					b: afterRootBoard,
					curDepth: 2,
					moves: null,
					mIdx: 0,
					bestLeaf: null,
					parent: null
				}];

				let rootBest = null;

				while (stack.length > 0) {
					const frame = stack[stack.length - 1];
					const activeColor = frame.b.color || "white";
					const fMoves = frame.moves !== null
						? frame.moves
						: collectLegalMoves(frame.b);

					if (frame.moves === null) {
						frame.moves = fMoves;
					}

					// Blatt: aus Sicht des am Zug befindlichen Spielers (Weiß oder Schwarz)
					if (frame.curDepth >= maxDepth || fMoves.length === 0) {
						const leafForActive = this.evaluateBoardForPlayer(frame.b, activeColor);
						const alignedLeaf = alignWithTurnColor(frame.b, leafForActive);

						stack.pop();
						if (frame.parent) {
							frame.parent.bestLeaf = takeBest(frame.parent.bestLeaf, alignedLeaf);
						} else {
							rootBest = takeBest(rootBest, alignedLeaf);
						}
						continue;
					}

					if (frame.mIdx < fMoves.length) {
						const nextMv = fMoves[frame.mIdx];
						frame.mIdx += 1;
						const childBoard = this.doMove(frame.b, nextMv.fx, nextMv.fy, nextMv.mv);
						stack.push({
							b: childBoard,
							curDepth: frame.curDepth + 1,
							moves: null,
							mIdx: 0,
							bestLeaf: null,
							parent: frame
						});
					} else {
						const fallbackActive = this.evaluateBoardForPlayer(frame.b, activeColor);
						const propagated = frame.bestLeaf !== null
							? frame.bestLeaf
							: alignWithTurnColor(frame.b, fallbackActive);

						stack.pop();
						if (frame.parent) {
							frame.parent.bestLeaf = takeBest(frame.parent.bestLeaf, propagated);
						} else {
							rootBest = takeBest(rootBest, propagated);
						}
					}
				}

				return rootBest !== null ? rootBest : baseScore;
			};

			const zs = [];
			for (let r = 0; r < rootMoves.length; ++r) {
				if (rootMoves.length > 0) {
					this.progress = 20 + Math.round(((r + 1) / rootMoves.length) * 70);
				}
				const sc = evaluateRootMoveIterative(board, rootMoves[r], depth);
				zs.push([sc, { [rootMoves[r].key]: 1 }]);
			}

			if (measureKernel && typeof measureKernel.destroy === "function") {
				measureKernel.destroy();
			}

			const sorted = zs.slice().sort((a, b) => b[0] - a[0]);

			const tiers = [];
			for (const entry of sorted) {
				if (tiers.length === 0 || tiers[tiers.length - 1].score !== entry[0]) {
					tiers.push({ score: entry[0], moves: {} });
				}
				Object.assign(tiers[tiers.length - 1].moves, entry[1]);
				if (tiers.length >= 3) break;
			}

			this.ppTop3 = tiers;

			let m0 = null;
			const xs = {};

			zs.forEach((m) => {
				if (m0 === null || m[0] > m0) m0 = m[0];
			});

			zs.forEach((m) => {
				if (m[0] === m0) {
					Object.keys(m[1]).forEach((y) => {
						xs[y] = 1;
					});
				}
			});

			this.pp = [m0, xs];
			this.pp2 = {};
			Object.keys(this.pp[1]).forEach((p) => {
				this.pp2[p.split(",").slice(0, 2).join(",")] = 1;
			});

			if (document.getElementById(this.cvID + "0")) {
				document.getElementById(this.cvID + "0").innerHTML = "turn(" + this.board.color + ")";
			}

			finish();
		} catch (e) {
			if (typeof console !== "undefined" && console.error) {
				console.error("Fehler in propose(n):", e);
			}
			finish();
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


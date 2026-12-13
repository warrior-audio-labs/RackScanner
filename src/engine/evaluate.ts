// Tiny expression evaluator for widget coordinate expressions.
// Supports numbers (with f/F/L suffixes), identifiers from an env map,
// + - * / parentheses, unary minus, and mm2px(...) scaling.
export const MM2PX = 75 / 25.4; // SVG_DPI / MM_PER_IN (Rack SDK window/Svg.hpp)

type Tok =
	| { t: "num"; v: number }
	| { t: "id"; v: string }
	| { t: "op"; v: string };

function tokenize(expr: string): Tok[] | null {
	const toks: Tok[] = [];
	let i = 0;
	while (i < expr.length) {
		const c = expr[i];
		if (c === " " || c === "\t" || c === "\n" || c === "\r") { i++; continue; }
		if ((c >= "0" && c <= "9") || (c === "." && expr[i + 1] >= "0" && expr[i + 1] <= "9")) {
			let j = i;
			while (j < expr.length && /[0-9.]/.test(expr[j])) j++;
			let numText = expr.slice(i, j);
			if (expr[j] === "f" || expr[j] === "F" || expr[j] === "L" || expr[j] === "l") j++;
			const v = parseFloat(numText);
			if (!Number.isFinite(v)) return null;
			toks.push({ t: "num", v });
			i = j;
			continue;
		}
		if (/[A-Za-z_]/.test(c)) {
			let j = i;
			while (j < expr.length && /[A-Za-z0-9_]/.test(expr[j])) j++;
			toks.push({ t: "id", v: expr.slice(i, j) });
			i = j;
			continue;
		}
		if ("+-*/(),".includes(c)) {
			toks.push({ t: "op", v: c });
			i++;
			continue;
		}
		return null;
	}
	return toks;
}

export function evalExpr(expr: string, env: Map<string, number>): number | null {
	const toks = tokenize(expr);
	if (!toks || toks.length === 0) return null;
	let pos = 0;
	const peek = (): Tok | undefined => toks[pos];
	const next = (): Tok | undefined => toks[pos++];

	function parsePrimary(): number | null {
		const tok = next();
		if (!tok) return null;
		if (tok.t === "num") return tok.v;
		if (tok.t === "op" && tok.v === "-") {
			const v = parsePrimary();
			return v === null ? null : -v;
		}
		if (tok.t === "op" && tok.v === "(") {
			const v = parseAddSub();
			if (v === null) return null;
			const close = next();
			if (!close || close.t !== "op" || close.v !== ")") return null;
			return v;
		}
		if (tok.t === "id") {
			if (tok.v === "mm2px") {
				const open = next();
				if (!open || open.t !== "op" || open.v !== "(") return null;
				const v = parseAddSub();
				if (v === null) return null;
				const close = next();
				if (!close || close.t !== "op" || close.v !== ")") return null;
				return v * MM2PX;
			}
			if (tok.v === "RACK_GRID_WIDTH") return 15;
			if (tok.v === "RACK_GRID_HEIGHT") return 380;
			const v = env.get(tok.v);
			return v === undefined ? null : v;
		}
		return null;
	}
	function parseMulDiv(): number | null {
		let left = parsePrimary();
		if (left === null) return null;
		for (;;) {
			const tok = peek();
			if (!tok || tok.t !== "op" || (tok.v !== "*" && tok.v !== "/")) break;
			next();
			const right = parsePrimary();
			if (right === null) return null;
			left = tok.v === "*" ? left * right : left / right;
			if (!Number.isFinite(left)) return null;
		}
		return left;
	}
	function parseAddSub(): number | null {
		let left = parseMulDiv();
		if (left === null) return null;
		for (;;) {
			const tok = peek();
			if (!tok || tok.t !== "op" || (tok.v !== "+" && tok.v !== "-")) break;
			next();
			const right = parseMulDiv();
			if (right === null) return null;
			left = tok.v === "+" ? left + right : left - right;
		}
		return left;
	}
	const result = parseAddSub();
	if (result === null || pos !== toks.length) return null;
	return result;
}

// Split "a, b" at the top-level comma (paren/string aware).
export function splitTopLevel(s: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let inStr = false;
	let start = 0;
	for (let i = 0; i < s.length; i++) {
		const c = s[i];
		if (inStr) {
			if (c === "\\") i++;
			else if (c === '"') inStr = false;
			continue;
		}
		if (c === '"') inStr = true;
		else if (c === "(" || c === "[" || c === "{") depth++;
		else if (c === ")" || c === "]" || c === "}") depth--;
		else if (c === "," && depth === 0) {
			parts.push(s.slice(start, i));
			start = i + 1;
		}
	}
	parts.push(s.slice(start));
	return parts.map((p) => p.trim());
}

// Extract the inside of the first balanced(...) starting at the '(' index.
export function balancedInner(s: string, openIdx: number): { inner: string; end: number } | null {
	if (s[openIdx] !== "(") return null;
	let depth = 0;
	let inStr = false;
	for (let i = openIdx; i < s.length; i++) {
		const c = s[i];
		if (inStr) {
			if (c === "\\") i++;
			else if (c === '"') inStr = false;
			continue;
		}
		if (c === '"') inStr = true;
		else if (c === "(") depth++;
		else if (c === ")") {
			depth--;
			if (depth === 0) return { inner: s.slice(openIdx + 1, i), end: i };
		}
	}
	return null;
}

import * as fs from "node:fs";
import * as path from "node:path";
import { evalExpr, splitTopLevel } from "./evaluate.js";
import type { ParamRec, ParsedModel, TextFieldRec, WidgetRec } from "./types.js";

export interface SourceFile {
	file: string;
	rel: string;
	text: string; // comment-stripped, line-preserving
	raw: string;
}

export function listSourceFiles(root: string): SourceFile[] {
	const out: SourceFile[] = [];
	const walk = (dir: string) => {
		let entries: fs.Dirent[];
		try {
			entries = fs.readdirSync(dir, { withFileTypes: true });
		} catch {
			return;
		}
		entries.sort((a, b) => a.name.localeCompare(b.name));
		for (const e of entries) {
			const p = path.join(dir, e.name);
			if (e.isDirectory()) {
				if (e.name === "build" || e.name === "dist" || e.name === "dep" || e.name === "deps" || e.name === "node_modules") continue;
				walk(p);
			} else if (/\.(cpp|hpp|cc|hh)$/i.test(e.name)) {
				const raw = fs.readFileSync(p, "utf8");
				out.push({ file: p, rel: path.relative(root, p), text: stripComments(raw), raw });
			}
		}
	};
	walk(root);
	return out;
}

export function stripComments(src: string): string {
	let out = "";
	let i = 0;
	let inStr = false;
	let inChar = false;
	while (i < src.length) {
		const c = src[i];
		const n = src[i + 1] ?? "";
		if (inStr) {
			out += c;
			if (c === "\\") { out += n; i += 2; continue; }
			if (c === '"') inStr = false;
			i++;
			continue;
		}
		if (inChar) {
			out += c;
			if (c === "\\") { out += n; i += 2; continue; }
			if (c === "'") inChar = false;
			i++;
			continue;
		}
		if (c === '"') { inStr = true; out += c; i++; continue; }
		if (c === "'") { inChar = true; out += c; i++; continue; }
		if (c === "/" && n === "/") {
			while (i < src.length && src[i] !== "\n") { out += " "; i++; }
			continue;
		}
		if (c === "/" && n === "*") {
			out += "  ";
			i += 2;
			while (i < src.length && !(src[i] === "*" && src[i + 1] === "/")) {
				out += src[i] === "\n" ? "\n" : " ";
				i++;
			}
			if (i < src.length) { out += "  "; i += 2; }
			continue;
		}
		out += c;
		i++;
	}
	return out;
}

export function lineOf(text: string, index: number): number {
	let line = 1;
	for (let i = 0; i < index && i < text.length; i++) if (text[i] === "\n") line++;
	return line;
}

function balancedFrom(text: string, openIdx: number, openCh: string, closeCh: string): { inner: string; end: number } | null {
	if (text[openIdx] !== openCh) return null;
	let depth = 0;
	let inStr = false;
	for (let i = openIdx; i < text.length; i++) {
		const c = text[i];
		if (inStr) {
			if (c === "\\") i++;
			else if (c === '"') inStr = false;
			continue;
		}
		if (c === '"') inStr = true;
		else if (c === openCh) depth++;
		else if (c === closeCh) {
			depth--;
			if (depth === 0) return { inner: text.slice(openIdx + 1, i), end: i };
		}
	}
	return null;
}

export function extractEnumTokens(text: string, enumName: string, macroTokens: Set<string>): string[] {
	const tokens: string[] = [];
	const re = new RegExp(`enum\\s+${enumName}\\s*\\{`, "g");
	let m: RegExpExecArray | null;
	while ((m = re.exec(text)) !== null) {
		const open = text.indexOf("{", m.index);
		const block = balancedFrom(text, open, "{", "}");
		if (!block) continue;
		for (const entryRaw of splitTopLevel(block.inner)) {
			const entry = entryRaw.trim();
			if (!entry) continue;
			const macro = entry.match(/^ENUMS\s*\(\s*([A-Za-z_]\w*)/);
			if (macro) {
				macroTokens.add(macro[1]);
				tokens.push(macro[1]);
				continue;
			}
			const id = entry.match(/^([A-Za-z_]\w*)/);
			if (id && !/^(enum|struct|class)$/.test(id[1])) tokens.push(id[1]);
		}
	}
	return tokens;
}

const WIDGET_RADII: [RegExp, number][] = [
	[/RoundBlackKnob|RoundSmallKnob|RoundBlackSnapKnob|Davies|MSKnob|KNOB/i, 11],
	[/PJ301MPort|PJ3410Port|Port/, 8],
	[/VCVButton|TriggerButton|MomentaryButton/, 9],
	[/CKSS|CKSSThree|ToggleSwitch|Switch/, 8],
	[/Light/, 6],
	[/TextField/, 40],
];
export function widgetRadius(widgetType: string): number {
	for (const [re, r] of WIDGET_RADII) if (re.test(widgetType)) return r;
	return 10;
}

interface Stmt {
	text: string;
	start: number;
}

function splitSemicolons(text: string): Stmt[] {
	const stmts: Stmt[] = [];
	let inStr = false;
	let parenDepth = 0;
	let start = 0;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (inStr) {
			if (c === "\\") i++;
			else if (c === '"') inStr = false;
			continue;
		}
		if (c === '"') { inStr = true; continue; }
		if (c === "(") parenDepth++;
		else if (c === ")") parenDepth--;
		else if (c === ";" && parenDepth === 0) {
			stmts.push({ text: text.slice(start, i + 1), start });
			start = i + 1;
		}
	}
	const tail = text.slice(start);
	if (tail.trim()) stmts.push({ text: tail, start });
	return stmts;
}

interface LoopInfo { header: string; body: string; }
function extractLoops(text: string): { placeholdered: string; loops: LoopInfo[] } {
	const loops: LoopInfo[] = [];
	let out = "";
	let i = 0;
	const re = /for\s*\(/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(text)) !== null) {
		const openParen = text.indexOf("(", m.index);
		const paren = balancedFrom(text, openParen, "(", ")");
		if (!paren) continue;
		let braceIdx = paren.end + 1;
		while (braceIdx < text.length && /\s/.test(text[braceIdx])) braceIdx++;
		if (text[braceIdx] !== "{") continue;
		const brace = balancedFrom(text, braceIdx, "{", "}");
		if (!brace) continue;
		out += text.slice(i, m.index) + `__RSLOOP${loops.length}__;`;
		loops.push({ header: text.slice(m.index, paren.end + 1), body: brace.inner });
		i = brace.end + 1;
		re.lastIndex = i;
	}
	out += text.slice(i);
	return { placeholdered: out, loops };
}

function processChunk(text: string, env: Map<string, number>, file: string, fullText: string, absBase: number, widgets: WidgetRec[], counter: { n: number }, loops: LoopInfo[]): void {
	// Unwrap/strip simple if-blocks whose condition is evaluable now
	// (e.g. `if (ch == 1) { addParam(...) }` inside widget loops).
	for (;;) {
		const ifRe = /if\s*\(([^)]*)\)\s*\{/;
		const im = ifRe.exec(text);
		if (!im) break;
		const braceIdx = text.indexOf("{", im.index);
		const block = balancedFrom(text, braceIdx, "{", "}");
		if (!block) break;
		const cond = im[1].trim();
		const cm = cond.match(/^([A-Za-z_]\w*)\s*(==|!=|<=|>=|<|>)\s*([0-9.]+)$/);
		if (!cm) break;
		const lhs = env.get(cm[1]);
		if (lhs === undefined) break;
		const rhs = parseFloat(cm[3]);
		const truth = cm[2] === "==" ? lhs === rhs : cm[2] === "!=" ? lhs !== rhs : cm[2] === "<=" ? lhs <= rhs : cm[2] === ">=" ? lhs >= rhs : cm[2] === "<" ? lhs < rhs : lhs > rhs;
		const replacement = truth ? block.inner : "";
		text = text.slice(0, im.index) + replacement + text.slice(block.end + 1);
	}
	for (const stmt of splitSemicolons(text)) {
		const loopMark = stmt.text.match(/__RSLOOP(\d+)__/);
		if (loopMark) {
			const loop = loops[Number(loopMark[1])];
			if (!loop) continue;
			const hm = loop.header.match(/for\s*\(\s*(?:int|float|double|auto)?\s*([A-Za-z_]\w*)\s*=\s*([^;]+);\s*\1\s*(<=|<)\s*([^;]+);\s*\1\s*(\+\+|\+=\s*([^)]+))\)/);
			if (!hm) continue;
			const varName = hm[1];
			const startVal = evalExpr(hm[2], env);
			const endVal = evalExpr(hm[4], env);
			if (startVal === null || endVal === null) continue;
			let step = 1;
			if (hm[6]) {
				const sv = evalExpr(hm[6].trim(), env);
				if (sv !== null) step = sv;
			}
			if (step <= 0 || step > 1000) continue;
			const inclusive = hm[3] === "<=";
			let guard = 0;
			for (let v = startVal; inclusive ? v <= endVal + 1e-9 : v < endVal; v += step) {
				env.set(varName, v);
				processChunk(loop.body, env, file, fullText, absBase + stmt.start, widgets, counter, loops);
				if (++guard > 4096) break;
			}
			continue;
		}
		handleStatement(stmt.text, env, file, fullText, absBase + stmt.start, widgets, counter);
	}
}

function evalVecCoords(stmtText: string, env: Map<string, number>): { x: number | null; y: number | null; xExpr: string; yExpr: string } {
	const vecIdx = stmtText.search(/\bVec\s*\(/);
	if (vecIdx < 0) return { x: null, y: null, xExpr: "", yExpr: "" };
	const open = stmtText.indexOf("(", vecIdx);
	const inner = balancedFrom(stmtText, open, "(", ")");
	if (!inner) return { x: null, y: null, xExpr: "", yExpr: "" };
	const parts = splitTopLevel(inner.inner);
	const xExpr = parts[0] ?? "";
	const yExpr = parts[1] ?? "";
	let x = evalExpr(xExpr, env);
	let y = evalExpr(yExpr, env);
	const isMm = /mm2px\s*\(/.test(stmtText.slice(0, vecIdx + 4));
	if (isMm) {
		const MM2PX = 75 / 25.4;
		if (x !== null) x *= MM2PX;
		if (y !== null) y *= MM2PX;
	}
	return { x, y, xExpr, yExpr };
}

function handleStatement(stmt: string, env: Map<string, number>, file: string, fullText: string, absStart: number, widgets: WidgetRec[], counter: { n: number }): void {
	const trimmed = stmt.trim();
	if (!trimmed) return;
	// variable assignment(s): float NAME = expr; / NAME = expr; / comma declarations
	const assignRe = /(?:float|double|int)?\s*,?\s*([A-Za-z_]\w*)\s*=(?![=])\s*([^;,]+)/g;
	let am: RegExpExecArray | null;
	let sawAssign = false;
	while ((am = assignRe.exec(stmt)) !== null) {
		// Avoid treating comparisons or member assignments as locals.
		if (am[0].includes("==") || am[0].includes("::")) continue;
		const v = evalExpr(am[2], env);
		if (v !== null) {
			env.set(am[1], v);
			sawAssign = true;
		}
	}
	void sawAssign;
	// widget creation?
	const isWidget = /\b(addParam|addInput|addOutput|addChild)\s*\(/.test(stmt);
	if (!isWidget) return;
	const kindMatch = stmt.match(/\bcase\b/);
	void kindMatch;
	let kind: WidgetRec["kind"] = "param";
	if (/\baddInput\s*\(/.test(stmt)) kind = "input";
	else if (/\baddOutput\s*\(/.test(stmt)) kind = "output";
	else if (/\baddChild\s*\(/.test(stmt)) kind = "light";
	const typeMatch = stmt.match(/create(?:Param|Input|Output|Light)Centered<\s*([^>]+)>/) || stmt.match(/createWidget<\s*([^>]+)>/);
	const widgetType = typeMatch ? typeMatch[1].trim() : "";
	if (kind === "light" && !/Light/.test(widgetType) && !/createLight/.test(stmt)) return;
	const coords = evalVecCoords(stmt, env);
	const idTokens = [...stmt.matchAll(/\b[A-Z][A-Z0-9_]{2,}\b/g)].map((x) => x[0]);
	const idToken = idTokens.length ? idTokens[idTokens.length - 1] : "";
	widgets.push({
		kind,
		widgetType,
		idToken,
		file,
		line: lineOf(fullText, absStart),
		createdIndex: counter.n++,
		x: coords.x,
		y: coords.y,
		xExpr: coords.xExpr,
		yExpr: coords.yExpr,
		radius: widgetRadius(widgetType),
	});
}

export function parseCppModel(files: SourceFile[], target: string): ParsedModel {
	const allText = files.map((f) => f.text).join("\n");
	const macroTokens = new Set<string>();
	const paramTokens = new Set<string>();
	const inputTokens = new Set<string>();
	const outputTokens = new Set<string>();
	for (const f of files) {
		for (const tok of extractEnumTokens(f.text, "ParamId", macroTokens)) paramTokens.add(tok);
		for (const tok of extractEnumTokens(f.text, "InputId", macroTokens)) inputTokens.add(tok);
		for (const tok of extractEnumTokens(f.text, "OutputId", macroTokens)) outputTokens.add(tok);
	}

	const params: ParamRec[] = [];
	const ports: ParamRec[] = [];
	const configRe = /\bconfig(Param|Switch|Button|Input|Output)\s*(?:<[^>]*>)?\s*\(/g;
	for (const f of files) {
		let m: RegExpExecArray | null;
		configRe.lastIndex = 0;
		while ((m = configRe.exec(f.text)) !== null) {
			const open = f.text.indexOf("(", m.index);
			const block = balancedFrom(f.text, open, "(", ")");
			if (!block) continue;
			const argsText = block.inner;
			const args = splitTopLevel(argsText);
			const firstArgIds = [...(args[0] ?? "").matchAll(/[A-Za-z_]\w*/g)].map((x) => x[0]);
			const firstId =
				firstArgIds.find((x) => paramTokens.has(x) || inputTokens.has(x) || outputTokens.has(x)) ??
				firstArgIds.find((x) => /_PARAM$|_INPUT$|_OUTPUT$/.test(x)) ??
				firstArgIds[0] ??
				"";
			const strings = [...argsText.matchAll(/"([^"]*)"/g)].map((x) => x[1]);
			const kindWord = m[1];
			const isPort = kindWord === "Input" || kindWord === "Output";
			const name = strings.length ? strings[0] : null;
			const dynamicName = /string::f\s*\(/.test(argsText.slice(0, argsText.indexOf('"') >= 0 ? argsText.indexOf('"') : argsText.length)) || /\+/.test(argsText.split(",")[3] ?? "");
			const rec: ParamRec = {
				kind: isPort ? (kindWord === "Input" ? "input" : "output") : "param",
				idToken: firstId,
				name,
				dynamicName,
				unit: kindWord === "Param" && strings.length > 1 ? strings[1] : null,
				hasCustomQuantity: new RegExp(`config${kindWord}<[^>]*Quantity`).test(f.text.slice(m.index, m.index + 80)),
				argsText,
				file: f.rel,
				line: lineOf(f.text, m.index),
			};
			if (isPort) ports.push(rec);
			else params.push(rec);
		}
	}

	// Widgets: process per file in source order.
	const widgets: WidgetRec[] = [];
	const counter = { n: 0 };
	for (const f of files) {
		const env = new Map<string, number>();
		env.set("RACK_GRID_WIDTH", 15);
		env.set("RACK_GRID_HEIGHT", 380);
		const { placeholdered, loops } = extractLoops(f.text);
		processChunk(placeholdered, env, f.rel, f.text, 0, widgets, counter, loops);
	}
	// Correct creation order is per-file source order already; keep global counter.
	widgets.forEach((w, i) => (w.createdIndex = i));

	// Text fields
	const textFields: TextFieldRec[] = [];
	for (const f of files) {
		const structRe = /struct\s+([A-Za-z_]\w*)\s*:\s*ui::TextField\s*\{/g;
		let sm: RegExpExecArray | null;
		while ((sm = structRe.exec(f.text)) !== null) {
			const open = f.text.indexOf("{", sm.index);
			const block = balancedFrom(f.text, open, "{", "}");
			if (!block) continue;
			const body = block.inner;
			const onSelectIdx = body.search(/onSelectKey\s*\(/);
			const commitSegment = onSelectIdx >= 0 ? body.slice(onSelectIdx, onSelectIdx + 600) : "";
			textFields.push({
				file: f.rel,
				line: lineOf(f.text, sm.index),
				structName: sm[1],
				hasPlaceholder: false,
				hasPrecedingLabel: false,
				hasOnChange: /onChange\s*\(/.test(body),
				hasOnSelectKeyCommit: onSelectIdx >= 0 && /(commit|Pending\s*=\s*false|commitRename)/i.test(commitSegment),
			});
		}
		// Placeholder assignments per variable, then attribute to structs by creation lines.
		for (const tf of textFields.filter((x) => x.file === f.rel)) {
			const varRe = new RegExp(`([A-Za-z_]\\w*)\\s*(?:->|\\.)\\s*placeholder\\s*=`);
			// Find creations of this struct type in the same file.
			const createRe = new RegExp(`([A-Za-z_]\\w*)\\s*=\\s*(?:createWidget<\\s*${tf.structName}\\s*>|new\\s+${tf.structName}\\b)`);
			const cm = createRe.exec(f.text);
			if (cm) {
				const varName = cm[1];
				const phRe = new RegExp(`${varName}\\s*(?:->|\\.)\\s*placeholder\\s*=`);
				tf.hasPlaceholder = phRe.test(f.text);
				tf.line = lineOf(f.text, cm.index);
				// preceding MenuLabel within previous lines of the creation
				const before = f.text.slice(0, cm.index).split("\n");
				const prevNonEmpty = before.slice(-6).filter((l) => l.trim().length > 0);
				tf.hasPrecedingLabel = prevNonEmpty.some((l) => /createMenuLabel\s*\(/.test(l) && prevNonEmpty.indexOf(l) >= prevNonEmpty.length - 3);
			}
			void varRe;
		}
	}

	// Functional token usage counts: occurrences outside enum declarations,
	// config calls, and widget-creation lines (a control only *created*
	// but never read in process() is dead — the TRG Pulse Mode lesson).
	const tokenCounts = new Map<string, number>();
	const allTokens = new Set([...paramTokens, ...inputTokens, ...outputTokens]);
	const functionalLines = (() => {
		const kept: string[] = [];
		let inEnum = false;
		for (const l of allText.split("\n")) {
			if (/\benum\s+(ParamId|InputId|OutputId)\b/.test(l)) inEnum = true;
			if (inEnum) {
				if (l.includes("}")) inEnum = false;
				continue;
			}
			if (/addParam|addInput|addOutput|addChild|configParam|configSwitch|configButton|configInput|configOutput/.test(l)) continue;
			if (/^\s*[A-Z_][A-Z0-9_]*\s*(=[^,]*)?,?\s*$/.test(l)) continue;
			kept.push(l);
		}
		return kept.join("\n");
	})();
	for (const tok of allTokens) {
		const re = new RegExp(`\\b${tok}\\b`, "g");
		tokenCounts.set(tok, (functionalLines.match(re) ?? []).length);
	}
	// Offset-family sharing: if TOKEN_B starts with TOKEN_A and the source uses
	// TOKEN_A + ..., TOKEN_B is used through the family (e.g. SEC1_PARAM + s).
	for (const tok of allTokens) {
		for (const base of allTokens) {
			if (tok !== base && tok.startsWith(base) && functionalLines.includes(base + " +")) {
				tokenCounts.set(tok, Math.max(tokenCounts.get(tok) ?? 0, tokenCounts.get(base) ?? 0));
			}
		}
	}

	const panelSvgByFile = new Map<string, string>();
	for (const f of files) {
		const m = f.text.match(/setPanel\([\s\S]*?"((?:res\/)[^"]+\.svg)"/);
		if (m) panelSvgByFile.set(f.rel, m[1]);
	}

	const hasStatusEvidence =
		/statusText|getStatusText|ReadOnlyTextField|StatusParam|StatusQuantity/i.test(allText) ||
		params.some((p) => /status/i.test(p.name ?? ""));

	// Mouse-only handler heuristic records
	const mouseOnlyHandlers: ParsedModel["mouseOnlyHandlers"] = [];
	for (const f of files) {
		const structRe = /struct\s+([A-Za-z_]\w*)\s*:\s*[^{]*\{/g;
		let sm: RegExpExecArray | null;
		while ((sm = structRe.exec(f.text)) !== null) {
			const open = f.text.indexOf("{", sm.index);
			const block = balancedFrom(f.text, open, "{", "}");
			if (!block) continue;
			if (/onDrag\s*\(|onHover\s*\(/.test(block.inner) && /setValue\s*\(|params\s*\[/.test(block.inner)) {
				mouseOnlyHandlers.push({
					file: f.rel,
					line: lineOf(f.text, sm.index),
					structName: sm[1],
					evidence: `${sm[1]} handles drag/hover and writes parameters directly`,
				});
			}
		}
	}

	return {
		svgs: new Map(),
		panelSvgByFile,
		mode: "source",
		target,
		manifest: null,
		manifestError: null,
		widgets,
		params,
		ports,
		svg: null,
		textFields,
		paramTokens,
		tokenCounts,
		enumMacroTokens: macroTokens,
		sourceTextByFile: new Map(files.map((f) => [f.rel, f.text])),
		hasStatusEvidence,
		mouseOnlyHandlers,
		geometryUnavailableReason: null,
	};
}

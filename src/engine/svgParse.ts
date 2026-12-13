import * as fs from "node:fs";
import * as path from "node:path";
import { MM2PX } from "./evaluate.js";
import type { SvgModel, SvgText } from "./types.js";

function attr(tag: string, name: string): string | null {
	const m = tag.match(new RegExp(`${name}\\s*=\\s*"([^"]*)"`));
	return m ? m[1] : null;
}

export function parseSvgFile(filePath: string, rel: string): SvgModel | null {
	let text: string;
	try {
		text = fs.readFileSync(filePath, "utf8");
	} catch {
		return null;
	}
	const svgTag = text.match(/<svg[^>]*>/i)?.[0] ?? "";
	const viewBox = attr(svgTag, "viewBox");
	// Unit scale: mm-based SVGs (width="142.24mm", viewBox in mm) scale by MM2PX;
	// pixel SVGs (width="420", viewBox in px) scale by 1. Detected from the width attr.
	const widthAttr = attr(svgTag, "width") ?? "";
	const unitScale: number = /mm$/i.test(widthAttr.trim()) ? MM2PX : 1;
	let widthPx = 0;
	let heightPx = 0;
	if (viewBox) {
		const parts = viewBox.trim().split(/[\s,]+/).map(Number);
		if (parts.length === 4) {
			widthPx = parts[2] * unitScale;
			heightPx = parts[3] * unitScale;
		}
	}
	if (!widthPx || !heightPx) {
		const wRaw = attr(svgTag, "width");
		const hRaw = attr(svgTag, "height");
		const parseDim = (v: string | null): number => {
			if (!v) return 0;
			const num = parseFloat(v);
			if (!Number.isFinite(num)) return 0;
			return /mm$/i.test(v.trim()) ? num * MM2PX : num;
		};
		widthPx = parseDim(wRaw);
		heightPx = parseDim(hRaw);
	}
	const texts: SvgText[] = [];
	const textRe = /<text\b([^>]*)>([^<]*)<\/text>/gi;
	let m: RegExpExecArray | null;
	while ((m = textRe.exec(text)) !== null) {
		const attrs = m[1];
		const x = parseFloat(attr(attrs, "x") ?? "NaN");
		const y = parseFloat(attr(attrs, "y") ?? "NaN");
		const content = m[2].trim();
		if (Number.isFinite(x) && Number.isFinite(y) && content) {
			texts.push({ x: x * unitScale, y: y * unitScale, text: content });
		}
	}
	return { file: rel, widthPx, heightPx, texts };
}

export function findPanelSvg(rootDir: string): { file: string; rel: string } | null {
	const resDir = path.join(rootDir, "res");
	let entries: string[] = [];
	try {
		entries = fs.readdirSync(resDir);
	} catch {
		return null;
	}
	const svgs = entries.filter((e) => /\.svg$/i.test(e)).sort();
	if (svgs.length === 0) return null;
	// Prefer a file whose name matches the directory/plugin naming; else first sorted.
	return { file: path.join(resDir, svgs[0]), rel: path.join("res", svgs[0]) };
}

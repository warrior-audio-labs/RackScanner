import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { execSync } from "node:child_process";
import { listSourceFiles, parseCppModel } from "./cppParse.js";
import { findPanelSvg, parseSvgFile } from "./svgParse.js";
import type { ParsedModel } from "./types.js";

function readManifest(dir: string): { manifest: any | null; error: string | null } {
	const p = path.join(dir, "plugin.json");
	try {
		return { manifest: JSON.parse(fs.readFileSync(p, "utf8")), error: null };
	} catch (e) {
		return { manifest: null, error: `plugin.json not found or invalid in ${dir}: ${e instanceof Error ? e.message : String(e)}` };
	}
}

export function auditSourceDir(rootDir: string): ParsedModel {
	const { manifest, error } = readManifest(rootDir);
	const srcDir = fs.existsSync(path.join(rootDir, "src")) ? path.join(rootDir, "src") : rootDir;
	const files = listSourceFiles(srcDir);
	// Rebase file paths relative to the project root for reports.
	for (const f of files) f.rel = path.relative(rootDir, f.file);
	const model = parseCppModel(files, rootDir);
	model.manifest = manifest;
	model.manifestError = error;
	const svgFound = findPanelSvg(rootDir);
	model.svg = svgFound ? parseSvgFile(svgFound.file, svgFound.rel) : null;
	model.svgs = new Map();
	for (const [cppRel, svgRel] of model.panelSvgByFile) {
		const parsed = parseSvgFile(path.join(rootDir, svgRel), svgRel);
		if (parsed) model.svgs.set(cppRel, parsed);
	}
	if (model.svgs.size === 0 && model.svg) model.svgs.set("", model.svg);
	return model;
}

export function auditPackage(filePath: string): ParsedModel {
	const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "rackscanner-"));
	try {
		execSync(`zstd -dc ${quote(filePath)} | tar -xf - -C ${quote(tmp)}`, { stdio: "pipe" });
	} catch (e) {
		throw new Error(`Could not extract .vcvplugin ${filePath}: ${e instanceof Error ? e.message : String(e)}`);
	}
	const { manifest, error } = readManifest(tmp);
	const svgFound = findPanelSvg(tmp);
	const model: ParsedModel = {
		mode: "package",
		target: filePath,
		manifest,
		manifestError: error,
		widgets: [],
		params: [],
		ports: [],
		svg: svgFound ? parseSvgFile(svgFound.file, svgFound.rel) : null,
		svgs: new Map(),
		panelSvgByFile: new Map(),
		textFields: [],
		paramTokens: new Set(),
		tokenCounts: new Map(),
		enumMacroTokens: new Set(),
		sourceTextByFile: new Map(),
		hasStatusEvidence: false,
		mouseOnlyHandlers: [],
		geometryUnavailableReason:
			"Source-level rules (RS-W01 tab order, RS-W04–W08, RS-S01–S04) are unavailable in package mode; only manifest and artwork checks ran",
	};
	return model;
}

function quote(p: string): string {
	return "'" + p.replace(/'/g, "'\\''") + "'";
}

export function detectMode(target: string): "source" | "package" {
	if (/\.vcvplugin$/i.test(target)) return "package";
	return "source";
}

export function auditPath(target: string): ParsedModel {
	return detectMode(target) === "package" ? auditPackage(target) : auditSourceDir(target);
}

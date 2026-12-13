#!/usr/bin/env node
import * as fs from "node:fs";
import * as path from "node:path";
import { auditPath } from "./engine/audit.js";
import { runRules } from "./engine/rules.js";
import { buildReport, renderText, renderHtml, exitCodeFor } from "./engine/report.js";
import type { Report } from "./engine/types.js";

interface Args {
	target: string;
	format: "text" | "json" | "html";
	out: string | null;
	minSeverity: string | undefined;
}

function parseArgs(argv: string[]): Args {
	let target = "";
	let format: Args["format"] = "text";
	let out: string | null = null;
	let minSeverity: string | undefined;
	for (let i = 0; i < argv.length; i++) {
		const a = argv[i];
		if (a === "--format" && argv[i + 1]) {
			const v = argv[++i];
			if (v === "text" || v === "json" || v === "html") format = v;
			else throw new Error(`Unknown --format ${v} (expected text, json or html)`);
		} else if (a.startsWith("--format=")) {
			const v = a.slice("--format=".length) as Args["format"];
			if (v !== "text" && v !== "json" && v !== "html") throw new Error(`Unknown --format ${v}`);
			format = v;
		} else if (a === "--out" && argv[i + 1]) {
			out = argv[++i];
		} else if (a.startsWith("--out=")) {
			out = a.slice("--out=".length);
		} else if (a === "--min-severity" && argv[i + 1]) {
			minSeverity = argv[++i];
		} else if (a.startsWith("--min-severity=")) {
			minSeverity = a.slice("--min-severity=".length);
		} else if (a === "--help" || a === "-h") {
			printHelp();
			process.exit(0);
		} else if (!a.startsWith("-")) {
			target = a;
		} else {
			throw new Error(`Unknown option ${a}`);
		}
	}
	if (!target) {
		printHelp();
		throw new Error("Missing target path (plugin folder or .vcvplugin file)");
	}
	if (minSeverity && !["blocker", "warning", "suggestion"].includes(minSeverity)) {
		throw new Error(`Unknown --min-severity ${minSeverity}`);
	}
	return { target, format, out, minSeverity };
}

function printHelp(): void {
	console.log(`Rack Scanner — audit VCV Rack plugins for RackAccess accessibility

Usage:
  rack-scanner audit <path> [--format text|json|html] [--out <file>]
                   [--min-severity blocker|warning|suggestion]

  <path>            Plugin project folder (source mode) or .vcvplugin file (package mode)

Exit codes: 0 = no findings at/above the threshold, 1 = warnings, 2 = blockers`);
}

function main(): void {
	const args = parseArgs(process.argv.slice(2));
	const targetAbs = path.resolve(args.target);
	if (!fs.existsSync(targetAbs)) {
		console.error(`Target not found: ${args.target}`);
		process.exit(2);
	}
	const model = auditPath(targetAbs);
	const findings = runRules(model);
	const notes: string[] = [];
	if (model.manifestError) notes.push(model.manifestError);
	if (model.geometryUnavailableReason) notes.push(model.geometryUnavailableReason);
	if (!model.svg) notes.push("No panel SVG found under res/ — artwork rules unavailable");
	const report: Report = buildReport(args.target, model.mode, findings, notes);
	let output = "";
	if (args.format === "json") output = JSON.stringify(report, null, 2) + "\n";
	else if (args.format === "html") output = renderHtml(report);
	else output = renderText(report);
	if (args.out) fs.writeFileSync(args.out, output, "utf8");
	else process.stdout.write(output);
	process.exit(exitCodeFor(report, args.minSeverity));
}

try {
	main();
} catch (e) {
	console.error(e instanceof Error ? e.message : String(e));
	process.exit(2);
}

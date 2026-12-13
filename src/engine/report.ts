import type { Finding, Report, AuditMode } from "./types.js";

export const ESC = (s: string): string =>
	s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function buildReport(target: string, mode: AuditMode, findings: Finding[], notes: string[]): Report {
	const summary = {
		blocker: findings.filter((f) => f.severity === "blocker").length,
		warning: findings.filter((f) => f.severity === "warning").length,
		suggestion: findings.filter((f) => f.severity === "suggestion").length,
		exact: findings.filter((f) => f.certainty === "exact").length,
		heuristic: findings.filter((f) => f.certainty === "heuristic").length,
	};
	const ordered = [...findings].sort((a, b) => {
		const rank = (s: string) => (s === "blocker" ? 0 : s === "warning" ? 1 : 2);
		return rank(a.severity) - rank(b.severity) || a.file.localeCompare(b.file) || (a.line ?? 0) - (b.line ?? 0);
	});
	return {
		tool: "Rack Scanner",
		version: "1.0.0",
		target,
		mode,
		generatedAt: new Date().toISOString(),
		summary,
		notes,
		findings: ordered,
	};
}

export function exitCodeFor(report: Report, minSeverity?: string): number {
	const rank = (s: string) => (s === "blocker" ? 0 : s === "warning" ? 1 : 2);
	const threshold = minSeverity ? rank(minSeverity) : 2;
	const relevant = report.findings.filter((f) => rank(f.severity) <= threshold);
	if (relevant.some((f) => f.severity === "blocker")) return 2;
	if (relevant.some((f) => f.severity === "warning")) return 1;
	return 0;
}

export function renderText(report: Report): string {
	const lines: string[] = [];
	lines.push(`Rack Scanner audit — ${report.target} (${report.mode} mode)`);
	lines.push(
		`Findings: ${report.summary.blocker} blockers, ${report.summary.warning} warnings, ${report.summary.suggestion} suggestions (${report.summary.exact} exact, ${report.summary.heuristic} heuristic)`,
	);
	for (const n of report.notes) lines.push(`Note: ${n}`);
	if (report.findings.length === 0) lines.push("No findings. This module passes the Rack Scanner v1 rule catalogue.");
	for (const f of report.findings) {
		const loc = f.line ? `${f.file}:${f.line}` : f.file;
		lines.push("");
		lines.push(`[${f.severity.toUpperCase()} ${f.rule} · ${f.certainty}] ${loc}`);
		lines.push(`  ${f.evidence}`);
		lines.push(`  Fix: ${f.recommendation}`);
	}
	return lines.join("\n") + "\n";
}

export function renderHtml(report: Report): string {
	const groups: { sev: string; label: string }[] = [
		{ sev: "blocker", label: "Blockers" },
		{ sev: "warning", label: "Warnings" },
		{ sev: "suggestion", label: "Suggestions" },
	];
	const sections = groups
		.map((g) => {
			const items = report.findings.filter((f) => f.severity === g.sev);
			if (!items.length) return "";
			const lis = items
				.map(
					(f) =>
						`<li><strong>${ESC(f.rule)}</strong> (${ESC(f.certainty)}, ${ESC(f.file)}${f.line ? ":" + f.line : ""})<br>${ESC(f.evidence)}<br><em>Fix:</em> ${ESC(f.recommendation)}</li>`,
				)
				.join("\n");
			return `<section><h2>${g.label} (${items.length})</h2><ul>${lis}</ul></section>`;
		})
		.join("\n");
	const notes = report.notes.map((n) => `<p>Note: ${ESC(n)}</p>`).join("\n");
	return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>Rack Scanner report — ${ESC(report.target)}</title>
<style>body{font-family:system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem;line-height:1.5}li{margin:0.75rem 0}code{font-family:ui-monospace,monospace}</style></head>
<body>
<h1>Rack Scanner report</h1>
<p>Target: <code>${ESC(report.target)}</code> · Mode: ${ESC(report.mode)} · Generated: ${ESC(report.generatedAt)}</p>
<p>Summary: ${report.summary.blocker} blockers, ${report.summary.warning} warnings, ${report.summary.suggestion} suggestions
(${report.summary.exact} exact, ${report.summary.heuristic} heuristic). Tool version ${ESC(report.version)}.</p>
${notes}
${sections || "<p>No findings.</p>"}
</body>
</html>
`;
}

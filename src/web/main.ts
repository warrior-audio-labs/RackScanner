interface Finding {
	id: string;
	rule: string;
	severity: string;
	certainty: string;
	file: string;
	line?: number;
	evidence: string;
	recommendation: string;
}
interface Report {
	tool: string;
	version: string;
	target: string;
	mode: string;
	summary: { blocker: number; warning: number; suggestion: number; exact: number; heuristic: number };
	notes: string[];
	findings: Finding[];
}

const tauri = (window as any).__TAURI__ as any;
let lastReport: Report | null = null;

function el<T extends HTMLElement>(id: string): T {
	const node = document.getElementById(id);
	if (!node) throw new Error(`Missing element #${id}`);
	return node as T;
}

function esc(s: string): string {
	return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function visibleSeverities(): Set<string> {
	const out = new Set<string>();
	if ((el<HTMLInputElement>("show-blocker")).checked) out.add("blocker");
	if ((el<HTMLInputElement>("show-warning")).checked) out.add("warning");
	if ((el<HTMLInputElement>("show-suggestion")).checked) out.add("suggestion");
	return out;
}

function render(): void {
	const summary = el("summary");
	const notes = el("notes");
	const list = el("findings");
	if (!lastReport) return;
	const r = lastReport;
	summary.textContent =
		`Audit complete for ${r.target} (${r.mode} mode): ` +
		`${r.summary.blocker} blockers, ${r.summary.warning} warnings, ${r.summary.suggestion} suggestions ` +
		`(${r.summary.exact} exact findings, ${r.summary.heuristic} heuristic).`;
	notes.replaceChildren();
	for (const n of r.notes) {
		const p = document.createElement("p");
		p.textContent = `Note: ${n}`;
		notes.appendChild(p);
	}
	const wanted = visibleSeverities();
	const query = (el<HTMLInputElement>("search").value ?? "").toLowerCase();
	const shown = r.findings.filter((f) => {
		if (!wanted.has(f.severity)) return false;
		if (!query) return true;
		return `${f.rule} ${f.severity} ${f.file} ${f.evidence} ${f.recommendation}`.toLowerCase().includes(query);
	});
	list.replaceChildren();
	if (shown.length === 0) {
		const li = document.createElement("li");
		li.textContent = "No findings match the current filters.";
		list.appendChild(li);
		return;
	}
	shown.forEach((f, idx) => {
		const li = document.createElement("li");
		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = `finding-head sev-${f.severity}`;
		btn.setAttribute("aria-expanded", "false");
		const loc = f.line ? `${f.file}:${f.line}` : f.file;
		btn.textContent = `${f.severity.toUpperCase()} ${f.rule} (${f.certainty}) — ${loc}`;
		const detail = document.createElement("div");
		detail.className = "finding-detail";
		detail.hidden = true;
		detail.id = `finding-detail-${idx}`;
		btn.setAttribute("aria-controls", detail.id);
		const ev = document.createElement("p");
		ev.textContent = f.evidence;
		const rec = document.createElement("p");
		rec.textContent = `Fix: ${f.recommendation}`;
		detail.append(ev, rec);
		btn.addEventListener("click", () => {
			const open = btn.getAttribute("aria-expanded") === "true";
			btn.setAttribute("aria-expanded", open ? "false" : "true");
			detail.hidden = open;
		});
		li.append(btn, detail);
		list.appendChild(li);
	});
}

async function runAudit(target: string): Promise<void> {
	const summary = el("summary");
	if (!tauri?.core?.invoke) {
		summary.textContent =
			"Rack Scanner GUI bridge unavailable: open this page inside the Rack Scanner app, or use the rack-scanner CLI instead.";
		return;
	}
	summary.textContent = "Running audit…";
	try {
		const raw: string = await tauri.core.invoke("audit_path", { target });
		lastReport = JSON.parse(raw) as Report;
		render();
	} catch (e) {
		summary.textContent = `Audit failed: ${String(e)}`;
	}
}

function reportHtml(r: Report): string {
	const lis = r.findings
		.map(
			(f) =>
				`<li><strong>${esc(f.rule)}</strong> (${esc(f.certainty)}, ${esc(f.file)}${f.line ? ":" + f.line : ""})<br>${esc(f.evidence)}<br><em>Fix:</em> ${esc(f.recommendation)}</li>`,
		)
		.join("\n");
	return `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><title>Rack Scanner report</title><style>body{font-family:system-ui,sans-serif;max-width:60rem;margin:2rem auto;padding:0 1rem;line-height:1.5}li{margin:0.75rem 0}</style></head>\n<body>\n<h1>Rack Scanner report</h1>\n<p>Target: ${esc(r.target)} · Mode: ${esc(r.mode)}</p>\n<p>Summary: ${r.summary.blocker} blockers, ${r.summary.warning} warnings, ${r.summary.suggestion} suggestions.</p>\n<ul>\n${lis}\n</ul>\n</body>\n</html>\n`;
}

async function saveExport(filename: string, contents: string): Promise<void> {
	const summary = el("summary");
	try {
		if (tauri?.core?.invoke) {
			const path: string = await tauri.core.invoke("save_export", { filename, contents });
			summary.textContent = `Report saved to ${path}`;
			return;
		}
	} catch {
		// fall through to browser download
	}
	const blob = new Blob([contents], { type: "text/plain" });
	const url = URL.createObjectURL(blob);
	const a = document.createElement("a");
	a.href = url;
	a.download = filename;
	a.click();
	URL.revokeObjectURL(url);
	summary.textContent = `Report downloaded as ${filename}`;
}

el("audit-form").addEventListener("submit", (ev) => {
	ev.preventDefault();
	void runAudit(el<HTMLInputElement>("target-path").value.trim());
});
for (const id of ["show-blocker", "show-warning", "show-suggestion"]) {
	el(id).addEventListener("change", () => render());
}
el("search").addEventListener("input", () => render());
el("export-html").addEventListener("click", () => {
	if (lastReport) void saveExport("rack-scanner-report.html", reportHtml(lastReport));
});
el("export-json").addEventListener("click", () => {
	if (lastReport) void saveExport("rack-scanner-report.json", JSON.stringify(lastReport, null, 2));
});

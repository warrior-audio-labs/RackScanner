import type { Finding, ParsedModel, Severity, Certainty, SvgModel, WidgetRec } from "./types.js";

function finding(
	rule: string,
	severity: Severity,
	certainty: Certainty,
	file: string,
	line: number | undefined,
	evidence: string,
	recommendation: string,
): Finding {
	return { id: `${rule}-${Math.abs(hash(evidence + file)) % 100000}`, rule, severity, certainty, file, line, evidence, recommendation };
}
function hash(s: string): number {
	let h = 0;
	for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
	return h;
}

const SLUG_RE = /^[A-Za-z0-9_-]+$/;

function svgFor(model: ParsedModel, w: WidgetRec): SvgModel | null {
	return model.svgs.get(w.file) ?? model.svg ?? null;
}
function groupByFile(model: ParsedModel): Map<string, WidgetRec[]> {
	const groups = new Map<string, WidgetRec[]>();
	for (const w of model.widgets) {
		const arr = groups.get(w.file) ?? [];
		arr.push(w);
		groups.set(w.file, arr);
	}
	return groups;
}
function hasNearbyLabel(svg: SvgModel | null, w: WidgetRec): boolean {
	if (!svg || w.x === null || w.y === null) return false;
	return svg.texts.some((t) => {
		const dx = Math.abs(t.x - (w.x as number));
		const dy = t.y - (w.y as number);
		return dx <= 40 && dy >= -30 && dy <= 24;
	});
}

export function runRules(model: ParsedModel): Finding[] {
	const findings: Finding[] = [];
	const add = (f: Finding) => findings.push(f);

	// RS-B01 invalid slug (exact)
	const slug: unknown = model.manifest?.slug;
	if (typeof slug === "string" && !SLUG_RE.test(slug)) {
		add(finding("RS-B01", "blocker", "exact", "plugin.json", undefined,
			`Plugin slug "${slug}" contains spaces or invalid characters; Rack rejects a plugin whose slug contains spaces`,
			"Rename the plugin slug to letters/digits/-/_ only (no spaces) in plugin.json and the Makefile dist naming"));
	}

	const placed = model.widgets.filter((w) => w.x !== null && w.y !== null);
	const groups = groupByFile(model);

	// RS-B02 widgets outside their module's panel (exact)
	if (model.mode === "source") {
		for (const w of placed) {
			const svg = svgFor(model, w);
			if (!svg || svg.widthPx <= 0 || svg.heightPx <= 0) continue;
			const tol = 2;
			if ((w.x as number) < w.radius - tol || (w.x as number) > svg.widthPx - w.radius + tol || (w.y as number) < w.radius - tol || (w.y as number) > svg.heightPx - w.radius + tol) {
				add(finding("RS-B02", "blocker", "exact", w.file, w.line,
					`${w.idToken || w.widgetType} at (${Math.round(w.x as number)}, ${Math.round(w.y as number)}) with radius ${w.radius}px overflows panel ${Math.round(svg.widthPx)}x${Math.round(svg.heightPx)}px (${svg.file})`,
					"Move the widget fully inside the panel with margin for its knob/port radius; re-check after any layout shift"));
			}
		}
	}

	// RS-B03 overlapping widgets within the same module panel (exact)
	for (const [, arr] of groups) {
		const g = arr.filter((w) => w.x !== null && w.y !== null);
		for (let i = 0; i < g.length; i++) {
			for (let j = i + 1; j < g.length; j++) {
				const a = g[i];
				const b = g[j];
				const dist = Math.hypot((a.x as number) - (b.x as number), (a.y as number) - (b.y as number));
				if (dist < a.radius + b.radius - 2) {
					add(finding("RS-B03", "blocker", "exact", b.file, b.line,
						`${b.idToken || b.widgetType} (${Math.round(b.x as number)}, ${Math.round(b.y as number)}) overlaps ${a.idToken || a.widgetType} (${Math.round(a.x as number)}, ${Math.round(a.y as number)}): centres ${dist.toFixed(1)}px apart, radii ${a.radius}+${b.radius}px`,
						"Separate the widgets so their bodies do not overlap; re-run the bounds/overlap check after layout changes"));
				}
			}
		}
	}

	// RS-W01 creation order vs panel order, per module file (exact)
	if (model.mode === "source") {
		for (const [, arr] of groups) {
			const g = arr.filter((w) => w.x !== null && w.y !== null);
			if (g.length < 4) continue;
			const byPanel = [...g].sort((a, b) => {
				const bandA = Math.floor((a.y as number) / 15);
				const bandB = Math.floor((b.y as number) / 15);
				if (bandA !== bandB) return bandA - bandB;
				if ((a.y as number) !== (b.y as number)) return (a.y as number) - (b.y as number);
				return (a.x as number) - (b.x as number);
			});
			let divergenceAt = -1;
			for (let i = 0; i < g.length; i++) {
				if (g[i].createdIndex !== byPanel[i].createdIndex) { divergenceAt = i; break; }
			}
			if (divergenceAt >= 0) {
				const created = g[divergenceAt];
				const expected = byPanel[divergenceAt];
				add(finding("RS-W01", "warning", "exact", created.file, created.line,
					`Creation order diverges from panel order at stop ${divergenceAt + 1}: created ${created.idToken || created.widgetType} at y=${Math.round(created.y as number)} but panel order expects ${expected.idToken || expected.widgetType} at y=${Math.round(expected.y as number)} (RackAccess sorts by panel position, Rack natively by creation)`,
					"Reorder widget creation to match panel bands top-to-bottom (creation order in each band left-to-right) so native tabbing and RackAccess agree"));
			}
		}
	}

	// RS-W02 per-widget labels when coverage is generally present;
	// RS-S06 single suggestion when a panel relies on section headers only.
	if (model.mode === "source") {
		for (const [file, arr] of groups) {
			const g = arr.filter((w) => w.x !== null && w.y !== null && (w.kind === "param" || w.kind === "input" || w.kind === "output"));
			if (g.length < 4) continue;
			const svg = svgFor(model, g[0]);
			if (!svg) continue;
			const matched = g.filter((w) => hasNearbyLabel(svg, w));
			const frac = matched.length / g.length;
			if (frac < 0.2) {
				add(finding("RS-S06", "suggestion", "exact", file, g[0].line,
					`Panel ${svg.file} labels only ${matched.length}/${g.length} controls individually (section headers only); sighted collaborators must infer widget identity from position`,
					"Add per-control artwork labels near each knob/port (generated from final coordinates), or record section-header-only labelling as a deliberate house style"));
			} else {
				for (const w of g) {
					if (hasNearbyLabel(svg, w)) continue;
					add(finding("RS-W02", "warning", "exact", w.file, w.line,
						`${w.idToken || w.widgetType} at (${Math.round(w.x as number)}, ${Math.round(w.y as number)}) has no artwork label nearby`,
						"Add a short panel label for this control (above or beside it, inside the panel) matching its spoken name"));
				}
			}
		}
	}

	// RS-W03 orphan labels per SVG (heuristic)
	if (model.svg || model.svgs.size > 0) {
		const svgList = model.svgs.size > 0 ? [...model.svgs.values()] : model.svg ? [model.svg] : [];
		const seen = new Set<SvgModel>();
		for (const svg of svgList) {
			if (seen.has(svg)) continue;
			seen.add(svg);
			const fileKey = [...model.svgs.entries()].find(([, v]) => v === svg)?.[0] ?? "";
			const groupWidgets = (model.widgets ?? []).filter((w) => w.file === fileKey && w.x !== null && w.y !== null);
			const orphans = svg.texts.filter((t) => {
				if (t.text.length < 3) return false;
				return !groupWidgets.some((w) => Math.abs(t.x - (w.x as number)) <= 40 && Math.abs(t.y - (w.y as number)) <= 34);
			});
			if (orphans.length >= 4 && groupWidgets.length > 0) {
				add(finding("RS-W03", "warning", "heuristic", svg.file, undefined,
					`${orphans.length} artwork labels have no nearby widget (first: "${orphans[0].text}" at ${Math.round(orphans[0].x)},${Math.round(orphans[0].y)}) — artwork may be stale or from another module`,
					"Regenerate or audit the panel SVG against the actual widget layout; every label should correspond to a control"));
			}
		}
	}

	// SVG texts outside panel bounds (per SVG; also the package-mode geometry check)
	{
		const svgList = model.svgs.size > 0 ? [...model.svgs.values()] : model.svg ? [model.svg] : [];
		const seen = new Set<SvgModel>();
		for (const svg of svgList) {
			if (seen.has(svg) || svg.widthPx <= 0 || svg.heightPx <= 0) continue;
			seen.add(svg);
			for (const t of svg.texts) {
				if (t.x < 0 || t.x > svg.widthPx || t.y < 0 || t.y > svg.heightPx) {
					add(finding("RS-B02", "blocker", "exact", svg.file, undefined,
						`Panel label "${t.text}" at (${Math.round(t.x)}, ${Math.round(t.y)}) lies outside the ${Math.round(svg.widthPx)}x${Math.round(svg.heightPx)}px panel`,
						"Move the label inside the panel bounds in the SVG artwork"));
				}
			}
		}
	}

	// RS-W04/W05/W06 text fields
	for (const tf of model.textFields) {
		if (!tf.hasPlaceholder) {
			add(finding("RS-W04", "warning", "exact", tf.file, tf.line,
				`Text field ${tf.structName} has no placeholder assignment; RackAccess derives its Edit prompt label from the placeholder`,
				"Set placeholder text on the field describing what it renames/edits (e.g. \"Rename selected context\")"));
		}
		if (tf.hasPrecedingLabel) {
			add(finding("RS-W05", "warning", "exact", tf.file, tf.line,
				`A MenuLabel immediately precedes text field ${tf.structName}; under RackAccess labels render dimmed and are mistaken for the action itself`,
				"Remove the preceding MenuLabel and put its text into the field placeholder instead"));
		}
		if (tf.hasOnSelectKeyCommit && !tf.hasOnChange) {
			add(finding("RS-W06", "warning", "exact", tf.file, tf.line,
				`Text field ${tf.structName} commits only from Enter-key handling; RackAccess applies prompt text via setText/onChange and never synthesises Enter, so commits are silently dropped`,
				"Record pending text in onChange and commit from the widget step when the field is destroyed (deferred commit pattern), keeping Enter as an immediate path"));
		}
	}

	// RS-W07 dead controls (configured/created but never read elsewhere; heuristic)
	if (model.mode === "source") {
		for (const pr of model.params) {
			const tok = pr.idToken;
			if (!tok) continue;
			const count = model.tokenCounts.get(tok) ?? 0;
			if (count === 0) {
				add(finding("RS-W07", "warning", "heuristic", pr.file, pr.line,
					`Control ${tok} ("${pr.name ?? "?"}") is configured and created but never read elsewhere in the source (no functional references outside enum/config/widget creation)`,
					"Either wire the control into process()/menus or remove it; a dead control misleads VoiceOver users who tab to it"));
			}
		}
	}

	// RS-W08 mouse-only handlers
	for (const h of model.mouseOnlyHandlers) {
		add(finding("RS-W08", "warning", "heuristic", h.file, h.line,
			h.evidence,
			"Provide the same action via a standard param, menu item, or CV input so it is reachable without a mouse"));
	}

	// RS-S01 status field missing on sequencer-like modules
	if (model.mode === "source") {
		const allText = [...model.sourceTextByFile.values()].join("\n");
		const looksSequencer = /seq|step|tracker|arp|clock/i.test(model.target) || /End of (Cycle|Pattern)|EOC|Clock/.test(allText);
		if (looksSequencer && !model.hasStatusEvidence) {
			add(finding("RS-S01", "suggestion", "heuristic", model.params[0]?.file ?? "src", model.params[0]?.line,
				"Module looks like a sequencer but has no tabbable status field or status parameter",
				"Add a read-only status field (locked text field updated in widget step, step-within-bar wording) or a Status param so position/state is speakable"));
		}
		// RS-S02 unitless wide ranges
		for (const pr of model.params) {
			if (pr.kind !== "param") continue;
			if (pr.unit || pr.hasCustomQuantity) continue;
			if (!/(tempo|bpm|length|gate|attack|release|decay|freq|cutoff|volume|level|amount|detune|time)/i.test(pr.name ?? "")) continue;
			add(finding("RS-S02", "suggestion", "heuristic", pr.file, pr.line,
				`Parameter "${pr.name ?? pr.idToken}" has a wide unitless range and no custom display quantity; VoiceOver users will hear bare numbers`,
				"Give it a real-world unit (BPM, %, ms, semitones/cents) via config unit strings or a custom ParamQuantity display"));
		}
		// RS-S03 oversized flat panel
		const paramWidgets = model.widgets.filter((w) => w.kind === "param").length;
		const hasSelectorEvidence = /selected|selector|Selected/i.test(allText);
		if (paramWidgets > 40 && !hasSelectorEvidence) {
			add(finding("RS-S03", "suggestion", "heuristic", model.params[0]?.file ?? "src", model.params[0]?.line,
				`${paramWidgets} param widgets with no focused-editor/selector pattern detected`,
				"Consider a focused/selected-item editor (selector + synced controls) so tabbing stays navigable"));
		}
		// RS-S04 CV without effective-value display
		const hasCvInputs = model.ports.some((p) => p.kind === "input" && /CV/i.test(p.name ?? p.idToken));
		const hasCustomQty = /struct\s+\w*Quantity\s*:\s*ParamQuantity/.test(allText);
		if (hasCvInputs && !hasCustomQty) {
			add(finding("RS-S04", "suggestion", "heuristic", model.ports[0]?.file ?? "src", model.ports[0]?.line,
				"Module has CV inputs but no custom ParamQuantity subclasses; effective (knob+CV) values likely are not spoken",
				"Add display quantities that speak knob+CV combined values in real-world units where CV modifies parameters"));
		}
		// RS-S05 dead space bands per module file
		for (const [, arr] of groups) {
			const g = arr.filter((w) => w.x !== null && w.y !== null);
			if (g.length < 4) continue;
			const ys = [...new Set(g.map((w) => Math.round(w.y as number)))].sort((a, b) => a - b);
			for (let i = 1; i < ys.length; i++) {
				if (ys[i] - ys[i - 1] > 64) {
					add(finding("RS-S05", "suggestion", "exact", g[0].file, g[0].line,
						`Empty band of ${ys[i] - ys[i - 1]}px between y=${ys[i - 1]} and y=${ys[i]} with no widgets`,
						"Remove dead panel space or move controls into it; large gaps slow tabbing through the module"));
				}
			}
		}
	}

	return findings;
}

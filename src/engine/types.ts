export type Severity = "blocker" | "warning" | "suggestion";
export type Certainty = "exact" | "heuristic";
export type AuditMode = "source" | "package";

export interface Finding {
	id: string;
	rule: string;
	severity: Severity;
	certainty: Certainty;
	file: string;
	line?: number;
	evidence: string;
	recommendation: string;
}

export interface Report {
	tool: string;
	version: string;
	target: string;
	mode: AuditMode;
	generatedAt: string;
	summary: { blocker: number; warning: number; suggestion: number; exact: number; heuristic: number };
	notes: string[];
	findings: Finding[];
}

export interface WidgetRec {
	kind: "param" | "input" | "output" | "light";
	widgetType: string;
	idToken: string;
	file: string;
	line: number;
	createdIndex: number;
	x: number | null;
	y: number | null;
	xExpr: string;
	yExpr: string;
	radius: number;
}

export interface ParamRec {
	kind: "param" | "input" | "output";
	idToken: string;
	name: string | null;
	dynamicName: boolean;
	unit: string | null;
	hasCustomQuantity: boolean;
	argsText: string;
	file: string;
	line: number;
}

export interface TextFieldRec {
	file: string;
	line: number;
	structName: string;
	hasPlaceholder: boolean;
	hasPrecedingLabel: boolean;
	hasOnChange: boolean;
	hasOnSelectKeyCommit: boolean;
}

export interface SvgText {
	x: number;
	y: number;
	text: string;
}

export interface SvgModel {
	file: string;
	widthPx: number;
	heightPx: number;
	texts: SvgText[];
}

export interface ParsedModel {
	mode: AuditMode;
	target: string;
	manifest: any | null;
	manifestError: string | null;
	widgets: WidgetRec[];
	params: ParamRec[];
	ports: ParamRec[];
	svg: SvgModel | null;
	svgs: Map<string, SvgModel>;
	panelSvgByFile: Map<string, string>;
	textFields: TextFieldRec[];
	paramTokens: Set<string>;
	tokenCounts: Map<string, number>;
	enumMacroTokens: Set<string>;
	sourceTextByFile: Map<string, string>;
	hasStatusEvidence: boolean;
	mouseOnlyHandlers: { file: string; line: number; structName: string; evidence: string }[];
	geometryUnavailableReason: string | null;
}

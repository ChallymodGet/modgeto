/**
 * The tokens shown on /dev/tokens. Values are checked against
 * src/app/globals.css by tokens.test.ts, so this list can't drift from the CSS.
 */

export type ColourToken = { name: string; value: string; use: string };

const STATUS = {
  success: ["#16a34a", "#f0fdf4", "#bbf7d0", "#15803d"],
  warning: ["#d97706", "#fffbeb", "#fde68a", "#b45309"],
  danger: ["#dc2626", "#fef2f2", "#fecaca", "#b91c1c"],
  info: ["#2563eb", "#eff6ff", "#bfdbfe", "#1d4ed8"],
} as const;

/** Semantic colour tokens (docs/08 §5): what components use. */
export const semanticGroups: { title: string; tokens: ColourToken[] }[] = [
  {
    title: "Foundation",
    tokens: [
      { name: "background", value: "#f8fafc", use: "Page background" },
      { name: "surface", value: "#ffffff", use: "Cards, panels, sheets" },
      { name: "surface-subtle", value: "#f1f5f9", use: "Quiet fills" },
      { name: "surface-elevated", value: "#ffffff", use: "Menus, popovers, dialogs" },
      { name: "foreground", value: "#0f172a", use: "Primary text" },
      { name: "foreground-secondary", value: "#475569", use: "Secondary text" },
      { name: "foreground-muted", value: "#64748b", use: "Muted text, captions" },
      { name: "foreground-disabled", value: "#94a3b8", use: "Disabled text only" },
      { name: "border", value: "#e2e8f0", use: "Default border" },
      { name: "border-strong", value: "#cbd5e1", use: "Strong border, dividers" },
      { name: "border-control", value: "#7c8aa0", use: "Text-field boundary (D-037)" },
    ],
  },
  {
    title: "Brand",
    tokens: [
      { name: "primary", value: "#635bff", use: "Primary actions" },
      { name: "primary-hover", value: "#5147e5", use: "Primary hover" },
      { name: "primary-pressed", value: "#4238bf", use: "Primary pressed" },
      { name: "primary-subtle", value: "#f3f2ff", use: "Selected fills" },
      { name: "primary-foreground", value: "#ffffff", use: "Text on primary" },
      { name: "primary-text", value: "#5147e5", use: "Indigo text and links" },
      { name: "focus", value: "#635bff", use: "Focus ring" },
      { name: "secondary", value: "#06b6d4", use: "Cyan accent" },
      { name: "secondary-subtle", value: "#ecfeff", use: "Cyan fill" },
      { name: "tertiary", value: "#f97360", use: "Coral accent" },
      { name: "tertiary-subtle", value: "#fff4f1", use: "Coral fill" },
    ],
  },
  ...(Object.keys(STATUS) as (keyof typeof STATUS)[]).map((status) => {
    const [solid, subtle, border, text] = STATUS[status];
    return {
      title: status[0].toUpperCase() + status.slice(1),
      tokens: [
        { name: status, value: solid, use: "Icons and solid marks" },
        { name: `${status}-subtle`, value: subtle, use: "Status background" },
        { name: `${status}-border`, value: border, use: "Status border" },
        { name: `${status}-text`, value: text, use: "Text on the subtle fill (D-037)" },
      ],
    };
  }),
];

/** Raw brand scales (docs/08 §2–4). Reference only: components use the semantic tokens. */
export const scales: { name: string; steps: string[] }[] = [
  {
    name: "primary",
    steps: ["50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"],
  },
  { name: "secondary", steps: ["50", "100", "200", "300", "400", "500", "600", "700"] },
  { name: "tertiary", steps: ["50", "300", "400", "500", "600"] },
  {
    name: "neutral",
    steps: ["0", "25", "50", "100", "200", "300", "400", "500", "600", "700", "800", "900", "950"],
  },
];

/** Typography roles (docs/07 §11), as Tailwind utilities. */
export const typeRoles: { className: string; label: string; use: string }[] = [
  { className: "text-display", label: "Display", use: "Storefront and marketing moments" },
  { className: "text-h1", label: "Heading 1", use: "Page title" },
  { className: "text-h2", label: "Heading 2", use: "Major section" },
  { className: "text-h3", label: "Heading 3", use: "Section or card group" },
  { className: "text-h4", label: "Heading 4", use: "Card title" },
  { className: "text-body-lg", label: "Body large", use: "Lead paragraphs" },
  { className: "text-body", label: "Body", use: "Default text" },
  { className: "text-body-sm", label: "Body small", use: "Supporting text" },
  { className: "text-label", label: "Label", use: "Form labels, buttons" },
  { className: "text-caption", label: "Caption", use: "Metadata, hints" },
];

export const radii: { name: string; value: string; use: string }[] = [
  { name: "sm", value: "6px", use: "Small controls, chips inside cards" },
  { name: "md", value: "8px", use: "Inputs, buttons, selection cards" },
  { name: "lg", value: "12px", use: "Dense cards, table containers, panels" },
  { name: "xl", value: "16px", use: "Dashboard, Service, work and attention cards" },
  { name: "full", value: "9999px", use: "Status badges, nav pills, round icon buttons" },
];

export const shadows: { name: string; value: string; use: string }[] = [
  { name: "sm", value: "0 1px 2px rgba(15, 23, 42, 0.06)", use: "Subtle elevation, dropdowns" },
  { name: "md", value: "0 8px 24px rgba(15, 23, 42, 0.1)", use: "Dialogs, drawers, overlays" },
];

/** The approved spacing scale in px (docs/08 §11), on Tailwind's 4px steps. */
export const spacing = [4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80];

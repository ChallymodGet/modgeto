import { BarList, FunnelChart, TrendChart } from "@/components/ui/charts";
import { funnelSteps } from "@/features/admin/insights-model";
import { ShowcaseSection, Specimen } from "./section";

const week = [
  "Wed 4 Nov",
  "Thu 5 Nov",
  "Fri 6 Nov",
  "Sat 7 Nov",
  "Sun 8 Nov",
  "Mon 9 Nov",
  "Tue 10 Nov",
];

export function ChartsDemo() {
  return (
    <ShowcaseSection
      id="charts"
      title="Charts"
      description="SVG and HTML on the tokens (D-081). Each states its meaning in text and offers its numbers as a table; nothing relies on colour or hover."
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Specimen label="Trend" className="bg-surface-subtle">
          <TrendChart
            title="Sign-ups"
            unit="sign-ups"
            points={week.map((label, i) => ({
              label: `${label} 2026`,
              shortLabel: label.slice(4),
              value: [4, 7, 2, 5, 3, 1, 6][i],
            }))}
          />
        </Specimen>
        <Specimen label="Trend, empty" className="bg-surface-subtle">
          <TrendChart
            title="Projects started"
            unit="Projects"
            points={week.map((label) => ({ label, shortLabel: label.slice(4), value: 0 }))}
          />
        </Specimen>
        <Specimen label="Funnel">
          <FunnelChart
            label="Commercial funnel"
            steps={funnelSteps("commercial", [96, 88, 54, 49, 41, 38, 31])}
          />
        </Specimen>
        <Specimen label="Bar list">
          <BarList
            label="Creatives by Service capacity"
            valueLabel="Creatives"
            items={[
              { label: "1 Service (free)", value: 212 },
              { label: "3 Services", value: 24 },
              { label: "5 Services", value: 31 },
              { label: "10 Services", value: 9 },
            ]}
          />
        </Specimen>
      </div>
    </ShowcaseSection>
  );
}

import { PatientInfo } from '../../../types';
import { ChipInput, Field, NumberInput, Section, Segmented, StepHeader, TextInput } from './fields';
import { StepProps } from './types';

const ASA: { value: PatientInfo['asa']; label: string; description: string }[] = [
  { value: 1, label: 'I', description: 'A normal healthy patient.' },
  { value: 2, label: 'II', description: 'Mild systemic disease — e.g. controlled hypertension, smoker, BMI 30–40.' },
  { value: 3, label: 'III', description: 'Severe systemic disease — e.g. poorly controlled diabetes, COPD, BMI ≥ 40.' },
  { value: 4, label: 'IV', description: 'Severe systemic disease that is a constant threat to life — e.g. recent MI, sepsis.' },
  { value: 5, label: 'V', description: 'Moribund; not expected to survive without the operation.' },
];

const ALLERGY_SUGGESTIONS = ['NKDA', 'Penicillin', 'Cephalosporins', 'Latex', 'Sulfa', 'Morphine', 'Egg / soy', 'Chlorhexidine'];

function bmiBand(bmi: number) {
  if (bmi < 18.5) return { label: 'Underweight', color: '#F5B83D' };
  if (bmi < 25) return { label: 'Normal', color: '#2FE08A' };
  if (bmi < 30) return { label: 'Overweight', color: '#9DB8B4' };
  if (bmi < 40) return { label: 'Obese', color: '#F5B83D' };
  return { label: 'Morbidly obese', color: '#FF5A66' };
}

export default function PatientStep({ draft, setDraft, showErrors }: StepProps) {
  const p = draft.patientInfo;
  const set = (patch: Partial<PatientInfo>) => setDraft((d) => ({ ...d, patientInfo: { ...d.patientInfo, ...patch } }));
  const bmi = p.height > 0 ? p.weight / (p.height / 100) ** 2 : 0;
  const band = bmi > 0 ? bmiBand(bmi) : null;
  const asa = ASA.find((a) => a.value === p.asa) ?? ASA[1];

  const ageErr = showErrors && !(p.age > 0 && p.age <= 120) ? '1–120 years' : null;
  const wtErr = showErrors && !(p.weight > 0 && p.weight <= 300) ? '1–300 kg' : null;
  const htErr = showErrors && !(p.height > 0 && p.height <= 250) ? '1–250 cm' : null;

  return (
    <>
      <StepHeader
        eyebrow="Step 2 · Patient"
        title="Who is on the table?"
        description="Shown on the case card and logged when the case starts. Weight also drives the dose suggestions on the timeline."
      />

      <Section title="Identity & procedure">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Patient name" htmlFor="sb-pname" hint="Leave blank to show “Patient”.">
            <TextInput id="sb-pname" value={p.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. James Harlow" />
          </Field>
          <Field label="Planned procedure" htmlFor="sb-proc">
            <TextInput id="sb-proc" value={p.procedure} onChange={(e) => set({ procedure: e.target.value })} placeholder="e.g. Laparoscopic cholecystectomy" />
          </Field>
        </div>
      </Section>

      <Section title="Body habitus">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Field label="Age" htmlFor="sb-age" error={ageErr}>
            <NumberInput id="sb-age" value={p.age} min={1} max={120} unit="yrs" invalid={!!ageErr} onChange={(v) => set({ age: Math.round(v) })} />
          </Field>
          <Field label="Weight" htmlFor="sb-wt" error={wtErr}>
            <NumberInput id="sb-wt" value={p.weight} min={1} max={300} step={0.5} unit="kg" invalid={!!wtErr} onChange={(v) => set({ weight: v })} />
          </Field>
          <Field label="Height" htmlFor="sb-ht" error={htErr}>
            <NumberInput id="sb-ht" value={p.height} min={1} max={250} unit="cm" invalid={!!htErr} onChange={(v) => set({ height: Math.round(v) })} />
          </Field>
          <Field label="BMI">
            <div className="flex h-[38px] items-center gap-2 rounded-md border border-[rgba(148,196,189,0.12)] px-3">
              <span className="font-mono text-sm tabular-nums text-[#E8F2F0]">{bmi > 0 ? bmi.toFixed(1) : '—'}</span>
              {band && <span className="text-[11px]" style={{ color: band.color }}>{band.label}</span>}
            </div>
          </Field>
        </div>
      </Section>

      <Section title="ASA physical status">
        <Segmented
          ariaLabel="ASA physical status"
          full
          value={p.asa}
          onChange={(v) => set({ asa: v })}
          options={ASA.map((a) => ({ value: a.value, label: `ASA ${a.label}`, title: a.description }))}
        />
        <p className="mt-2 text-xs text-[#7E9A96]">
          <span className="font-mono text-[#9DB8B4]">ASA {asa.label}</span> — {asa.description}
        </p>
      </Section>

      <Section title="Allergies" description="Press Enter after each one. Choosing NKDA clears the rest.">
        <ChipInput
          id="sb-allergies"
          values={p.allergies}
          onChange={(allergies) => set({ allergies })}
          placeholder="Type an allergy…"
          suggestions={ALLERGY_SUGGESTIONS}
          exclusive={['NKDA']}
        />
      </Section>
    </>
  );
}

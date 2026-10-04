import { ScenarioDraft } from '../../../data/scenarioAuthoring';

export type DraftUpdater = (fn: (d: ScenarioDraft) => ScenarioDraft) => void;

export interface StepProps {
  draft: ScenarioDraft;
  setDraft: DraftUpdater;
  /** Field-level errors appear once the author leaves a step or tries to save. */
  showErrors: boolean;
}

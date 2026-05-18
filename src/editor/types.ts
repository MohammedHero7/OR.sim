export type ElementId = string;

export type DynamicKind = 'image' | 'text' | 'button' | 'panel' | 'monitor-widget';

export interface OverridePatch {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  rotation?: number;
  text?: string;
  src?: string;
  color?: string;
  background?: string;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: number | string;
  hidden?: boolean;
  locked?: boolean;
  zIndex?: number;
}

export interface Override {
  id: ElementId;
  patch: OverridePatch;
  version: number;
}

export interface DynamicElement {
  id: ElementId;
  kind: DynamicKind;
  props: Record<string, unknown> & OverridePatch & {
    label?: string;
    onClickAction?: string;
    src?: string;
  };
  zIndex: number;
}

export interface Asset {
  id: string;
  name: string;
  url: string;
  mime?: string;
  width?: number;
  height?: number;
}

export interface LockEntry {
  id: ElementId;
  holder: string;
}

export interface HistoryEntry {
  id: ElementId;
  before: OverridePatch;
  after: OverridePatch;
}

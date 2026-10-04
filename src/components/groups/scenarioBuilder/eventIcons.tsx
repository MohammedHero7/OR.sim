import { Activity, GitBranch, Syringe, Wind } from 'lucide-react';
import { ScriptedEventType } from '../../../types';

export function EventIcon({ type, size = 14 }: { type: ScriptedEventType; size?: number }) {
  switch (type) {
    case 'medication':
      return <Syringe size={size} />;
    case 'airway':
      return <Wind size={size} />;
    case 'timed_state_change':
      return <Activity size={size} />;
    case 'trigger':
      return <GitBranch size={size} />;
  }
}

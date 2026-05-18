
import React, { useState } from 'react';
import { X, ChevronUp, ChevronDown } from 'lucide-react';

interface LimitSetterProps {
  label: string;
  low: number;
  high: number;
  onClose: () => void;
  onSave: (low: number, high: number) => void;
  min?: number;
  max?: number;
  step?: number;
  noHigh?: boolean;
}

export default function LimitSetter({
  label, low: initialLow, high: initialHigh, onClose, onSave, min = 0, max = 300, step = 1, noHigh = false
}: LimitSetterProps) {
  const [low, setLow] = useState(initialLow);
  const [high, setHigh] = useState(initialHigh);

  return (
    <div className="absolute inset-0 z-[1000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-gray-900 border border-gray-700 rounded-xl shadow-2xl w-full max-w-xs overflow-hidden">
        <div className="flex items-center justify-between p-4 border-b border-gray-800">
          <h3 className="text-white font-bold uppercase tracking-widest text-sm">Set Limits: {label}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-8">
          {/* High Limit */}
          {!noHigh && (
            <div className="space-y-3">
              <div className="flex justify-between text-xs text-red-400 font-bold tracking-wider">
                <span>HIGH LIMIT</span>
                <span>{high}</span>
              </div>
              <div className="flex items-center gap-4">
                <button 
                  onClick={() => setHigh(h => Math.max(low + step, h - step))}
                  className="flex-1 h-12 bg-gray-800 rounded-lg flex items-center justify-center hover:bg-gray-700 text-white"
                >
                  <ChevronDown size={24} />
                </button>
                <button 
                  onClick={() => setHigh(h => Math.min(max, h + step))}
                  className="flex-1 h-12 bg-gray-800 rounded-lg flex items-center justify-center hover:bg-gray-700 text-white"
                >
                  <ChevronUp size={24} />
                </button>
              </div>
            </div>
          )}

          {/* Low Limit */}
          <div className="space-y-3">
            <div className="flex justify-between text-xs text-cyan-400 font-bold tracking-wider">
              <span>LOW LIMIT</span>
              <span>{low}</span>
            </div>
            <div className="flex items-center gap-4">
              <button 
                onClick={() => setLow(l => Math.max(min, l - step))}
                className="flex-1 h-12 bg-gray-800 rounded-lg flex items-center justify-center hover:bg-gray-700 text-white"
              >
                <ChevronDown size={24} />
              </button>
              <button 
                onClick={() => setLow(l => Math.min(!noHigh ? high - step : max, l + step))}
                className="flex-1 h-12 bg-gray-800 rounded-lg flex items-center justify-center hover:bg-gray-700 text-white"
              >
                <ChevronUp size={24} />
              </button>
            </div>
          </div>
        </div>

        <div className="p-4 bg-gray-950/50 flex gap-2">
          <button 
            onClick={onClose}
            className="flex-1 py-3 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded-lg transition-colors text-sm font-bold"
          >
            CANCEL
          </button>
          <button 
            onClick={() => {
              onSave(low, high);
              onClose();
            }}
            className="flex-1 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-lg transition-colors text-sm font-bold shadow-lg shadow-blue-900/20"
          >
            CONFIRM
          </button>
        </div>
      </div>
    </div>
  );
}

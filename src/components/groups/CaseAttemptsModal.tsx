import React, { useState, useEffect } from 'react';
import { X, ChevronDown } from 'lucide-react';
import { CaseAttempt } from '../../types';
import { listCaseAttempts } from '../../lib/caseAttempts';

interface CaseAttemptsModalProps {
  groupId: string;
  caseId: string;
  onClose: () => void;
}

export default function CaseAttemptsModal({ groupId, caseId, onClose }: CaseAttemptsModalProps) {
  const [attempts, setAttempts] = useState<CaseAttempt[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  useEffect(() => {
    const loadAttempts = async () => {
      try {
        const data = await listCaseAttempts(groupId, caseId);
        setAttempts(data);
      } catch (error) {
        console.error('Failed to load attempts:', error);
      } finally {
        setLoading(false);
      }
    };

    loadAttempts();
  }, [groupId, caseId]);

  const formatDate = (isoString: string) => {
    const date = new Date(isoString);
    return date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}m ${secs}s`;
  };

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-lg max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200 flex-shrink-0">
          <h2 className="text-xl font-bold">Case Attempts</h2>
          <button onClick={onClose} className="text-gray-500 hover:text-gray-700">
            <X size={24} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-gray-500">Loading attempts...</p>
            </div>
          ) : attempts.length === 0 ? (
            <div className="flex items-center justify-center h-full">
              <p className="text-gray-500">No attempts yet. Students will appear here after completing this case.</p>
            </div>
          ) : (
            <table className="w-full">
              <thead className="sticky top-0 bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left px-6 py-3 text-sm font-semibold text-gray-700">Student</th>
                  <th className="text-center px-6 py-3 text-sm font-semibold text-gray-700">Score</th>
                  <th className="text-center px-6 py-3 text-sm font-semibold text-gray-700">Status</th>
                  <th className="text-center px-6 py-3 text-sm font-semibold text-gray-700">Time</th>
                  <th className="text-left px-6 py-3 text-sm font-semibold text-gray-700">Completed</th>
                  <th className="w-12"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {attempts.map((attempt) => (
                  <React.Fragment key={attempt.id}>
                    <tr
                      className="hover:bg-gray-50 cursor-pointer"
                      onClick={() =>
                        setExpandedId(expandedId === attempt.id ? null : attempt.id)
                      }
                    >
                      <td className="px-6 py-4 text-sm font-medium text-gray-900">
                        {attempt.displayName}
                      </td>
                      <td className="px-6 py-4 text-center text-sm font-semibold text-gray-900">
                        {attempt.score}
                      </td>
                      <td className="px-6 py-4 text-center text-sm">
                        <span
                          className={`inline-block px-3 py-1 rounded-full text-xs font-semibold ${
                            attempt.success
                              ? 'bg-green-100 text-green-800'
                              : 'bg-red-100 text-red-800'
                          }`}
                        >
                          {attempt.success ? 'Pass' : 'Fail'}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center text-sm text-gray-600">
                        {formatTime(attempt.elapsedSeconds)}
                      </td>
                      <td className="px-6 py-4 text-left text-sm text-gray-600">
                        {formatDate(attempt.completedAt)}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <ChevronDown
                          size={16}
                          className={`text-gray-400 transition-transform ${
                            expandedId === attempt.id ? 'rotate-180' : ''
                          }`}
                        />
                      </td>
                    </tr>

                    {/* Expanded Log Row */}
                    {expandedId === attempt.id && (
                      <tr className="bg-gray-50">
                        <td colSpan={6} className="px-6 py-4">
                          <div className="space-y-2">
                            <h4 className="text-sm font-semibold text-gray-700 mb-3">
                              Action Timeline
                            </h4>
                            <div className="space-y-2 max-h-64 overflow-y-auto">
                              {attempt.actionLogs.length === 0 ? (
                                <p className="text-xs text-gray-500">No actions recorded</p>
                              ) : (
                                attempt.actionLogs.map((log, idx) => (
                                  <div
                                    key={idx}
                                    className="flex gap-4 text-xs border-l-2 border-blue-200 pl-3 py-2"
                                  >
                                    <div className="text-gray-600 font-mono min-w-max">
                                      {log.elapsedSeconds}s
                                    </div>
                                    <div>
                                      <div className="font-semibold text-gray-800">
                                        {log.description}
                                      </div>
                                      {log.details && (
                                        <div className="text-gray-600 mt-1">
                                          {Object.entries(log.details)
                                            .map(([k, v]) => `${k}: ${v}`)
                                            .join(', ')}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                ))
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4 border-t border-gray-200 flex-shrink-0 bg-gray-50">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 font-medium"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

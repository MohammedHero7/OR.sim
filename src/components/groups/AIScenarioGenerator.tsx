import { useState, useRef, useEffect } from 'react';
import { Send, Loader, X, Brain } from 'lucide-react';
import { generateScenarioWithAI } from '../../lib/aiScenarioGenerator';
import { saveCustomScenario } from '../../lib/customScenarios';
import { useAuth } from '../../auth/AuthContext';
import { CustomScenario } from '../../types';

interface AIScenarioGeneratorProps {
  groupId: string;
  onScenarioGenerated?: (scenario: CustomScenario) => void;
  onClose: () => void;
}

export default function AIScenarioGenerator({ groupId, onScenarioGenerated, onClose }: AIScenarioGeneratorProps) {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'ai'; content: string }>>([
    { role: 'ai', content: 'Hi! I\'m your AI Anesthesia Scenario Assistant. Describe the medical scenario you want to create, and I\'ll generate a detailed case for your training group. What scenario would you like?' }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [scenarioCount, setScenarioCount] = useState(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSendMessage = async () => {
    if (!input.trim() || loading || !user || scenarioCount >= 5) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setLoading(true);

    try {
      const scenario = await generateScenarioWithAI(userMessage, user.id, groupId);

      if (scenario) {
        // Save the scenario
        await saveCustomScenario(scenario);

        const successMessage = `✓ Scenario "${scenario.name}" created successfully! (${scenarioCount + 1}/5 per session)`;
        setMessages(prev => [...prev, { role: 'ai', content: successMessage }]);
        setScenarioCount(prev => prev + 1);

        if (onScenarioGenerated) {
          onScenarioGenerated(scenario);
        }

        // Auto-suggest next action
        if (scenarioCount + 1 < 5) {
          setTimeout(() => {
            setMessages(prev => [...prev, {
              role: 'ai',
              content: `Great! You can create ${5 - scenarioCount - 1} more scenarios this session. What\'s the next scenario you\'d like?`
            }]);
          }, 800);
        } else {
          setTimeout(() => {
            setMessages(prev => [...prev, {
              role: 'ai',
              content: 'You\'ve reached the limit of 5 scenarios per session. Refresh to create more!'
            }]);
          }, 800);
        }
      } else {
        setMessages(prev => [...prev, { role: 'ai', content: 'Sorry, I couldn\'t generate that scenario. Could you provide more details?' }]);
      }
    } catch (error) {
      console.error('Error generating scenario:', error);
      setMessages(prev => [...prev, { role: 'ai', content: 'Oops! There was an error. Please try again.' }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-gradient-to-br from-slate-800/95 to-slate-900/95 rounded-xl w-full max-w-2xl h-[600px] flex flex-col shadow-2xl border border-white/20">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center">
              <Brain size={18} className="text-white" />
            </div>
            <div>
              <h2 className="text-white font-bold">AI Scenario Generator</h2>
              <p className="text-xs text-slate-400">{scenarioCount}/5 created this session</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200 transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.map((msg, i) => (
            <div
              key={i}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-xs px-4 py-2.5 rounded-lg ${
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'bg-white/10 text-slate-200 border border-white/20'
                }`}
              >
                <p className="text-sm leading-relaxed">{msg.content}</p>
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex justify-start">
              <div className="bg-white/10 text-slate-200 border border-white/20 px-4 py-2.5 rounded-lg flex items-center gap-2">
                <Loader size={16} className="animate-spin text-blue-400" />
                <span className="text-sm">Generating scenario...</span>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input */}
        <div className="border-t border-white/10 p-4 bg-slate-900/50">
          {scenarioCount < 5 ? (
            <div className="flex gap-2">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                placeholder="Describe the scenario you want to create..."
                className="flex-1 px-4 py-2.5 bg-white/10 border border-white/20 rounded-lg text-white placeholder-slate-400 focus:outline-none focus:border-blue-400/50 focus:bg-white/15 transition-colors"
                disabled={loading}
              />
              <button
                onClick={handleSendMessage}
                disabled={loading || !input.trim()}
                className="px-4 py-2.5 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-400 hover:to-blue-500 text-white rounded-lg font-semibold disabled:opacity-50 transition-all flex items-center gap-2"
              >
                {loading ? <Loader size={16} className="animate-spin" /> : <Send size={16} />}
              </button>
            </div>
          ) : (
            <p className="text-center text-sm text-slate-400">Session limit reached. Refresh the page to generate more.</p>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useState, useRef, useEffect } from 'react';
import { generateMechanicResponse } from '../services/geminiService';
import { CopilotMessage } from '../types';

interface MechanicCopilotProps {
  isOpen: boolean;
  onClose: () => void;
}

const MechanicCopilot: React.FC<MechanicCopilotProps> = ({ isOpen, onClose }) => {
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<CopilotMessage[]>([
    { role: 'model', text: 'Olá! Sou seu Mecânico Titan. Precisa do código ESP32 ou ajuda com a fiação?' }
  ]);
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isOpen]);

  const handleSend = async () => {
    if (!input.trim()) return;

    const userMsg: CopilotMessage = { role: 'user', text: input };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    const response = await generateMechanicResponse(input);
    
    setMessages(prev => [...prev, { role: 'model', text: response }]);
    setIsLoading(false);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
      <div className="bg-titan-800 border border-titan-700 rounded-xl w-full max-w-2xl h-[80vh] flex flex-col shadow-2xl overflow-hidden">
        
        {/* Header */}
        <div className="bg-titan-900 p-4 border-b border-titan-700 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 bg-titan-glow rounded-full animate-pulse" />
            <h2 className="text-white font-bold text-lg">Mecânico IA</h2>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-white transition-colors">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Chat Area */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-titan-900/50">
          {messages.map((msg, idx) => (
            <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div 
                className={`max-w-[85%] rounded-lg p-3 text-sm whitespace-pre-wrap ${
                  msg.role === 'user' 
                    ? 'bg-titan-accent text-titan-900 font-medium' 
                    : 'bg-titan-700 text-gray-100 border border-titan-600'
                }`}
              >
                {msg.text}
              </div>
            </div>
          ))}
          {isLoading && (
            <div className="flex justify-start">
              <div className="bg-titan-700 text-gray-400 rounded-lg p-3 text-sm italic">
                Analisando solicitação...
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Area */}
        <div className="p-4 bg-titan-800 border-t border-titan-700 flex gap-2">
          <input
            type="text"
            className="flex-1 bg-titan-900 text-white border border-titan-600 rounded-lg px-4 py-2 focus:outline-none focus:border-titan-glow transition-colors"
            placeholder="Pergunte sobre pinagem ESP32, código ou BLE..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
          />
          <button 
            onClick={handleSend}
            disabled={isLoading}
            className="bg-titan-glow hover:bg-sky-400 text-titan-900 font-bold px-4 py-2 rounded-lg transition-colors disabled:opacity-50"
          >
            Enviar
          </button>
        </div>
      </div>
    </div>
  );
};

export default MechanicCopilot;
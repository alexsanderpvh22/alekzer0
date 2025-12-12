import React from 'react';
import { LightState } from '../types';

interface LightsPanelProps {
  lightState: LightState;
  onToggle: (type: keyof LightState) => void;
  blinkVisible: boolean;
}

const LightsPanel: React.FC<LightsPanelProps> = ({ lightState, onToggle, blinkVisible }) => {
  
  // Helper to determine button style based on active state and blinking logic
  const getButtonStyle = (isActive: boolean, isOn: boolean, colorClass: string) => {
    return `
      relative flex items-center justify-center w-14 h-12 md:w-16 md:h-14 rounded-lg border 
      transition-all duration-75 active:scale-95 touch-manipulation
      ${isActive && isOn
        ? `${colorClass} border-transparent shadow-[0_0_15px_rgba(255,255,255,0.3)] text-white` 
        : 'bg-titan-800 border-titan-700 text-titan-500 hover:text-titan-400 hover:border-titan-600'}
    `;
  };

  // Logic: 
  // If the switch is 'active' (toggle is ON), we modulate the visibility with 'blinkVisible'.
  // If blinkVisible is TRUE, the light is BRIGHT.
  // If blinkVisible is FALSE, the light is DARK (off), even if the switch is active.
  
  const isLeftLit = (lightState.leftTurn || lightState.hazard) && blinkVisible;
  const isRightLit = (lightState.rightTurn || lightState.hazard) && blinkVisible;
  const isHazardLit = lightState.hazard && blinkVisible;
  const isHeadlightsLit = lightState.headlights; // Headlights don't blink

  return (
    <div className="flex items-center gap-3 p-2 bg-titan-900/80 backdrop-blur-sm rounded-xl border border-titan-700 shadow-xl">
      
      {/* Left Turn */}
      <button 
        onClick={() => onToggle('leftTurn')}
        className={getButtonStyle(lightState.leftTurn || lightState.hazard, isLeftLit, 'bg-titan-accent text-titan-900')}
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
        </svg>
      </button>

      {/* Hazard (Emergency) */}
      <button 
        onClick={() => onToggle('hazard')}
        className={getButtonStyle(lightState.hazard, isHazardLit, 'bg-titan-danger')}
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
      </button>

      {/* Headlights (Static) */}
      <button 
        onClick={() => onToggle('headlights')}
        className={getButtonStyle(lightState.headlights, isHeadlightsLit, 'bg-titan-glow')}
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
        </svg>
        {lightState.headlights && (
             <div className="absolute inset-0 bg-titan-glow/20 blur-md rounded-lg pointer-events-none"></div>
        )}
      </button>

      {/* Right Turn */}
      <button 
        onClick={() => onToggle('rightTurn')}
        className={getButtonStyle(lightState.rightTurn || lightState.hazard, isRightLit, 'bg-titan-accent text-titan-900')}
      >
        <svg xmlns="http://www.w3.org/2000/svg" className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
           <path strokeLinecap="round" strokeLinejoin="round" d="M14 5l7 7m0 0l-7 7m7-7H3" />
        </svg>
      </button>
    </div>
  );
};

export default LightsPanel;
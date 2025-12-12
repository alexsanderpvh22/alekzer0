import React from 'react';
import { Gear } from '../types';

interface GearboxSelectorProps {
  currentGear: Gear;
  onChange: (gear: Gear) => void;
}

const GearboxSelector: React.FC<GearboxSelectorProps> = ({ currentGear, onChange }) => {
  const gears: { id: Gear; label: string; color: string }[] = [
    { id: 'P', label: 'PARAR', color: 'bg-blue-500' },
    { id: 'R', label: 'RÉ', color: 'bg-titan-danger' },
    { id: 'N', label: 'NEUTRO', color: 'bg-gray-500' },
    { id: 'D', label: 'ANDAR', color: 'bg-green-500' },
  ];

  return (
    <div className="flex flex-col items-center justify-end h-full pb-4">
      {/* Visual Housing */}
      <div className="bg-titan-800 p-1.5 rounded-xl border border-titan-700 shadow-xl w-64 md:w-80">
        <div className="flex justify-between items-center relative">
          
          {/* Active Gear Indicator Background */}
          {/* We calculate position based on index */}
          <div 
            className={`absolute top-0 bottom-0 rounded-lg transition-all duration-300 ease-out opacity-20 ${
                currentGear === 'P' ? 'left-0 w-1/4 bg-blue-500' :
                currentGear === 'R' ? 'left-[25%] w-1/4 bg-titan-danger' :
                currentGear === 'N' ? 'left-[50%] w-1/4 bg-gray-500' :
                'left-[75%] w-1/4 bg-green-500'
            }`}
          />

          {gears.map((gear) => {
            const isActive = currentGear === gear.id;
            return (
              <button
                key={gear.id}
                onClick={() => onChange(gear.id)}
                className={`
                  relative z-10 w-full py-3 md:py-4 rounded-lg font-black text-sm md:text-base tracking-widest transition-all duration-200
                  ${isActive ? 'text-white scale-105 shadow-lg' : 'text-titan-600 hover:text-titan-400'}
                  ${isActive ? gear.color : ''}
                `}
              >
                {gear.id}
                {isActive && (
                    <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-1 h-1 bg-white rounded-full block opacity-50"></span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      
      {/* Description Text */}
      <div className="mt-2 text-[10px] md:text-xs font-mono text-titan-500 uppercase tracking-widest">
        {currentGear === 'P' && "Modo Precisão (20%)"}
        {currentGear === 'R' && "Modo Ré (50%)"}
        {currentGear === 'N' && "Motor Desengatado"}
        {currentGear === 'D' && "Potência Total (Gradual)"}
      </div>
    </div>
  );
};

export default GearboxSelector;
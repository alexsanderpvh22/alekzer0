import React, { useRef, useState, useCallback } from 'react';

interface ThrottleControlProps {
  value: number; // 0 to 100
  onChange: (val: number) => void;
  onRelease: () => void;
}

const ThrottleControl: React.FC<ThrottleControlProps> = ({ value, onChange, onRelease }) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const calculateThrottle = useCallback((clientY: number) => {
    if (!trackRef.current) return 0;
    const rect = trackRef.current.getBoundingClientRect();
    const height = rect.height;
    const relativeY = clientY - rect.top;
    
    // 0 is top, height is bottom in DOM coords.
    // We want Bottom = 0, Top = 100.
    
    let normalized = relativeY / height;
    normalized = Math.max(0, Math.min(1, normalized));
    
    // Invert: 1 (bottom) should be 0, 0 (top) should be 100
    const rawVal = (1 - normalized) * 100;
    
    return Math.round(rawVal);
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    onChange(calculateThrottle(e.clientY));
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    onChange(calculateThrottle(e.clientY));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
    onRelease();
  };

  return (
    // Default: h-48 (192px) w-16. md:h-80 md:w-32.
    <div className="relative h-48 w-16 md:h-80 md:w-24 sm:w-32 flex flex-col items-center justify-center select-none touch-none">
      
      {/* Labels */}
      <div className="absolute -top-6 md:-top-8 text-titan-accent font-bold tracking-wider text-[10px] md:text-xs">MAX</div>
      <div className="absolute -bottom-6 md:-bottom-8 text-gray-500 font-bold tracking-wider text-[10px] md:text-xs">IDLE</div>

      {/* Track Background */}
      <div 
        ref={trackRef}
        className="relative h-full w-3 md:w-4 bg-titan-800 rounded-t-full rounded-b-lg overflow-visible flex justify-center cursor-ns-resize touch-none border border-titan-700"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        {/* Fill Bar - Gas style (Bottom up) */}
        <div 
            className="absolute bottom-0 w-full rounded-t-full rounded-b-lg transition-all duration-75 ease-out bg-gradient-to-t from-titan-accent/20 to-titan-accent"
            style={{
                height: `${value}%`,
            }}
        />

        {/* Pedal Visual */}
        <div 
          className="absolute left-1/2 -translate-x-1/2 w-12 h-16 md:w-16 md:h-24 bg-titan-700 border-2 border-titan-500 rounded-md shadow-lg flex flex-col items-center justify-between p-2 z-20 transition-transform duration-75"
          style={{ 
            bottom: `${value}%`, 
            transform: 'translate(-50%, 50%)' // Center the pedal on the value point
          }}
        >
            {/* Grip lines on pedal */}
            <div className="w-full h-[2px] bg-titan-800 shadow-sm" />
            <div className="w-full h-[2px] bg-titan-800 shadow-sm" />
            <div className="w-full h-[2px] bg-titan-800 shadow-sm" />
            <div className="w-full h-[2px] bg-titan-800 shadow-sm" />
        </div>
      </div>

       {/* Readout */}
       <div className="absolute top-1/2 -right-8 md:-right-16 -translate-y-1/2 font-mono text-sm md:text-xl font-bold w-12 text-right text-titan-accent">
         {value}
      </div>
    </div>
  );
};

export default ThrottleControl;
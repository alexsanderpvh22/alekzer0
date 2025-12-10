import React, { useRef, useEffect, useState, useCallback } from 'react';

interface SteeringWheelProps {
  value: number; // -90 to 90
  onChange: (val: number) => void;
  onRelease: () => void;
}

const SteeringWheel: React.FC<SteeringWheelProps> = ({ value, onChange, onRelease }) => {
  const wheelRef = useRef<HTMLDivElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const calculateAngle = useCallback((clientX: number, clientY: number) => {
    if (!wheelRef.current) return 0;
    const rect = wheelRef.current.getBoundingClientRect();
    const centerX = rect.left + rect.width / 2;
    const centerY = rect.top + rect.height / 2;
    
    const x = clientX - centerX;
    const y = clientY - centerY;
    
    // Calculate angle in radians, then convert to degrees
    let angleRad = Math.atan2(y, x);
    let angleDeg = angleRad * (180 / Math.PI);
    
    // Rotate 90 degrees to make "up" 0
    angleDeg += 90;
    
    // Normalize logic
    if (angleDeg > 180) angleDeg -= 360;
    
    // Clamp to -90 (left) to 90 (right)
    return Math.max(-90, Math.min(90, angleDeg));
  }, []);

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
    const newAngle = calculateAngle(e.clientX, e.clientY);
    onChange(newAngle);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!isDragging) return;
    const newAngle = calculateAngle(e.clientX, e.clientY);
    onChange(newAngle);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDragging(false);
    e.currentTarget.releasePointerCapture(e.pointerId);
    onRelease();
  };

  return (
    // Default: w-40 h-40 (160px) for mobile landscape. md:w-64 md:h-64 (256px) for larger screens.
    <div className="relative w-40 h-40 md:w-64 md:h-64 select-none touch-none">
      {/* Glow Effect */}
      <div 
        className={`absolute inset-0 rounded-full blur-xl transition-opacity duration-300 ${isDragging ? 'opacity-40 bg-titan-glow' : 'opacity-10 bg-titan-accent'}`} 
      />
      
      {/* The Wheel */}
      <div
        ref={wheelRef}
        className="relative w-full h-full rounded-full border-4 md:border-8 border-titan-700 bg-titan-800 shadow-2xl flex items-center justify-center cursor-grab active:cursor-grabbing transition-transform duration-75 ease-linear"
        style={{ transform: `rotate(${value}deg)` }}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp} // Safety catch
      >
        {/* Rim Texture */}
        <div className="absolute inset-2 rounded-full border-2 border-dashed border-titan-700 opacity-50 pointer-events-none" />
        
        {/* Center Hub */}
        <div className="absolute w-12 h-12 md:w-20 md:h-20 bg-titan-900 rounded-full border-2 md:border-4 border-titan-700 z-20 flex items-center justify-center shadow-inner">
             <div className="text-titan-accent font-black text-[15px] md:text-xs">BW</div>
        </div>

        {/* Spokes */}
        <div className="absolute w-3 md:w-4 h-full bg-titan-700 z-10 rounded-sm" />
        <div className="absolute w-full h-3 md:h-4 bg-titan-700 z-10 rounded-sm" />

        {/* Top Marker */}
        <div className="absolute top-0 w-4 md:w-6 h-6 md:h-8 bg-titan-accent z-30 rounded-b-lg shadow-[0_0_10px_rgba(245,158,11,0.8)]" />
      </div>
      
      {/* Readout */}
      <div className="absolute -bottom-8 md:-bottom-12 left-1/2 -translate-x-1/2 text-titan-glow font-mono text-sm md:text-lg font-bold">
        {Math.round(value)}°
      </div>
    </div>
  );
};

export default SteeringWheel;
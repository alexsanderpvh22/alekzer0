import React from 'react';

interface DigitalDashboardProps {
  volts: number;
  speed: number;
  rpm: number;
  temp: number | null;
}

const SegmentedGauge: React.FC<{
  value: number;
  max: number;
  label: string;
  unit?: string;
  color: string;
}> = ({ value, max, label, unit, color }) => {
  const size = 160; // Keep internal SVG coordinate system same, scale via CSS
  const center = size / 2;
  const radius = 60; 
  const segmentLength = 15; 
  const totalSegments = 30;
  
  const startAngle = 225;
  const endAngle = -45;
  const totalSweep = startAngle - endAngle; // 270
  
  const percentage = Math.min(Math.max(value / max, 0), 1);
  const activeSegments = Math.round(percentage * totalSegments);

  const segments = [];
  for (let i = 0; i < totalSegments; i++) {
    const progress = i / (totalSegments - 1);
    const angleDeg = startAngle - (progress * totalSweep);
    const angleRad = angleDeg * (Math.PI / 180);

    const x1 = center + (radius) * Math.cos(angleRad);
    const y1 = center - (radius) * Math.sin(angleRad);
    const x2 = center + (radius + segmentLength) * Math.cos(angleRad);
    const y2 = center - (radius + segmentLength) * Math.sin(angleRad);

    const isActive = i < activeSegments;

    segments.push(
      <line
        key={i}
        x1={x1}
        y1={y1}
        x2={x2}
        y2={y2}
        stroke={isActive ? color : "#1e293b"} 
        strokeWidth={3}
        strokeLinecap="round"
        className={`transition-colors duration-100 ${isActive ? 'drop-shadow-[0_0_4px_rgba(255,255,255,0.4)]' : ''}`}
      />
    );
  }

  // Adjusted CSS sizes: w-24 (96px) mobile, w-40 (160px) desktop
  return (
    <div className="relative flex flex-col items-center justify-center w-24 h-24 md:w-40 md:h-40">
      {/* SVG Container */}
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="overflow-visible w-full h-full">
        {segments}
      </svg>
      
      {/* Inner Digital Readout */}
      <div className="absolute inset-0 flex flex-col items-center justify-center mt-3 md:mt-5">
        <span className="text-2xl md:text-4xl font-black font-mono tracking-tighter text-white drop-shadow-md tabular-nums leading-none">
          {Math.round(value)}
        </span>
        <span className="text-[8px] md:text-[10px] font-bold tracking-widest text-titan-500 uppercase mt-0.5">
          {label} {unit && <span className="text-titan-700 ml-0.5 hidden sm:inline">{unit}</span>}
        </span>
      </div>
    </div>
  );
};

const DigitalDashboard: React.FC<DigitalDashboardProps> = ({ volts, speed, rpm, temp }) => {
  return (
    <div className="flex items-center justify-center gap-2 md:gap-8 p-2 md:p-4 bg-gradient-to-b from-black/60 to-titan-900/40 backdrop-blur-md rounded-[1.5rem] border border-titan-800 shadow-xl mb-2 select-none pointer-events-none relative overflow-hidden transform scale-95 origin-bottom">
      
      {/* Glossy overlay */}
      <div className="absolute inset-0 bg-gradient-to-tr from-white/5 to-transparent pointer-events-none rounded-[1.5rem]" />

      {/* Volts - Compact */}
      <div className="hidden md:flex flex-col items-end justify-center h-16 border-r border-titan-800/50 pr-4 gap-0.5">
        <div className="text-xl font-mono font-bold text-titan-glow drop-shadow-[0_0_8px_rgba(14,165,233,0.3)]">
            {volts.toFixed(1)} <span className="text-xs text-titan-500">V</span>
        </div>
        <div className="text-[8px] font-bold tracking-[0.2em] text-titan-600 uppercase">Bat</div>
      </div>

      {/* Gauges Container */}
      <div className="flex items-center gap-1 md:gap-6">
          {/* Speed Gauge - KM/H */}
          <SegmentedGauge 
            value={speed} 
            max={100} 
            label="KM/H" 
            color="#ffffff" 
          />

          {/* RPM Gauge */}
          <SegmentedGauge 
            value={rpm} 
            max={8000} 
            label="RPM" 
            color="#3b82f6" 
          />
      </div>

      {/* Temp - Compact */}
      <div className="hidden md:flex flex-col items-start justify-center h-16 border-l border-titan-800/50 pl-4 gap-0.5">
        <div className={`text-xl font-mono font-bold drop-shadow-[0_0_8px_rgba(255,255,255,0.2)] ${temp && temp > 70 ? 'text-titan-danger animate-pulse' : 'text-emerald-400'}`}>
            {temp !== null ? Math.round(temp) : '--'} <span className="text-xs text-titan-500">°C</span>
        </div>
        <div className="text-[8px] font-bold tracking-[0.2em] text-titan-600 uppercase">Temp</div>
      </div>

      {/* Mobile Telemetry Indicators */}
      <div className="absolute top-1 left-3 md:hidden text-[8px] font-mono text-titan-500">
        {volts.toFixed(1)}V
      </div>
      <div className="absolute top-1 right-3 md:hidden text-[8px] font-mono text-titan-500">
        {temp !== null ? Math.round(temp) : '--'}°C
      </div>

    </div>
  );
};

export default DigitalDashboard;
import React, { useState, useEffect, useCallback, useRef } from 'react';
import SteeringWheel from './components/SteeringWheel';
import ThrottleControl from './components/ThrottleControl';
import GearboxSelector from './components/GearboxSelector';
import MechanicCopilot from './components/MechanicCopilot';
import DigitalDashboard from './components/DigitalDashboard';
import DraggableItem from './components/DraggableItem';
import { bluetoothService } from './services/bluetoothService';
import { ControlState, LogEntry, Gear, LayoutMap, ComponentPosition } from './types';

const DEFAULT_LAYOUT: LayoutMap = {
  steering: { x: 15, y: 75 },
  throttle: { x: 85, y: 75 },
  dashboard: { x: 50, y: 20 },
  gearbox: { x: 50, y: 85 }
};

const App: React.FC = () => {
  const [controlState, setControlState] = useState<ControlState>({ steering: 0, throttle: 0 });
  const [gear, setGear] = useState<Gear>('P');
  const [isConnected, setIsConnected] = useState(false);
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  
  // Editor Mode State
  const [isEditorMode, setIsEditorMode] = useState(false);
  const [layout, setLayout] = useState<LayoutMap>(DEFAULT_LAYOUT);
  const mainContainerRef = useRef<HTMLDivElement>(null);

  // Telemetry State
  const [telemetry, setTelemetry] = useState({
      temp: null as number | null,
      rpm: 0,
      speed: 0, // km/h
      volts: 12.6
  });

  // Refs for loop logic
  const controlStateRef = useRef<ControlState>({ steering: 0, throttle: 0 }); // Input state
  const gearRef = useRef<Gear>('P');
  
  // The actual speed value currently being sent to the ESP32 (used for ramping)
  const actualSpeedRef = useRef<number>(0); 

  // Load Layout on Mount
  useEffect(() => {
    const saved = localStorage.getItem('berwal_layout');
    if (saved) {
      try {
        setLayout(JSON.parse(saved));
      } catch (e) {
        console.error("Failed to load layout", e);
      }
    }
  }, []);

  const saveLayout = () => {
    localStorage.setItem('berwal_layout', JSON.stringify(layout));
    addLog("Layout saved successfully!", "success");
    setIsEditorMode(false);
  };

  const resetLayout = () => {
    setLayout(DEFAULT_LAYOUT);
    addLog("Layout reset to default.", "info");
  };

  const handlePositionChange = (id: string, newPos: ComponentPosition) => {
    setLayout(prev => ({
      ...prev,
      [id]: newPos
    }));
  };

  const addLog = (message: string, type: 'info' | 'error' | 'success' = 'info') => {
    const entry: LogEntry = {
      id: Math.random().toString(36).substr(2, 9),
      timestamp: new Date(),
      message,
      type
    };
    setLogs(prev => [entry, ...prev].slice(0, 5)); // Keep last 5 logs
  };

  const handleConnect = async () => {
    try {
      addLog("Scanning for devices...", "info");
      
      // Setup listener before connecting
      bluetoothService.setOnReceiveCallback((data) => {
         // Expecting simple number "45" or JSON "{"temp": 45}"
         try {
             // Try Parsing JSON
             if (data.startsWith('{')) {
                const json = JSON.parse(data);
                if (json.temp !== undefined) {
                    setTelemetry(prev => ({ ...prev, temp: Number(json.temp) }));
                }
             } else {
                 // Try parsing raw number
                 const num = parseFloat(data);
                 if (!isNaN(num)) {
                     setTelemetry(prev => ({ ...prev, temp: num }));
                 }
             }
         } catch (e) {
             console.warn("Error parsing BLE data", e);
         }
      });

      await bluetoothService.connect();
      setIsConnected(true);
      addLog("Connected to RC Berwal!", "success");
    } catch (error: any) {
      addLog(error.message || "Connection failed", "error");
      setIsConnected(false);
    }
  };

  const handleDisconnect = () => {
    bluetoothService.disconnect();
    setIsConnected(false);
    addLog("Disconnected", "info");
  };

  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch((err) => {
        addLog("Full screen not supported/allowed", "error");
        console.error(`Error attempting to enable full-screen mode: ${err.message} (${err.name})`);
      });
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  };

  // Update State & Ref
  const updateSteering = (val: number) => {
    setControlState(prev => {
        const newState = { ...prev, steering: val };
        controlStateRef.current = newState;
        return newState;
    });
  };

  const updateThrottle = (val: number) => {
    setControlState(prev => {
        const newState = { ...prev, throttle: val };
        controlStateRef.current = newState;
        return newState;
    });
  };

  const handleGearChange = (newGear: Gear) => {
      setGear(newGear);
      gearRef.current = newGear;
      if (newGear === 'N') {
          actualSpeedRef.current = 0;
      }
      addLog(`Gear changed to ${newGear}`, "info");
  };

  const handleReleaseSteering = () => {
    updateSteering(0);
  };

  const handleReleaseThrottle = () => {
    updateThrottle(0);
  };

  // Transmission Loop & Telemetry Physics Simulation
  useEffect(() => {
    // We run the interval even if not connected for visual testing, 
    // but only send bluetooth if connected.
    const intervalId = setInterval(() => {
        const { steering, throttle: pedalInput } = controlStateRef.current;
        const currentGear = gearRef.current;
        
        let targetSpeed = 0;

        // Gear Logic
        switch (currentGear) {
            case 'N':
                targetSpeed = 0;
                break;
            case 'P':
                targetSpeed = (pedalInput / 100) * 20; 
                break;
            case 'R':
                targetSpeed = (pedalInput / 100) * -20;
                break;
            case 'D':
                targetSpeed = pedalInput;
                break;
        }

        // Acceleration Logic (Ramping)
        let sentSpeed = actualSpeedRef.current;
        if (currentGear === 'D') {
            if (Math.abs(targetSpeed) > Math.abs(sentSpeed)) {
                // Accelerating
                const rampFactor = 0.05; 
                sentSpeed = sentSpeed + (targetSpeed - sentSpeed) * rampFactor;
            } else {
                // Braking
                sentSpeed = targetSpeed;
            }
        } else {
            sentSpeed = targetSpeed;
        }
        
        if (Math.abs(sentSpeed) < 1) sentSpeed = 0;
        actualSpeedRef.current = sentSpeed;
        
        // --- Physics Simulation for Dashboard ---
        const idleRPM = 800 + Math.random() * 50; // Idle jitter
        const maxRPM = 8000;
        
        // Calculate RPM based on pedal input AND actual speed
        // If in Neutral, RPM follows pedal directly (revving engine)
        // If in Drive, RPM is coupled with speed somewhat
        let simulatedRPM = idleRPM;
        
        if (currentGear === 'N' || currentGear === 'P') {
             // Free revving
             simulatedRPM += (pedalInput / 100) * (maxRPM - idleRPM);
        } else {
             // Load based revving (simplified)
             // Combination of pedal input (noise/load) and actual speed (drivetrain speed)
             const loadFactor = (pedalInput / 100) * 2000;
             const speedFactor = (Math.abs(sentSpeed) / 100) * (maxRPM - idleRPM - 2000);
             simulatedRPM += loadFactor + speedFactor;
        }

        // Calculate KM/H based on actualSpeed (which is 0-100 percentage)
        // Let's assume 100% power = 100 KM/H for simplicity and cool factor
        const simulatedSpeed = (Math.abs(sentSpeed) / 100) * 100;

        setTelemetry(prev => ({
            ...prev,
            rpm: simulatedRPM,
            speed: simulatedSpeed,
            // Keep simulated temp if not connected, or if connected but no data yet
            temp: prev.temp 
        }));

        // Bluetooth Send
        if (isConnected) {
            bluetoothService.sendControl(steering, sentSpeed);
        }

    }, 100);

    return () => clearInterval(intervalId);
  }, [isConnected]);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isCopilotOpen) return;
      const step = 5;
      const tStep = 10;
      if (e.key === 'ArrowLeft') updateSteering(Math.max(-90, controlStateRef.current.steering - step));
      else if (e.key === 'ArrowRight') updateSteering(Math.min(90, controlStateRef.current.steering + step));
      else if (e.key === 'ArrowUp') updateThrottle(Math.min(100, controlStateRef.current.throttle + tStep));
      else if (e.key === 'ArrowDown') updateThrottle(Math.max(0, controlStateRef.current.throttle - tStep));
      else if (e.key === ' ') { updateThrottle(0); updateSteering(0); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCopilotOpen]);

  return (
    <div className="h-screen w-screen bg-titan-900 text-white flex flex-col overflow-hidden relative selection:bg-titan-accent selection:text-titan-900 touch-none">
      
      {/* Background Grid - Changes in Editor Mode */}
      <div className={`absolute inset-0 z-0 pointer-events-none transition-all duration-300 ${isEditorMode ? 'opacity-30' : 'opacity-10'}`} 
           style={{ backgroundImage: 'radial-gradient(#334155 1px, transparent 1px)', backgroundSize: isEditorMode ? '20px 20px' : '30px 30px' }}>
      </div>

      {isEditorMode && (
         <div className="absolute inset-0 z-0 flex items-center justify-center pointer-events-none">
            <h1 className="text-[10rem] font-black text-titan-800 opacity-20 rotate-12 select-none">EDITOR</h1>
         </div>
      )}

      {/* Landscape Enforcement Overlay */}
      <div className="fixed inset-0 z-[100] bg-titan-900 flex flex-col items-center justify-center text-center p-8 landscape:hidden">
        <div className="w-20 h-20 mb-6 text-titan-accent animate-[spin_3s_linear_infinite]">
            <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3" />
            </svg>
        </div>
        <h2 className="text-2xl font-bold text-white mb-2 uppercase tracking-widest">Rotate Device</h2>
        <p className="text-titan-500 max-w-xs">The Berwal Controller is designed for landscape mode. Please rotate your device to drive.</p>
      </div>

      {/* Header - Compact */}
      <header className={`relative z-50 flex-none grid grid-cols-3 items-center px-4 py-2 bg-titan-900/80 backdrop-blur-md border-b h-14 transition-colors duration-300 ${isEditorMode ? 'border-titan-accent' : 'border-titan-700'}`}>
        
        {/* Left: Logo or Editor Controls */}
        <div className="flex items-center gap-2 justify-start">
            {isEditorMode ? (
                 <div className="flex gap-2">
                     <button onClick={saveLayout} className="bg-titan-accent text-titan-900 px-3 py-1 rounded font-bold text-xs uppercase hover:bg-white transition-colors">Save</button>
                     <button onClick={resetLayout} className="bg-titan-800 text-titan-400 px-3 py-1 rounded font-bold text-xs uppercase hover:text-white transition-colors">Reset</button>
                 </div>
            ) : (
                <>
                <div className="w-6 h-6 bg-titan-accent rounded flex items-center justify-center font-black text-titan-900 text-xs">B</div>
                <h1 className="text-lg font-bold tracking-widest uppercase hidden sm:block">Berwal RC</h1>
                </>
            )}
        </div>
        
        {/* Center: Full Screen Button */}
        <div className="flex justify-center gap-4">
             <button 
                onClick={toggleFullScreen}
                className="p-3 md:p-2 text-titan-500 hover:text-white hover:bg-titan-800 rounded-lg transition-all active:scale-95 touch-manipulation"
                title="Toggle Full Screen"
                aria-label="Toggle Full Screen"
            >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 md:h-5 md:w-5" viewBox="0 0 20 20" fill="currentColor">
                    <path fillRule="evenodd" d="M3 4a1 1 0 011-1h4a1 1 0 010 2H6.414l2.293 2.293a1 1 0 01-1.414 1.414L5 6.414V8a1 1 0 01-2 0V4zm9 1a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-2 0V6.414l-2.293 2.293a1 1 0 11-1.414-1.414L13.586 5H12a1 1 0 010-2zm-9 9a1 1 0 011 1v1.586l2.293-2.293a1 1 0 111.414 1.414L5 16.586V18a1 1 0 01-2 0v-4a1 1 0 011-1zm11 1a1 1 0 010 2h-1.586l-2.293 2.293a1 1 0 11-1.414-1.414L13.586 15H14a1 1 0 011 1z" clipRule="evenodd" />
                </svg>
            </button>
        </div>

        {/* Right: Connect / Edit Button */}
        <div className="flex justify-end gap-2">
            {!isEditorMode && (
                <button
                    onClick={() => setIsEditorMode(true)}
                    className="p-2 text-titan-500 hover:text-titan-accent hover:bg-titan-800 rounded-lg transition-all"
                    title="Edit Layout"
                >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M13.586 3.586a2 2 0 112.828 2.828l-.793.793-2.828-2.828.793-.793zM11.379 5.793L3 14.172V17h2.828l8.38-8.379-2.83-2.828z" />
                    </svg>
                </button>
            )}

            {isConnected ? (
                <button 
                    onClick={handleDisconnect}
                    className="px-3 py-1 bg-titan-danger/20 text-titan-danger border border-titan-danger rounded hover:bg-titan-danger hover:text-white transition-all text-xs font-bold uppercase tracking-wider"
                >
                    Disconnect
                </button>
            ) : (
                <button 
                    onClick={handleConnect}
                    className="px-3 py-1 bg-titan-glow/20 text-titan-glow border border-titan-glow rounded hover:bg-titan-glow hover:text-white transition-all text-xs font-bold uppercase tracking-wider animate-pulse"
                >
                    Connect
                </button>
            )}
        </div>
      </header>

      {/* Main Drive Area - Now a Relative Coordinate System for Draggables */}
      <main 
        ref={mainContainerRef}
        className="relative z-10 flex-1 w-full max-w-7xl mx-auto overflow-hidden"
      >
        
        <DraggableItem 
            id="steering" 
            position={layout.steering} 
            isEditing={isEditorMode} 
            onPositionChange={handlePositionChange}
            containerRef={mainContainerRef}
        >
             <div className="flex flex-col items-center gap-2">
                <SteeringWheel 
                    value={controlState.steering} 
                    onChange={updateSteering} 
                    onRelease={handleReleaseSteering} 
                />
                <h3 className="text-titan-700 font-bold uppercase tracking-widest text-xs opacity-50 select-none">Steering</h3>
             </div>
        </DraggableItem>

        <DraggableItem 
            id="dashboard" 
            position={layout.dashboard} 
            isEditing={isEditorMode} 
            onPositionChange={handlePositionChange}
            containerRef={mainContainerRef}
        >
             <DigitalDashboard 
                speed={telemetry.speed}
                rpm={telemetry.rpm}
                volts={telemetry.volts}
                temp={telemetry.temp}
             />
        </DraggableItem>

        <DraggableItem 
            id="gearbox" 
            position={layout.gearbox} 
            isEditing={isEditorMode} 
            onPositionChange={handlePositionChange}
            containerRef={mainContainerRef}
        >
             <GearboxSelector currentGear={gear} onChange={handleGearChange} />
        </DraggableItem>

        <DraggableItem 
            id="throttle" 
            position={layout.throttle} 
            isEditing={isEditorMode} 
            onPositionChange={handlePositionChange}
            containerRef={mainContainerRef}
        >
            <div className="flex flex-col items-center gap-2">
                <ThrottleControl 
                    value={controlState.throttle} 
                    onChange={updateThrottle} 
                    onRelease={handleReleaseThrottle} 
                />
                <h3 className="text-titan-700 font-bold uppercase tracking-widest text-xs opacity-50 select-none">Pedal</h3>
            </div>
        </DraggableItem>

      </main>

      {/* Footer / Logs */}
      <footer className="relative z-10 flex-none px-4 py-2 bg-titan-800/50 backdrop-blur border-t border-titan-700 flex justify-between items-center h-12">
        <div className="text-[10px] sm:text-xs font-mono text-gray-400 max-w-[60%] truncate">
            {logs[0] ? `> ${logs[0].message}` : '> System Ready'}
        </div>
        
        <button 
            onClick={() => setIsCopilotOpen(true)}
            className="flex items-center gap-2 text-titan-accent hover:text-white transition-colors"
        >
            <span className="text-xs font-bold uppercase">AI Mechanic</span>
            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
            </svg>
        </button>
      </footer>

      {/* Modals */}
      <MechanicCopilot isOpen={isCopilotOpen} onClose={() => setIsCopilotOpen(false)} />

    </div>
  );
};

export default App;
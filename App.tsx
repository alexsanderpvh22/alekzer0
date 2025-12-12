import React, { useState, useEffect, useCallback, useRef } from 'react';
import SteeringWheel from './components/SteeringWheel';
import ThrottleControl from './components/ThrottleControl';
import GearboxSelector from './components/GearboxSelector';
import LightsPanel from './components/LightsPanel';
import MechanicCopilot from './components/MechanicCopilot';
import DigitalDashboard from './components/DigitalDashboard';
import DraggableItem from './components/DraggableItem';
import { bluetoothService } from './services/bluetoothService';
import { ControlState, LogEntry, Gear, LayoutMap, ComponentPosition, LightState } from './types';

const DEFAULT_LAYOUT: LayoutMap = {
  steering: { x: 15, y: 75 },
  throttle: { x: 85, y: 75 },
  dashboard: { x: 50, y: 20 },
  gearbox: { x: 50, y: 85 },
  lights: { x: 50, y: 65 } // Positioned above gearbox, below dashboard
};

// --- CONFIGURAÇÃO DE SOM ---
// Tentativa de usar o link direto. Se falhar (CORS/403), o sistema usa fallback sintético.
const BLINKER_SOUND_URL = "https://drive.google.com/uc?export=download&id=15V9wowOikNCMkkoc3RmigcfZ0aRpWBq-";

const App: React.FC = () => {
  const [controlState, setControlState] = useState<ControlState>({ steering: 0, throttle: 0 });
  const [lightState, setLightState] = useState<LightState>({
      headlights: false,
      leftTurn: false,
      rightTurn: false,
      hazard: false
  });

  const [gear, setGear] = useState<Gear>('P');
  const [isConnected, setIsConnected] = useState(false);
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [isVibrationEnabled, setIsVibrationEnabled] = useState(false);
  
  // Audio State
  const [audioError, setAudioError] = useState(false);
  const [audioEnabled, setAudioEnabled] = useState(false);
  
  // Visual Blink State (for syncing lights with sound)
  const [blinkVisible, setBlinkVisible] = useState(false);
  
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
  const lightStateRef = useRef<LightState>({
      headlights: false, leftTurn: false, rightTurn: false, hazard: false
  });
  const gearRef = useRef<Gear>('P');
  const isVibrationEnabledRef = useRef(false);
  
  // Audio Refs
  const blinkerAudioRef = useRef<HTMLAudioElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  
  // The actual speed value currently being sent to the ESP32 (used for ramping)
  const actualSpeedRef = useRef<number>(0); 
  
  // Current smoothed RPM value
  const currentRPMRef = useRef<number>(800);

  // Load Layout and Vibration Pref on Mount
  useEffect(() => {
    const savedLayout = localStorage.getItem('berwal_layout');
    if (savedLayout) {
      try {
        const parsed = JSON.parse(savedLayout);
        // Ensure new components exist in saved layout
        if (!parsed.lights) parsed.lights = DEFAULT_LAYOUT.lights;
        setLayout(parsed);
      } catch (e) {
        console.error("Failed to load layout", e);
        setLayout(DEFAULT_LAYOUT);
      }
    }

    const savedVib = localStorage.getItem('berwal_vibration');
    if (savedVib) {
        const enabled = JSON.parse(savedVib);
        setIsVibrationEnabled(enabled);
        isVibrationEnabledRef.current = enabled;
    }
    
    // Initialize Audio Element
    blinkerAudioRef.current = new Audio(BLINKER_SOUND_URL);
    blinkerAudioRef.current.volume = 1.0;
    blinkerAudioRef.current.crossOrigin = "anonymous"; // Try to handle CORS
    
    // Add Error Handler to fallback to synth
    blinkerAudioRef.current.onerror = (e) => {
        console.warn("Custom sound file failed to load (likely CORS). Switching to Synth.", e);
        setAudioError(true);
        addLog("Audio externo falhou. Usando som sintético.", "error");
    };

    blinkerAudioRef.current.oncanplaythrough = () => {
        console.log("Custom sound loaded successfully");
        setAudioError(false);
    };

    // Initialize Web Audio Context (Synth Fallback)
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (AudioContextClass) {
        audioContextRef.current = new AudioContextClass();
    }

  }, []);

  // --- AUDIO LOGIC ---

  // Synth Fallback Function
  const playSynthClick = useCallback(() => {
      const ctx = audioContextRef.current;
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();

      const t = ctx.currentTime;
      
      // High Tick
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      
      osc.connect(gain);
      gain.connect(ctx.destination);
      
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(600, t);
      osc.frequency.exponentialRampToValueAtTime(300, t + 0.05);
      
      gain.gain.setValueAtTime(0.3, t);
      gain.gain.exponentialRampToValueAtTime(0.01, t + 0.05);
      
      osc.start(t);
      osc.stop(t + 0.1);

      // Low Tock (after small delay if needed, but blinker is usually just one click per cycle here)
  }, []);

  // Unlock Audio on first interaction
  const unlockAudio = useCallback(() => {
    if (audioEnabled) return;

    // 1. Resume Context
    if (audioContextRef.current && audioContextRef.current.state === 'suspended') {
        audioContextRef.current.resume();
    }

    // 2. Unlock Element
    if (blinkerAudioRef.current) {
        const playPromise = blinkerAudioRef.current.play();
        if (playPromise !== undefined) {
            playPromise.then(() => {
                if (blinkerAudioRef.current) {
                    blinkerAudioRef.current.pause();
                    blinkerAudioRef.current.currentTime = 0;
                }
                setAudioEnabled(true);
            }).catch(e => {
                console.warn("Audio autoplay blocked, waiting for interaction", e);
            });
        }
    }
    setAudioEnabled(true);
  }, [audioEnabled]);

  const testAudio = (e: React.MouseEvent) => {
      e.stopPropagation();
      unlockAudio();
      addLog("Testando áudio...", "info");
      
      if (audioError) {
          playSynthClick();
      } else if (blinkerAudioRef.current) {
          blinkerAudioRef.current.currentTime = 0;
          blinkerAudioRef.current.play().catch(() => {
              setAudioError(true);
              playSynthClick();
          });
      }
  };

  // Blinker Interval Logic (Sound + Visual Sync)
  useEffect(() => {
    const { leftTurn, rightTurn, hazard } = lightState;
    const isBlinking = leftTurn || rightTurn || hazard;
    
    let intervalId: ReturnType<typeof setInterval> | null = null;
    let visualTimeoutId: ReturnType<typeof setTimeout> | null = null;

    if (isBlinking) {
        const tick = () => {
            // 1. Audio
            if (audioError) {
                playSynthClick();
            } else if (blinkerAudioRef.current) {
                blinkerAudioRef.current.currentTime = 0;
                blinkerAudioRef.current.play().catch(e => {
                    console.warn("Play error, switching to synth", e);
                    setAudioError(true);
                    playSynthClick();
                });
            }

            // 2. Visual ON
            setBlinkVisible(true);

            // 3. Visual OFF (after 350ms - roughly 50% duty cycle)
            if (visualTimeoutId) clearTimeout(visualTimeoutId);
            visualTimeoutId = setTimeout(() => {
                setBlinkVisible(false);
            }, 350);
        };

        // Play immediate
        tick();

        // Loop approx 700ms (standard blinker rate)
        intervalId = setInterval(tick, 700);
    } else {
        setBlinkVisible(false);
    }

    return () => {
        if (intervalId) clearInterval(intervalId);
        if (visualTimeoutId) clearTimeout(visualTimeoutId);
    };
  }, [lightState.leftTurn, lightState.rightTurn, lightState.hazard, audioError, playSynthClick]);

  const saveLayout = () => {
    localStorage.setItem('berwal_layout', JSON.stringify(layout));
    addLog("Layout salvo com sucesso!", "success");
    setIsEditorMode(false);
  };

  const resetLayout = () => {
    setLayout(DEFAULT_LAYOUT);
    addLog("Layout redefinido para o padrão.", "info");
  };

  const toggleVibration = () => {
      const newState = !isVibrationEnabled;
      setIsVibrationEnabled(newState);
      isVibrationEnabledRef.current = newState;
      localStorage.setItem('berwal_vibration', JSON.stringify(newState));
      
      if (newState) {
          addLog("Vibração do motor ativada", "info");
          if (navigator.vibrate) navigator.vibrate(50); // Feedback instantâneo
      } else {
          addLog("Vibração do motor desativada", "info");
      }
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
    unlockAudio();
    try {
      addLog("Procurando dispositivos...", "info");
      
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
      addLog("Conectado ao Berwal RC!", "success");
    } catch (error: any) {
      addLog(error.message || "Falha na conexão", "error");
      setIsConnected(false);
    }
  };

  const handleDisconnect = () => {
    bluetoothService.disconnect();
    setIsConnected(false);
    addLog("Desconectado", "info");
  };

  const toggleFullScreen = () => {
    unlockAudio();
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch((err) => {
        addLog("Tela cheia não suportada/permitida", "error");
        console.error(`Error attempting to enable full-screen mode: ${err.message} (${err.name})`);
      });
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    }
  };

  // Update Control State & Ref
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

  // Update Light State & Ref
  const toggleLight = (type: keyof LightState) => {
      unlockAudio(); // Unlock on light button press
      setLightState(prev => {
          const newState = { ...prev };
          
          if (type === 'hazard') {
              newState.hazard = !prev.hazard;
          } else if (type === 'headlights') {
              newState.headlights = !prev.headlights;
          } else if (type === 'leftTurn') {
              newState.leftTurn = !prev.leftTurn;
              if (newState.leftTurn) newState.rightTurn = false;
              newState.hazard = false;
          } else if (type === 'rightTurn') {
              newState.rightTurn = !prev.rightTurn;
              if (newState.rightTurn) newState.leftTurn = false;
              newState.hazard = false;
          }

          lightStateRef.current = newState;
          return newState;
      });
  };

  const handleGearChange = (newGear: Gear) => {
      setGear(newGear);
      gearRef.current = newGear;
      if (newGear === 'N') {
          actualSpeedRef.current = 0;
      }
      addLog(`Marcha alterada para ${newGear}`, "info");
  };

  const handleReleaseSteering = () => {
    updateSteering(0);
  };

  const handleReleaseThrottle = () => {
    updateThrottle(0);
  };

  // Transmission Loop & Telemetry Physics Simulation
  useEffect(() => {
    const intervalId = setInterval(() => {
        const { steering, throttle: pedalInput } = controlStateRef.current;
        const lights = lightStateRef.current;
        const currentGear = gearRef.current;
        
        // --- Light Bitmask Logic ---
        let lightMask = 0;
        if (lights.headlights) lightMask |= 1;
        
        if (lights.hazard) {
            lightMask |= 2; // Left
            lightMask |= 4; // Right
        } else {
            if (lights.leftTurn) lightMask |= 2;
            if (lights.rightTurn) lightMask |= 4;
        }

        let targetSpeed = 0;

        // Gear Logic
        switch (currentGear) {
            case 'N': targetSpeed = 0; break;
            case 'P': targetSpeed = (pedalInput / 100) * 25; break;
            case 'R': targetSpeed = (pedalInput / 100) * -50; break;
            case 'D': targetSpeed = pedalInput; break;
        }

        // Acceleration Logic
        let sentSpeed = actualSpeedRef.current;
        const accelerationRamp = 0.05; 
        const decelerationRamp = 0.08; 

        const isAccelerating = Math.abs(targetSpeed) > Math.abs(sentSpeed);
        const rampFactor = isAccelerating ? accelerationRamp : decelerationRamp;

        sentSpeed = sentSpeed + (targetSpeed - sentSpeed) * rampFactor;
        
        if (Math.abs(sentSpeed) < 0.5 && targetSpeed === 0) {
            sentSpeed = 0;
        }

        actualSpeedRef.current = sentSpeed;
        
        // --- RPM Logic ---
        const idleRPM = 800;
        const maxRPM = 6000;
        const rpmRange = maxRPM - idleRPM;
        const targetRPM = idleRPM + ((pedalInput / 100) * rpmRange);

        let smoothRPM = currentRPMRef.current;
        const rpmRampUp = 0.15; 
        const rpmRampDown = 0.08; 

        if (targetRPM > smoothRPM) {
            smoothRPM += (targetRPM - smoothRPM) * rpmRampUp;
        } else {
            smoothRPM += (targetRPM - smoothRPM) * rpmRampDown;
        }

        currentRPMRef.current = smoothRPM;
        const finalRPM = smoothRPM + (Math.random() * 40 - 20);

        // --- Haptic Feedback Logic ---
        if (isVibrationEnabledRef.current && navigator.vibrate) {
            const normalizedRPM = Math.max(0, Math.min(1, smoothRPM / maxRPM));
            const rumbleChance = 0.15 + (normalizedRPM * 0.85);

            if (Math.random() < rumbleChance) {
                const pulseDuration = 5 + (normalizedRPM * 10); 
                navigator.vibrate(Math.floor(pulseDuration));
            }
        }

        const simulatedSpeed = (Math.abs(sentSpeed) / 100) * 100;

        setTelemetry(prev => ({
            ...prev,
            rpm: Math.max(0, finalRPM),
            speed: simulatedSpeed,
            temp: prev.temp 
        }));

        if (isConnected) {
            bluetoothService.sendControl(steering, sentSpeed, lightMask);
        }

    }, 50);

    return () => clearInterval(intervalId);
  }, [isConnected]);

  // Keyboard controls
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (isCopilotOpen) return;
      unlockAudio(); 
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
  }, [isCopilotOpen, unlockAudio]);

  return (
    <div 
      className="h-screen w-screen bg-titan-900 text-white flex flex-col overflow-hidden relative selection:bg-titan-accent selection:text-titan-900 touch-none"
      onPointerDown={unlockAudio} 
      onClick={unlockAudio}
    >
      
      {/* Background Grid */}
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
        <h2 className="text-2xl font-bold text-white mb-2 uppercase tracking-widest">Gire o Dispositivo</h2>
        <p className="text-titan-500 max-w-xs">O Controlador Berwal foi projetado para o modo paisagem. Por favor, gire seu dispositivo para dirigir.</p>
      </div>

      {/* Header */}
      <header className={`relative z-50 flex-none grid grid-cols-3 items-center px-4 py-2 bg-titan-900/80 backdrop-blur-md border-b h-14 transition-colors duration-300 ${isEditorMode ? 'border-titan-accent' : 'border-titan-700'}`}>
        
        {/* Left: Logo or Editor Controls */}
        <div className="flex items-center gap-2 justify-start">
            {isEditorMode ? (
                 <div className="flex gap-2">
                     <button onClick={saveLayout} className="bg-titan-accent text-titan-900 px-3 py-1 rounded font-bold text-xs uppercase hover:bg-white transition-colors">Salvar</button>
                     <button onClick={resetLayout} className="bg-titan-800 text-titan-400 px-3 py-1 rounded font-bold text-xs uppercase hover:text-white transition-colors">Resetar</button>
                 </div>
            ) : (
                <>
                <div className="w-6 h-6 bg-titan-accent rounded flex items-center justify-center font-black text-titan-900 text-xs">B</div>
                <h1 className="text-lg font-bold tracking-widest uppercase hidden sm:block">Berwal RC</h1>
                </>
            )}
        </div>
        
        {/* Center: Tools (Vibration / Full Screen / Audio) */}
        <div className="flex justify-center gap-4">
             {/* Audio Status / Test */}
             <button 
                onClick={testAudio}
                className={`p-3 md:p-2 rounded-lg transition-all active:scale-95 touch-manipulation ${audioError ? 'text-titan-danger bg-titan-danger/10' : 'text-titan-500 hover:text-white hover:bg-titan-800'}`}
                title={audioError ? "Erro no arquivo de som (Usando Sintético)" : "Testar Áudio"}
            >
                {audioError ? (
                     <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 md:h-5 md:w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                    </svg>
                ) : (
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 md:h-5 md:w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path fillRule="evenodd" d="M9.383 3.076A1 1 0 0110 4v12a1 1 0 01-1.707.707L4.586 13H2a1 1 0 01-1-1V8a1 1 0 011-1h2.586l3.707-3.707a1 1 0 011.09-.217zM14.657 2.929a1 1 0 011.414 0A9.972 9.972 0 0119 10a9.972 9.972 0 01-2.929 7.071 1 1 0 01-1.414-1.414A7.971 7.971 0 0017 10c0-2.21-.894-4.208-2.343-5.657a1 1 0 010-1.414zm-2.829 2.828a1 1 0 011.415 0A5.983 5.983 0 0115 10a5.984 5.984 0 01-1.757 4.243 1 1 0 01-1.415-1.415A3.984 3.984 0 0013 10a3.983 3.983 0 00-1.172-2.828 1 1 0 010-1.414z" clipRule="evenodd" />
                    </svg>
                )}
             </button>

             {/* Vibration Toggle */}
             <button 
                onClick={toggleVibration}
                className={`p-3 md:p-2 rounded-lg transition-all active:scale-95 touch-manipulation ${isVibrationEnabled ? 'text-titan-accent bg-titan-800' : 'text-titan-500 hover:text-white hover:bg-titan-800'}`}
                title="Vibração do Motor"
            >
                {isVibrationEnabled ? (
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 md:h-5 md:w-5" viewBox="0 0 20 20" fill="currentColor">
                        <path d="M11 17a1 1 0 001.447.894l4-2A1 1 0 0017 15V9.236a1 1 0 00-1.447-.894l-4 2a1 1 0 00-.553.894V17zM15.211 6.276a1 1 0 000-1.788l-4.764-2.382a1 1 0 00-.894 0L4.789 4.488a1 1 0 000 1.788l4.764 2.382a1 1 0 00.894 0l4.764-2.382zM4.447 8.342A1 1 0 003 9.236V15a1 1 0 00.553.894l4 2A1 1 0 009 17v-5.764a1 1 0 00-.553-.894l-4-2z" />
                    </svg>
                ) : (
                   <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6 md:h-5 md:w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
                    </svg>
                )}
            </button>

             {/* Full Screen Toggle */}
             <button 
                onClick={toggleFullScreen}
                className="p-3 md:p-2 text-titan-500 hover:text-white hover:bg-titan-800 rounded-lg transition-all active:scale-95 touch-manipulation"
                title="Alternar Tela Cheia"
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
                    title="Editar Layout"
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
                    Desconectar
                </button>
            ) : (
                <button 
                    onClick={handleConnect}
                    className="px-3 py-1 bg-titan-glow/20 text-titan-glow border border-titan-glow rounded hover:bg-titan-glow hover:text-white transition-all text-xs font-bold uppercase tracking-wider animate-pulse"
                >
                    Conectar
                </button>
            )}
        </div>
      </header>

      {/* Main Drive Area */}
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
                <h3 className="text-titan-700 font-bold uppercase tracking-widest text-xs opacity-50 select-none">Direção</h3>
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
            id="lights" 
            position={layout.lights} 
            isEditing={isEditorMode} 
            onPositionChange={handlePositionChange}
            containerRef={mainContainerRef}
        >
            <div className="flex flex-col items-center gap-1">
                 <LightsPanel lightState={lightState} onToggle={toggleLight} blinkVisible={blinkVisible} />
                 {isEditorMode && <h3 className="text-titan-700 font-bold uppercase tracking-widest text-xs opacity-50 select-none">Luzes</h3>}
            </div>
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
            {logs[0] ? `> ${logs[0].message}` : '> Sistema Pronto'}
        </div>
        
        <button 
            onClick={() => setIsCopilotOpen(true)}
            className="flex items-center gap-2 text-titan-accent hover:text-white transition-colors"
        >
            <span className="text-xs font-bold uppercase">Mecânico IA</span>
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
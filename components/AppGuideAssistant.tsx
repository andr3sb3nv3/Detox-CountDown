import React, { useState, useRef, useEffect } from 'react';
import { Mic, StopCircle, Check, RefreshCw, Volume2, ArrowRight, ThumbsUp } from 'lucide-react';
import { Goal, Language } from '../types';
import { TRANSLATIONS } from '../translations';

interface AppGuideAssistantProps {
  setMood?: (val: number) => void;
  setEnergyLevel?: (val: number) => void;
  setSportLevel?: (val: number) => void;
  setSleepQuality?: (val: number) => void;
  setSocialLevel?: (val: number) => void;
  setMotivationLevel?: (val: number) => void;
  setConcentrationLevel?: (val: number) => void;
  setRegulationLevel?: (val: number) => void;
  setReflection?: (val: any) => void; 
  goals?: Goal[];
  onUpdateGoal?: (id: number, status: boolean) => void;
  onSaveRequest?: () => void;
  language: Language;
  enabledMetrics?: string[];
}

type StepType = 'METRIC' | 'GOAL' | 'JOURNAL' | 'SAVING' | 'TRANSITION';

interface QuestionStep {
  type: StepType;
  id?: string | number; // Metric key or Goal ID
  label: string; // Text to display
  question: string; // Text to speak
  setter?: (val: any) => void;
}

const AppGuideAssistant: React.FC<AppGuideAssistantProps> = ({ 
  setMood, setEnergyLevel, setSportLevel, setSleepQuality, 
  setSocialLevel, setMotivationLevel, setConcentrationLevel, 
  setRegulationLevel, setReflection, goals, onUpdateGoal, onSaveRequest,
  language, enabledMetrics = []
}) => {
  const [isActive, setIsActive] = useState(false);
  const activeRef = useRef(false);
  
  const [status, setStatus] = useState<'IDLE' | 'SPEAKING' | 'LISTENING' | 'PROCESSING' | 'SUCCESS'>('IDLE');
  const [currentDisplay, setCurrentDisplay] = useState<string>("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [progress, setProgress] = useState(0);

  const recognitionRef = useRef<any>(null);
  const synthRef = useRef<SpeechSynthesis | null>(null);

  const t = TRANSLATIONS[language];
  const p = t.assistantPrompts;

  // Configuration of metrics
  const getMetricsConfig = () => [
    { key: 'mood', label: t.indicators.mood.label, question: p.mood, setter: setMood },
    { key: 'energy', label: t.indicators.energy.label, question: p.energy, setter: setEnergyLevel },
    { key: 'sport', label: t.indicators.sport.label, question: p.sport, setter: setSportLevel },
    { key: 'social', label: t.indicators.social.label, question: p.social, setter: setSocialLevel },
    { key: 'motivation', label: t.indicators.motivation.label, question: p.motivation, setter: setMotivationLevel },
    { key: 'focus', label: t.indicators.focus.label, question: p.concentration, setter: setConcentrationLevel },
    { key: 'emotional', label: t.indicators.emotional.label, question: p.emotional, setter: setRegulationLevel },
    { key: 'sleep', label: t.indicators.sleep.label, question: p.sleep, setter: setSleepQuality },
  ];

  useEffect(() => {
    // 1. Init Speech Synthesis
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      synthRef.current = window.speechSynthesis;
    }

    // 2. Init Speech Recognition
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        const recognition = new SpeechRecognition();
        recognition.continuous = false; 
        recognition.interimResults = false;
        recognition.maxAlternatives = 1;
        recognitionRef.current = recognition;
      }
    }
  }, []);

  // --- CORE AUDIO FUNCTIONS ---

  const speak = (text: string): Promise<void> => {
    return new Promise((resolve) => {
      if (!synthRef.current) { resolve(); return; }
      
      synthRef.current.cancel(); 
      
      const utterance = new SpeechSynthesisUtterance(text);
      // Select voice based on language
      const voices = synthRef.current.getVoices();
      const voice = voices.find(v => v.lang.startsWith(language)) || voices[0];
      if (voice) utterance.voice = voice;
      
      utterance.rate = 1.15; 
      utterance.lang = language === 'es' ? 'es-ES' : (language === 'en' ? 'en-US' : 'en-US');
      
      utterance.onstart = () => {
        if (activeRef.current) setStatus('SPEAKING');
      };
      
      utterance.onend = () => {
        // Very short delay to avoid clipping
        setTimeout(() => {
          if (activeRef.current) setStatus('IDLE');
          resolve();
        }, 200); 
      };
      
      utterance.onerror = () => resolve(); // Always resolve to not block
      
      try {
        synthRef.current.speak(utterance);
      } catch (e) {
        resolve();
      }
    });
  };

  const listen = (retries = 1): Promise<string> => {
    return new Promise((resolve) => {
      if (!recognitionRef.current) { resolve(""); return; }

      try { recognitionRef.current.stop(); } catch(e){}
      recognitionRef.current.lang = language === 'es' ? 'es-ES' : 'en-US';

      setStatus('LISTENING');
      
      let finalResult = "";
      let hasResult = false;
      let ended = false;
      
      const finish = (result: string) => {
          if (ended) return;
          ended = true;
          clearTimeout(safetyTimeout);
          if (activeRef.current) setStatus('PROCESSING');
          resolve(result);
      };

      const safetyTimeout = setTimeout(() => {
         try { recognitionRef.current.stop(); } catch(e){}
         if (!hasResult) {
             if (retries > 0 && activeRef.current) {
                 // Retry silently
                 resolve(listen(retries - 1));
             } else {
                 finish("");
             }
         }
      }, 7000); 

      recognitionRef.current.onresult = (event: any) => {
        if (event.results && event.results[0] && event.results[0][0]) {
            finalResult = event.results[0][0].transcript;
            hasResult = true;
        }
      };
      
      recognitionRef.current.onerror = (e: any) => {
          console.warn("Recognition Error", e);
      };

      recognitionRef.current.onend = () => {
          if (!hasResult && retries > 0 && activeRef.current) {
              // Handled by logic or recursion above usually, but ensure we don't double resolve
          } else {
              finish(finalResult);
          }
      };

      try {
        recognitionRef.current.start();
      } catch (e) {
        finish("");
      }
    });
  };

  // --- ROBUST PARSERS ---

  const parseNumberInput = (text: string): number | null => {
    if (!text) return null;
    const clean = text.replace(/[.,!?;:]/g, "").toLowerCase().trim();
    
    // 1. Check for digits (priority): "Mi nivel es 80" -> 80
    const digitMatch = clean.match(/(\d+)/);
    if (digitMatch) {
        const val = parseInt(digitMatch[0]);
        return Math.min(100, Math.max(0, val));
    }

    // 2. Word mapping (Extended)
    const maps: any = {
        es: { 
            'cero':0, 'uno':1, 'diez':10, 'quince':15, 'veinte':20, 'veinticinco':25, 
            'treinta':30, 'cuarenta':40, 'cincuenta':50, 'sesenta':60, 'setenta':70, 
            'ochenta':80, 'noventa':90, 'cien':100, 'ciento':100 
        },
        en: { 
            'zero':0, 'one':1, 'ten':10, 'fifteen':15, 'twenty':20, 'twenty five':25,
            'thirty':30, 'forty':40, 'fifty':50, 'sixty':60, 'seventy':70, 
            'eighty':80, 'ninety':90, 'hundred':100 
        }
    };
    const map = maps[language === 'es' ? 'es' : 'en'] || maps.en;
    
    // Check specific number words (checking longest keys first avoids partial match issues)
    const sortedKeys = Object.keys(map).sort((a,b) => b.length - a.length);
    for (const key of sortedKeys) {
        // Word boundary check to avoid matching "seis" inside "dieciseis" if not intended
        // But for simplicity, direct inclusion often works better for speech fragments
        if (clean.includes(key)) return map[key];
    }
    
    // 3. Keywords/Approximations
    if (['bien', 'good', 'fine', 'ok'].some(w => clean.includes(w))) return 75;
    if (['muy bien', 'very good', 'super', 'genial', 'great'].some(w => clean.includes(w))) return 90;
    if (['excelente', 'perfect', 'perfecto', 'tope', 'maximo', 'máximo'].some(w => clean.includes(w))) return 100;
    if (['mal', 'bad', 'canso', 'tired'].some(w => clean.includes(w))) return 30;
    if (['fatal', 'terrible', 'horrible'].some(w => clean.includes(w))) return 10;
    if (['regular', 'so so', 'normal', 'medio', 'average'].some(w => clean.includes(w))) return 50;

    return null;
  };

  const parseBooleanInput = (text: string): boolean | null => {
    if (!text) return null;
    const clean = text.toLowerCase();
    
    // Strong positives
    if (['si', 'sí', 'yes', 'yeah', 'claro', 'hecho', 'done', 'listo', 'ok', 'completado', 'logrado', 'pude', 'ya', 'conseguido', 'seguro', 'por supuesto'].some(w => clean.includes(w))) return true;
    
    // Strong negatives
    if (['no', 'nop', 'not', 'nunca', 'jamás', 'pendiente', 'falta', 'aun no', 'aún no', 'imposible', 'todavía', 'todavia'].some(w => clean.includes(w))) return false;
    
    return null;
  };

  // --- MAIN LOOP ---

  const runAssistantFlow = async () => {
      if (activeRef.current) return;
      activeRef.current = true;
      setIsActive(true);
      
      // Build queue dynamically to ensure latest props
      const metrics = getMetricsConfig();
      const queue: QuestionStep[] = [];

      // 1. Build Queue with Metrics
      metrics.forEach(m => {
          if (enabledMetrics.includes(m.key) && m.setter) {
              queue.push({ type: 'METRIC', id: m.key, label: m.label, question: m.question, setter: m.setter });
          }
      });

      // 2. Add Goals (Pending ones)
      const pendingGoals = goals?.filter(g => !g.completed) || [];
      if (pendingGoals.length > 0 && onUpdateGoal) {
          // Add transition phrase
          queue.push({ type: 'TRANSITION', label: 'Objetivos', question: p.goalsIntro || "Hablemos de tus objetivos." });
          
          pendingGoals.forEach(g => {
             queue.push({ type: 'GOAL', id: g.id, label: g.text, question: `${t.assistantPrompts.goalAsk} ${g.text}?` });
          });
      }

      // 3. Add Journal
      if (setReflection) {
          queue.push({ type: 'JOURNAL', label: 'Diario', question: p.journalAsk, setter: setReflection });
      }

      const totalSteps = queue.length;
      
      for (let i = 0; i < totalSteps; i++) {
          if (!activeRef.current) break;
          
          const step = queue[i];
          setProgress(Math.round(((i) / totalSteps) * 100)); // Update progress bar
          setCurrentDisplay(step.label);
          setFeedback(null); // Clear previous feedback

          // 1. Ask
          await speak(step.question);
          if (!activeRef.current) break;

          // Handle TRANSITION type (Speak only, no listen)
          if (step.type === 'TRANSITION') {
             continue;
          }

          // 2. Listen
          await new Promise(r => setTimeout(r, 200)); // Mic buffer
          const answer = await listen(1); // 1 retry allowed

          if (!activeRef.current) break;

          // 3. Process & Update State
          if (!answer) {
              // Silence? Skip to next to keep flow moving
              continue;
          }

          let valueRegistered = false;

          if (step.type === 'METRIC' && step.setter) {
              const val = parseNumberInput(answer);
              if (val !== null) {
                  console.log(`Setting ${step.label} to ${val}`);
                  step.setter(val);
                  setFeedback(`Registrado: ${val}`);
                  valueRegistered = true;
              }
          } else if (step.type === 'GOAL' && onUpdateGoal && typeof step.id === 'number') {
              const val = parseBooleanInput(answer);
              if (val !== null) {
                  console.log(`Setting Goal ${step.id} to ${val}`);
                  onUpdateGoal(step.id, val);
                  setFeedback(val ? "Completado" : "Pendiente");
                  valueRegistered = true;
              }
          } else if (step.type === 'JOURNAL' && step.setter) {
              if (answer.length > 3) {
                 const isNo = parseBooleanInput(answer) === false;
                 if (!isNo) {
                    step.setter((prev: string) => prev ? `${prev} ${answer}` : answer);
                    setFeedback("Nota guardada");
                    valueRegistered = true;
                 }
              }
          }

          // 4. Confirm Visually & Auditively
          if (valueRegistered) {
              setStatus('SUCCESS');
              // Short delay to let user see the feedback
              await new Promise(r => setTimeout(r, 800));
          }
      }

      // End Sequence
      if (activeRef.current) {
          setProgress(100);
          setCurrentDisplay("Guardando...");
          setStatus('PROCESSING');
          await speak(p.saving);
          if (onSaveRequest) {
            onSaveRequest();
          }
          await new Promise(r => setTimeout(r, 1000));
          stop();
      }
  };

  const stop = () => {
    activeRef.current = false;
    setIsActive(false);
    synthRef.current?.cancel();
    try { recognitionRef.current?.stop(); } catch(e){}
    setStatus('IDLE');
    setCurrentDisplay("");
    setFeedback(null);
  };

  // --- RENDER ---

  if (!recognitionRef.current && typeof window !== 'undefined') return null;

  return (
    <div className="flex flex-col items-end gap-2">
       {/* Floating Display Bubble */}
       {isActive && (
         <div className="mb-2 bg-white rounded-2xl shadow-xl border border-indigo-100 p-4 w-64 animate-in slide-in-from-bottom-5 fade-in duration-300 relative overflow-hidden">
             
             {/* Progress Bar */}
             <div className="absolute top-0 left-0 h-1 bg-indigo-500 transition-all duration-500 z-10" style={{ width: `${progress}%` }}></div>

             <div className="flex justify-between items-start mb-2 mt-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">{status === 'SUCCESS' ? 'HECHO' : status}</span>
                <span className="text-xs font-bold text-indigo-600">{progress}%</span>
             </div>

             <div className="flex items-center gap-3">
                 <div className={`
                    p-2 rounded-full transition-colors duration-300
                    ${status === 'LISTENING' ? 'bg-red-100 text-red-500 animate-pulse' : ''}
                    ${status === 'SPEAKING' ? 'bg-indigo-50 text-indigo-600' : ''}
                    ${status === 'SUCCESS' ? 'bg-green-100 text-green-600 scale-110' : ''}
                    ${status === 'PROCESSING' ? 'bg-slate-100 text-slate-500' : ''}
                 `}>
                    {status === 'LISTENING' ? <Mic size={20} /> : 
                     (status === 'SPEAKING' ? <Volume2 size={20}/> : 
                     (status === 'SUCCESS' ? <Check size={20} strokeWidth={3}/> : <RefreshCw size={20} className="animate-spin"/>))}
                 </div>
                 
                 <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-800 leading-tight truncate">
                        {currentDisplay || "Iniciando..."}
                    </p>
                    {feedback && (
                        <p className="text-xs font-bold text-green-600 mt-1 animate-in slide-in-from-left-2 fade-in">
                           {feedback}
                        </p>
                    )}
                 </div>
             </div>
         </div>
       )}

       {/* FAB Button */}
       <button
        onClick={isActive ? stop : runAssistantFlow}
        className={`
          flex items-center justify-center w-14 h-14 rounded-full shadow-2xl transition-all transform active:scale-95 border-2 z-50
          ${isActive 
            ? 'bg-white border-red-500 text-red-500 hover:bg-red-50' 
            : 'bg-indigo-600 border-indigo-500 text-white hover:bg-indigo-700 hover:scale-110'
          }
        `}
      >
        {isActive ? <StopCircle size={24} className="fill-current" /> : <Mic size={24} />}
      </button>
    </div>
  );
};

export default AppGuideAssistant;
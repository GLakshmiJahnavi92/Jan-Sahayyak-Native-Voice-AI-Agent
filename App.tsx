
import React, { useState, useRef, useCallback, useEffect } from 'react';
import { GoogleGenAI, Modality, LiveServerMessage } from '@google/genai';
import { SYSTEM_INSTRUCTION } from './constants';
import { searchSchemesTool, checkEligibilityTool, handleToolCall } from './services/tools';
import { decode, decodeAudioData, createBlob } from './services/audio-utils';
import { AgentLog, AgentStatus } from './types';

// Global singletons for audio contexts to avoid recreate issues
const INPUT_SAMPLE_RATE = 16000;
const OUTPUT_SAMPLE_RATE = 24000;

export default function App() {
  const [status, setStatus] = useState<AgentStatus>(AgentStatus.IDLE);
  const [logs, setLogs] = useState<AgentLog[]>([]);
  const [isSessionActive, setIsSessionActive] = useState(false);
  const [transcription, setTranscription] = useState<string>("");

  const inputAudioContextRef = useRef<AudioContext | null>(null);
  const outputAudioContextRef = useRef<AudioContext | null>(null);
  const sessionRef = useRef<any>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const addLog = useCallback((type: AgentLog['type'], message: string) => {
    setLogs(prev => [{
      timestamp: new Date().toLocaleTimeString(),
      type,
      message
    }, ...prev.slice(0, 49)]);
  }, []);

  const cleanupSession = useCallback(() => {
    if (sessionRef.current) {
      sessionRef.current.close();
      sessionRef.current = null;
    }
    if (inputAudioContextRef.current) {
      inputAudioContextRef.current.close();
      inputAudioContextRef.current = null;
    }
    if (outputAudioContextRef.current) {
      outputAudioContextRef.current.close();
      outputAudioContextRef.current = null;
    }
    sourcesRef.current.forEach(s => s.stop());
    sourcesRef.current.clear();
    setIsSessionActive(false);
    setStatus(AgentStatus.IDLE);
    addLog('system', 'Session ended.');
  }, [addLog]);

  const startSession = async () => {
    try {
      addLog('system', 'Initializing Jan Sahayyak Agent...');
      setStatus(AgentStatus.THINKING);

      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
      
      const inputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: INPUT_SAMPLE_RATE });
      const outputCtx = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: OUTPUT_SAMPLE_RATE });
      inputAudioContextRef.current = inputCtx;
      outputAudioContextRef.current = outputCtx;

      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks: {
          onopen: () => {
            addLog('system', 'Connection established. Waiting for your voice...');
            setIsSessionActive(true);
            setStatus(AgentStatus.LISTENING);

            const source = inputCtx.createMediaStreamSource(stream);
            const scriptProcessor = inputCtx.createScriptProcessor(4096, 1, 1);
            
            scriptProcessor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const pcmBlob = createBlob(inputData);
              sessionPromise.then(session => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
            };
            source.connect(scriptProcessor);
            scriptProcessor.connect(inputCtx.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
            // Audio Output Handling
            const audioData = message.serverContent?.modelTurn?.parts[0]?.inlineData?.data;
            if (audioData) {
              setStatus(AgentStatus.SPEAKING);
              const buffer = await decodeAudioData(decode(audioData), outputCtx, OUTPUT_SAMPLE_RATE, 1);
              const source = outputCtx.createBufferSource();
              source.buffer = buffer;
              source.connect(outputCtx.destination);
              
              nextStartTimeRef.current = Math.max(nextStartTimeRef.current, outputCtx.currentTime);
              source.start(nextStartTimeRef.current);
              nextStartTimeRef.current += buffer.duration;
              
              sourcesRef.current.add(source);
              source.onended = () => {
                sourcesRef.current.delete(source);
                if (sourcesRef.current.size === 0) {
                  setStatus(AgentStatus.LISTENING);
                }
              };
            }

            // Interrupt Handling
            if (message.serverContent?.interrupted) {
              addLog('system', 'User interrupted. Resetting output buffer.');
              sourcesRef.current.forEach(s => s.stop());
              sourcesRef.current.clear();
              nextStartTimeRef.current = 0;
            }

            // Transcription
            if (message.serverContent?.inputTranscription) {
              setTranscription(prev => (prev + " " + message.serverContent?.inputTranscription?.text).trim());
            }

            // Function Calling (Agentic Loop)
            if (message.toolCall) {
              for (const fc of message.toolCall.functionCalls) {
                addLog('executor', `Calling tool: ${fc.name}`);
                const result = handleToolCall(fc.name, fc.args);
                addLog('evaluator', `Tool result: ${JSON.stringify(result).substring(0, 100)}...`);
                
                sessionPromise.then(session => {
                  session.sendToolResponse({
                    functionResponses: {
                      id: fc.id,
                      name: fc.name,
                      response: { result }
                    }
                  });
                });
              }
            }
          },
          onerror: (e) => {
            console.error('API Error:', e);
            addLog('system', 'API Error occurred. Resetting session.');
            cleanupSession();
          },
          onclose: () => {
            addLog('system', 'Connection closed by server.');
            cleanupSession();
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: SYSTEM_INSTRUCTION,
          tools: [{ functionDeclarations: [searchSchemesTool, checkEligibilityTool] }],
          inputAudioTranscription: {},
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } }
          }
        }
      });

      sessionRef.current = await sessionPromise;

    } catch (err) {
      console.error(err);
      addLog('system', 'Initialization failed. Ensure mic permissions are granted.');
      setStatus(AgentStatus.ERROR);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center p-4 md:p-8">
      {/* Header */}
      <header className="w-full max-w-4xl flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-600 p-2 rounded-lg text-white">
            <i className="fas fa-robot text-2xl"></i>
          </div>
          <div>
            <h1 className="text-2xl font-bold text-slate-800">जन सहायक (Jan Sahayyak)</h1>
            <p className="text-sm text-slate-500 font-medium">Native Voice Service Agent</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className={`h-3 w-3 rounded-full ${isSessionActive ? 'bg-green-500 animate-pulse' : 'bg-red-400'}`}></span>
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {isSessionActive ? 'Live' : 'Offline'}
          </span>
        </div>
      </header>

      <main className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-2 gap-8 flex-1">
        {/* Interaction Panel */}
        <section className="bg-white rounded-3xl shadow-xl p-8 flex flex-col items-center justify-center relative overflow-hidden border border-slate-100">
          <div className="z-10 text-center">
            <div className={`w-32 h-32 rounded-full flex items-center justify-center mb-6 transition-all duration-500 relative ${
              status === AgentStatus.LISTENING ? 'bg-indigo-100 pulse-ring' : 
              status === AgentStatus.SPEAKING ? 'bg-emerald-100 shadow-emerald-200 shadow-2xl' :
              status === AgentStatus.THINKING ? 'bg-amber-100' : 'bg-slate-100'
            }`}>
              <i className={`fas ${
                status === AgentStatus.LISTENING ? 'fa-microphone text-indigo-600' :
                status === AgentStatus.SPEAKING ? 'fa-volume-up text-emerald-600' :
                status === AgentStatus.THINKING ? 'fa-cog fa-spin text-amber-600' :
                'fa-microphone-slash text-slate-400'
              } text-4xl`}></i>
            </div>
            
            <h2 className="text-xl font-bold text-slate-700 mb-2">
              {status === AgentStatus.IDLE && "Ready to help"}
              {status === AgentStatus.LISTENING && "सुन रहा हूँ... (Listening)"}
              {status === AgentStatus.THINKING && "सोच रहा हूँ... (Thinking)"}
              {status === AgentStatus.SPEAKING && "बोल रहा हूँ... (Speaking)"}
            </h2>
            <p className="text-slate-500 text-sm mb-8 px-6 italic">
              "मुझे सरकारी योजनाओं के बारे में बताएं"
            </p>

            <button
              onClick={isSessionActive ? cleanupSession : startSession}
              className={`px-10 py-4 rounded-full font-bold text-white transition-all transform active:scale-95 shadow-lg ${
                isSessionActive ? 'bg-red-500 hover:bg-red-600' : 'bg-indigo-600 hover:bg-indigo-700'
              }`}
            >
              {isSessionActive ? 'End Session' : 'Start Conversation'}
            </button>
          </div>

          {/* Visualization Placeholder */}
          <div className="absolute bottom-0 left-0 w-full h-24 bg-gradient-to-t from-slate-50 to-transparent flex items-end justify-center pb-4 opacity-50">
            {status === AgentStatus.SPEAKING && (
              <div className="flex gap-1 items-end h-12">
                {[1,2,3,4,5,6,7,8].map(i => (
                  <div key={i} className="w-1.5 bg-emerald-400 rounded-full animate-bounce" style={{animationDelay: `${i*0.1}s`, height: `${Math.random()*100}%`}}></div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Intelligence Log (Planner-Executor-Evaluator Monitoring) */}
        <section className="bg-slate-900 rounded-3xl shadow-xl p-6 flex flex-col h-[500px]">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-white font-bold flex items-center gap-2">
              <i className="fas fa-brain text-indigo-400"></i> Agent Reasoning Logs
            </h3>
            <span className="text-[10px] bg-slate-800 text-slate-400 px-2 py-1 rounded">REAL-TIME</span>
          </div>

          <div className="flex-1 overflow-y-auto space-y-4 pr-2 custom-scrollbar">
            {logs.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-slate-500 text-sm text-center p-8">
                <i className="fas fa-terminal mb-3 text-2xl opacity-20"></i>
                Waiting for interaction to start thinking process...
              </div>
            ) : (
              logs.map((log, idx) => (
                <div key={idx} className="border-l-2 border-slate-700 pl-4 py-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold uppercase ${
                      log.type === 'planner' ? 'bg-purple-900 text-purple-200' :
                      log.type === 'executor' ? 'bg-blue-900 text-blue-200' :
                      log.type === 'evaluator' ? 'bg-emerald-900 text-emerald-200' :
                      'bg-slate-700 text-slate-300'
                    }`}>
                      {log.type}
                    </span>
                    <span className="text-slate-500 text-[10px]">{log.timestamp}</span>
                  </div>
                  <p className="text-slate-300 text-xs leading-relaxed font-mono">
                    {log.message}
                  </p>
                </div>
              ))
            )}
          </div>

          {transcription && (
            <div className="mt-4 p-3 bg-slate-800 rounded-xl border border-slate-700">
              <p className="text-slate-400 text-[10px] uppercase font-bold mb-1">Last Speech Input</p>
              <p className="text-slate-200 text-sm italic">"{transcription}"</p>
            </div>
          )}
        </section>
      </main>

      <footer className="mt-12 text-slate-400 text-sm flex flex-col items-center gap-2">
        <p>© 2024 Jan Sahayyak AI - Welfare at your Voice</p>
        <div className="flex gap-4">
          <span className="flex items-center gap-1"><i className="fas fa-shield-alt text-xs"></i> Secure</span>
          <span className="flex items-center gap-1"><i className="fas fa-globe-asia text-xs"></i> Native Support</span>
        </div>
      </footer>
    </div>
  );
}

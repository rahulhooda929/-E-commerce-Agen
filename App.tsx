import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality, FunctionDeclaration, Type, LiveSession } from '@google/genai';
import { Product, Order, ConnectionStatus } from './types';
import { CATALOG, SYSTEM_INSTRUCTION } from './constants';
import { commerceService } from './services/commerceService';
import { arrayBufferToBase64, base64ToBytes, decodeAudioData, float32ToPCM16 } from './utils/audioUtils';
import ProductCard from './components/ProductCard';
import OrderList from './components/OrderList';
import AudioVisualizer from './components/AudioVisualizer';

// --- Tool Declarations ---
const listProductsTool: FunctionDeclaration = {
  name: 'listProducts',
  description: 'List products from the catalog with optional filters.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      category: { type: Type.STRING, description: 'Category to filter by (e.g., mug, apparel)' },
      maxPrice: { type: Type.NUMBER, description: 'Maximum price filter' },
      color: { type: Type.STRING, description: 'Color filter' }
    }
  }
};

const createOrderTool: FunctionDeclaration = {
  name: 'createOrder',
  description: 'Create a new order for specific products.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      items: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            productId: { type: Type.STRING, description: 'The exact ID of the product' },
            quantity: { type: Type.INTEGER, description: 'Quantity to order' }
          },
          required: ['productId', 'quantity']
        }
      }
    },
    required: ['items']
  }
};

const getLastOrderTool: FunctionDeclaration = {
  name: 'getLastOrder',
  description: 'Get details of the most recent order placed in this session.',
  parameters: {
    type: Type.OBJECT,
    properties: {}
  }
};

const tools = [{ functionDeclarations: [listProductsTool, createOrderTool, getLastOrderTool] }];

export default function App() {
  const [status, setStatus] = useState<ConnectionStatus>('disconnected');
  const [orders, setOrders] = useState<Order[]>([]);
  const [products] = useState<Product[]>(CATALOG);
  const [isMicMuted, setIsMicMuted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Audio Context Refs
  const inputContextRef = useRef<AudioContext | null>(null);
  const outputContextRef = useRef<AudioContext | null>(null);
  const inputAnalyserRef = useRef<AnalyserNode | null>(null);
  const outputAnalyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  
  // Session & Playback Refs
  const sessionRef = useRef<LiveSession | null>(null); // To store the session object from connect
  const nextStartTimeRef = useRef<number>(0);
  const audioSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  
  // Force update orders helper
  const refreshOrders = useCallback(() => {
    setOrders(commerceService.getAllOrders());
  }, []);

  const connect = async () => {
    if (!process.env.API_KEY) {
      setErrorMsg("API Key not found in environment variables.");
      return;
    }

    try {
      setStatus('connecting');
      setErrorMsg(null);

      // 1. Setup Audio Inputs
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const AudioContext = window.AudioContext || (window as any).webkitAudioContext;
      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      
      inputContextRef.current = inputCtx;
      outputContextRef.current = outputCtx;

      // Input Analyser
      const inputAnalyser = inputCtx.createAnalyser();
      inputAnalyser.fftSize = 256;
      inputAnalyserRef.current = inputAnalyser;

      // Output Analyser
      const outputAnalyser = outputCtx.createAnalyser();
      outputAnalyser.fftSize = 256;
      outputAnalyserRef.current = outputAnalyser;

      // 2. Initialize GenAI Client
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      // 3. Connect to Live API
      const sessionPromise = ai.live.connect({
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        config: {
          responseModalities: [Modality.AUDIO],
          systemInstruction: SYSTEM_INSTRUCTION,
          tools: tools,
        },
        callbacks: {
          onopen: () => {
            console.log("Live API Connected");
            setStatus('connected');

            // Setup Microphone Stream Processing
            const source = inputCtx.createMediaStreamSource(stream);
            sourceNodeRef.current = source;
            
            // Note: ScriptProcessor is deprecated but required for raw PCM access in this context easily
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;

            processor.onaudioprocess = (e) => {
              if (isMicMuted) return; // Simple mute implementation
              const inputData = e.inputBuffer.getChannelData(0);
              
              // Downsample/Convert to PCM16
              const pcm16Data = float32ToPCM16(inputData);
              const base64Data = arrayBufferToBase64(pcm16Data);

              sessionPromise.then(session => {
                session.sendRealtimeInput({
                  media: {
                    mimeType: 'audio/pcm;rate=16000',
                    data: base64Data
                  }
                });
              });
            };

            source.connect(inputAnalyser);
            inputAnalyser.connect(processor);
            processor.connect(inputCtx.destination);
          },
          onmessage: async (msg: LiveServerMessage) => {
            // Handle Audio Output
            const audioData = msg.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (audioData) {
              const ctx = outputContextRef.current;
              if (ctx) {
                 const bytes = base64ToBytes(audioData);
                 const buffer = await decodeAudioData(bytes, ctx);

                 const source = ctx.createBufferSource();
                 source.buffer = buffer;
                 
                 // Connect to analyser then destination
                 if (outputAnalyserRef.current) {
                    source.connect(outputAnalyserRef.current);
                    outputAnalyserRef.current.connect(ctx.destination);
                 } else {
                    source.connect(ctx.destination);
                 }

                 // Scheduling
                 const currentTime = ctx.currentTime;
                 const startTime = Math.max(nextStartTimeRef.current, currentTime);
                 source.start(startTime);
                 nextStartTimeRef.current = startTime + buffer.duration;
                 
                 audioSourcesRef.current.add(source);
                 source.onended = () => {
                   audioSourcesRef.current.delete(source);
                 };
              }
            }

            // Handle Interruption
            if (msg.serverContent?.interrupted) {
              console.log("Model interrupted");
              audioSourcesRef.current.forEach(src => {
                try { src.stop(); } catch(e) {}
              });
              audioSourcesRef.current.clear();
              nextStartTimeRef.current = 0;
            }

            // Handle Tool Calls
            if (msg.toolCall) {
              console.log("Tool Call received:", msg.toolCall);
              const functionResponses = [];
              
              for (const fc of msg.toolCall.functionCalls) {
                let result: any = { error: "Unknown tool" };
                
                try {
                  if (fc.name === 'listProducts') {
                    const filters = fc.args as any;
                    console.log("Listing products with filters:", filters);
                    const products = commerceService.listProducts(filters);
                    result = products; 
                  } else if (fc.name === 'createOrder') {
                    const args = fc.args as any;
                    console.log("Creating order with items:", args.items);
                    const order = commerceService.createOrder(args.items);
                    refreshOrders(); // Update UI
                    result = order;
                  } else if (fc.name === 'getLastOrder') {
                    const order = commerceService.getLastOrder();
                    result = order || { message: "No orders found." };
                  }
                } catch (e: any) {
                    console.error("Tool execution error:", e);
                    result = { error: e.message };
                }

                functionResponses.push({
                  id: fc.id,
                  name: fc.name,
                  response: { result: result } // Result must be object
                });
              }

              // Send response back
              sessionPromise.then(session => {
                session.sendToolResponse({
                  functionResponses: functionResponses
                });
              });
            }
          },
          onclose: () => {
            console.log("Session closed");
            setStatus('disconnected');
          },
          onerror: (err) => {
            console.error("Session error:", err);
            setErrorMsg("Connection error. Please try again.");
            setStatus('error');
          }
        }
      });
      
      // Store session reference
      sessionRef.current = await sessionPromise;
      
    } catch (e: any) {
      console.error(e);
      setStatus('error');
      setErrorMsg(e.message || "Failed to connect");
    }
  };

  const disconnect = () => {
    // 1. Close session
    // Unfortunately session.close() isn't always exposed directly on the interface in some versions,
    // but assuming standard WebSocket behavior or library method if available. 
    // The library doc says `session.close()` in system prompt.
    /* @ts-ignore */
    if (sessionRef.current && typeof sessionRef.current.close === 'function') {
        /* @ts-ignore */
        sessionRef.current.close();
    }
    
    // 2. Stop audio contexts
    inputContextRef.current?.close();
    outputContextRef.current?.close();
    
    // 3. Stop tracks
    if (sourceNodeRef.current) {
        sourceNodeRef.current.mediaStream.getTracks().forEach(t => t.stop());
    }
    if (processorRef.current) {
        processorRef.current.disconnect();
    }

    // 4. Reset state
    setStatus('disconnected');
    inputContextRef.current = null;
    outputContextRef.current = null;
    sessionRef.current = null;
    nextStartTimeRef.current = 0;
  };

  const toggleMute = () => {
    setIsMicMuted(!isMicMuted);
  };

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      disconnect();
    };
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 rounded-lg p-1.5">
              <svg className="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
              </svg>
            </div>
            <h1 className="text-xl font-bold text-gray-900 tracking-tight">ACP Voice Shopper</h1>
          </div>
          <div className="flex items-center gap-4">
             <div className="text-sm text-gray-500 hidden sm:block">
                 Powered by Gemini Live API
             </div>
             <a href="#" className="text-indigo-600 hover:text-indigo-700 font-medium text-sm">Docs</a>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Column: Product Catalog */}
        <section className="lg:col-span-7 space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold text-gray-800">Available Products</h2>
            <span className="text-xs font-medium bg-gray-100 text-gray-600 px-2 py-1 rounded-full">
              {products.length} Items
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            {products.map(p => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>

        {/* Right Column: Assistant Interface */}
        <section className="lg:col-span-5 space-y-6 flex flex-col h-full">
            
            {/* Assistant Card */}
            <div className="bg-white rounded-xl shadow-lg border border-gray-200 overflow-hidden sticky top-24">
                <div className="p-6 bg-gradient-to-br from-indigo-500 to-purple-600 text-white">
                   <div className="flex justify-between items-start mb-4">
                       <div>
                           <h2 className="text-xl font-bold">Shopping Assistant</h2>
                           <p className="text-indigo-100 text-sm opacity-90">"I'm looking for a black hoodie..."</p>
                       </div>
                       <div className={`w-3 h-3 rounded-full animate-pulse ${status === 'connected' ? 'bg-green-400' : status === 'connecting' ? 'bg-yellow-400' : 'bg-red-400'}`}></div>
                   </div>
                   
                   {/* Visualizer */}
                   <div className="mb-6">
                        <div className="relative rounded-lg overflow-hidden bg-black/20 backdrop-blur-sm p-2 border border-white/10">
                            {status === 'connected' ? (
                                <AudioVisualizer 
                                    analyser={outputAnalyserRef.current} // Visualizing output (assistant voice)
                                    isActive={true}
                                    color="#818cf8"
                                />
                            ) : (
                                <div className="h-20 flex items-center justify-center text-white/50 text-sm">
                                    {status === 'disconnected' ? 'Ready to connect' : 'Connecting...'}
                                </div>
                            )}
                        </div>
                        {/* Mic Visualizer (Smaller) */}
                        {status === 'connected' && (
                             <div className="mt-2 h-1 bg-white/20 rounded-full overflow-hidden">
                                 {/* Simple CSS animation or just a static bar for mic presence */}
                                 <div className={`h-full bg-green-400 transition-all duration-100 ${isMicMuted ? 'w-0' : 'w-1/2 animate-pulse'}`}></div>
                             </div>
                        )}
                   </div>

                   {/* Controls */}
                   <div className="flex gap-3">
                       {status === 'disconnected' || status === 'error' ? (
                           <button 
                                onClick={connect}
                                className="flex-1 bg-white text-indigo-600 font-bold py-3 px-4 rounded-lg hover:bg-indigo-50 transition-colors shadow-sm flex justify-center items-center gap-2"
                           >
                               <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                               </svg>
                               Start Session
                           </button>
                       ) : (
                           <>
                               <button 
                                    onClick={toggleMute}
                                    className={`flex-1 font-bold py-3 px-4 rounded-lg transition-colors shadow-sm border ${isMicMuted ? 'bg-red-500 text-white border-red-600' : 'bg-white/10 text-white border-white/20 hover:bg-white/20'}`}
                               >
                                   {isMicMuted ? 'Unmute' : 'Mute Mic'}
                               </button>
                               <button 
                                    onClick={disconnect}
                                    className="flex-1 bg-white/10 text-white border border-white/20 font-bold py-3 px-4 rounded-lg hover:bg-red-500/80 hover:border-red-500 transition-colors shadow-sm"
                               >
                                   End
                               </button>
                           </>
                       )}
                   </div>
                   {errorMsg && (
                       <div className="mt-4 p-2 bg-red-500/20 border border-red-500/40 rounded text-red-100 text-sm text-center">
                           {errorMsg}
                       </div>
                   )}
                </div>

                {/* Orders / Cart Section */}
                <div className="p-6 bg-gray-50 min-h-[300px]">
                    <div className="flex items-center justify-between mb-4">
                        <h3 className="font-semibold text-gray-700">Recent Orders</h3>
                        <span className="text-xs text-gray-400">In-Memory Session</span>
                    </div>
                    <OrderList orders={orders} />
                </div>
            </div>

        </section>
      </main>
    </div>
  );
}
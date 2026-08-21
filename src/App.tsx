import { useState, useEffect, useRef, useCallback } from 'react';
import { Mic, Square, Sparkles, Copy, Trash2, Check, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { optimizePrompt } from './lib/optimize';
import { useSettings } from './hooks/useSettings';
import { ControlBar } from './components/ControlBar';
import { TemplateTooltip, type TooltipState } from './components/TemplateTooltip';
import { Toast, useToast } from './components/Toast';
import {
  MAX_USER_INPUT_LENGTH,
  PROMPT_TEMPLATES,
} from '../lib/prompt-templates';

const EXAMPLE_PROMPT =
  '你是可穿戴 Band 用户研究与产品策略分析师。基于 Garmin / Fitbit / WHOOP / Helio 在 Trustpilot、Reddit、Amazon、YouTube 的已筛选 VOC，输出中文洞察报告，找未满足需求与产品机会。';

const EXAMPLE_OUTPUT = `假设：用户希望生成一份关于可穿戴设备（如 Garmin、Fitbit、WHOOP 和 Helio）在 Trustpilot、Reddit、Amazon 和 YouTube 上的用户反馈分析报告。

目标：基于已筛选的用户意见和评论（VOC），输出中文洞察报告，识别未满足的需求与潜在的产品机会。

具体要求：
1. 技术栈：Python 或 R 语言进行数据处理和分析。
2. 数据来源：Trustpilot、Reddit、Amazon 和 YouTube 上关于 Garmin、Fitbit、WHOOP 和 Helio 的用户反馈。
3. 分析内容：
   - 用户满意度评分
   - 主要问题与痛点
   - 特色功能的受欢迎程度
   - 产品改进建议
4. 报告形式：Word 文档或 PDF，包含图表和文字分析。
5. 代码风格与注释要求：清晰、规范，并附有详细的注释说明数据处理步骤。

约束：
- 不得引入用户未提及的功能。
- 必须兼容 Python 或 R 语言的常用库（如 pandas、matplotlib）。
- 不要擅自改动原始数据，仅进行分析和报告撰写。

待确认：
1. 是否需要对特定关键词或评论进行筛选？
2. 报告的具体格式要求是什么？
3. 分析的时间范围是多久？`;

// Type definitions for Web Speech API
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList;
  resultIndex: number;
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start(): void;
  stop(): void;
  onresult: (event: SpeechRecognitionEvent) => void;
  onerror: (event: any) => void;
  onend: () => void;
}

declare global {
  interface Window {
    SpeechRecognition: any;
    webkitSpeechRecognition: any;
  }
}

export default function App() {
  const [isRecording, setIsRecording] = useState(false);
  const [status, setStatus] = useState<'idle' | 'recording' | 'processing'>('idle');
  const [rawInput, setRawInput] = useState('');
  const [interimInput, setInterimInput] = useState('');
  const [refinedPrompt, setRefinedPrompt] = useState('');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const [showExamples, setShowExamples] = useState(true);

  const { settings, updateSettings } = useSettings();
  const { toast, showToast } = useToast();

  const recognitionRef = useRef<SpeechRecognition | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const tooltipTimerRef = useRef<number | null>(null);

  const handleTooltipChange = useCallback((next: TooltipState | null) => {
    if (tooltipTimerRef.current !== null) {
      window.clearTimeout(tooltipTimerRef.current);
      tooltipTimerRef.current = null;
    }

    if (next) {
      setTooltip(next);
      return;
    }

    // 留出时间让鼠标从按钮跨过间隙移入提示词原文区域
    tooltipTimerRef.current = window.setTimeout(() => {
      setTooltip(null);
      tooltipTimerRef.current = null;
    }, 180);
  }, []);

  const keepTooltipOpen = useCallback(() => {
    if (tooltipTimerRef.current !== null) {
      window.clearTimeout(tooltipTimerRef.current);
      tooltipTimerRef.current = null;
    }
  }, []);

  // Initialize Speech Recognition once on mount
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError('您的浏览器不支持 Web Speech API，请使用 Chrome 浏览器。');
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'zh-CN';

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      let interimTranscript = '';
      let newFinalTranscript = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          newFinalTranscript += transcript;
        } else {
          interimTranscript += transcript;
        }
      }

      if (newFinalTranscript) {
        setRawInput(prev => {
          const trimmed = prev.trim();
          if (!trimmed) return newFinalTranscript;

          const isChinese = /[\u4e00-\u9fa5]/.test(newFinalTranscript);
          const lastChar = trimmed.slice(-1);
          
          // Check if punctuation is needed
          const hasPunc = /[，。？！,.?!]$/.test(lastChar);
          const punc = isChinese ? '，' : ', ';
          
          const needsSpace = !isChinese && !/[\u4e00-\u9fa5]/.test(lastChar) && !hasPunc;
          
          return trimmed + (hasPunc ? '' : punc) + (needsSpace ? ' ' : '') + newFinalTranscript;
        });
        setInterimInput('');
      } else {
        setInterimInput(interimTranscript);
      }
    };

    recognition.onerror = (event: any) => {
      // Ignore 'aborted' as it often happens during intentional stops
      if (event.error === 'aborted') return;
      
      if (event.error === 'not-allowed') {
        setError('麦克风权限被拒绝，请在浏览器设置中开启。');
      } else {
        console.error('Speech recognition error', event.error);
      }
      
      setIsRecording(false);
      setStatus('idle');
    };

    recognition.onend = () => {
      // Only restart if we are still supposed to be recording
      // Use a functional check or a ref if needed, but here we'll check the state
      // Note: Since this is inside a useEffect with [] deps, we need a ref for isRecording
    };

    recognitionRef.current = recognition;

    return () => {
      recognition.stop();
    };
  }, []);

  // Use a ref to keep track of isRecording for the onend callback
  const isRecordingRef = useRef(isRecording);
  useEffect(() => {
    isRecordingRef.current = isRecording;
  }, [isRecording]);

  // 快捷键回调里读取最新状态，避免重复提交
  const statusRef = useRef(status);
  useEffect(() => {
    statusRef.current = status;
  }, [status]);

  // Handle auto-restart logic separately to avoid closure issues
  useEffect(() => {
    if (!recognitionRef.current) return;
    
    recognitionRef.current.onend = () => {
      if (isRecordingRef.current) {
        try {
          recognitionRef.current?.start();
        } catch (e) {
          console.error('Failed to restart recognition', e);
        }
      }
    };
  }, []);

  const startRecording = () => {
    setError(null);
    setShowExamples(false);
    setRawInput('');
    setInterimInput('');
    setRefinedPrompt('');
    setIsRecording(true);
    setStatus('recording');
    try {
      recognitionRef.current?.start();
    } catch (e) {
      console.error('Recognition already started or failed', e);
    }
  };

  const stopRecording = () => {
    setIsRecording(false);
    setStatus('idle');
    recognitionRef.current?.stop();
    setInterimInput('');
    
    // Simple heuristic to add punctuation to the end if missing
    setRawInput(prev => {
      const trimmed = prev.trim();
      if (trimmed && !/[。？！.?!]$/.test(trimmed)) {
        const isChinese = /[\u4e00-\u9fa5]/.test(trimmed);
        return trimmed + (isChinese ? '。' : '.');
      }
      return trimmed;
    });
  };

  // Auto-scroll textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.scrollTop = textareaRef.current.scrollHeight;
    }
  }, [rawInput]);

  const handleOptimize = useCallback(async () => {
    const input = rawInput.trim();
    if (!input) {
      showToast('请先输入或录入你的想法', 'warning');
      return;
    }
    if (input.length > MAX_USER_INPUT_LENGTH) {
      showToast(
        `输入过长（${input.length} 字），请精简到 ${MAX_USER_INPUT_LENGTH} 字以内`,
        'warning',
        3600,
      );
      return;
    }
    if (statusRef.current === 'processing') return;

    setStatus('processing');
    setError(null);
    setRefinedPrompt('');

    try {
      const refined = await optimizePrompt({
        userInput: input,
        promptType: settings.promptType,
        temperature: settings.temperature,
        model: settings.model || undefined,
      });
      setRefinedPrompt(refined);
      showToast('优化完成', 'success');
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : '优化失败，请检查网络或 API Key 配置。';
      console.error(err);
      setError(message);
      showToast(message, 'error', 4000);
    } finally {
      setStatus('idle');
    }
  }, [rawInput, settings, showToast]);

  // Ctrl/Cmd + Enter 触发优化
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        void handleOptimize();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleOptimize]);

  const copyToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(refinedPrompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      showToast('已复制到剪贴板', 'success');
    } catch {
      showToast('复制失败，请手动选择文本复制', 'error', 3200);
    }
  };

  const clearAll = () => {
    setRawInput('');
    setInterimInput('');
    setRefinedPrompt('');
    setError(null);
    setShowExamples(true);
  };

  const currentTemplateLabel =
    settings.promptType === 'custom'
      ? PROMPT_TEMPLATES.default.label
      : PROMPT_TEMPLATES[settings.promptType].label;

  return (
    <div className="flex flex-col h-screen w-full bg-[#F8FAFC] p-6 gap-6 overflow-hidden select-none">
      {/* Header */}
      <header className="flex items-center justify-between brutalist-card p-4 px-8 shrink-0 bg-white">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-black rounded-2xl flex items-center justify-center shadow-[4px_4px_0px_0px_rgba(0,0,0,1)]">
            <div className={`w-4 h-4 rounded-full ${
              status === 'recording' ? 'bg-green-400 animate-pulse' : 
              status === 'processing' ? 'bg-yellow-400' : 'bg-slate-400'
            }`} />
          </div>
          <div>
            <h1 className="text-2xl font-black tracking-tight uppercase">Vibe Prompt Assistant</h1>
            <div className="flex items-center gap-2">
              <span className={`text-xs font-bold uppercase tracking-widest px-2 py-0.5 rounded border-2 border-black ${
                status === 'recording' ? 'bg-green-100 text-green-700' : 
                status === 'processing' ? 'bg-yellow-100 text-yellow-700' : 'bg-slate-100 text-slate-500'
              }`}>
                {status === 'idle' ? 'IDLE' : status === 'recording' ? 'RECORDING' : 'PROCESSING'}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <AnimatePresence mode="wait">
            {!isRecording ? (
              <motion.button
                key="start"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                onClick={startRecording}
                className="brutalist-button flex items-center gap-2 px-8 py-3 rounded-xl font-black text-white bg-black hover:bg-slate-800"
              >
                <Mic size={20} strokeWidth={3} />
                开始录音
              </motion.button>
            ) : (
              <motion.button
                key="stop"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                onClick={stopRecording}
                className="brutalist-button flex items-center gap-2 px-8 py-3 rounded-xl font-black text-white bg-red-500 hover:bg-red-600"
              >
                <Square size={20} fill="currentColor" />
                停止录音
              </motion.button>
            )}
          </AnimatePresence>
          
          <button
            onClick={clearAll}
            className="brutalist-button p-3 rounded-xl bg-white hover:bg-slate-50"
            title="清空内容"
          >
            <Trash2 size={20} strokeWidth={2.5} />
          </button>
        </div>
      </header>

      {/* Error Message */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="bg-red-50 border-2 border-red-500 p-3 rounded-xl flex items-center gap-3 text-red-700 font-bold text-sm mx-2"
          >
            <AlertCircle size={18} />
            {error}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Control Bar: 模板 / 温度 / 模型 */}
      <ControlBar
        settings={settings}
        disabled={status === 'processing'}
        onChange={updateSettings}
        onTooltipChange={handleTooltipChange}
      />

      {/* Main Content: Split Screen */}
      <main className="flex flex-1 gap-6 overflow-hidden">
        {/* Left Panel: Raw Input (Editable) */}
        <section className="flex-1 flex flex-col brutalist-card overflow-hidden bg-white">
          <div className="p-4 border-b-4 border-black flex items-center justify-between shrink-0">
            <h2 className="font-black text-lg flex items-center gap-2 uppercase">
              <span className="w-3 h-3 bg-blue-500 border-2 border-black rounded-full" />
              实时语音转录
            </h2>
            <span
              className={`text-[10px] font-black uppercase tracking-[0.2em] tabular-nums ${
                rawInput.length > MAX_USER_INPUT_LENGTH
                  ? 'text-red-500'
                  : 'text-slate-400'
              }`}
            >
              {rawInput.length} / {MAX_USER_INPUT_LENGTH}
            </span>
          </div>
          <div className="flex-1 relative bg-[#1E1E1E] overflow-hidden">
            {showExamples && !rawInput && !interimInput && !isRecording && (
              <div
                className="absolute z-10 pointer-events-none left-6 right-6 top-6 p-4 rounded-xl border-2 border-slate-600/70 bg-slate-700/50 backdrop-blur-sm text-left opacity-70"
              >
                <span className="block mb-2 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                  输入示例
                </span>
                <span className="block text-sm leading-relaxed text-slate-300">
                  {EXAMPLE_PROMPT}
                </span>
              </div>
            )}
            <textarea
              ref={textareaRef}
              value={rawInput + interimInput}
              onFocus={() => setShowExamples(false)}
              onChange={(e) => {
                const val = e.target.value;
                if (interimInput && val.endsWith(interimInput)) {
                  setRawInput(val.slice(0, val.length - interimInput.length));
                } else {
                  setRawInput(val);
                }
              }}
              placeholder={isRecording ? "正在倾听您的想法..." : ""}
              className="w-full h-full p-6 font-mono text-base bg-transparent text-slate-200 resize-none outline-none leading-relaxed selection:bg-blue-500 selection:text-white"
            />
            {isRecording && (
              <div className="absolute bottom-4 right-4 flex gap-1">
                {[0, 1, 2].map(i => (
                  <motion.div
                    key={i}
                    animate={{ scaleY: [1, 2.5, 1] }}
                    transition={{ duration: 0.5, repeat: Infinity, delay: i * 0.1 }}
                    className="w-1 h-4 bg-blue-500 rounded-full"
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right Panel: AI Refined */}
        <section className="flex-1 flex flex-col brutalist-card overflow-hidden bg-white">
          <div className="p-4 border-b-4 border-black flex items-center justify-between shrink-0">
            <h2 className="font-black text-lg flex items-center gap-2 uppercase">
              <span className="w-3 h-3 bg-emerald-500 border-2 border-black rounded-full" />
              Vibe Coding Prompt
            </h2>
            <div className="flex gap-3">
              <button
                onClick={handleOptimize}
                disabled={!rawInput.trim() || status === 'processing'}
                title="快捷键 Ctrl / ⌘ + Enter"
                className={`brutalist-button flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-black uppercase transition-all ${
                  !rawInput.trim() || status === 'processing' 
                    ? 'bg-slate-100 text-slate-400 border-slate-300 shadow-none pointer-events-none' 
                    : 'bg-[#FFD700] text-black hover:bg-[#FFC700]'
                }`}
              >
                <Sparkles size={16} strokeWidth={3} />
                一键优化
              </button>
              
              {refinedPrompt && (
                <button
                  onClick={copyToClipboard}
                  className="brutalist-button flex items-center gap-2 px-5 py-2 rounded-xl text-sm font-black bg-white hover:bg-slate-50 uppercase"
                >
                  {copied ? <Check size={16} className="text-emerald-500" strokeWidth={3} /> : <Copy size={16} strokeWidth={3} />}
                  {copied ? '已复制' : '复制'}
                </button>
              )}
            </div>
          </div>
          <div className="flex-1 p-6 overflow-y-auto bg-white relative">
            <AnimatePresence mode="wait">
              {status === 'processing' ? (
                <motion.div
                  key="loading"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="h-full flex flex-col items-center justify-center gap-6"
                >
                  <div className="relative">
                    <motion.div
                      animate={{ rotate: 360 }}
                      transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                      className="w-16 h-16 border-4 border-black border-t-yellow-400 rounded-full"
                    />
                    <Sparkles className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-yellow-500" size={24} />
                  </div>
                  <p className="text-lg font-black text-black uppercase tracking-widest">正在重构 Prompt...</p>
                </motion.div>
              ) : refinedPrompt ? (
                <motion.div
                  key="content"
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="h-full"
                >
                  <div className="p-6 rounded-2xl border-4 border-black bg-slate-50 shadow-[4px_4px_0px_0px_rgba(0,0,0,1)] h-full overflow-y-auto">
                    <pre className="whitespace-pre-wrap font-sans text-slate-800 leading-relaxed text-sm">
                      {refinedPrompt}
                    </pre>
                  </div>
                </motion.div>
              ) : showExamples ? (
                <div className="h-full flex flex-col justify-center gap-4">
                  <div className="p-5 rounded-2xl border-2 border-dashed border-slate-300/80 bg-slate-100/70 backdrop-blur-sm text-left opacity-70 max-h-full overflow-y-auto">
                    <span className="block mb-3 text-[10px] font-black uppercase tracking-[0.2em] text-slate-400">
                      通用优化 · 实际输出示例
                    </span>
                    <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-500">
                      {EXAMPLE_OUTPUT}
                    </pre>
                  </div>
                  <p className="text-xs font-bold text-slate-400 text-center">
                    当前模板：{currentTemplateLabel} · 按 Ctrl / ⌘ + Enter 优化
                  </p>
                </div>
              ) : (
                <div className="h-full" />
              )}
            </AnimatePresence>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="flex items-center justify-between px-4 shrink-0">
        <div className="flex items-center gap-6">
          <p className="text-[10px] text-slate-500 font-black uppercase tracking-[0.3em]">
            Vibe Coding Assistant v1.0
          </p>
          <div className="h-4 w-px bg-slate-300" />
          <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">
            Speech-to-Prompt Logic • MVP Stage
          </p>
        </div>
        <div className="flex items-center gap-4">
           <div className="flex items-center gap-2 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
             <div className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
             <span className="text-[10px] font-black text-emerald-700 uppercase tracking-wider">Engine Ready</span>
           </div>
        </div>
      </footer>

      <TemplateTooltip
        state={tooltip}
        onMouseEnter={keepTooltipOpen}
        onMouseLeave={() => handleTooltipChange(null)}
      />
      <Toast toast={toast} />
    </div>
  );
}

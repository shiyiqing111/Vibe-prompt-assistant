import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_MODEL, isAllowedModel } from '../../lib/models';
import {
  DEFAULT_PROMPT_TYPE,
  DEFAULT_TEMPERATURE,
  isPromptType,
  type PromptType,
} from '../../lib/prompt-templates';

const STORAGE_KEY = 'vibe-prompt-assistant:settings';

export type Settings = {
  promptType: PromptType;
  temperature: number;
  model: string;
  customPrompt: string;
};

const DEFAULT_SETTINGS: Settings = {
  promptType: DEFAULT_PROMPT_TYPE,
  temperature: DEFAULT_TEMPERATURE,
  model: DEFAULT_MODEL,
  customPrompt: '',
};

function readStoredSettings(): Settings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;

    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      promptType: isPromptType(parsed.promptType) && parsed.promptType !== 'custom'
        ? parsed.promptType
        : DEFAULT_SETTINGS.promptType,
      temperature:
        typeof parsed.temperature === 'number' &&
        parsed.temperature >= 0 &&
        parsed.temperature <= 1
          ? parsed.temperature
          : DEFAULT_SETTINGS.temperature,
      model:
        isAllowedModel(parsed.model) && parsed.model
          ? parsed.model
          : DEFAULT_SETTINGS.model,
      customPrompt:
        typeof parsed.customPrompt === 'string'
          ? parsed.customPrompt
          : DEFAULT_SETTINGS.customPrompt,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function useSettings() {
  const [settings, setSettings] = useState<Settings>(readStoredSettings);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // 隐私模式下 localStorage 可能不可写，此时仅放弃持久化
    }
  }, [settings]);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  return { settings, updateSettings };
}

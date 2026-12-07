export const aiProviders = {
  chatgpt: { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  claude: { name: 'Claude', url: 'https://claude.ai/' },
  gemini: { name: 'Gemini', url: 'https://gemini.google.com/' },
} as const;

export type AiProvider = keyof typeof aiProviders;
export function aiSettingsKey(owner: string | null = null): string | null {
  return owner && /^[a-f0-9-]{36}$/i.test(owner) ? `halo.ai-settings.v2.${owner}` : null;
}

export function readAiSettings(owner: string | null = null, storage?: Pick<Storage, 'getItem'>): { provider: AiProvider | ''; context: string } {
  try {
    const key = aiSettingsKey(owner);
    if (!key) return { provider: '', context: '' };
    const value = JSON.parse((storage ?? localStorage).getItem(key) || '{}');
    return {
      provider: Object.hasOwn(aiProviders, value?.provider) ? value.provider : '',
      context: typeof value?.context === 'string' ? value.context.slice(0, 4000) : '',
    };
  } catch {
    return { provider: '', context: '' };
  }
}

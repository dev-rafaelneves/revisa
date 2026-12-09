import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider } from '../src/context/ThemeContext';
import {
  DARK_THEME_COLOR,
  LIGHT_THEME_COLOR,
  THEME_STORAGE_KEY,
  applyThemeToDocument,
  getStoredThemePreference,
  resolveTheme,
} from '../src/context/theme';
import { ThemeToggle } from '../src/components/ui/ThemeToggle';
import { setMockSystemDark } from './setup';

describe('Sistema de Tema Claro/Escuro (zero flicker)', () => {
  it('resolve corretamente as preferências system, light e dark', () => {
    expect(resolveTheme('system', false)).toBe('light');
    expect(resolveTheme('system', true)).toBe('dark');
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('dark', false)).toBe('dark');
  });

  it('lê e valida o valor armazenado no localStorage', () => {
    expect(getStoredThemePreference()).toBe('system');
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dark');
    expect(getStoredThemePreference()).toBe('dark');
    window.localStorage.setItem(THEME_STORAGE_KEY, 'valor-invalido');
    expect(getStoredThemePreference()).toBe('system');
  });

  it('aplica classe .dark e atualiza meta theme-color no documento', () => {
    const meta = document.createElement('meta');
    meta.id = 'meta-theme-color';
    meta.name = 'theme-color';
    meta.content = LIGHT_THEME_COLOR;
    document.head.appendChild(meta);

    applyThemeToDocument('dark', 'dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.dataset.themePreference).toBe('dark');
    expect(meta.getAttribute('content')).toBe(DARK_THEME_COLOR);

    applyThemeToDocument('light', 'light');
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(meta.getAttribute('content')).toBe(LIGHT_THEME_COLOR);

    meta.remove();
  });

  it('alterna tema no ThemeToggle segmentado, persiste e reage ao sistema', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeToggle variant="segmented" />
      </ThemeProvider>,
    );

    expect(document.documentElement.classList.contains('dark')).toBe(false);

    // Quando em 'system', acompanha mudança do SO
    act(() => {
      setMockSystemDark(true);
    });
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    // Seleciona explicitamente 'Claro'
    await user.click(screen.getByRole('radio', { name: 'Claro' }));
    expect(document.documentElement.classList.contains('dark')).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');

    // Seleciona explicitamente 'Escuro'
    await user.click(screen.getByRole('radio', { name: 'Escuro' }));
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('index.html contém script síncrono anti-flicker antes do módulo principal', () => {
    const html = fs.readFileSync(
      path.resolve(process.cwd(), 'index.html'),
      'utf-8',
    );
    const antiFlickerPos = html.indexOf("var STORAGE_KEY = 'revisa-theme'");
    const mainScriptPos = html.indexOf('/src/main.tsx');
    expect(antiFlickerPos).toBeGreaterThan(-1);
    expect(mainScriptPos).toBeGreaterThan(antiFlickerPos);
  });
});

import type { CSSProperties } from 'react';

export interface ChartThemePalette {
  isDark: boolean;
  gridStroke: string;
  axisTickFill: string;
  axisLineStroke: string;
  tooltipStyle: CSSProperties;
  tooltipLabelStyle: CSSProperties;
  tooltipItemStyle: CSSProperties;
  cursorFill: string;
  cursorStroke: string;
  dotStroke: string;
  pieSliceStroke: string;
  barBudgetFill: string;
  barBudgetStroke: string;
}

export function getChartTheme(resolvedTheme: 'dark' | 'light'): ChartThemePalette {
  const isDark = resolvedTheme === 'dark';

  return {
    isDark,
    gridStroke: isDark ? 'rgba(255,255,255,0.065)' : 'rgba(15,23,42,0.07)',
    axisTickFill: isDark ? '#94A3B8' : '#64748B',
    axisLineStroke: isDark ? 'rgba(255,255,255,0.075)' : 'rgba(15,23,42,0.1)',
    tooltipStyle: {
      backgroundColor: isDark ? '#0B1020' : '#FFFFFF',
      border: isDark
        ? '1px solid rgba(255,255,255,0.12)'
        : '1px solid rgba(15,23,42,0.1)',
      borderRadius: '12px',
      fontSize: '12px',
      color: isDark ? '#F8FAFC' : '#0F172A',
      boxShadow: isDark
        ? '0 20px 44px -10px rgba(0,0,0,0.72), inset 0 1px 0 0 rgba(255,255,255,0.07)'
        : '0 14px 32px -8px rgba(15,23,42,0.14)',
    },
    tooltipLabelStyle: {
      color: isDark ? '#F8FAFC' : '#0F172A',
      fontWeight: 600,
      marginBottom: '4px',
    },
    tooltipItemStyle: {
      color: isDark ? '#E2E8F0' : '#0F172A',
      paddingTop: '1px',
      paddingBottom: '1px',
    },
    cursorFill: isDark ? 'rgba(139,92,246,0.08)' : 'rgba(124,58,237,0.045)',
    cursorStroke: isDark ? 'rgba(167,139,250,0.5)' : 'rgba(124,58,237,0.4)',
    dotStroke: isDark ? '#0B1020' : '#FFFFFF',
    pieSliceStroke: isDark ? '#151C2E' : '#FFFFFF',
    barBudgetFill: isDark ? 'rgba(148,163,184,0.22)' : 'rgba(100,116,139,0.2)',
    barBudgetStroke: isDark ? '#475569' : '#94A3B8',
  };
}

import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert, Animated, Linking, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ensureValidSession, getConfig, getSession } from '../supabase';
import { getCloudConfig, getCloudPin, isCloudConnected } from '../cloudSync';
import { getAutoBackups } from '../helpers';
import { loadAppLogs } from '../logger';
import { normalizeEngine, normalizeNotification, normalizeReading, STORAGE_KEYS } from './constants';
export function useAppBootEffect(s: any) {
  const { colors, width } = s;

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    let styleEl = document.getElementById('app-thin-scrollbar') as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = 'app-thin-scrollbar';
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = `
      * { scrollbar-width: thin; scrollbar-color: ${colors.border} transparent; }
      ::-webkit-scrollbar { width: 5px; height: 5px; }
      ::-webkit-scrollbar-track { background: transparent; }
      ::-webkit-scrollbar-thumb { background: ${colors.border}; border-radius: 999px; }
      ::-webkit-scrollbar-thumb:hover { background: ${colors.accent}; }
      div[tabindex="0"], [role="button"], button, a {
        cursor: pointer !important;
        transition: transform 0.14s ease, filter 0.14s ease, opacity 0.14s ease, box-shadow 0.14s ease, border-color 0.14s ease !important;
      }
      div[tabindex="0"]:hover, [role="button"]:hover, button:hover, a:hover {
        transform: translateY(-1px) !important;
      }
      div[tabindex="0"][data-hover-kind="box"]:hover,
      [role="button"][data-hover-kind="box"]:hover,
      button[data-hover-kind="box"]:hover {
        box-shadow: 0 2px 10px ${colors.accent}40 !important;
        border-color: ${colors.accent} !important;
      }
      div[tabindex="0"][data-hover-kind="text"]:hover,
      [role="button"][data-hover-kind="text"]:hover,
      button[data-hover-kind="text"]:hover,
      a:hover {
        box-shadow: none !important;
        border-color: transparent !important;
        transform: none !important;
        opacity: 0.78 !important;
      }
      div[tabindex="0"]:active, [role="button"]:active, button:active, a:active {
        transform: translateY(0px) scale(0.97) !important;
      }
      @media (hover: hover) {
        [data-testid="reading-card-root"] [data-testid="reading-card-cover-img"] {
          filter: blur(1px);
          transition: filter 0.2s ease;
        }
        [data-testid="reading-card-root"]:hover [data-testid="reading-card-cover-img"] {
          filter: blur(0px);
        }
      }
      #app-hover-tooltip {
        position: fixed;
        z-index: 999999;
        pointer-events: none;
        padding: 5px 9px;
        border-radius: 7px;
        font-size: 11px;
        font-weight: 600;
        line-height: 1.3;
        white-space: nowrap;
        max-width: 260px;
        overflow: hidden;
        text-overflow: ellipsis;
        box-shadow: 0 4px 14px rgba(0, 0, 0, 0.38);
        opacity: 0;
        transform: translateY(2px);
        transition: opacity 0.12s ease, transform 0.12s ease;
      }
      #app-hover-tooltip.visible {
        opacity: 1;
        transform: translateY(0px);
      }
    `;

    let tooltipEl = document.getElementById('app-hover-tooltip') as HTMLDivElement | null;
    if (!tooltipEl) {
      tooltipEl = document.createElement('div');
      tooltipEl.id = 'app-hover-tooltip';
      document.body.appendChild(tooltipEl);
    }
    tooltipEl.style.backgroundColor = colors.surface;
    tooltipEl.style.color = colors.text;
    tooltipEl.style.border = `1px solid ${colors.border}`;

    let showTimer: ReturnType<typeof setTimeout> | null = null;
    let activeTarget: HTMLElement | null = null;

    const hideTooltip = () => {
      if (showTimer) {
        clearTimeout(showTimer);
        showTimer = null;
      }
      activeTarget = null;
      tooltipEl?.classList.remove('visible');
    };

    const positionTooltip = (target: HTMLElement) => {
      if (!tooltipEl) return;
      const rect = target.getBoundingClientRect();
      const tipRect = tooltipEl.getBoundingClientRect();
      const pad = 8;
      let left = rect.left + rect.width / 2 - tipRect.width / 2;
      left = Math.max(pad, Math.min(left, window.innerWidth - tipRect.width - pad));
      let top = rect.top - tipRect.height - 6;
      if (top < pad) {
        top = rect.bottom + 6;
      }
      tooltipEl.style.left = `${Math.round(left)}px`;
      tooltipEl.style.top = `${Math.round(top)}px`;
    };

    const BTN_SELECTOR = 'div[tabindex="0"], [role="button"], button, a';

    const classifyHoverTarget = (el: HTMLElement) => {
      if (el.dataset.hoverKind) return;
      if (el.tagName === 'A') {
        el.dataset.hoverKind = 'text';
        return;
      }
      const cs = window.getComputedStyle(el);
      const bg = cs.backgroundColor;
      const hasBg = Boolean(bg && bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)');
      const hasBorder =
        parseFloat(cs.borderTopWidth || '0') > 0 ||
        parseFloat(cs.borderRightWidth || '0') > 0 ||
        parseFloat(cs.borderBottomWidth || '0') > 0 ||
        parseFloat(cs.borderLeftWidth || '0') > 0;
      el.dataset.hoverKind = hasBg || hasBorder ? 'box' : 'text';
    };

    const handleMouseOver = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest?.(BTN_SELECTOR) as HTMLElement | null;
      if (!target) {
        hideTooltip();
        return;
      }
      classifyHoverTarget(target);
      const label = target.getAttribute('aria-label') || target.getAttribute('data-tooltip');
      if (!label) {
        hideTooltip();
        return;
      }
      if (activeTarget === target) return;
      hideTooltip();
      activeTarget = target;
      showTimer = setTimeout(() => {
        if (!tooltipEl || activeTarget !== target) return;
        tooltipEl.textContent = label;
        tooltipEl.classList.add('visible');
        positionTooltip(target);
      }, 140);
    };

    const handleMouseOut = (e: MouseEvent) => {
      if (!activeTarget) return;
      const next = (e.relatedTarget as HTMLElement | null)?.closest?.(BTN_SELECTOR);
      if (next !== activeTarget) {
        hideTooltip();
      }
    };

    let listenersAttached = false;
    const rafId = window.requestAnimationFrame(() => {
      listenersAttached = true;
      document.addEventListener('mouseover', handleMouseOver);
      document.addEventListener('mouseout', handleMouseOut);
      document.addEventListener('mousedown', hideTooltip);
      window.addEventListener('scroll', hideTooltip, true);
    });
    return () => {
      window.cancelAnimationFrame(rafId);
      hideTooltip();
      if (listenersAttached) {
        document.removeEventListener('mouseover', handleMouseOver);
        document.removeEventListener('mouseout', handleMouseOut);
        document.removeEventListener('mousedown', hideTooltip);
        window.removeEventListener('scroll', hideTooltip, true);
      }
    };
  }, [colors.accent, colors.border, colors.surface, colors.text]);

  // Core Data

  return {  };
}

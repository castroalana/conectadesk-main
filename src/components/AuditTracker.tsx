import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import {
  ensureAuditSession,
  getAuditSessionEndMetadata,
  logAudit,
  markAuditSessionStartedLogged,
  wasAuditSessionStartedLogged,
} from '@/lib/audit';

function compactText(value?: string | null) {
  return (value || '').replace(/\s+/g, ' ').trim().slice(0, 140);
}

function describeElement(el: HTMLElement) {
  const tag = el.tagName.toLowerCase();
  const input = el as HTMLInputElement;
  const label = compactText(
    el.getAttribute('aria-label')
    || el.getAttribute('title')
    || (tag === 'input' ? input.placeholder || input.name || input.type : '')
    || el.textContent
    || el.closest('label')?.textContent
  );

  return {
    tag,
    label: label || tag,
    id: el.id || undefined,
    name: input.name || undefined,
    type: input.type || undefined,
    href: tag === 'a' ? (el as HTMLAnchorElement).href : undefined,
    classes: compactText(el.className?.toString()).slice(0, 90) || undefined,
  };
}

export default function AuditTracker() {
  const { user } = useAuth();
  const location = useLocation();
  const lastClickRef = useRef({ key: '', at: 0 });

  useEffect(() => {
    if (!user) return;
    const session = ensureAuditSession();
    if (!wasAuditSessionStartedLogged()) {
      void logAudit('session_start', {
        startedAt: session.startedAt,
        role: user.role,
      }, { user, sessionId: session.id });
      markAuditSessionStartedLogged();
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void logAudit('page_view', {
      path: location.pathname,
      search: location.search,
      title: document.title,
    }, { user });
  }, [location.pathname, location.search, user]);

  useEffect(() => {
    if (!user) return;
    const onClick = (event: MouseEvent) => {
      const target = event.target as Element | null;
      const element = target?.closest('button,a,[role="button"],input,select,textarea,label') as HTMLElement | null;
      if (!element) return;
      const description = describeElement(element);
      const key = `${location.pathname}|${description.tag}|${description.label}`;
      const now = Date.now();
      if (lastClickRef.current.key === key && now - lastClickRef.current.at < 700) return;
      lastClickRef.current = { key, at: now };
      void logAudit('click', {
        path: location.pathname,
        x: event.clientX,
        y: event.clientY,
        element: description,
      }, { user });
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [location.pathname, user]);

  useEffect(() => {
    if (!user) return;
    const ping = (reason = 'interval') => {
      void logAudit('session_ping', {
        ...getAuditSessionEndMetadata(reason),
        path: `${location.pathname}${location.search}`,
      }, { user });
    };
    const interval = window.setInterval(() => ping(), 60000);
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') ping('hidden');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [location.pathname, location.search, user]);

  return null;
}

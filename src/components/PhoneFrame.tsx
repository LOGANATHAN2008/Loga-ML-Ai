import React, { useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { PanelLeftOpen, Plus } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { AccountProfile, ConversationThread, SiteConfig } from '../types/ember';

interface AppShellProps {
  siteConfig: SiteConfig;
  profile: AccountProfile;
  threads: ConversationThread[];
  activeThreadId: string | null;
  mobileDrawerOpen: boolean;
  desktopSidebarCollapsed: boolean;
  focusSearchTick: number;
  voiceAllowed: boolean;
  voiceDisabledReason: string;
  hasVerifiedKey: boolean;
  onOpenMobileDrawer?: () => void;
  onCloseMobileDrawer: () => void;
  onToggleDesktopSidebar: () => void;
  onNewChat: () => void;
  onSelectThread: (thread: ConversationThread) => void;
  onRenameThread: (id: string, title: string) => void;
  onShareThread: (thread: ConversationThread) => void;
  onDeleteThread: (id: string) => void;
  onOpenVoice: () => void;
  onOpenCode: () => void;
  onOpenSettings: () => void;
  onOpenApiKeys: () => void;
  onOpenPrivacy: () => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const PhoneFrame: React.FC<AppShellProps> = ({
  siteConfig,
  profile,
  threads,
  activeThreadId,
  mobileDrawerOpen,
  desktopSidebarCollapsed,
  focusSearchTick,
  voiceAllowed,
  voiceDisabledReason,
  hasVerifiedKey,
  onOpenMobileDrawer,
  onCloseMobileDrawer,
  onToggleDesktopSidebar,
  onNewChat,
  onSelectThread,
  onRenameThread,
  onShareThread,
  onDeleteThread,
  onOpenVoice,
  onOpenCode,
  onOpenSettings,
  onOpenApiKeys,
  onOpenPrivacy,
  onLogout,
  children,
}) => {
  const reduceMotion = useReducedMotion();
  const edgeSwipeRef = useRef<{ tracking: boolean; startX: number; startY: number }>({
    tracking: false,
    startX: 0,
    startY: 0,
  });

  return (
    <div className="relative flex h-dvh w-full overflow-hidden bg-[var(--ember-canvas-bg)]">
      <Sidebar
        siteConfig={siteConfig}
        profile={profile}
        threads={threads}
        activeThreadId={activeThreadId}
        mobileOpen={mobileDrawerOpen}
        desktopCollapsed={desktopSidebarCollapsed}
        focusSearchTick={focusSearchTick}
        voiceAllowed={voiceAllowed}
        voiceDisabledReason={voiceDisabledReason}
        hasVerifiedKey={hasVerifiedKey}
        onCloseMobile={onCloseMobileDrawer}
        onToggleDesktopCollapse={onToggleDesktopSidebar}
        onNewChat={onNewChat}
        onSelectThread={onSelectThread}
        onRenameThread={onRenameThread}
        onShareThread={onShareThread}
        onDeleteThread={onDeleteThread}
        onOpenVoice={onOpenVoice}
        onOpenCode={onOpenCode}
        onOpenSettings={onOpenSettings}
        onOpenApiKeys={onOpenApiKeys}
        onOpenPrivacy={onOpenPrivacy}
        onLogout={onLogout}
      />

      {/* Full-bleed viewport: Mobile/Tablet uses drawer + iPhone left-edge swipe; Laptop (>=1024px) pairs with 280px sidebar */}
      <motion.div
        onPointerDown={(e) => {
          if (
            onOpenMobileDrawer &&
            !mobileDrawerOpen &&
            typeof window !== 'undefined' &&
            window.innerWidth < 1024 &&
            e.clientX <= 34
          ) {
            edgeSwipeRef.current = { tracking: true, startX: e.clientX, startY: e.clientY };
          }
        }}
        onPointerMove={(e) => {
          const swipe = edgeSwipeRef.current;
          if (!swipe.tracking) return;
          const dx = e.clientX - swipe.startX;
          const dy = Math.abs(e.clientY - swipe.startY);
          if (dy > 38) {
            swipe.tracking = false;
            return;
          }
          if (dx >= 52) {
            swipe.tracking = false;
            onOpenMobileDrawer?.();
          }
        }}
        onPointerUp={() => {
          edgeSwipeRef.current.tracking = false;
        }}
        onPointerCancel={() => {
          edgeSwipeRef.current.tracking = false;
        }}
        animate={
          reduceMotion
            ? undefined
            : {
                scale: mobileDrawerOpen ? 0.96 : 1,
                borderRadius: mobileDrawerOpen ? 24 : 0,
              }
        }
        transition={{ type: 'spring', stiffness: 340, damping: 34 }}
        className="ember-phone-screen relative flex flex-1 min-w-0 flex-col overflow-hidden origin-right lg:!transform-none lg:!rounded-none"
      >
        {desktopSidebarCollapsed && (
          <div className="hidden lg:flex items-center gap-2 absolute top-4 left-6 z-30">
            <button
              type="button"
              aria-label="Open sidebar"
              onClick={onToggleDesktopSidebar}
              className="ember-glass ember-shadow-soft flex h-10 w-10 items-center justify-center rounded-full text-[#F7EFEA]/85 transition-colors hover:bg-white/[0.1] hover:text-[#F7EFEA]"
            >
              <PanelLeftOpen className="h-[18px] w-[18px]" />
            </button>
            <button
              type="button"
              aria-label="New chat"
              onClick={onNewChat}
              className="ember-glass ember-shadow-soft inline-flex h-10 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-[#F7EFEA]/85 transition-colors hover:bg-white/[0.1] hover:text-[#F7EFEA]"
            >
              <Plus className="h-3.5 w-3.5" />
              New chat
            </button>
          </div>
        )}
        {children}
      </motion.div>
    </div>
  );
};

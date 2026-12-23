import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Check,
  Code2,
  LogOut,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  Plus,
  Search,
  Settings,
  Share,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { AccountProfile, ConversationThread, SiteConfig } from '../types/ember';
import { HoldButton } from './HoldButton';
import { UserAvatar } from './UserAvatar';
import AnimatedList, { AnimatedListItemData } from './AnimatedList';

interface SidebarProps {
  siteConfig: SiteConfig;
  profile: AccountProfile;
  threads: ConversationThread[];
  activeThreadId: string | null;
  mobileOpen: boolean;
  desktopCollapsed: boolean;
  focusSearchTick: number;
  voiceAllowed: boolean;
  voiceDisabledReason: string;
  hasVerifiedKey: boolean;
  onCloseMobile: () => void;
  onToggleDesktopCollapse: () => void;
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
}

const EASE_EMBER: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const Sidebar: React.FC<SidebarProps> = ({
  siteConfig,
  profile,
  threads,
  activeThreadId,
  mobileOpen,
  desktopCollapsed,
  focusSearchTick,
  onCloseMobile,
  onToggleDesktopCollapse,
  onNewChat,
  onSelectThread,
  onRenameThread,
  onShareThread,
  onDeleteThread,
  onOpenCode,
  onOpenSettings,
  onOpenPrivacy,
  onLogout,
}) => {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const desktopSearchRef = useRef<HTMLInputElement | null>(null);
  const drawerSearchRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (focusSearchTick === 0) return;
    const timer = window.setTimeout(() => {
      if (window.innerWidth >= 1024) {
        desktopSearchRef.current?.focus();
        desktopSearchRef.current?.select();
      } else {
        drawerSearchRef.current?.focus();
        drawerSearchRef.current?.select();
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [focusSearchTick]);

  const filteredThreads = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.messages.some((m) => m.content.toLowerCase().includes(q)),
    );
  }, [threads, query]);

  const groupedThreads = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfYesterday = startOfToday - 86_400_000;
    const startOf7Days = startOfToday - 7 * 86_400_000;

    const groups: Array<{ label: string; items: ConversationThread[] }> = [
      { label: 'Today', items: [] },
      { label: 'Yesterday', items: [] },
      { label: 'Previous 7 days', items: [] },
      { label: 'Older', items: [] },
    ];

    for (const thread of filteredThreads) {
      if (thread.updatedAt >= startOfToday) groups[0].items.push(thread);
      else if (thread.updatedAt >= startOfYesterday) groups[1].items.push(thread);
      else if (thread.updatedAt >= startOf7Days) groups[2].items.push(thread);
      else groups[3].items.push(thread);
    }

    return groups.filter((g) => g.items.length > 0);
  }, [filteredThreads]);

  interface SidebarThreadRowItem extends AnimatedListItemData {
    id: string;
    thread: ConversationThread;
  }

  const sidebarAnimatedItems: SidebarThreadRowItem[] = useMemo(() => {
    const flat: SidebarThreadRowItem[] = [];
    for (const group of groupedThreads) {
      group.items.forEach((thread, idx) => {
        flat.push({
          id: thread.id,
          title: thread.title,
          description: `${thread.messages.length} msg${thread.messages.length === 1 ? '' : 's'} · ${new Date(
            thread.updatedAt,
          ).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`,
          groupHeader: idx === 0 ? group.label : undefined,
          thread,
        });
      });
    }
    return flat;
  }, [groupedThreads]);

  const activeThreadListIndex = useMemo(
    () => sidebarAnimatedItems.findIndex((item) => item.thread.id === activeThreadId),
    [activeThreadId, sidebarAnimatedItems],
  );

  const startRename = (thread: ConversationThread) => {
    setOpenMenuId(null);
    setEditingId(thread.id);
    setEditTitle(thread.title);
  };

  const commitRename = (id: string) => {
    const trimmed = editTitle.trim();
    if (trimmed) {
      onRenameThread(id, trimmed);
    }
    setEditingId(null);
  };

  const displayName =
    profile.callMe?.trim() || profile.fullName?.trim() || 'Loga ML Ai';
  const displaySubtitle =
    profile.email?.trim() || profile.workType?.trim() || 'Personal Workspace';

  const renderSidebarBody = (isDrawer: boolean) => (
    <div
      className={`flex h-full flex-col pt-[var(--safe-top)] pb-[var(--safe-bottom)] ${
        isDrawer
          ? 'ember-sidebar-surface backdrop-blur-xl relative overflow-hidden rounded-r-[30px] shadow-[20px_0_60px_rgba(15,45,115,0.22)]'
          : 'ember-sidebar-surface'
      }`}
    >
      {/* Ambient Specular Top Rim Light (Mobile Drawer) */}
      {isDrawer && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-[var(--ember-orange)]/45 to-transparent"
        />
      )}

      {/* Brand + Collapse / Close */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            if (isDrawer) onCloseMobile();
          }}
          className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-0.5 text-left transition-opacity hover:opacity-90"
        >
          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white p-1 ring-1 ring-blue-500/20 shadow-[0_4px_14px_rgba(37,99,235,0.2)]">
            <img
              src={siteConfig.logoUrl || '/loga-ml-mark.png'}
              alt={siteConfig.appName}
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <span className="block text-[15.5px] font-semibold tracking-[-0.02em] text-[#F7EFEA]">
              {siteConfig.appName}
            </span>
            <span className="block text-[11px] font-medium text-[#F7EFEA]/50">
              History &amp; Workspace
            </span>
          </div>
        </button>

        {isDrawer ? (
          <button
            type="button"
            aria-label="Close history drawer"
            onClick={onCloseMobile}
            className="ember-glass flex h-10 w-10 items-center justify-center rounded-full text-[#F7EFEA]/85 transition-colors hover:bg-white/[0.12] hover:text-[#F7EFEA]"
          >
            <X className="h-[17px] w-[17px]" />
          </button>
        ) : (
          <button
            type="button"
            aria-label="Collapse sidebar"
            onClick={onToggleDesktopCollapse}
            className="flex h-9 w-9 items-center justify-center rounded-full text-[#F7EFEA]/60 transition-colors hover:bg-white/[0.08] hover:text-[#F7EFEA]"
          >
            <PanelLeftClose className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>

      {/* New Chat Button + Search (Ctrl+K) */}
      <div className="space-y-2.5 px-4 pb-3">
        <motion.button
          type="button"
          whileTap={{ scale: 0.965 }}
          onClick={() => {
            onNewChat();
            if (isDrawer) onCloseMobile();
          }}
          className="ember-shadow-soft ember-on-accent relative flex min-h-[46px] w-full items-center justify-center gap-2 overflow-hidden rounded-[18px] px-4 py-2.5 text-[14.5px] font-semibold text-white shadow-[0_8px_24px_color-mix(in_srgb,var(--ember-orange)_32%,transparent)] transition-brightness hover:brightness-110"
          style={{
            background:
              'linear-gradient(135deg, var(--ember-orange, #2563EB) 0%, var(--ember-core, #0EA5E9) 100%)',
          }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
          />
          <Plus className="h-[18px] w-[18px]" strokeWidth={2.2} />
          <span>New chat</span>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.965 }}
          onClick={() => {
            onOpenCode();
            if (isDrawer) onCloseMobile();
          }}
          className="ember-glass flex min-h-[42px] w-full items-center justify-between gap-2 rounded-[16px] px-3.5 py-2 text-[13.5px] font-semibold text-[var(--ember-text)] transition-colors hover:border-[var(--ember-orange)]/45"
        >
          <span className="flex items-center gap-2">
            <Code2 className="h-[16px] w-[16px] text-[var(--ember-orange)]" />
            <span>Loga ML Code</span>
          </span>
          <span className="rounded-full bg-[color-mix(in_srgb,var(--ember-orange)_14%,transparent)] px-2 py-0.5 text-[10px] font-semibold text-[var(--ember-orange)]">
            IDE
          </span>
        </motion.button>

        <div className="relative flex min-h-[44px] items-center rounded-[16px] border border-[var(--ember-glass-border)] bg-[var(--ember-input-bg)] px-3.5 transition-colors focus-within:border-[var(--ember-orange)]/70 focus-within:ring-2 focus-within:ring-[var(--ember-orange)]/25 hover:border-blue-500/30">
          <Search className="h-4 w-4 shrink-0 text-[#F7EFEA]/45" />
          <input
            ref={isDrawer ? drawerSearchRef : desktopSearchRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chats…"
            aria-label="Search chats"
            className="ml-2.5 w-full bg-transparent text-[13.5px] text-[#F7EFEA] placeholder:text-[#F7EFEA]/42 focus:outline-none"
          />
          {query ? (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery('')}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#F7EFEA]/55 hover:bg-white/[0.08] hover:text-[#F7EFEA]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <kbd className="hidden lg:inline-flex shrink-0 items-center rounded-md border border-white/[0.1] bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-medium text-[#F7EFEA]/45">
              Ctrl K
            </kbd>
          )}
        </div>
      </div>

      {/* Date-Grouped Animated Chat List powered by React Bits AnimatedList */}
      <AnimatedList
        items={sidebarAnimatedItems}
        animation="pop"
        theme="auto"
        width="100%"
        radius={16}
        gap={6}
        stagger={0.03}
        fadeSize={44}
        frame={false}
        showGradients
        displayScrollbar={false}
        selectOnHover
        enableArrowNavigation
        loop={false}
        animateOnce
        initialSelectedIndex={-1}
        selectedIndex={activeThreadListIndex}
        fadeBackgroundColor="var(--ember-sidebar-bg)"
        className="flex-1 min-h-0 px-3 pb-2"
        onItemSelect={(item) => {
          setOpenMenuId(null);
          onSelectThread(item.thread);
          if (isDrawer) onCloseMobile();
        }}
        emptyContent={
          <p className="px-3 py-8 text-center text-xs text-[#F7EFEA]/45">
            {query ? 'No matching chats.' : 'Your conversations appear here and persist offline.'}
          </p>
        }
        renderItem={(item, _idx, { selected }) => {
          const thread = item.thread;
          const isActive = thread.id === activeThreadId;
          const isEditing = editingId === thread.id;
          const menuOpen = openMenuId === thread.id;

          return (
            <div
              className={`group relative rounded-[16px] transition-all duration-150 ${
                isActive
                  ? 'bg-[color-mix(in_srgb,var(--ember-orange)_14%,transparent)] ring-1 ring-[var(--ember-orange)]/40'
                  : menuOpen
                    ? 'bg-white/[0.08] ring-1 ring-white/[0.1]'
                    : selected
                      ? 'bg-[color-mix(in_srgb,var(--ember-orange)_7%,transparent)] ring-1 ring-[var(--ember-orange)]/20'
                      : 'hover:bg-white/[0.06]'
              }`}
            >
              {isEditing ? (
                <div className="flex w-full items-center gap-1.5 px-2.5 py-2">
                  <input
                    autoFocus
                    type="text"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename(thread.id);
                      if (e.key === 'Escape') setEditingId(null);
                    }}
                    onBlur={() => commitRename(thread.id)}
                    aria-label="Rename chat title"
                    className="min-h-[36px] min-w-0 flex-1 rounded-xl bg-black/55 px-3 py-1 text-[13.5px] text-[#F7EFEA] ring-1 ring-[var(--ember-orange)]/65 focus:outline-none"
                  />
                  <button
                    type="button"
                    aria-label="Save title"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => commitRename(thread.id)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-[var(--ember-orange)] hover:bg-white/[0.08]"
                  >
                    <Check className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <>
                  <div className="flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenuId(null);
                        onSelectThread(thread);
                        if (isDrawer) onCloseMobile();
                      }}
                      className="flex min-h-[46px] min-w-0 flex-1 items-center gap-2.5 px-3 py-2 text-left"
                    >
                      {isActive && (
                        <span
                          aria-hidden="true"
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ember-orange)] shadow-[0_0_8px_var(--ember-orange)]"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p
                          className={`truncate text-[13.5px] font-medium ${
                            isActive ? 'text-[#F7EFEA]' : 'text-[#F7EFEA]/90'
                          }`}
                        >
                          {thread.title}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-[#F7EFEA]/45">
                          {item.description}
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      aria-label={`Options for ${thread.title}`}
                      aria-expanded={menuOpen}
                      onClick={() =>
                        setOpenMenuId((prev) => (prev === thread.id ? null : thread.id))
                      }
                      className={`mr-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all ${
                        menuOpen
                          ? 'bg-white/[0.12] text-[#F7EFEA]'
                          : 'text-[#F7EFEA]/45 opacity-90 hover:bg-white/[0.08] hover:text-[#F7EFEA] lg:opacity-0 lg:group-hover:opacity-100 lg:group-focus-within:opacity-100'
                      }`}
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </div>

                  <AnimatePresence>
                    {menuOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.16, ease: EASE_EMBER }}
                        className="overflow-hidden border-t border-white/[0.07] px-2 pb-2 pt-1.5"
                      >
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            aria-label={`Share ${thread.title}`}
                            onClick={() => {
                              setOpenMenuId(null);
                              onShareThread(thread);
                              if (isDrawer) onCloseMobile();
                            }}
                            className="flex min-h-[36px] items-center justify-center gap-1 rounded-xl bg-white/[0.06] px-1 text-[11.5px] font-medium text-[#F7EFEA]/85 hover:bg-white/[0.12]"
                          >
                            <Share className="h-3.5 w-3.5 text-[var(--ember-orange)]" />
                            <span>Share</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Rename ${thread.title}`}
                            onClick={() => startRename(thread)}
                            className="flex min-h-[36px] items-center justify-center gap-1 rounded-xl bg-white/[0.06] px-1 text-[11.5px] font-medium text-[#F7EFEA]/85 hover:bg-white/[0.12]"
                          >
                            <Pencil className="h-3.5 w-3.5 text-[var(--ember-orange)]" />
                            <span>Rename</span>
                          </button>
                          <button
                            type="button"
                            aria-label={`Delete ${thread.title}`}
                            onClick={() => {
                              setOpenMenuId(null);
                              onDeleteThread(thread.id);
                            }}
                            className="flex min-h-[36px] items-center justify-center gap-1 rounded-xl bg-rose-500/12 px-1 text-[11.5px] font-medium text-rose-500 hover:bg-rose-500/20"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>Delete</span>
                          </button>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </>
              )}
            </div>
          );
        }}
      />

      {/* Grouped iOS Footer Account Card + Hold-to-Logout */}
      <div className="border-t border-white/[0.08] p-3 space-y-2">
        {/* Profile Footer Card (Settings + Privacy) */}
        <div className="flex items-center gap-1.5 rounded-[16px] border border-white/[0.09] bg-white/[0.04] p-1.5">
          <button
            type="button"
            aria-label="Settings"
            onClick={() => {
              onOpenSettings();
              if (isDrawer) onCloseMobile();
            }}
            className="flex min-h-[40px] min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 py-1 text-left transition-colors hover:bg-white/[0.07]"
          >
            <UserAvatar
              src={profile.avatarDataUrl}
              name={displayName}
              className="h-8 w-8"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[13px] font-medium text-[#F7EFEA]">
                {displayName}
              </p>
              <p className="truncate text-[10.5px] text-[#F7EFEA]/48">
                {displaySubtitle}
              </p>
            </div>
            <Settings className="h-3.5 w-3.5 shrink-0 text-[#F7EFEA]/55" />
          </button>

          <button
            type="button"
            aria-label="Privacy policy"
            title="Privacy policy"
            onClick={() => {
              onOpenPrivacy();
              if (isDrawer) onCloseMobile();
            }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#F7EFEA]/60 transition-colors hover:bg-white/[0.08] hover:text-[#F7EFEA]"
          >
            <ShieldCheck className="h-4 w-4" />
          </button>
        </div>

        <HoldButton
          fullWidth
          align="start"
          size="md"
          radius={15}
          fillDirection="right"
          backgroundColor="rgba(220, 55, 69, 0.1)"
          borderColor="rgba(220, 55, 69, 0.28)"
          fillColor="#dc3745"
          textColor="#E11D48"
          fillTextColor="#ffffff"
          holdTime={2000}
          releaseTime={200}
          pressScale={0.97}
          wave
          waveAmplitude={6}
          glow
          resetAfter={1200}
          doneLabel="Signed out"
          icon={<LogOut className="h-4 w-4 shrink-0" />}
          ariaLabel="Hold to log out"
          onHold={() => {
            onLogout();
            if (isDrawer) {
              window.setTimeout(onCloseMobile, 360);
            }
          }}
        >
          Log out
        </HoldButton>
      </div>
    </div>
  );

  return (
    <>
      {/* Laptop & Desktop (>= 1024px) Persistent Collapsible 280px Sidebar */}
      {!desktopCollapsed && (
        <aside className="hidden lg:block w-[280px] shrink-0 h-full z-20">
          {renderSidebarBody(false)}
        </aside>
      )}

      {/* Mobile (< 768px) & Tablet (768px-1023px) Slide-In Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.28, ease: EASE_EMBER }}
            onClick={onCloseMobile}
            className="fixed inset-0 z-50 flex lg:hidden bg-black/65 backdrop-blur-sm"
          >
            <motion.aside
              drag="x"
              dragConstraints={{ left: -304, right: 0 }}
              dragElastic={0.08}
              onDragEnd={(_event, info) => {
                if (info.offset.x < -72 || info.velocity.x < -360) {
                  onCloseMobile();
                }
              }}
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', stiffness: 360, damping: 36, mass: 0.9 }}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-[82vw] max-w-[304px] touch-pan-y"
            >
              {renderSidebarBody(true)}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};

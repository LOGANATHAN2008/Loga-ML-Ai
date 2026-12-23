import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Code2,
  FileCode2,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  Loader2,
  Pencil,
  Play,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { GeminiModelInfo, ProviderId, StoredProviderKey } from '../types/ember';
import {
  CodeToolStep,
  CodeTreeNode,
  CodeTurnMessage,
  CodeWorkspaceItem,
  createCodeSandboxProject,
  deleteWorkspaceFile,
  fetchCodeTree,
  fetchCodeWorkspaces,
  readWorkspaceFile,
  runCodeCommand,
  streamCodeAgentTurn,
  writeWorkspaceFile,
} from '../lib/codeApi';
import { MarkdownMessage } from './MarkdownMessage';

interface CodeWorkspaceProps {
  selectedModel: GeminiModelInfo | null;
  storedKeys: Partial<Record<ProviderId, StoredProviderKey>>;
  defaultModels: GeminiModelInfo[];
  hasVerifiedKey: boolean;
  onOpenApiKeys: () => void;
  onExitDesktop?: () => void;
  isDesktopFull?: boolean;
  onTaskComplete?: (info: { changedFiles: string[]; model?: string }) => void;
}

type CodeMobilePane = 'agent' | 'files' | 'terminal';

const EASE_CODE: [number, number, number, number] = [0.22, 1, 0.36, 1];

const QUICK_MISSIONS = [
  {
    label: 'Add features & run tests',
    prompt: 'Read index.js and test.js, add multiply(a, b) and divide(a, b) with tests, then run node test.js to verify.',
  },
  {
    label: 'Inspect workspace',
    prompt: 'List all files, read the key code files, and explain how this workspace is structured.',
  },
  {
    label: 'Build interactive HTML app',
    prompt: 'Create a sleek interactive counter and calculator page in app.html using clean HTML/CSS/JS.',
  },
];

function ToolStepCard({
  step,
  onOpenFile,
}: {
  step: CodeToolStep;
  onOpenFile: (relPath: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);

  const icon =
    step.tool === 'read_file' ? (
      <FileCode2 className="h-3.5 w-3.5 text-[var(--ember-orange)]" />
    ) : step.tool === 'write_file' || step.tool === 'edit_file' ? (
      <Pencil className="h-3.5 w-3.5 text-emerald-500" />
    ) : step.tool === 'run_command' ? (
      <Terminal className="h-3.5 w-3.5 text-sky-500" />
    ) : (
      <Search className="h-3.5 w-3.5 text-[var(--ember-orange)]" />
    );

  const detailText = step.diff || step.output || '';
  const hasDetails = detailText.trim().length > 0;

  return (
    <div className="overflow-hidden rounded-[14px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] text-[12px]">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          onClick={() => {
            if (hasDetails) setExpanded((v) => !v);
          }}
          className="flex min-w-0 flex-1 items-center gap-2 text-left"
        >
          {step.status === 'running' ? (
            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[var(--ember-orange)]" />
          ) : step.status === 'done' ? (
            icon
          ) : (
            <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-rose-500" />
          )}
          <span className="truncate font-medium text-[var(--ember-text)]">
            {step.summary || `Running ${step.tool}…`}
          </span>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          {step.filePath && (
            <button
              type="button"
              onClick={() => onOpenFile(step.filePath!)}
              className="rounded-full bg-[var(--ember-pill-bg)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--ember-orange)] hover:brightness-95"
            >
              Open
            </button>
          )}
          {hasDetails && (
            <button
              type="button"
              aria-label={expanded ? 'Hide tool output' : 'Show tool output'}
              onClick={() => setExpanded((v) => !v)}
              className="rounded-full p-0.5 text-[var(--ember-text-muted)] hover:text-[var(--ember-text)]"
            >
              {expanded ? (
                <ChevronDown className="h-3.5 w-3.5" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {expanded && hasDetails && (
        <pre className="no-scrollbar max-h-[180px] overflow-auto border-t border-[var(--ember-glass-border)] bg-[#091229] p-2.5 font-mono text-[11px] leading-relaxed text-sky-100 whitespace-pre-wrap">
          {detailText}
        </pre>
      )}
    </div>
  );
}

function TreeNodeList({
  nodes,
  activePath,
  onSelectFile,
  depth = 0,
}: {
  nodes: CodeTreeNode[];
  activePath: string;
  onSelectFile: (relPath: string) => void;
  depth?: number;
}) {
  const [openDirs, setOpenDirs] = useState<Record<string, boolean>>({});

  return (
    <div className="space-y-0.5">
      {nodes.map((node) => {
        if (node.type === 'dir') {
          const isOpen = openDirs[node.path] ?? depth < 1;
          return (
            <div key={node.path}>
              <button
                type="button"
                onClick={() =>
                  setOpenDirs((prev) => ({ ...prev, [node.path]: !isOpen }))
                }
                style={{ paddingLeft: `${8 + depth * 12}px` }}
                className="flex min-h-[32px] w-full items-center gap-1.5 rounded-xl pr-2 text-left text-[12.5px] font-medium text-[var(--ember-text)] hover:bg-[var(--ember-pill-bg)]/60"
              >
                {isOpen ? (
                  <FolderOpen className="h-3.5 w-3.5 shrink-0 text-[var(--ember-orange)]" />
                ) : (
                  <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--ember-text-muted)]" />
                )}
                <span className="truncate">{node.name}</span>
              </button>
              {isOpen && node.children && node.children.length > 0 && (
                <TreeNodeList
                  nodes={node.children}
                  activePath={activePath}
                  onSelectFile={onSelectFile}
                  depth={depth + 1}
                />
              )}
            </div>
          );
        }

        const active = node.path === activePath;
        return (
          <button
            key={node.path}
            type="button"
            onClick={() => onSelectFile(node.path)}
            style={{ paddingLeft: `${8 + depth * 12}px` }}
            className={`flex min-h-[32px] w-full items-center justify-between gap-2 rounded-xl pr-2.5 text-left text-[12.5px] transition-colors ${
              active
                ? 'bg-[color-mix(in_srgb,var(--ember-orange)_14%,transparent)] font-semibold text-[var(--ember-orange)]'
                : 'text-[var(--ember-text-muted)] hover:bg-[var(--ember-pill-bg)]/60 hover:text-[var(--ember-text)]'
            }`}
          >
            <span className="flex min-w-0 items-center gap-1.5">
              <FileCode2 className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{node.name}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export const CodeWorkspace: React.FC<CodeWorkspaceProps> = ({
  selectedModel,
  storedKeys,
  defaultModels,
  hasVerifiedKey,
  onOpenApiKeys,
  onExitDesktop,
  isDesktopFull = false,
  onTaskComplete,
}) => {
  const [workspaces, setWorkspaces] = useState<CodeWorkspaceItem[]>([]);
  const [activeRoot, setActiveRoot] = useState<string>('sandbox:starter-app');
  const [tree, setTree] = useState<CodeTreeNode[]>([]);
  const [treeLoading, setTreeLoading] = useState(false);

  const [mobilePane, setMobilePane] = useState<CodeMobilePane>('agent');
  const [autoRunCommands, setAutoRunCommands] = useState(true);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');

  // Agent conversation state
  const [turns, setTurns] = useState<CodeTurnMessage[]>([]);
  const [prompt, setPrompt] = useState('');
  const [runningAgent, setRunningAgent] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const agentListRef = useRef<HTMLDivElement | null>(null);

  // File viewer / editor state
  const [openFilePath, setOpenFilePath] = useState<string>('');
  const [fileContent, setFileContent] = useState<string>('');
  const [fileDirty, setFileDirty] = useState(false);
  const [fileSaving, setFileSaving] = useState(false);
  const [newFileOpen, setNewFileOpen] = useState(false);
  const [newFilePath, setNewFilePath] = useState('');

  // Terminal runner state
  const [cmdDraft, setCmdDraft] = useState('node test.js');
  const [cmdBusy, setCmdBusy] = useState(false);
  const [cmdHistory, setCmdHistory] = useState<
    Array<{ id: string; command: string; exitCode: number; output: string }>
  >([]);

  const refreshTree = useCallback(async (root = activeRoot) => {
    setTreeLoading(true);
    const data = await fetchCodeTree(root);
    setTree(data.tree);
    setTreeLoading(false);
  }, [activeRoot]);

  const openFile = useCallback(
    async (relPath: string, root = activeRoot) => {
      const res = await readWorkspaceFile(root, relPath);
      if (!res.error) {
        setOpenFilePath(res.path);
        setFileContent(res.content);
        setFileDirty(false);
        setMobilePane('files');
      }
    },
    [activeRoot],
  );

  useEffect(() => {
    let active = true;
    void fetchCodeWorkspaces().then((list) => {
      if (!active) return;
      setWorkspaces(list);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    void refreshTree(activeRoot).then(() => {
      setOpenFilePath('');
      setFileContent('');
      setFileDirty(false);
    });
  }, [activeRoot, refreshTree]);

  useEffect(() => {
    const el = agentListRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [turns]);

  const sendToAgent = async (textOverride?: string) => {
    const clean = (textOverride ?? prompt).trim();
    if (!clean || runningAgent) return;

    if (!hasVerifiedKey || !selectedModel) {
      onOpenApiKeys();
      return;
    }

    const provider = selectedModel.provider;
    const personalKey = storedKeys[provider]?.apiKey;
    const hasServerDefault =
      selectedModel.isServerDefault ||
      defaultModels.some((m) => m.provider === provider);
    if (!personalKey && !hasServerDefault) {
      onOpenApiKeys();
      return;
    }

    if (!textOverride) setPrompt('');

    const now = Date.now();
    const userMsg: CodeTurnMessage = {
      id: `cu-${now}`,
      role: 'user',
      content: clean,
    };
    const assistantId = `ca-${now + 1}`;
    const placeholder: CodeTurnMessage = {
      id: assistantId,
      role: 'assistant',
      content: '',
      statusText: 'Starting Loga ML Code…',
      tools: [],
    };

    const historyForApi = [...turns, userMsg].map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setTurns((prev) => [...prev, userMsg, placeholder]);
    setRunningAgent(true);
    setMobilePane('agent');

    const ctrl = new AbortController();
    abortRef.current = ctrl;

    const patchAssistant = (updater: (curr: CodeTurnMessage) => CodeTurnMessage) => {
      setTurns((prev) =>
        prev.map((m) => (m.id === assistantId ? updater(m) : m)),
      );
    };

    try {
      await streamCodeAgentTurn({
        root: activeRoot,
        provider,
        apiKey: personalKey,
        model: selectedModel.id,
        autoRunCommands,
        messages: historyForApi,
        signal: ctrl.signal,
        onStatus: (text) => {
          patchAssistant((curr) => ({ ...curr, statusText: text }));
        },
        onToolStart: (step) => {
          patchAssistant((curr) => ({
            ...curr,
            tools: [
              ...(curr.tools ?? []),
              {
                id: step.id,
                tool: step.tool,
                args: step.args,
                status: 'running',
                summary: `Running ${step.tool}…`,
              },
            ],
          }));
        },
        onToolResult: (result) => {
          patchAssistant((curr) => ({
            ...curr,
            tools: (curr.tools ?? []).map((t) =>
              t.id === result.id
                ? {
                    ...t,
                    status: result.ok ? 'done' : 'error',
                    summary: result.summary,
                    diff: result.diff,
                    output: result.output,
                    filePath: result.filePath,
                  }
                : t,
            ),
          }));
        },
        onDelta: (chunk) => {
          patchAssistant((curr) => ({
            ...curr,
            statusText: undefined,
            content: `${curr.content}${chunk}`,
          }));
        },
        onFilesChanged: () => {
          void refreshTree(activeRoot);
          if (openFilePath) {
            void readWorkspaceFile(activeRoot, openFilePath).then((res) => {
              if (!res.error && !fileDirty) {
                setFileContent(res.content);
              }
            });
          }
        },
        onDone: (info) => {
          patchAssistant((curr) => ({
            ...curr,
            statusText: undefined,
            modelUsed: info.model,
            changedFiles: info.changedFiles,
          }));
          if (info.changedFiles && info.changedFiles.length > 0) {
            void refreshTree(activeRoot);
          }
          onTaskComplete?.({
            changedFiles: info.changedFiles ?? [],
            model: info.model,
          });
        },
      });
    } catch (err) {
      if (!ctrl.signal.aborted) {
        const msg = err instanceof Error ? err.message : 'Code agent failed.';
        patchAssistant((curr) => ({
          ...curr,
          statusText: undefined,
          error: msg,
        }));
      }
    } finally {
      abortRef.current = null;
      setRunningAgent(false);
    }
  };

  const handleSaveOpenFile = async () => {
    if (!openFilePath || fileSaving) return;
    setFileSaving(true);
    const res = await writeWorkspaceFile(activeRoot, openFilePath, fileContent);
    setFileSaving(false);
    if (res.ok) {
      setFileDirty(false);
      await refreshTree(activeRoot);
    }
  };

  const handleCreateNewFile = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFilePath.trim();
    if (!clean) return;
    const res = await writeWorkspaceFile(activeRoot, clean, '');
    if (res.ok) {
      setNewFileOpen(false);
      setNewFilePath('');
      await refreshTree(activeRoot);
      await openFile(clean);
    }
  };

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newProjectName.trim();
    if (!clean) return;
    const res = await createCodeSandboxProject(clean);
    if (res.workspace) {
      setWorkspaces(res.workspaces);
      setActiveRoot(res.workspace.id);
      setNewProjectOpen(false);
      setNewProjectName('');
    }
  };

  const handleRunCommand = async (cmdToRun?: string) => {
    const clean = (cmdToRun ?? cmdDraft).trim();
    if (!clean || cmdBusy) return;
    setCmdBusy(true);
    setMobilePane('terminal');
    const res = await runCodeCommand(activeRoot, clean);
    const out = [res.stdout, res.stderr].filter(Boolean).join('\n').trim() || `(exit code ${res.exitCode})`;
    setCmdHistory((prev) => [
      ...prev,
      {
        id: `cmd-${Date.now()}`,
        command: clean,
        exitCode: res.exitCode,
        output: out,
      },
    ]);
    setCmdBusy(false);
    void refreshTree(activeRoot);
  };

  const agentPane = (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Scrollable Agent Turns & Tool Execution Cards */}
      <div
        ref={agentListRef}
        className="no-scrollbar min-h-0 flex-1 space-y-4 overflow-y-auto px-3 sm:px-4 py-3"
      >
        {turns.length === 0 ? (
          <div className="mx-auto flex max-w-[460px] flex-col items-center py-4 text-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[color-mix(in_srgb,var(--ember-orange)_14%,transparent)] text-[var(--ember-orange)] ring-1 ring-[var(--ember-orange)]/30">
              <Code2 className="h-6 w-6" />
            </div>
            <h3 className="text-[18px] font-bold tracking-[-0.02em] text-[var(--ember-text)]">
              Loga ML Code Agent
            </h3>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--ember-text-muted)]">
              Inspects files, edits code with diffs, and runs commands &amp; tests directly inside your workspace — just like Antigravity and Claude Code.
            </p>

            <div className="mt-4 w-full space-y-2 text-left">
              {QUICK_MISSIONS.map((m) => (
                <button
                  key={m.label}
                  type="button"
                  onClick={() => void sendToAgent(m.prompt)}
                  className="ember-glass flex w-full items-center justify-between gap-2 rounded-[16px] px-3.5 py-2.5 text-left transition-colors hover:border-[var(--ember-orange)]/40"
                >
                  <div className="min-w-0">
                    <span className="block text-[13px] font-semibold text-[var(--ember-text)]">
                      {m.label}
                    </span>
                    <span className="block truncate text-[11.5px] text-[var(--ember-text-muted)]">
                      {m.prompt}
                    </span>
                  </div>
                  <Sparkles className="h-4 w-4 shrink-0 text-[var(--ember-orange)]" />
                </button>
              ))}
            </div>
          </div>
        ) : (
          turns.map((turn) => {
            if (turn.role === 'user') {
              return (
                <div key={turn.id} className="flex justify-end">
                  <div
                    className="ember-on-accent max-w-[86%] rounded-[20px] rounded-br-[6px] px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white shadow-sm"
                    style={{
                      background:
                        'linear-gradient(135deg, var(--ember-orange, #2563EB) 0%, var(--ember-core, #0EA5E9) 100%)',
                    }}
                  >
                    <p className="whitespace-pre-wrap break-words">{turn.content}</p>
                  </div>
                </div>
              );
            }

            return (
              <div key={turn.id} className="space-y-2.5">
                {turn.tools && turn.tools.length > 0 && (
                  <div className="space-y-1.5">
                    {turn.tools.map((step) => (
                      <ToolStepCard
                        key={step.id}
                        step={step}
                        onOpenFile={(fp) => void openFile(fp)}
                      />
                    ))}
                  </div>
                )}

                {turn.statusText && (
                  <div className="flex items-center gap-2 px-1 text-[12.5px] font-medium text-[var(--ember-orange)]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>{turn.statusText}</span>
                  </div>
                )}

                {turn.error && (
                  <div
                    role="alert"
                    className="rounded-[14px] border border-rose-500/35 bg-rose-500/10 px-3 py-2.5 text-[12.5px] text-rose-500"
                  >
                    {turn.error}
                  </div>
                )}

                {turn.content && (
                  <div className="rounded-[18px] border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-3.5 py-3 shadow-sm">
                    <MarkdownMessage content={turn.content} />
                    {turn.changedFiles && turn.changedFiles.length > 0 && (
                      <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[var(--ember-glass-border)] pt-2.5">
                        <span className="text-[11px] font-medium text-[var(--ember-text-muted)]">
                          Modified:
                        </span>
                        {turn.changedFiles.map((fp) => (
                          <button
                            key={fp}
                            type="button"
                            onClick={() => void openFile(fp)}
                            className="inline-flex items-center gap-1 rounded-full bg-[var(--ember-pill-bg)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ember-orange)] hover:brightness-95"
                          >
                            <FileCode2 className="h-3 w-3" />
                            <span>{fp}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Compact Agent Prompt Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendToAgent();
        }}
        className="shrink-0 border-t border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)]/85 px-3 py-2 backdrop-blur-md"
      >
        <div className="flex items-center gap-2 rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-input-bg)] px-3 py-1.5">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask Loga ML Code to build, fix, or run tests…"
            aria-label="Ask Loga ML Code"
            className="min-w-0 flex-1 bg-transparent text-[13.5px] text-[var(--ember-text)] placeholder:text-[var(--ember-text-muted)] focus:outline-none"
          />
          {runningAgent ? (
            <button
              type="button"
              aria-label="Stop code agent"
              onClick={() => abortRef.current?.abort()}
              className="ember-on-accent flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-rose-500 text-white"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={!prompt.trim()}
              aria-label="Run code agent"
              className="ember-on-accent flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--ember-orange)] text-white transition-all hover:brightness-110 disabled:opacity-40"
            >
              <ArrowUp className="h-4 w-4" />
            </button>
          )}
        </div>
      </form>
    </div>
  );

  const filesPane = (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* File Toolbar */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--ember-glass-border)] px-3 py-2">
        <span className="truncate text-[12px] font-semibold text-[var(--ember-text)]">
          {openFilePath || 'Workspace Files'}
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="New file"
            aria-label="New file"
            onClick={() => setNewFileOpen((v) => !v)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--ember-pill-bg)] text-[var(--ember-text)] hover:brightness-95"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Refresh files"
            aria-label="Refresh files"
            onClick={() => void refreshTree()}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--ember-pill-bg)] text-[var(--ember-text)] hover:brightness-95"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${treeLoading ? 'animate-spin' : ''}`} />
          </button>
          {openFilePath && fileDirty && (
            <button
              type="button"
              disabled={fileSaving}
              onClick={() => void handleSaveOpenFile()}
              className="ember-on-accent inline-flex h-8 items-center gap-1 rounded-full bg-[var(--ember-orange)] px-3 text-[11.5px] font-semibold text-white"
            >
              <Save className="h-3 w-3" />
              <span>{fileSaving ? 'Saving…' : 'Save'}</span>
            </button>
          )}
          {openFilePath && (
            <button
              type="button"
              aria-label="Close open file"
              onClick={() => {
                setOpenFilePath('');
                setFileDirty(false);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[var(--ember-text-muted)] hover:bg-[var(--ember-pill-bg)] lg:hidden"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {newFileOpen && (
        <form
          onSubmit={(e) => void handleCreateNewFile(e)}
          className="flex items-center gap-2 border-b border-[var(--ember-glass-border)] px-3 py-2"
        >
          <input
            type="text"
            autoFocus
            value={newFilePath}
            onChange={(e) => setNewFilePath(e.target.value)}
            placeholder="e.g. src/helper.js"
            className="min-w-0 flex-1 rounded-xl border border-[var(--ember-glass-border)] bg-[var(--ember-input-bg)] px-2.5 py-1 text-[12.5px] text-[var(--ember-text)] focus:outline-none"
          />
          <button
            type="submit"
            className="ember-on-accent rounded-full bg-[var(--ember-orange)] px-3 py-1 text-[11.5px] font-semibold text-white"
          >
            Create
          </button>
        </form>
      )}

      {/* Either File Tree or Active File Editor */}
      {openFilePath ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-[var(--ember-glass-border)] bg-[var(--ember-pill-bg)]/45 px-3 py-1.5 text-[11px] text-[var(--ember-text-muted)]">
            <button
              type="button"
              onClick={() => setOpenFilePath('')}
              className="font-semibold text-[var(--ember-orange)] hover:underline"
            >
              ← Back to files
            </button>
            <button
              type="button"
              onClick={async () => {
                const ok = await deleteWorkspaceFile(activeRoot, openFilePath);
                if (ok) {
                  setOpenFilePath('');
                  await refreshTree();
                }
              }}
              className="inline-flex items-center gap-1 text-rose-500 hover:underline"
            >
              <Trash2 className="h-3 w-3" />
              <span>Delete</span>
            </button>
          </div>
          <textarea
            value={fileContent}
            onChange={(e) => {
              setFileContent(e.target.value);
              setFileDirty(true);
            }}
            spellCheck={false}
            aria-label={`Editing ${openFilePath}`}
            className="no-scrollbar min-h-0 flex-1 resize-none bg-[#091229] p-3 font-mono text-[12px] leading-[1.55] text-slate-100 focus:outline-none"
          />
        </div>
      ) : (
        <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto p-2">
          {tree.length === 0 ? (
            <p className="py-8 text-center text-[12.5px] text-[var(--ember-text-muted)]">
              No files yet in this workspace.
            </p>
          ) : (
            <TreeNodeList
              nodes={tree}
              activePath={openFilePath}
              onSelectFile={(fp) => void openFile(fp)}
            />
          )}
        </div>
      )}
    </div>
  );

  const terminalPane = (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[var(--ember-glass-border)] px-3 py-2">
        {['node test.js', 'node index.js', 'npm run build'].map((quick) => (
          <button
            key={quick}
            type="button"
            onClick={() => void handleRunCommand(quick)}
            className="rounded-full bg-[var(--ember-pill-bg)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--ember-text)] hover:brightness-95"
          >
            $ {quick}
          </button>
        ))}
      </div>

      <div className="no-scrollbar min-h-0 flex-1 space-y-2 overflow-y-auto bg-[#070E20] p-3 font-mono text-[11.5px] text-slate-100">
        {cmdHistory.length === 0 ? (
          <p className="text-slate-400">
            Run any Node, test, or build command inside the active workspace root.
          </p>
        ) : (
          cmdHistory.map((item) => (
            <div key={item.id} className="space-y-1 border-b border-white/10 pb-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sky-300">$ {item.command}</span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] ${
                    item.exitCode === 0
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {item.exitCode === 0 && <Check className="h-2.5 w-2.5" />}
                  exit {item.exitCode}
                </span>
              </div>
              <pre className="whitespace-pre-wrap text-[11px] leading-relaxed text-slate-200">
                {item.output}
              </pre>
            </div>
          ))
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleRunCommand();
        }}
        className="flex shrink-0 items-center gap-2 border-t border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-3 py-2"
      >
        <Terminal className="h-4 w-4 shrink-0 text-[var(--ember-orange)]" />
        <input
          type="text"
          value={cmdDraft}
          onChange={(e) => setCmdDraft(e.target.value)}
          placeholder="Type command (e.g. node test.js)"
          className="min-w-0 flex-1 bg-transparent font-mono text-[12.5px] text-[var(--ember-text)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={cmdBusy || !cmdDraft.trim()}
          className="ember-on-accent inline-flex h-8 items-center gap-1 rounded-full bg-[var(--ember-orange)] px-3 text-[11.5px] font-semibold text-white disabled:opacity-45"
        >
          {cmdBusy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
          <span>Run</span>
        </button>
      </form>
    </div>
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: EASE_CODE }}
      className="flex min-h-0 flex-1 flex-col gap-2 px-3 min-[375px]:px-4 sm:px-6 pb-2"
    >
      {/* Top Workspace Control Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="text-[22px] sm:text-[26px] font-bold leading-none tracking-[-0.03em] text-[var(--ember-text)]">
            Code
          </h2>
          <select
            aria-label="Select code workspace"
            value={activeRoot}
            onChange={(e) => setActiveRoot(e.target.value)}
            className="max-w-[165px] sm:max-w-[240px] truncate rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] px-3 py-1 text-[12px] font-medium text-[var(--ember-text)] focus:outline-none"
          >
            {workspaces.length === 0 ? (
              <option value="sandbox:starter-app">Sandbox · starter-app</option>
            ) : (
              workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>
                  {ws.label}
                </option>
              ))
            )}
          </select>

          <button
            type="button"
            title="New sandbox project"
            aria-label="New sandbox project"
            onClick={() => setNewProjectOpen((v) => !v)}
            className="ember-glass flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--ember-text)] hover:brightness-95"
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoRunCommands((v) => !v)}
            className={`inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors ${
              autoRunCommands
                ? 'bg-emerald-500/15 text-emerald-600 ring-1 ring-emerald-500/30'
                : 'bg-[var(--ember-pill-bg)] text-[var(--ember-text-muted)]'
            }`}
          >
            <CheckCircle2 className="h-3 w-3" />
            <span>{autoRunCommands ? 'Auto-Run On' : 'Auto-Run Off'}</span>
          </button>

          {isDesktopFull && onExitDesktop && (
            <button
              type="button"
              onClick={onExitDesktop}
              className="ember-glass inline-flex h-8 items-center gap-1 rounded-full px-3 text-[12px] font-medium text-[var(--ember-text)]"
            >
              <X className="h-3.5 w-3.5" />
              <span>Close</span>
            </button>
          )}
        </div>
      </div>

      {newProjectOpen && (
        <form
          onSubmit={(e) => void handleCreateProject(e)}
          className="ember-glass flex items-center gap-2 rounded-2xl px-3 py-2"
        >
          <input
            type="text"
            autoFocus
            value={newProjectName}
            onChange={(e) => setNewProjectName(e.target.value)}
            placeholder="New sandbox project name (e.g. todo-app)"
            className="min-w-0 flex-1 bg-transparent text-[13px] text-[var(--ember-text)] focus:outline-none"
          />
          <button
            type="submit"
            className="ember-on-accent rounded-full bg-[var(--ember-orange)] px-3.5 py-1 text-[12px] font-semibold text-white"
          >
            Create
          </button>
        </form>
      )}

      {/* Mobile Pane Switcher (< lg) */}
      <div className="grid grid-cols-3 gap-1 rounded-full border border-[var(--ember-glass-border)] bg-[var(--ember-surface-bg)] p-1 lg:hidden">
        {(
          [
            { id: 'agent', label: 'Agent', icon: Sparkles },
            { id: 'files', label: 'Files', icon: FileCode2 },
            { id: 'terminal', label: 'Terminal', icon: Terminal },
          ] as const
        ).map((item) => {
          const active = mobilePane === item.id;
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setMobilePane(item.id)}
              className={`flex min-h-[34px] items-center justify-center gap-1.5 rounded-full text-[12px] font-semibold transition-all ${
                active
                  ? 'ember-on-accent bg-[var(--ember-orange)] text-white shadow-sm'
                  : 'text-[var(--ember-text-muted)] hover:text-[var(--ember-text)]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Workspace Frame: Responsive Single-Pane Mobile / 3-Column Desktop IDE (single DOM instance) */}
      <div className="ember-shadow-soft ember-glass relative grid min-h-0 flex-1 grid-cols-1 overflow-hidden rounded-[24px] lg:grid-cols-12">
        <div
          className={`${
            mobilePane === 'files' ? 'flex' : 'hidden'
          } min-h-0 flex-col border-[var(--ember-glass-border)] lg:col-span-3 lg:flex lg:border-r`}
        >
          {filesPane}
        </div>
        <div
          className={`${
            mobilePane === 'agent' ? 'flex' : 'hidden'
          } min-h-0 flex-col border-[var(--ember-glass-border)] lg:col-span-5 lg:flex lg:border-r`}
        >
          {agentPane}
        </div>
        <div
          className={`${
            mobilePane === 'terminal' ? 'flex' : 'hidden'
          } min-h-0 flex-col lg:col-span-4 lg:flex`}
        >
          {terminalPane}
        </div>
      </div>
    </motion.div>
  );
};

export default CodeWorkspace;

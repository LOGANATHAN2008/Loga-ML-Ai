import { ProviderId } from '../types/ember';
import { apiUrl } from './apiConfig';

export interface CodeWorkspaceItem {
  id: string;
  label: string;
  rootPath: string;
  kind: 'sandbox' | 'project' | 'custom';
}

export interface CodeTreeNode {
  name: string;
  path: string;
  type: 'file' | 'dir';
  size?: number;
  children?: CodeTreeNode[];
}

export interface CodeToolStep {
  id: string;
  tool: string;
  args: Record<string, unknown>;
  status: 'running' | 'done' | 'error';
  summary: string;
  diff?: string;
  output?: string;
  filePath?: string;
}

export interface CodeTurnMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  statusText?: string;
  tools?: CodeToolStep[];
  error?: string;
  changedFiles?: string[];
  modelUsed?: string;
}

export async function fetchCodeWorkspaces(): Promise<CodeWorkspaceItem[]> {
  const res = await fetch(apiUrl('/api/code/workspaces'));
  if (!res.ok) return [];
  const j = (await res.json().catch(() => ({}))) as { workspaces?: CodeWorkspaceItem[] };
  return Array.isArray(j.workspaces) ? j.workspaces : [];
}

export async function createCodeSandboxProject(
  name: string,
): Promise<{ workspace?: CodeWorkspaceItem; workspaces: CodeWorkspaceItem[]; error?: string }> {
  const res = await fetch(apiUrl('/api/code/workspaces'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  const j = (await res.json().catch(() => ({}))) as {
    workspace?: CodeWorkspaceItem;
    workspaces?: CodeWorkspaceItem[];
    error?: string;
  };
  return {
    workspace: j.workspace,
    workspaces: Array.isArray(j.workspaces) ? j.workspaces : [],
    error: res.ok ? undefined : j.error || 'Could not create workspace.',
  };
}

export async function fetchCodeTree(
  root: string,
): Promise<{ rootPath: string; tree: CodeTreeNode[] }> {
  const res = await fetch(apiUrl(`/api/code/tree?root=${encodeURIComponent(root)}`));
  if (!res.ok) return { rootPath: root, tree: [] };
  const j = (await res.json().catch(() => ({}))) as {
    rootPath?: string;
    tree?: CodeTreeNode[];
  };
  return {
    rootPath: j.rootPath || root,
    tree: Array.isArray(j.tree) ? j.tree : [],
  };
}

export async function readWorkspaceFile(
  root: string,
  filePath: string,
): Promise<{ path: string; content: string; error?: string }> {
  const res = await fetch(
    apiUrl(`/api/code/file?root=${encodeURIComponent(root)}&path=${encodeURIComponent(filePath)}`),
  );
  const j = (await res.json().catch(() => ({}))) as {
    path?: string;
    content?: string;
    error?: string;
  };
  if (!res.ok) {
    return { path: filePath, content: '', error: j.error || 'Failed to read file.' };
  }
  return { path: j.path || filePath, content: j.content ?? '' };
}

export async function writeWorkspaceFile(
  root: string,
  filePath: string,
  content: string,
): Promise<{ ok: boolean; error?: string }> {
  const res = await fetch(apiUrl('/api/code/file'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ root, path: filePath, content }),
  });
  const j = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  return { ok: Boolean(res.ok && j.ok), error: j.error };
}

export async function deleteWorkspaceFile(
  root: string,
  filePath: string,
): Promise<boolean> {
  const res = await fetch(apiUrl('/api/code/file'), {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ root, path: filePath }),
  });
  return res.ok;
}

export async function runCodeCommand(
  root: string,
  command: string,
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  const res = await fetch(apiUrl('/api/code/run'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ root, command }),
  });
  return (await res.json().catch(() => ({
    exitCode: 1,
    stdout: '',
    stderr: 'Command failed.',
  }))) as { exitCode: number; stdout: string; stderr: string };
}

export interface StreamCodeAgentParams {
  root: string;
  provider?: ProviderId;
  apiKey?: string;
  model?: string;
  autoRunCommands: boolean;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal?: AbortSignal;
  onStatus: (text: string) => void;
  onToolStart: (step: { id: string; tool: string; args: Record<string, unknown> }) => void;
  onToolResult: (result: {
    id: string;
    tool: string;
    ok: boolean;
    summary: string;
    diff?: string;
    output?: string;
    filePath?: string;
  }) => void;
  onDelta: (chunk: string) => void;
  onFilesChanged: (files: string[]) => void;
  onDone: (info: { model?: string; changedFiles?: string[] }) => void;
}

export async function streamCodeAgentTurn(params: StreamCodeAgentParams): Promise<void> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (params.provider) headers['x-ember-provider'] = params.provider;
  if (params.apiKey) headers['x-ember-api-key'] = params.apiKey;

  const res = await fetch(apiUrl('/api/code/agent'), {
    method: 'POST',
    headers,
    signal: params.signal,
    body: JSON.stringify({
      root: params.root,
      provider: params.provider,
      model: params.model,
      autoRunCommands: params.autoRunCommands,
      messages: params.messages,
    }),
  });

  if (!res.ok || !res.body) {
    throw new Error(`Code agent request failed (HTTP ${res.status}).`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  while (!params.signal?.aborted) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      if (!line.startsWith('data:')) continue;
      const raw = line.slice(5).trim();
      if (!raw || raw === '[DONE]') continue;
      try {
        const evt = JSON.parse(raw) as Record<string, unknown>;
        if (evt.type === 'error') {
          throw new Error(String(evt.error || 'Code agent error.'));
        }
        if (evt.type === 'status' && typeof evt.text === 'string') {
          params.onStatus(evt.text);
        } else if (evt.type === 'tool_start') {
          params.onToolStart({
            id: String(evt.id || ''),
            tool: String(evt.tool || ''),
            args: (evt.args as Record<string, unknown>) || {},
          });
        } else if (evt.type === 'tool_result') {
          params.onToolResult({
            id: String(evt.id || ''),
            tool: String(evt.tool || ''),
            ok: Boolean(evt.ok),
            summary: String(evt.summary || ''),
            diff: typeof evt.diff === 'string' ? evt.diff : undefined,
            output: typeof evt.output === 'string' ? evt.output : undefined,
            filePath: typeof evt.filePath === 'string' ? evt.filePath : undefined,
          });
        } else if (evt.type === 'delta' && typeof evt.delta === 'string') {
          params.onDelta(evt.delta);
        } else if (evt.type === 'files_changed' && Array.isArray(evt.files)) {
          params.onFilesChanged(evt.files.map(String));
        } else if (evt.type === 'done') {
          params.onDone({
            model: typeof evt.model === 'string' ? evt.model : undefined,
            changedFiles: Array.isArray(evt.changedFiles)
              ? evt.changedFiles.map(String)
              : undefined,
          });
        }
      } catch (err) {
        if (err instanceof Error && !/JSON/i.test(err.message)) {
          throw err;
        }
      }
    }
  }
}

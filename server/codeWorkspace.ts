import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type express from 'express';

export type CodeProviderId = 'gemini' | 'openai' | 'anthropic' | 'groq' | 'openrouter';

export interface CodeWorkspaceInfo {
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

export interface CodeAgentBridge {
  getProviderAuth: (
    req: express.Request,
    bodyProvider?: string,
    bodyModel?: string,
  ) => {
    provider: CodeProviderId | null;
    rawModel: string;
    apiKey: string;
  };
  getGroqFallbackOrder: (
    apiKey: string,
    primaryModel: string,
    needVision: boolean,
  ) => Promise<string[]>;
  markGroqCooldown: (
    apiKey: string,
    modelId: string,
    rawBody: string,
    retryAfter?: string | null,
  ) => void;
  classifyHttpError: (
    status: number,
    rawBody: string,
    provider: CodeProviderId,
    apiKey?: string,
    retryAfter?: string | null,
  ) => { code: string; message: string };
  sanitizeSecret: (text: string, rawKey?: string) => string;
}

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  '.data',
  '.next',
  'build',
  'coverage',
  '.turbo',
]);

const SENSITIVE_FILE_RE = /(^\.env(\.|$)|\.pem$|\.key$|credentials.*\.json$)/i;

const DANGEROUS_CMD_RE =
  /(\brm\s+-rf\s+[\/\\]|\bformat\s+[a-z]:|\bshutdown\b|\breboot\b|\bmkfs\b|\bdel\s+\/[sqf].*[a-z]:\\|\bremove-item\b.*-recurse.*[a-z]:\\|\breg\s+delete\b)/i;

function seedStarterProjectIfNeeded(sandboxRoot: string): void {
  const starterDir = path.join(sandboxRoot, 'starter-app');
  fs.mkdirSync(starterDir, { recursive: true });
  const existing = fs.readdirSync(starterDir);
  if (existing.length > 0) return;

  fs.writeFileSync(
    path.join(starterDir, 'package.json'),
    JSON.stringify(
      {
        name: 'loga-starter-app',
        version: '1.0.0',
        type: 'module',
        scripts: {
          test: 'node test.js',
        },
      },
      null,
      2,
    ),
    'utf8',
  );

  fs.writeFileSync(
    path.join(starterDir, 'index.js'),
    [
      '/**',
      ' * Starter workspace module — ask Loga ML Code to add features, fix bugs, or run tests!',
      ' */',
      'export function greet(name = "World") {',
      '  return `Hello, ${name}!`;',
      '}',
      '',
      'export function sum(numbers) {',
      '  return numbers.reduce((acc, n) => acc + n, 0);',
      '}',
      '',
      'if (process.argv[1] && process.argv[1].endsWith("index.js")) {',
      '  console.log(greet("Loga ML Code"));',
      '  console.log("Sum(1..5) =", sum([1, 2, 3, 4, 5]));',
      '}',
      '',
    ].join('\n'),
    'utf8',
  );

  fs.writeFileSync(
    path.join(starterDir, 'test.js'),
    [
      "import assert from 'node:assert/strict';",
      "import { greet, sum } from './index.js';",
      '',
      "assert.equal(greet('Logan'), 'Hello, Logan!');",
      'assert.equal(sum([2, 4, 6]), 12);',
      "console.log('All starter-app tests passed!');",
      '',
    ].join('\n'),
    'utf8',
  );

  fs.writeFileSync(
    path.join(starterDir, 'README.md'),
    [
      '# Loga ML Code Starter Workspace',
      '',
      'Try asking Loga ML Code:',
      '- "Read index.js and add a subtract and multiply function with unit tests in test.js, then run node test.js"',
      '- "Create a sleek interactive HTML calculator page in calculator.html"',
      '',
    ].join('\n'),
    'utf8',
  );
}

function normalizeRelPath(relPath: string): string {
  return (relPath || '.')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .trim() || '.';
}

function resolveSafePath(wsRoot: string, relPath: string): string | null {
  const cleanRel = normalizeRelPath(relPath);
  const resolvedRoot = path.resolve(wsRoot);
  const target = path.resolve(resolvedRoot, cleanRel);
  if (target !== resolvedRoot && !target.startsWith(resolvedRoot + path.sep)) {
    return null;
  }
  const base = path.basename(target);
  if (SENSITIVE_FILE_RE.test(base)) {
    return null;
  }
  return target;
}

function computeSimpleDiff(
  relPath: string,
  beforeText: string | null,
  afterText: string,
): { added: number; removed: number; preview: string } {
  const prevLines = beforeText === null ? [] : beforeText.split(/\r?\n/);
  const nextLines = afterText.split(/\r?\n/);
  if (beforeText === null) {
    const sample = nextLines.slice(0, 18).map((l) => `+ ${l}`);
    if (nextLines.length > 18) sample.push(`... (+${nextLines.length - 18} more lines)`);
    return {
      added: nextLines.length,
      removed: 0,
      preview: `Created ${relPath} (${nextLines.length} lines)\n${sample.join('\n')}`,
    };
  }

  const prevSet = new Set(prevLines);
  const nextSet = new Set(nextLines);
  let added = 0;
  let removed = 0;
  const diffLines: string[] = [];

  for (const l of prevLines) {
    if (!nextSet.has(l)) {
      removed++;
      if (diffLines.length < 18) diffLines.push(`- ${l}`);
    }
  }
  for (const l of nextLines) {
    if (!prevSet.has(l)) {
      added++;
      if (diffLines.length < 24) diffLines.push(`+ ${l}`);
    }
  }
  return {
    added,
    removed,
    preview:
      diffLines.length > 0
        ? diffLines.join('\n')
        : `Updated ${relPath} (${nextLines.length} lines)`,
  };
}

function buildTree(
  wsRoot: string,
  currentDir: string,
  depth = 0,
  maxDepth = 4,
): CodeTreeNode[] {
  if (depth > maxDepth) return [];
  let entries: fs.Dirent[] = [];
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const dirs: CodeTreeNode[] = [];
  const files: CodeTreeNode[] = [];

  for (const ent of entries) {
    if (SKIP_DIRS.has(ent.name) || SENSITIVE_FILE_RE.test(ent.name)) continue;
    const full = path.join(currentDir, ent.name);
    const rel = path.relative(wsRoot, full).replace(/\\/g, '/');
    if (ent.isDirectory()) {
      dirs.push({
        name: ent.name,
        path: rel,
        type: 'dir',
        children: depth < maxDepth ? buildTree(wsRoot, full, depth + 1, maxDepth) : [],
      });
    } else if (ent.isFile()) {
      let size = 0;
      try {
        size = fs.statSync(full).size;
      } catch {
        size = 0;
      }
      files.push({
        name: ent.name,
        path: rel,
        type: 'file',
        size,
      });
    }
  }

  dirs.sort((a, b) => a.name.localeCompare(b.name));
  files.sort((a, b) => a.name.localeCompare(b.name));
  return [...dirs, ...files].slice(0, 140);
}

function flattenTreeList(nodes: CodeTreeNode[], out: string[] = []): string[] {
  for (const n of nodes) {
    if (n.type === 'file') out.push(n.path);
    if (n.children) flattenTreeList(n.children, out);
  }
  return out;
}

function searchWorkspaceText(
  wsRoot: string,
  query: string,
  maxResults = 40,
): Array<{ file: string; line: number; text: string }> {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  const matches: Array<{ file: string; line: number; text: string }> = [];

  const walk = (dir: string) => {
    if (matches.length >= maxResults) return;
    let entries: fs.Dirent[] = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (matches.length >= maxResults) break;
      if (SKIP_DIRS.has(ent.name) || SENSITIVE_FILE_RE.test(ent.name)) continue;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        walk(full);
      } else if (ent.isFile()) {
        try {
          const stat = fs.statSync(full);
          if (stat.size > 350_000) continue;
          const raw = fs.readFileSync(full, 'utf8');
          if (raw.includes('\u0000')) continue;
          const lines = raw.split(/\r?\n/);
          const rel = path.relative(wsRoot, full).replace(/\\/g, '/');
          for (let i = 0; i < lines.length; i++) {
            if (lines[i].toLowerCase().includes(q)) {
              matches.push({
                file: rel,
                line: i + 1,
                text: lines[i].trim().slice(0, 180),
              });
              if (matches.length >= maxResults) break;
            }
          }
        } catch {
          // Ignore binary/unreadable file
        }
      }
    }
  };

  walk(wsRoot);
  return matches;
}

function runWorkspaceCommand(
  wsRoot: string,
  command: string,
  timeoutMs = 20_000,
): Promise<{ exitCode: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    const cleanCmd = (command || '').trim();
    if (!cleanCmd) {
      resolve({ exitCode: 1, stdout: '', stderr: 'Empty command.' });
      return;
    }
    if (DANGEROUS_CMD_RE.test(cleanCmd)) {
      resolve({
        exitCode: 1,
        stdout: '',
        stderr: 'Blocked potentially destructive OS-level command for safety.',
      });
      return;
    }

    const isWin = process.platform === 'win32';
    const child = isWin
      ? spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cleanCmd], {
          cwd: wsRoot,
          env: { ...process.env },
          windowsHide: true,
        })
      : spawn('/bin/sh', ['-lc', cleanCmd], {
          cwd: wsRoot,
          env: { ...process.env },
        });

    let stdout = '';
    let stderr = '';
    const maxBytes = 28_000;
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      try {
        child.kill('SIGTERM');
      } catch {
        // Ignore kill error
      }
      resolve({
        exitCode: 124,
        stdout: stdout.slice(0, maxBytes),
        stderr: `${stderr.slice(0, maxBytes)}\n[Timed out after ${Math.round(timeoutMs / 1000)}s]`.trim(),
      });
    }, timeoutMs);

    child.stdout?.on('data', (chunk: Buffer) => {
      if (stdout.length < maxBytes) {
        stdout += chunk.toString('utf8');
      }
    });
    child.stderr?.on('data', (chunk: Buffer) => {
      if (stderr.length < maxBytes) {
        stderr += chunk.toString('utf8');
      }
    });
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ exitCode: 1, stdout, stderr: err.message });
    });
    child.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        exitCode: typeof code === 'number' ? code : 0,
        stdout: stdout.slice(0, maxBytes),
        stderr: stderr.slice(0, maxBytes),
      });
    });
  });
}

const OPENAI_STYLE_TOOLS = [
  {
    type: 'function',
    function: {
      name: 'list_files',
      description: 'List files and directories inside the active workspace.',
      parameters: {
        type: 'object',
        properties: {
          dir: { type: 'string', description: 'Optional relative subdirectory (default ".")' },
        },
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'search_code',
      description: 'Search for a text pattern or symbol across workspace files.',
      parameters: {
        type: 'object',
        properties: {
          query: { type: 'string', description: 'Search text or identifier' },
        },
        required: ['query'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'read_file',
      description: 'Read a file inside the workspace with line numbers.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative path inside workspace' },
          startLine: { type: 'number', description: 'Optional 1-indexed start line' },
          endLine: { type: 'number', description: 'Optional 1-indexed end line' },
        },
        required: ['path'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'write_file',
      description: 'Create a new file or overwrite an existing file in the workspace.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative file path inside workspace' },
          content: { type: 'string', description: 'Full UTF-8 file contents' },
        },
        required: ['path', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'edit_file',
      description: 'Replace an exact target snippet inside an existing workspace file.',
      parameters: {
        type: 'object',
        properties: {
          path: { type: 'string', description: 'Relative file path' },
          target: { type: 'string', description: 'Exact existing text to replace' },
          replacement: { type: 'string', description: 'Replacement text' },
        },
        required: ['path', 'target', 'replacement'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'run_command',
      description: 'Run a build, test, lint, node, python, or inspection command in the workspace root.',
      parameters: {
        type: 'object',
        properties: {
          command: { type: 'string', description: 'Shell command to run in workspace cwd' },
        },
        required: ['command'],
      },
    },
  },
];

function writeSse(res: express.Response, payload: Record<string, unknown>) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

export function registerCodeWorkspaceRoutes(
  app: express.Express,
  deps: {
    dataDir: string;
    appRootDir: string;
    bridge: CodeAgentBridge;
  },
): void {
  const sandboxBaseDir = path.join(deps.dataDir, 'code-workspace');
  seedStarterProjectIfNeeded(sandboxBaseDir);

  const listAvailableWorkspaces = (): CodeWorkspaceInfo[] => {
    const list: CodeWorkspaceInfo[] = [];
    try {
      const subdirs = fs.readdirSync(sandboxBaseDir, { withFileTypes: true }).filter((d) => d.isDirectory());
      for (const d of subdirs) {
        const full = path.join(sandboxBaseDir, d.name);
        list.push({
          id: `sandbox:${d.name}`,
          label: d.name === 'starter-app' ? 'Sandbox · starter-app' : `Sandbox · ${d.name}`,
          rootPath: full,
          kind: 'sandbox',
        });
      }
    } catch {
      // Ignore
    }
    list.push({
      id: 'current-project',
      label: `Current App (${path.basename(deps.appRootDir)})`,
      rootPath: deps.appRootDir,
      kind: 'project',
    });
    return list;
  };

  const resolveWorkspaceRoot = (requestedRoot?: string): string => {
    const clean = (requestedRoot || '').trim();
    if (!clean || clean === 'sandbox:starter-app') {
      return path.join(sandboxBaseDir, 'starter-app');
    }
    if (clean === 'current-project') {
      return deps.appRootDir;
    }
    if (clean.startsWith('sandbox:')) {
      const name = clean.slice('sandbox:'.length).replace(/[^a-zA-Z0-9_-]/g, '');
      if (name) {
        const dir = path.join(sandboxBaseDir, name);
        fs.mkdirSync(dir, { recursive: true });
        return dir;
      }
    }
    // Check if matches an existing workspace path or valid folder on local dev machine
    const resolved = path.resolve(clean);
    if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
      return resolved;
    }
    return path.join(sandboxBaseDir, 'starter-app');
  };

  app.get('/api/code/workspaces', (_req, res) => {
    res.json({ workspaces: listAvailableWorkspaces() });
  });

  app.post('/api/code/workspaces', (req, res) => {
    const rawName = String((req.body as { name?: string } | undefined)?.name || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40);
    if (!rawName) {
      res.status(400).json({ error: 'Provide a valid project folder name.' });
      return;
    }
    const dir = path.join(sandboxBaseDir, rawName);
    fs.mkdirSync(dir, { recursive: true });
    if (fs.readdirSync(dir).length === 0) {
      fs.writeFileSync(
        path.join(dir, 'README.md'),
        `# ${rawName}\n\nCreated in Loga ML Code.\n`,
        'utf8',
      );
    }
    res.json({
      workspace: {
        id: `sandbox:${rawName}`,
        label: `Sandbox · ${rawName}`,
        rootPath: dir,
        kind: 'sandbox',
      },
      workspaces: listAvailableWorkspaces(),
    });
  });

  app.get('/api/code/tree', (req, res) => {
    const wsRoot = resolveWorkspaceRoot(String(req.query.root || ''));
    const tree = buildTree(wsRoot, wsRoot, 0, 4);
    res.json({ rootPath: wsRoot, tree });
  });

  app.get('/api/code/file', (req, res) => {
    const wsRoot = resolveWorkspaceRoot(String(req.query.root || ''));
    const rel = String(req.query.path || '');
    const full = resolveSafePath(wsRoot, rel);
    if (!full || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
      res.status(404).json({ error: 'File not found or protected.' });
      return;
    }
    try {
      const stat = fs.statSync(full);
      if (stat.size > 400_000) {
        res.status(400).json({ error: 'File exceeds 400 KB preview limit.' });
        return;
      }
      const content = fs.readFileSync(full, 'utf8');
      res.json({ path: normalizeRelPath(rel), content, size: stat.size });
    } catch {
      res.status(500).json({ error: 'Failed to read file.' });
    }
  });

  app.post('/api/code/file', (req, res) => {
    const body = (req.body ?? {}) as { root?: string; path?: string; content?: string };
    const wsRoot = resolveWorkspaceRoot(body.root);
    const rel = String(body.path || '');
    const full = resolveSafePath(wsRoot, rel);
    if (!full || normalizeRelPath(rel) === '.') {
      res.status(400).json({ error: 'Valid non-protected file path required.' });
      return;
    }
    const content = typeof body.content === 'string' ? body.content : '';
    const prev = fs.existsSync(full) && fs.statSync(full).isFile()
      ? fs.readFileSync(full, 'utf8')
      : null;
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
    const diff = computeSimpleDiff(normalizeRelPath(rel), prev, content);
    res.json({ ok: true, path: normalizeRelPath(rel), diff });
  });

  app.delete('/api/code/file', (req, res) => {
    const body = (req.body ?? {}) as { root?: string; path?: string };
    const wsRoot = resolveWorkspaceRoot(body.root);
    const rel = String(body.path || '');
    const full = resolveSafePath(wsRoot, rel);
    if (!full || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
      res.status(404).json({ error: 'File not found or protected.' });
      return;
    }
    fs.unlinkSync(full);
    res.json({ ok: true });
  });

  app.post('/api/code/search', (req, res) => {
    const body = (req.body ?? {}) as { root?: string; query?: string };
    const wsRoot = resolveWorkspaceRoot(body.root);
    const matches = searchWorkspaceText(wsRoot, String(body.query || ''));
    res.json({ matches });
  });

  app.post('/api/code/run', async (req, res) => {
    const body = (req.body ?? {}) as { root?: string; command?: string };
    const wsRoot = resolveWorkspaceRoot(body.root);
    const result = await runWorkspaceCommand(wsRoot, String(body.command || ''), 25_000);
    res.json(result);
  });

  // SSE Multi-Step Agentic Coding Loop (Antigravity / Claude Code style)
  app.post('/api/code/agent', async (req, res) => {
    const body = (req.body ?? {}) as {
      root?: string;
      model?: string;
      provider?: CodeProviderId;
      autoRunCommands?: boolean;
      effort?: string;
      messages?: Array<{ role: 'user' | 'assistant'; content: string }>;
    };

    const wsRoot = resolveWorkspaceRoot(body.root);
    const autoRunCommands = body.autoRunCommands !== false;
    const auth = deps.bridge.getProviderAuth(req, body.provider, body.model);

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    if (!auth.apiKey || !auth.provider || !auth.rawModel) {
      writeSse(res, {
        type: 'error',
        errorCode: 'MISSING_KEY',
        error: 'Verify an API key or ensure a default model is active before running Loga ML Code.',
      });
      res.end();
      return;
    }

    const controller = new AbortController();
    res.on('close', () => {
      if (!res.writableEnded) controller.abort();
    });

    const changedFiles = new Set<string>();
    const topFiles = flattenTreeList(buildTree(wsRoot, wsRoot, 0, 2)).slice(0, 60);

    const agentSystemPrompt = [
      'You are **Loga ML Code** (inside Loga ML Ai, created by Loganathan M) — an elite autonomous software engineering agent modeled on Antigravity and Claude Code.',
      `Active workspace root: ${wsRoot}`,
      `Top workspace files:\n${topFiles.length > 0 ? topFiles.map((f) => `- ${f}`).join('\n') : '(empty workspace)'}`,
      '',
      'OPERATING RULES:',
      '1. ALWAYS inspect existing files with `read_file` or `search_code` BEFORE editing or answering questions about code behavior.',
      '2. Use `edit_file` for targeted changes to existing files, or `write_file` to create new files or small clean rewrites.',
      autoRunCommands
        ? '3. After making code changes, run relevant verification commands (`run_command` e.g. `node test.js`, `npm test`, `npm run build`) to confirm your changes actually work.'
        : '3. Note that command execution is currently paused by the user; do not call `run_command`.',
      '4. Never expose or read secret `.env` files, and never invent file paths or claim tests passed unless `run_command` actually ran and returned exitCode 0.',
      '5. Keep your final summary crisp, structured, with bold key findings, exact file paths, and command results.',
    ].join('\n');

    const runTool = async (
      toolName: string,
      rawArgs: Record<string, unknown>,
    ): Promise<{
      ok: boolean;
      summary: string;
      output: string;
      diff?: string;
      filePath?: string;
    }> => {
      try {
        if (toolName === 'list_files') {
          const subDir = normalizeRelPath(String(rawArgs.dir || '.'));
          const target = resolveSafePath(wsRoot, subDir);
          if (!target || !fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
            return { ok: false, summary: `Directory not found: ${subDir}`, output: 'Directory not found.' };
          }
          const files = flattenTreeList(buildTree(wsRoot, target, 0, 3));
          return {
            ok: true,
            summary: `Listed ${files.length} file${files.length === 1 ? '' : 's'} in ${subDir}`,
            output: files.slice(0, 120).join('\n') || '(empty directory)',
          };
        }

        if (toolName === 'search_code') {
          const q = String(rawArgs.query || '').trim();
          const hits = searchWorkspaceText(wsRoot, q, 35);
          return {
            ok: true,
            summary: `Found ${hits.length} match${hits.length === 1 ? '' : 'es'} for "${q}"`,
            output:
              hits.length > 0
                ? hits.map((h) => `${h.file}:${h.line}: ${h.text}`).join('\n')
                : 'No matches found.',
          };
        }

        if (toolName === 'read_file') {
          const rel = normalizeRelPath(String(rawArgs.path || ''));
          const full = resolveSafePath(wsRoot, rel);
          if (!full || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
            return { ok: false, summary: `Cannot read ${rel}`, output: `File not found or protected: ${rel}` };
          }
          const raw = fs.readFileSync(full, 'utf8');
          const lines = raw.split(/\r?\n/);
          const start = Math.max(1, Number(rawArgs.startLine) || 1);
          const end = Math.min(lines.length, Number(rawArgs.endLine) || Math.min(lines.length, start + 240));
          const slice = lines
            .slice(start - 1, end)
            .map((line, i) => `${start + i}: ${line}`)
            .join('\n');
          return {
            ok: true,
            filePath: rel,
            summary: `Read ${rel} (L${start}-${end} of ${lines.length})`,
            output: slice.slice(0, 18000),
          };
        }

        if (toolName === 'write_file') {
          const rel = normalizeRelPath(String(rawArgs.path || ''));
          const full = resolveSafePath(wsRoot, rel);
          if (!full || rel === '.') {
            return { ok: false, summary: `Blocked invalid path: ${rel}`, output: 'Invalid or protected path.' };
          }
          const content = String(rawArgs.content ?? '');
          const prev = fs.existsSync(full) && fs.statSync(full).isFile()
            ? fs.readFileSync(full, 'utf8')
            : null;
          fs.mkdirSync(path.dirname(full), { recursive: true });
          fs.writeFileSync(full, content, 'utf8');
          changedFiles.add(rel);
          const diff = computeSimpleDiff(rel, prev, content);
          return {
            ok: true,
            filePath: rel,
            summary: `${prev === null ? 'Created' : 'Updated'} ${rel} (+${diff.added}/-${diff.removed})`,
            diff: diff.preview,
            output: `Wrote ${rel} successfully (+${diff.added}/-${diff.removed} lines).`,
          };
        }

        if (toolName === 'edit_file') {
          const rel = normalizeRelPath(String(rawArgs.path || ''));
          const full = resolveSafePath(wsRoot, rel);
          if (!full || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
            return { ok: false, summary: `File not found: ${rel}`, output: `File not found: ${rel}` };
          }
          const target = String(rawArgs.target ?? '');
          const replacement = String(rawArgs.replacement ?? '');
          const before = fs.readFileSync(full, 'utf8');
          if (!target || !before.includes(target)) {
            return {
              ok: false,
              filePath: rel,
              summary: `Edit failed: target snippet not found in ${rel}`,
              output: `Target snippet was not found verbatim in ${rel}. Read the file first and retry with exact text.`,
            };
          }
          const after = before.split(target).join(replacement);
          fs.writeFileSync(full, after, 'utf8');
          changedFiles.add(rel);
          const diff = computeSimpleDiff(rel, before, after);
          return {
            ok: true,
            filePath: rel,
            summary: `Edited ${rel} (+${diff.added}/-${diff.removed})`,
            diff: diff.preview,
            output: `Applied edit to ${rel} (+${diff.added}/-${diff.removed}).`,
          };
        }

        if (toolName === 'run_command') {
          if (!autoRunCommands) {
            return {
              ok: false,
              summary: 'Command execution paused',
              output: 'Command execution is currently disabled in the workspace toolbar.',
            };
          }
          const cmd = String(rawArgs.command || '').trim();
          const resCmd = await runWorkspaceCommand(wsRoot, cmd, 20_000);
          const combined = [resCmd.stdout, resCmd.stderr].filter(Boolean).join('\n').trim();
          return {
            ok: resCmd.exitCode === 0,
            summary: `Ran \`${cmd}\` → exit ${resCmd.exitCode}`,
            output: combined || `(exit code ${resCmd.exitCode})`,
          };
        }

        return { ok: false, summary: `Unknown tool: ${toolName}`, output: `Unsupported tool "${toolName}".` };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Tool error';
        return { ok: false, summary: `${toolName} error: ${msg}`, output: msg };
      }
    };

    try {
      const history = Array.isArray(body.messages) ? body.messages : [];
      if (history.length === 0) {
        writeSse(res, { type: 'error', errorCode: 'UPSTREAM_ERROR', error: 'Prompt is required.' });
        res.end();
        return;
      }

      if (auth.provider === 'gemini') {
        await runGeminiCodeLoop({
          res,
          apiKey: auth.apiKey,
          modelId: auth.rawModel.replace(/^models\//, ''),
          systemPrompt: agentSystemPrompt,
          history,
          signal: controller.signal,
          runTool,
          changedFiles,
          classifyHttpError: deps.bridge.classifyHttpError,
        });
        return;
      }

      if (auth.provider === 'anthropic') {
        await runAnthropicCodeLoop({
          res,
          apiKey: auth.apiKey,
          modelId: auth.rawModel,
          systemPrompt: agentSystemPrompt,
          history,
          signal: controller.signal,
          runTool,
          changedFiles,
          classifyHttpError: deps.bridge.classifyHttpError,
        });
        return;
      }

      // OpenAI / Groq / OpenRouter multi-step tool loop with Groq fallback
      await runOpenAiCodeLoop({
        res,
        provider: auth.provider,
        apiKey: auth.apiKey,
        modelId: auth.rawModel,
        systemPrompt: agentSystemPrompt,
        history,
        signal: controller.signal,
        runTool,
        changedFiles,
        getGroqFallbackOrder: deps.bridge.getGroqFallbackOrder,
        markGroqCooldown: deps.bridge.markGroqCooldown,
        classifyHttpError: deps.bridge.classifyHttpError,
      });
    } catch (err) {
      if (!controller.signal.aborted) {
        const msg = deps.bridge.sanitizeSecret(
          err instanceof Error ? err.message : 'Network error',
          auth.apiKey,
        );
        writeSse(res, { type: 'error', errorCode: 'NO_INTERNET', error: msg });
        res.end();
      }
    }
  });
}

async function runOpenAiCodeLoop(opts: {
  res: express.Response;
  provider: CodeProviderId;
  apiKey: string;
  modelId: string;
  systemPrompt: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal: AbortSignal;
  runTool: (
    toolName: string,
    rawArgs: Record<string, unknown>,
  ) => Promise<{ ok: boolean; summary: string; output: string; diff?: string; filePath?: string }>;
  changedFiles: Set<string>;
  getGroqFallbackOrder: CodeAgentBridge['getGroqFallbackOrder'];
  markGroqCooldown: CodeAgentBridge['markGroqCooldown'];
  classifyHttpError: CodeAgentBridge['classifyHttpError'];
}) {
  const baseUrl =
    opts.provider === 'openai'
      ? 'https://api.openai.com/v1'
      : opts.provider === 'groq'
        ? 'https://api.groq.com/openai/v1'
        : 'https://openrouter.ai/api/v1';

  const conversation: Array<Record<string, unknown>> = [
    { role: 'system', content: opts.systemPrompt },
    ...opts.history.map((m) => ({ role: m.role, content: m.content })),
  ];

  const candidateModels =
    opts.provider === 'groq'
      ? await opts.getGroqFallbackOrder(opts.apiKey, opts.modelId, false)
      : [opts.modelId];

  let activeModel = candidateModels[0] || opts.modelId;
  let totalIn = 0;
  let totalOut = 0;

  for (let step = 0; step < 8 && !opts.signal.aborted; step++) {
    writeSse(opts.res, {
      type: 'status',
      text: step === 0 ? 'Thinking & planning…' : 'Analyzing results…',
    });

    let responseJson: {
      choices?: Array<{
        message?: {
          content?: string | null;
          tool_calls?: Array<{
            id: string;
            type?: string;
            function?: { name?: string; arguments?: string };
          }>;
        };
      }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    } | null = null;

    let lastStatus = 500;
    let lastRawErr = '';
    let lastRetryAfter: string | null = null;

    const tryOrder =
      opts.provider === 'groq'
        ? [activeModel, ...candidateModels.filter((m) => m !== activeModel)]
        : [activeModel];

    for (let mIdx = 0; mIdx < tryOrder.length; mIdx++) {
      const candidate = tryOrder[mIdx];
      const r = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${opts.apiKey}`,
          ...(opts.provider === 'openrouter'
            ? { 'HTTP-Referer': 'http://localhost:5173', 'X-Title': 'Loga ML Code' }
            : {}),
        },
        body: JSON.stringify({
          model: candidate,
          tools: OPENAI_STYLE_TOOLS,
          tool_choice: 'auto',
          max_tokens: 4096,
          messages: conversation,
        }),
        signal: opts.signal,
      });

      if (r.ok) {
        activeModel = candidate;
        responseJson = (await r.json()) as typeof responseJson;
        break;
      }

      lastStatus = r.status;
      lastRawErr = await r.text().catch(() => '');
      lastRetryAfter = r.headers.get('retry-after');

      if (opts.provider === 'groq' && r.status === 429) {
        opts.markGroqCooldown(opts.apiKey, candidate, lastRawErr, lastRetryAfter);
      }

      const canRetry =
        opts.provider === 'groq' &&
        mIdx < tryOrder.length - 1 &&
        (r.status === 429 || r.status === 404 || r.status === 413 || r.status === 400);
      if (!canRetry) break;
    }

    if (!responseJson) {
      const classified = opts.classifyHttpError(
        lastStatus,
        lastRawErr,
        opts.provider,
        opts.apiKey,
        lastRetryAfter,
      );
      writeSse(opts.res, { type: 'error', errorCode: classified.code, error: classified.message });
      opts.res.end();
      return;
    }

    if (responseJson.usage) {
      totalIn += responseJson.usage.prompt_tokens || 0;
      totalOut += responseJson.usage.completion_tokens || 0;
    }

    const msg = responseJson.choices?.[0]?.message;
    const toolCalls = Array.isArray(msg?.tool_calls) ? msg!.tool_calls : [];

    if (toolCalls.length === 0) {
      const finalText = (msg?.content || '').trim() || 'Completed.';
      writeSse(opts.res, { type: 'delta', delta: finalText });
      if (opts.changedFiles.size > 0) {
        writeSse(opts.res, { type: 'files_changed', files: Array.from(opts.changedFiles) });
      }
      writeSse(opts.res, {
        type: 'done',
        model: activeModel,
        changedFiles: Array.from(opts.changedFiles),
        usage: {
          inputTokens: totalIn || 200,
          outputTokens: totalOut || Math.ceil(finalText.length / 4),
          estimated: totalIn === 0,
        },
      });
      opts.res.end();
      return;
    }

    conversation.push({
      role: 'assistant',
      content: msg?.content ?? null,
      tool_calls: toolCalls,
    });

    for (const tc of toolCalls) {
      if (opts.signal.aborted) break;
      const toolName = tc.function?.name || 'unknown';
      let args: Record<string, unknown> = {};
      try {
        args = tc.function?.arguments ? (JSON.parse(tc.function.arguments) as Record<string, unknown>) : {};
      } catch {
        args = {};
      }
      const callId = tc.id || `tc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      writeSse(opts.res, { type: 'tool_start', id: callId, tool: toolName, args });
      const result = await opts.runTool(toolName, args);
      writeSse(opts.res, {
        type: 'tool_result',
        id: callId,
        tool: toolName,
        ok: result.ok,
        summary: result.summary,
        diff: result.diff,
        output: result.output,
        filePath: result.filePath,
      });
      conversation.push({
        role: 'tool',
        tool_call_id: tc.id,
        content: result.output,
      });
    }
  }

  if (!opts.signal.aborted) {
    writeSse(opts.res, {
      type: 'delta',
      delta: 'Reached step limit for this turn. Send a follow-up to continue.',
    });
    if (opts.changedFiles.size > 0) {
      writeSse(opts.res, { type: 'files_changed', files: Array.from(opts.changedFiles) });
    }
    writeSse(opts.res, {
      type: 'done',
      model: activeModel,
      changedFiles: Array.from(opts.changedFiles),
      usage: { inputTokens: totalIn || 200, outputTokens: totalOut || 40, estimated: totalIn === 0 },
    });
    opts.res.end();
  }
}

async function runGeminiCodeLoop(opts: {
  res: express.Response;
  apiKey: string;
  modelId: string;
  systemPrompt: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal: AbortSignal;
  runTool: (
    toolName: string,
    rawArgs: Record<string, unknown>,
  ) => Promise<{ ok: boolean; summary: string; output: string; diff?: string; filePath?: string }>;
  changedFiles: Set<string>;
  classifyHttpError: CodeAgentBridge['classifyHttpError'];
}) {
  const contents: Array<Record<string, unknown>> = opts.history.map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  const functionDeclarations = OPENAI_STYLE_TOOLS.map((t) => ({
    name: t.function.name,
    description: t.function.description,
    parameters: t.function.parameters,
  }));

  let totalIn = 0;
  let totalOut = 0;

  for (let step = 0; step < 8 && !opts.signal.aborted; step++) {
    writeSse(opts.res, {
      type: 'status',
      text: step === 0 ? 'Thinking & planning…' : 'Analyzing results…',
    });

    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(opts.modelId)}:generateContent`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': opts.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: opts.systemPrompt }] },
          contents,
          tools: [{ functionDeclarations }],
        }),
        signal: opts.signal,
      },
    );

    if (!r.ok) {
      const errBody = await r.text().catch(() => '');
      const classified = opts.classifyHttpError(
        r.status,
        errBody,
        'gemini',
        opts.apiKey,
        r.headers.get('retry-after'),
      );
      writeSse(opts.res, { type: 'error', errorCode: classified.code, error: classified.message });
      opts.res.end();
      return;
    }

    const j = (await r.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{
            text?: string;
            functionCall?: { name: string; args?: Record<string, unknown> };
          }>;
        };
      }>;
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
    };
    if (j.usageMetadata) {
      totalIn += j.usageMetadata.promptTokenCount || 0;
      totalOut += j.usageMetadata.candidatesTokenCount || 0;
    }

    const parts = j.candidates?.[0]?.content?.parts ?? [];
    const fnCalls = parts.filter((p) => Boolean(p.functionCall?.name));

    if (fnCalls.length === 0) {
      const finalText = parts.map((p) => p.text ?? '').join('').trim() || 'Completed.';
      writeSse(opts.res, { type: 'delta', delta: finalText });
      if (opts.changedFiles.size > 0) {
        writeSse(opts.res, { type: 'files_changed', files: Array.from(opts.changedFiles) });
      }
      writeSse(opts.res, {
        type: 'done',
        model: opts.modelId,
        changedFiles: Array.from(opts.changedFiles),
        usage: {
          inputTokens: totalIn || 200,
          outputTokens: totalOut || Math.ceil(finalText.length / 4),
          estimated: totalIn === 0,
        },
      });
      opts.res.end();
      return;
    }

    contents.push({ role: 'model', parts });
    const responseParts: Array<Record<string, unknown>> = [];
    for (const part of fnCalls) {
      if (opts.signal.aborted) break;
      const fn = part.functionCall!;
      const callId = `g-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      writeSse(opts.res, { type: 'tool_start', id: callId, tool: fn.name, args: fn.args ?? {} });
      const result = await opts.runTool(fn.name, fn.args ?? {});
      writeSse(opts.res, {
        type: 'tool_result',
        id: callId,
        tool: fn.name,
        ok: result.ok,
        summary: result.summary,
        diff: result.diff,
        output: result.output,
        filePath: result.filePath,
      });
      responseParts.push({
        functionResponse: {
          name: fn.name,
          response: { ok: result.ok, result: result.output },
        },
      });
    }
    contents.push({ role: 'user', parts: responseParts });
  }

  if (!opts.signal.aborted) {
    writeSse(opts.res, { type: 'done', model: opts.modelId, changedFiles: Array.from(opts.changedFiles) });
    opts.res.end();
  }
}

async function runAnthropicCodeLoop(opts: {
  res: express.Response;
  apiKey: string;
  modelId: string;
  systemPrompt: string;
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
  signal: AbortSignal;
  runTool: (
    toolName: string,
    rawArgs: Record<string, unknown>,
  ) => Promise<{ ok: boolean; summary: string; output: string; diff?: string; filePath?: string }>;
  changedFiles: Set<string>;
  classifyHttpError: CodeAgentBridge['classifyHttpError'];
}) {
  const messages: Array<Record<string, unknown>> = opts.history.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  const anthropicTools = OPENAI_STYLE_TOOLS.map((t) => ({
    name: t.function.name,
    description: t.function.description,
    input_schema: t.function.parameters,
  }));

  let totalIn = 0;
  let totalOut = 0;

  for (let step = 0; step < 8 && !opts.signal.aborted; step++) {
    writeSse(opts.res, {
      type: 'status',
      text: step === 0 ? 'Thinking & planning…' : 'Analyzing results…',
    });

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': opts.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: opts.modelId,
        max_tokens: 4096,
        system: opts.systemPrompt,
        tools: anthropicTools,
        messages,
      }),
      signal: opts.signal,
    });

    if (!r.ok) {
      const errBody = await r.text().catch(() => '');
      const classified = opts.classifyHttpError(
        r.status,
        errBody,
        'anthropic',
        opts.apiKey,
        r.headers.get('retry-after'),
      );
      writeSse(opts.res, { type: 'error', errorCode: classified.code, error: classified.message });
      opts.res.end();
      return;
    }

    const j = (await r.json()) as {
      content?: Array<{
        type: string;
        text?: string;
        id?: string;
        name?: string;
        input?: Record<string, unknown>;
      }>;
      usage?: { input_tokens?: number; output_tokens?: number };
    };
    if (j.usage) {
      totalIn += j.usage.input_tokens || 0;
      totalOut += j.usage.output_tokens || 0;
    }

    const blocks = j.content ?? [];
    const toolUses = blocks.filter((b) => b.type === 'tool_use' && b.name);

    if (toolUses.length === 0) {
      const finalText = blocks
        .filter((b) => b.type === 'text')
        .map((b) => b.text ?? '')
        .join('')
        .trim() || 'Completed.';
      writeSse(opts.res, { type: 'delta', delta: finalText });
      if (opts.changedFiles.size > 0) {
        writeSse(opts.res, { type: 'files_changed', files: Array.from(opts.changedFiles) });
      }
      writeSse(opts.res, {
        type: 'done',
        model: opts.modelId,
        changedFiles: Array.from(opts.changedFiles),
        usage: {
          inputTokens: totalIn || 200,
          outputTokens: totalOut || Math.ceil(finalText.length / 4),
          estimated: totalIn === 0,
        },
      });
      opts.res.end();
      return;
    }

    messages.push({ role: 'assistant', content: blocks });
    const toolResults: Array<Record<string, unknown>> = [];
    for (const tu of toolUses) {
      if (opts.signal.aborted) break;
      const callId = tu.id || `ant-${Date.now()}`;
      writeSse(opts.res, { type: 'tool_start', id: callId, tool: tu.name!, args: tu.input ?? {} });
      const result = await opts.runTool(tu.name!, tu.input ?? {});
      writeSse(opts.res, {
        type: 'tool_result',
        id: callId,
        tool: tu.name!,
        ok: result.ok,
        summary: result.summary,
        diff: result.diff,
        output: result.output,
        filePath: result.filePath,
      });
      toolResults.push({
        type: 'tool_result',
        tool_use_id: tu.id,
        content: result.output,
      });
    }
    messages.push({ role: 'user', content: toolResults });
  }

  if (!opts.signal.aborted) {
    writeSse(opts.res, { type: 'done', model: opts.modelId, changedFiles: Array.from(opts.changedFiles) });
    opts.res.end();
  }
}

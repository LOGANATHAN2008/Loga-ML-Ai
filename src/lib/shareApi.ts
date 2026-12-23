import { ConversationThread, SharedChatSnapshot } from '../types/ember';
import { apiUrl } from './apiConfig';

export interface ShareMutationResult {
  shareId: string;
  ownerToken: string;
  urlPath: string;
  snapshot: SharedChatSnapshot;
}

export async function createOrUpdateShare(
  thread: ConversationThread,
  modelLabel: string,
  authorName?: string,
): Promise<ShareMutationResult> {
  const res = await fetch(apiUrl('/api/shares'), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      title: thread.title,
      modelId: thread.modelId,
      modelLabel,
      authorName: authorName?.trim() || undefined,
      messages: thread.messages,
      existingShareId: thread.shareId,
      ownerToken: thread.shareOwnerToken,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<ShareMutationResult> & {
    error?: string;
  };
  if (!res.ok || !data.shareId || !data.ownerToken || !data.snapshot) {
    throw new Error(data.error || `Failed to create share link (${res.status}).`);
  }
  return {
    shareId: data.shareId,
    ownerToken: data.ownerToken,
    urlPath: data.urlPath || `/share/${data.shareId}`,
    snapshot: data.snapshot,
  };
}

export async function fetchSharedChat(shareId: string): Promise<SharedChatSnapshot> {
  const res = await fetch(apiUrl(`/api/shares/${encodeURIComponent(shareId)}`));
  const data = (await res.json().catch(() => ({}))) as {
    snapshot?: SharedChatSnapshot;
    error?: string;
  };
  if (!res.ok || !data.snapshot) {
    throw new Error(data.error || 'Shared conversation not found or removed.');
  }
  return data.snapshot;
}

export async function deleteShareLink(shareId: string, ownerToken: string): Promise<void> {
  const res = await fetch(apiUrl(`/api/shares/${encodeURIComponent(shareId)}`), {
    method: 'DELETE',
    headers: {
      'Content-Type': 'application/json',
      'x-share-owner-token': ownerToken,
    },
    body: JSON.stringify({ ownerToken }),
  });
  if (!res.ok && res.status !== 404) {
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(data.error || 'Could not remove shared link.');
  }
}

export async function copyTextSafely(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

export function buildPublicShareUrl(shareId: string): string {
  if (typeof window === 'undefined') return `/share/${shareId}`;
  return `${window.location.origin}/share/${shareId}`;
}

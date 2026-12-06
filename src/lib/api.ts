// Thin client for the API routes in src/app/api. All business logic lives on the server.
import { fetch as expoFetch } from 'expo/fetch';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Platform } from 'react-native';

import { API_URL, authClient } from '@/lib/auth-client';
import type { RoomTypeId, StyleId } from '@/lib/catalog';

export { DAILY_LIMIT } from '@/lib/catalog';

export type ImageRef = string | number; // signed URL, or a bundled asset
export type Design = { id: string; roomType: RoomTypeId; style: StyleId; createdAt: string; originalUrl: string; resultUrl: string; hdUrl: string | null; shareUrl: string };
export type DesignSummary = { id: string; roomType: RoomTypeId; style: StyleId; createdAt: string; thumbUrl: string; placeholderUrl: string };

export const SAMPLE_LIVING = require('@/assets/images/rooms/living-before.jpg');

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

const web = Platform.OS === 'web';

/**
 * `path` is an API route ("/api/…") or a full URL (the generate Neon Function).
 * Native: we send the stored session cookie ourselves ('include' can clobber it).
 * Web: the browser owns the httpOnly cookie; the cross-origin Function gets the session token as a Bearer header.
 */
export async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const external = path.startsWith('http');
  const auth: Record<string, string> = !web
    ? { Cookie: await authClient.getCookie() }
    : external
      ? { Authorization: `Bearer ${(await authClient.getSession()).data?.session.token ?? ''}` }
      : {};
  const res = await fetch(external ? path : `${API_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...auth },
    credentials: web && !external ? 'include' : 'omit',
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, body.error ?? 'Something went wrong. Try again.');
  return body as T;
}

export const listDesigns = () => request<{ designs: DesignSummary[] }>('/api/designs');

/**
 * Wait for an async ImageKit AI transform (e.g. e-upscale) to finish. While it is in progress ImageKit
 * answers 200 with an HTML page and `is-intermediate-response: true`. HEAD starts the job without downloading
 * the image. Browsers can't read that header (ImageKit doesn't expose it via CORS), so `text/html` counts too.
 */
export async function waitForAiTransform(url: string, signal: AbortSignal, { intervalMs = 3000, timeoutMs = 120_000 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const res = await fetch(url, { method: 'HEAD', signal });
    if (!res.ok) throw new Error(res.headers.get('ik-error') ?? `Image service error (${res.status})`);
    const pending = res.headers.get('is-intermediate-response') === 'true' || res.headers.get('content-type')?.startsWith('text/html');
    if (!pending) return;
    await new Promise((r) => setTimeout(r, intervalMs));
    if (signal.aborted) throw new Error('Aborted'); // RN's AbortSignal has no throwIfAborted()
  }
  throw new Error('HD is taking too long. Try again in a minute.');
}

export const getDesign = (id: string) => request<Design>(`/api/designs/${encodeURIComponent(id)}`);

export const generateDesign = (generateUrl: string, input: { originalPath: string; roomType: RoomTypeId; style: StyleId; landscape: boolean }) =>
  request<Design>(generateUrl, { method: 'POST', body: JSON.stringify(input) });

/** Shrink to at most 1536px JPEG on the phone, then upload directly to S3 as a private file. */
export async function uploadPhoto(uri: string) {
  console.info('[photo] decoding original');
  const image = await ImageManipulator.manipulate(uri).renderAsync();
  console.info('[photo] original decoded', { width: image.width, height: image.height });
  const landscape = image.width >= image.height;
  const scale = 1536 / Math.max(image.width, image.height);
  const ctx = ImageManipulator.manipulate(image);
  if (scale < 1) ctx.resize(landscape ? { width: 1536 } : { height: 1536 });
  console.info('[photo] rendering JPEG');
  const small = await (await ctx.renderAsync()).saveAsync({ compress: 0.85, format: SaveFormat.JPEG });

  console.info('[photo] JPEG saved');
  console.info('[photo] requesting upload authorization');
  const auth = await request<{ path: string; uploadUrl: string; generateUrl: string }>('/api/upload-auth');
  console.info('[photo] upload authorization received');
  const body = web ? await (await fetch(small.uri)).blob() : new File(small.uri);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 45_000);
  console.info('[photo] sending JPEG to S3');
  try {
    const uploadUrl = web ? `${API_URL}/api/upload-auth?path=${encodeURIComponent(auth.path)}` : auth.uploadUrl;
    const res = await (web ? fetch : expoFetch)(uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': 'image/jpeg' },
      credentials: web ? 'include' : 'omit',
      body,
      signal: controller.signal,
    });
    console.info('[photo] S3 responded', { status: res.status });
    if (!res.ok) throw new ApiError(res.status, "We couldn't upload your photo. Try again.");
    return { path: auth.path, landscape, generateUrl: auth.generateUrl };
  } catch (error) {
    if (controller.signal.aborted) throw new ApiError(408, 'Photo upload timed out. Check your connection and try again.');
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

import { randomUUID } from 'node:crypto';
import { functionBaseUrl } from '@neon/env';

import { requireUser } from '@/lib/auth';
import { isOwnS3Original, objectPath, savePhoto, signUpload } from '@/lib/storage';

export async function GET(request: Request) {
  console.info('[photo] upload authorization request received');
  const user = await requireUser(request);
  const path = objectPath(user.id, 'originals', randomUUID());
  try {
    const generateUrl = process.env.NODE_ENV === 'development' ? '/api/generate' : functionBaseUrl('generate');
    const uploadUrl = await signUpload(path);
    console.info('[photo] S3 upload authorization ready');
    return Response.json({ path, uploadUrl, generateUrl }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    console.error('[photo] preparing upload authorization failed');
    return Response.json({ error: 'Photo uploads are not configured on the server.' }, { status: 500 });
  }
}

// Browser uploads use the same origin because the S3 bucket does not allow cross-origin PUT.
export async function PUT(request: Request) {
  const user = await requireUser(request);
  const path = new URL(request.url).searchParams.get('path');
  if (!isOwnS3Original(path, user.id) || request.headers.get('content-type') !== 'image/jpeg' || !request.body) {
    return Response.json({ error: 'Invalid photo upload.' }, { status: 400 });
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 4 * 1024 * 1024) {
        await reader.cancel();
        return Response.json({ error: 'This photo is too large to upload.' }, { status: 413 });
      }
      chunks.push(value);
    }
    if (size === 0) return Response.json({ error: 'The photo is empty.' }, { status: 400 });
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    await savePhoto(path, bytes, AbortSignal.timeout(35_000));
    return new Response(null, { status: 204 });
  } catch {
    console.warn('[photo] browser upload to S3 failed');
    return Response.json({ error: "We couldn't upload your photo. Try again." }, { status: 502 });
  } finally {
    reader.releaseLock();
  }
}

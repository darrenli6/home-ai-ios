import { DeleteObjectCommand, DeleteObjectsCommand, GetObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import { signedUrl } from './imagekit';

const bucket = process.env.AW_BUCKET!;
const prefix = [process.env.AW_PATH?.replace(/^\/+|\/+$/g, ''), 'users'].filter(Boolean).join('/');
const client = new S3Client({
  region: process.env.AW_REGION,
  credentials: { accessKeyId: process.env.AW_ACCESS_KEY_ID!, secretAccessKey: process.env.AW_SECRET_ACCESS_KEY! },
  requestChecksumCalculation: 'WHEN_REQUIRED',
});

export const isS3Path = (path: string) => path.startsWith('s3:/');
const keyFor = (path: string) => path.slice('s3:/'.length);
export const objectPath = (userId: string, kind: 'originals' | 'results', name: string) =>
  `s3:/${prefix}/${userId}/${kind}/${name}.jpg`;

export const isOwnS3Original = (path: unknown, userId: string): path is string => {
  const folder = `s3:/${prefix}/${userId}/originals/`;
  return typeof path === 'string' && path.startsWith(folder) && /^[a-f0-9-]{36}\.jpg$/.test(path.slice(folder.length));
};

const putCommand = (path: string, body?: Uint8Array) =>
  new PutObjectCommand({ Bucket: bucket, Key: keyFor(path), ContentType: 'image/jpeg', Body: body });

export const signUpload = (path: string) =>
  getSignedUrl(client, putCommand(path), { expiresIn: 300, signableHeaders: new Set(['content-type']) });

export async function photoUrl(path: string) {
  if (!isS3Path(path)) return signedUrl(path);
  return getSignedUrl(client, new GetObjectCommand({ Bucket: bucket, Key: keyFor(path) }), { expiresIn: 3600 });
}

export const savePhoto = (path: string, body: Uint8Array, abortSignal?: AbortSignal) =>
  client.send(putCommand(path, body), { abortSignal });

export const deletePhoto = (path: string) => client.send(new DeleteObjectCommand({ Bucket: bucket, Key: keyFor(path) }));

export async function deleteS3UserFiles(userId: string) {
  let cursor: string | undefined;
  do {
    const page = await client.send(new ListObjectsV2Command({ Bucket: bucket, Prefix: `${prefix}/${userId}/`, ContinuationToken: cursor }));
    const objects = (page.Contents ?? []).flatMap(({ Key }) => Key ? [{ Key }] : []);
    if (objects.length) {
      const result = await client.send(new DeleteObjectsCommand({ Bucket: bucket, Delete: { Objects: objects, Quiet: true } }));
      if (result.Errors?.length) throw new Error('Could not delete all user photos from S3.');
    }
    cursor = page.NextContinuationToken;
  } while (cursor);
}

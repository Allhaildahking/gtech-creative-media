import "server-only";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const DEFAULT_UPLOAD_TTL_SECONDS = 300;
const DEFAULT_DOWNLOAD_TTL_SECONDS = 120;
const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;

const ALLOWED_CONTENT_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "video/mp4",
  "video/quicktime",
  "application/pdf",
]);

let cachedClient: S3Client | undefined;

function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_NAME;
  const endpoint =
    process.env.R2_ENDPOINT ??
    (accountId ? `https://${accountId}.r2.cloudflarestorage.com` : undefined);

  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !endpoint) {
    throw new Error("Cloudflare R2 server credentials are not configured.");
  }

  return { accountId, accessKeyId, secretAccessKey, bucket, endpoint };
}

function getR2Client(): S3Client {
  if (cachedClient) return cachedClient;
  const config = getR2Config();
  cachedClient = new S3Client({
    region: "auto",
    endpoint: config.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
  return cachedClient;
}

/** Accept only opaque, server-generated object keys. Never pass raw user paths. */
export function assertSafeObjectKey(key: string): string {
  if (
    !key ||
    key.length > 700 ||
    key.startsWith("/") ||
    key.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(key) ||
    key.split("/").some((part) => !part || part === "." || part === "..")
  ) {
    throw new Error("Invalid media object key.");
  }
  return key;
}

export async function createPrivateUploadUrl(input: {
  key: string;
  contentType: string;
  contentLength: number;
}): Promise<{ url: string; bucket: string; expiresIn: number }> {
  const config = getR2Config();
  const key = assertSafeObjectKey(input.key);
  const contentType = input.contentType.toLowerCase().trim();

  if (!ALLOWED_CONTENT_TYPES.has(contentType)) {
    throw new Error("This file type is not allowed.");
  }
  if (
    !Number.isSafeInteger(input.contentLength) ||
    input.contentLength <= 0 ||
    input.contentLength > MAX_UPLOAD_BYTES
  ) {
    throw new Error("File size is outside the allowed upload limit.");
  }

  const expiresIn = DEFAULT_UPLOAD_TTL_SECONDS;
  const url = await getSignedUrl(
    getR2Client(),
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      ContentType: contentType,
      ContentLength: input.contentLength,
    }),
    { expiresIn },
  );

  return { url, bucket: config.bucket, expiresIn };
}

export async function createPrivateDownloadUrl(input: {
  key: string;
  fileName?: string;
  inline?: boolean;
}): Promise<{ url: string; expiresIn: number }> {
  const config = getR2Config();
  const key = assertSafeObjectKey(input.key);
  const safeName = (input.fileName ?? "download")
    .replace(/[\r\n"\\]/g, "_")
    .slice(0, 120);
  const disposition = input.inline ? "inline" : "attachment";
  const expiresIn = DEFAULT_DOWNLOAD_TTL_SECONDS;

  const url = await getSignedUrl(
    getR2Client(),
    new GetObjectCommand({
      Bucket: config.bucket,
      Key: key,
      ResponseContentDisposition: `${disposition}; filename="${safeName}"`,
      ResponseCacheControl: "private, no-store, max-age=0",
    }),
    { expiresIn },
  );

  return { url, expiresIn };
}

export async function deletePrivateObject(key: string): Promise<void> {
  const config = getR2Config();
  await getR2Client().send(
    new DeleteObjectCommand({
      Bucket: config.bucket,
      Key: assertSafeObjectKey(key),
    }),
  );
}

/** Confirm that an uploaded private object exists before creating a delivery record. */
export async function privateObjectExists(key: string): Promise<boolean> {
  const config = getR2Config();
  try {
    await getR2Client().send(
      new HeadObjectCommand({
        Bucket: config.bucket,
        Key: assertSafeObjectKey(key),
      }),
    );
    return true;
  } catch (error) {
    const status = (error as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
    const name = (error as { name?: string })?.name;
    if (status === 404 || name === "NotFound" || name === "NoSuchKey") return false;
    throw error;
  }
}

export async function uploadPrivateObject(input: {
  key: string;
  body: Uint8Array;
  contentType: string;
}): Promise<{ bucket: string; key: string }> {
  const config = getR2Config();
  const key = assertSafeObjectKey(input.key);
  if (!ALLOWED_CONTENT_TYPES.has(input.contentType)) {
    throw new Error("This file type is not allowed.");
  }
  if (!input.body.byteLength || input.body.byteLength > MAX_UPLOAD_BYTES) {
    throw new Error("File size is outside the allowed upload limit.");
  }
  await getR2Client().send(new PutObjectCommand({
    Bucket: config.bucket,
    Key: key,
    Body: input.body,
    ContentType: input.contentType,
    ContentLength: input.body.byteLength,
    CacheControl: "private, no-store, max-age=0",
  }));
  return { bucket: config.bucket, key };
}

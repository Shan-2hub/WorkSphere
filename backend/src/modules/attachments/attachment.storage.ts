import {
  CreateBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

const REQUEST_TIMEOUT_MS = 10000;
let client: S3Client | undefined;
let bucketReady: Promise<void> | undefined;

function getStorageConfig() {
  const endpoint = process.env.S3_ENDPOINT;
  const accessKeyId = process.env.S3_ACCESS_KEY_ID;
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
  const bucket = process.env.S3_BUCKET;
  if (!endpoint || !accessKeyId || !secretAccessKey || !bucket) {
    throw new Error("OBJECT_STORAGE_CONFIGURATION_MISSING");
  }
  return { endpoint, accessKeyId, secretAccessKey, bucket };
}

function getClient(): S3Client {
  if (!client) {
    const config = getStorageConfig();
    client = new S3Client({
      endpoint: config.endpoint,
      region: process.env.S3_REGION || "us-east-1",
      forcePathStyle: true,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
      maxAttempts: 2,
    });
  }
  return client;
}

async function ensureBucket(): Promise<void> {
  if (!bucketReady) {
    bucketReady = (async () => {
      const config = getStorageConfig();
      const s3 = getClient();
      try {
        await s3.send(
          new HeadBucketCommand({ Bucket: config.bucket }),
          { abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
        );
      } catch {
        await s3.send(
          new CreateBucketCommand({ Bucket: config.bucket }),
          { abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
        );
      }
    })().catch((error) => {
      bucketReady = undefined;
      throw error;
    });
  }
  await bucketReady;
}

export async function putAttachmentObject(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  const config = getStorageConfig();
  await ensureBucket();
  await getClient().send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    }),
    { abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
  );
}

export async function getAttachmentObject(key: string): Promise<Buffer> {
  const config = getStorageConfig();
  const response = await getClient().send(
    new GetObjectCommand({ Bucket: config.bucket, Key: key }),
    { abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
  );
  if (!response.Body) throw new Error("OBJECT_NOT_FOUND");
  return Buffer.from(await response.Body.transformToByteArray());
}

export async function deleteAttachmentObject(key: string): Promise<void> {
  const config = getStorageConfig();
  await getClient().send(
    new DeleteObjectCommand({ Bucket: config.bucket, Key: key }),
    { abortSignal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) },
  );
}

import { randomUUID } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, S3ServiceException } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { SAMPLE_MAX_BYTES, SAMPLE_MAX_SECONDS, SampleContentTypeSchema } from "@eduflow/contracts";
import mediaInfoFactory from "mediainfo.js";
import { API_CONFIG, type ApiConfig } from "../../../config";
import { storageClient } from "../../../storage";
import { OnboardingError, SampleStorage, type SampleContentType } from "../domain/onboarding";

const pendingKey = (userId: string, id: string) => `instructor-samples/pending/${userId}/${id}`;
const invalidSample = () => new OnboardingError("INVALID_SAMPLE", "Envie um vídeo MP4, MOV ou WebM válido, de até 10 minutos e 500 MB.");

@Injectable()
export class S3SampleStorage extends SampleStorage {
  private readonly client: ReturnType<typeof storageClient>;
  private readonly logger = new Logger(S3SampleStorage.name);

  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {
    super();
    this.client = storageClient(config);
  }

  async prepare(applicantId: string, contentType: SampleContentType) {
    const id = randomUUID();
    const upload = await createPresignedPost(this.client, {
      Bucket: this.config.S3_BUCKET,
      Key: pendingKey(applicantId, id),
      Fields: { "Content-Type": contentType },
      Conditions: [["content-length-range", 1, SAMPLE_MAX_BYTES]],
      Expires: 900,
    });
    return { id, ...upload };
  }

  async finalize(applicantId: string, uploadId: string) {
    const Bucket = this.config.S3_BUCKET;
    const source = pendingKey(applicantId, uploadId);
    const Key = `instructor-samples/submitted/${applicantId}/${randomUUID()}`;
    try {
      const metadata = await this.client.send(new HeadObjectCommand({ Bucket, Key: source }));
      if (!metadata.ETag || !metadata.ContentLength || metadata.ContentLength > SAMPLE_MAX_BYTES
        || !SampleContentTypeSchema.safeParse(metadata.ContentType).success) throw invalidSample();

      await this.client.send(new CopyObjectCommand({ Bucket, Key, CopySource: `${Bucket}/${source}`, CopySourceIfMatch: metadata.ETag }));
      try {
        const seconds = await this.duration(Bucket, Key, metadata.ContentLength, metadata.ContentType);
        return { key: Key, seconds };
      } catch (error) {
        await this.remove(Key).catch(() => this.logger.warn("Falha ao remover amostra inválida."));
        throw error;
      }
    } catch (error) {
      if (error instanceof S3ServiceException && [404, 412].includes(error.$metadata.httpStatusCode ?? 0)) throw invalidSample();
      throw error;
    }
  }

  async remove(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.config.S3_BUCKET, Key: key }));
  }

  playback(key: string) {
    const command = new GetObjectCommand({
      Bucket: this.config.S3_BUCKET, Key: key, ResponseCacheControl: "private, no-store",
    });
    return getSignedUrl(this.client, command, { expiresIn: 900 });
  }

  private async duration(Bucket: string, Key: string, size: number, type?: string) {
    const media = await mediaInfoFactory({ format: "object", chunkSize: 256 * 1024 });
    const deadline = AbortSignal.timeout(20_000);
    try {
      const result = await media.analyzeData(size, async (length, offset) => {
        if (offset >= size || length <= 0) return new Uint8Array();
        const Range = `bytes=${offset}-${Math.min(size, offset + length) - 1}`;
        const { Body } = await this.client.send(new GetObjectCommand({ Bucket, Key, Range }), { abortSignal: deadline });
        return Body ? Body.transformToByteArray() : new Uint8Array();
      });
      const general = result.media?.track.find((track) => track["@type"] === "General");
      const video = result.media?.track.find((track) => track["@type"] === "Video");
      const seconds = Number(general?.Duration);
      const correctFormat = type === "video/webm" ? general?.Format === "WebM"
        : general?.Format === "MPEG-4" || general?.Format === "QuickTime";
      if (!video || !correctFormat || !Number.isFinite(seconds) || seconds <= 0 || seconds > SAMPLE_MAX_SECONDS) {
        throw invalidSample();
      }
      return Math.ceil(seconds);
    } finally {
      media.close();
    }
  }
}

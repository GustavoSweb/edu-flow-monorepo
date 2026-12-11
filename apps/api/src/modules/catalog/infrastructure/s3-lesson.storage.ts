import { randomUUID } from "node:crypto";
import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, S3ServiceException } from "@aws-sdk/client-s3";
import { createPresignedPost } from "@aws-sdk/s3-presigned-post";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Inject, Injectable } from "@nestjs/common";
import { LESSON_MEDIA_LIMIT } from "@eduflow/contracts";
import { API_CONFIG, type ApiConfig } from "../../../config";
import { storageClient } from "../../../storage";
import { CatalogError, LessonStorage, type LessonMedia } from "../domain/course";

const pending = (courseId: string, lessonId: string, id: string) => `course-materials/pending/${courseId}/${lessonId}/${id}`;
const invalid = () => new CatalogError("INVALID_COURSE_FILE", "Envie um arquivo válido para o tipo de conteúdo selecionado.");

@Injectable()
export class S3LessonStorage extends LessonStorage {
  private readonly client: ReturnType<typeof storageClient>;

  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {
    super();
    this.client = storageClient(config);
  }

  async prepare(courseId: string, lessonId: string, type: LessonMedia) {
    const id = randomUUID();
    const upload = await createPresignedPost(this.client, {
      Bucket: this.config.S3_BUCKET, Key: pending(courseId, lessonId, id),
      Fields: { "Content-Type": type },
      Conditions: [["content-length-range", 1, LESSON_MEDIA_LIMIT[type]]],
      Expires: 900,
    });
    return { id, ...upload };
  }

  async finalize(courseId: string, lessonId: string, id: string, type: LessonMedia) {
    const Bucket = this.config.S3_BUCKET;
    const source = pending(courseId, lessonId, id);
    const Key = `course-materials/submitted/${courseId}/${lessonId}/${randomUUID()}`;
    try {
      const meta = await this.client.send(new HeadObjectCommand({ Bucket, Key: source }));
      if (!meta.ETag || !meta.ContentLength || meta.ContentLength > LESSON_MEDIA_LIMIT[type] || meta.ContentType !== type) throw invalid();
      const { Body } = await this.client.send(new GetObjectCommand({ Bucket, Key: source, Range: "bytes=0-15", IfMatch: meta.ETag }));
      const bytes = Buffer.from(await Body?.transformToByteArray() ?? []);
      const expected = type === "application/pdf" ? bytes.subarray(0, 5).toString() === "%PDF-" : bytes.subarray(4, 8).toString() === "ftyp";
      if (!expected) throw invalid();
      await this.client.send(new CopyObjectCommand({ Bucket, Key, CopySource: `${Bucket}/${source}`, CopySourceIfMatch: meta.ETag }));
      return Key;
    } catch (error) {
      if (error instanceof S3ServiceException && [404, 412].includes(error.$metadata.httpStatusCode ?? 0)) throw invalid();
      throw error;
    }
  }

  read(key: string) {
    return getSignedUrl(this.client, new GetObjectCommand({
      Bucket: this.config.S3_BUCKET, Key: key, ResponseCacheControl: "private, no-store",
      ResponseContentDisposition: "attachment",
    }), { expiresIn: 900 });
  }

  async remove(key: string) {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.config.S3_BUCKET, Key: key }));
  }
}

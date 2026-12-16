import fs from "fs";
import path from "path";
import { S3Client, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";

export interface StorageDriver {
  saveFile(buffer: Buffer, relativePath: string, contentType: string): Promise<string>;
  getFilePath(relativePath: string): string;
  deleteFile(relativePath: string): Promise<void>;
  getUrl(relativePath: string): string;
}

export class LocalStorageDriver implements StorageDriver {
  private baseDir: string;
  private publicBaseUrl: string;

  constructor(baseDir = "./data", publicBaseUrl = "http://localhost:8080") {
    this.baseDir = path.resolve(baseDir);
    this.publicBaseUrl = publicBaseUrl.replace(/\/$/, "");
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  async saveFile(buffer: Buffer, relativePath: string, contentType: string): Promise<string> {
    const fullPath = this.getFilePath(relativePath);
    const dir = path.dirname(fullPath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(fullPath, buffer);
    return this.getUrl(relativePath);
  }

  getFilePath(relativePath: string): string {
    return path.join(this.baseDir, relativePath);
  }

  async deleteFile(relativePath: string): Promise<void> {
    const fullPath = this.getFilePath(relativePath);
    if (fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
    }
  }

  getUrl(relativePath: string): string {
    return `${this.publicBaseUrl}/files/${relativePath}`;
  }
}

export class S3StorageDriver implements StorageDriver {
  private s3: S3Client;
  private bucket: string;
  private publicBaseUrl: string;

  constructor(options: {
    bucket: string;
    region?: string;
    endpoint?: string;
    publicBaseUrl?: string;
  }) {
    this.bucket = options.bucket;
    this.s3 = new S3Client({
      region: options.region || "us-east-1",
      endpoint: options.endpoint,
      forcePathStyle: !!options.endpoint,
    });
    this.publicBaseUrl = (options.publicBaseUrl || `https://${this.bucket}.s3.amazonaws.com`).replace(/\/$/, "");
  }

  async saveFile(buffer: Buffer, relativePath: string, contentType: string): Promise<string> {
    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: relativePath,
        Body: buffer,
        ContentType: contentType,
      })
    );
    return this.getUrl(relativePath);
  }

  getFilePath(relativePath: string): string {
    // S3 driver doesn't provide direct local path
    return relativePath;
  }

  async deleteFile(relativePath: string): Promise<void> {
    await this.s3.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: relativePath,
      })
    );
  }

  getUrl(relativePath: string): string {
    return `${this.publicBaseUrl}/${relativePath}`;
  }
}

export function createStorageDriver(): StorageDriver {
  const driverType = process.env.STORAGE_DRIVER || "local";
  if (driverType === "s3" && process.env.S3_BUCKET) {
    return new S3StorageDriver({
      bucket: process.env.S3_BUCKET,
      region: process.env.S3_REGION,
      endpoint: process.env.S3_ENDPOINT,
      publicBaseUrl: process.env.PUBLIC_BASE_URL,
    });
  }
  return new LocalStorageDriver(
    process.env.STORAGE_DIR || "./data",
    process.env.PUBLIC_BASE_URL || "http://localhost:8080"
  );
}

import { NextRequest } from "next/server";
import Busboy from "@fastify/busboy";
import { createWriteStream, mkdirSync } from "fs";
import path from "path";
import { Readable } from "stream";

interface ParsedMultipartData {
  fields: Record<string, string>;
  files: Record<string, { path: string; originalFilename: string }>;
}

export async function parseMultipartRequest(
  request: NextRequest,
  uploadDir: string
): Promise<ParsedMultipartData> {
  // Ensure upload directory exists
  mkdirSync(uploadDir, { recursive: true });

  const contentType = request.headers.get("content-type");
  if (!contentType || !contentType.includes("multipart/form-data")) {
    throw new Error("Content-Type must be multipart/form-data");
  }

  const busboy = new Busboy({ headers: { "content-type": contentType } });
  const fields: Record<string, string> = {};
  const files: Record<string, { path: string; originalFilename: string }> = {};
  const writePromises: Promise<void>[] = [];

  return new Promise((resolve, reject) => {
    busboy.on("file", (fieldname, fileStream, filename, encoding, mimetype) => {
      // Create a unique filename
      const uniqueName = `${Date.now()}-${filename.replace(/\s/g, "_")}`;
      const saveTo = path.join(uploadDir, uniqueName);
      
      files[fieldname] = {
        path: saveTo,
        originalFilename: filename
      };

      const writeStream = createWriteStream(saveTo);
      const writePromise = new Promise<void>((resolveWrite, rejectWrite) => {
        fileStream.pipe(writeStream);
        
        fileStream.on("error", rejectWrite);
        writeStream.on("error", rejectWrite);
        writeStream.on("finish", resolveWrite);
      });
      
      writePromises.push(writePromise);
    });

    busboy.on("field", (fieldname, val) => {
      fields[fieldname] = val;
    });

    busboy.on("finish", async () => {
      try {
        await Promise.all(writePromises);
        resolve({ fields, files });
      } catch (err) {
        reject(err);
      }
    });

    busboy.on("error", (err) => {
      reject(err);
    });

    // Convert Web Stream to Node Stream and pipe to busboy
    // @ts-ignore - Readable.fromWeb is available in recent Node versions but might be missing in types
    if (request.body) {
        const nodeStream = Readable.fromWeb(request.body as any);
        nodeStream.pipe(busboy);
    } else {
        busboy.end();
    }
  });
}



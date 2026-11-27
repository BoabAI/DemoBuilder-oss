import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

// Force dynamic rendering - don't pre-render this route
export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Content type mapping
const CONTENT_TYPES: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".mp4": "video/mp4",
  ".mov": "video/quicktime",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path: filePath } = await params;

  if (!filePath || filePath.length === 0) {
    return NextResponse.json(
      { error: "File path is required" },
      { status: 400 }
    );
  }

  // Join the path segments and normalize to prevent directory traversal
  const requestedPath = path.normalize(filePath.join("/"));

  // Security check: Prevent directory traversal
  if (
    requestedPath.includes("..") ||
    requestedPath.startsWith("/") ||
    path.isAbsolute(requestedPath)
  ) {
    return NextResponse.json({ error: "Invalid file path" }, { status: 400 });
  }

  const fullFilePath = path.join(process.cwd(), "uploads", requestedPath);

  if (!fs.existsSync(fullFilePath)) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  // Get file stats
  const stat = fs.statSync(fullFilePath);
  const fileSize = stat.size;

  // Determine content type
  const ext = path.extname(fullFilePath).toLowerCase();
  const contentType = CONTENT_TYPES[ext] || "application/octet-stream";

  // Check for Range header (for video seeking/streaming)
  const rangeHeader = request.headers.get("range");

  if (rangeHeader) {
    // Parse Range header: "bytes=start-end"
    const parts = rangeHeader.replace(/bytes=/, "").split("-");
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

    // Validate range
    if (start >= fileSize || end >= fileSize || start > end) {
      return new NextResponse(null, {
        status: 416, // Range Not Satisfiable
        headers: {
          "Content-Range": `bytes */${fileSize}`,
        },
      });
    }

    const chunkSize = end - start + 1;

    // Create a readable stream for the requested range
    const stream = fs.createReadStream(fullFilePath, { start, end });

    // Convert Node.js stream to Web ReadableStream
    const webStream = new ReadableStream({
      start(controller) {
        stream.on("data", (chunk) => {
          controller.enqueue(chunk);
        });
        stream.on("end", () => {
          controller.close();
        });
        stream.on("error", (err) => {
          controller.error(err);
        });
      },
      cancel() {
        stream.destroy();
      },
    });

    return new NextResponse(webStream, {
      status: 206, // Partial Content
      headers: {
        "Content-Type": contentType,
        "Content-Length": chunkSize.toString(),
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  }

  // No Range header - stream the entire file (but still use streaming, not buffering)
  const stream = fs.createReadStream(fullFilePath);

  const webStream = new ReadableStream({
    start(controller) {
      stream.on("data", (chunk) => {
        controller.enqueue(chunk);
      });
      stream.on("end", () => {
        controller.close();
      });
      stream.on("error", (err) => {
        controller.error(err);
      });
    },
    cancel() {
      stream.destroy();
    },
  });

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": fileSize.toString(),
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}

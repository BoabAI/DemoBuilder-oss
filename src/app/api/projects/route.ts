import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { processVideo } from "@/lib/processing";
import { join } from "path";
import { revalidatePath } from "next/cache";
import { parseMultipartRequest } from "@/lib/streaming-upload";

// Force streaming for large uploads
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const uploadDir = join(process.cwd(), "uploads");
    
    // Parse the multipart request using streaming
    // This will save the file to disk AS it is being uploaded
    const { fields, files } = await parseMultipartRequest(request, uploadDir);

    const fileEntry = files.file;
    if (!fileEntry) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }

    const {
      productDescription,
      userGoal,
      style,
      timeline,
      instructions = "",
      voiceId = null
    } = fields;

    // 3. Create DB Record
    const project = await prisma.project.create({
      data: {
        status: "QUEUED",
        originalFilename: fileEntry.originalFilename,
        localPath: fileEntry.path,
        productDescription,
        userGoal,
        style,
        timeline,
        instructions,
        voiceId,
      },
    });

    // 4. Trigger Background Processing (FIRE AND FORGET)
    processVideo(project.id).catch((err) => {
      console.error("Background processing failed to start:", err);
    });

    // 5. Revalidate the projects page cache so sidebar updates
    revalidatePath("/projects", "layout");

    // 6. Return ID to frontend
    return NextResponse.json({ success: true, projectId: project.id });
  } catch (error: unknown) {
    console.error("Upload API Failed:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      },
      { status: 500 }
    );
  }
}

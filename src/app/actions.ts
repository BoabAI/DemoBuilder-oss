"use server";

import { prisma } from "@/lib/prisma";
import { processVideo } from "@/lib/processing";
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { join } from "path";
import { revalidatePath } from "next/cache";

export async function createProject(formData: FormData) {
  try {
    const file = formData.get("file") as File;
    const productDescription = formData.get("productDescription") as string;
    const userGoal = formData.get("userGoal") as string;
    const style = formData.get("style") as string;
    const timeline = formData.get("timeline") as string;
    const instructions = formData.get("instructions") as string || "";
    const voiceId = formData.get("voiceId") as string || null;

    if (!file) {
      throw new Error("No file uploaded");
    }

    // 1. Ensure uploads directory exists
    const uploadDir = join(process.cwd(), "uploads");
    await mkdir(uploadDir, { recursive: true });

    // 2. Save file locally
    const buffer = Buffer.from(await file.arrayBuffer());
    const uniqueName = `${Date.now()}-${file.name.replace(/\s/g, "_")}`;
    const filePath = path.join(uploadDir, uniqueName);
    
    await writeFile(filePath, buffer);

    // 3. Create DB Record
    const project = await prisma.project.create({
      data: {
        status: "QUEUED",
        originalFilename: file.name, // Store the original filename for display
        localPath: filePath,
        productDescription,
        userGoal,
        style,
        timeline,
        instructions,
        voiceId,
      },
    });

    // 4. Trigger Background Processing (FIRE AND FORGET)
    // We do NOT await this. We let it run in the background.
    processVideo(project.id).catch((err) => {
      console.error("Background processing failed to start:", err);
    });

    // 5. Return ID to frontend
    revalidatePath("/projects", "layout");
    return { success: true, projectId: project.id };

  } catch (error: unknown) {
    console.error("Server Action Failed:", error);
    return { success: false, error: error instanceof Error ? error.message : "Unknown error" };
  }
}

export async function getMoreProjects(skip: number, take: number = 20) {
  try {
    const projects = await prisma.project.findMany({
      skip,
      take,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        productDescription: true,
        createdAt: true,
        status: true,
      }
    });

    // Serialize dates
    return projects.map(p => ({
      ...p,
      createdAt: p.createdAt.toISOString()
    }));
  } catch (error) {
    console.error("Failed to fetch more projects:", error);
    return [];
  }
}

export async function searchProjects(query: string) {
  try {
    const projects = await prisma.project.findMany({
      where: {
        productDescription: {
          contains: query
        }
      },
      take: 50,
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        productDescription: true,
        createdAt: true,
        status: true,
      }
    });

    return projects.map(p => ({
      ...p,
      createdAt: p.createdAt.toISOString()
    }));
  } catch (error) {
    console.error("Failed to search projects:", error);
    return [];
  }
}


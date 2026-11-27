import { prisma } from "@/lib/prisma";
import { ProjectStatusView } from "@/components/project-status-view";
import { notFound } from "next/navigation";

interface ProjectPageProps {
  params: Promise<{
    id: string;
  }>;
}

export default async function ProjectPage({ params }: ProjectPageProps) {
  const { id } = await params;
  
  const project = await prisma.project.findUnique({
    where: { id },
    select: {
      id: true,
      status: true,
      error: true,
      finalVideoPath: true,
      geminiAnalysis: true,
      productDescription: true,
      userGoal: true,
      style: true,
      timeline: true,
      instructions: true,
      originalFilename: true,
      localPath: true,
    }
  });

  if (!project) {
    notFound();
  }

  // Transform nulls to undefined to match optional props in ProjectStatusView
  const initialData = {
    ...project,
    instructions: project.instructions ?? undefined,
    error: project.error ?? undefined,
    finalVideoPath: project.finalVideoPath ?? undefined,
    geminiAnalysis: project.geminiAnalysis ?? undefined,
  };

  return (
    <div className="flex flex-col h-full p-8">
      <ProjectStatusView projectId={project.id} initialData={initialData} />
    </div>
  );
}


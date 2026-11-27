"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { UploadZone } from "@/components/upload-zone";
import { ProjectForm, ProjectFormValues } from "@/components/project-form";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Sparkles,
  Video,
  Settings2,
} from "lucide-react";
import { toast } from "sonner";

export function CreateProjectView() {
  const router = useRouter();
  const [file, setFile] = React.useState<File | null>(null);
  const [isUploading, setIsUploading] = React.useState(false);
  const [uploadProgress, setUploadProgress] = React.useState(0);
  const [uploadPhase, setUploadPhase] = React.useState<"idle" | "uploading" | "processing">("idle");

  const handleProjectSubmit = async (data: ProjectFormValues) => {
    if (!file) {
      toast.error("Video Missing", {
        description: "Please upload a raw screen recording before proceeding.",
        action: {
          label: "Upload",
          onClick: () =>
            document
              .getElementById("upload-zone")
              ?.scrollIntoView({ behavior: "smooth" }),
        },
      });
      return;
    }

    setIsUploading(true);
    setUploadProgress(0);
    setUploadPhase("uploading");

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("productDescription", data.productDescription);
      formData.append("userGoal", data.userGoal);
      formData.append("style", data.style);
      formData.append("timeline", data.timeline);
      if (data.instructions) formData.append("instructions", data.instructions);
      if (data.voiceId) formData.append("voiceId", data.voiceId);

      // Use XMLHttpRequest for upload progress tracking
      const result = await new Promise<{ success: boolean; projectId?: string; error?: string }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        
        xhr.upload.addEventListener("progress", (event) => {
          if (event.lengthComputable) {
            const percent = Math.round((event.loaded / event.total) * 100);
            setUploadProgress(percent);
          }
        });

        xhr.upload.addEventListener("load", () => {
          // Upload complete, now server is processing
          setUploadPhase("processing");
        });

        xhr.addEventListener("load", () => {
          try {
            const response = JSON.parse(xhr.responseText);
            resolve(response);
          } catch {
            reject(new Error("Invalid server response"));
          }
        });

        xhr.addEventListener("error", () => {
          reject(new Error("Upload failed - network error"));
        });

        xhr.addEventListener("abort", () => {
          reject(new Error("Upload cancelled"));
        });

        xhr.open("POST", "/api/projects");
        xhr.send(formData);
      });

      if (result.success && result.projectId) {
        toast.success("Project Created!", {
          description: "Redirecting to project dashboard...",
        });
        
        // Notify sidebar about the new project
        window.dispatchEvent(new CustomEvent("project-created", {
          detail: {
            id: result.projectId,
            productDescription: data.productDescription,
            createdAt: new Date().toISOString(),
            status: "QUEUED",
          }
        }));
        
        router.push(`/projects/${result.projectId}`);
      } else {
        throw new Error(result.error || "Failed to create project");
      }
    } catch (error: any) {
      toast.error("Error", { description: error.message });
      setIsUploading(false);
      setUploadPhase("idle");
      setUploadProgress(0);
    }
    // Note: We don't reset state on success to prevent UI flicker before redirect
  };

  // Generate button text based on upload state
  const getButtonText = () => {
    if (!isUploading) return "Create Project";
    if (uploadPhase === "uploading") return `Uploading... ${uploadProgress}%`;
    if (uploadPhase === "processing") return "Creating project...";
    return "Processing...";
  };

  return (
    <div className="grid gap-8 lg:grid-cols-12 lg:gap-12 items-start">
      <div className="lg:col-span-5 space-y-6 sticky top-24" id="upload-zone">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <div className="p-2 bg-blue-500/10 rounded-lg">
              <Video className="h-5 w-5 text-blue-400" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white">
              1. Upload Video
            </h2>
          </div>
          <p className="text-neutral-400 mb-6 pl-1">
            Upload your raw screen recording. We will analyze the visuals and
            audio.
          </p>
          <UploadZone onFileSelect={setFile} selectedFile={file} />
        </div>

        <Card className="border-white/10 bg-black/40 backdrop-blur-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium flex items-center gap-2 text-neutral-200">
              <Sparkles className="h-4 w-4 text-yellow-400" />
              Quick Tips
            </CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-neutral-400 space-y-3">
            <p className="flex gap-2">
              <span className="text-blue-500">•</span>
              Speak naturally; do not worry about pauses or mistakes.
            </p>
            <p className="flex gap-2">
              <span className="text-blue-500">•</span>
              Make sure your screen resolution is 1920x1080 or higher.
            </p>
            <p className="flex gap-2">
              <span className="text-blue-500">•</span>
              We accept MP4, MOV, and WebM formats.
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="hidden lg:block lg:col-span-1 relative h-full min-h-[500px]">
        <div className="absolute left-1/2 top-0 bottom-0 w-px bg-linear-to-b from-transparent via-white/10 to-transparent" />
      </div>

      <div className="lg:col-span-6 space-y-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <div className="p-2 bg-purple-500/10 rounded-lg">
              <Settings2 className="h-5 w-5 text-purple-400" />
            </div>
            <h2 className="text-2xl font-bold tracking-tight text-white">
              2. Project Details
            </h2>
          </div>
          <p className="text-neutral-400 mb-6 pl-1">
            Tell us about your product and the goal of this video.
          </p>

            <ProjectForm
              onSubmit={handleProjectSubmit}
              isLoading={isUploading}
              loadingText={getButtonText()}
            />
        </div>
      </div>
    </div>
  );
}

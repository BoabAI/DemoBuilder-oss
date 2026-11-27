"use client";

import * as React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Loader2,
  CheckCircle2,
  Play,
  Pause,
  Download,
  AlertCircle,
  FileAudio,
  Film,
  FileText,
  Info,
  ExternalLink
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

interface AudioSegment {
  id: number;
  script: string;
  audioFilename?: string;
  visual_cue?: string;
  reasoning?: string;
}

interface ProjectStatusViewProps {
  projectId: string;
  initialData?: {
    status: string;
    error?: string | null;
    finalVideoPath?: string | null;
    geminiAnalysis?: string | null;
    createdAt?: Date | string;
    productDescription?: string;
    userGoal?: string;
    style?: string;
    timeline?: string;
    instructions?: string | null;
    originalFilename?: string;
    localPath?: string;
  };
}

export function ProjectStatusView({ projectId, initialData }: ProjectStatusViewProps) {
  const [status, setStatus] = React.useState<string>(initialData?.status || "QUEUED");
  const [finalVideoPath, setFinalVideoPath] = React.useState<string | null>(
    initialData?.finalVideoPath || null
  );
  const [segments, setSegments] = React.useState<AudioSegment[]>([]);
  const [playingSegmentId, setPlayingSegmentId] = React.useState<number | null>(
    null
  );
  const [isVideoLoading, setIsVideoLoading] = React.useState(true);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const videoRef = React.useRef<HTMLVideoElement | null>(null);

  // Initialize segments from initialData if available
  React.useEffect(() => {
    if (initialData?.geminiAnalysis) {
      try {
        const analysis = JSON.parse(initialData.geminiAnalysis);
        if (analysis.segments) {
          setSegments(analysis.segments);
        }
      } catch (e) {
        console.error("Failed to parse analysis", e);
      }
    }
  }, [initialData]);

  // Reset video loading state when video path changes
  React.useEffect(() => {
    if (finalVideoPath) {
      setIsVideoLoading(true);
    }
  }, [finalVideoPath]);

  // Polling Effect
  React.useEffect(() => {
    if (status === "COMPLETED" || status === "FAILED") return;

    const fetchProjectData = async () => {
      try {
        const res = await fetch(`/api/projects/${projectId}`);
        const data = await res.json();

        if (data.status) {
          setStatus(data.status);

          if (data.status === "COMPLETED") {
            toast.success("Processing Complete!", {
              description: "Your video has been analyzed successfully.",
            });

            if (data.finalVideoPath) {
              setFinalVideoPath(data.finalVideoPath);
            }

            // Parse segments from geminiAnalysis if available
            if (data.geminiAnalysis) {
              try {
                const analysis = JSON.parse(data.geminiAnalysis);
                if (analysis.segments) {
                  setSegments(analysis.segments);
                }
              } catch (e) {
                console.error("Failed to parse analysis", e);
              }
            }
            return true; // Signal completion
          } else if (data.status === "FAILED") {
            toast.error("Processing Failed", {
              description: data.error || "Something went wrong.",
            });
            return true; // Signal completion (failed)
          }
        }
        return false; // Continue polling
      } catch (e) {
        console.error("Polling error", e);
        return false;
      }
    };

    // Set up polling
    const interval = setInterval(async () => {
      const isComplete = await fetchProjectData();
      if (isComplete) {
        clearInterval(interval);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [projectId, status]);

  const toggleAudio = (segmentId: number, filename: string) => {
    // 1. Always pause the main video when interacting with audio segments
    if (videoRef.current) {
        videoRef.current.pause();
    }

    if (playingSegmentId === segmentId) {
      audioRef.current?.pause();
      setPlayingSegmentId(null);
    } else {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      // Construct API URL for the audio file
      const audioUrl = `/api/uploads/${filename}`;
      audioRef.current = new Audio(audioUrl);
      audioRef.current.play();
      setPlayingSegmentId(segmentId);
      audioRef.current.onended = () => setPlayingSegmentId(null);
    }
  };

  const handleVideoPlay = () => {
      // Pause any active audio segment when video starts
      if (audioRef.current) {
          audioRef.current.pause();
      }
      setPlayingSegmentId(null);
  };

  const statusColors: Record<string, string> = {
    QUEUED: "text-yellow-400 bg-yellow-400/10 border-yellow-400/20",
    PROCESSING: "text-blue-400 bg-blue-400/10 border-blue-400/20",
    COMPLETED: "text-green-400 bg-green-400/10 border-green-400/20",
    FAILED: "text-red-400 bg-red-400/10 border-red-400/20",
  };

  return (
    <div className="w-full">
      <AnimatePresence mode="wait">
        {status === "COMPLETED" ? (
          <motion.div
            key="completed"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="w-full max-w-6xl mx-auto space-y-8"
          >
            {/* Header Section */}
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-white/10 pb-6">
                <div className="space-y-1">
                    <h1 className="text-3xl font-bold text-white tracking-tight">Project Overview</h1>
                    <p className="text-neutral-400 flex items-center gap-2">
                        ID: <span className="font-mono text-xs bg-white/5 px-2 py-0.5 rounded">{projectId}</span>
                    </p>
                </div>
                <Badge variant="outline" className={cn("px-3 py-1 font-mono uppercase tracking-wider", statusColors[status])}>
                    {status}
                </Badge>
            </div>

            <div className="grid gap-8 lg:grid-cols-3 items-start">
                {/* Main Video & Details Section - Left Column */}
                <div className="lg:col-span-2 space-y-8">
                    {/* 1. Final Video */}
                    {finalVideoPath ? (
                        <div className="space-y-4">
                             <div className="flex items-center justify-between">
                                <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                                    <Film className="h-5 w-5 text-blue-400" />
                                    Final Video
                                </h2>
                                <Button
                                    asChild
                                    variant="outline"
                                    size="sm"
                                    className="border-white/10 bg-white/5 hover:bg-white/10 hover:text-white"
                                >
                                    <a
                                    href={`/api/uploads/${finalVideoPath}`}
                                    download="final_video.mp4"
                                    className="flex items-center gap-2"
                                    >
                                    <Download className="w-4 h-4" />
                                    Download MP4
                                    </a>
                                </Button>
                             </div>
                            <div className="relative aspect-video rounded-xl overflow-hidden border border-white/10 bg-black/40 shadow-2xl ring-1 ring-white/5">
                                {/* Video Loading Overlay */}
                                <div
                                    className={cn(
                                        "absolute inset-0 z-10 flex flex-col items-center justify-center bg-black/60 backdrop-blur-sm transition-opacity duration-500",
                                        isVideoLoading ? "opacity-100" : "opacity-0 pointer-events-none"
                                    )}
                                >
                                    <Loader2 className="w-10 h-10 text-blue-400 animate-spin" />
                                    <p className="mt-3 text-sm text-neutral-400">Loading video...</p>
                                </div>
                                <video
                                    ref={videoRef}
                                    src={`/api/uploads/${finalVideoPath}`}
                                    controls
                                    preload="metadata"
                                    className={cn(
                                        "w-full h-full object-contain transition-opacity duration-500",
                                        isVideoLoading ? "opacity-0" : "opacity-100"
                                    )}
                                    onPlay={handleVideoPlay}
                                    onLoadedMetadata={() => setIsVideoLoading(false)}
                                    onCanPlay={() => setIsVideoLoading(false)}
                                />
                            </div>
                        </div>
                    ) : (
                        <Card className="bg-white/5 border-white/10 border-dashed">
                            <CardContent className="flex flex-col items-center justify-center py-12 text-center text-neutral-500">
                                <AlertCircle className="h-10 w-10 mb-2 opacity-50" />
                                <p>Video processing complete, but file path is missing.</p>
                            </CardContent>
                        </Card>
                    )}

                    {/* 2. Project Details */}
                    <Card className="bg-white/5 border-white/10 w-full">
                        <CardHeader className="pb-3 border-b border-white/5">
                            <CardTitle className="text-base font-semibold text-white flex items-center gap-2">
                                <Info className="h-4 w-4 text-blue-400" />
                                Project Details
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4 pt-4 text-sm">
                            <div className="grid md:grid-cols-2 gap-8">
                                <div className="space-y-4">
                                    <div className="space-y-1">
                                        <span className="text-xs font-mono text-neutral-500 uppercase">Description</span>
                                        <p className="text-neutral-300 leading-relaxed">{initialData?.productDescription || "N/A"}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <span className="text-xs font-mono text-neutral-500 uppercase">Goal</span>
                                        <p className="text-neutral-300 leading-relaxed">{initialData?.userGoal || "N/A"}</p>
                                    </div>
                                    {initialData?.localPath && (
                                        <div className="space-y-1">
                                            <span className="text-xs font-mono text-neutral-500 uppercase">Uploaded File</span>
                                            <div className="flex items-center gap-2">
                                                <a 
                                                    href={`/viewer/${initialData.localPath.split('/').pop()}`} 
                                                    target="_blank" 
                                                    rel="noopener noreferrer"
                                                    className="text-neutral-300 leading-relaxed truncate max-w-[200px] hover:text-blue-400 hover:underline transition-colors"
                                                    title={initialData.originalFilename || initialData.localPath.split('/').pop()}
                                                >
                                                    {initialData.originalFilename || initialData.localPath.split('/').pop()}
                                                </a>
                                            </div>
                                        </div>
                                    )}
                                </div>
                                <div className="space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-1">
                                            <span className="text-xs font-mono text-neutral-500 uppercase">Style</span>
                                            <p className="text-neutral-300">{initialData?.style || "Professional"}</p>
                                        </div>
                                        <div className="space-y-1">
                                            <span className="text-xs font-mono text-neutral-500 uppercase">Timeline</span>
                                            <p className="text-neutral-300">{initialData?.timeline || "Standard"}</p>
                                        </div>
                                    </div>
                                    {initialData?.instructions && (
                                        <div className="space-y-1">
                                            <span className="text-xs font-mono text-neutral-500 uppercase">Instructions</span>
                                            <p className="text-neutral-300 leading-relaxed">{initialData.instructions}</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </CardContent>
                    </Card>

                    {/* 3. Transcript / Segments Detail */}
                    <Card className="bg-white/5 border-white/10 w-full">
                         <CardHeader className="pb-3 border-b border-white/5 shrink-0">
                            <CardTitle className="text-base font-semibold text-white flex items-center gap-2">
                                <FileText className="h-4 w-4 text-green-400" />
                                Video Transcript & Cues
                            </CardTitle>
                        </CardHeader>
                        <CardContent className="p-0 relative">
                             <ScrollArea className="h-[500px]">
                                <div className="p-6 space-y-6">
                                    {segments.length > 0 ? segments.map((segment) => (
                                        <div key={segment.id} className="space-y-3 pb-6 border-b border-white/5 last:border-0 last:pb-0">
                                            <div className="flex items-center gap-2">
                                                <Badge variant="secondary" className="bg-white/10 text-neutral-300 hover:bg-white/20 text-[10px] h-5">
                                                    Segment #{segment.id}
                                                </Badge>
                                            </div>
                                            <div className="grid md:grid-cols-[1fr,200px] gap-6">
                                                <div className="space-y-1.5">
                                                    <p className="text-xs font-mono text-purple-400 uppercase tracking-wide">Script</p>
                                                    <p className="text-neutral-300 text-sm leading-relaxed">
                                                        {segment.script}
                                                    </p>
                                                </div>
                                                {segment.visual_cue && (
                                                     <div className="space-y-1.5 p-3 rounded-lg bg-black/20 border border-white/5">
                                                        <p className="text-xs font-mono text-blue-400 uppercase tracking-wide">Visual Cue</p>
                                                        <p className="text-neutral-400 text-xs italic leading-relaxed">
                                                            {segment.visual_cue}
                                                        </p>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )) : (
                                        <p className="text-neutral-500 text-sm text-center py-8">No transcript available.</p>
                                    )}
                                </div>
                             </ScrollArea>
                        </CardContent>
                    </Card>
                </div>

                {/* Sidebar / Segments Section - Right Column */}
                <div className="space-y-6 sticky top-6">
                     <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                        <FileAudio className="h-5 w-5 text-purple-400" />
                        Generated Script
                    </h2>
                    <div className="space-y-3">
                        {segments.length > 0 ? (
                            segments.map((segment) => (
                                <Card key={segment.id} className={cn(
                                    "bg-white/5 border-white/10 transition-colors hover:bg-white/[0.07]",
                                    playingSegmentId === segment.id && "border-purple-500/50 bg-purple-500/5"
                                )}>
                                    <CardContent className="p-4 flex gap-4">
                                        <div className="flex-1 space-y-2">
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-mono text-neutral-500 uppercase tracking-wider">
                                                    Segment {segment.id}
                                                </span>
                                            </div>
                                            <p className="text-sm text-neutral-300 leading-relaxed font-light">
                                                {segment.script}
                                            </p>
                                        </div>
                                        {segment.audioFilename && (
                                            <Button
                                                variant="ghost"
                                                size="icon"
                                                className={cn(
                                                    "h-8 w-8 rounded-full shrink-0",
                                                    playingSegmentId === segment.id 
                                                        ? "text-purple-400 bg-purple-500/20 hover:bg-purple-500/30" 
                                                        : "text-neutral-400 hover:text-white hover:bg-white/10"
                                                )}
                                                onClick={() => toggleAudio(segment.id, segment.audioFilename!)}
                                            >
                                                {playingSegmentId === segment.id ? (
                                                    <Pause className="h-4 w-4" />
                                                ) : (
                                                    <Play className="h-4 w-4" />
                                                )}
                                            </Button>
                                        )}
                                    </CardContent>
                                </Card>
                            ))
                        ) : (
                            <div className="text-center py-8 text-sm text-neutral-500 italic">
                                No audio segments generated.
                            </div>
                        )}
                    </div>
                </div>
            </div>
          </motion.div>
        ) : (
          <motion.div
            key="loading"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4 }}
            className="w-full max-w-6xl mx-auto space-y-8"
          >
             {/* Header Skeleton */}
            <div className="flex justify-between items-center border-b border-white/10 pb-6">
                <div className="h-10 w-48 bg-white/5 rounded animate-pulse" />
                <div className="h-6 w-24 bg-white/5 rounded animate-pulse" />
            </div>

            <div className="grid gap-8 lg:grid-cols-3 items-start">
                <div className="lg:col-span-2 space-y-8">
                    {/* Video Player Skeleton - This matches the aspect ratio of the final player */}
                    <div className="space-y-4">
                        <div className="flex justify-between">
                             <div className="h-6 w-32 bg-white/5 rounded animate-pulse" />
                        </div>
                        <div className="relative aspect-video rounded-xl overflow-hidden border border-white/10 bg-black/40 shadow-2xl flex items-center justify-center group">
                             {/* Background effect */}
                             <div className="absolute inset-0 bg-blue-500/5 animate-pulse" />
                             
                             {/* Loader Overlay */}
                             <div className="relative z-10 flex flex-col items-center gap-6 p-8 rounded-2xl bg-black/50 backdrop-blur-md border border-white/10 shadow-2xl">
                                  <div className="relative">
                                      <div className="absolute inset-0 bg-blue-500 blur-xl opacity-20 rounded-full animate-pulse" />
                                      <Loader2 className="w-12 h-12 text-blue-400 animate-spin relative z-10" />
                                  </div>
                                  <div className="text-center space-y-2">
                                      <h3 className="text-lg font-semibold text-white">
                                          Analyzing Your Video
                                      </h3>
                                      <p className="text-sm text-neutral-400 max-w-xs">
                                          Generating script and voiceover...
                                      </p>
                                  </div>
                                  <div className="w-48 bg-white/10 h-1 rounded-full overflow-hidden">
                                      <div className="h-full bg-blue-500 animate-progress origin-left w-full" />
                                  </div>
                             </div>
                        </div>
                    </div>
                    
                    {/* Details Skeleton */}
                    <div className="h-64 bg-white/5 rounded-xl animate-pulse border border-white/10" />
                </div>
                
                {/* Sidebar Skeleton */}
                <div className="space-y-6">
                     <div className="h-6 w-32 bg-white/5 rounded animate-pulse" />
                     <div className="space-y-3">
                         {[1, 2, 3].map((i) => (
                             <div key={i} className="h-32 bg-white/5 rounded-xl animate-pulse border border-white/10" />
                         ))}
                     </div>
                </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

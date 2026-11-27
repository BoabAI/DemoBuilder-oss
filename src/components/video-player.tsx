"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

interface VideoPlayerProps {
  src: string;
  filename: string;
  autoPlay?: boolean;
}

export function VideoPlayer({ src, filename, autoPlay = true }: VideoPlayerProps) {
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [hasError, setHasError] = React.useState(false);

  const handleLoadedData = () => {
    setIsLoading(false);
  };

  const handleError = () => {
    setIsLoading(false);
    setHasError(true);
  };

  return (
    <div className="relative w-full aspect-video bg-neutral-900 rounded-xl overflow-hidden shadow-2xl border border-white/10">
      {/* Loading Overlay */}
      <div
        className={cn(
          "absolute inset-0 z-10 flex flex-col items-center justify-center bg-neutral-900 transition-opacity duration-500",
          isLoading ? "opacity-100" : "opacity-0 pointer-events-none"
        )}
      >
        <div className="relative">
          <div className="absolute inset-0 bg-blue-500 blur-xl opacity-20 rounded-full animate-pulse" />
          <Loader2 className="w-12 h-12 text-blue-400 animate-spin relative z-10" />
        </div>
        <p className="mt-4 text-sm text-neutral-400">Loading video...</p>
      </div>

      {/* Error State */}
      {hasError && (
        <div className="absolute inset-0 z-10 flex flex-col items-center justify-center bg-neutral-900">
          <p className="text-red-400">Failed to load video</p>
          <a
            href={src}
            download={filename}
            className="mt-2 text-blue-400 hover:underline text-sm"
          >
            Download instead
          </a>
        </div>
      )}

      {/* Video Element */}
      <video
        ref={videoRef}
        src={src}
        controls
        autoPlay={autoPlay}
        preload="metadata"
        onLoadedMetadata={handleLoadedData}
        onCanPlay={handleLoadedData}
        onError={handleError}
        className={cn(
          "w-full h-full object-contain transition-opacity duration-500",
          isLoading ? "opacity-0" : "opacity-100"
        )}
      >
        Your browser does not support the video tag.
      </video>
    </div>
  );
}




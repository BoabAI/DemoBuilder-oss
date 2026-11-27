import { notFound } from "next/navigation";
import fs from "fs";
import path from "path";
import { VideoPlayer } from "@/components/video-player";

interface ViewerPageProps {
  params: Promise<{ path: string[] }>;
}

export default async function ViewerPage({ params }: ViewerPageProps) {
  const { path: filePath } = await params;

  if (!filePath || filePath.length === 0) {
    notFound();
  }

  const requestedPath = path.normalize(filePath.join('/'));
  
  // Security check
  if (requestedPath.includes('..') || requestedPath.startsWith('/') || path.isAbsolute(requestedPath)) {
    notFound();
  }

  const fullFilePath = path.join(process.cwd(), "uploads", requestedPath);

  if (!fs.existsSync(fullFilePath)) {
    notFound();
  }

  const filename = filePath[filePath.length - 1];
  const ext = path.extname(filename).toLowerCase();
  const isVideo = ['.mp4', '.mov', '.webm', '.mkv'].includes(ext);
  const isAudio = ['.mp3', '.wav', '.ogg'].includes(ext);

  const mediaUrl = `/api/uploads/${requestedPath}`;

  return (
    <div className="min-h-screen bg-black flex flex-col items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-5xl space-y-6">
        <h1 className="text-white text-lg font-medium truncate text-center opacity-70">
          {filename}
        </h1>
        
        {isVideo && (
          <VideoPlayer src={mediaUrl} filename={filename} autoPlay />
        )}

        {isAudio && (
          <div className="w-full bg-neutral-900 rounded-xl p-6 border border-white/10">
            <audio
              src={mediaUrl}
              controls
              autoPlay
              preload="metadata"
              className="w-full"
            >
              Your browser does not support the audio tag.
            </audio>
          </div>
        )}

        {!isVideo && !isAudio && (
          <div className="text-center text-white/50 py-12">
            <p>This file type cannot be previewed.</p>
            <a 
              href={mediaUrl} 
              download 
              className="text-blue-400 hover:underline mt-2 inline-block"
            >
              Download file
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

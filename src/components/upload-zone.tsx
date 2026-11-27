"use client"

import * as React from "react"
import { useDropzone } from "react-dropzone"
import { UploadCloud, FileVideo, X } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { motion, AnimatePresence } from "framer-motion"

interface UploadZoneProps {
  onFileSelect: (file: File | null) => void
  selectedFile: File | null
}

export function UploadZone({ onFileSelect, selectedFile }: UploadZoneProps) {
  const onDrop = React.useCallback(
    (acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        onFileSelect(acceptedFiles[0])
      }
    },
    [onFileSelect]
  )

  const { getRootProps, getInputProps, isDragActive, isDragReject } = useDropzone({
    onDrop,
    accept: {
      "video/*": [],
    },
    maxFiles: 1,
    multiple: false,
  })

  const clearFile = (e: React.MouseEvent) => {
    e.stopPropagation()
    onFileSelect(null)
  }

  return (
    <Card
      className={cn(
        "relative overflow-hidden border border-white/10 bg-black/40 backdrop-blur-xl transition-all duration-300",
        isDragActive ? "border-blue-500/50 bg-blue-500/10" : "hover:border-white/20 hover:bg-black/50",
        "h-64 flex items-center justify-center cursor-pointer group"
      )}
      {...getRootProps()}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 to-purple-500/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
      
      <CardContent className="relative z-10 flex flex-col items-center justify-center space-y-4 p-6 text-center w-full">
        <input {...getInputProps()} />
        <AnimatePresence mode="wait">
          {selectedFile ? (
            <motion.div
              key="file"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="relative flex flex-col items-center space-y-3 w-full max-w-xs p-4 bg-white/5 border border-white/10 rounded-xl backdrop-blur-md"
            >
              <Button
                variant="ghost"
                size="icon"
                className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-neutral-800 hover:bg-red-500/20 hover:text-red-400 border border-white/10"
                onClick={clearFile}
              >
                <X className="h-3 w-3" />
              </Button>
              <div className="p-3 bg-blue-500/20 rounded-full ring-1 ring-blue-500/30">
                <FileVideo className="h-8 w-8 text-blue-400" />
              </div>
              <div className="text-sm font-medium text-neutral-200 truncate w-full">
                {selectedFile.name}
              </div>
              <div className="text-xs text-neutral-400">
                {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="empty"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex flex-col items-center space-y-4"
            >
              <div className="p-4 bg-white/5 rounded-full ring-1 ring-white/10 transition-transform group-hover:scale-110 duration-300">
                <UploadCloud className="h-10 w-10 text-neutral-400 group-hover:text-blue-400 transition-colors" />
              </div>
              <div className="space-y-1">
                <h3 className="font-semibold text-lg text-neutral-200">
                  {isDragActive ? "Drop the video here" : "Upload your demo"}
                </h3>
                <p className="text-sm text-neutral-500">
                  Drag & drop or click to browse
                </p>
              </div>
              <div className="text-xs text-neutral-600 border border-white/5 px-2 py-1 rounded-md">
                MP4, MOV, WEBM (Max 2GB)
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </CardContent>
    </Card>
  )
}

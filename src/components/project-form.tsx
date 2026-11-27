"use client"

import * as React from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"
import * as z from "zod"
import { Play, Pause, ChevronDown, Check } from "lucide-react"

import { HoverBorderGradient } from "@/components/ui/hover-border-gradient"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { cn } from "@/lib/utils"

const projectFormSchema = z.object({
  productDescription: z.string().min(10, {
    message: "Please describe what your product does (at least 10 characters).",
  }),
  userGoal: z.string().min(5, {
    message: "Please specify the goal of this video.",
  }),
  instructions: z.string().optional(),
  style: z.enum(["professional", "casual", "dynamic", "tutorial"]),
  timeline: z.enum(["short", "medium", "long", "full"]),
  voiceId: z.string().optional(),
})

type ProjectFormValues = z.infer<typeof projectFormSchema>

const defaultValues: Partial<ProjectFormValues> = {
  productDescription: "",
  userGoal: "",
  instructions: "",
  style: "professional",
  timeline: "medium",
  voiceId: "",
}

interface ProjectFormProps {
  onSubmit: (data: ProjectFormValues) => void
  isLoading?: boolean
  loadingText?: string
}

interface Voice {
  id: string;
  name: string;
  category: string;
  previewUrl: string;
  labels: Record<string, string>;
}

export type { ProjectFormValues };

export function ProjectForm({ onSubmit, isLoading = false, loadingText = "Processing..." }: ProjectFormProps) {
  const [voices, setVoices] = React.useState<Voice[]>([]);
  const [isPlaying, setIsPlaying] = React.useState<string | null>(null);
  const audioRef = React.useRef<HTMLAudioElement | null>(null);
  const [isVoiceDialogOpen, setIsVoiceDialogOpen] = React.useState(false);

  // Stop audio when dialog closes
  React.useEffect(() => {
    if (!isVoiceDialogOpen && audioRef.current) {
      audioRef.current.pause();
      setIsPlaying(null);
    }
  }, [isVoiceDialogOpen]);

  const form = useForm<ProjectFormValues>({
    resolver: zodResolver(projectFormSchema),
    defaultValues,
  })

  React.useEffect(() => {
    async function fetchVoices() {
      try {
        const res = await fetch("/api/voices");
        const data = await res.json();
        if (data.voices && data.voices.length > 0) {
            setVoices(data.voices);
            // Default to the first voice if no voice is selected yet
            if (!form.getValues("voiceId")) {
                form.setValue("voiceId", data.voices[0].id);
            }
        }
      } catch (error) {
        console.error("Failed to fetch voices", error);
      }
    }
    fetchVoices();
  }, [form]);

  function togglePreview(previewUrl: string, voiceId: string) {
    if (isPlaying === voiceId) {
      audioRef.current?.pause();
      setIsPlaying(null);
    } else {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      audioRef.current = new Audio(previewUrl);
      audioRef.current.play();
      setIsPlaying(voiceId);
      audioRef.current.onended = () => setIsPlaying(null);
    }
  }

  function onSubmitWrapper(data: ProjectFormValues) {
    if (audioRef.current) {
        audioRef.current.pause();
        setIsPlaying(null);
    }
    onSubmit(data);
  }

  // Handle form submission via a standard handler to appease linter about ref access
  const handleFormSubmit = (e: React.FormEvent<HTMLFormElement>) => {
      form.handleSubmit(onSubmitWrapper)(e);
  };

  const selectedVoice = voices.find(v => v.id === form.watch("voiceId"));

  return (
    <Card className="border-white/10 bg-black/40 backdrop-blur-xl">
      <CardHeader>
        <CardTitle className="text-xl text-neutral-200">Project Details</CardTitle>
        <CardDescription className="text-neutral-500">
          Provide context for the AI to edit your video perfectly.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={handleFormSubmit} className="space-y-6">
            <FormField
              control={form.control}
              name="productDescription"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-neutral-300">Product Description</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="e.g. DemoBuilder is an AI tool that automates video post-production..."
                      className="resize-none bg-black/20 border-white/10 focus:border-blue-500/50 text-neutral-200 placeholder:text-neutral-600 min-h-[100px]"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="userGoal"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-neutral-300">User Goal</FormLabel>
                  <FormControl>
                    <Input 
                      placeholder="e.g. Show how to deploy a new project" 
                      className="bg-black/20 border-white/10 focus:border-blue-500/50 text-neutral-200 placeholder:text-neutral-600"
                      {...field} 
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormField
                control={form.control}
                name="style"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-neutral-300">Style</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger className="bg-black/20 border-white/10 text-neutral-200">
                          <SelectValue placeholder="Select a style" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="bg-neutral-900 border-white/10 text-neutral-200">
                        <SelectItem value="professional">Professional & Clean</SelectItem>
                        <SelectItem value="casual">Casual & Friendly</SelectItem>
                        <SelectItem value="dynamic">Dynamic & Fast-paced</SelectItem>
                        <SelectItem value="tutorial">Step-by-Step Tutorial</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="timeline"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-neutral-300">Target Duration</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger className="bg-black/20 border-white/10 text-neutral-200">
                          <SelectValue placeholder="Select duration" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent className="bg-neutral-900 border-white/10 text-neutral-200">
                        <SelectItem value="short">Short (Under 60s)</SelectItem>
                        <SelectItem value="medium">Standard (1-3 mins)</SelectItem>
                        <SelectItem value="long">Detailed (3-5 mins)</SelectItem>
                        <SelectItem value="full">Full Walkthrough (5+ mins)</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
                control={form.control}
                name="voiceId"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-neutral-300">Voice</FormLabel>
                    <FormControl>
                        <Dialog open={isVoiceDialogOpen} onOpenChange={setIsVoiceDialogOpen}>
                            <DialogTrigger asChild>
                                <Button 
                                    variant="outline" 
                                    className="w-full justify-between bg-black/20 border-white/10 text-neutral-200 hover:bg-white/5 hover:text-white"
                                >
                                    {selectedVoice ? (
                                        <span className="flex items-center gap-2">
                                            {selectedVoice.name} 
                                            <span className="text-xs text-neutral-500">({selectedVoice.category})</span>
                                        </span>
                                    ) : (
                                        "Select a voice"
                                    )}
                                    <ChevronDown className="h-4 w-4 opacity-50" />
                                </Button>
                            </DialogTrigger>
                            <DialogContent className="max-w-md bg-neutral-900 border-white/10 text-neutral-200 max-h-[80vh] flex flex-col">
                                <DialogHeader>
                                    <DialogTitle>Select a Voice</DialogTitle>
                                    <DialogDescription className="text-neutral-400">
                                        Choose a voice for your video narration.
                                    </DialogDescription>
                                </DialogHeader>
                                <div className="flex-1 overflow-y-auto pr-2 space-y-2 py-4">
                                    {voices.map((voice) => (
                                        <div 
                                            key={voice.id} 
                                            className={cn(
                                                "flex items-center justify-between p-3 rounded-lg border transition-colors cursor-pointer",
                                                field.value === voice.id 
                                                    ? "bg-white/10 border-blue-500/50" 
                                                    : "border-white/5 hover:bg-white/5 hover:border-white/10"
                                            )}
                                            onClick={() => {
                                                field.onChange(voice.id);
                                                // Keep dialog open on selection
                                            }}
                                        >
                                            <div className="flex flex-col gap-1">
                                                <span className="font-medium text-sm text-neutral-200">{voice.name}</span>
                                                <span className="text-xs text-neutral-500 capitalize">{voice.category} • {voice.labels?.accent || 'English'}</span>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                 {voice.previewUrl && (
                                                     <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        className="h-8 w-8 hover:bg-white/20 rounded-full"
                                                        onClick={(e) => {
                                                            e.preventDefault();
                                                            e.stopPropagation();
                                                            togglePreview(voice.previewUrl, voice.id);
                                                        }}
                                                     >
                                                        {isPlaying === voice.id ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                                                     </Button>
                                                 )}
                                                 {field.value === voice.id && (
                                                     <div className="h-8 w-8 flex items-center justify-center text-blue-400">
                                                         <Check className="h-4 w-4" />
                                                     </div>
                                                 )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </DialogContent>
                        </Dialog>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

            <FormField
              control={form.control}
              name="instructions"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-neutral-300">Additional Instructions (Optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="e.g. Focus on the deployment features..."
                      className="resize-none bg-black/20 border-white/10 focus:border-blue-500/50 text-neutral-200 placeholder:text-neutral-600"
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end pt-2">
                <HoverBorderGradient
                    as="button"
                    containerClassName="rounded-full"
                    className="bg-black text-white px-8 py-2"
                >
                    {isLoading ? loadingText : "Create Project"}
                </HoverBorderGradient>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}

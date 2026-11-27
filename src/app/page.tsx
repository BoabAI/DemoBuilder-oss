import { CreateProjectView } from "@/components/create-project-view";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";
import { BackgroundBeams } from "@/components/ui/background-beams";
import Link from "next/link";

export default function Home() {
  return (
    <div className="relative min-h-screen w-full bg-neutral-950 overflow-hidden">
        <BackgroundBeams className="opacity-40" />
        
        <div className="relative z-10 container mx-auto py-10 md:py-16 lg:py-20">
        {/* Hero Section */}
        <section className="mx-auto flex max-w-[980px] flex-col items-center gap-4 py-8 md:py-12 md:pb-8 lg:py-24 lg:pb-20 text-center mb-10">
            <div className="inline-flex items-center rounded-full border border-neutral-800 bg-neutral-900/50 px-3 py-1 text-sm leading-6 text-neutral-300 backdrop-blur-xl">
                <span className="flex h-2 w-2 rounded-full bg-blue-500 mr-2 animate-pulse"></span>
                v0.1
            </div>
            
            <h1 className="text-4xl font-bold leading-tight tracking-tighter md:text-6xl lg:text-7xl lg:leading-[1.1] text-white">
            Turn Raw Recordings into
            <br className="hidden sm:inline" />
            <span className="bg-gradient-to-r from-blue-400 via-indigo-500 to-purple-500 bg-clip-text text-transparent animate-gradient-x">
                Polished Product Demos
            </span>
            </h1>
            
            <p className="max-w-[750px] text-lg text-neutral-400 sm:text-xl leading-relaxed">
            DemoBuilder uses AI to watch your video, understand your intent, and create a professional edit with voiceover—automatically.
            </p>
            
            <div className="flex w-full items-center justify-center space-x-4 py-4 md:pb-10">
            <Button size="lg" asChild className="rounded-full px-8 bg-white text-black hover:bg-neutral-200 transition-colors h-12 text-base font-medium">
                <Link href="/projects/new">
                Start Your First Demo
                <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
            </Button>
            </div>
        </section>

        {/* Main App Interface */}
        <section className="mx-auto max-w-6xl relative" id="create">
            <div className="absolute left-0 right-0 bg-gradient-to-t from-neutral-950 via-transparent to-transparent z-20 pointer-events-none -bottom-20 h-40" />
            <CreateProjectView />
        </section>
        </div>
    </div>
  );
}

import Link from "next/link"
import { Clapperboard } from "lucide-react"
import { Button } from "@/components/ui/button"

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/10 bg-black/50 backdrop-blur-xl supports-[backdrop-filter]:bg-black/20">
      <div className="container mx-auto flex h-14 items-center justify-between">
        <Link href="/" className="mr-6 flex items-center space-x-2">
          <div className="p-1 bg-gradient-to-tr from-blue-500 to-indigo-500 rounded-lg">
              <Clapperboard className="h-5 w-5 text-white" />
          </div>
          <span className="hidden font-bold sm:inline-block text-neutral-100">
            DemoBuilder
          </span>
        </Link>
        
        <nav className="flex items-center space-x-2">
            <Link href="/projects">
              <Button variant="outline" size="sm" className="ml-4 border-white/10 bg-white/5 hover:bg-white/10 text-neutral-200 hover:text-white">
                Playground
              </Button>
            </Link>
        </nav>
      </div>
    </header>
  )
}

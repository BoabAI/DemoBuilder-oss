"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Plus,
  Video,
  Clock,
  Clapperboard,
  Search,
  LayoutGrid,
  Loader2,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";
import { Input } from "@/components/ui/input";
import { useState, useEffect, useRef } from "react";
import { getMoreProjects, searchProjects } from "@/app/actions";

interface Project {
  id: string;
  productDescription: string;
  createdAt: Date | string;
  status: string;
}

interface ProjectSidebarProps {
  projects: Project[];
}

export function ProjectSidebar({
  projects: initialProjects,
}: ProjectSidebarProps) {
  const pathname = usePathname();
  const [projects, setProjects] = useState<Project[]>(initialProjects);
  const [hasMore, setHasMore] = useState(initialProjects.length >= 20);
  const [isLoading, setIsLoading] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const searchTimeoutRef = useRef<NodeJS.Timeout>(null);
  const observerTarget = useRef<HTMLDivElement>(null);

  // Reset projects when initialProjects changes
  useEffect(() => {
    if (!isSearching) {
      setProjects(initialProjects);
      setHasMore(initialProjects.length >= 20);
    }
  }, [initialProjects, isSearching]);

  // Listen for new project creation events
  useEffect(() => {
    const handleNewProject = (event: CustomEvent<Project>) => {
      setProjects((prev) => [event.detail, ...prev]);
    };

    window.addEventListener(
      "project-created",
      handleNewProject as EventListener
    );
    return () => {
      window.removeEventListener(
        "project-created",
        handleNewProject as EventListener
      );
    };
  }, []);

  const handleSearch = (e: React.ChangeEvent<HTMLInputElement>) => {
    const query = e.target.value;

    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (!query.trim()) {
      setIsSearching(false);
      setProjects(initialProjects);
      setHasMore(initialProjects.length >= 20);
      return;
    }

    setIsSearching(true);
    setHasMore(false); // Disable infinite scroll during search
    setIsLoading(true);

    searchTimeoutRef.current = setTimeout(async () => {
      try {
        const results = await searchProjects(query);
        setProjects(results);
      } catch (error) {
        console.error("Search failed", error);
      } finally {
        setIsLoading(false);
      }
    }, 300);
  };

  useEffect(() => {
    const observer = new IntersectionObserver(
      async (entries) => {
        if (
          entries[0].isIntersecting &&
          hasMore &&
          !isLoading &&
          !isSearching
        ) {
          setIsLoading(true);
          try {
            const moreProjects = await getMoreProjects(projects.length);
            if (moreProjects.length < 20) {
              setHasMore(false);
            }
            if (moreProjects.length > 0) {
              setProjects((prev) => [...prev, ...moreProjects]);
            }
          } catch (error) {
            console.error("Failed to load more projects", error);
          } finally {
            setIsLoading(false);
          }
        }
      },
      { threshold: 0.1 }
    );

    if (observerTarget.current) {
      observer.observe(observerTarget.current);
    }

    return () => observer.disconnect();
  }, [hasMore, isLoading, projects.length]);

  return (
    <div className="flex flex-col h-full w-[280px] shrink-0 bg-[#0F121B] border-r border-white/5 relative z-20">
      {/* Header Section - Fixed */}
      <div className="p-4 space-y-4 shrink-0">
        {/* Brand / Logo */}
        <Link href="/" className="flex items-center gap-2 px-2 group">
          <div className="p-1.5 bg-gradient-to-br from-blue-600 to-indigo-600 rounded-lg shadow-lg shadow-blue-900/20 group-hover:shadow-blue-900/40 transition-shadow">
            <Clapperboard className="h-5 w-5 text-white" />
          </div>
          <span className="font-semibold text-lg tracking-tight text-white/90">
            DemoBuilder
          </span>
        </Link>

        {/* New Project Button */}
        <Button
          asChild
          className="w-full justify-start gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-md shadow-blue-900/20 transition-all border-0"
        >
          <Link href="/projects/new">
            <Plus className="h-4 w-4" />
            New Project
          </Link>
        </Button>

        {/* Search (Visual Placeholder for now) */}
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-neutral-500" />
          <Input
            placeholder="Search projects..."
            className="pl-9 bg-white/5 border-white/5 focus-visible:ring-blue-500/50 text-sm h-9 placeholder:text-neutral-600"
            onChange={handleSearch}
          />
        </div>
      </div>

      {/* Section Header - Fixed */}
      <div className="px-3 pb-2 shrink-0">
        <div className="text-xs font-medium text-neutral-500 px-2 py-2 uppercase tracking-wider">
          Recent Projects
        </div>
      </div>

      {/* Scrollable Project List - This is the scrollable area */}
      <div className="flex-1 overflow-y-auto px-3 min-h-0">
        <div className="space-y-1 pb-4">
          {projects.length === 0 ? (
            <div className="text-center py-12 px-4 text-neutral-500 text-sm border border-dashed border-white/5 rounded-lg m-1">
              <LayoutGrid className="h-8 w-8 mx-auto mb-2 opacity-20" />
              <p>No projects yet</p>
            </div>
          ) : (
            projects.map((project) => {
              const isActive = pathname === `/projects/${project.id}`;
              const date = new Date(project.createdAt);

              return (
                <Link
                  key={project.id}
                  href={`/projects/${project.id}`}
                  className={cn(
                    "group flex flex-col gap-1.5 p-3 rounded-xl text-sm transition-all duration-200 border",
                    isActive
                      ? "bg-blue-600/10 border-blue-500/20 shadow-sm"
                      : "border-transparent hover:bg-white/5 hover:border-white/5 text-neutral-400 hover:text-neutral-200"
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={cn(
                        "font-medium truncate leading-tight",
                        isActive
                          ? "text-blue-100"
                          : "text-neutral-300 group-hover:text-white"
                      )}
                    >
                      {project.productDescription.slice(0, 40) ||
                        "Untitled Project"}
                      {project.productDescription.length > 40 ? "..." : ""}
                    </span>
                    {project.status === "COMPLETED" && (
                      <div className="shrink-0 p-1 rounded-full bg-green-500/10">
                        <Video className="h-3 w-3 text-green-400" />
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <div className="flex items-center gap-1.5 opacity-50 group-hover:opacity-70 transition-opacity">
                      <Clock className="h-3 w-3" />
                      {formatDistanceToNow(date, { addSuffix: true })}
                    </div>
                  </div>
                </Link>
              );
            })
          )}
          {(hasMore || isLoading) && (
            <div ref={observerTarget} className="py-2 flex justify-center">
              {isLoading && (
                <Loader2 className="h-4 w-4 animate-spin text-neutral-500" />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

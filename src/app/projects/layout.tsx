import { prisma } from "@/lib/prisma";
import { ProjectSidebar } from "@/components/project-sidebar";
import { BackgroundBeams } from "@/components/ui/background-beams";

export default async function ProjectsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const projectsData = await prisma.project.findMany({
    take: 20,
    orderBy: { createdAt: "desc" },
    select: {
        id: true,
        productDescription: true,
        createdAt: true,
        status: true,
    }
  });

  // Serialize Date objects to strings for Client Component
  const projects = projectsData.map(p => ({
    ...p,
    createdAt: p.createdAt.toISOString()
  }));

  return (
    <div className="flex h-screen w-full bg-[#0B0F17] text-white overflow-hidden relative font-sans antialiased selection:bg-blue-500/30">
       {/* Ambient Background */}
       <div className="fixed inset-0 z-0 pointer-events-none">
           <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] rounded-full bg-blue-600/5 blur-[120px]" />
           <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] rounded-full bg-purple-600/5 blur-[120px]" />
           <BackgroundBeams className="opacity-20" />
       </div>

       {/* Main Layout Grid */}
       <div className="z-10 flex w-full h-full relative">
          <ProjectSidebar projects={projects} />
          
          {/* Main Content Area - Independent Scroll */}
          <main className="flex-1 overflow-y-auto relative scroll-smooth">
             {/* Content Wrapper for centering/constraints */}
             <div className="min-h-full w-full">
                {children}
             </div>
          </main>
       </div>
    </div>
  );
}

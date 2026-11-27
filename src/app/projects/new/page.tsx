import { CreateProjectView } from "@/components/create-project-view";

export default function NewProjectPage() {
  return (
    <div className="min-h-full p-8 lg:p-12 max-w-[1400px] mx-auto">
      <div className="mb-10 space-y-2">
         <h1 className="text-4xl font-bold tracking-tight text-white bg-gradient-to-r from-white via-white to-neutral-500 bg-clip-text text-transparent w-fit">
            New Project
         </h1>
         <p className="text-lg text-neutral-400 max-w-2xl">
            Upload your screen recording and let our AI transform it into a professional demo.
         </p>
      </div>
      <CreateProjectView />
    </div>
  );
}

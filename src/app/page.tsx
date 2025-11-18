import { FileManager } from '@/components/file-manager';

export default function Home() {
  return (
    <div className="bg-background min-h-screen">
      <header className="py-8 sm:py-12">
        <div className="container mx-auto px-4">
          <h1 className="text-4xl md:text-5xl font-bold text-center text-primary font-headline tracking-tight">FileZen</h1>
          <p className="text-center text-muted-foreground mt-3 text-lg">Your simple and elegant file management solution.</p>
        </div>
      </header>
      <main className="container mx-auto px-4 pb-12">
        <FileManager />
      </main>
    </div>
  );
}

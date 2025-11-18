"use client";

import React, { useState, useMemo, useRef } from "react";
import { format } from "date-fns";
import {
  UploadCloud,
  File as FileIcon,
  FileImage,
  FileText,
  FileVideo,
  FileAudio,
  Search,
  MoreVertical,
  Download,
  Trash2,
  ArrowUpDown,
  ChevronUp,
  ChevronDown
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

type FileType = "image" | "document" | "video" | "audio" | "other";

type File = {
  id: string;
  name: string;
  type: FileType;
  size: number;
  modified: Date;
  uploading?: boolean;
  progress?: number;
};

type SortConfig = {
  key: keyof File | null;
  direction: 'ascending' | 'descending';
};

const initialFiles: File[] = [
  { id: '1', name: 'Annual-Report-2023.pdf', type: 'document', size: 1258291, modified: new Date('2023-10-26T14:48:00.000Z') },
  { id: '2', name: 'Company-Logo-Final.png', type: 'image', size: 512345, modified: new Date('2023-10-25T09:15:00.000Z') },
  { id: '3', name: 'Product-Demo.mp4', type: 'video', size: 123456789, modified: new Date('2023-10-24T16:30:00.000Z') },
  { id: '4', name: 'Website-Mockup.fig', type: 'other', size: 3456789, modified: new Date('2023-10-22T11:00:00.000Z') },
  { id: '5', name: 'Ad-Campaign-Jingle.mp3', type: 'audio', size: 876543, modified: new Date('2023-10-20T18:00:00.000Z') },
];

function formatBytes(bytes: number, decimals = 2) {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + " " + sizes[i];
}

const getFileType = (mimeType: string): FileType => {
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  if (
    ["application/pdf", "application/msword", "text/plain", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(mimeType)
  ) {
    return "document";
  }
  return "other";
};

const FileTypeIcon = ({ type }: { type: FileType }) => {
  const className = "w-6 h-6 text-muted-foreground";
  switch (type) {
    case "image": return <FileImage className={className} />;
    case "document": return <FileText className={className} />;
    case "video": return <FileVideo className={className} />;
    case "audio": return <FileAudio className={className} />;
    default: return <FileIcon className={className} />;
  }
};

export function FileManager() {
  const [files, setFiles] = useState<File[]>(initialFiles);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: 'modified', direction: 'descending' });
  const [fileToDelete, setFileToDelete] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    const fileType = getFileType(file.type);
    const newFile: File = {
      id: crypto.randomUUID(),
      name: file.name,
      type: fileType,
      size: file.size,
      modified: new Date(),
      uploading: true,
      progress: 0,
    };

    setFiles(prev => [newFile, ...prev]);

    const interval = setInterval(() => {
      setFiles(prev => prev.map(f => {
        if (f.id === newFile.id) {
          const newProgress = (f.progress ?? 0) + 10;
          if (newProgress >= 100) {
            clearInterval(interval);
            return { ...f, uploading: false, progress: 100 };
          }
          return { ...f, progress: newProgress };
        }
        return f;
      }));
    }, 150);
    
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDelete = (file: File) => {
    setFileToDelete(file);
  };

  const confirmDelete = () => {
    if (fileToDelete) {
      setFiles(files.filter(f => f.id !== fileToDelete.id));
      setFileToDelete(null);
      toast({
        title: "File deleted",
        description: `"${fileToDelete.name}" has been successfully deleted.`,
      });
    }
  };

  const handleDownload = (file: File) => {
    toast({
      title: "Preparing download...",
      description: `Your download for "${file.name}" will start shortly.`,
    });
    // Simulate file download
    const blob = new Blob(["This is a dummy file for " + file.name], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const requestSort = (key: keyof File) => {
    let direction: 'ascending' | 'descending' = 'ascending';
    if (sortConfig.key === key && sortConfig.direction === 'ascending') {
      direction = 'descending';
    }
    setSortConfig({ key, direction });
  };
  
  const sortedAndFilteredFiles = useMemo(() => {
    let sortableFiles = [...files];
    if (searchTerm) {
      sortableFiles = sortableFiles.filter(file => file.name.toLowerCase().includes(searchTerm.toLowerCase()));
    }
    if (sortConfig.key) {
      sortableFiles.sort((a, b) => {
        if (a[sortConfig.key!] < b[sortConfig.key!]) {
          return sortConfig.direction === 'ascending' ? -1 : 1;
        }
        if (a[sortConfig.key!] > b[sortConfig.key!]) {
          return sortConfig.direction === 'ascending' ? 1 : -1;
        }
        return 0;
      });
    }
    return sortableFiles;
  }, [files, searchTerm, sortConfig]);

  const SortableHeader = ({ label, sortKey }: { label: string; sortKey: keyof File }) => (
    <TableHead className="cursor-pointer hover:bg-muted/50" onClick={() => requestSort(sortKey)}>
      <div className="flex items-center gap-2">
        {label}
        {sortConfig.key === sortKey ? (
          sortConfig.direction === 'ascending' ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />
        ) : (
          <ArrowUpDown className="h-4 w-4 opacity-50" />
        )}
      </div>
    </TableHead>
  );
  
  return (
    <Card className="w-full max-w-5xl mx-auto shadow-xl">
      <CardHeader>
        <CardTitle>File Storage</CardTitle>
        <CardDescription>Manage your files with ease. Upload, download, search, and delete.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex flex-col sm:flex-row gap-4 justify-between mb-6">
          <div className="relative flex-grow sm:max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input
              placeholder="Search files..."
              className="pl-10"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <Button onClick={handleUploadClick} className="bg-accent hover:bg-accent/90">
            <UploadCloud className="mr-2 h-5 w-5" />
            Upload File
          </Button>
          <input type="file" ref={fileInputRef} onChange={handleUpload} className="hidden" />
        </div>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <SortableHeader label="Name" sortKey="name" />
                <SortableHeader label="Size" sortKey="size" />
                <SortableHeader label="Last Modified" sortKey="modified" />
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {sortedAndFilteredFiles.length > 0 ? (
                sortedAndFilteredFiles.map((file) => (
                  <TableRow key={file.id} className={cn(file.uploading && "opacity-50")}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-3">
                        <FileTypeIcon type={file.type} />
                        <div className="flex-grow">
                          <span>{file.name}</span>
                          {file.uploading && (
                            <div className="mt-1">
                               <Progress value={file.progress} className="h-1" />
                            </div>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{formatBytes(file.size)}</TableCell>
                    <TableCell>{format(file.modified, "MMM d, yyyy 'at' h:mm a")}</TableCell>
                    <TableCell className="text-right">
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" disabled={file.uploading}>
                            <MoreVertical className="h-5 w-5" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem onClick={() => handleDownload(file)}>
                            <Download className="mr-2 h-4 w-4" />
                            <span>Download</span>
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => handleDelete(file)} className="text-destructive focus:text-destructive focus:bg-destructive/10">
                            <Trash2 className="mr-2 h-4 w-4" />
                            <span>Delete</span>
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </TableCell>
                  </TableRow>
                ))
              ) : (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center">
                    No files found.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>
      <AlertDialog open={!!fileToDelete} onOpenChange={(open) => !open && setFileToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure you want to delete this file?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete "{fileToDelete?.name}".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

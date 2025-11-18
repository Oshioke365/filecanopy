"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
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
import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
  deleteObject,
  getStorage,
} from "firebase/storage";
import {
  collection,
  query,
  where,
  doc,
  serverTimestamp,
} from "firebase/firestore";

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
import {
  useFirestore,
  useAuth,
  useUser,
  initiateAnonymousSignIn,
  useCollection,
  addDocumentNonBlocking,
  deleteDocumentNonBlocking,
  useMemoFirebase,
} from "@/firebase";

type FileType = "image" | "document" | "video" | "audio" | "other";

type File = {
  id: string;
  name: string;
  type: FileType;
  size: number;
  modified: any;
  uploading?: boolean;
  progress?: number;
  storagePath: string;
};

type SortConfig = {
  key: keyof File | null;
  direction: 'ascending' | 'descending';
};

function formatBytes(bytes: number, decimals = 2) {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + " " + sizes[i];
}

const getFileType = (fileNameOrMimeType: string): FileType => {
  const mimeType = fileNameOrMimeType.includes('/') ? fileNameOrMimeType : '';
  const fileExtension = fileNameOrMimeType.split('.').pop()?.toLowerCase() || '';

  if (mimeType.startsWith("image/") || ['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(fileExtension)) return "image";
  if (mimeType.startsWith("video/") || ['mp4', 'webm', 'mov', 'avi'].includes(fileExtension)) return "video";
  if (mimeType.startsWith("audio/") || ['mp3', 'wav', 'ogg'].includes(fileExtension)) return "audio";
  if (
    ["application/pdf", "application/msword", "text/plain", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"].includes(mimeType) ||
    ['pdf', 'doc', 'docx', 'txt', 'md'].includes(fileExtension)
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
  const [uploadingFiles, setUploadingFiles] = useState<File[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [sortConfig, setSortConfig] = useState<SortConfig>({ key: 'modified', direction: 'descending' });
  const [fileToDelete, setFileToDelete] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const firestore = useFirestore();
  const auth = useAuth();
  const { user, isUserLoading } = useUser();

  useEffect(() => {
    if (!user && !isUserLoading) {
      initiateAnonymousSignIn(auth);
    }
  }, [user, isUserLoading, auth]);

  const filesCollectionRef = useMemoFirebase(() => user ? collection(firestore, `users/${user.uid}/files`) : null, [user, firestore]);
  const { data: firestoreFiles, isLoading: filesLoading } = useCollection<File>(filesCollectionRef);

  const files = useMemo(() => {
    const combined = [...uploadingFiles, ...(firestoreFiles || [])];
    const uniqueFiles = Array.from(new Map(combined.map(f => [f.id, f])).values());
    return uniqueFiles.map(f => ({...f, type: getFileType(f.name)}));
  }, [uploadingFiles, firestoreFiles]);

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !user) return;

    const newFileId = crypto.randomUUID();
    const storagePath = `users/${user.uid}/${newFileId}/${file.name}`;
    const storage = getStorage();
    const storageRef = ref(storage, storagePath);

    const uploadTask = uploadBytesResumable(storageRef, file);

    const newFile: File = {
      id: newFileId,
      name: file.name,
      type: getFileType(file.type || file.name),
      size: file.size,
      modified: new Date(),
      storagePath,
      uploading: true,
      progress: 0,
    };

    setUploadingFiles(prev => [newFile, ...prev]);

    uploadTask.on('state_changed',
      (snapshot) => {
        const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
        setUploadingFiles(prev => prev.map(f =>
          f.id === newFileId ? { ...f, progress } : f
        ));
      },
      (error) => {
        console.error("Upload failed:", error);
        toast({
          variant: "destructive",
          title: "Upload failed",
          description: `Could not upload "${file.name}".`,
        });
        setUploadingFiles(prev => prev.filter(f => f.id !== newFileId));
      },
      () => {
        getDownloadURL(uploadTask.snapshot.ref).then(() => {
          const fileMetadata = {
            id: newFileId,
            userId: user.uid,
            fileName: file.name,
            fileSize: file.size,
            contentType: file.type,
            uploadDate: serverTimestamp(),
            storagePath: storagePath,
          };
          
          if(filesCollectionRef) {
            const docRef = doc(filesCollectionRef, newFileId);
            addDocumentNonBlocking(filesCollectionRef, fileMetadata);
          }

          setUploadingFiles(prev => prev.filter(f => f.id !== newFileId));

          toast({
            title: "Upload complete",
            description: `"${file.name}" has been uploaded.`,
          });
        });
      }
    );

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDelete = (file: File) => {
    setFileToDelete(file);
  };

  const confirmDelete = async () => {
    if (fileToDelete && user) {
      const storage = getStorage();
      const fileRef = ref(storage, fileToDelete.storagePath);
      
      try {
        await deleteObject(fileRef);
        const docRef = doc(firestore, `users/${user.uid}/files`, fileToDelete.id);
        deleteDocumentNonBlocking(docRef);

        setFileToDelete(null);
        toast({
          title: "File deleted",
          description: `"${fileToDelete.name}" has been successfully deleted.`,
        });
      } catch (error) {
        console.error("Delete failed:", error);
        toast({
          variant: "destructive",
          title: "Deletion failed",
          description: `Could not delete "${fileToDelete.name}".`,
        });
      }
    }
  };

  const handleDownload = async (file: File) => {
    try {
      const storage = getStorage();
      const url = await getDownloadURL(ref(storage, file.storagePath));
      
      // This will open the file in a new tab, from where the user can download it.
      // For direct download, a more complex setup with server-side help might be needed due to CORS.
      window.open(url, '_blank');
      
      toast({
        title: "Preparing download...",
        description: `Your file "${file.name}" is opening in a new tab.`,
      });

    } catch (error) {
        console.error("Download failed:", error);
        toast({
          variant: "destructive",
          title: "Download failed",
          description: `Could not download "${file.name}".`,
        });
    }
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
        const aVal = a[sortConfig.key!];
        const bVal = b[sortConfig.key!];

        // Handle Firestore Timestamps
        const aComp = aVal?.toDate ? aVal.toDate() : aVal;
        const bComp = bVal?.toDate ? bVal.toDate() : bVal;
        
        if (aComp < bComp) {
          return sortConfig.direction === 'ascending' ? -1 : 1;
        }
        if (aComp > bComp) {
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
          <Button onClick={handleUploadClick} className="bg-accent hover:bg-accent/90" disabled={!user || isUserLoading}>
            <UploadCloud className="mr-2 h-5 w-5" />
            Upload File
          </Button>
          <input type="file" ref={fileInputRef} onChange={handleUpload} className="hidden" disabled={!user || isUserLoading}/>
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
              {(isUserLoading || filesLoading) && (
                <TableRow>
                  <TableCell colSpan={4} className="h-24 text-center">
                    Loading files...
                  </TableCell>
                </TableRow>
              )}
              {!isUserLoading && !filesLoading && sortedAndFilteredFiles.length > 0 ? (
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
                    <TableCell>{file.modified?.toDate ? format(file.modified.toDate(), "MMM d, yyyy 'at' h:mm a") : 'Just now'}</TableCell>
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
                !isUserLoading && !filesLoading && (
                  <TableRow>
                    <TableCell colSpan={4} className="h-24 text-center">
                      No files found.
                    </TableCell>
                  </TableRow>
                )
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

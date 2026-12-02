export interface UploadResult {
  url: string;
  mimeType: string;
  size: number;
}

export async function uploadMediaFile(file: Blob, fileName?: string): Promise<UploadResult> {
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('File size exceeds 20 MB limit.');
  }

  const dataBase64 = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });

  const response = await fetch('/api/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: fileName || 'media',
      mimeType: file.type || 'application/octet-stream',
      dataBase64,
    }),
  });

  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || 'Media upload failed.');
  }

  return (await response.json()) as UploadResult;
}

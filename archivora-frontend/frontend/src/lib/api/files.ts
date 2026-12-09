import { apiClient } from './client';
import { contentApi, mapAttachment } from './content';
import type { Attachment, DownloadUrlResponse } from '@/types';

interface BackendDownloadLink {
  file_id: string;
  url: string;
  expires_at: string;
  filename: string | null;
  content_type: string;
  size_bytes: number;
}

export const filesApi = {
  async listPostAttachments(postId: string): Promise<Attachment[]> {
    const post = await contentApi.getPost(postId);
    return post.attachments ?? [];
  },

  async getAttachmentDownloadUrl(fileId: string): Promise<DownloadUrlResponse> {
    const { data } = await apiClient.get<BackendDownloadLink>(`/files/${fileId}/link`, {
      params: { download: true },
    });
    return {
      id: data.file_id,
      attachment_number: data.file_id.slice(0, 8).toUpperCase(),
      original_filename: data.filename ?? 'download',
      download_url: data.url,
      expires_at: data.expires_at,
      content_type: data.content_type,
      file_size_bytes: data.size_bytes,
    };
  },

  async uploadPostAttachments(postId: string, files: File[]): Promise<Attachment[]> {
    const uploaded: Attachment[] = [];
    for (const file of files) {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await apiClient.post<{
        attachment: Parameters<typeof mapAttachment>[0];
      }>(`/content/${postId}/attachments`, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 60_000,
      });
      if (data.attachment) {
        uploaded.push(mapAttachment(data.attachment));
      }
    }
    return uploaded;
  },
};

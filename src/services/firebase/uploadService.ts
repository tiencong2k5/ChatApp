import { cloudinaryConfig } from '../../config/cloudinary';

interface CloudinaryUploadResponse {
  secure_url?: string;
  error?: { message?: string };
}

export const uploadChatImage = async (
  uri: string,
  fileName = `chat-${Date.now()}.jpg`,
  mimeType = 'image/jpeg',
): Promise<string> => {
  const { cloudName, uploadPreset } = cloudinaryConfig;
  if (
    !cloudName ||
    !uploadPreset ||
    cloudName.startsWith('YOUR_') ||
    uploadPreset.startsWith('YOUR_')
  ) {
    throw new Error('Cấu hình cloudName và unsigned upload preset trong src/config/cloudinary.ts trước khi tải ảnh.');
  }

  const body = new FormData();
  body.append('file', { uri, name: fileName, type: mimeType });
  body.append('upload_preset', uploadPreset);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    { method: 'POST', body },
  );
  const result = await response.json() as CloudinaryUploadResponse;
  if (!response.ok || !result.secure_url) {
    throw new Error(result.error?.message || 'Cloudinary không trả về URL ảnh.');
  }

  return result.secure_url;
};

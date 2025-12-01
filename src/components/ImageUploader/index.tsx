import { Upload, message } from 'antd';
import { InboxOutlined } from '@ant-design/icons';
import type { UploadProps } from 'antd';

const { Dragger } = Upload;

interface ImageUploaderProps {
  onImageLoad: (file: File, imageUrl: string, width: number, height: number) => void;
  disabled?: boolean;
}

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif', 'image/bmp'];
const MAX_SIZE = 20 * 1024 * 1024; // 20MB

export default function ImageUploader({ onImageLoad, disabled }: ImageUploaderProps) {
  const uploadProps: UploadProps = {
    name: 'file',
    multiple: false,
    accept: ACCEPTED_TYPES.join(','),
    showUploadList: false,
    disabled,
    beforeUpload: (file) => {
      // Validate file type
      if (!ACCEPTED_TYPES.includes(file.type)) {
        message.error('Please upload a valid image file (PNG, JPG, WebP, GIF, BMP)');
        return Upload.LIST_IGNORE;
      }

      // Validate file size
      if (file.size > MAX_SIZE) {
        message.error('Image size must be less than 20MB');
        return Upload.LIST_IGNORE;
      }

      // Read the image
      const reader = new FileReader();
      reader.onload = (e) => {
        const imageUrl = e.target?.result as string;
        const img = new Image();
        img.onload = () => {
          onImageLoad(file, imageUrl, img.width, img.height);
        };
        img.onerror = () => {
          message.error('Failed to load image');
        };
        img.src = imageUrl;
      };
      reader.readAsDataURL(file);

      return false; // Prevent auto upload
    },
  };

  return (
    <Dragger {...uploadProps} className="bg-white">
      <p className="ant-upload-drag-icon">
        <InboxOutlined className="text-4xl text-blue-500" />
      </p>
      <p className="ant-upload-text text-base">
        Click or drag image to upload
      </p>
      <p className="ant-upload-hint text-gray-500">
        Supports PNG, JPG, WebP, GIF, BMP (max 20MB)
      </p>
    </Dragger>
  );
}

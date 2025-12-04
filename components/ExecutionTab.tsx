
import React, { useState, useRef } from 'react';
import { JobPart, JobPartStatus, Settings, SplitMode } from '../types';
import { CloudUpload, FileText, XCircle, Play, Pause, AlertCircle } from 'lucide-react';

interface ExecutionTabProps {
  onStart: (text: string, fileName: string) => void;
  onCancel: () => void;
  jobParts: JobPart[];
  isProcessing: boolean;
  overallStatus: string;
  settings: Settings;
}

const getStatusPill = (status: JobPartStatus) => {
  switch (status) {
    case JobPartStatus.Pending:
      return <span className="px-2 py-1 text-xs font-medium rounded-full bg-gray-200 text-gray-700 dark:bg-gray-600 dark:text-gray-200">Pending</span>;
    case JobPartStatus.Processing:
      return <span className="px-2 py-1 text-xs font-medium rounded-full bg-blue-200 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300 animate-pulse">Processing</span>;
    case JobPartStatus.Done:
      return <span className="px-2 py-1 text-xs font-medium rounded-full bg-green-200 text-green-800 dark:bg-green-900/50 dark:text-green-300">Done</span>;
    case JobPartStatus.Failed:
      return <span className="px-2 py-1 text-xs font-medium rounded-full bg-red-200 text-red-800 dark:bg-red-900/50 dark:text-red-300">Failed</span>;
    case JobPartStatus.Cancelled:
        return <span className="px-2 py-1 text-xs font-medium rounded-full bg-yellow-200 text-yellow-800 dark:bg-yellow-900/50 dark:text-yellow-300">Cancelled</span>;
    default:
      return null;
  }
};

const ErrorMessage: React.FC<{ message?: string }> = ({ message }) => {
  if (!message) return null;

  const lowerCaseMessage = message.toLowerCase();

  let friendlyMessage = message;
  let link: { href: string; text: string } | null = null;

  if (lowerCaseMessage.includes("invalid api key")) {
    friendlyMessage = "Lỗi API Key: Vui lòng kiểm tra lại API Key trong tab Cài đặt.";
  } else if (lowerCaseMessage.includes("max_tokens") || lowerCaseMessage.includes("too long")) {
    friendlyMessage = "Văn bản quá dài: Phần này vượt quá giới hạn của model. Hãy thử giảm 'Số lượng từ' trong Cài đặt.";
  } else if (lowerCaseMessage.includes("safety") || lowerCaseMessage.includes("harmful content")) {
    friendlyMessage = "Nội dung bị chặn: Văn bản bị gắn cờ vì lý do an toàn.";
    link = { href: "https://ai.google.dev/docs/safety-settings", text: "Tìm hiểu thêm về cài đặt an toàn" };
  } else if (lowerCaseMessage.includes("recitation")) {
    friendlyMessage = "Bị chặn do trích dẫn: Yêu cầu bị chặn để tránh vi phạm bản quyền.";
  } else if (lowerCaseMessage.includes("unspecified api error")) {
     friendlyMessage = "Lỗi không xác định: Có thể do ký tự không được hỗ trợ hoặc sự cố tạm thời. Tác vụ đã tự động thử lại.";
  }

  return (
    <div className="text-xs text-red-500 dark:text-red-400 mt-1 flex items-start">
      <AlertCircle size={14} className="mr-1.5 flex-shrink-0 mt-0.5" />
      <div className="flex flex-col">
          <span>{friendlyMessage}</span>
          {link && (
            <a href={link.href} target="_blank" rel="noopener noreferrer" className="underline hover:text-red-300">
              {link.text}
            </a>
          )}
      </div>
    </div>
  );
};


const ExecutionTab: React.FC<ExecutionTabProps> = ({ onStart, onCancel, jobParts, isProcessing, overallStatus, settings }) => {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [textContent, setTextContent] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);

      const reader = new FileReader();
      reader.onload = (event) => {
        const fileContent = event.target?.result as string;
        setTextContent(fileContent ?? '');
      };
      reader.readAsText(file);
    }
  };

  const handleTextChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setTextContent(e.target.value);
  };

  const handleStartClick = () => {
    if (textContent) {
      const fileName = selectedFile ? selectedFile.name.replace(/\.[^/.]+$/, "") : 'manual_input';
      onStart(textContent, fileName);
    }
  };

  const handleFileSelectClick = () => {
    fileInputRef.current?.click();
  };
  
  const handleClearFile = () => {
    setSelectedFile(null);
    setTextContent('');
    if(fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const wordCount = textContent.trim() === '' ? 0 : textContent.trim().split(/\s+/).length;
  let remainingWords = 0;
  if (settings.splitMode === SplitMode.ByWords && settings.wordQuota > 0) {
      if (wordCount === 0) {
          remainingWords = settings.wordQuota;
      } else {
          const wordsInCurrentPart = ((wordCount - 1) % settings.wordQuota) + 1;
          remainingWords = settings.wordQuota - wordsInCurrentPart;
      }
  }

  return (
    <div className="flex flex-col h-full">
      <div className="mb-4 pb-4 border-b border-gray-200 dark:border-gray-700">
        <div className="mb-4">
          <input
            type="file"
            accept=".txt"
            onChange={handleFileChange}
            ref={fileInputRef}
            className="hidden"
          />
          <button
            onClick={handleFileSelectClick}
            disabled={isProcessing}
            className="w-full flex items-center justify-center px-4 py-2 border-2 border-dashed border-gray-300 dark:border-gray-600 rounded-md text-gray-500 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            <CloudUpload className="mr-2 h-5 w-5" />
            <span>Chọn file .txt (hoặc dán văn bản vào ô bên dưới)</span>
          </button>
          {selectedFile && (
            <div className="mt-2 p-2 bg-gray-100 dark:bg-gray-700 rounded-md flex justify-between items-center text-sm">
              <div className="flex items-center">
                <FileText className="h-4 w-4 mr-2 text-gray-500" />
                <span>{selectedFile.name}</span>
              </div>
              {!isProcessing && (
                <button onClick={handleClearFile} className="text-gray-500 hover:text-red-500">
                  <XCircle className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="mb-2">
            <label htmlFor="textContent" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                Nội dung văn bản
            </label>
            <textarea
                id="textContent"
                name="textContent"
                rows={8}
                className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                placeholder="Dán văn bản vào đây hoặc chọn một file .txt từ nút trên."
                value={textContent}
                onChange={handleTextChange}
                disabled={isProcessing}
            />
        </div>
        
        {settings.splitMode === SplitMode.ByWords && (
           <div className="text-right text-sm text-gray-500 dark:text-gray-400 mb-4 px-1">
             <span>Tổng số từ: {wordCount}</span>
             <span className="mx-2" aria-hidden="true">|</span>
             <span>Từ còn lại trong phần này: {remainingWords}/{settings.wordQuota}</span>
           </div>
        )}

        <div className="flex items-center space-x-4">
            <button
                onClick={handleStartClick}
                disabled={!textContent || isProcessing}
                className="flex-1 px-6 py-2 bg-green-600 text-white font-semibold rounded-md hover:bg-green-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center"
            >
                <Play className="mr-2 h-5 w-5" />
                Thực thi
            </button>
            <button
                onClick={onCancel}
                disabled={!isProcessing}
                className="flex-1 px-6 py-2 bg-red-600 text-white font-semibold rounded-md hover:bg-red-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center justify-center"
            >
                <Pause className="mr-2 h-5 w-5" />
                Hủy
            </button>
        </div>
      </div>

      <div className="flex-grow overflow-y-auto bg-gray-50 dark:bg-gray-900/50 rounded-lg p-4">
        <h3 className="text-lg font-semibold mb-2">Tiến trình</h3>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">{overallStatus || 'Chưa có tác vụ nào.'}</p>
        
        {jobParts.length > 0 && (
          <div className="space-y-2">
            {jobParts.map(part => (
              <div key={part.id} className="p-3 bg-white dark:bg-gray-700 rounded-md shadow-sm border border-gray-200 dark:border-gray-600 flex justify-between items-center">
                <div>
                  <span className="font-mono font-semibold">Phần {part.id.toString().padStart(3, '0')}</span>
                  <span className="text-sm text-gray-500 dark:text-gray-400 ml-4">{part.wordCount} từ</span>
                  <ErrorMessage message={part.errorMessage} />
                </div>
                {getStatusPill(part.status)}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ExecutionTab;

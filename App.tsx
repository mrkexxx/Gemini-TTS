
import React, { useState, useCallback, useRef } from 'react';
import SettingsTab from './components/SettingsTab';
import ExecutionTab from './components/ExecutionTab';
import { useLocalStorage } from './hooks/useLocalStorage';
import { Settings, JobPart, JobPartStatus } from './types';
import { DEFAULT_SETTINGS } from './constants';
import { processBatch } from './services/batchProcessor';

type Tab = 'execute' | 'settings';

const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<Tab>('execute');
  const [settings, setSettings] = useLocalStorage<Settings>('gemini-tts-settings', DEFAULT_SETTINGS);
  
  const [jobParts, setJobParts] = useState<JobPart[]>([]);
  const [isProcessing, setIsProcessing] = useState<boolean>(false);
  const [overallStatus, setOverallStatus] = useState<string>('');
  const abortControllerRef = useRef<AbortController | null>(null);

  const handleStartProcessing = useCallback(async (text: string, fileName: string) => {
    if (!settings.apiKey) {
      alert("Vui lòng nhập API Key trong tab Cài đặt.");
      setActiveTab('settings');
      return;
    }
    
    setIsProcessing(true);
    setOverallStatus('Bắt đầu xử lý...');
    abortControllerRef.current = new AbortController();

    await processBatch({
      text,
      fileName,
      settings,
      setJobParts,
      setOverallStatus,
      signal: abortControllerRef.current.signal,
    });

    setIsProcessing(false);
    if (abortControllerRef.current.signal.aborted) {
        setOverallStatus('Quá trình đã bị hủy.');
    } else {
        setOverallStatus('Hoàn tất xử lý! File zip đã được tải xuống.');
    }
  }, [settings]);

  const handleCancelProcessing = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      setJobParts(prev => prev.map(p => 
        p.status === JobPartStatus.Processing || p.status === JobPartStatus.Pending
        ? { ...p, status: JobPartStatus.Cancelled }
        : p
      ));
    }
  }, []);

  const TabButton: React.FC<{ tabId: Tab; label: string }> = ({ tabId, label }) => (
    <button
      onClick={() => setActiveTab(tabId)}
      className={`px-4 py-2 text-sm font-medium rounded-t-lg transition-colors duration-200 ${
        activeTab === tabId
          ? 'bg-white dark:bg-gray-800 border-b-2 border-blue-500 text-blue-600 dark:text-blue-400'
          : 'text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="min-h-screen container mx-auto p-4 flex flex-col font-sans">
      <header className="mb-4">
        <h1 className="text-2xl font-bold text-gray-800 dark:text-gray-200">Gemini TTS – Chuyển văn bản thành giọng nói</h1>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-2">
          Được viết bởi Admin Tấn Văn - Admin nhóm <a href="https://zalo.me/g/tdhnzw234" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Cộng Đồng Youtube Tấn Văn</a>. Fb cá nhân: <a href="https://www.facebook.com/lvtan27" target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">Lưu Tấn Văn</a>
        </p>
      </header>

      <div className="flex border-b border-gray-200 dark:border-gray-700">
        <TabButton tabId="execute" label="Thực thi" />
        <TabButton tabId="settings" label="Cài đặt" />
      </div>

      <main className="flex-grow bg-white dark:bg-gray-800 shadow-md rounded-b-lg p-6">
        {activeTab === 'execute' && (
          <ExecutionTab
            settings={settings}
            onStart={handleStartProcessing}
            onCancel={handleCancelProcessing}
            jobParts={jobParts}
            isProcessing={isProcessing}
            overallStatus={overallStatus}
          />
        )}
        {activeTab === 'settings' && (
          <SettingsTab settings={settings} onSettingsChange={setSettings} />
        )}
      </main>

       <footer className="text-center mt-6 text-xs text-gray-400">
          <p>Lưu ý: Ứng dụng này chạy hoàn toàn trong trình duyệt của bạn. API Key của bạn không được gửi đi bất cứ đâu ngoài máy chủ của Google.</p>
          <p>Do hạn chế của trình duyệt, không thể chọn thư mục lưu trực tiếp. Thay vào đó, tất cả các file sẽ được nén thành một file .zip để bạn tải xuống khi hoàn tất.</p>
        </footer>
    </div>
  );
};

export default App;

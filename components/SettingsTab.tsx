
import React, { useState } from 'react';
import { Settings, SplitMode } from '../types';
import { VOICE_OPTIONS, MODEL_OPTIONS, LANG_HINT_OPTIONS, DEFAULT_SETTINGS } from '../constants';
import { XCircle } from 'lucide-react';

interface SettingsTabProps {
  settings: Settings;
  onSettingsChange: (newSettings: Settings) => void;
}

// FIX: Create a type for settings keys that have a string or number value.
// This prevents passing keys for boolean or array values to render helpers,
// which would cause a type error on the `value` prop of an input or select.
type ValueSettingKey = keyof Omit<Settings, 'stylePresets' | 'autoMerge' | 'makePartsTxt'>;

const SettingsTab: React.FC<SettingsTabProps> = ({ settings, onSettingsChange }) => {
  const [localSettings, setLocalSettings] = useState<Settings>(() => {
    const mergedSettings = { ...DEFAULT_SETTINGS, ...settings };
    if (!mergedSettings.stylePresets || mergedSettings.stylePresets.length === 0) {
        mergedSettings.stylePresets = [mergedSettings.style || DEFAULT_SETTINGS.style];
    }
    if (!mergedSettings.stylePresets.includes(mergedSettings.style)) {
        mergedSettings.stylePresets.push(mergedSettings.style);
    }
    return mergedSettings;
  });

  const [showNotification, setShowNotification] = useState<boolean>(false);
  const [customVoice, setCustomVoice] = useState<string>(
    VOICE_OPTIONS.includes(settings.voice) ? '' : settings.voice
  );
  const [newStyleText, setNewStyleText] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    
    let processedValue: string | number | boolean = value;

    if (type === 'checkbox') {
      processedValue = (e.target as HTMLInputElement).checked;
    } else if (type === 'number' || type === 'range') {
      processedValue = parseFloat(value);
    }

    if (name === 'voice' && value === 'custom') {
      // Don't update localSettings yet, wait for custom input
    } else if (name === 'customVoice') {
      setCustomVoice(value);
      setLocalSettings(prev => ({ ...prev, voice: value }));
    } else {
      setLocalSettings(prev => ({ ...prev, [name]: processedValue }));
    }
  };

  const handleSave = () => {
    onSettingsChange(localSettings);
    setShowNotification(true);
    setTimeout(() => setShowNotification(false), 3000);
  };

  const handleAddNewStyle = () => {
    if (newStyleText.trim() === '') return;
    const newPresets = [...localSettings.stylePresets, newStyleText.trim()];
    setLocalSettings(prev => ({
        ...prev,
        stylePresets: newPresets,
        style: newStyleText.trim() // Automatically select the new style
    }));
    setNewStyleText('');
  };

  const handleDeleteStyle = (indexToDelete: number) => {
    if (localSettings.stylePresets.length <= 1) {
        alert("Bạn phải có ít nhất một phong cách.");
        return;
    }
    
    const styleToDelete = localSettings.stylePresets[indexToDelete];
    const newPresets = localSettings.stylePresets.filter((_, index) => index !== indexToDelete);
    
    let newActiveStyle = localSettings.style;
    if (styleToDelete === localSettings.style) {
        newActiveStyle = newPresets[0]; // Default to the first one
    }

    setLocalSettings(prev => ({
        ...prev,
        stylePresets: newPresets,
        style: newActiveStyle
    }));
  };

  const isCustomVoiceSelected = !VOICE_OPTIONS.includes(localSettings.voice);

  const renderInput = (id: ValueSettingKey, label: string, type: string = 'text', options: { [key: string]: any } = {}) => (
    <div className="mb-4">
      <label htmlFor={id} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{label}</label>
      <input
        type={type}
        id={id}
        name={id}
        value={String(localSettings[id])}
        onChange={handleChange}
        className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
        {...options}
      />
    </div>
  );

  const renderSelect = (id: ValueSettingKey, label: string, items: string[]) => (
    <div className="mb-4">
      <label htmlFor={id} className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">{label}</label>
      <select
        id={id}
        name={id}
        value={localSettings[id]}
        onChange={handleChange}
        className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
      >
        {items.map(item => <option key={item} value={item}>{item}</option>)}
      </select>
    </div>
  );

  return (
    <div className="space-y-6 max-w-2xl mx-auto">
      <div className="mb-4">
        <label htmlFor="apiKey" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">API Key</label>
        <input
            type="password"
            id="apiKey"
            name="apiKey"
            value={localSettings.apiKey}
            onChange={handleChange}
            placeholder="Enter Gemini API Key..."
            className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
        />
      </div>

      <div className="mb-4">
        <label htmlFor="splitMode" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Chế độ chia phần</label>
        <select
          id="splitMode"
          name="splitMode"
          value={localSettings.splitMode}
          onChange={handleChange}
          className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
        >
          <option value={SplitMode.ByWords}>Theo số từ</option>
          <option value={SplitMode.ByDelimiter}>Theo chuỗi tách</option>
        </select>
      </div>

      {localSettings.splitMode === SplitMode.ByWords && (
        renderInput('wordQuota', 'Số lượng từ (Theo số từ)', 'number', { min: 50, max: 2000 })
      )}

      {localSettings.splitMode === SplitMode.ByDelimiter && (
        renderInput('delimiter', 'Chuỗi tách (Theo chuỗi tách)', 'text', { placeholder: "Nhập chuỗi tách, ví dụ: ***" })
      )}
      
      <div className="mb-4">
        <label htmlFor="concurrentJobs" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Số luồng xử lý đồng thời</label>
        <div className="flex items-center space-x-4">
            <input
                type="range"
                id="concurrentJobs"
                name="concurrentJobs"
                min="1"
                max="20"
                step="1"
                value={localSettings.concurrentJobs}
                onChange={handleChange}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700"
            />
            <span className="font-semibold text-gray-700 dark:text-gray-300 w-8 text-center bg-gray-100 dark:bg-gray-800 py-1 px-2 rounded-md">{localSettings.concurrentJobs}</span>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">Lưu ý: Giảm số luồng nếu bạn gặp nhiều lỗi. Tăng số luồng có thể tăng tốc độ xử lý nhưng cũng có thể gây ra lỗi do giới hạn của API.</p>
      </div>

      <div className="mb-4">
        <label htmlFor="requestDelay" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Độ trễ giữa các yêu cầu (ms)</label>
        <div className="flex items-center space-x-4">
            <input
                type="range"
                id="requestDelay"
                name="requestDelay"
                min="0"
                max="2000"
                step="50"
                value={localSettings.requestDelay}
                onChange={handleChange}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700"
            />
            <span className="font-semibold text-gray-700 dark:text-gray-300 w-12 text-center bg-gray-100 dark:bg-gray-800 py-1 px-2 rounded-md">{localSettings.requestDelay}</span>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">Thêm một khoảng trễ nhỏ giữa mỗi yêu cầu API. Tăng giá trị này nếu bạn gặp lỗi liên quan đến giới hạn tần suất (rate limit errors).</p>
      </div>

      <div className="mb-4">
        <label htmlFor="voice" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Giọng voice</label>
        <select
          id="voice"
          name="voice"
          value={isCustomVoiceSelected ? 'custom' : localSettings.voice}
          onChange={handleChange}
          className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
        >
          {VOICE_OPTIONS.map(v => <option key={v} value={v}>{v}</option>)}
          <option value="custom">Custom...</option>
        </select>
        {isCustomVoiceSelected && (
            <input
                type="text"
                name="customVoice"
                value={customVoice}
                onChange={handleChange}
                placeholder="Nhập tên giọng custom"
                className="mt-2 w-full px-3 py-2 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
            />
        )}
      </div>

      {renderSelect('model', 'Model', MODEL_OPTIONS)}
      {renderInput('speed', 'Tốc độ đọc (x)', 'number', { min: 0.5, max: 2.0, step: 0.05 })}
      
      <div className="mb-4">
        <label htmlFor="pitch" className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Cao độ (Pitch)</label>
        <div className="flex items-center space-x-4">
            <input
                type="range"
                id="pitch"
                name="pitch"
                min="-10"
                max="10"
                step="1"
                value={localSettings.pitch ?? 0}
                onChange={handleChange}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer dark:bg-gray-700"
            />
            <span className="font-semibold text-gray-700 dark:text-gray-300 w-12 text-center bg-gray-100 dark:bg-gray-800 py-1 px-2 rounded-md">{localSettings.pitch ?? 0}</span>
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400 mt-2">Điều chỉnh cao độ giọng đọc (-10 đến 10). Mặc định là 0.</p>
      </div>

      {renderSelect('langHint', 'Ngôn ngữ', LANG_HINT_OPTIONS)}

      <div className="mb-4">
        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Quản lý Phong cách</label>
        <div className="space-y-2 p-3 border border-gray-300 dark:border-gray-600 rounded-md bg-gray-50 dark:bg-gray-900/50">
          {localSettings.stylePresets.map((preset, index) => (
            <div key={index} className="flex items-center justify-between p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-700/50">
              <p className={`flex-grow text-sm mr-4 ${preset === localSettings.style ? 'font-semibold text-blue-600 dark:text-blue-400' : 'text-gray-600 dark:text-gray-300'}`}>
                {preset}
              </p>
              <div className="flex items-center space-x-2 flex-shrink-0">
                <button 
                  onClick={() => setLocalSettings(prev => ({...prev, style: preset}))} 
                  disabled={preset === localSettings.style}
                  className={`px-3 py-1 text-xs rounded transition-colors ${preset === localSettings.style ? 'bg-blue-600 text-white cursor-default' : 'bg-gray-200 dark:bg-gray-600 text-gray-700 dark:text-gray-200 hover:bg-gray-300 dark:hover:bg-gray-500'}`}
                >
                  {preset === localSettings.style ? 'Đã chọn' : 'Chọn'}
                </button>
                <button 
                  onClick={() => handleDeleteStyle(index)}
                  disabled={localSettings.stylePresets.length <= 1}
                  className="p-1 text-gray-400 hover:text-red-500 disabled:opacity-50 disabled:cursor-not-allowed"
                  title="Xóa phong cách"
                >
                  <XCircle size={18} />
                </button>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-3">
          <textarea
              placeholder="Nhập phong cách mới và nhấn 'Thêm mới'..."
              value={newStyleText}
              onChange={(e) => setNewStyleText(e.target.value)}
              rows={2}
              className="w-full px-3 py-2 bg-gray-50 dark:bg-gray-700 border border-gray-300 dark:border-gray-600 rounded-md shadow-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
          />
          <button onClick={handleAddNewStyle} className="mt-2 px-4 py-2 bg-gray-600 text-white text-sm font-semibold rounded-md hover:bg-gray-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 transition-colors duration-200">
            Thêm mới
          </button>
        </div>
      </div>

      <div className="flex items-center space-x-4">
        <label className="flex items-center space-x-2">
          <input type="checkbox" name="autoMerge" checked={localSettings.autoMerge} onChange={handleChange} className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
          <span>Tự động gộp file</span>
        </label>
        <label className="flex items-center space-x-2">
          <input type="checkbox" name="makePartsTxt" checked={localSettings.makePartsTxt} onChange={handleChange} className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
          <span>Tạo parts.txt (Phần 1..N)</span>
        </label>
      </div>

      <div className="flex items-center space-x-4">
        <button onClick={handleSave} className="px-6 py-2 bg-blue-600 text-white font-semibold rounded-md hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors duration-200">
          Lưu cài đặt
        </button>
        {showNotification && (
          <span className="text-green-600 dark:text-green-400 text-sm">Đã lưu!</span>
        )}
      </div>
    </div>
  );
};

export default SettingsTab;

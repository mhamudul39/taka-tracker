import React from 'react';
import { Home, PieChart, PlusCircle, Target, History, Moon, Sun, Download, FileText, Cloud, CloudOff, LogOut } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface LayoutProps {
  children: React.ReactNode;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isDarkMode: boolean;
  toggleDarkMode: () => void;
  onExportCSV?: () => void;
  onExportPDF?: () => void;
  user?: any;
  isSyncing?: boolean;
  onLogin?: () => void;
  onLogout?: () => void;
}

export default function Layout({ 
  children, 
  activeTab, 
  setActiveTab, 
  isDarkMode, 
  toggleDarkMode,
  onExportCSV,
  onExportPDF,
  user,
  isSyncing = false,
  onLogin,
  onLogout
}: LayoutProps) {
  const tabs = [
    { id: 'home', label: 'হোম', icon: Home },
    { id: 'reports', label: 'রিপোর্ট', icon: PieChart },
    { id: 'add', label: 'লেনদেন', icon: PlusCircle, isCenter: true },
    { id: 'budget', label: 'বাজেট', icon: Target },
    { id: 'history', label: 'ইতিহাস', icon: History },
  ];

  return (
    <div className={`flex flex-col min-h-screen pb-24 w-full md:max-w-[450px] mx-auto shadow-xl relative overflow-hidden transition-colors duration-300 ${isDarkMode ? 'bg-slate-950 text-white' : 'bg-gray-50 text-slate-900'}`}>
      <header className={`p-6 rounded-b-[2.5rem] shadow-lg transition-colors duration-300 ${isDarkMode ? 'bg-slate-900 border-b border-white/10 text-white' : 'bg-primary text-white'}`}>
        <div className="flex justify-between items-center">
          <div className="flex flex-col">
            <h1 className="text-2xl font-bold tracking-tight">টাকা-ট্র্যাকার</h1>
            <p className={`text-[10px] font-medium uppercase tracking-widest opacity-70 ${isDarkMode ? 'text-primary' : 'text-white'}`}>
              Financial Assistant
            </p>
          </div>
          <div className="flex items-center gap-2">
            {activeTab === 'home' && (
              <div className="flex items-center gap-1.5">
                {onExportCSV && (
                  <button 
                    onClick={onExportCSV}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all active:scale-90 ${isDarkMode ? 'bg-slate-800 text-primary' : 'bg-white/20 text-white'}`}
                    title="CSV এক্সপোর্ট"
                  >
                    <Download size={18} />
                  </button>
                )}
                {onExportPDF && (
                  <button 
                    onClick={onExportPDF}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all active:scale-90 ${isDarkMode ? 'bg-slate-800 text-primary' : 'bg-white/20 text-white'}`}
                    title="PDF এক্সপোর্ট"
                  >
                    <FileText size={18} />
                  </button>
                )}
              </div>
            )}
            
            <button 
              onClick={toggleDarkMode}
              className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all active:scale-90 ${isDarkMode ? 'bg-slate-800 text-yellow-400' : 'bg-white/20 text-white'}`}
              title={isDarkMode ? "লাইট মোড" : "ডার্ক মোড"}
            >
              {isDarkMode ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            {/* Online Auth integration */}
            {user ? (
              <div className="flex items-center gap-1.5 ml-1">
                {user.photoURL ? (
                  <img 
                    src={user.photoURL} 
                    alt={user.displayName || 'User'} 
                    className="w-9 h-9 rounded-xl border border-white/30 object-cover"
                    referrerPolicy="no-referrer"
                    title={user.displayName || user.email}
                  />
                ) : (
                  <div className={`w-9 h-9 rounded-xl flex items-center justify-center text-xs font-bold border ${isDarkMode ? 'bg-slate-850 text-white border-white/25' : 'bg-white/30 text-white border-white/40'}`}>
                    {(user.displayName || user.email || 'U').slice(0, 1).toUpperCase()}
                  </div>
                )}
                <button
                  onClick={onLogout}
                  className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all active:scale-90 text-red-100 ${isDarkMode ? 'bg-slate-800 hover:text-red-400' : 'bg-white/20 hover:bg-white/35'}`}
                  title="লগ আউট"
                >
                  <LogOut size={18} />
                </button>
              </div>
            ) : (
              <button
                onClick={onLogin}
                disabled={isSyncing}
                className={`ml-1 px-2.5 h-9 rounded-xl flex items-center gap-1.5 text-xs font-bold transition-all active:scale-95 ${
                  isSyncing 
                    ? 'opacity-60 cursor-not-allowed bg-white/15' 
                    : isDarkMode 
                      ? 'bg-primary text-white hover:bg-primary-hover shadow-sm' 
                      : 'bg-white text-primary hover:bg-gray-100 shadow-sm'
                }`}
                title="Google দিয়ে লগইন ও সিঙ্ক করুন"
              >
                <Cloud size={16} className={isSyncing ? 'animate-bounce' : ''} />
                <span>অনলাইন</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 p-4 overflow-y-auto no-scrollbar">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </main>

      <nav className={`fixed bottom-0 left-1/2 -translate-x-1/2 w-full md:max-w-[450px] border-t px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+12px)] flex justify-between items-center z-50 rounded-t-[2rem] shadow-[0_-8px_30px_rgba(0,0,0,0.08)] transition-colors duration-300 ${isDarkMode ? 'bg-slate-900 border-white/5' : 'bg-white border-gray-100'}`}>
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;

          if (tab.isCenter) {
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className="relative -top-10 bg-primary p-5 rounded-full shadow-[0_8px_25px_rgba(0,112,74,0.4)] text-white active:scale-90 transition-transform"
              >
                <Icon size={30} />
              </button>
            );
          }

          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-col items-center gap-1 transition-all duration-300 ${
                isActive 
                  ? (isDarkMode ? 'text-primary' : 'text-primary') 
                  : (isDarkMode ? 'text-slate-500' : 'text-gray-400')
              }`}
            >
              <div className={`p-2 rounded-xl transition-colors ${isActive ? (isDarkMode ? 'bg-primary/10' : 'bg-primary/5') : ''}`}>
                <Icon size={22} />
              </div>
              <span className="text-[10px] font-bold uppercase tracking-tighter">{tab.label}</span>
              {isActive && (
                <motion.div
                  layoutId="activeTab"
                  className="w-1.5 h-1.5 bg-primary rounded-full mt-0.5"
                />
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

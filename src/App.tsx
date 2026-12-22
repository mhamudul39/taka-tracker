import React, { useState, useMemo, useEffect } from 'react';
import { 
  Plus, 
  TrendingUp, 
  TrendingDown, 
  AlertCircle, 
  CheckCircle2, 
  X, 
  ChevronRight,
  ChevronLeft,
  Sparkles,
  Pencil,
  Search,
  Filter,
  Trash2,
  Target,
  ArrowUpRight,
  ArrowDownRight,
  Calendar,
  FileText,
  Mail,
  Download as DownloadIcon
} from 'lucide-react';
import { 
  PieChart as RePieChart, 
  Pie, 
  Cell, 
  ResponsiveContainer, 
  Tooltip as ReTooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Legend
} from 'recharts';
import { motion, AnimatePresence } from 'motion/react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { collection, doc, setDoc, deleteDoc, onSnapshot, writeBatch } from 'firebase/firestore';
import { auth, db, googleProvider, OperationType, handleFirestoreError } from './services/firebase';
import Layout from './components/Layout';
import { useLocalStorage } from './hooks/useLocalStorage';
import { 
  Transaction, 
  Budget, 
  SavingsGoal,
  CATEGORIES, 
  INCOME_CATEGORIES, 
  formatCurrency, 
  formatBanglaNumber 
} from './types';
import { getSpendingAdvice } from './services/aiService';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import html2canvas from 'html2canvas';

const COLORS = ['#00704A', '#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899', '#64748b'];

const BANGLA_MONTHS = [
  'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
  'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'
];

const formatBanglaMonthYear = (date: Date) => {
  const month = BANGLA_MONTHS[date.getMonth()];
  const year = formatBanglaNumber(date.getFullYear());
  return `${month} ${year}`;
};

export default function App() {
  const [activeTab, setActiveTab] = useState('home');
  const [isDarkMode, setIsDarkMode] = useLocalStorage('darkMode', false);

  // Email Notification & Update Center state
  const [isEmailUpdatesEnabled, setIsEmailUpdatesEnabled] = useLocalStorage('emailUpdatesEnabled', true);
  const [is30DayPdfEnabled, setIs30DayPdfEnabled] = useLocalStorage('is30DayPdfEnabled', true);
  const [lastPdfSentDate, setLastPdfSentDate] = useLocalStorage('lastPdfSentDate', '');
  const [emailLogs, setEmailLogs] = useLocalStorage<any[]>('emailLogs', []);
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  const [transactions, setTransactions] = useLocalStorage<Transaction[]>('transactions', []);
  const [budgets, setBudgets] = useLocalStorage<Budget[]>('budgets', []);
  const [goals, setGoals] = useLocalStorage<SavingsGoal[]>('savingsGoals', []);
  const [aiAdvice, setAiAdvice] = useState<string>('');
  
  // Online Auth & Database Sync state
  const [user, setUser] = useState<any>(null);
  const [isSyncing, setIsSyncing] = useState(false);

  const handleLogin = async () => {
    setIsSyncing(true);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('অনলাইন সিঙ্ক সফলভাবে সংযুক্ত হয়েছে!', 'success');
    } catch (err: any) {
      console.error(err);
      showToast('অনলাইন সংযোগ ব্যর্থ হয়েছে!', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleLogout = async () => {
    setIsSyncing(true);
    try {
      await signOut(auth);
      showToast('অনলাইন সংযোগ বিচ্ছিন্ন করা হয়েছে!', 'success');
    } catch (err) {
      console.error(err);
      showToast('সংযোগ বিচ্ছিন্ন করতে সমস্যা হয়েছে!', 'error');
    } finally {
      setIsSyncing(false);
    }
  };

  // 1. Listen to Auth State changes & migrate offline data if needed
  useEffect(() => {
    const unsubscribeAuth = onAuthStateChanged(auth, async (authUser) => {
      if (authUser) {
        setUser(authUser);
        setIsSyncing(true);
        
        try {
          // Check and migrate local storage data
          const localTxRaw = localStorage.getItem('transactions');
          const localBgRaw = localStorage.getItem('budgets');
          const localGlRaw = localStorage.getItem('savingsGoals');
          
          const localTx = localTxRaw ? JSON.parse(localTxRaw) : [];
          const localBg = localBgRaw ? JSON.parse(localBgRaw) : [];
          const localGl = localGlRaw ? JSON.parse(localGlRaw) : [];
          
          if (localTx.length > 0 || localBg.length > 0 || localGl.length > 0) {
            showToast('অফলাইন ডেটা অনলাইন ক্লাউডে সিঙ্ক করা হচ্ছে...');
            const batch = writeBatch(db);
            
            localTx.forEach((t: any) => {
              const docRef = doc(db, 'users', authUser.uid, 'transactions', t.id);
              batch.set(docRef, { ...t, userId: authUser.uid });
            });
            
            localBg.forEach((b: any) => {
              const docRef = doc(db, 'users', authUser.uid, 'budgets', b.category);
              batch.set(docRef, { ...b, userId: authUser.uid });
            });
            
            localGl.forEach((g: any) => {
              const docRef = doc(db, 'users', authUser.uid, 'goals', g.id);
              batch.set(docRef, { ...g, userId: authUser.uid });
            });
            
            await batch.commit();
            
            // Clean local cache to prevent duplicates on next connection
            localStorage.removeItem('transactions');
            localStorage.removeItem('budgets');
            localStorage.removeItem('savingsGoals');
            
            showToast('অফলাইন ডেটা সফলভাবে সিঙ্ক হয়েছে!', 'success');
          }
        } catch (error) {
          console.error("Migration error:", error);
          showToast('ডেটা সিঙ্ক করতে ব্যর্থ হয়েছে!', 'error');
        } finally {
          setIsSyncing(false);
        }
      } else {
        setUser(null);
        setIsSyncing(false);
      }
    });

    return () => unsubscribeAuth();
  }, []);

  // 2. Real-time sync subcollections from Firestore
  useEffect(() => {
    if (!user) return;

    // Subscriptions
    const qTransactions = collection(db, 'users', user.uid, 'transactions');
    const unsubscribeTx = onSnapshot(qTransactions, (snapshot) => {
      const txs: Transaction[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        txs.push({
          id: data.id,
          type: data.type,
          category: data.category,
          amount: data.amount,
          date: data.date,
          note: data.note || '',
          isRecurring: data.isRecurring || false,
          recurringType: data.recurringType || 'once',
          lastGeneratedDate: data.lastGeneratedDate
        });
      });
      txs.sort((a, b) => b.date.localeCompare(a.date));
      setTransactions(txs);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/transactions`);
    });

    const qBudgets = collection(db, 'users', user.uid, 'budgets');
    const unsubscribeBg = onSnapshot(qBudgets, (snapshot) => {
      const bgs: Budget[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        bgs.push({
          category: data.category,
          limit: data.limit
        });
      });
      setBudgets(bgs);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/budgets`);
    });

    const qGoals = collection(db, 'users', user.uid, 'goals');
    const unsubscribeGl = onSnapshot(qGoals, (snapshot) => {
      const gls: SavingsGoal[] = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        gls.push({
          id: data.id,
          title: data.title,
          targetAmount: data.targetAmount,
          currentSaved: data.currentSaved,
          deadline: data.deadline,
          emoji: data.emoji,
          isCompleted: data.isCompleted
        });
      });
      setGoals(gls);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/goals`);
    });

    return () => {
      unsubscribeTx();
      unsubscribeBg();
      unsubscribeGl();
    };
  }, [user]);

  // 3. Sync settings (isDarkMode, isEmailUpdatesEnabled, is30DayPdfEnabled, lastPdfSentDate, emailLogs) & Welcome Mail Trigger
  useEffect(() => {
    if (!user) return;
    const unsubUser = onSnapshot(doc(db, 'users', user.uid), async (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.isDarkMode !== undefined && data.isDarkMode !== isDarkMode) {
          setIsDarkMode(data.isDarkMode);
        }
        if (data.isEmailUpdatesEnabled !== undefined && data.isEmailUpdatesEnabled !== isEmailUpdatesEnabled) {
          setIsEmailUpdatesEnabled(data.isEmailUpdatesEnabled);
        }
        if (data.is30DayPdfEnabled !== undefined && data.is30DayPdfEnabled !== is30DayPdfEnabled) {
          setIs30DayPdfEnabled(data.is30DayPdfEnabled);
        }
        if (data.lastPdfSentDate !== undefined && data.lastPdfSentDate !== lastPdfSentDate) {
          setLastPdfSentDate(data.lastPdfSentDate);
        }
        if (data.emailLogs !== undefined) {
          // Compare JSON to avoid infinity loops
          if (JSON.stringify(data.emailLogs) !== JSON.stringify(emailLogs)) {
            setEmailLogs(data.emailLogs);
          }
        }

        // AUTO-TRIGGER confirmation/welcome email on first-time binding
        if (!data.confirmationEmailSent && user.email) {
          try {
            console.log("[Trigger] Email bound! Dispatching confirmation greeting...");
            // Mark as sent immediately to avoid repeat trigger during network response
            await setDoc(doc(db, 'users', user.uid), {
              confirmationEmailSent: true,
              lastPdfSentDate: new Date().toISOString()
            }, { merge: true });

            await handleSendConfirmationEmail(user.uid, user.email, user.displayName || 'ব্যবহারকারী');
          } catch (welcomeErr) {
            console.error("Delayed welcome trigger failed:", welcomeErr);
          }
        }
      } else {
        // Document does not exist yet (brand new profile on Taka Tracker).
        // Set defaults and send the welcome e-mail!
        try {
          const initialDate = new Date().toISOString();
          console.log("[Trigger] Initializing user settings in Firestore...");
          await setDoc(doc(db, 'users', user.uid), {
            userId: user.uid,
            isDarkMode,
            isEmailUpdatesEnabled: true,
            is30DayPdfEnabled: true,
            confirmationEmailSent: true,
            lastPdfSentDate: initialDate,
            emailLogs: []
          }, { merge: true });

          if (user.email) {
            await handleSendConfirmationEmail(user.uid, user.email, user.displayName || 'ব্যবহারকারী');
          }
        } catch (initErr) {
          console.error("User initialization failed:", initErr);
        }
      }
    });
    return () => unsubUser();
  }, [user]);

  // Sync settings modifications back to Firestore
  useEffect(() => {
    if (!user) return;
    const saveSettings = async () => {
      try {
        await setDoc(doc(db, 'users', user.uid), {
          userId: user.uid,
          isDarkMode,
          isEmailUpdatesEnabled,
          is30DayPdfEnabled,
          lastPdfSentDate,
          updatedAt: new Date().toISOString()
        }, { merge: true });
      } catch (err) {
        console.warn("Could not save settings:", err);
      }
    };
    saveSettings();
  }, [isDarkMode, isEmailUpdatesEnabled, is30DayPdfEnabled, lastPdfSentDate, user]);

  // Automatic 30-Day PDF report check on app startup
  useEffect(() => {
    if (!user || !user.email || !is30DayPdfEnabled || !lastPdfSentDate) return;
    
    const check30DayReport = () => {
      const lastSent = new Date(lastPdfSentDate);
      const today = new Date();
      const diffTime = Math.abs(today.getTime() - lastSent.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      if (diffDays >= 30) {
        console.log(`[Scheduled Email] 30 days have passed (${diffDays} days). Auto-triggering monthly report PDF.`);
        handleSend30DayReport(false);
      }
    };
    
    const timer = setTimeout(check30DayReport, 12000); // 12-second load buffer to avoid race conditions
    return () => clearTimeout(timer);
  }, [user, is30DayPdfEnabled, lastPdfSentDate]);

  
  // New Features State
  const [dismissedAlerts, setDismissedAlerts] = useLocalStorage<{
    month: string;
    categories: string[];
  }>('dismissedAlerts', { month: '', categories: [] });
  const [expandedTransactionId, setExpandedTransactionId] = useState<string | null>(null);

  // Modals & UI State
  const [showAddModal, setShowAddModal] = useState(false);
  const [showBudgetModal, setShowBudgetModal] = useState(false);
  const [showGoalModal, setShowGoalModal] = useState(false);
  const [showDepositModal, setShowDepositModal] = useState<{show: boolean, goalId: string | null}>({show: false, goalId: null});
  const [deleteConfirm, setDeleteConfirm] = useState<{show: boolean, type: 'transaction' | 'budget' | 'goal', id: string | null}>({show: false, type: 'transaction', id: null});
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [pendingRestoreData, setPendingRestoreData] = useState<any>(null);
  const [toast, setToast] = useState<{show: boolean, message: string, type: 'success' | 'error'} | null>(null);
  const [stayInModal, setStayInModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showEmailLogs, setShowEmailLogs] = useState(false);

  const remainingDays = useMemo(() => {
    if (!lastPdfSentDate) return 30;
    try {
      const lastSent = new Date(lastPdfSentDate);
      const today = new Date();
      const diffTime = today.getTime() - lastSent.getTime();
      const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
      return Math.max(0, 30 - diffDays);
    } catch (err) {
      console.warn("Invalid last pdf date:", err);
      return 30;
    }
  }, [lastPdfSentDate]);
  
  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    type: 'expense' as 'income' | 'expense',
    category: CATEGORIES[0].label,
    amount: '',
    note: '',
    date: new Date().toISOString().split('T')[0],
    isRecurring: false,
    recurringType: 'once' as any
  });

  const resetTransactionForm = (type?: 'income' | 'expense', category?: string) => {
    setFormData({
      type: type || 'expense',
      category: category || (type === 'income' ? INCOME_CATEGORIES[0].label : CATEGORIES[0].label),
      amount: '',
      note: '',
      date: new Date().toISOString().split('T')[0],
      isRecurring: false,
      recurringType: 'once'
    });
    setEditingId(null);
  };

  const [budgetFormData, setBudgetFormData] = useState({
    category: CATEGORIES[0].label,
    limit: ''
  });

  const [goalFormData, setGoalFormData] = useState({
    title: '',
    targetAmount: '',
    currentSaved: '',
    deadline: new Date().toISOString().split('T')[0],
    emoji: '🎯'
  });

  const [depositAmount, setDepositAmount] = useState('');
  const [selectedMonth, setSelectedMonth] = useState(new Date());
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);

  // Calculations
  const totals = useMemo(() => {
    const income = transactions
      .filter(t => t.type === 'income')
      .reduce((acc, t) => acc + t.amount, 0);
    const expense = transactions
      .filter(t => t.type === 'expense')
      .reduce((acc, t) => acc + t.amount, 0);
    return { income, expense, balance: income - expense };
  }, [transactions]);

  // --- Start of Email & Notification Center Helpers ---
  const sendEmailApi = async (email: string, subject: string, messageHtml: string, attachment?: { filename: string, content: string }) => {
    try {
      const response = await fetch('/api/send-email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, subject, html: messageHtml, attachment })
      });
      if (!response.ok) {
        const errText = await response.text();
        throw new Error(errText || 'ইমেইল পাঠাতে সার্ভারে সমস্যা হয়েছে।');
      }
      return await response.json();
    } catch (err) {
      console.error("Email API invocation failed:", err);
      throw err;
    }
  };

  const logEmail = async (userId: string, subject: string, recipient: string, status: 'success' | 'failed', errorMsg?: string) => {
    const newLog = {
      id: Date.now().toString(),
      date: new Date().toISOString(),
      subject,
      recipient,
      status,
      error: errorMsg || null
    };
    
    try {
      const userRef = doc(db, 'users', userId);
      const updatedLogs = [newLog, ...emailLogs].slice(0, 50);
      await setDoc(userRef, { emailLogs: updatedLogs }, { merge: true });
      setEmailLogs(updatedLogs);
    } catch (e) {
      console.warn("Could not sync email log to Firestore:", e);
      setEmailLogs(prev => [newLog, ...prev].slice(0, 50));
    }
  };

  const handleSendConfirmationEmail = async (userId: string, email: string, displayName: string) => {
    try {
      const emailSubject = 'টাকা-ট্র্যাকার-এ আপনাকে স্বাগতম এবং অনলাইন সিঙ্ক নিশ্চিতকরণ!';
      const welcomeHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; padding: 25px; border: 1px solid #e2e8f0; border-radius: 16px; background: #ffffff; color: #1e293b; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
          <div style="text-align: center; margin-bottom: 30px; border-bottom: 3px solid #00704A; padding-bottom: 20px;">
            <h1 style="color: #00704A; margin: 0; font-size: 28px; font-weight: bold;">টাকা-ট্র্যাকার (Taka Tracker)</h1>
            <p style="margin: 8px 0 0; color: #64748b; font-size: 14px; text-transform: uppercase; letter-spacing: 1.5px; font-weight: 500;">অনলাইন ক্লাউড সিঙ্ক নিশ্চিতকরণ</p>
          </div>
          
          <img src="https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=650&q=80" alt="Welcome Image" style="width: 100%; border-radius: 12px; margin-bottom: 20px;" referrerPolicy="no-referrer" />
          
          <p style="font-size: 16px; line-height: 1.6; color: #334155;">
            প্রিয় <strong>${displayName}</strong>,
          </p>
          <p style="font-size: 15px; line-height: 1.6; color: #334155;">
            টাকা-ট্র্যাকার অ্যাপে আপনার Google অ্যাকাউন্টটি সফলভাবে সংযুক্ত করা হয়েছে! এখন থেকে আপনার সমস্ত লেনদেন, বাজেট এবং সঞ্চয়ের লক্ষ্য নিরাপদ উপায়ে আমাদের অনলাইন ক্লাউডে অটো-সিঙ্ক হতে থাকবে।
          </p>
          
          <div style="background: #f0fdf4; padding: 20px; border-radius: 12px; margin: 24px 0; border-left: 5px solid #10b981;">
            <h3 style="margin: 0 0 12px 0; color: #065f46; font-size: 16px; font-weight: bold;">আপনার জন্য সক্রিয় সেবাসমূহ:</h3>
            <ul style="margin: 0; padding-left: 20px; font-size: 14px; line-height: 1.8; color: #0f5132;">
              <li>🟢 <strong>রিয়েল-টাইম ক্লাউড সিঙ্ক:</strong> কোনো অফলাইন ডেটা হারানোর ভয় নেই।</li>
              <li>✉️ <strong>ঐচ্ছিক নিয়মিত আপডেট:</strong> খরচের গতিবিধি এবং বাজেট ব্রিচ নোটিফিকেশন।</li>
              <li>📅 <strong>৩০-দিনের পিডিএফ রিপোর্ট:</strong> প্রতি ৩০ দিন পর পর আপনার মেইলে সরাসরি যাবে ফুল রিফ্লেক্টিভ সারাংশ পিডিএফ।</li>
            </ul>
          </div>
          
          <p style="font-size: 14px; line-height: 1.6; color: #64748b;">
            আপনি অ্যাপ্লিকেশনের নিচে দেওয়া বিশেষ <strong>"ইমেইল ও আপডেট সেন্টার"</strong> হতে যেকোনো সময় আপনার পছন্দ পরিবর্তন এবং যেকোনো তাৎক্ষণিক রিপোর্ট পরীক্ষা করতে পারেন।
          </p>
          
          <div style="text-align: center; margin-top: 35px; border-top: 1px solid #f1f5f9; padding-top: 20px; font-size: 12px; color: #94a3b8; line-height: 1.5;">
            টাকা-ট্র্যাকার - আপনার টাকা বাঁচানোর বিশ্বস্ত ব্যক্তিগত সহকারী।<br/>
            © ${new Date().getFullYear()} Taka Tracker. All rights reserved.
          </div>
        </div>
      `;

      await sendEmailApi(email, emailSubject, welcomeHtml);
      await logEmail(userId, emailSubject, email, 'success');
    } catch (err: any) {
      console.warn("Welcome email dispatch failed:", err);
      await logEmail(userId, 'স্বাগত ইমেইল ও নিশ্চিতকরণ (ব্যর্থ)', email, 'failed', err.message);
    }
  };

  const handleSendBudgetBreachEmail = async (category: string, amount: number, limit: number) => {
    if (!user || !user.email || !isEmailUpdatesEnabled) return;
    
    try {
      const emailSubject = `টাকা-ট্র্যাকার সতর্কবার্তা! '${category}' ক্যাটাগরিতে বাজেট সীমা অতিক্রম হয়েছে!`;
      const breachHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; padding: 25px; border: 1px solid #ef4444; border-radius: 16px; background: #ffffff; color: #1e293b; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
          <div style="text-align: center; margin-bottom: 30px; border-bottom: 3px solid #ef4444; padding-bottom: 20px;">
            <h1 style="color: #ef4444; margin: 0; font-size: 26px; font-weight: bold;">টাকা-ট্র্যাকার বাজেট নোটিফিকেশন (Budget Alert)</h1>
            <p style="margin: 8px 0 0; color: #64748b; font-size: 14px; text-transform: uppercase; letter-spacing: 1.5px; font-weight: 500;">অতিরিক্ত খরচের সতর্কবার্তা</p>
          </div>
          
          <p style="font-size: 16px; line-height: 1.6; color: #334155;">
            প্রিয় <strong>${user.displayName || 'ব্যবহারকারী'}</strong>,
          </p>
          <p style="font-size: 15px; line-height: 1.6; color: #334155;">
            আপনার অ্যাকাউন্টের খরচের হিসাব পর্যবেক্ষণকারী অ্যালগরিদম লক্ষ্য করেছে যে, আপনার নির্ধারিত বাজেট সীমা অতিক্রম করেছে।
          </p>
          
          <div style="background: #fef2f2; padding: 20px; border-radius: 12px; margin: 24px 0; border-left: 5px solid #ef4444;">
            <h4 style="margin: 0 0 12px 0; color: #991b1b; font-size: 16px; font-weight: bold;">বাজেটের বিস্তারিত তথ্য:</h4>
            <table style="width: 100%; font-size: 14px; border-collapse: collapse; line-height: 2;">
              <tr>
                <td style="padding: 4px 0; color: #64748b;">ক্যাটাগরি বা খাত:</td>
                <td style="padding: 4px 0; font-weight: bold; color: #1e293b;">${category}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #64748b;">বাজেট লিমিট:</td>
                <td style="padding: 4px 0; font-weight: bold; color: #1e293b;">${formatCurrency(limit)}</td>
              </tr>
              <tr>
                <td style="padding: 4px 0; color: #64748b;">বর্তমান খরচ:</td>
                <td style="padding: 4px 0; font-weight: bold; color: #ef4444;">${formatCurrency(amount)}</td>
              </tr>
              <tr style="border-top: 1px dashed #fca5a5;">
                <td style="padding: 8px 0; color: #ef4444; font-weight: bold;">সীমা ছাড়ানো টাকা:</td>
                <td style="padding: 8px 0; font-weight: bold; color: #ef4444; font-size: 16px;">${formatCurrency(amount - limit)}</td>
              </tr>
            </table>
          </div>

          <p style="font-size: 14px; line-height: 1.6; color: #64748b; text-align: center;">
            ভবিষ্যতের সঞ্চয় অক্ষুণ্ণ রাখার স্বার্থে অনুগ্রহ করে অতিরিক্ত খরচ থেকে সাবধানে থাকুন।
          </p>
          
          <div style="text-align: center; margin-top: 35px; border-top: 1px solid #f1f5f9; padding-top: 20px; font-size: 12px; color: #94a3b8;">
            টাকা-ট্র্যাকার - আপনার স্মার্ট বাজেট সহকারী।<br/>
            © ${new Date().getFullYear()} Taka Tracker.
          </div>
        </div>
      `;
      
      await sendEmailApi(user.email, emailSubject, breachHtml);
      await logEmail(user.uid, emailSubject, user.email, 'success');
      showToast(`বাজেট ছাড়িয়ে যাওয়ার কারণে অ্যাকাউন্টে একটি সতর্কতা মেইল পাঠানো হয়েছে!`, 'error');
    } catch (err: any) {
      console.warn("Error sending budget alert email:", err);
      await logEmail(user.uid, `বাজেট ব্রিচ সতর্কবার্তা (ক্যাটাগরি: ${category}) - ব্যর্থ`, user.email, 'failed', err.message);
    }
  };

  const generateSummaryPdfBase64 = async (): Promise<string | null> => {
    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '-9999px';
    container.style.top = '0';
    container.style.width = '500px';
    container.style.padding = '40px';
    container.style.background = 'white';
    container.style.color = '#1e293b';
    container.style.fontFamily = '"Hind Siliguri", "Inter", sans-serif';
    
    container.innerHTML = `
      <div style="text-align: center; margin-bottom: 40px; border-bottom: 2px solid #00704A; padding-bottom: 20px;">
        <h1 style="color: #00704A; margin: 0; font-size: 28px; font-weight: bold;">টাকা-ট্র্যাকার (Taka Tracker)</h1>
        <p style="margin: 5px 0 0; font-size: 14px; color: #64748b; text-transform: uppercase; letter-spacing: 2px;">৩০ দিনের খরচ রিপোর্ট</p>
        <p style="margin: 5px 0 0; font-size: 12px; color: #94a3b8;">রিপোর্ট তৈরির তারিখ: ${new Date().toLocaleDateString('bn-BD')}</p>
      </div>
      
      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-bottom: 40px; background: #f8fafc; padding: 25px; border-radius: 16px;">
        <div style="text-align: center;">
          <p style="margin: 0 0 5px; color: #64748b; font-size: 12px; text-transform: uppercase; font-weight: bold;">মোট ব্যালেন্স</p>
          <h2 style="margin: 0; font-size: 24px; color: #00704A;">${formatCurrency(totals.balance)}</h2>
        </div>
        <div style="text-align: center;">
          <p style="margin: 0 0 5px; color: #64748b; font-size: 12px; text-transform: uppercase; font-weight: bold;">মোট আয়</p>
          <h2 style="margin: 0; font-size: 20px; color: #10b981;">${formatCurrency(totals.income)}</h2>
        </div>
        <div style="text-align: center;">
          <p style="margin: 0 0 5px; color: #64748b; font-size: 12px; text-transform: uppercase; font-weight: bold;">মোট ব্যয়</p>
          <h2 style="margin: 0; font-size: 20px; color: #ef4444;">${formatCurrency(totals.expense)}</h2>
        </div>
      </div>
      
      <h3 style="margin-bottom: 20px; font-size: 18px; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; font-weight: bold;">সাম্প্রতিক লেনদেনের বিবরণ (৩০ দিন)</h3>
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr style="text-align: left; border-bottom: 2px solid #f1f5f9;">
            <th style="padding: 12px 0; font-size: 12px; color: #64748b; text-transform: uppercase;">তারিখ</th>
            <th style="padding: 12px 0; font-size: 12px; color: #64748b; text-transform: uppercase;">বিভাগ</th>
            <th style="padding: 12px 0; font-size: 12px; color: #64748b; text-transform: uppercase; text-align: right;">পরিমাণ</th>
          </tr>
        </thead>
        <tbody>
          ${transactions.slice(0, 30).map(t => `
            <tr style="border-bottom: 1px solid #f1f5f9;">
              <td style="padding: 12px 0; font-size: 14px;">${t.date}</td>
              <td style="padding: 12px 0; font-size: 14px;">${t.category}</td>
              <td style="padding: 12px 0; font-size: 14px; text-align: right; font-weight: bold; color: ${t.type === 'income' ? '#10b981' : '#ef4444'};">
                ${t.type === 'income' ? '+' : '-'}${formatCurrency(t.amount)}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      
      <div style="text-align: center; border-top: 1px dashed #cbd5e1; padding-top: 20px; margin-top: 40px;">
        <p style="margin: 0; font-size: 12px; color: #94a3b8;">টাকার হিসাব রাখুন সহজে - টাকা-ট্র্যাকার</p>
      </div>
    `;
    
    document.body.appendChild(container);
    await new Promise(resolve => setTimeout(resolve, 500));
    
    try {
      const canvas = await html2canvas(container, {
        scale: 1.5,
        backgroundColor: '#ffffff',
        logging: false,
        useCORS: true
      });
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: [500, canvas.height / 1.5]
      });
      pdf.addImage(imgData, 'PNG', 0, 0, 500, canvas.height / 1.5);
      const dataUri = pdf.output('datauristring');
      return dataUri.split(',')[1];
    } catch (e) {
      console.error("PDF Base64 generation error:", e);
      return null;
    } finally {
      document.body.removeChild(container);
    }
  };

  const handleSend30DayReport = async (manual: boolean = false) => {
    if (!user || !user.email) {
      showToast('লগইন করা না থাকলে ইমেইল পাঠানো যাবে না!', 'error');
      return;
    }
    
    setIsSendingEmail(true);
    showToast('পিডিএফ রিপোর্ট তৈরি এবং ইমেইলে পাঠানো হচ্ছে...');
    
    try {
      const pdfBase64 = await generateSummaryPdfBase64();
      if (!pdfBase64) {
        throw new Error('পিডিএফ ডাটা জেনারেট করা যায়নি।');
      }
      
      const emailSubject = `টাকা-ট্র্যাকার: ৩০ দিনের বিস্তারিত আর্থিক রিপোর্ট ও বিশ্লেষণ`;
      const emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 650px; margin: 0 auto; padding: 25px; border: 1px solid #e2e8f0; border-radius: 16px; background: #ffffff; color: #1e293b; box-shadow: 0 4px 12px rgba(0,0,0,0.05);">
          <div style="text-align: center; margin-bottom: 30px; border-bottom: 3px solid #00704A; padding-bottom: 20px;">
            <h1 style="color: #00704A; margin: 0; font-size: 28px; font-weight: bold;">টাকা-ট্র্যাকার (Taka Tracker)</h1>
            <p style="margin: 8px 0 0; color: #64748b; font-size: 14px; text-transform: uppercase;">৩০ দিনের খরচ রিপোর্ট</p>
          </div>
          
          <p style="font-size: 16px; line-height: 1.6; color: #334155;">
            প্রিয় <strong>${user.displayName || 'ব্যবহারকারী'}</strong>,
          </p>
          <p style="font-size: 15px; line-height: 1.6; color: #334155;">
            আপনার বিগত ৩০ দিনের সামগ্রিক খরচ ও আয়ের হিসাবের বিস্তারিত প্রতিবেদন পিডিএফ (PDF) ফরম্যাটে এই ইমেইলের সাথে ফাইল হিসেবে যুক্ত করে পাঠানো হয়েছে।
          </p>
          
          <div style="background: #f8fafc; padding: 20px; border-radius: 12px; margin: 24px 0; border: 1px solid #e2e8f0;">
            <h4 style="margin: 0 0 12px 0; color: #0f172a; font-size: 15px; font-weight: bold; text-align: center;">আর্থিক গতিবিধি সারসংক্ষেপ</h4>
            <table style="width: 100%; font-size: 14px; border-collapse: collapse; line-height: 1.8;">
              <tr>
                <td style="padding: 6px 0; color: #64748b;">মোট ব্যালেন্স:</td>
                <td style="padding: 6px 0; text-align: right; font-weight: bold; color: #00704A;">${formatCurrency(totals.balance)}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;">মোট আয়:</td>
                <td style="padding: 6px 0; text-align: right; font-weight: bold; color: #10b981;">${formatCurrency(totals.income)}</td>
              </tr>
              <tr>
                <td style="padding: 6px 0; color: #64748b;">মোট ব্যয়:</td>
                <td style="padding: 6px 0; text-align: right; font-weight: bold; color: #ef4444;">${formatCurrency(totals.expense)}</td>
              </tr>
            </table>
          </div>

          <p style="font-size: 14px; line-height: 1.6; color: #64748b; text-align: center;">
            আপনার খরচের অভ্যাস এবং বাজেট পর্যালোচনা করতে টাকা-ট্র্যাকার অ্যাপটি নিয়মিত ওপেন করুন।
          </p>
          
          <div style="text-align: center; margin-top: 35px; border-top: 1px solid #f1f5f9; padding-top: 20px; font-size: 12px; color: #94a3b8;">
            টাকা-ট্র্যাকার - আপনার সঞ্চয় নিশ্চিতকারী সহকারী।<br/>
            © ${new Date().getFullYear()} Taka Tracker.
          </div>
        </div>
      `;
      
      const attachment = {
        filename: `taka_tracker_report_${new Date().toISOString().split('T')[0]}.pdf`,
        content: pdfBase64
      };
      
      await sendEmailApi(user.email, emailSubject, emailHtml, attachment);
      
      const sentDateStr = new Date().toISOString();
      setLastPdfSentDate(sentDateStr);
      await logEmail(user.uid, emailSubject, user.email, 'success');
      
      try {
        await setDoc(doc(db, 'users', user.uid), {
          lastPdfSentDate: sentDateStr
        }, { merge: true });
      } catch (err) {
        console.warn("Could not save PDF sent date to db:", err);
      }
      
      showToast('৩০-দিনের পিডিএফ ইমেইলে পাঠিয়ে দেওয়া হয়েছে!', 'success');
    } catch (err: any) {
      console.error("30-day report dispatch failed:", err);
      await logEmail(user.uid, '৩০ দিনের খরচ রিপোর্ট (ব্যর্থ)', user.email, 'failed', err.message);
      showToast('রিপোর্ট পাঠাতে ব্যর্থ হয়েছে!', 'error');
    } finally {
      setIsSendingEmail(false);
    }
  };
  // --- End of Email & Notification Center Helpers ---

  const streakCount = useMemo(() => {
    const dates = [...new Set(transactions.map(t => t.date))].sort().reverse();
    if (dates.length === 0) return 0;
    
    const today = new Date();
    const todayStr = today.toLocaleDateString('en-CA'); // YYYY-MM-DD in local time
    
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toLocaleDateString('en-CA');
    
    if (dates[0] !== todayStr && dates[0] !== yesterdayStr) return 0;
    
    let count = 0;
    let current = new Date(dates[0]);
    
    for (let i = 0; i < dates.length; i++) {
      const expected = current.toLocaleDateString('en-CA');
      if (dates[i] === expected) {
        count++;
        current.setDate(current.getDate() - 1);
      } else {
        break;
      }
    }
    return count;
  }, [transactions]);

  const budgetAlerts = useMemo(() => {
    const now = new Date();
    const currentMonthTransactions = transactions.filter(t => {
      const d = new Date(t.date);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    });

    return budgets.filter(budget => {
      const spent = currentMonthTransactions
        .filter(t => t.type === 'expense' && t.category === budget.category)
        .reduce((acc, t) => acc + t.amount, 0);
      return spent >= budget.limit * 0.8 && !dismissedAlerts.categories.includes(budget.category);
    });
  }, [transactions, budgets, dismissedAlerts]);

  const quickAddCategories = useMemo(() => {
    const counts: Record<string, number> = {};
    transactions
      .filter(t => t.type === 'expense')
      .forEach(t => {
        counts[t.category] = (counts[t.category] || 0) + 1;
      });
    
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([category]) => CATEGORIES.find(c => c.label === category) || CATEGORIES[0]);
  }, [transactions]);

  const rolloverData = useMemo(() => {
    const lastMonth = new Date();
    lastMonth.setMonth(lastMonth.getMonth() - 1);
    
    const lastMonthTransactions = transactions.filter(t => {
      const d = new Date(t.date);
      return d.getMonth() === lastMonth.getMonth() && d.getFullYear() === lastMonth.getFullYear();
    });

    const income = lastMonthTransactions.filter(t => t.type === 'income').reduce((acc, t) => acc + t.amount, 0);
    const expense = lastMonthTransactions.filter(t => t.type === 'expense').reduce((acc, t) => acc + t.amount, 0);
    
    return income - expense;
  }, [transactions]);

  const currentMonthTotals = useMemo(() => {
    const now = new Date();
    const currentMonth = transactions.filter(t => {
      const d = new Date(t.date);
      return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
    });
    const income = currentMonth.filter(t => t.type === 'income').reduce((acc, t) => acc + t.amount, 0);
    const expense = currentMonth.filter(t => t.type === 'expense').reduce((acc, t) => acc + t.amount, 0);
    const savingsRate = income > 0 ? Math.max(0, ((income - expense) / income) * 100) : 0;
    return { income, expense, savingsRate };
  }, [transactions]);

  const reportCard = useMemo(() => {
    const monthTransactions = transactions.filter(t => {
      const d = new Date(t.date);
      return d.getMonth() === selectedMonth.getMonth() && d.getFullYear() === selectedMonth.getFullYear();
    });
    
    const income = monthTransactions.filter(t => t.type === 'income').reduce((acc, t) => acc + t.amount, 0);
    const expense = monthTransactions.filter(t => t.type === 'expense').reduce((acc, t) => acc + t.amount, 0);
    const savingsRate = income > 0 ? Math.max(0, ((income - expense) / income) * 100) : 0;

    const isOverBudget = budgets.some(b => {
      const spent = monthTransactions
        .filter(t => t.type === 'expense' && t.category === b.category)
        .reduce((acc, t) => acc + t.amount, 0);
      return spent > b.limit;
    });

    let grade = 'D';
    let color = '#ef4444';
    let feedback = 'আপনার সঞ্চয় বাড়াতে হবে এবং বাজেটের দিকে খেয়াল রাখুন।';

    if (savingsRate > 40 && !isOverBudget) {
      grade = 'A+';
      color = '#00704A';
      feedback = 'চমৎকার! আপনার সঞ্চয় অনেক ভালো এবং আপনি বাজেটের মধ্যে আছেন।';
    } else if (savingsRate > 30 && !isOverBudget) {
      grade = 'A';
      color = '#10b981';
      feedback = 'খুব ভালো! আপনার সঞ্চয় সন্তোষজনক।';
    } else if (savingsRate > 20 && !isOverBudget) {
      grade = 'B';
      color = '#3b82f6';
      feedback = 'ভালো, তবে আরও সঞ্চয় করার সুযোগ আছে।';
    } else if (savingsRate > 10 && !isOverBudget) {
      grade = 'C';
      color = '#f59e0b';
      feedback = 'আপনার খরচ কমানোর চেষ্টা করা উচিত।';
    }

    return { grade, color, feedback };
  }, [selectedMonth, budgets, transactions]);

  const categorySpending = useMemo(() => {
    const data: Record<string, number> = {};
    transactions
      .filter(t => t.type === 'expense')
      .forEach(t => {
        data[t.category] = (data[t.category] || 0) + t.amount;
      });
    return Object.entries(data).map(([name, value]) => ({ name, value }));
  }, [transactions]);

  const last6MonthsData = useMemo(() => {
    const data = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setMonth(d.getMonth() - i);
      const monthLabel = BANGLA_MONTHS[d.getMonth()];
      
      const monthTransactions = transactions.filter(t => {
        const td = new Date(t.date);
        return td.getMonth() === d.getMonth() && td.getFullYear() === d.getFullYear();
      });

      const income = monthTransactions.filter(t => t.type === 'income').reduce((acc, t) => acc + t.amount, 0);
      const expense = monthTransactions.filter(t => t.type === 'expense').reduce((acc, t) => acc + t.amount, 0);

      data.push({
        name: monthLabel,
        আয়: income,
        ব্যয়: expense
      });
    }
    return data;
  }, [transactions]);

  useEffect(() => {
    const advice = getSpendingAdvice(transactions, totals.income, totals.expense);
    setAiAdvice(advice);
  }, [transactions, totals]);

  useEffect(() => {
    const currentMonth = new Date().toISOString().slice(0, 7);
    if (dismissedAlerts.month !== currentMonth) {
      setDismissedAlerts({ month: currentMonth, categories: [] });
    }
  }, []);

  const hasRunRecurring = React.useRef(false);
  useEffect(() => {
    if (hasRunRecurring.current) return;
    hasRunRecurring.current = true;

    const generateRecurring = () => {
      const stored = localStorage.getItem('transactions');
      const currentTransactions: Transaction[] = stored ? JSON.parse(stored) : [];
      
      const now = new Date();
      let newTransactions: Transaction[] = [];
      let hasChanges = false;

      const updatedTransactions = currentTransactions.map(t => {
        if (!t.isRecurring || !t.recurringType || t.recurringType === 'once') return t;
        
        const lastGen = new Date(t.lastGeneratedDate || t.date);
        let nextDate = new Date(lastGen);
        
        let shouldGenerate = false;
        const advanceDate = (d: Date) => {
          if (t.recurringType === 'daily') d.setDate(d.getDate() + 1);
          else if (t.recurringType === 'weekly') d.setDate(d.getDate() + 7);
          else if (t.recurringType === 'monthly') d.setMonth(d.getMonth() + 1);
        };

        advanceDate(nextDate);

        while (nextDate <= now) {
          shouldGenerate = true;
          hasChanges = true;
          const genDateStr = nextDate.toISOString().split('T')[0];
          newTransactions.push({
            ...t,
            id: `${t.id}-${genDateStr}`,
            date: genDateStr,
            isRecurring: true,
            lastGeneratedDate: genDateStr
          });
          advanceDate(nextDate);
        }

        if (shouldGenerate) {
          return { ...t, lastGeneratedDate: newTransactions[newTransactions.length - 1].date };
        }
        return t;
      });

      if (hasChanges) {
        setTransactions([...newTransactions, ...updatedTransactions]);
      }
    };

    generateRecurring();
  }, []);

  const handleBackup = () => {
    try {
      const data = {
        transactions,
        budgets,
        goals,
        isDarkMode
      };
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `taka_tracker_backup_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      showToast('ব্যাকআপ সফলভাবে তৈরি হয়েছে!');
    } catch (err) {
      showToast('ব্যাকআপ তৈরি করতে সমস্যা হয়েছে!', 'error');
    }
  };

  const exportFullPDF = async () => {
    setIsGeneratingPDF(true);
    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '-9999px';
    container.style.top = '0';
    container.style.width = '600px';
    container.style.padding = '40px';
    container.style.background = 'white';
    container.style.color = '#1e293b';
    container.style.fontFamily = '"Hind Siliguri", "Inter", sans-serif';
    
    container.innerHTML = `
      <div style="text-align: center; margin-bottom: 40px; border-bottom: 3px solid #00704A; padding-bottom: 20px;">
        <h1 style="color: #00704A; margin: 0; font-size: 32px; font-weight: bold;">টাকা-ট্র্যাকার (Taka-Tracker)</h1>
        <p style="margin: 5px 0 0; font-size: 16px; color: #64748b; text-transform: uppercase; letter-spacing: 2px;">বিস্তারিত আর্থিক রিপোর্ট (Full Financial Report)</p>
        <p style="margin: 5px 0 0; font-size: 14px; color: #94a3b8;">রিপোর্ট তৈরির তারিখ: ${new Date().toLocaleDateString('bn-BD')}</p>
      </div>
      
      <div style="margin-bottom: 40px;">
        <h3 style="font-size: 20px; color: #1e293b; border-left: 5px solid #00704A; padding-left: 15px; margin-bottom: 20px;">সারসংক্ষেপ (Summary)</h3>
        <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; background: #f8fafc; padding: 25px; border-radius: 20px;">
          <div style="text-align: center;">
            <p style="margin: 0 0 5px; color: #64748b; font-size: 12px; text-transform: uppercase; font-weight: bold;">মোট ব্যালেন্স</p>
            <h2 style="margin: 0; font-size: 24px; color: #00704A;">${formatCurrency(totals.balance)}</h2>
          </div>
          <div style="text-align: center;">
            <p style="margin: 0 0 5px; color: #64748b; font-size: 12px; text-transform: uppercase; font-weight: bold;">মোট আয়</p>
            <h2 style="margin: 0; font-size: 24px; color: #10b981;">${formatCurrency(totals.income)}</h2>
          </div>
          <div style="text-align: center;">
            <p style="margin: 0 0 5px; color: #64748b; font-size: 12px; text-transform: uppercase; font-weight: bold;">মোট ব্যয়</p>
            <h2 style="margin: 0; font-size: 24px; color: #ef4444;">${formatCurrency(totals.expense)}</h2>
          </div>
        </div>
      </div>
      
      <div>
        <h3 style="font-size: 20px; color: #1e293b; border-left: 5px solid #00704A; padding-left: 15px; margin-bottom: 20px;">লেনদেনের ইতিহাস (Transaction History)</h3>
        <table style="width: 100%; border-collapse: collapse;">
          <thead>
            <tr style="text-align: left; background: #f1f5f9; border-bottom: 2px solid #e2e8f0;">
              <th style="padding: 15px 10px; font-size: 13px; color: #475569; text-transform: uppercase;">তারিখ</th>
              <th style="padding: 15px 10px; font-size: 13px; color: #475569; text-transform: uppercase;">বিভাগ</th>
              <th style="padding: 15px 10px; font-size: 13px; color: #475569; text-transform: uppercase;">নোট</th>
              <th style="padding: 15px 10px; font-size: 13px; color: #475569; text-transform: uppercase; text-align: right;">পরিমাণ</th>
            </tr>
          </thead>
          <tbody>
            ${transactions.map(t => `
              <tr style="border-bottom: 1px solid #f1f5f9;">
                <td style="padding: 12px 10px; font-size: 14px; color: #334155;">${t.date}</td>
                <td style="padding: 12px 10px; font-size: 14px; color: #334155;">${t.category}</td>
                <td style="padding: 12px 10px; font-size: 14px; color: #64748b;">${t.note || '-'}</td>
                <td style="padding: 12px 10px; font-size: 14px; text-align: right; font-weight: bold; color: ${t.type === 'income' ? '#10b981' : '#ef4444'};">
                  ${t.type === 'income' ? '+' : '-'}${formatCurrency(t.amount)}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      
      <div style="text-align: center; border-top: 1px dashed #cbd5e1; padding-top: 30px; margin-top: 50px;">
        <p style="margin: 0; font-size: 14px; color: #94a3b8; font-style: italic;">টাকা-ট্র্যাকার অ্যাপ ব্যবহার করার জন্য ধন্যবাদ</p>
        <p style="margin: 5px 0 0; font-size: 12px; color: #cbd5e1;">Generated by Taka-Tracker</p>
      </div>
    `;
    
    document.body.appendChild(container);
    
    // Small delay to ensure font loading
    await new Promise(resolve => setTimeout(resolve, 800));

    try {
      const canvas = await html2canvas(container, {
        scale: 2,
        backgroundColor: '#ffffff',
        logging: false,
        useCORS: true,
        onclone: (clonedDoc) => {
          // Only keep the container styles, remove global ones that might cause oklch issues
          const styles = clonedDoc.querySelectorAll('style, link');
          styles.forEach(s => s.remove());
        }
      });
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: [600, canvas.height / 2]
      });
      
      pdf.addImage(imgData, 'PNG', 0, 0, 600, canvas.height / 2);
      pdf.save(`taka_tracker_full_report_${new Date().toISOString().split('T')[0]}.pdf`);
      showToast('পুরো রিপোর্ট পিডিএফ হিসেবে ডাউনলোড হয়েছে!');
    } catch (error) {
      console.error('PDF Export failed:', error);
      showToast('পিডিএফ এক্সপোর্ট ব্যর্থ হয়েছে!', 'error');
    } finally {
      document.body.removeChild(container);
      setIsGeneratingPDF(false);
    }
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ show: true, message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const data = JSON.parse(event.target?.result as string);
        setPendingRestoreData(data);
        setShowRestoreConfirm(true);
      } catch (err) {
        showToast('ভুল ফাইল ফরম্যাট!', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // Reset input
  };

  const confirmRestore = () => {
    if (!pendingRestoreData) return;
    const data = pendingRestoreData;
    if (data.transactions) setTransactions(data.transactions);
    if (data.budgets) setBudgets(data.budgets);
    if (data.goals) setGoals(data.goals);
    if (data.isDarkMode !== undefined) setIsDarkMode(data.isDarkMode);
    
    setShowRestoreConfirm(false);
    setPendingRestoreData(null);
    showToast('ডেটা সফলভাবে রিস্টোর করা হয়েছে!');
  };

  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.amount) return;

    if (editingId) {
      const updatedTx = {
        id: editingId,
        type: formData.type,
        category: formData.category,
        amount: parseFloat(formData.amount),
        note: formData.note,
        date: formData.date,
        isRecurring: formData.isRecurring,
        recurringType: formData.recurringType
      };

      if (user) {
        try {
          await setDoc(doc(db, 'users', user.uid, 'transactions', editingId), {
            ...updatedTx,
            userId: user.uid,
            lastGeneratedDate: transactions.find(t => t.id === editingId)?.lastGeneratedDate || formData.date
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/transactions/${editingId}`);
        }
      } else {
        setTransactions(transactions.map(t => 
          t.id === editingId 
            ? { 
                ...t, 
                ...updatedTx
              }
            : t
        ));
      }
      setEditingId(null);
    } else {
      const newId = Date.now().toString();
      const newTransaction: Transaction = {
        id: newId,
        type: formData.type,
        category: formData.category,
        amount: parseFloat(formData.amount),
        note: formData.note,
        date: formData.date,
        isRecurring: formData.isRecurring,
        recurringType: formData.recurringType,
        lastGeneratedDate: formData.date
      };

      if (user) {
        try {
          await setDoc(doc(db, 'users', user.uid, 'transactions', newId), {
            ...newTransaction,
            userId: user.uid
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/transactions/${newId}`);
        }
      } else {
        setTransactions([newTransaction, ...transactions]);
      }
    }

    // Budget Breach Email Alert check
    if (formData.type === 'expense' && user && isEmailUpdatesEnabled) {
      const targetBudget = budgets.find(b => b.category === formData.category);
      if (targetBudget) {
        const today = new Date();
        const currentMonthSpent = transactions
          .filter(t => {
            const d = new Date(t.date);
            return t.type === 'expense' && 
                   t.category === formData.category && 
                   d.getMonth() === today.getMonth() && 
                   d.getFullYear() === today.getFullYear() &&
                   t.id !== editingId;
          })
          .reduce((sum, t) => sum + t.amount, 0);
        
        const newTotalSpent = currentMonthSpent + parseFloat(formData.amount);
        if (newTotalSpent > targetBudget.limit && currentMonthSpent <= targetBudget.limit) {
          console.log(`[Budget Breach Triggered] Category: ${targetBudget.category}, limit: ${targetBudget.limit}, new spending: ${newTotalSpent}`);
          handleSendBudgetBreachEmail(targetBudget.category, newTotalSpent, targetBudget.limit);
        }
      }
    }

    setFormData({ ...formData, amount: '', note: '', isRecurring: false });
    if (!stayInModal) {
      setShowAddModal(false);
      setEditingId(null);
    }
  };

  const handleAddBudget = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!budgetFormData.limit) return;
    const newBudget: Budget = {
      category: budgetFormData.category,
      limit: parseFloat(budgetFormData.limit)
    };

    if (user) {
      try {
        await setDoc(doc(db, 'users', user.uid, 'budgets', newBudget.category), {
          ...newBudget,
          userId: user.uid
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/budgets/${newBudget.category}`);
      }
    } else {
      const existingIndex = budgets.findIndex(b => b.category === newBudget.category);
      if (existingIndex > -1) {
        const newBudgets = [...budgets];
        newBudgets[existingIndex] = newBudget;
        setBudgets(newBudgets);
      } else {
        setBudgets([...budgets, newBudget]);
      }
    }
    setShowBudgetModal(false);
    setBudgetFormData({ category: CATEGORIES[0].label, limit: '' });
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalFormData.title || !goalFormData.targetAmount) return;
    const target = parseFloat(goalFormData.targetAmount);
    const saved = parseFloat(goalFormData.currentSaved || '0');
    const newId = Date.now().toString();
    const newGoal: SavingsGoal = {
      id: newId,
      title: goalFormData.title,
      targetAmount: target,
      currentSaved: saved,
      deadline: goalFormData.deadline,
      emoji: goalFormData.emoji,
      isCompleted: saved >= target
    };

    if (user) {
      try {
        await setDoc(doc(db, 'users', user.uid, 'goals', newId), {
          ...newGoal,
          userId: user.uid
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/goals/${newId}`);
      }
    } else {
      setGoals([newGoal, ...goals]);
    }
    setShowGoalModal(false);
    setGoalFormData({ title: '', targetAmount: '', currentSaved: '', deadline: new Date().toISOString().split('T')[0], emoji: '🎯' });
  };

  const handleDeposit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!depositAmount || !showDepositModal.goalId) return;
    const amount = parseFloat(depositAmount);
    const targetGoal = goals.find(g => g.id === showDepositModal.goalId);

    if (targetGoal) {
      const newSaved = targetGoal.currentSaved + amount;
      const updatedGoal = {
        ...targetGoal,
        currentSaved: newSaved,
        isCompleted: newSaved >= targetGoal.targetAmount
      };

      if (user) {
        try {
          await setDoc(doc(db, 'users', user.uid, 'goals', targetGoal.id), {
            ...updatedGoal,
            userId: user.uid
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/goals/${targetGoal.id}`);
        }
      } else {
        setGoals(goals.map(g => g.id === showDepositModal.goalId ? updatedGoal : g));
      }
    }
    setShowDepositModal({ show: false, goalId: null });
    setDepositAmount('');
  };

  const prevMonth = () => {
    const d = new Date(selectedMonth);
    d.setMonth(d.getMonth() - 1);
    setSelectedMonth(d);
  };

  const nextMonth = () => {
    const d = new Date(selectedMonth);
    d.setMonth(d.getMonth() + 1);
    setSelectedMonth(d);
  };

  const handleEditTransaction = (t: Transaction) => {
    setEditingId(t.id);
    setFormData({
      type: t.type,
      category: t.category,
      amount: t.amount.toString(),
      note: t.note,
      date: t.date,
      isRecurring: t.isRecurring || false,
      recurringType: t.recurringType || 'once'
    });
    setShowAddModal(true);
  };

  const confirmDelete = async () => {
    if (!deleteConfirm.id) return;
    if (deleteConfirm.type === 'transaction') {
      const targetId = deleteConfirm.id;
      // Check if this is a generated child (id format: "parentId-YYYY-MM-DD")
      const datePattern = /-\d{4}-\d{2}-\d{2}$/;
      if (datePattern.test(targetId)) {
        const parentId = targetId.replace(datePattern, '');
        // Find all remaining children of this parent after deletion
        const remainingChildren = transactions.filter(t => 
          t.id !== targetId && 
          t.id.startsWith(parentId + '-') && 
          datePattern.test(t.id)
        );
        
        if (user) {
          try {
            await deleteDoc(doc(db, 'users', user.uid, 'transactions', targetId));
            if (remainingChildren.length > 0) {
              const lastChildDate = remainingChildren
                .map(t => t.date)
                .sort()
                .reverse()[0];
              const parentTx = transactions.find(t => t.id === parentId);
              if (parentTx) {
                await setDoc(doc(db, 'users', user.uid, 'transactions', parentId), {
                  ...parentTx,
                  lastGeneratedDate: lastChildDate,
                  userId: user.uid
                });
              }
            } else {
              const parentTx = transactions.find(t => t.id === parentId);
              if (parentTx) {
                await setDoc(doc(db, 'users', user.uid, 'transactions', parentId), {
                  ...parentTx,
                  lastGeneratedDate: parentTx.date,
                  userId: user.uid
                });
              }
            }
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/transactions/${targetId}`);
          }
        } else {
          // Update parent's lastGeneratedDate to the most recent remaining child locally
          if (remainingChildren.length > 0) {
            const lastChildDate = remainingChildren
              .map(t => t.date)
              .sort()
              .reverse()[0];
            setTransactions(transactions
              .filter(t => t.id !== targetId)
              .map(t => t.id === parentId 
                ? { ...t, lastGeneratedDate: lastChildDate } 
                : t
              )
            );
          } else {
            // No remaining children — reset parent lastGeneratedDate to its own date
            setTransactions(transactions
              .filter(t => t.id !== targetId)
              .map(t => t.id === parentId 
                ? { ...t, lastGeneratedDate: t.date } 
                : t
              )
            );
          }
        }
      } else {
        if (user) {
          try {
            await deleteDoc(doc(db, 'users', user.uid, 'transactions', targetId));
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/transactions/${targetId}`);
          }
        } else {
          setTransactions(transactions.filter(t => t.id !== targetId));
        }
      }
    } else if (deleteConfirm.type === 'budget') {
      if (user) {
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'budgets', deleteConfirm.id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/budgets/${deleteConfirm.id}`);
        }
      } else {
        setBudgets(budgets.filter(b => b.category !== deleteConfirm.id));
      }
    } else if (deleteConfirm.type === 'goal') {
      if (user) {
        try {
          await deleteDoc(doc(db, 'users', user.uid, 'goals', deleteConfirm.id));
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/goals/${deleteConfirm.id}`);
        }
      } else {
        setGoals(goals.filter(g => g.id !== deleteConfirm.id));
      }
    }
    setDeleteConfirm({ show: false, type: 'transaction', id: null });
  };

  const exportCSV = () => {
    const headers = ['ID', 'Type', 'Category', 'Amount', 'Date', 'Note'];
    const rows = transactions.map(t => [
      t.id,
      t.type === 'income' ? 'Income' : 'Expense',
      t.category,
      t.amount,
      t.date,
      t.note.replace(/,/g, ';')
    ]);
    
    const csvContent = [headers, ...rows].map(e => e.join(",")).join("\n");
    const blob = new Blob(["\ufeff" + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", `taka_tracker_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('CSV এক্সপোর্ট সফল হয়েছে!');
  };

  const downloadReceiptPDF = async (t: Transaction) => {
    setIsGeneratingPDF(true);
    const receiptId = `receipt-${t.id}`;
    
    // Create a temporary container for the receipt
    const container = document.createElement('div');
    container.id = receiptId;
    container.style.position = 'fixed';
    container.style.left = '-9999px';
    container.style.top = '0';
    container.style.width = '400px';
    container.style.padding = '40px';
    container.style.background = 'white';
    container.style.color = '#1e293b';
    container.style.fontFamily = '"Hind Siliguri", "Inter", sans-serif';
    
    container.innerHTML = `
      <div style="text-align: center; margin-bottom: 30px; border-bottom: 2px solid #00704A; padding-bottom: 20px;">
        <h1 style="color: #00704A; margin: 0; font-size: 24px; font-weight: bold;">টাকা-ট্র্যাকার</h1>
        <p style="margin: 5px 0 0; font-size: 12px; color: #64748b; text-transform: uppercase; letter-spacing: 2px;">লেনদেনের রিসিট</p>
      </div>
      
      <div style="margin-bottom: 30px;">
        <div style="display: flex; justify-content: space-between; margin-bottom: 15px;">
          <span style="color: #64748b; font-size: 14px;">লেনদেনের আইডি:</span>
          <span style="font-weight: bold; font-size: 14px;">#${t.id.slice(-6)}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 15px;">
          <span style="color: #64748b; font-size: 14px;">তারিখ:</span>
          <span style="font-weight: bold; font-size: 14px;">${t.date}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 15px;">
          <span style="color: #64748b; font-size: 14px;">ধরণ:</span>
          <span style="font-weight: bold; font-size: 14px; color: ${t.type === 'income' ? '#10b981' : '#ef4444'};">${t.type === 'income' ? 'আয়' : 'ব্যয়'}</span>
        </div>
        <div style="display: flex; justify-content: space-between; margin-bottom: 15px;">
          <span style="color: #64748b; font-size: 14px;">বিভাগ:</span>
          <span style="font-weight: bold; font-size: 14px;">${getCategoryEmoji(t.category)} ${t.category}</span>
        </div>
      </div>
      
      <div style="background: #f8fafc; padding: 20px; border-radius: 12px; margin-bottom: 30px;">
        <p style="margin: 0 0 5px; color: #64748b; font-size: 12px; text-transform: uppercase; font-weight: bold;">মোট পরিমাণ</p>
        <h2 style="margin: 0; font-size: 32px; color: #1e293b;">${formatCurrency(t.amount)}</h2>
      </div>
      
      ${t.note ? `
      <div style="margin-bottom: 30px;">
        <p style="margin: 0 0 5px; color: #64748b; font-size: 12px; text-transform: uppercase; font-weight: bold;">নোট</p>
        <p style="margin: 0; font-size: 14px; line-height: 1.5;">${t.note}</p>
      </div>
      ` : ''}
      
      <div style="text-align: center; border-top: 1px dashed #cbd5e1; padding-top: 20px; margin-top: 40px;">
        <p style="margin: 0; font-size: 12px; color: #94a3b8;">টাকা-ট্র্যাকার অ্যাপ ব্যবহার করার জন্য ধন্যবাদ</p>
      </div>
    `;
    
    document.body.appendChild(container);
    
    // Small delay to ensure font loading
    await new Promise(resolve => setTimeout(resolve, 800));

    try {
      const canvas = await html2canvas(container, {
        scale: 2,
        backgroundColor: '#ffffff',
        logging: false,
        useCORS: true,
        onclone: (clonedDoc) => {
          const styles = clonedDoc.querySelectorAll('style, link');
          styles.forEach(s => s.remove());
        }
      });
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: [400, canvas.height / 2]
      });
      
      pdf.addImage(imgData, 'PNG', 0, 0, 400, canvas.height / 2);
      pdf.save(`receipt_${t.id.slice(-6)}.pdf`);
      showToast('রিসিট ডাউনলোড সফল হয়েছে!');
    } catch (error) {
      console.error('PDF Generation failed:', error);
      showToast('রিসিট ডাউনলোড ব্যর্থ হয়েছে!', 'error');
    } finally {
      document.body.removeChild(container);
      setIsGeneratingPDF(false);
    }
  };

  const exportSummaryPDF = async () => {
    setIsGeneratingPDF(true);
    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '-9999px';
    container.style.top = '0';
    container.style.width = '500px';
    container.style.padding = '40px';
    container.style.background = 'white';
    container.style.color = '#1e293b';
    container.style.fontFamily = '"Hind Siliguri", "Inter", sans-serif';
    
    container.innerHTML = `
      <div style="text-align: center; margin-bottom: 40px; border-bottom: 2px solid #00704A; padding-bottom: 20px;">
        <h1 style="color: #00704A; margin: 0; font-size: 28px; font-weight: bold;">টাকা-ট্র্যাকার</h1>
        <p style="margin: 5px 0 0; font-size: 14px; color: #64748b; text-transform: uppercase; letter-spacing: 2px;">আর্থিক সারাংশ রিপোর্ট</p>
        <p style="margin: 5px 0 0; font-size: 12px; color: #94a3b8;">তারিখ: ${new Date().toLocaleDateString('bn-BD')}</p>
      </div>
      
      <div style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; margin-bottom: 40px; background: #f8fafc; padding: 25px; border-radius: 16px;">
        <div style="text-align: center;">
          <p style="margin: 0 0 5px; color: #64748b; font-size: 12px; text-transform: uppercase; font-weight: bold;">মোট ব্যালেন্স</p>
          <h2 style="margin: 0; font-size: 24px; color: #00704A;">${formatCurrency(totalBalance)}</h2>
        </div>
        <div style="text-align: center;">
          <p style="margin: 0 0 5px; color: #64748b; font-size: 12px; text-transform: uppercase; font-weight: bold;">মোট আয়</p>
          <h2 style="margin: 0; font-size: 20px; color: #10b981;">${formatCurrency(totalIncome)}</h2>
        </div>
        <div style="text-align: center;">
          <p style="margin: 0 0 5px; color: #64748b; font-size: 12px; text-transform: uppercase; font-weight: bold;">মোট ব্যয়</p>
          <h2 style="margin: 0; font-size: 20px; color: #ef4444;">${formatCurrency(totalExpenses)}</h2>
        </div>
      </div>
      
      <h3 style="margin-bottom: 20px; font-size: 18px; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px; font-weight: bold;">সাম্প্রতিক লেনদেন</h3>
      <table style="width: 100%; border-collapse: collapse;">
        <thead>
          <tr style="text-align: left; border-bottom: 2px solid #f1f5f9;">
            <th style="padding: 12px 0; font-size: 12px; color: #64748b; text-transform: uppercase;">তারিখ</th>
            <th style="padding: 12px 0; font-size: 12px; color: #64748b; text-transform: uppercase;">বিভাগ</th>
            <th style="padding: 12px 0; font-size: 12px; color: #64748b; text-transform: uppercase; text-align: right;">পরিমাণ</th>
          </tr>
        </thead>
        <tbody>
          ${transactions.slice(0, 15).map(t => `
            <tr style="border-bottom: 1px solid #f1f5f9;">
              <td style="padding: 12px 0; font-size: 14px;">${t.date}</td>
              <td style="padding: 12px 0; font-size: 14px;">${t.category}</td>
              <td style="padding: 12px 0; font-size: 14px; text-align: right; font-weight: bold; color: ${t.type === 'income' ? '#10b981' : '#ef4444'};">
                ${t.type === 'income' ? '+' : '-'}${formatCurrency(t.amount)}
              </td>
            </tr>
          `).join('')}
        </tbody>
      </table>
      
      <div style="text-align: center; border-top: 1px dashed #cbd5e1; padding-top: 20px; margin-top: 40px;">
        <p style="margin: 0; font-size: 12px; color: #94a3b8;">টাকা-ট্র্যাকার অ্যাপ ব্যবহার করার জন্য ধন্যবাদ</p>
      </div>
    `;
    
    document.body.appendChild(container);
    
    // Small delay to ensure font loading
    await new Promise(resolve => setTimeout(resolve, 800));

    try {
      const canvas = await html2canvas(container, {
        scale: 2,
        backgroundColor: '#ffffff',
        logging: false,
        useCORS: true,
        onclone: (clonedDoc) => {
          const styles = clonedDoc.querySelectorAll('style, link');
          styles.forEach(s => s.remove());
        }
      });
      
      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'px',
        format: [500, canvas.height / 2]
      });
      
      pdf.addImage(imgData, 'PNG', 0, 0, 500, canvas.height / 2);
      pdf.save(`taka_tracker_summary_${new Date().toISOString().split('T')[0]}.pdf`);
      showToast('PDF এক্সপোর্ট সফল হয়েছে!');
    } catch (error) {
      console.error('PDF Export failed:', error);
      showToast('PDF এক্সপোর্ট ব্যর্থ হয়েছে!', 'error');
    } finally {
      document.body.removeChild(container);
      setIsGeneratingPDF(false);
    }
  };

  const filteredTransactions = useMemo(() => {
    return transactions.filter(t => {
      const matchesSearch = t.category.toLowerCase().includes(searchQuery.toLowerCase()) || 
                           t.note.toLowerCase().includes(searchQuery.toLowerCase()) ||
                           t.amount.toString().includes(searchQuery);
      const matchesType = typeFilter === 'all' || t.type === typeFilter;
      const matchesCategory = !categoryFilter || t.category === categoryFilter;
      return matchesSearch && matchesType && matchesCategory;
    });
  }, [transactions, searchQuery, typeFilter, categoryFilter]);

  const getCategoryEmoji = (label: string) => {
    const cat = [...CATEGORIES, ...INCOME_CATEGORIES].find(c => c.label === label);
    return cat?.emoji || '✨';
  };

  const GeneratingPDFOverlay = () => (
    <AnimatePresence>
      {isGeneratingPDF && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm"
        >
          <div className="bg-white dark:bg-slate-800 p-8 rounded-3xl shadow-2xl text-center max-w-xs mx-auto">
            <div className="relative w-20 h-20 mx-auto mb-6">
              <div className="absolute inset-0 border-4 border-emerald-500/20 rounded-full"></div>
              <div className="absolute inset-0 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin"></div>
              <div className="absolute inset-0 flex items-center justify-center">
                <FileText className="w-8 h-8 text-emerald-500" />
              </div>
            </div>
            <h3 className="text-xl font-bold text-slate-900 dark:text-white mb-2">পিডিএফ তৈরি হচ্ছে...</h3>
            <p className="text-slate-500 dark:text-slate-400 text-sm">অনুগ্রহ করে কিছুক্ষণ অপেক্ষা করুন। আপনার ফাইলটি প্রস্তুত করা হচ্ছে।</p>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return (
    <Layout 
      activeTab={activeTab === 'add' ? 'home' : activeTab} 
      setActiveTab={(tab) => {
        if (tab === 'add') {
          resetTransactionForm();
          setShowAddModal(true);
        } else setActiveTab(tab);
      }}
      isDarkMode={isDarkMode}
      toggleDarkMode={() => setIsDarkMode(!isDarkMode)}
      onExportCSV={exportCSV}
      onExportPDF={exportSummaryPDF}
      user={user}
      isSyncing={isSyncing}
      onLogin={handleLogin}
      onLogout={handleLogout}
    >
      <GeneratingPDFOverlay />
      {activeTab === 'home' && (
        <div className="space-y-6">
          {/* Budget Alerts */}
          <AnimatePresence>
            {budgetAlerts.map(alert => (
              <motion.div
                key={`alert-${alert.category}`}
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="bg-red-50 border border-red-100 p-4 rounded-3xl flex items-center justify-between shadow-sm overflow-hidden"
              >
                <div className="flex items-center gap-3">
                  <div className="bg-red-100 p-2 rounded-xl text-red-600">
                    <AlertCircle size={18} />
                  </div>
                  <p className="text-xs font-bold text-red-800 tracking-tight">
                    ⚠️ {alert.category} বাজেটের ৮০% খরচ হয়ে গেছে!
                  </p>
                </div>
                <button 
                  onClick={() => setDismissedAlerts({
                    ...dismissedAlerts,
                    categories: [...dismissedAlerts.categories, alert.category]
                  })}
                  className="text-red-400 hover:text-red-600 p-1"
                >
                  <X size={16} />
                </button>
              </motion.div>
            ))}
          </AnimatePresence>

          {/* Balance Card */}
          <div className={`${isDarkMode ? 'bg-slate-900 border-white/5' : 'bg-white border-gray-100'} p-6 rounded-[2.5rem] shadow-sm border space-y-6 relative overflow-hidden`}>
            {streakCount > 0 && (
              <div className="absolute top-6 right-6 bg-orange-500/10 text-orange-500 px-3 py-1 rounded-full text-[10px] font-black flex items-center gap-1">
                🔥 {streakCount} দিন স্ট্রাইক!
              </div>
            )}
            <div className="space-y-1">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">মোট ব্যালেন্স</span>
              <h2 className="text-4xl font-black tracking-tight text-primary">
                {formatCurrency(totalBalance)}
              </h2>
            </div>
            
            <div className="grid grid-cols-2 gap-4 pt-2">
              <div className={`${isDarkMode ? 'bg-slate-800/40' : 'bg-emerald-50/50'} p-4 rounded-3xl space-y-1 border border-transparent`}>
                <div className="flex items-center gap-2 text-income font-bold text-[10px] uppercase tracking-wider">
                  <div className="w-1.5 h-1.5 rounded-full bg-income shrink-0" />
                  মোট আয়
                </div>
                <p className="font-extrabold text-base tracking-tight text-income">
                  {formatCurrency(totalIncome)}
                </p>
              </div>
              <div className={`${isDarkMode ? 'bg-slate-800/40' : 'bg-red-50/50'} p-4 rounded-3xl space-y-1 border border-transparent`}>
                <div className="flex items-center gap-2 text-expense font-bold text-[10px] uppercase tracking-wider">
                  <div className="w-1.5 h-1.5 rounded-full bg-expense shrink-0" />
                  মোট ব্যয়
                </div>
                <p className="font-extrabold text-base tracking-tight text-expense">
                  {formatCurrency(totalExpenses)}
                </p>
              </div>
            </div>
          </div>

          {/* Quick Actions / Categories Slider */}
          <div className="space-y-3">
            <h3 className="font-black text-sm uppercase tracking-widest text-slate-400 px-2">লেনদেন বিভাগ</h3>
            <div className="flex gap-3 overflow-x-auto no-scrollbar pb-2">
              {[...CATEGORIES, ...INCOME_CATEGORIES].slice(0, 6).map(cat => (
                <button
                  key={cat.id}
                  onClick={() => {
                    const isInc = INCOME_CATEGORIES.some(i => i.label === cat.label);
                    setFormData({
                      ...formData,
                      type: isInc ? 'income' : 'expense',
                      category: cat.label
                    });
                    setShowAddModal(true);
                  }}
                  className={`${isDarkMode ? 'bg-slate-900 border-white/5 hover:border-white/10' : 'bg-white border-gray-100 hover:border-slate-200'} border p-4 rounded-3xl flex flex-col items-center gap-2 min-w-[90px] shadow-sm active:scale-95 transition-all cursor-pointer`}
                >
                  <span className="text-2xl">{cat.emoji}</span>
                  <span className="text-[10px] font-black tracking-tight">{cat.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Recent Transactions */}
          <div className="space-y-4">
            <div className="flex justify-between items-center px-2">
              <h3 className="font-black text-sm uppercase tracking-widest text-slate-400">সাম্প্রতিক লেনদেন</h3>
              <button 
                onClick={() => setActiveTab('history')}
                className="text-[10px] font-black text-primary uppercase tracking-wider flex items-center gap-1 hover:gap-1.5 transition-all"
              >
                সব দেখুন <ChevronRight size={14} />
              </button>
            </div>

            <div className="space-y-3">
              <AnimatePresence initial={false}>
                {transactions.slice(0, 5).map(t => (
                  <motion.div 
                    key={t.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`${isDarkMode ? 'bg-slate-900 border-white/5' : 'bg-white border-gray-100'} p-4 rounded-3xl flex justify-between items-center shadow-sm border`}
                  >
                    <div className="flex items-center gap-4">
                      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shadow-inner ${isDarkMode ? 'bg-slate-800' : 'bg-gray-50'}`}>
                        {getCategoryEmoji(t.category)}
                      </div>
                      <div>
                        <p className="font-black text-sm tracking-tight">{t.category}</p>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">{t.date}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <p className={`font-black tracking-tighter ${t.type === 'income' ? 'text-income' : 'text-expense'}`}>
                        {t.type === 'income' ? '+' : '-'}{formatCurrency(t.amount)}
                      </p>
                      <button 
                        onClick={() => downloadReceiptPDF(t)} 
                        disabled={isGeneratingPDF}
                        className={`text-slate-300 hover:text-primary p-1.5 rounded-lg hover:bg-primary/10 transition-all ${isGeneratingPDF ? 'opacity-50 cursor-not-allowed' : 'opacity-100'}`}
                        title="রিসিট ডাউনলোড"
                      >
                        <FileText size={14} />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              {transactions.length === 0 && (
                <div className="text-center py-12 opacity-40">
                  <div className="text-4xl mb-2">📭</div>
                  <p className="text-xs font-bold uppercase tracking-widest">কোন লেনদেন নেই</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'reports' && (
        <div className="space-y-6">
          {/* 6 Month Bar Chart */}
          <div className={`${isDarkMode ? 'bg-slate-900 border-white/5' : 'bg-white border-gray-100'} p-6 rounded-[2.5rem] shadow-sm border`}>
            <h3 className="font-black text-lg mb-6 tracking-tight flex items-center gap-2">
              <Calendar size={20} className="text-primary" /> গত ৬ মাসের চিত্র
            </h3>
            <div className="h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={last6MonthsData}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDarkMode ? '#ffffff10' : '#00000005'} />
                  <XAxis 
                    dataKey="name" 
                    axisLine={false} 
                    tickLine={false} 
                    tick={{ fontSize: 10, fontWeight: 700, fill: isDarkMode ? '#94a3b8' : '#64748b' }} 
                  />
                  <YAxis hide />
                  <ReTooltip 
                    contentStyle={{ 
                      borderRadius: '16px', 
                      border: 'none', 
                      boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
                      backgroundColor: isDarkMode ? '#0f172a' : '#ffffff',
                      fontSize: '12px',
                      fontWeight: 700
                    }} 
                  />
                  <Legend iconType="circle" wrapperStyle={{ paddingTop: '20px', fontSize: '10px', fontWeight: 800, textTransform: 'uppercase' }} />
                  <Bar dataKey="আয়" fill="#00704A" radius={[4, 4, 0, 0]} barSize={12} />
                  <Bar dataKey="ব্যয়" fill="#ef4444" radius={[4, 4, 0, 0]} barSize={12} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className={`${isDarkMode ? 'bg-slate-900 border-white/5' : 'bg-white border-gray-100'} p-6 rounded-[2.5rem] shadow-sm border`}>
            <h3 className="font-black text-lg mb-6 tracking-tight">ব্যয় বিশ্লেষণ</h3>
            {categorySpending.length > 0 ? (
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <RePieChart>
                    <Pie
                      data={categorySpending}
                      cx="50%"
                      cy="50%"
                      innerRadius={70}
                      outerRadius={90}
                      paddingAngle={8}
                      dataKey="value"
                      stroke="none"
                    >
                      {categorySpending.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <ReTooltip formatter={(value: number) => formatCurrency(value)} />
                  </RePieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-[250px] flex items-center justify-center text-slate-400 font-bold uppercase text-[10px] tracking-widest">
                তথ্য নেই
              </div>
            )}
            
            <div className="grid grid-cols-2 gap-y-4 mt-6">
              {categorySpending.map((item, index) => (
                <div key={item.name} className="flex items-center gap-3">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: COLORS[index % COLORS.length] }} />
                  <span className="text-[10px] font-black text-slate-500 uppercase tracking-tighter">{item.name}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Monthly Report Card */}
          <div className={`${isDarkMode ? 'bg-slate-900 border-white/5' : 'bg-white border-gray-100'} p-8 rounded-[2.5rem] shadow-sm border text-center space-y-6`}>
            <h3 className="font-black text-lg tracking-tight">মাসিক রিপোর্ট কার্ড</h3>
            <div className="flex flex-col items-center gap-4">
              <div 
                className="w-24 h-24 rounded-full flex items-center justify-center text-4xl font-black text-white shadow-xl"
                style={{ backgroundColor: reportCard.color }}
              >
                {reportCard.grade}
              </div>
              <div>
                <p className="font-black text-xl mb-2" style={{ color: reportCard.color }}>
                  {reportCard.grade === 'A+' ? 'অসাধারণ!' : reportCard.grade === 'A' ? 'চমৎকার!' : reportCard.grade === 'B' ? 'ভালো' : reportCard.grade === 'C' ? 'চলব�          {/* Savings Goals Section */}ercase tracking-widest">কোন বাজেট নেই</p>
                </div>
              )}
            </div>
          </div>

          {/* Savings Goals Section */}-right">
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter">লক্ষ্য</p>
                        <p className="font-black text-sm tracking-tight text-primary">{formatCurrency(goal.targetAmount)}</p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between text-[10px] font-black uppercase tracking-widest">
                        <span className="text-slate-400">সঞ্চয়: {formatCurrency(goal.currentSaved)}</span>
                        <span className="text-primary">{formatBanglaNumber(Math.round(percentage))}%</span>
                      </div>
                      <div className={`w-full h-2 rounded-full overflow-hidden ${isDarkMode ? 'bg-slate-800' : 'bg-gray-100'}`}>
                        <motion.div 
                          initial={{ width: 0 }}
                          animate={{ width: `${percentage}%` }}
                          className="h-full bg-primary rounded-full shadow-[0_0_10px_rgba(0,112,74,0.3)]"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button 
                        disabled={goal.isCompleted}
                        onClick={() => setShowDepositModal({ show: true, goalId: goal.id })}
                        className={`flex-1 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-95 ${goal.isCompleted ? 'bg-slate-100 text-slate-400' : 'bg-primary text-white shadow-lg shadow-primary/20'}`}
                      >
                        {goal.isCompleted ? 'লক্ষ্য পূরণ হয়েছে' : 'টাকা যোগ করুন'}
                      </button>
                    </div>
                  </div>
                );
              })}
              {goals.length === 0 && (
                <div className="text-center py-12 opacity-40">
                  <p className="text-xs font-bold uppercase tracking-widest">কোন লক্ষ্য নেই</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}                          </div>
                          <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">মেয়াদ: {goal.deadline}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter">লক্ষ্য</p>
                        <p className="font-black text-sm tracking-tight text-primary">{formatCurrency(goal.targetAmount)}</p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between text-[10px] font-black uppercase tracking-widest">
                        <span className="text-slate-400">সঞ্চয়: {formatCurrency(goal.currentSaved)}</span>
                        <span className="text-primary">{formatBanglaNumber(Math.round(percentage))}%</span>
                      </div>
                      <div className={`w-full h-2 rounded-full overflow-hidden ${isDarkMode ? 'bg-slate-800' : 'bg-gray-100'}`}>
                        <motion.div 
                          initial={{ width: 0 }}
                          animate={{ width: `${percentage}%` }}
                          className="h-full bg-primary rounded-full shadow-[0_0_10px_rgba(0,112,74,0.3)]"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button 
                        disabled={goal.isCompleted}
                        onClick={() => setShowDepositModal({ show: true, goalId: goal.id })}
                        className={`flex-1 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-95 ${goal.isCompleted ? 'bg-slate-100 text-slate-400' : 'bg-primary text-white shadow-lg shadow-primary/20'}`}
                      >
                        {goal.isCompleted ? 'লক্ষ্য পূরণ হয়েছে' : 'টাকা যোগ করুন'}
                      </button>
                    </div>
                  </div>
                );
              })}
              {goals.length === 0 && (
                <div className="text-center py-12 opacity-40">
                  <p className="text-xs font-bold uppercase tracking-widest">কোন লক্ষ্য নেই</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}xt-[10px] uppercase tracking-widest transition-all active:scale-95 ${goal.isCompleted ? 'bg-slate-100 text-slate-400' : 'bg-primary text-white shadow-lg shadow-primary/20'}`}
                      >
                        {goal.isCompleted ? 'লক্ষ্য পূরণ হয়েছে' : 'টাকা যোগ করুন'}
                      </button>
                    </div>
                  </div>
                );
              })}
              {goals.length === 0 && (
                <div className="text-center py-12 opacity-40">
                  <p className="text-xs font-bold uppercase tracking-widest">কোন লক্ষ্য নেই</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
                        <motion.div 
                          initial={{ width: 0 }}
                          animate={{ width: `${percentage}%` }}
                          className={`h-full rounded-full ${isOver ? 'bg-expense' : isWarning ? 'bg-yellow-500' : 'bg-primary'} shadow-lg`}
                        />
                      </div>
                      <div className="flex justify-between items-center">
                        <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                          অবশিষ্ট: <span className={isOver ? 'text-expense' : 'text-primary'}>{formatCurrency(remaining)}</span>
                        </p>
                        <p className={`text-xs font-black ${isOver ? 'text-expense' : 'text-primary'}`}>{formatBanglaNumber(Math.round(percentage))}%</p>
                      </div>
                    </div>
                  </div>
                );
              })}
              {budgets.length === 0 && (
                <div className="text-center py-12 opacity-40">
                  <p className="text-xs font-bold uppercase tracking-widest">কোন বাজেট নেই</p>
                </div>
              )}
            </div>
          </div>

          {/* Savings Goals Section */}
          <div className="space-y-4">
            <div className="flex justify-between items-center px-2">
              <h3 className="font-black text-lg tracking-tight">সঞ্চয় লক্ষ্য</h3>
              <button 
                onClick={() => setShowGoalModal(true)}
                className="bg-primary p-2.5 rounded-2xl text-white shadow-lg shadow-primary/20 active:scale-90 transition-all"
              >
                <Plus size={20} />
              </button>
            </div>

            <div className="space-y-4">
              {goals.map(goal => {
                const percentage = Math.min((goal.currentSaved / goal.targetAmount) * 100, 100);
                return (
                  <div key={goal.id} className={`${isDarkMode ? 'bg-slate-900 border-white/5' : 'bg-white border-gray-100'} p-5 rounded-[2rem] shadow-sm border space-y-5 relative group`}>
                    <button 
                      onClick={() => setDeleteConfirm({ show: true, type: 'goal', id: goal.id })}
                      className="absolute top-5 right-5 text-slate-300 hover:text-expense opacity-0 group-hover:opacity-100 transition-all"
                    >
                      <Trash2 size={16} />
                    </button>
                    <div className="flex justify-between items-start pr-8">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center text-2xl">
                          {goal.emoji}
                        </div>
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span className="font-black text-sm tracking-tight">{goal.title}</span>
                            {goal.isCompleted && (
                              <div className="bg-primary/20 text-primary p-0.5 rounded-full">
                                <CheckCircle2 size={10} />
                              </div>
                            )}
                          </div>
                          <span className="text-[9px] font-black uppercase tracking-widest text-slate-400">মেয়াদ: {goal.deadline}</span>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] text-slate-400 font-bold uppercase tracking-tighter">লক্ষ্য</p>
                        <p className="font-black text-sm tracking-tight text-primary">{formatCurrency(goal.targetAmount)}</p>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex justify-between text-[10px] font-black uppercase tracking-widest">
                        <span className="text-slate-400">সঞ্চয়: {formatCurrency(goal.currentSaved)}</span>
                        <span className="text-primary">{formatBanglaNumber(Math.round(percentage))}%</span>
                      </div>
                      <div className={`w-full h-2 rounded-full overflow-hidden ${isDarkMode ? 'bg-slate-800' : 'bg-gray-100'}`}>
                        <motion.div 
                          initial={{ width: 0 }}
                          animate={{ width: `${percentage}%` }}
                          className="h-full bg-primary rounded-full shadow-[0_0_10px_rgba(0,112,74,0.3)]"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button 
                        disabled={goal.isCompleted}
                        onClick={() => setShowDepositModal({ show: true, goalId: goal.id })}
                        className={`flex-1 py-3 rounded-2xl font-black text-[10px] uppercase tracking-widest transition-all active:scale-95 ${goal.isCompleted ? 'bg-slate-100 text-slate-400' : 'bg-primary text-white shadow-lg shadow-primary/20'}`}
                      >
                        {goal.isCompleted ? 'লক্ষ্য পূরণ হয়েছে' : 'টাকা যোগ করুন'}
                      </button>
                    </div>
                  </div>
                );
              })}
              {goals.length === 0 && (
                <div className="text-center py-12 opacity-40">
                  <p className="text-xs font-bold uppercase tracking-widest">কোন লক্ষ্য নেই</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'history' && (
        <div className="space-y-6">
          <div className="space-y-4 px-1">
            <div className="flex justify-between items-center">
              <h3 className="font-black text-lg tracking-tight">লেনদেনের ইতিহাস</h3>
              <div className={`flex items-center gap-2 px-3 py-1.5 rounded-2xl border text-[10px] font-black uppercase tracking-wider transition-colors duration-300 ${
                user 
                  ? (isDarkMode ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400' : 'bg-emerald-50 border-emerald-200 text-emerald-700') 
                  : (isDarkMode ? 'bg-orange-500/10 border-orange-500/20 text-orange-400' : 'bg-orange-50 border-orange-200 text-orange-600')
              }`}>
                <span className={`w-2 h-2 rounded-full ${user ? 'bg-emerald-500 animate-pulse' : 'bg-orange-500'}`}></span>
                <span>{user ? 'অনলাইন সিঙ্ক সক্রিয়' : 'অফলাইন মোড'}</span>
              </div>
            </div>
            
            {/* Search & Filter UI */}
            <div className="space-y-4">
              <div className="relative">
                <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
                <input 
                  type="text"
                  placeholder="খুঁজুন (ক্যাটাগরি, নোট...)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className={`w-full py-4 pl-12 pr-4 rounded-2xl text-sm font-bold outline-none transition-all ${isDarkMode ? 'bg-slate-900 border-white/5 focus:border-primary/50' : 'bg-white border-gray-100 focus:border-primary/30'} border`}
                />
              </div>

              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2">
                <button 
                  onClick={() => setTypeFilter('all')}
                  className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest whitespace-nowrap transition-all ${typeFilter === 'all' ? 'bg-primary text-white shadow-lg shadow-primary/20' : (isDarkMode ? 'bg-slate-900 text-slate-500' : 'bg-white text-slate-400')}`}
                >
                  সব
                </button>
                <button 
                  onClick={() => setTypeFilter('income')}
                  className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest whitespace-nowrap transition-all ${typeFilter === 'income' ? 'bg-income text-white shadow-lg shadow-income/20' : (isDarkMode ? 'bg-slate-900 text-slate-500' : 'bg-white text-slate-400')}`}
                >
                  আয়
                </button>
                <button 
                  onClick={() => setTypeFilter('expense')}
                  className={`px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest whitespace-nowrap transition-all ${typeFilter === 'expense' ? 'bg-expense text-white shadow-lg shadow-expense/20' : (isDarkMode ? 'bg-slate-900 text-slate-500' : 'bg-white text-slate-400')}`}
                >
                  ব্যয়
                </button>
              </div>

              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-2">
                <button 
                  onClick={() => setCategoryFilter(null)}
                  className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-tighter whitespace-nowrap border transition-all ${!categoryFilter ? 'bg-slate-800 text-white border-transparent' : (isDarkMode ? 'bg-transparent text-slate-500 border-white/5' : 'bg-transparent text-slate-400 border-gray-200')}`}
                >
                  সব বিভাগ
                </button>
                {[...CATEGORIES, ...INCOME_CATEGORIES].map(cat => (
                  <button 
                    key={cat.id}
                    onClick={() => setCategoryFilter(cat.label)}
                    className={`px-3 py-1.5 rounded-lg text-[9px] font-black uppercase tracking-tighter whitespace-nowrap border transition-all ${categoryFilter === cat.label ? 'bg-slate-800 text-white border-transparent' : (isDarkMode ? 'bg-transparent text-slate-500 border-white/5' : 'bg-transparent text-slate-400 border-gray-200')}`}
                  >
                    {cat.emoji} {cat.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <AnimatePresence initial={false}>
              {filteredTransactions.map(t => (
                <motion.div 
                  key={t.id}
                  layout
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  onClick={() => setExpandedTransactionId(expandedTransactionId === t.id ? null : t.id)}
                  className={`${isDarkMode ? 'bg-slate-900 border-white/5' : 'bg-white border-gray-50'} p-4 rounded-3xl flex flex-col shadow-sm border group cursor-pointer transition-all hover:border-primary/30`}
                >
                  <div className="flex justify-between items-center">
                    <div className="flex items-center gap-4">
                      <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-2xl shadow-inner ${isDarkMode ? 'bg-slate-800' : 'bg-gray-50'}`}>
                        {getCategoryEmoji(t.category)}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="font-black text-sm tracking-tight">{t.category}</p>
                          {t.isRecurring && (
                            <span className="bg-primary/10 text-primary text-[8px] font-black uppercase px-1.5 py-0.5 rounded-md">পুনরাবৃত্তি</span>
                          )}
                        </div>
                        <p className="text-[10px] font-bold text-slate-400 uppercase">{t.date}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <p className={`font-black tracking-tighter ${t.type === 'income' ? 'text-income' : 'text-expense'}`}>
                        {t.type === 'income' ? '+' : '-'}{formatCurrency(t.amount)}
                      </p>
                      <div className={`flex items-center gap-1 transition-all ${isGeneratingPDF ? 'opacity-50' : 'opacity-100 md:opacity-0 md:group-hover:opacity-100'}`}>
                        <button 
                          onClick={(e) => { e.stopPropagation(); downloadReceiptPDF(t); }} 
                          disabled={isGeneratingPDF}
                          className="text-slate-300 hover:text-primary p-1.5 rounded-lg hover:bg-primary/10 transition-all"
                          title="রিসিট ডাউনলোড"
                        >
                          <FileText size={14} />
                        </button>
                        <button onClick={(e) => { e.stopPropagation(); handleEditTransaction(t); }} className="text-slate-300 hover:text-primary p-1.5 rounded-lg hover:bg-primary/10 transition-all">
                          <Pencil size={14} />
                        </button>
                        <button onClick={(e) => { e.stopPropagation(); setDeleteConfirm({ show: true, type: 'transaction', id: t.id }); }} className="text-slate-300 hover:text-expense p-1.5 rounded-lg hover:bg-expense/10 transition-all">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                  
                  <AnimatePresence>
                    {expandedTransactionId === t.id && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="pt-4 mt-4 border-t border-slate-100 dark:border-white/5">
                          <p className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-1">নোট</p>
                          <p className="text-xs font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
                            {t.note || 'কোন নোট নেই'}
                          </p>
                          {t.isRecurring && (
                            <div className="mt-3 flex items-center gap-2">
                              <p className="text-[10px] font-black uppercase tracking-widest text-slate-400">ধরণ:</p>
                              <p className="text-[10px] font-black text-primary uppercase tracking-widest">
                                {t.recurringType === 'daily' ? 'প্রতিদিন' : t.recurringType === 'weekly' ? 'প্রতি সপ্তাহ' : 'প্রতি মাস'}
                              </p>
                            </div>
                          )}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ))}
            </AnimatePresence>
            {filteredTransactions.length === 0 && (
              <div className="text-center py-16 opacity-30">
                <div className="text-5xl mb-4">🔍</div>
                <p className="text-[10px] font-black uppercase tracking-[0.2em]">কিছু পাওয়া যায়নি</p>
              </div>
            )}
          </div>

          {/* Email & Update Center */}
          <div className={`${isDarkMode ? 'bg-slate-900 border-white/5' : 'bg-white border-gray-100'} p-6 rounded-[2.5rem] shadow-sm border space-y-4`}>
            <div className="flex justify-between items-center px-2">
              <h3 className="font-black text-sm uppercase tracking-widest text-slate-400">ইমেইল ও আপডেট সেন্টার</h3>
              <div className={`p-1.5 rounded-xl border text-[8px] font-black uppercase tracking-wider flex items-center gap-1 ${
                user 
                  ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-500' 
                  : 'bg-orange-500/10 border-orange-500/20 text-orange-500'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${user ? 'bg-emerald-500 animate-pulse' : 'bg-orange-400'}`}></span>
                <span>{user ? 'অনলাইন' : 'অফলাইন'}</span>
              </div>
            </div>

            {user ? (
              <div className="space-y-4 px-2">
                {/* Toggle 1: Email Warnings */}
                <div className="flex justify-between items-center py-2 border-b border-dashed border-slate-200 dark:border-white/5">
                  <div>
                    <p className="text-xs font-black">বাজেট সতর্কবার্তা এবং আপডেট মেইলিং</p>
                    <p className="text-[10px] text-slate-400">সীমা অতিক্রমের সাথে সাথেই ইনস্ট্যান্ট ইমেইল এলার্ট প্রেরণ</p>
                  </div>
                  <button 
                    onClick={() => {
                      const nextVal = !isEmailUpdatesEnabled;
                      setIsEmailUpdatesEnabled(nextVal);
                      showToast(`বাজেট সতর্কবার্তা ${nextVal ? 'সক্রিয়' : 'বন্ধ'} করা হয়েছে!`, 'success');
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${isEmailUpdatesEnabled ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-800'}`}
                  >
                    <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${isEmailUpdatesEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                  </button>
                </div>

                {/* Toggle 2: 30-Day PDF Report */}
                <div className="flex justify-between items-center py-2 border-b border-dashed border-slate-200 dark:border-white/5">
                  <div>
                    <p className="text-xs font-black">৩০ দিনের অটো পিডিএফ মেইলিং</p>
                    <p className="text-[10px] text-slate-400">
                      {lastPdfSentDate 
                        ? `পরবর্তী অটোরিপোর্ট আরও ${remainingDays} দিন পর সরাসরি পাঠানো হবে`
                        : 'প্রতি ৩০ দিন পর পর সম্পূর্ণ খরচের ফাইল সংযুক্তি সহ মেইলিং'
                      }
                    </p>
                  </div>
                  <button 
                    onClick={() => {
                      const nextVal = !is30DayPdfEnabled;
                      setIs30DayPdfEnabled(nextVal);
                      showToast(`৩০ দিনের অটো পিডিএফ ${nextVal ? 'সক্রিয়' : 'বন্ধ'} করা হয়েছে!`, 'success');
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${is30DayPdfEnabled ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-800'}`}
                  >
                    <span className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${is30DayPdfEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                  </button>
                </div>

                {/* Extra Features & Testing */}
                <div className="flex flex-col sm:flex-row gap-2 pt-2 items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400">
                    সংযুক্ত মেইল: <strong className="text-primary">{user.email}</strong>
                  </span>
                  <div className="flex gap-2 w-full sm:w-auto justify-end">
                    <button
                      onClick={() => handleSend30DayReport(true)}
                      disabled={isSendingEmail}
                      className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-primary/10 hover:bg-primary/20 text-primary text-[10px] font-black transition-all"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{isSendingEmail ? 'প্রক্রিয়াকরণ হচ্ছে...' : 'রিপোর্ট এখনই পাঠান'}</span>
                    </button>
                    <button
                      onClick={() => setShowEmailLogs(!showEmailLogs)}
                      className={`flex items-center gap-1 px-3 py-1.5 rounded-xl text-[10px] font-black transition-all ${showEmailLogs ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300' : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-900 dark:hover:bg-slate-800 text-slate-500'}`}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>লগ {showEmailLogs ? 'লুকান' : 'দেখুন'}</span>
                    </button>
                  </div>
                </div>

                {/* Live delivery tracking logs */}
                {showEmailLogs && (
                  <div className={`mt-4 pt-4 border-t ${isDarkMode ? 'border-white/5' : 'border-slate-100'} space-y-3`}>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">প্রেরিত ইমেইল লগ (Email Action Logs)</p>
                    {emailLogs.length === 0 ? (
                      <p className="text-xs text-slate-500 py-2">কোনো ইমেইল এখনো পাঠানো হয়নি।</p>
                    ) : (
                      <div className="max-h-56 overflow-y-auto space-y-2 pr-1 no-scrollbar">
                        {emailLogs.map((log: any) => (
                          <div key={log.id} className={`p-2.5 rounded-xl text-xs flex flex-col gap-1 ${isDarkMode ? 'bg-slate-900/60' : 'bg-slate-50 border border-slate-100'}`}>
                            <div className="flex justify-between items-center">
                              <span className="font-bold truncate max-w-[180px]">{log.subject}</span>
                              <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase tracking-wider ${
                                log.status === 'success' ? 'bg-emerald-500/10 text-emerald-500' : 'bg-red-500/10 text-red-500'
                              }`}>
                                {log.status === 'success' ? 'সফল' : 'ব্যর্থ'}
                              </span>
                            </div>
                            <div className="flex justify-between items-center text-[10px] text-slate-400">
                              <span>{log.recipient}</span>
                              <span>{new Date(log.date).toLocaleString('bn-BD')}</span>
                            </div>
                            {log.error && <span className="text-[9px] text-red-400 truncate mt-0.5 font-mono">ভুল: {log.error}</span>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 text-center rounded-2xl bg-orange-500/5 border border-dashed border-orange-500/10 space-y-2 mx-2">
                <p className="text-xs font-bold text-slate-500 dark:text-slate-400 leading-relaxed">
                  ইমেইল এলার্ট এবং ৩০ দিন পর খরচের পিডিএফ রিপোর্ট সক্রিয় করতে আপনার গুগল অ্যাকাউন্ট দিয়ে ক্লাউড সিঙ্ক চালু করুন।
                </p>
                <p className="text-[10px] font-mono text-slate-400">
                  🟠 আপনি বর্তমানে লোকাল অফলাইন মোডে আছেন।
                </p>
              </div>
            )}
          </div>

          {/* Backup & Restore Section */}
          <div className={`${isDarkMode ? 'bg-slate-900 border-white/5' : 'bg-white border-gray-100'} p-6 rounded-[2.5rem] shadow-sm border space-y-4`}>
            <h3 className="font-black text-sm uppercase tracking-widest text-slate-400 px-2">ডেটা ব্যাকআপ ও রিস্টোর</h3>
            <div className="grid grid-cols-2 gap-3">
              <button 
                onClick={handleBackup}
                className="flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800 py-4 rounded-2xl text-xs font-black uppercase tracking-widest active:scale-95 transition-all"
              >
                <DownloadIcon size={16} /> ব্যাকআপ
              </button>
              <button 
                onClick={exportFullPDF}
                className="flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800 py-4 rounded-2xl text-xs font-black uppercase tracking-widest active:scale-95 transition-all text-primary"
              >
                <FileText size={16} /> পিডিএফ ডাউনলোড
              </button>
              <label className="flex items-center justify-center gap-2 bg-slate-100 dark:bg-slate-800 py-4 rounded-2xl text-xs font-black uppercase tracking-widest active:scale-95 transition-all cursor-pointer">
                <Plus size={16} /> রিস্টোর
                <input type="file" accept=".json" onChange={handleRestore} className="hidden" />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <AnimatePresence>
        {/* Add Transaction Modal */}
        {showAddModal && (
          <div 
            className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/60 backdrop-blur-md"
            onClick={() => { setShowAddModal(false); resetTransactionForm(); }}
          >
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              onClick={(e) => e.stopPropagation()}
              className={`${isDarkMode ? 'bg-slate-900' : 'bg-white'} w-full md:max-w-[450px] rounded-t-[3rem] pt-12 px-8 pb-8 space-y-6 shadow-2xl border-t border-white/5`}
            >
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-black tracking-tight">{editingId ? 'লেনদেন এডিট' : 'নতুন লেনদেন'}</h3>
                <button onClick={() => { setShowAddModal(false); resetTransactionForm(); }} className={`${isDarkMode ? 'bg-slate-800' : 'bg-gray-100'} p-2 rounded-full active:scale-90 transition-all`}>
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleAddTransaction} className="space-y-6">
                <div className={`${isDarkMode ? 'bg-slate-800' : 'bg-gray-100'} p-1.5 rounded-2xl flex gap-1`}>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, type: 'expense', category: CATEGORIES[0].label, isRecurring: false })}
                    className={`flex-1 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${formData.type === 'expense' ? (isDarkMode ? 'bg-slate-700 text-expense shadow-lg' : 'bg-white shadow-sm text-expense') : 'text-slate-400'}`}
                  >
                    ব্যয়
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, type: 'income', category: INCOME_CATEGORIES[0].label, isRecurring: false })}
                    className={`flex-1 py-2.5 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all ${formData.type === 'income' ? (isDarkMode ? 'bg-slate-700 text-income shadow-lg' : 'bg-white shadow-sm text-income') : 'text-slate-400'}`}
                  >
                    আয়
                  </button>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">পরিমাণ (টাকা)</label>
                  <div className="relative">
                    <span className="absolute left-5 top-1/2 -translate-y-1/2 text-3xl font-black text-slate-300">৳</span>
                    <input
                      autoFocus
                      type="number"
                      required
                      placeholder="০.০০"
                      value={formData.amount}
                      onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                      className={`w-full ${isDarkMode ? 'bg-slate-800 border-white/5' : 'bg-gray-50 border-transparent'} border rounded-3xl py-5 pl-12 pr-6 text-3xl font-black outline-none focus:ring-4 focus:ring-primary/10 transition-all tracking-tighter`}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">বিভাগ</label>
                    <select
                      value={formData.category}
                      onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                      className={`w-full ${isDarkMode ? 'bg-slate-800 border-white/5' : 'bg-gray-50 border-transparent'} border rounded-2xl py-4 px-4 text-xs font-bold outline-none appearance-none`}
                    >
                      {(formData.type === 'expense' ? CATEGORIES : INCOME_CATEGORIES).map(cat => (
                        <option key={cat.id} value={cat.label}>{cat.emoji} {cat.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">তারিখ</label>
                    <input
                      type="date"
                      value={formData.date}
                      onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                      className={`w-full ${isDarkMode ? 'bg-slate-800 border-white/5' : 'bg-gray-50 border-transparent'} border rounded-2xl py-4 px-4 text-xs font-bold outline-none`}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">নোট (ঐচ্ছিক)</label>
                  <input
                    type="text"
                    placeholder="নোট লিখুন..."
                    value={formData.note}
                    onChange={(e) => setFormData({ ...formData, note: e.target.value })}
                    className={`w-full ${isDarkMode ? 'bg-slate-800 border-white/5' : 'bg-gray-50 border-transparent'} border rounded-2xl py-4 px-5 text-sm font-bold outline-none`}
                  />
                </div>

                <div className="flex items-center justify-between p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-white/5">
                  <div className="flex items-center gap-3">
                    <div className="bg-primary/10 p-2 rounded-xl text-primary">
                      <Calendar size={18} />
                    </div>
                    <div>
                      <p className="text-xs font-black uppercase tracking-widest">পুনরাবৃত্তি</p>
                      <p className="text-[9px] font-bold text-slate-400">স্বয়ংক্রিয়ভাবে যোগ হবে</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    {formData.isRecurring && (
                      <select
                        value={formData.recurringType}
                        onChange={(e) => setFormData({ ...formData, recurringType: e.target.value as any })}
                        className="bg-transparent text-[10px] font-black uppercase tracking-widest text-primary outline-none"
                      >
                        <option value="daily">প্রতিদিন</option>
                        <option value="weekly">প্রতি সপ্তাহ</option>
                        <option value="monthly">প্রতি মাস</option>
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() => setFormData({ ...formData, isRecurring: !formData.isRecurring })}
                      className={`w-10 h-6 rounded-full transition-all relative ${formData.isRecurring ? 'bg-primary' : 'bg-slate-200 dark:bg-slate-700'}`}
                    >
                      <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${formData.isRecurring ? 'left-5' : 'left-1'}`} />
                    </button>
                  </div>
                </div>

                {!editingId && (
                  <div className="flex items-center gap-3 pt-2">
                    <input 
                      type="checkbox" 
                      id="stayInModal" 
                      checked={stayInModal}
                      onChange={(e) => setStayInModal(e.target.checked)}
                      className="w-5 h-5 rounded-lg border-slate-300 text-primary focus:ring-primary transition-all"
                    />
                    <label htmlFor="stayInModal" className="text-xs text-slate-500 font-bold uppercase tracking-tighter">
                      আরও লেনদেন যোগ করুন
                    </label>
                  </div>
                )}

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => { setShowAddModal(false); resetTransactionForm(); }}
                    className={`flex-1 py-5 rounded-[2rem] font-black text-lg active:scale-95 transition-all uppercase tracking-widest ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-gray-100 text-slate-500'}`}
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    className="flex-[2] bg-primary text-white py-5 rounded-[2rem] font-black text-lg shadow-xl shadow-primary/20 active:scale-95 transition-all uppercase tracking-widest"
                  >
                    {editingId ? 'আপডেট করুন' : 'সংরক্ষণ করুন'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {deleteConfirm.show && (
          <div 
            className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-6"
            onClick={() => setDeleteConfirm({ show: false, type: 'transaction', id: null })}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className={`${isDarkMode ? 'bg-slate-900' : 'bg-white'} w-full max-w-[320px] rounded-[2.5rem] p-8 text-center space-y-6 shadow-2xl`}
            >
              <div className="w-20 h-20 bg-expense/10 rounded-full flex items-center justify-center mx-auto text-expense">
                <Trash2 size={40} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-black tracking-tight">আপনি কি নিশ্চিত?</h3>
                <p className="text-xs font-bold text-slate-400 leading-relaxed">
                  এটি মুছে ফেলা হলে আর ফিরে পাওয়া যাবে না। আপনি কি সত্যিই এটি ডিলিট করতে চান?
                </p>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={() => setDeleteConfirm({ show: false, type: 'transaction', id: null })}
                  className={`flex-1 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-gray-100 text-slate-500'}`}
                >
                  না
                </button>
                <button 
                  onClick={confirmDelete}
                  className="flex-1 py-4 rounded-2xl bg-expense text-white font-black text-[10px] uppercase tracking-widest shadow-lg shadow-expense/20"
                >
                  হ্যাঁ, ডিলিট
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Budget Modal */}
        {showBudgetModal && (
          <div 
            className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/60 backdrop-blur-md"
            onClick={() => setShowBudgetModal(false)}
          >
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              onClick={(e) => e.stopPropagation()}
              className={`${isDarkMode ? 'bg-slate-900' : 'bg-white'} w-full md:max-w-[450px] rounded-t-[3rem] pt-12 px-8 pb-8 space-y-6 shadow-2xl`}
            >
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-black tracking-tight">বাজেট সেট করুন</h3>
                <button onClick={() => setShowBudgetModal(false)} className={`${isDarkMode ? 'bg-slate-800' : 'bg-gray-100'} p-2 rounded-full`}>
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleAddBudget} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">বিভাগ</label>
                  <select
                    value={budgetFormData.category}
                    onChange={(e) => setBudgetFormData({ ...budgetFormData, category: e.target.value })}
                    className={`w-full ${isDarkMode ? 'bg-slate-800 border-white/5' : 'bg-gray-50 border-transparent'} border rounded-2xl py-4 px-4 text-xs font-bold outline-none appearance-none`}
                  >
                    {CATEGORIES.map(cat => (
                      <option key={cat.id} value={cat.label}>{cat.emoji} {cat.label}</option>
                    ))}
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">বাজেট সীমা (টাকা)</label>
                  <div className="relative">
                    <span className="absolute left-5 top-1/2 -translate-y-1/2 text-2xl font-black text-slate-300">৳</span>
                    <input
                      autoFocus
                      type="number"
                      required
                      placeholder="৫০০০"
                      value={budgetFormData.limit}
                      onChange={(e) => setBudgetFormData({ ...budgetFormData, limit: e.target.value })}
                      className={`w-full ${isDarkMode ? 'bg-slate-800 border-white/5' : 'bg-gray-50 border-transparent'} border rounded-3xl py-5 pl-12 pr-6 text-2xl font-black outline-none transition-all tracking-tighter`}
                    />
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setShowBudgetModal(false)}
                    className={`flex-1 py-5 rounded-[2rem] font-black text-lg active:scale-95 transition-all uppercase tracking-widest ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-gray-100 text-slate-500'}`}
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    className="flex-[2] bg-primary text-white py-5 rounded-[2rem] font-black text-lg shadow-xl shadow-primary/20 active:scale-95 transition-all uppercase tracking-widest"
                  >
                    বাজেট সেভ করুন
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {/* Goal Modal */}
        {showGoalModal && (
          <div 
            className="fixed inset-0 z-[100] flex items-end justify-center bg-slate-950/60 backdrop-blur-md"
            onClick={() => setShowGoalModal(false)}
          >
            <motion.div 
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              onClick={(e) => e.stopPropagation()}
              className={`${isDarkMode ? 'bg-slate-900' : 'bg-white'} w-full md:max-w-[450px] rounded-t-[3rem] pt-12 px-8 pb-8 space-y-6 shadow-2xl`}
            >
              <div className="flex justify-between items-center">
                <h3 className="text-xl font-black tracking-tight">নতুন সঞ্চয় লক্ষ্য</h3>
                <button onClick={() => setShowGoalModal(false)} className={`${isDarkMode ? 'bg-slate-800' : 'bg-gray-100'} p-2 rounded-full`}>
                  <X size={20} />
                </button>
              </div>

              <form onSubmit={handleAddGoal} className="space-y-6">
                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">লক্ষ্যের নাম</label>
                  <input
                    type="text"
                    required
                    placeholder="যেমন: নতুন ফোন, ল্যাপটপ..."
                    value={goalFormData.title}
                    onChange={(e) => setGoalFormData({ ...goalFormData, title: e.target.value })}
                    className={`w-full ${isDarkMode ? 'bg-slate-800 border-white/5' : 'bg-gray-50 border-transparent'} border rounded-2xl py-4 px-5 text-sm font-bold outline-none`}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">লক্ষ্য পরিমাণ</label>
                    <input
                      type="number"
                      required
                      placeholder="৳১০০০০"
                      value={goalFormData.targetAmount}
                      onChange={(e) => setGoalFormData({ ...goalFormData, targetAmount: e.target.value })}
                      className={`w-full ${isDarkMode ? 'bg-slate-800 border-white/5' : 'bg-gray-50 border-transparent'} border rounded-2xl py-4 px-5 text-sm font-bold outline-none`}
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">বর্তমান সঞ্চয়</label>
                    <input
                      type="number"
                      placeholder="৳০"
                      value={goalFormData.currentSaved}
                      onChange={(e) => setGoalFormData({ ...goalFormData, currentSaved: e.target.value })}
                      className={`w-full ${isDarkMode ? 'bg-slate-800 border-white/5' : 'bg-gray-50 border-transparent'} border rounded-2xl py-4 px-5 text-sm font-bold outline-none`}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">শেষ তারিখ</label>
                  <input
                    type="date"
                    value={goalFormData.deadline}
                    onChange={(e) => setGoalFormData({ ...goalFormData, deadline: e.target.value })}
                    className={`w-full ${isDarkMode ? 'bg-slate-800 border-white/5' : 'bg-gray-50 border-transparent'} border rounded-2xl py-4 px-5 text-sm font-bold outline-none`}
                  />
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">ইমোজি</label>
                  <div className="flex gap-3">
                    {['🎯', '📱', '💻', '🚲', '✈️', '🏠'].map(e => (
                      <button 
                        key={e}
                        type="button"
                        onClick={() => setGoalFormData({ ...goalFormData, emoji: e })}
                        className={`w-12 h-12 rounded-xl text-2xl flex items-center justify-center transition-all ${goalFormData.emoji === e ? 'bg-primary text-white shadow-lg' : (isDarkMode ? 'bg-slate-800' : 'bg-gray-100')}`}
                      >
                        {e}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex gap-3">
                  <button
                    type="button"
                    onClick={() => setShowGoalModal(false)}
                    className={`flex-1 py-5 rounded-[2rem] font-black text-lg active:scale-95 transition-all uppercase tracking-widest ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-gray-100 text-slate-500'}`}
                  >
                    বাতিল
                  </button>
                  <button
                    type="submit"
                    className="flex-[2] bg-primary text-white py-5 rounded-[2rem] font-black text-lg shadow-xl shadow-primary/20 active:scale-95 transition-all uppercase tracking-widest"
                  >
                    লক্ষ্য সেট করুন
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}

        {/* Deposit Modal */}
        {showDepositModal.show && (
          <div 
            className="fixed inset-0 z-[150] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-6"
            onClick={() => setShowDepositModal({ show: false, goalId: null })}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className={`${isDarkMode ? 'bg-slate-900' : 'bg-white'} w-full max-w-[320px] rounded-[2.5rem] p-8 space-y-6 shadow-2xl`}
            >
              <div className="text-center space-y-2">
                <h3 className="text-xl font-black tracking-tight">টাকা জমা দিন</h3>
                <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">আপনার সঞ্চয় লক্ষ্যে টাকা যোগ করুন</p>
              </div>

              <form onSubmit={handleDeposit} className="space-y-6">
                <div className="relative">
                  <span className="absolute left-5 top-1/2 -translate-y-1/2 text-2xl font-black text-slate-300">৳</span>
                  <input
                    autoFocus
                    type="number"
                    required
                    placeholder="৫০০"
                    value={depositAmount}
                    onChange={(e) => setDepositAmount(e.target.value)}
                    className={`w-full ${isDarkMode ? 'bg-slate-800 border-white/5' : 'bg-gray-50 border-transparent'} border rounded-2xl py-4 pl-12 pr-6 text-2xl font-black outline-none tracking-tighter`}
                  />
                </div>

                <div className="flex gap-3">
                  <button 
                    type="button"
                    onClick={() => setShowDepositModal({ show: false, goalId: null })}
                    className={`flex-1 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-gray-100 text-slate-500'}`}
                  >
                    বাতিল
                  </button>
                  <button 
                    type="submit"
                    className="flex-1 py-4 rounded-2xl bg-primary text-white font-black text-[10px] uppercase tracking-widest shadow-lg shadow-primary/20"
                  >
                    জমা দিন
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
        {/* Restore Confirmation Modal */}
        {showRestoreConfirm && (
          <div 
            className="fixed inset-0 z-[200] flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-6"
            onClick={() => setShowRestoreConfirm(false)}
          >
            <motion.div 
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className={`${isDarkMode ? 'bg-slate-900' : 'bg-white'} w-full max-w-[320px] rounded-[2.5rem] p-8 space-y-6 shadow-2xl text-center`}
            >
              <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-3xl flex items-center justify-center mx-auto">
                <AlertCircle size={32} />
              </div>
              <div className="space-y-2">
                <h3 className="text-xl font-black tracking-tight">ডেটা রিস্টোর?</h3>
                <p className="text-xs font-bold text-slate-500 leading-relaxed">
                  আপনি কি নিশ্চিত? বর্তমান সব ডেটা মুছে যাবে এবং ব্যাকআপ ফাইল থেকে ডেটা লোড হবে।
                </p>
              </div>
              <div className="flex gap-3">
                <button 
                  onClick={() => setShowRestoreConfirm(false)}
                  className={`flex-1 py-4 rounded-2xl font-black text-[10px] uppercase tracking-widest ${isDarkMode ? 'bg-slate-800 text-slate-400' : 'bg-gray-100 text-slate-500'}`}
                >
                  বাতিল
                </button>
                <button 
                  onClick={confirmRestore}
                  className="flex-1 py-4 rounded-2xl bg-amber-500 text-white font-black text-[10px] uppercase tracking-widest shadow-lg shadow-amber-500/20"
                >
                  রিস্টোর
                </button>
              </div>
            </motion.div>
          </div>
        )}

      </AnimatePresence>

      {/* Toast Notification - SEPARATE root-level AnimatePresence */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ y: -100, opacity: 0 }}
            animate={{ y: 20, opacity: 1 }}
            exit={{ y: -100, opacity: 0 }}
            className="fixed top-0 left-1/2 -translate-x-1/2 z-[300] pointer-events-none"
          >
            <div className={`px-6 py-3 rounded-full shadow-2xl flex items-center gap-3 ${
              toast.type === 'success' ? 'bg-emerald-500' : 'bg-red-500'
            } text-white`}>
              {toast.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
              <span className="text-xs font-black tracking-tight">{toast.message}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Layout>
  );
}

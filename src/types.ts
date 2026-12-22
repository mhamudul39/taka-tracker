export type TransactionType = 'income' | 'expense';
export type RecurringType = 'once' | 'daily' | 'weekly' | 'monthly';

export interface Transaction {
  id: string;
  type: TransactionType;
  category: string;
  amount: number;
  date: string;
  note: string;
  isRecurring?: boolean;
  recurringType?: RecurringType;
  lastGeneratedDate?: string;
}

export interface Budget {
  category: string;
  limit: number;
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentSaved: number;
  deadline: string;
  emoji: string;
  isCompleted: boolean;
}

export const CATEGORIES = [
  { id: 'exp_food', label: 'খাবার', emoji: '🍱' },
  { id: 'exp_transport', label: 'যাতায়াত', emoji: '🚌' },
  { id: 'exp_education', label: 'শিক্ষা', emoji: '📚' },
  { id: 'exp_entertainment', label: 'বিনোদন', emoji: '🎮' },
  { id: 'exp_shopping', label: 'শপিং', emoji: '🛍️' },
  { id: 'exp_health', label: 'স্বাস্থ্য', emoji: '🏥' },
  { id: 'exp_bills', label: 'বিল', emoji: '🧾' },
  { id: 'exp_others', label: 'অন্যান্য', emoji: '✨' },
];

export const INCOME_CATEGORIES = [
  { id: 'inc_salary', label: 'বেতন', emoji: '💰' },
  { id: 'inc_pocket_money', label: 'হাতখরচ', emoji: '💵' },
  { id: 'inc_freelancing', label: 'ফ্রিল্যান্সিং', emoji: '💻' },
  { id: 'inc_others', label: 'অন্যান্য', emoji: '➕' },
];

// Bangla Number Formatter
export const formatBanglaNumber = (num: number): string => {
  const banglaDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return num.toLocaleString('en-US').replace(/\d/g, (d) => banglaDigits[parseInt(d)]);
};

export const formatCurrency = (amount: number): string => {
  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  return `${isNegative ? '-' : ''}৳${formatBanglaNumber(absAmount)}`;
};
